/**
 * AI context provider.
 * Generates browser-only profile Q&A prompts with section retrieval.
 */

import { MODEL_CONTEXT_LIMIT } from "@/config/models";
import { CHATBOT_CONFIG, MAX_SINGLE_MESSAGE_LENGTH } from "@/config/prompts";
import {
  PERSONAL_CONTEXT,
  PROFILE_SECTIONS,
  PROFILE_SUBJECT,
  type ProfileSection,
  type ProfileSubject,
} from "@/config/site";
import type { ChatMessage, ConversationTurn } from "@/types";

const ESTIMATED_CHARS_PER_TOKEN = 4;
const PROMPT_SAFETY_MARGIN_TOKENS = 48;
const TOKEN_DENSE_CHARACTER_WEIGHT = 4;
const MAX_HISTORY_TURNS = 6;
const MAX_RETRIEVAL_QUESTION_CHARACTERS = 320;
const PROFILE_CONTEXT_SECTIONS: readonly ProfileSection[] = PROFILE_SECTIONS;

export interface ResponseValidation {
  isValid: boolean;
  issues: string[];
}

export interface PromptBudgetOptions {
  conversationTurns?: readonly ConversationTurn[];
  contextLimit?: number;
  focusFactIds?: readonly string[];
}

export interface PromptTokenizer {
  readonly model_max_length: number;
  encode(text: string): number[];
}

export interface PromptBudget {
  personalContext: string;
  isPersonalContextTrimmed: boolean;
  overBudgetPersonalContextCharacters: number;
  trimmedPersonalContextCharacters: number;
  inputCharacterLimit: number;
  isInputTrimmed: boolean;
  trimmedInputCharacters: number;
  estimatedPromptTokens: number;
  maxPromptCharacters: number;
  selectedProfileSectionIds: string[];
  includedConversationTurns: number;
  isHistoryTrimmed: boolean;
  trimmedHistoryTurns: number;
}

export interface PersonalContextBudget {
  text: string;
  isTrimmed: boolean;
  overBudgetCharacters: number;
  trimmedCharacters: number;
  selectedProfileSectionIds: string[];
}

export interface ProfileSectionSelection {
  section: ProfileSection;
  score: number;
}

interface InputTrimResult {
  text: string;
  isTrimmed: boolean;
  trimmedCharacters: number;
}

interface PromptContext {
  personalContextBudget: PersonalContextBudget;
  conversationTurns: ConversationTurn[];
  trimmedHistoryTurns: number;
}

function getMaxPromptCharacters(contextLimit: number = MODEL_CONTEXT_LIMIT): number {
  return Math.max(
    0,
    (contextLimit - PROMPT_SAFETY_MARGIN_TOKENS) * ESTIMATED_CHARS_PER_TOKEN
  );
}

function getInputCharacterWeight(character: string): number {
  const codePoint = character.codePointAt(0) ?? 0;
  return codePoint >= 32 && codePoint <= 126
    ? 1
    : TOKEN_DENSE_CHARACTER_WEIGHT;
}

function trimInputToBudget(text: string, maxBudget: number): InputTrimResult {
  let usedBudget = 0;
  let endIndex = 0;

  for (const character of text) {
    const nextBudget = usedBudget + getInputCharacterWeight(character);
    if (nextBudget > maxBudget) {
      break;
    }

    usedBudget = nextBudget;
    endIndex += character.length;
  }

  const trimmedText = text.slice(0, endIndex).trimEnd();

  return {
    text: trimmedText,
    isTrimmed: trimmedText.length < text.length,
    trimmedCharacters: text.length - trimmedText.length,
  };
}

