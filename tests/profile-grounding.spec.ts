import { expect, test } from "@playwright/test";

import { buildTokenBoundedPrompt } from "../src/services/ai/contextProvider";
import { planProfileQuestions } from "../src/services/ai/profileGrounding";

const tokenizer = {
  model_max_length: 1280,
  encode: (text: string) => text.split(/\s+/).map(() => 1),
};

test("does not borrow an education date for an unsourced employment start", () => {
  expect(planProfileQuestions("What month and year did he start at OpenAI?")).toEqual([
    expect.objectContaining({ refusal: expect.stringMatching(/start date/i) }),
  ]);
  const [school] = planProfileQuestions("When did he start at RIT?");
  expect(school.refusal).toBeUndefined();
  const { prompt } = buildTokenBoundedPrompt(school.question, school.options, tokenizer);
  expect(prompt).toContain("August 2014");
});

test("handles an unsupported clause explicitly without dropping the supported clause", () => {
  for (const input of [
    "Who employs Justin, and what is his salary?",
    "Tell me where he works today and what his salary is.",
    "Who employs Justin? What is his salary?",
    "What is his current job and his salary?",
    "Which university awarded his bachelor's and what was his GPA?",
    "Which branch of the military did Justin serve in, and was he deployed to Afghanistan?",
  ]) {
    const plan = planProfileQuestions(input);
    expect(plan).toHaveLength(2);
    expect(plan[0].refusal).toBeUndefined();
    expect(plan[1].refusal).toMatch(/does not list/i);
  }
  for (const input of [
    "Where did Justin study and what degree did he earn?",
    "Which schools did Justin attend? Did he earn a degree there?",
    'What does "and what is his salary?" mean?',
    "Which projects did he build for enterprise customers?",
    "What tools has he deployed to Kubernetes?",
  ]) {
    expect(planProfileQuestions(input)).toEqual([expect.objectContaining({ question: input })]);
    expect(planProfileQuestions(input)[0].refusal).toBeUndefined();
  }
});

test("prompts tracing with the exact source and excludes unrelated evidence", () => {
  const [plan] = planProfileQuestions("What does his Python tracing library take in and produce?");
  expect(plan.refusal).toBeUndefined();
  const { prompt } = buildTokenBoundedPrompt(plan.question, plan.options, tokenizer);
  expect(prompt).toContain("converts Codex logs and live telemetry into OpenInference traces");
  expect(prompt).not.toContain("August 2014");
  expect(prompt).not.toContain("joined Defense Unicorns");
});

test("corrects an unsupported degree premise with the profile's actual record", () => {
  for (const apostrophe of ["'", "\u2019"]) {
    const [plan] = planProfileQuestions(`What did he get his Johns Hopkins master${apostrophe}s in?`);
    expect(plan.refusal).toBeUndefined();
    expect(plan.evidenceAnswer).toContain("he did not earn a master's degree there");
    expect(plan.evidenceAnswer).not.toContain("Georgia Tech");
  }
});

test("preserves a known field after an unknown noun phrase", () => {
  const parts = planProfileQuestions("What is his salary and current role?");
  expect(parts).toHaveLength(2);
  expect(parts[0].refusal).toContain("compensation");
  expect(parts[1].refusal).toBeUndefined();
  expect(parts[1].question).toBe("What is his current role?");
});

test("keeps profile context for a tracing and military request", () => {
  const [part] = planProfileQuestions("Tell me about his Python tracing library and his military service.");
  const { prompt } = buildTokenBoundedPrompt(part.question, part.options, tokenizer);
  expect(prompt).toContain("OpenInference traces");
  expect(prompt).toContain("Air Force and Space Force veteran");
});

test("does not redirect a degree question about RIT to a graduate institution", () => {
  const [part] = planProfileQuestions("Which degree did he earn at RIT before studying at Johns Hopkins?");
  expect(part.evidenceAnswer).toBeUndefined();
  expect(buildTokenBoundedPrompt(part.question, part.options, tokenizer).prompt)
    .toContain("B.S. in Mechanical Engineering");
});
