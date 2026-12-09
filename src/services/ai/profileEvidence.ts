/** Answer narrowly recognized profile questions with canonical public facts. */

import { PROFILE_SECTIONS, PROFILE_SUBJECT } from "@/config/site";
import type { ConversationTurn } from "@/types";

const facts = new Map(PROFILE_SECTIONS.flatMap(({ facts }) => facts.map((fact) => [fact.id, fact] as const)));
const undergraduateInstitution = /\b(?:rit|rochester institute of technology)\b/i;
const education = /\b(?:rit|rochester institute of technology|undergrad(?:uate)?|bachelor(?:'s)?|major(?:ed)? in)\b/i;
const enrollmentEvent = /\b(?:(?:start(?:ed)?|begin|began|finish(?:ed)?|end(?:ed)?) (?:at|(?:his )?(?:undergrad(?:uate)?(?: studies| program| degree)?|bachelor(?:'s)?(?: degree)?))|(?:attend(?:ed)?|enroll(?:ed)?|graduate(?:d)?) (?:at|from|in)|terminal month|(?:rit|rochester institute of technology) (?:start date|graduation date))\b/i;
const undergraduateField = /\b(?:major(?:ed)? in|(?:did|does) (?:justin|he) stud(?:y|ied)|(?:what|which) degree|which (?:university|school).*bachelor|was (?:justin's|his) bachelor(?:'s)? in)\b/i;
const hopkins = /\bjohns hopkins\b/i;
const georgiaTech = /\bgeorgia (?:tech|institute of technology)\b/i;
const pastEmployer = /\b(?:defense unicorns|(?:after|out of|leaving|separat\w* from) (?:the |his )?(?:military|service)|between his military tenure and openai)\b/i;
const currentEmployment = /^(?:where does (?:justin|he) work|who employs (?:justin|him))\s*(?:now|today)?[?.]?$/i;
const explicitTitle = /^(?:(?:what is|what's) (?:his|justin's) (?:current (?:job title|title|job|role|employer)|(?:job|role|title|employer) (?:now|today))(?: at openai)?|is (?:his|justin's) current title (?:a |an )?senior software engineer(?: at openai)?)[?.]?$/i;
const currentScope = /^what (?:does (?:his|justin's) current (?:job|role) (?:involve|entail)|are the (?:duties|responsibilities) of (?:his|justin's) current (?:job|role))[?.]?$/i;
const nonAtomic = /\b(?:and|or|as well as|then|versus)\b|[?;]\s*\S/i;
const profileQuestion = /^(?:what|when|where|who|which|is|was|did|does|has|tell|give|name|compare|contrast|whether)\b/i;
const publicBenefit = /\b(?:weather forecasting|weather research|public[- ]benefit|volunteer work)\b/i;

function escapePattern(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const subjectNames = [PROFILE_SUBJECT.name, PROFILE_SUBJECT.shortName].map(escapePattern).join("|");
const subjectPossessive = `(?:(?:${subjectNames})'s|${escapePattern(PROFILE_SUBJECT.possessivePronoun)})`;
const personalNameQuestion = new RegExp(
  `^(?:what is|what's) (?:${subjectPossessive} full name|the full name of (?:${subjectNames}))(?: on this (?:site|profile))?[?.]?$`,
  "i",
);
const undergraduateSchoolName = /^(?:what is|what's) (?:rit's full name|the full name of rit|the full name of the (?:school|university) where (?:justin|he) earned (?:his|a) bachelor(?:'s)?(?: degree)?)[?.]?$/i;

function evidence(...ids: string[]): string | undefined {
  const selected = ids.map((id) => facts.get(id)?.text);
  return selected.every(Boolean) ? selected.join(" ") : undefined;
}

function previousUniversity(turns: readonly ConversationTurn[]): string | undefined {
  const previousQuestion = turns.findLast((turn) => turn.role === "user")?.content ?? "";
  if (education.test(previousQuestion) || hopkins.test(previousQuestion) === georgiaTech.test(previousQuestion)) {
    return undefined;
  }
  return hopkins.test(previousQuestion) ? "Johns Hopkins" : "Georgia Tech";
}

export function credentialFollowUp(
  question: string,
  turns: readonly ConversationTurn[],
): string {
  if (!/^did (?:that|it|he) (?:lead to|result in|get|earn|finish|complete)\b[^?;]{0,50}\b(?:degree|master(?:'s)?|program)\??$/i.test(question)) {
    return question;
  }
  const institution = previousUniversity(turns);
  return institution ? `${question.replace(/\?$/, "")} at ${institution}?` : question;
}

export function scopeGraduationClause(question: string, earlierClauses: readonly string[]): string {
  const preceding = earlierClauses.join(" ");
  const implicitGraduation = /^(?:when|what (?:month|year|date)) (?:did|was) (?:he|justin) (?:graduate|finish|complete (?:his )?degree)[?.]?$/i;
  if (implicitGraduation.test(question) && undergraduateInstitution.test(preceding) &&
      !hopkins.test(preceding) && !georgiaTech.test(preceding)) {
    return `${question.replace(/[?.]$/, "")} at RIT?`;
  }
  return question;
}

export function directProfileEvidence(question: string): string | undefined {
  if (!profileQuestion.test(question) || /["`]/.test(question)) return undefined;

  // A comparison or a shared predicate can ask for both jobs without
  // forming two standalone questions.
  if (/^(?:contrast|compare) (?:his|justin's) (?:job|role|work)(?: today| now)? (?:with|to|and) (?:his )?(?:work|role|job) at defense unicorns[?.]?$/i.test(question) ||
      /^(?:give me |what (?:is|was) )?(?:his|justin's) employer (?:now|today) and (?:right )?after (?:the )?military[?.]?$/i.test(question)) {
    return evidence("current_role_title", "experience_previous_role");
  }
  if (/^(?:name|list|give me) (?:justin's|his) (?:two |both )?(?:service|military) branches and (?:the )?(?:military )?(?:applications|tools|projects) he built\b[^?;]*[?.]?$/i.test(question)) {
    return evidence("experience_veteran", "projects_service");
  }

  if (/^(?:what (?:did he study|fields did he study|areas did)|compare his (?:fields|studies))\b/i.test(question) &&
      /\b(?:versus|compared (?:to|with)|and)\b/i.test(question) && education.test(question) &&
      (hopkins.test(question) !== georgiaTech.test(question))) {
    const institution = hopkins.test(question) ? hopkins : georgiaTech;
    const studies = facts.get("education_graduate")?.text.split(/(?<=\.)\s+/)
      .find((sentence) => institution.test(sentence));
    const undergraduate = evidence("education_rit");
    if (studies && undergraduate) return `${studies} ${undergraduate}`;
  }

  const atomic = question.replace(/\b(?:month and year|year and month|enterprise and web development|between his military tenure and openai)\b/gi, "");
  if (nonAtomic.test(atomic)) return undefined;

  if (personalNameQuestion.test(question)) return PROFILE_SUBJECT.name;
  if (undergraduateSchoolName.test(question)) return evidence("education_rit");
  if (/^(?:where (?:is|does) (?:justin|he) (?:based|live)|is (?:justin|he) based in\b|what (?:is (?:his|justin's) home state|state does (?:justin|he) live in|does the public profile list as his home state))/i.test(question) &&
      !/\b(?:previously|before|formerly|years? ago|when|in \d{4})\b/i.test(question)) {
    return evidence("identity_location");
  }
  if (!hopkins.test(question) && !georgiaTech.test(question) && education.test(question) &&
      (enrollmentEvent.test(question) || undergraduateField.test(question)) &&
      !/\b(?:employ(?:ment|ed)?|intern(?:ship)?|teach(?:ing)?|taught|faculty|professor|instructor|ceremony)\b/i.test(question)) {
    return evidence("education_rit");
  }
  if (pastEmployer.test(question) && !/\b(?:now|today|currently)\b/i.test(question) &&
      /\b(?:employer|civilian job|first job|which company|what (?:job|role)|job title)\b/i.test(question)) {
    return evidence("experience_previous_role");
  }
  if (currentScope.test(question)) return evidence("current_role_scope");
  if ((currentEmployment.test(question) || explicitTitle.test(question)) && !pastEmployer.test(question)) {
    return evidence("current_role_title");
  }
  if (/\b(?:veteran|military branches|service branches|branches of the military|rank category|an officer)\b/i.test(question) &&
      !/\b(?:date|year|how long|specifically|rank of|service number|deployment|combat|deployed|built|developed)\b/i.test(question)) {
    return evidence("experience_veteran");
  }
  if (/\btracing standard\b/i.test(question) && /\b(?:python|codex|tracing package)\b/i.test(question)) {
    return evidence("current_role_evals");
  }
  if ((publicBenefit.test(question) || /\b(?:the lab's university|which university lab)\b/i.test(question)) &&
      /\b(?:advis\w*|focus|organization|work|university|problem)\b/i.test(question) &&
      !/\b(?:when|budget|amount|email|how long|cost|apply|contact|paid|impact|results|how many)\b/i.test(question)) {
    return evidence("experience_public_benefit");
  }
  if (/\bstrengths?\b/i.test(question) && /\b(?:designing systems|kind of delivery)\b/i.test(question)) return evidence("skills_strengths");
  return undefined;
}
