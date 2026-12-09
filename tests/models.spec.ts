import { expect, test } from "@playwright/test";
import {
  CANDIDATE_MODEL_REVISION,
  MODEL_CONTEXT_LIMIT,
  MODEL_ID,
  MODEL_REVISION,
  getDeviceSpecificDtype,
  getDtypeFallbackOrder,
} from "../src/config/models";
import canonicalProfileSections from "../src/config/public-profile.json" with {
  type: "json",
};
import {
  PERSONAL_CONTEXT,
  PROFILE_SECTIONS,
  PROFILE_SUBJECT,
} from "../src/config/site";
import {
  CHATBOT_CONFIG,
  createChatbotConfig,
} from "../src/config/prompts";
import {
  buildTokenBoundedPrompt,
  cleanInput,
  estimateTokenCount,
  generatePrompt,
  getPersonalContextBudget,
  getProfileIdentityContext,
  getPromptBudget,
} from "../src/services/ai/contextProvider";
import type { ConversationTurn } from "../src/types";
import { splitIndependentQuestions } from "../src/services/ai/questionParts";
import {
  loadModel,
  type GenerationPipelineFactory,
} from "../src/services/ai/modelLoader";
import type { Text2TextGenerationPipeline } from "@huggingface/transformers";

interface PipelineCall {
  task: Parameters<GenerationPipelineFactory>[0];
  modelId: string;
  dtype: string;
  revision: unknown;
}

interface ProgressUpdate {
  progress: number;
  message: string;
}

test.describe("Model dtype policy", () => {
  test("uses monolithic ONNX dtypes for automatic browser loading", () => {
    expect(getDeviceSpecificDtype(390)).toBe("int8");
    expect(getDeviceSpecificDtype(1280)).toBe("int8");
    expect(getDtypeFallbackOrder("int8")).toEqual(["int8", "uint8"]);
  });

  test("does not automatically retry q4 after a q4 preference", () => {
    expect(getDtypeFallbackOrder("q4")).toEqual(["int8", "uint8"]);
  });

  test("loads the configured text2text generation task directly", async () => {
    const calls: PipelineCall[] = [];
    const fakeText2TextGenerator = {} as unknown as Text2TextGenerationPipeline;
    const fakePipeline: GenerationPipelineFactory = async (
      task,
      modelId,
      options
    ) => {
      calls.push({
        task,
        modelId,
        revision: options.revision,
        dtype: typeof options.dtype === "string" ? options.dtype : "unknown",
      });

      return fakeText2TextGenerator;
    };

    const loadedPipeline = await loadModel({}, fakePipeline);

    expect(loadedPipeline?.task).toBe("text2text-generation");
    expect(calls).toEqual([
      {
        task: "text2text-generation",
        modelId: MODEL_ID,
        revision: MODEL_REVISION,
        dtype: "int8",
      },
    ]);
  });

  test("preserves dtype fallback for text2text generation", async () => {
    const calls: PipelineCall[] = [];
    const fakeText2TextGenerator = {} as unknown as Text2TextGenerationPipeline;
    const fakePipeline: GenerationPipelineFactory = async (
      task,
      modelId,
      options
    ) => {
      const dtype =
        typeof options.dtype === "string" ? options.dtype : "unknown";
      calls.push({ task, modelId, dtype, revision: options.revision });

      if (dtype === "int8") {
        throw new Error("Failed to allocate memory buffer");
      }

      return fakeText2TextGenerator;
    };

    const loadedPipeline = await loadModel({}, fakePipeline);

    expect(loadedPipeline?.generator).toBe(fakeText2TextGenerator);
    expect(calls).toEqual([
      {
        task: "text2text-generation",
        modelId: MODEL_ID,
        revision: MODEL_REVISION,
        dtype: "int8",
      },
      {
        task: "text2text-generation",
        modelId: MODEL_ID,
        revision: MODEL_REVISION,
        dtype: "uint8",
      },
    ]);
  });

  test("reports aggregate download progress before the memory loading phase", async () => {
    const progressUpdates: ProgressUpdate[] = [];
    const fakeText2TextGenerator = {} as unknown as Text2TextGenerationPipeline;
    const fakePipeline: GenerationPipelineFactory = async (
      _task,
      _modelId,
      options
    ) => {
      const progressCallback = options.progress_callback;

      if (typeof progressCallback !== "function") {
        throw new Error("Missing progress callback");
      }

      const emitProgress = progressCallback as (progressData: unknown) => void;
      emitProgress({ status: "progress_total", progress: 33.2 });
      emitProgress({ status: "progress", progress: 99.8 });
      emitProgress({ status: "progress_total", progress: 35.4 });
      emitProgress({ status: "progress_total", progress: 34.1 });
      emitProgress({ status: "progress_total", progress: 100 });
      emitProgress({ status: "done" });

      return fakeText2TextGenerator;
    };

    await loadModel(
      {
        onProgress: (progress, message) => {
          progressUpdates.push({ progress, message });
        },
      },
      fakePipeline
    );

    expect(progressUpdates).toEqual([
      { progress: 33, message: "Downloading model... 33%" },
      { progress: 35, message: "Downloading model... 35%" },
      { progress: 100, message: "Loading into memory..." },
    ]);
  });
});