function cleanRawInput(input?: string): string {
  if (!input) return "";

  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/`/g, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSearchText(text: string): string {
  return cleanRawInput(text).toLowerCase();
}

function tokenize(text: string): string[] {
  return normalizeSearchText(text).match(/[a-z0-9]+(?:\/[a-z0-9]+)?/g) ?? [];
}

function getKeywordScore(keyword: string, searchText: string, tokens: Set<string>): number {
  const normalizedKeyword = normalizeSearchText(keyword);
  if (!normalizedKeyword) {
    return 0;
  }

  if (normalizedKeyword.includes(" ")) {
    return searchText.includes(normalizedKeyword) ? 6 : 0;
  }

  return tokens.has(normalizedKeyword) ? 3 : 0;
}

function getSectionText(section: ProfileSection): string {
  return `${section.title}: ${section.facts.map((fact) => fact.text).join(" ")}`;
}

function getProfileContextText(sections: readonly ProfileSection[]): string {
  return sections.map((section) => getSectionText(section)).join("\n\n");
}

function buildHistoryText(conversationTurns: readonly ConversationTurn[]): string {
  if (conversationTurns.length === 0) {
    return "";
  }

  const lines = conversationTurns.map((turn) => {
    const role = turn.role === "assistant" ? "Assistant" : "User";
    return `${role}: ${turn.content}`;
  });

  return `\n\nRecent conversation:\n${lines.join("\n")}`;
}

export function getProfileIdentityContext(
  subject: ProfileSubject = PROFILE_SUBJECT
): string {
  if (subject.shortName === subject.name) {
    return `This profile is about ${subject.name}.`;
  }
  return `${subject.shortName} refers to ${subject.name}.`;
}

function buildPrompt(
  personalContext: string,
  question: string,
  conversationTurns: readonly ConversationTurn[] = []
): string {
  return `${CHATBOT_CONFIG.systemPrompt}

Context:
${getProfileIdentityContext()}
${personalContext}${buildHistoryText(conversationTurns)}

Question:
${question}

Answer:`;
}

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / ESTIMATED_CHARS_PER_TOKEN);
}

function sanitizeConversationTurns(
  conversationTurns: readonly ConversationTurn[] = []
): ConversationTurn[] {
  return conversationTurns
    .filter((turn) => turn.content.trim().length > 0)
    .slice(-MAX_HISTORY_TURNS)
    .map((turn) => ({
      role: turn.role,
      content: cleanRawInput(turn.content),
    }))
    .filter((turn) => turn.content.length > 0);
}

export function getRecentConversationTurns(
  messages: readonly ChatMessage[],
  limit: number = MAX_HISTORY_TURNS
): ConversationTurn[] {
  return messages
    .filter((message) => message.content.trim().length > 0)
    .slice(-limit)
    .map((message) => ({
      role: message.type === "ai" ? "assistant" : "user",
      content: message.content,
    }));
}

export function rankProfileSections(
  question: string,
  conversationTurns: readonly ConversationTurn[] = []
): ProfileSectionSelection[] {
  const searchText = normalizeSearchText(
    [
      question,
      ...conversationTurns.map((turn) => turn.content),
    ].join(" ")
  );
  const tokens = new Set(tokenize(searchText));

  return PROFILE_CONTEXT_SECTIONS.map((section) => {
    let score = section.priority / 1000;
    if (section.alwaysInclude) {
      score += 10_000;
    }

    for (const keyword of section.keywords) {
      score += getKeywordScore(keyword, searchText, tokens);
    }

    for (const fact of section.facts) {
      score += getKeywordScore(fact.text, searchText, tokens) / 2;
      for (const keyword of fact.keywords ?? []) {
        score += getKeywordScore(keyword, searchText, tokens);
      }
    }

    return { section, score };
  }).sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return right.section.priority - left.section.priority;
  });
}

function getSelectedContextBudget(sections: readonly ProfileSection[]): PersonalContextBudget {
  const text = getProfileContextText(sections);
  const selectedProfileSectionIds = sections.map((section) => section.id);
  const overBudgetCharacters = Math.max(0, PERSONAL_CONTEXT.length - text.length);

  return {
    text,
    isTrimmed: selectedProfileSectionIds.length < PROFILE_CONTEXT_SECTIONS.length,
    overBudgetCharacters,
    trimmedCharacters: overBudgetCharacters,
    selectedProfileSectionIds,
  };
}

function canFitPrompt(
  sections: readonly ProfileSection[],
  question: string,
  conversationTurns: readonly ConversationTurn[],
  contextLimit: number
): boolean {
  const prompt = buildPrompt(
    getProfileContextText(sections),
    question,
    conversationTurns
  );
  return prompt.length <= getMaxPromptCharacters(contextLimit);
}

/** Keep a contiguous suffix of whole exchanges; never replay an orphaned reply. */
function fitRecentExchanges(
  turns: readonly ConversationTurn[],
  fits: (history: readonly ConversationTurn[]) => boolean,
): ConversationTurn[] {
  const exchanges: ConversationTurn[][] = [];
  for (const turn of turns) {
    if (turn.role === "user") exchanges.push([turn]);
    else exchanges.at(-1)?.push(turn);
  }

  let kept: ConversationTurn[] = [];
  for (let index = exchanges.length - 1; index >= 0; index -= 1) {
    const exchange = exchanges[index];
    const candidate = [...exchange, ...kept];
    if (!fits(candidate)) {
      // If just the latest answer is too large, preserve the recent user
      // question as a follow-up anchor rather than admitting older turns.
      if (!kept.length && fits([exchange[0]])) return [exchange[0]];
      break;
    }
    kept = candidate;
  }
  return kept;
}

function buildPromptContext(
  userInput: string,
  options: PromptBudgetOptions = {}
): PromptContext {
  const contextLimit = options.contextLimit ?? MODEL_CONTEXT_LIMIT;
  const questionForRetrieval = trimInputToBudget(
    cleanRawInput(userInput),
    MAX_RETRIEVAL_QUESTION_CHARACTERS
  ).text;
  const conversationTurns = sanitizeConversationTurns(options.conversationTurns);
  const rankedSections = rankProfileSections(questionForRetrieval, conversationTurns);
  const selectedSections: ProfileSection[] = [];

  for (const { section } of rankedSections.filter(
    (selection) => selection.section.alwaysInclude
  )) {
    selectedSections.push(section);
  }

  const selectedConversationTurns = fitRecentExchanges(
    conversationTurns,
    (history) => canFitPrompt(selectedSections, "", history, contextLimit),
  );

  for (const { section } of rankedSections) {
    if (section.alwaysInclude || selectedSections.includes(section)) {
      continue;
    }

    const candidateSections = [...selectedSections, section];
    if (
      canFitPrompt(
        candidateSections,
        "",
        selectedConversationTurns,
        contextLimit
      )
    ) {
      selectedSections.push(section);
    }
  }

  return {
    personalContextBudget: getSelectedContextBudget(selectedSections),
    conversationTurns: selectedConversationTurns,
    trimmedHistoryTurns: Math.max(
      0,
      (options.conversationTurns?.length ?? 0) - selectedConversationTurns.length,
    ),
  };
}

export function getPersonalContextBudget(
  userInput: string = "",
  options: PromptBudgetOptions = {}
): PersonalContextBudget {
  return buildPromptContext(userInput, options).personalContextBudget;
}

export function getInputCharacterLimit(
  personalContext?: string,
  conversationTurns: readonly ConversationTurn[] = [],
  contextLimit: number = MODEL_CONTEXT_LIMIT
): number {
  const contextText = personalContext ?? getPersonalContextBudget().text;
  const promptWithoutQuestion = buildPrompt(
    contextText,
    "",
    sanitizeConversationTurns(conversationTurns)
  );
  const remainingCharacters =
    getMaxPromptCharacters(contextLimit) - promptWithoutQuestion.length;

  return Math.max(
    0,
    Math.min(MAX_SINGLE_MESSAGE_LENGTH, remainingCharacters)
  );
}

export function getPromptBudget(
  userInput: string = "",
  options: PromptBudgetOptions = {}
): PromptBudget {
  const contextLimit = options.contextLimit ?? MODEL_CONTEXT_LIMIT;
  const promptContext = buildPromptContext(userInput, options);
  const inputCharacterLimit = getInputCharacterLimit(
    promptContext.personalContextBudget.text,
    promptContext.conversationTurns,
    contextLimit
  );
  const inputBudget = trimInputToBudget(
    cleanRawInput(userInput),
    inputCharacterLimit
  );
  const prompt = buildPrompt(
    promptContext.personalContextBudget.text,
    inputBudget.text,
    promptContext.conversationTurns
  );

  return {
    personalContext: promptContext.personalContextBudget.text,
    isPersonalContextTrimmed: promptContext.personalContextBudget.isTrimmed,
    overBudgetPersonalContextCharacters:
      promptContext.personalContextBudget.overBudgetCharacters,
    trimmedPersonalContextCharacters:
      promptContext.personalContextBudget.trimmedCharacters,
    inputCharacterLimit,
    isInputTrimmed: inputBudget.isTrimmed,
    trimmedInputCharacters: inputBudget.trimmedCharacters,
    estimatedPromptTokens: estimateTokenCount(prompt),
    maxPromptCharacters: getMaxPromptCharacters(contextLimit),
    selectedProfileSectionIds:
      promptContext.personalContextBudget.selectedProfileSectionIds,
    includedConversationTurns: promptContext.conversationTurns.length,
    isHistoryTrimmed: promptContext.trimmedHistoryTurns > 0,
    trimmedHistoryTurns: promptContext.trimmedHistoryTurns,
  };
}

/**
 * The inference pipeline truncates at the loaded tokenizer's limit. Fit the
 * full question and answer marker first, then add whole sections and turns.
 */
export function buildTokenBoundedPrompt(
  input: string,
  options: PromptBudgetOptions,
  tokenizer: PromptTokenizer,
): { prompt: string; trimmedProfileCharacters: number } {
  const question = cleanRawInput(input);
  const limit = Math.min(
    options.contextLimit ?? MODEL_CONTEXT_LIMIT,
    tokenizer.model_max_length,
  );
  const turns = sanitizeConversationTurns(options.conversationTurns);
  const focus = new Set(options.focusFactIds ?? []);
  const retrievalQuestion = trimInputToBudget(question, MAX_RETRIEVAL_QUESTION_CHARACTERS).text;
  const currentMatches = rankProfileSections(retrievalQuestion);
  const isFollowUp = /\b(?:there|that (?:company|role|school|program|project)|those|former|latter)\b/i.test(question);
  const hasCurrentMatch = currentMatches.some(({ section, score }) => !section.alwaysInclude && score >= 3);
  const latestQuestion = turns.findLast((turn) => turn.role === "user");
  const ranked = (latestQuestion && (isFollowUp || !hasCurrentMatch)
    ? rankProfileSections(retrievalQuestion, [latestQuestion])
    : currentMatches
  ).flatMap((selection) => {
    if (!focus.size || selection.section.alwaysInclude) return [selection];
    const facts = selection.section.facts.filter((fact) => focus.has(fact.id));
    return facts.length ? [{ ...selection, section: { ...selection.section, facts } }] : [];
  });
  const sections = ranked
    .filter(({ section }) => section.alwaysInclude)
    .map(({ section }) => section);
  const fits = (context: readonly ProfileSection[], history: readonly ConversationTurn[]) =>
    tokenizer.encode(buildPrompt(getProfileContextText(context), question, history)).length <= limit;

  if (!fits(sections, [])) {
    throw new RangeError("The question exceeds the model's token limit. Try a shorter question.");
  }

  const addSection = (section: ProfileSection, history: readonly ConversationTurn[]) => {
    if (!sections.includes(section) && fits([...sections, section], history)) {
      sections.push(section);
    }
  };

  // Requested evidence gets first claim on space. Dropping unrelated
  // background is routine retrieval, not a profile warning.
  const required = ranked
    .filter(({ section, score }) => !section.alwaysInclude && (focus.size > 0 || score >= 3))
    .map(({ section }) => section);
  for (const section of required) addSection(section, []);

  const selectedTurns = fitRecentExchanges(turns, (history) => fits(sections, history));
  for (const { section } of ranked) addSection(section, selectedTurns);

  const omittedRequired = required.filter((section) => !sections.includes(section));
  return {
    prompt: buildPrompt(getProfileContextText(sections), question, selectedTurns),
    trimmedProfileCharacters: getProfileContextText(omittedRequired).length,
  };
}

/**
 * Generate a prompt for Teapot-style context question answering.
 */
export function generatePrompt(
  userInput: string,
  options: PromptBudgetOptions = {},
): string {
  const contextLimit = options.contextLimit ?? MODEL_CONTEXT_LIMIT;
  const promptContext = buildPromptContext(userInput, options);
  const question = cleanInput(
    userInput,
    getInputCharacterLimit(
      promptContext.personalContextBudget.text,
      promptContext.conversationTurns,
      contextLimit
    )
  );

  return buildPrompt(
    promptContext.personalContextBudget.text,
    question,
    promptContext.conversationTurns
  );
}

/**
 * Sanitize user input.
 */
export function getMessageInputBudget(
  input?: string,
  maxCharacters: number = MAX_SINGLE_MESSAGE_LENGTH,
): InputTrimResult {
  return trimInputToBudget(cleanRawInput(input), maxCharacters);
}

export function cleanInput(input?: string, maxCharacters?: number): string {
  return getMessageInputBudget(input, maxCharacters).text;
}
