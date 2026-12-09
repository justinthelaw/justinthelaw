/** Answer narrowly recognized profile questions with canonical public facts. */

import { PROFILE_SECTIONS, PROFILE_SUBJECT } from "@/config/site";
import type { ConversationTurn } from "@/types";

const facts = new Map(PROFILE_SECTIONS.flatMap(({ facts }) => facts.map((fact) => [fact.id, fact] as const)));

function escapePattern(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function alternation(terms: readonly string[]): string {
  const alternatives = [...new Set(terms)]
    .filter((term) => term.trim().length > 0)
    .sort((left, right) => right.length - left.length)
    .map(escapePattern);
  return alternatives.length ? `(?:${alternatives.join("|")})` : "(?!)";
}

function aliases(id: string, field: string): readonly string[] {
  return facts.get(id)?.entityAliases?.[field] ?? [];
}

const currentEmployers = aliases("current_role_title", "employer");
const previousEmployers = aliases("experience_previous_role", "employer");
const undergraduateNames = aliases("education_rit", "institution");
const graduateNames = ["institutionOne", "institutionTwo"]
  .map((field) => aliases("education_graduate", field))
  .filter((terms) => terms.length > 0);
const graduateAliasGroups = graduateNames.map((terms) => ({
  name: terms[0],
  pattern: new RegExp(`\\b${alternation(terms)}\\b`, "i"),
}));
const undergraduate = alternation(undergraduateNames);
const undergraduateInstitution = new RegExp(`\\b${undergraduate}\\b`, "i");
const education = (question: string): boolean =>
  undergraduateInstitution.test(question) || /\b(?:undergrad(?:uate)?|bachelor(?:'s)?|major(?:ed)? in)\b/i.test(question);

const names = [PROFILE_SUBJECT.name, PROFILE_SUBJECT.shortName];
const subjectNames = alternation(names);
const subject = alternation([...names, PROFILE_SUBJECT.subjectPronoun]);
const object = alternation([...names, PROFILE_SUBJECT.objectPronoun]);
const possessive = alternation([...names.map((name) => `${name}'s`), PROFILE_SUBJECT.possessivePronoun]);
const currentEmployer = alternation(currentEmployers);
const previousEmployer = alternation(previousEmployers);
const previousTitle = alternation(aliases("experience_previous_role", "title"));
const allEmployers = alternation([...currentEmployers, ...previousEmployers]);

const educationSubject = new RegExp(
  `^(?:(?:when|what (?:month|year|date)(?: and (?:month|year))?|what|(?:what|which) (?:degree|field|major)) (?:did|does) ${subject} (?:start|begin|finish|end|attend|enroll|graduate|earn|get|complete|major|study)\\b|(?:what|which|when|was)\\b[^?;]{0,55}\\b${possessive} (?:undergrad(?:uate)?(?: degree| studies)?|bachelor(?:'s)?(?: degree)?|major|graduation(?: date)?|${undergraduate} (?:start date|graduation date))\\b)`, "i",
);

const enrollmentEvent = new RegExp(
  `\\b(?:(?:start(?:ed)?|begin|began|finish(?:ed)?|end(?:ed)?) (?:at|(?:${possessive} )?(?:undergrad(?:uate)?(?: studies| program| degree)?|bachelor(?:'s)?(?: degree)?))|(?:attend(?:ed)?|enroll(?:ed)?|graduate(?:d)?) (?:at|from|in)|terminal month|${undergraduate} (?:start date|graduation date))\\b`, "i",
);
const undergraduateField = new RegExp(
  `\\b(?:major(?:ed)? in|(?:did|does) ${subject} study|(?:what|which) degree|which (?:university|school).*bachelor|was ${possessive} bachelor(?:'s)? in)\\b`, "i",
);
const careerBetween = `between ${possessive} military tenure and ${currentEmployer}`;
const militaryDeparture = `(?:after (?:separat(?:ing|ion) from |leaving )?|out of )(?:the |${possessive} )?(?:military|service)`;
const atPreviousEmployer = new RegExp(
  `^what (?:was|were) ${possessive} (?:job title|role|job) at ${previousEmployer}[?.]?$`, "i",
);
const afterMilitary = new RegExp(
  `^(?:which (?:employer|company) was ${careerBetween}|what (?:was ${possessive} (?:first job|job title|job|role|employer|civilian job)|(?:job|role) did ${subject} (?:take|have)|did ${subject} do) (?:right )?${militaryDeparture})[?.]?$`, "i",
);
const roleAfterEmployer = new RegExp(
  `^what was ${possessive} first job (?:right )?after (?:leaving )?(${previousEmployer})[?.]?$`, "i",
);
const managerTitle = new RegExp(
  `^what (?:is|was) ${possessive} (?:manager|supervisor)'s (?:job title|title|role) at ${allEmployers}[?.]?$`, "i",
);
const namedStudyQuestion = new RegExp(`^what did ${subject} (?:major in|study) at `, "i");
const dateQuestion = /^(?:when|what (?:month|year|date|was the terminal month))\b/i;
const institutionTarget = /\b(?:at|from)\s+([^?.;!]{1,100})[?.!]?$/i;
const studyQualifier = /\s+(?:as|during|while|when)\b/i;
const graduateStudyQualifier = `(?: as a graduate student| during ${possessive} graduate studies)?`;
const undergraduateCredential = /\b(?:undergrad(?:uate)? degree|bachelor(?:'s)?(?: degree)?)\b/i;
const graduateCredential = /\b(?:master(?:'s)? degree|doctoral degree|doctorate|ph\.?d\.?|graduate degree)\b/i;
const outsideUndergraduatePeriod = new RegExp(
  `\\b(before|prior to|after|following) (?:attending |enrolling at |starting at |going to |graduating from |leaving )?${undergraduate}[?.]?$`, "i",
);
const graduateSchool = alternation(graduateNames.flat());
const graduateCredentialSubject = new RegExp(
  `\\b(?:did|does|has|had) (?:${subject} (?:get|earn|receive|finish|complete|pursue|hold|graduate|study|attend)\\b|${graduateSchool} (?:award|grant|give) ${object}\\b|${possessive} (?:${graduateSchool}|graduate studies|masters?)\\b|(?:that|it) (?:lead to|result in)\\b)`, "i",
);
const genericUndergraduateCredential = new RegExp(
  `^did ${subject} (?:earn|get|complete|finish) (?:a |an |${possessive} )?(?:bachelor(?:'s)? degree|undergrad(?:uate)? degree)(?: (?:at|from) ${undergraduate})?[?.]?$`, "i",
);
const knownInstitution = new RegExp(`^${alternation([...undergraduateNames, ...graduateNames.flat()])}$`, "i");
const employmentContrast = new RegExp(
  `^(?:contrast|compare) ${possessive} (?:job|role|work)(?: today| now)? (?:with|to|and) (?:${possessive} )?(?:work|role|job) at ${previousEmployer}[?.]?$`, "i",
);
const employersBeforeAndAfter = new RegExp(
  `^(?:give me |what (?:is|was) )?${possessive} employer (?:now|today) and (?:right )?after (?:the )?military[?.]?$`, "i",
);
const currentEmployment = new RegExp(
  `^(?:where does ${subject} work|who employs ${object})\\s*(?:now|today)?[?.]?$`, "i",
);
const explicitTitle = new RegExp(
  `^(?:(?:what is|what's) ${possessive} (?:current (?:job title|title|job|role|employer)|(?:job|role|title|employer) (?:now|today))(?: at ${currentEmployer})?|is ${possessive} current title (?:a |an )?${previousTitle}(?: at ${currentEmployer})?)[?.]?$`, "i",
);
const currentScope = new RegExp(
  `^what (?:does ${possessive} current (?:job|role) (?:involve|entail)|are the (?:duties|responsibilities) of ${possessive} current (?:job|role))[?.]?$|^how does ${subject} help enterprise teams[?.]?$`, "i",
);
const personalNameQuestion = new RegExp(
  `^(?:what is|what's) (?:${possessive} full name|the full name of ${subjectNames})(?: on this (?:site|profile))?[?.]?$`, "i",
);
const undergraduateSchoolName = new RegExp(
  `^(?:what is|what's) (?:${undergraduate}'s full name|the full name of ${undergraduate}|the full name of the (?:school|university) where ${subject} earned (?:${possessive}|a) bachelor(?:'s)?(?: degree)?)[?.]?$`, "i",
);
const locationQuestion = new RegExp(
  `^(?:where (?:is|does) ${subject} (?:based|live)|is ${subject} based in\\b|what (?:is ${possessive} home state|state does ${subject} live in|does the public profile list as ${possessive} home state))`, "i",
);
const tracingTarget = new RegExp(
  `^(?:what|which) tracing standard does ${possessive} (?:Python (?:tracing |observability )?|tracing )(?:package|library) (?:target|use|implement|support)[?.]?$`, "i",
);
const strengthsQuestion = new RegExp(
  `^(?:what technical strength relates to designing systems|what kind of delivery beyond regular software engineering is named in ${possessive} strengths)[?.]?$`, "i",
);
const priorMilitaryWork = new RegExp(
  `^(?:name|list|give me) ${possessive} (?:two |both )?(?:service|military) branches and (?:the )?(?:military )?(?:applications|tools|projects) ${subject} built(?: (?:during (?:military )?service|for (?:radio|orbital|radio and orbital) work))?[?.]?$`, "i",
);
const implicitGraduation = new RegExp(
  `^(?:when|what (?:month|year|date)) (?:did|was) ${subject} (?:graduate|finish|complete (?:${possessive} )?degree)[?.]?$`, "i",
);
const studyComparisonHead = new RegExp(
  `^(?:what (?:did ${subject} study|fields did ${subject} study)|compare ${possessive} (?:fields|studies))\\s+`, "i",
);
const genericUndergraduate = /^as (?:an? )?undergrad(?:uate)?$/i;
const veteranQuestion = new RegExp(`^(?:is|was) ${subject} (?:a |an )?(?:(?:U\\.S\\. )?military )?veteran[?.]?$|^(?:is|was) ${subject} an officer[?.]?$`, "i");
const militaryBranches = new RegExp(
  `^(?:(?:which|what) (?:military branches|service branches|branches of the military) did ${subject} (?:join|serve in)|what (?:are|were) ${possessive} (?:military|service) branches)[?.]?$`, "i",
);
const relativeService = new RegExp(
  `^(?:is|was) (${possessive} (?:father|mother|parent|spouse|partner|brother|sister)) (?:a |an )?(?:military )?veteran[?.]?$`, "i",
);
const contrastSeparator = /\s+(?:versus|compared (?:to|with)|and)\s+/i;
const earlierMilitaryRole = new RegExp(
  `^what was ${possessive} (?:job title|role) (?:before|prior to) (?:${previousEmployer}|(?:join(?:ing)?|start(?:ing)? at) ${previousEmployer}|leaving (?:the )?military)[?.]?$`, "i",
);
const graduateStudyQuestion = new RegExp(
  `^what did ${subject} study at ${alternation(graduateNames.flat())}${graduateStudyQualifier}[?.]?$`, "i",
);
const undergraduateProjects = new RegExp(
  `^(?:what|which) (?:tools|projects|applications|software) did ${subject} (?:build|develop|make) (?:as (?:an? )?undergrad(?:uate)?|during ${possessive} undergrad(?:uate)? studies)[?.]?$`, "i",
);
const intratopicCoordination = new RegExp(`\\b(?:month and year|year and month|${careerBetween})\\b`, "gi");
const employerNounDate = new RegExp(`\\b${allEmployers}(?:'s)?\\s+start date[?.]?$`, "i");
const employerAfterVerb = new RegExp(`^${allEmployers}(?=[\\s?.!,]|$)`, "i");
const startTarget = /\b(?:start(?:ed)?|join(?:ed)?|began|begin)(?:\s+(?:work|working))?(?:\s+(?:at|with|for))?\s+(.+)/i;
const nonAtomic = /\b(?:and|or|as well as|then|versus)\b|[?;]\s*\S/i;
const profileQuestion = /^(?:what|when|where|who|which|is|was|did|does|has|tell|give|name|compare|contrast|whether|how)\b/i;
const advisoryWork = `(?:public[- ]benefit|volunteer|advisory) work`;
const publicBenefit = new RegExp(`\\b(?:weather forecasting|weather research|${advisoryWork})\\b`, "i");
const volunteerField = new RegExp(
  `^(?:what (?:problem|topic) did ${possessive} ${advisoryWork} focus on|which organization enabled ${possessive} ${advisoryWork}|what was the lab's university|which university lab did ${subject} advis(?:e|e for)|what (?:is|was) ${possessive} ${advisoryWork}|(?:(?:does|did) ${subject} advise(?: anyone)?|whether ${subject} advises) on weather forecasting)[?.]?$`, "i",
);
const reversedAdvisoryRole = new RegExp(
  `^what did (?:the )?[^?,;]{1,60} lab advise ${object} to change about ${possessive} weather research[?.]?$`, "i",
);
const volunteerUnknowns = /^(?:what|which) (awards|challenges)\b/i;

function evidence(...ids: string[]): string | undefined {
  const selected = ids.map((id) => facts.get(id)?.text);
  return selected.every(Boolean) ? selected.join(" ") : undefined;
}

function matchingGraduateInstitutions(question: string): typeof graduateAliasGroups {
  return graduateAliasGroups.filter(({ pattern }) => pattern.test(question));
}

export function mentionsProfileInstitution(question: string): boolean {
  return undergraduateInstitution.test(question) || matchingGraduateInstitutions(question).length > 0;
}

function requestedInstitution(question: string): string | undefined {
  return institutionTarget.exec(question)?.[1]?.split(studyQualifier, 1)[0]?.trim();
}

export function unavailableEntityField(question: string): string | undefined {
  if (educationSubject.test(question) && !nonAtomic.test(question.replace(intratopicCoordination, ""))) {
    const timeRelation = outsideUndergraduatePeriod.exec(question)?.[1]?.toLowerCase();
    if (timeRelation && /^(?:before|prior to)$/.test(timeRelation)) return `studies before ${undergraduateNames[0]}`;
    if (timeRelation) return undefined;
    const institution = requestedInstitution(question);
    if (institution && undergraduateInstitution.test(institution) && knownInstitution.test(institution) &&
        graduateCredential.test(question)) {
      return `a graduate degree at ${institution}`;
    }
  }
  const namedStudy = namedStudyQuestion.test(question);
  const enrollmentDate = educationSubject.test(question) && education(question) && dateQuestion.test(question) && enrollmentEvent.test(question);
  if ((namedStudy || enrollmentDate) && !nonAtomic.test(question.replace(intratopicCoordination, ""))) {
    const institution = requestedInstitution(question);
    if (institution && !knownInstitution.test(institution)) {
      return `${namedStudy ? "studies" : "enrollment dates"} at ${institution}`;
    }
  }
  const volunteerField = publicBenefit.test(question) && volunteerUnknowns.exec(question)?.[1];
  if (volunteerField) return `${volunteerField} from the advisory work`;
  const relative = relativeService.exec(question)?.[1];
  if (relative) return `${relative}'s military service`;
  const employer = roleAfterEmployer.exec(question)?.[1];
  if (employer) return `the first job after ${employer}`;
  if (managerTitle.test(question)) return "the manager's job title";
  return undefined;
}

export function asksForUndergraduateProjects(question: string): boolean {
  return undergraduateProjects.test(question);
}

export function namesEmployerInStartDateQuestion(question: string): boolean {
  const target = startTarget.exec(question)?.[1]?.trim() ?? "";
  return employerNounDate.test(question) || employerAfterVerb.test(target);
}

export function refersToProfileGraduateCredential(question: string): boolean {
  return graduateCredentialSubject.test(question);
}

export function mentionsUndergraduateCredential(question: string): boolean {
  return undergraduateCredential.test(question);
}

export function credentialFollowUp(
  question: string,
  turns: readonly ConversationTurn[],
): string {
  if (mentionsUndergraduateCredential(question) || !/^did (?:that|it|he|she|they) (?:lead to|result in|get|earn|finish|complete)\b[^?;]{0,50}\b(?:degree|master(?:'s)?|program)\??$/i.test(question)) {
    return question;
  }
  const previousQuestion = turns.findLast((turn) => turn.role === "user")?.content ?? "";
  const institutions = matchingGraduateInstitutions(previousQuestion);
  return institutions.length === 1 && !education(previousQuestion)
    ? `${question.replace(/\?$/, "")} at ${institutions[0].name}?`
    : question;
}

export function scopeGraduationClause(question: string, earlierClauses: readonly string[]): string {
  const preceding = earlierClauses.join(" ");
  if (implicitGraduation.test(question) && undergraduateInstitution.test(preceding) &&
      matchingGraduateInstitutions(preceding).length === 0) {
    return `${question.replace(/[?.]$/, "")} at ${undergraduateNames[0]}?`;
  }
  return question;
}

function graduateStudies(institution: (typeof graduateAliasGroups)[number]): string | undefined {
  return facts.get("education_graduate")?.text.split(/(?<=\.)\s+/)
    .find((sentence) => institution.pattern.test(sentence));
}

function comparisonStudy(target: string): string | undefined {
  const study = target.trim().replace(/[?.]$/, "");
  if (genericUndergraduate.test(study)) return evidence("education_rit");
  const school = study.replace(/^at /i, "").split(studyQualifier, 1)[0].trim();
  if (knownInstitution.test(school)) {
    if (undergraduateInstitution.test(school)) return evidence("education_rit");
    const [institution] = matchingGraduateInstitutions(school);
    if (institution) return graduateStudies(institution);
  }
  if (/^at /i.test(study) && /^[A-Z][\w'.-]*(?:\s+(?:[A-Z][\w'.-]*|of|the|and)){0,8}$/.test(school)) {
    return `The public profile does not list studies at ${school}.`;
  }
  return undefined;
}

export function directProfileEvidence(question: string): string | undefined {
  if (!profileQuestion.test(question) || /["`]/.test(question) || unavailableEntityField(question)) return undefined;

  // Shared predicates can request two distinct profile facts without
  // forming two standalone questions.
  if (employmentContrast.test(question) || employersBeforeAndAfter.test(question)) {
    return evidence("current_role_title", "experience_previous_role");
  }
  if (priorMilitaryWork.test(question)) return evidence("experience_veteran", "projects_service");
  if (earlierMilitaryRole.test(question)) return evidence("experience_veteran");

  const institutions = matchingGraduateInstitutions(question);
  if (studyComparisonHead.test(question)) {
    const targets = question.replace(studyComparisonHead, "").split(contrastSeparator);
    if (targets.length === 2) {
      const answers = targets.map(comparisonStudy);
      if (answers.every(Boolean)) return [...new Set(answers)].join(" ");
    }
  }

  if (nonAtomic.test(question.replace(intratopicCoordination, ""))) return undefined;
  if (graduateStudyQuestion.test(question) && institutions.length === 1) return graduateStudies(institutions[0]);
  if (personalNameQuestion.test(question)) return PROFILE_SUBJECT.name;
  if (undergraduateSchoolName.test(question) || genericUndergraduateCredential.test(question)) {
    return evidence("education_rit");
  }
  if (locationQuestion.test(question) &&
      !/\b(?:previously|before|prior to|after|formerly|years? ago|when|in \d{4})\b/i.test(question)) {
    return evidence("identity_location");
  }
  const institution = requestedInstitution(question);
  if (institutions.length === 0 && educationSubject.test(question) && education(question) &&
      !outsideUndergraduatePeriod.test(question) &&
      (!institution || (undergraduateInstitution.test(institution) && knownInstitution.test(institution))) &&
      (enrollmentEvent.test(question) || undergraduateField.test(question)) &&
      !/\b(?:employ(?:ment|ed)?|intern(?:ship)?|teach(?:ing)?|taught|faculty|professor|instructor|ceremony)\b/i.test(question)) {
    return evidence("education_rit");
  }
  if (atPreviousEmployer.test(question) || afterMilitary.test(question)) {
    return evidence("experience_previous_role");
  }
  if (currentScope.test(question)) return evidence("current_role_scope");
  if (currentEmployment.test(question) || explicitTitle.test(question)) {
    return evidence("current_role_title");
  }
  if (veteranQuestion.test(question) || militaryBranches.test(question)) {
    return evidence("experience_veteran");
  }
  if (tracingTarget.test(question)) {
    return evidence("current_role_evals");
  }
  if (volunteerField.test(question) || reversedAdvisoryRole.test(question)) {
    return evidence("experience_public_benefit");
  }
  if (strengthsQuestion.test(question)) return evidence("skills_strengths");
  return undefined;
}