test.describe("Model prompt policy", () => {
  test("keeps the candidate behind the preview build flag", () => {
    expect(CANDIDATE_MODEL_REVISION).toMatch(/^[a-f0-9]{40}$/);
    const preview = process.env.NEXT_PUBLIC_PROFILE_MODEL_PREVIEW === "1";
    expect(MODEL_REVISION).toBe(preview ? CANDIDATE_MODEL_REVISION : "main");
    expect(MODEL_ID).toBe("justinthelaw/teapot-profile-qa-browser-1024");
    expect(MODEL_CONTEXT_LIMIT).toBe(preview ? 1280 : 1024);
  });

  test("uses reusable resume section ids instead of person-specific ontology", () => {
    expect(PROFILE_SECTIONS.map((section) => section.id)).toEqual([
      "identity",
      "current_role",
      "experience",
      "projects",
      "education",
      "recommendations",
      "skills",
      "interests",
    ]);
    const priorities = new Map(
      PROFILE_SECTIONS.map((section) => [section.id, section.priority]),
    );

    expect(Object.fromEntries(priorities)).toEqual({
      identity: 100,
      current_role: 90,
      experience: 80,
      projects: 75,
      education: 70,
      recommendations: 65,
      skills: 60,
      interests: 40,
    });
    expect(priorities.get("experience")).toBeGreaterThan(
      priorities.get("education") ?? 0,
    );
    expect(priorities.get("education")).toBeGreaterThan(
      priorities.get("recommendations") ?? 0,
    );
    expect(priorities.get("recommendations")).toBeGreaterThan(
      priorities.get("interests") ?? 0,
    );
  });

  test("loads browser profile facts from the canonical profile source", () => {
    expect(PROFILE_SECTIONS).toEqual(canonicalProfileSections);
  });

  test("derives browser prompt identity from the canonical profile subject", () => {
    const identitySection = canonicalProfileSections.find(
      (section) => section.id === "identity",
    );
    const customSubject = {
      name: "Ada Lovelace",
      shortName: "Ada",
      subjectPronoun: "she",
      objectPronoun: "her",
      possessivePronoun: "her",
    };
    const customChatbotConfig = createChatbotConfig(customSubject);

    expect(PROFILE_SUBJECT).toEqual(identitySection?.subject);
    expect(CHATBOT_CONFIG.systemPrompt).toContain(PROFILE_SUBJECT.name);
    expect(generatePrompt("Who is this profile about?")).toContain(
      `${PROFILE_SUBJECT.shortName} refers to ${PROFILE_SUBJECT.name}.`,
    );
    expect(customChatbotConfig.systemPrompt).toContain(
      "Ada Lovelace's AI assistant",
    );
    expect(customChatbotConfig.welcomeMessages).toContain(
      "Hi! Interested in learning more about Ada?",
    );
    expect(getProfileIdentityContext(customSubject)).toBe(
      "Ada refers to Ada Lovelace.",
    );
    expect(
      getProfileIdentityContext({
        ...customSubject,
        name: "Prince",
        shortName: "Prince",
      }),
    ).toBe("This profile is about Prince.");
  });

  test("keeps retrieved personal context compact for Teapot", () => {
    const prompt = generatePrompt("What are Justin's hobbies?");
    const normalizedPrompt = prompt.replace(/\s+/g, " ");
    const personalContextBudget = getPersonalContextBudget();

    expect(PERSONAL_CONTEXT).toContain("Current Role:");
    expect(PROFILE_SECTIONS.length).toBeGreaterThanOrEqual(7);
    expect(personalContextBudget.selectedProfileSectionIds).toContain(
      "identity",
    );
    expect(normalizedPrompt).toContain(
      "videogames, hiking, running, and cooking",
    );
    expect(estimateTokenCount(prompt)).toBeLessThanOrEqual(MODEL_CONTEXT_LIMIT);
  });

  test("retrieves relevant education sections under a tight budget", () => {
    // The full education section grew with the three schools and their credentials.
    const contextLimit = 250;
    const budget = getPromptBudget(
      "What graduate CS studies did Justin pursue?",
      { contextLimit },
    );

    expect(budget.selectedProfileSectionIds).toContain("identity");
    expect(budget.selectedProfileSectionIds).toContain("education");
    expect(budget.selectedProfileSectionIds.length).toBeLessThan(
      PROFILE_SECTIONS.length,
    );
    expect(budget.estimatedPromptTokens).toBeLessThanOrEqual(contextLimit);
  });

  test("packs recent conversation turns into a 1024-token prompt", () => {
    const conversationTurns: ConversationTurn[] = [
      {
        role: "user",
        content: "Tell me about Justin's Defense Unicorns work.",
      },
      {
        role: "assistant",
        content:
          "Justin worked at Defense Unicorns across Kubernetes, AI/ML, and full-stack repos.",
      },
    ];
    const prompt = generatePrompt("What did he improve there?", {
      conversationTurns,
      contextLimit: 1024,
    });
    const budget = getPromptBudget("What did he improve there?", {
      conversationTurns,
      contextLimit: 1024,
    });

    expect(prompt).toContain("Recent conversation:");
    expect(prompt).toContain("Defense Unicorns");
    expect(prompt).toContain("MRR by 15%");
    expect(budget.includedConversationTurns).toBe(2);
    expect(estimateTokenCount(prompt)).toBeLessThanOrEqual(1024);
  });

  test("fits the full question and relevant profile facts under the model's token cap", () => {
    const question = "What graduate CS studies did Justin pursue?";
    const encode = (text: string): number[] =>
      [...(text.match(/\S+/g) ?? []).map(() => 1), 1];
    const tokenizer = { model_max_length: 155, encode };
    const { prompt, trimmedProfileCharacters } = buildTokenBoundedPrompt(question, {}, tokenizer);

    expect(trimmedProfileCharacters).toBe(0);

    expect(encode(prompt).length).toBeLessThanOrEqual(tokenizer.model_max_length);
    expect(prompt).toContain("Johns Hopkins");
    expect(prompt).toContain("Georgia Tech");
    expect(prompt.endsWith(`Question:\n${question}\n\nAnswer:`)).toBe(true);
  });

  for (const [question, evidence] of [
    ["What is Justin's current job title?", "Applied AI Engineer at OpenAI"],
    ["How many enterprise accounts does Justin lead technical work for?", "15 enterprise accounts"],
    ["How many users did the Codex rollouts reach?", "150,000+ unique users directly"],
    ["What did Justin study at Johns Hopkins?", "pursued graduate studies in computer science at Johns Hopkins"],
    ["Did Justin earn a master's degree at Johns Hopkins?", "did not earn a master's degree there"],
    ["Did Justin complete his degree at Georgia Tech?", "did not complete the program"],
    ["What do Justin's Codex evaluation harnesses compare?", "task results and token use"],
    ["What does Justin's Python library do with Codex logs?", "OpenInference traces"],
  ]) {
    test(`retrieves current résumé evidence for: ${question}`, () => {
      const tokenizer = {
        model_max_length: 165,
        encode: (text: string): number[] => (text.match(/\S+/g) ?? []).map(() => 1),
      };
      const { prompt } = buildTokenBoundedPrompt(question, {}, tokenizer);
      expect(prompt).toContain(evidence);
      expect(prompt).not.toMatch(/AI Deployment Engineer|33,000 users|11 organizations|earned an M\.S\./);
      expect(tokenizer.encode(prompt).length).toBeLessThanOrEqual(tokenizer.model_max_length);
    });
  }

  test("keeps compound education and career evidence ahead of the tokenizer boundary", () => {
    const question = "What schools did Justin attend, and what did he do after the military?";
    const encode = (text: string): number[] => [...text.matchAll(/\S+/g)].map(() => 1);
    const tokenizer = { model_max_length: 512, encode };
    const { prompt } = buildTokenBoundedPrompt(question, {}, tokenizer);
    for (const term of ["Rochester Institute of Technology", "Johns Hopkins", "Georgia Tech", "Defense Unicorns"]) {
      expect(prompt).toContain(term);
    }
    expect(encode(prompt).length).toBeLessThanOrEqual(512);
    expect(prompt.endsWith(`Question:\n${question}\n\nAnswer:`)).toBe(true);
  });

  test("allows a longer prompt only when the loaded tokenizer supports it", () => {
    const question = "Is Justin a veteran? What was his first job after separating from the military?";
    const encode = (text: string): number[] => [...text.matchAll(/\S+|[^\w\s]/g)].map(() => 1);
    const conversationTurns: ConversationTurn[] = Array.from({ length: 6 }, (_, index) => ({
      role: index % 2 ? "assistant" : "user",
      content: "prior turns may include several details about profile context ".repeat(4),
    }));
    const older = buildTokenBoundedPrompt(question, { conversationTurns, contextLimit: 1280 }, { model_max_length: 512, encode });
    const newer = buildTokenBoundedPrompt(question, { conversationTurns, contextLimit: 1280 }, { model_max_length: 1280, encode });
    expect(encode(older.prompt).length).toBeLessThanOrEqual(512);
    expect(encode(newer.prompt).length).toBeGreaterThan(512);
    expect(encode(newer.prompt).length).toBeLessThanOrEqual(1280);
    for (const { prompt } of [older, newer]) {
      expect(prompt).toContain("Defense Unicorns");
      expect(prompt).toContain("Air Force and Space Force veteran");
      expect(prompt.endsWith(`Question:\n${question}\n\nAnswer:`)).toBe(true);
    }
  });

  test("gives the current question's facts priority over old conversation", () => {
    const encode = (text: string): number[] => (text.match(/\S+/g) ?? []).map(() => 1);
    const tokenizer = { model_max_length: 240, encode };
    const question = "Which military service branches did Justin join and what are his hobbies?";
    const conversationTurns: ConversationTurn[] = [
      { role: "user", content: "old discussion " + "background ".repeat(180) },
      { role: "assistant", content: "obsolete answer" },
    ];
    const result = buildTokenBoundedPrompt(question, { conversationTurns }, tokenizer);
    expect(result.prompt).toContain("Air Force and Space Force veteran");
    expect(result.prompt).toContain("hiking, running, and cooking");
    expect(result.prompt).not.toContain("obsolete answer");
    expect(result.prompt).not.toContain("old discussion");
    expect(result.trimmedProfileCharacters).toBe(0);
    expect(encode(result.prompt).length).toBeLessThanOrEqual(240);
  });

  test("keeps a contiguous recent suffix and does not backfill an older short exchange", () => {
    const question = "What kind of games does Justin build?";
    const encode = (text: string): number[] => (text.match(/\S+/g) ?? []).map(() => 1);
    const conversationTurns: ConversationTurn[] = [
      { role: "assistant", content: "orphaned reply" },
      { role: "user", content: "ancient question" },
      { role: "assistant", content: "ancient reply" },
      { role: "user", content: "long middle question " + "middle ".repeat(250) },
      { role: "assistant", content: "middle reply" },
      { role: "user", content: "latest user question" },
      { role: "assistant", content: "latest assistant reply" },
    ];
    const { prompt } = buildTokenBoundedPrompt(question, { conversationTurns }, { model_max_length: 175, encode });
    expect(prompt).toContain("User: latest user question");
    expect(prompt).toContain("Assistant: latest assistant reply");
    for (const obsolete of ["orphaned reply", "ancient question", "ancient reply", "long middle question", "middle reply"]) {
      expect(prompt).not.toContain(obsolete);
    }
    expect(encode(prompt).length).toBeLessThanOrEqual(175);
  });

  test("reports a real evidence trim when a requested section cannot fit", () => {
    const encode = (text: string): number[] => {
      const size = (text.match(/\S+/g) ?? []).length + (text.includes("Georgia Institute of Technology") ? 300 : 0);
      return Array.from({ length: size }, () => 1);
    };
    const result = buildTokenBoundedPrompt("What graduate CS studies did Justin pursue?", {}, { model_max_length: 170, encode });
    expect(result.trimmedProfileCharacters).toBeGreaterThan(0);
    expect(encode(result.prompt).length).toBeLessThanOrEqual(170);
  });

  test("runs standalone questions separately without splitting a quoted or dependent question", () => {
    expect(splitIndependentQuestions("Is Justin a veteran? What was his first job after leaving the military?")).toEqual([
      "Is Justin a veteran?",
      "What was his first job after leaving the military?",
    ]);
    for (const question of [
      "Where did Justin study and what degree did he earn?",
      'What does "Where is he? What is his role?" mean?',
      "Did he work at Defense Unicorns? What did he build there, and how did it help?",
      "What did Justin study at Johns Hopkins? Did he graduate from there?",
    ]) expect(splitIndependentQuestions(question)).toEqual([question]);
  });

  test("does not send a partial question when it alone exceeds the model's token cap", () => {
    const tokenizer = {
      model_max_length: 120,
      encode: (text: string): number[] => Array.from(text, () => 1),
    };

    expect(() => buildTokenBoundedPrompt("a ".repeat(100), {}, tokenizer)).toThrow(
      "The question exceeds the model's token limit",
    );
  });

  test("trims older history before exceeding the prompt budget", () => {
    const conversationTurns: ConversationTurn[] = Array.from(
      { length: 10 },
      (_, index) => ({
        role: index % 2 === 0 ? "user" : "assistant",
        content: `history turn ${index} ${"x".repeat(220)}`,
      }),
    );
    const budget = getPromptBudget("What did Justin build at OpenAI?", {
      conversationTurns,
      contextLimit: 260,
    });

    expect(budget.isHistoryTrimmed).toBe(true);
    expect(budget.includedConversationTurns).toBeLessThan(
      conversationTurns.length,
    );
    expect(budget.estimatedPromptTokens).toBeLessThanOrEqual(260);
  });

  test("warns and trims input beyond the remaining prompt budget", () => {
    const inputCharacterLimit = getPromptBudget().inputCharacterLimit;
    const overLimitInput = "x".repeat(inputCharacterLimit + 12);
    const overLimitBudget = getPromptBudget(overLimitInput);

    expect(inputCharacterLimit).toBeGreaterThan(0);
    expect(overLimitBudget.isInputTrimmed).toBe(true);
    expect(overLimitBudget.trimmedInputCharacters).toBe(12);
    expect(cleanInput(overLimitInput)).toHaveLength(inputCharacterLimit);
  });

  test("warns and trims token-dense unicode input", () => {
    const inputCharacterLimit = getPromptBudget().inputCharacterLimit;
    const tokenDenseInput = "¼".repeat(inputCharacterLimit);
    const tokenDenseBudget = getPromptBudget(tokenDenseInput);

    expect(tokenDenseBudget.isInputTrimmed).toBe(true);
    expect(tokenDenseBudget.trimmedInputCharacters).toBeGreaterThan(0);
    expect(cleanInput(tokenDenseInput).length).toBeLessThan(
      tokenDenseInput.length,
    );
  });

  test("normalizes typographic quotation marks", () => {
    expect(cleanInput("\u2018Justin\u2019 said \u201chello\u201d.")).toBe(
      "'Justin' said \"hello\".",
    );
  });
});
