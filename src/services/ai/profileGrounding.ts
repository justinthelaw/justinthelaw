/**
 * Route questions that require narrow evidence or an explicit abstention.
 * All biographical statements come from the canonical public profile.
 */

import { PROFILE_SECTIONS } from "@/config/site";
import type { ConversationTurn } from "@/types";
import type { PromptBudgetOptions } from "./contextProvider";
import { credentialFollowUp, directProfileEvidence, scopeGraduationClause } from "./profileEvidence";
import { splitIndependentQuestions } from "./questionParts";

interface ProfileQuestion {
  question: string;
  options: PromptBudgetOptions;
  refusal?: string;
  evidenceAnswer?: string;
}

const facts = PROFILE_SECTIONS.flatMap((section) => section.facts);

const unavailableFields: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:birthdate|birth date|date of birth|birthday)\b/i, "a birth date"],
  [/\b(?:home|street) address\b/i, "a street address"],
  [/\b(?:salary|compensation|pay rate)\b/i, "compensation"],
  [/\b(?:gpa|grade point average)\b/i, "a GPA"],
  [/\b(?:phone|cell|mobile)\s+number\b/i, "a personal phone number"],
  [/\b(?:birthplace|born (?:in|at|where)|(?:where|what city)\b.*\bborn)\b/i, "a birthplace"],
  [/\b(?:names? of|name|list|which)\s+(?:(?:the|his|those|\d+)\s+)*(?:enterprise accounts|customers|clients)\b/i, "customer names"],
  [/\b(?:was\s+(?:(?:he|she)|[\w-]+)(?:\s+ever)?|has\s+(?:(?:he|she)|[\w-]+)(?:\s+ever)?\s+been)\s+deployed\s+(?:to|in)\s+\w/i, "that military deployment"],
];

const dateQuestion = /\b(?:when|what\s+(?:month|year|date)|start date)\b/i;
const startTarget = /\b(?:start(?:ed)?|join(?:ed)?|began|begin)(?:\s+(?:work|working))?(?:\s+(?:at|with|for))?\s+(.+)/i;
const independentStart = /(?:,?\s+and\s+|,\s+(?:then\s+)?)(?=(?:what|when|where|who|which|why|how|is|was|were|does|did|do|has|have|can|could|whether|(?:his|her|their|the)\s+(?:salary|compensation|gpa|grade point average|phone number))\b)/i;
const coordination = /\b(?:and|or|as well as)\b/i;
const sharedQuestion = /^(what (?:is|was|are|were)\s+(?:(?:his|her|their|the)\s+)?)(.+?)\s+and\s+(.+?)[?!.]?$/i;
const tracingCoordination = /\b(?:take in and produce|inputs? and outputs?|logs? and (?:live )?telemetry)\b/gi;
const dependentReference = /\b(?:there|former|latter|that (?:school|program|company|job|role)|those|it)\b/i;

function isEmployerStart(question: string): boolean {
  if (!dateQuestion.test(question)) return false;
  if (/\b(?:openai|defense unicorns)(?:'s)?\s+start date[?.]?$/i.test(question)) return true;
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
  if (dateQuestion.test(question)) {
    if (/\b(?:teach(?:ing)?|taught|faculty|professor|instructor)\b/i.test(question) &&
        /\b(?:rit|rochester institute of technology|johns hopkins|georgia (?:tech|institute of technology))\b/i.test(question)) {
      return "a teaching appointment date";
    }
    if (/\bintern(?:ship)?\b/i.test(question)) return "an internship date";
  }

  return unavailableFields.find(([pattern]) => pattern.test(question))?.[1];
}

function focusFor(question: string): Pick<ProfileQuestion, "options" | "evidenceAnswer"> {
  if (/["`]/.test(question)) return { options: {} };
  if (/\b(?:openinference|tracing|telemetry)\b/i.test(question) &&
      /\b(?:python|library|logs?|traces?)\b/i.test(question) &&
      !coordination.test(question.replace(tracingCoordination, ""))) {
    return { options: { focusFactIds: ["current_role_evals"] } };
  }

  if (/\b(?:master(?:['\u2019]s)?|degree|graduate(?:d)?)\b/i.test(question)) {
    const graduate = facts.find((fact) => fact.id === "education_graduate");
    const institutions = graduate?.termGroups?.graduateInstitutions ?? [];
    const query = question.toLowerCase();
    const named = institutions.filter((name) => query.includes(name.toLowerCase()));
    const otherEducation = PROFILE_SECTIONS.find((section) => section.id === "education")
      ?.facts.filter((fact) => fact.id !== graduate?.id) ?? [];
    const otherInstitution = otherEducation.some((fact) => fact.terms.some((term) =>
      query.includes(term.toLowerCase()),
    ));
    if (named.length === 1 && !otherInstitution &&
        !/\b(?:before|after|while|between|compared)\b/i.test(question)) {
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
    // Separate clauses only when the parts are individually grounded or one
    // requests an unavailable field. Preserve unresolved references.
    if (clauses.length > 1 && clauses.length <= 4 &&
        !clauses.slice(1).some((clause) => dependentReference.test(clause)) &&
        (clauses.some(unavailableField) || clauses.every(directProfileEvidence))) {
      return clauses.map((clause, index) => scopeGraduationClause(
        clause.replace(/[.,;!?\s]+$/, "") + "?",
        clauses.slice(0, index),
      ));
    }
    const shared = sharedQuestion.exec(question);
    if (shared && !coordination.test(shared[2]) && !coordination.test(shared[3]) &&
        !dependentReference.test(shared[3]) &&
        (unavailableField(shared[2]) || unavailableField(shared[3]))) {
      return [`${shared[1]}${shared[2]}?`,
        `${shared[1]}${shared[3].replace(/^(?:his|her|their|the)\s+/i, "")}?`];
    }
    return [question];
  });

  // If a request could not be safely split, don't replace a whole compound
  // answer with a refusal just because one field in it is unavailable.
  const seenDirectAnswers = new Set<string>();
  return plannedQuestions.map((question): ProfileQuestion => {
    const compound = /\?\s+\S/.test(question) || independentStart.test(question);
    const joinedTopics = coordination.test(question.replace(/\b(?:month and year|year and month)\b/gi, ""));
    const unavailable = compound || joinedTopics ? undefined : unavailableField(question);
    if (unavailable) {
      return { question, options: {}, refusal: `The public profile does not list ${unavailable}.` };
    }
    const direct = directProfileEvidence(question);
    if (direct) return { question, options: {}, evidenceAnswer: direct };

    const { options, evidenceAnswer } = compound
      ? { options: {}, evidenceAnswer: undefined }
      : focusFor(credentialFollowUp(question, conversationTurns));
    return {
      question,
      options: options.focusFactIds ? options : { conversationTurns },
      ...(evidenceAnswer ? { evidenceAnswer } : {}),
    };
  }).filter((part) => {
    const direct = part.evidenceAnswer ?? part.refusal;
    if (!direct) return true;
    if (seenDirectAnswers.has(direct)) return false;
    seenDirectAnswers.add(direct);
    return true;
  });
}
