/**
 * Route questions that require narrow evidence or an explicit abstention.
 * All biographical statements come from the canonical public profile.
 */

import { PROFILE_SECTIONS } from "@/config/site";
import type { ConversationTurn } from "@/types";
import type { PromptBudgetOptions } from "./contextProvider";
import { splitIndependentQuestions } from "./questionParts";

interface ProfileQuestion {
  question: string;
  options: PromptBudgetOptions;
  refusal?: string;
  evidenceAnswer?: string;
}

const facts = PROFILE_SECTIONS.flatMap((section) => section.facts);

const unavailableFields: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:salary|compensation|pay rate)\b/i, "compensation"],
  [/\b(?:gpa|grade point average)\b/i, "a GPA"],
  [/\b(?:phone|cell|mobile)\s+number\b/i, "a personal phone number"],
  [/\b(?:birthplace|born (?:in|at|where)|(?:where|what city)\b.*\bborn)\b/i, "a birthplace"],
  [/\b(?:names? of|name|list|which)\s+(?:(?:the|his|those|\d+)\s+)*(?:enterprise accounts|customers|clients)\b/i, "customer names"],
  [/\b(?:was\s+(?:(?:he|she)|[\w-]+)(?:\s+ever)?|has\s+(?:(?:he|she)|[\w-]+)(?:\s+ever)?\s+been)\s+deployed\s+(?:to|in)\s+\w/i, "that military deployment"],
];

const dateQuestion = /\b(?:when|what\s+(?:month|year|date)|start date)\b/i;
const startTarget = /\b(?:start(?:ed)?|join(?:ed)?|began|begin)(?:\s+(?:work|working))?(?:\s+(?:at|with|for))?\s+(.+)/i;
const independentStart = /(?:,?\s+\band\s+)(?=(?:what|when|where|who|which|why|how|is|was|were|does|did|do|has|have|can|could|(?:his|her|their|the)\s+(?:salary|compensation|gpa|grade point average|phone number))\b)/i;
const dependentReference = /\b(?:there|former|latter|that (?:school|program|company|job|role)|those|it)\b/i;

function isEmployerStart(question: string): boolean {
  if (!dateQuestion.test(question)) return false;
  const target = startTarget.exec(question)?.[1]?.trim().toLowerCase() ?? "";
  return facts.some((fact) =>
    ["current_role_title", "experience_previous_role"].includes(fact.id) &&
    fact.terms.some((term) => {
      const phrase = term.toLowerCase();
      return target === phrase || (target.startsWith(phrase) &&
        /^[\s?.!,]/.test(target.slice(phrase.length)));
    }),
  );
}

function unavailableField(question: string): string | undefined {
  if (/["`]/.test(question)) return undefined;
  if (isEmployerStart(question)) return "an exact employment start date";
  return unavailableFields.find(([pattern]) => pattern.test(question))?.[1];
}

function focusFor(question: string): Pick<ProfileQuestion, "options" | "evidenceAnswer"> {
  if (/["`]/.test(question)) return { options: {} };
  if (/\b(?:openinference|tracing|telemetry)\b/i.test(question) &&
      /\b(?:python|library|logs?|traces?)\b/i.test(question)) {
    return { options: { focusFactIds: ["current_role_evals"] } };
  }

  if (/\b(?:master(?:['\u2019]s)?|degree|graduate(?:d)?)\b/i.test(question)) {
    const graduate = facts.find((fact) => fact.id === "education_graduate");
    const institutions = graduate?.termGroups?.graduateInstitutions ?? [];
    const named = institutions.filter((name) => question.toLowerCase().includes(name.toLowerCase()));
    if (named.length === 1) {
      const qualification = graduate?.text.split(/(?<=\.)\s+/)
        .find((sentence) =>
          sentence.toLowerCase().includes(named[0].toLowerCase()) &&
          /\bdid not (?:earn|complete|graduate)\b/i.test(sentence));
      if (qualification) return { options: {}, evidenceAnswer: qualification };
    }
  }

  return { options: {} };
}

export function planProfileQuestions(
  input: string,
  conversationTurns: readonly ConversationTurn[] = [],
): ProfileQuestion[] {
  const plannedQuestions = splitIndependentQuestions(input).flatMap((question) => {
    if (/["`]/.test(question)) return [question];
    const clauses = question.split(independentStart);
    // Only split coordination where a standalone trailing request needs an
    // explicit abstention. Keep references and ordinary compound facts intact.
    if (clauses.length !== 2 || !unavailableField(clauses[1]) ||
        dependentReference.test(clauses[1])) return [question];
    return [clauses[0].replace(/[.,;!?\s]+$/, "") + "?", clauses[1]];
  });

  // If a request could not be safely split, don't replace a whole compound
  // answer with a refusal just because one field in it is unavailable.
  return plannedQuestions.map((question) => {
    const compound = /\?\s+\S/.test(question) || independentStart.test(question);
    const unavailable = compound ? undefined : unavailableField(question);
    if (unavailable) {
      return { question, options: {}, refusal: `The public profile does not list ${unavailable}.` };
    }
    const { options, evidenceAnswer } = compound ? { options: {}, evidenceAnswer: undefined } : focusFor(question);
    return {
      question,
      options: options.focusFactIds ? options : { conversationTurns },
      ...(evidenceAnswer ? { evidenceAnswer } : {}),
    };
  });
}
