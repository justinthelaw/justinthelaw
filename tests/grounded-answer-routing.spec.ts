import { expect, test } from "@playwright/test";
import { planProfileQuestions } from "../src/services/ai/profileGrounding";

const cases: ReadonlyArray<readonly [string, RegExp[]]> = [
  ["What month and year did Justin start at Rochester Institute of Technology?", [/August 2014/i]],
  ["What was the terminal month and year for his undergrad?", [/May 2019/i]],
  ["What did Justin major in as an undergraduate?", [/Mechanical Engineering/i]],
  ["Was Justin's bachelor's in computer science?", [/Mechanical Engineering/i]],
  ["What is Justin's full name on this site?", [/Justin Law/i]],
  ["Which employer was between his military tenure and OpenAI?", [/Defense Unicorns/i]],
  ["Is Justin based in Seattle?", [/New York/i]],
  ["What tracing standard does Justin's Python package target?", [/OpenInference traces/i]],
  ["What problem did his public-benefit work focus on?", [/weather forecasting/i]],
  ["What did the Chicago lab advise Justin to change about his weather research?", [/Justin advises the University of Chicago Development Innovation Lab/i, /weather forecasting/i]],
  ["Which organization enabled his volunteer work and what was the lab's university?", [/OpenAI Foundation/i, /University of Chicago/i]],
  ["Give me his employer now and right after the military.", [/OpenAI/i, /Defense Unicorns/i]],
  ["Contrast his job today with his work at Defense Unicorns.", [/Applied AI Engineer/i, /Senior Software Engineer/i]],
  ["Is Justin a veteran? What was his first job after separating from the military?", [/Air Force and Space Force veteran/i, /Defense Unicorns/i, /Senior Software Engineer/i]],
  ["What did he major in and which military branches did he join?", [/Mechanical Engineering/i, /Air Force and Space Force/i]],
  ["Where does he work, what's his salary, and where is he based?", [/OpenAI/i, /does not list compensation/i, /New York/i]],
  ["Tell me his exact birthdate, then whether he advises on weather forecasting.", [/does not list.*birth/i, /weather forecasting/i]],
  ["Is his street address public, and what state does he live in?", [/does not list.*address/i, /New York/i]],
  ["What was his RIT GPA and when did he graduate?", [/does not list a GPA/i, /May 2019/i]],
  ["What is his OpenAI start date and what month did he start at RIT?", [/does not list an exact employment start date/i, /August 2014/i]],
];

for (const [question, expected] of cases) {
  test(`grounds ${question}`, () => {
    const answer = planProfileQuestions(question)
      .map((part) => part.evidenceAnswer ?? part.refusal).filter(Boolean).join(" ");
    for (const term of expected) expect(answer).toMatch(term);
  });
}

test("uses the preceding university in a narrow credential follow-up", () => {
  const [plan] = planProfileQuestions("Did that lead to a master's degree?", [
    { role: "user", content: "What computer science program did he pursue at Johns Hopkins?" },
    { role: "assistant", content: "He pursued graduate studies in computer science." },
  ]);
  expect(plan.evidenceAnswer).toContain("did not earn a master's degree");
  expect(plan.evidenceAnswer).not.toContain("Georgia Tech");
});

test("leaves broad, quoted, and ambiguous follow-ups to inference", () => {
  for (const question of [
    "What are the similarities between the two programs?",
    "How did his graduate education affect his future goals?",
    'What does "his full name" mean in this example?',
    "What was his military rank?",
    "Did he earn a degree at RIT before studying at Johns Hopkins?",
    "What does the Chicago lab do and how do I apply?",
  ]) {
    const [plan] = planProfileQuestions(question);
    expect(plan.evidenceAnswer).toBeUndefined();
    expect(plan.refusal).toBeUndefined();
  }
});

test("keeps distinct institutions and their fields in a comparison", () => {
  const [part] = planProfileQuestions("What did he study at Johns Hopkins versus as an undergrad?");
  expect(part.evidenceAnswer).toMatch(/Johns Hopkins/);
  expect(part.evidenceAnswer).toMatch(/Mechanical Engineering/);
  expect(part.evidenceAnswer).not.toMatch(/Georgia Tech/);
});

test("does not treat a domain-specific location as his employer", () => {
  expect(planProfileQuestions("Where does Justin work on diagnosing failing workloads?")[0].evidenceAnswer)
    .toBeUndefined();
});

test("streams shared canonical evidence only once across separate clauses", () => {
  const answerParts = planProfileQuestions(
    "Which organization enabled his volunteer work and what was the lab's university?",
  );
  expect(answerParts).toHaveLength(1);
  expect(answerParts[0].evidenceAnswer).toMatch(/OpenAI Foundation.*University of Chicago/);
});

test("does not repurpose enrollment dates as teaching or internship dates", () => {
  for (const question of [
    "When did Justin start teaching at Rochester Institute of Technology?",
    "When did Justin start his undergraduate internship?",
  ]) {
    const [part] = planProfileQuestions(question);
    expect(part.evidenceAnswer).toBeUndefined();
    expect(part.refusal).toMatch(/does not list/);
  }
  expect(planProfileQuestions("When did Justin start at Rochester Institute of Technology?")[0].evidenceAnswer)
    .toContain("August 2014");
});

test("returns role responsibilities instead of repeating the title", () => {
  for (const question of [
    "What does his current role involve?",
    "What are the responsibilities of Justin's current role?",
  ]) {
    expect(planProfileQuestions(question)[0].evidenceAnswer)
      .toMatch(/helps enterprise teams evaluate and deploy coding agents/);
  }
});

test("does not answer a university name question with Justin's name", () => {
  for (const question of [
    "What is RIT's full name?",
    "What is the full name of the university where Justin earned his bachelor's?",
  ]) {
    expect(planProfileQuestions(question)[0].evidenceAnswer)
      .toContain("Rochester Institute of Technology");
    expect(planProfileQuestions(question)[0].evidenceAnswer)
      .not.toBe("His name is Justin Law.");
  }
  expect(planProfileQuestions("What is the full name of his spouse?")[0].evidenceAnswer)
    .toBeUndefined();
});

test("grounds pre-employer role questions in military service", () => {
  for (const question of [
    "What was his job title before Defense Unicorns?",
    "What was his job title before leaving the military?",
  ]) {
    const answer = planProfileQuestions(question)[0].evidenceAnswer;
    expect(answer).toContain("He served as an officer.");
    expect(answer).not.toContain("Senior Software Engineer");
  }
  expect(planProfileQuestions("What was his job title at Defense Unicorns?")[0].evidenceAnswer)
    .toContain("Senior Software Engineer");
});

test("does not turn an independent tools question into a study comparison", () => {
  const question = "What did he study at Johns Hopkins and what tools did he build as an undergraduate?";
  const parts = planProfileQuestions(question);
  expect(parts).toHaveLength(2);
  expect(parts[0].evidenceAnswer).toContain("Johns Hopkins");
  expect(parts[1].refusal).toContain("projects from the undergraduate period");
});

test("keeps majors tied to the named institution", () => {
  const [unsupported] = planProfileQuestions("What did Justin major in at MIT?");
  expect(unsupported.evidenceAnswer).toBeUndefined();
  expect(unsupported.refusal).toMatch(/does not list.*MIT/);
  expect(planProfileQuestions("What did Justin major in at RIT?")[0].evidenceAnswer)
    .toContain("Mechanical Engineering");
});

test("does not confuse a role at an employer with the next role or a manager's role", () => {
  const [next] = planProfileQuestions("What was Justin's first job after Defense Unicorns?");
  expect(next.evidenceAnswer).toBeUndefined();
  expect(next.refusal).toMatch(/does not list the first job after/);
  const [manager] = planProfileQuestions("What was Justin's manager's job title at Defense Unicorns?");
  expect(manager.evidenceAnswer).toBeUndefined();
  expect(manager.refusal).toMatch(/does not list.*manager/);
  expect(planProfileQuestions("What was Justin's job title at Defense Unicorns?")[0].evidenceAnswer)
    .toContain("Senior Software Engineer");
});

test("separates a named institution from a trailing study qualifier", () => {
  const [part] = planProfileQuestions("What did Justin study at RIT as an undergraduate?");
  expect(part.refusal).toBeUndefined();
  expect(part.evidenceAnswer).toContain("Mechanical Engineering");
  const [graduate] = planProfileQuestions("What did Justin study at Johns Hopkins as a graduate student?");
  expect(graduate.refusal).toBeUndefined();
  expect(graduate.evidenceAnswer).toContain("Enterprise and Web Development");
});

test("an explicit undergraduate credential does not inherit a graduate institution", () => {
  const history = [{ role: "user" as const, content: "What did he study at Johns Hopkins?" }];
  for (const question of ["Did he earn a bachelor's degree?", "Did he complete his undergraduate degree?"]) {
    const [part] = planProfileQuestions(question, history);
    expect(part.evidenceAnswer).toContain("Mechanical Engineering");
    expect(part.evidenceAnswer).not.toContain("master");
  }
  expect(planProfileQuestions("Did he earn a bachelor's degree at Johns Hopkins?", history)[0].evidenceAnswer)
    .toBeUndefined();
});

test("does not borrow enrollment dates for an unlisted school", () => {
  for (const question of [
    "When did Justin finish his undergraduate degree at MIT?",
    "When did Justin graduate from Stanford as an undergraduate?",
  ]) {
    const [part] = planProfileQuestions(question);
    expect(part.evidenceAnswer).toBeUndefined();
    expect(part.refusal).toMatch(/does not list enrollment dates at (?:MIT|Stanford)/);
  }
  expect(planProfileQuestions("When did Justin graduate from RIT as an undergraduate?")[0].evidenceAnswer)
    .toContain("May 2019");
  expect(planProfileQuestions("When did Justin finish his undergraduate degree?")[0].evidenceAnswer)
    .toContain("May 2019");
});

test("does not substitute RIT for a named school in a comparison", () => {
  const [part] = planProfileQuestions("What did he study at MIT as an undergraduate versus Johns Hopkins?");
  expect(part.evidenceAnswer).toMatch(/does not list studies at MIT/);
  expect(part.evidenceAnswer).toMatch(/Johns Hopkins/);
  expect(part.evidenceAnswer).not.toMatch(/Mechanical Engineering|Rochester/);
  const [known] = planProfileQuestions("What did he study at RIT versus Johns Hopkins?");
  expect(known.evidenceAnswer).toMatch(/Mechanical Engineering.*Johns Hopkins/);
});

test("selects veteran evidence only for the profile subject", () => {
  const [other] = planProfileQuestions("Is his father a veteran?");
  expect(other.evidenceAnswer).toBeUndefined();
  expect(other.refusal).toContain("his father's military service");
  expect(planProfileQuestions("Is Justin a veteran?")[0].evidenceAnswer).toContain("Air Force and Space Force veteran");
  expect(planProfileQuestions("Which military branches did he join?")[0].evidenceAnswer).toContain("Air Force");
});

test("does not reuse Justin's education for someone else", () => {
  for (const question of [
    "When did his father start at RIT?",
    "What degree did Justin's father earn at RIT?",
    "When did Taylor start at RIT?",
  ]) {
    expect(planProfileQuestions(question)[0].evidenceAnswer).toBeUndefined();
  }
  expect(planProfileQuestions("What degree did Justin earn at RIT?")[0].evidenceAnswer)
    .toContain("Mechanical Engineering");
});

test("keeps both parts of a compound prompt that cannot safely split", () => {
  const question = "Where is Justin based, how does he approach difficult customer conversations?";
  const [part] = planProfileQuestions(question);
  expect(part.question).toBe(question);
  expect(part.evidenceAnswer).toBeUndefined();
  expect(part.refusal).toBeUndefined();
  const supported = planProfileQuestions("Where is Justin based, how does he help enterprise teams?");
  expect(supported[0].evidenceAnswer).toContain("New York");
  expect(supported[1].evidenceAnswer).toContain("helps enterprise teams");
});

test("advisory evidence is not an answer about awards or challenges", () => {
  for (const question of [
    "What awards has his public-benefit work won?",
    "What challenges did Justin face in his volunteer work?",
  ]) {
    const [part] = planProfileQuestions(question);
    expect(part.evidenceAnswer).toBeUndefined();
    expect(part.refusal).toMatch(/does not list.*(?:awards|challenges)/);
  }
  expect(planProfileQuestions("What problem did his public-benefit work focus on?")[0].evidenceAnswer)
    .toContain("weather forecasting");
});

test("routes only the configured profile's tracing-target questions to tracing evidence", () => {
  for (const question of [
    "What tracing standard does the OpenTelemetry Python library implement?",
    "Who created the tracing standard used by Justin's Python package?",
  ]) {
    expect(planProfileQuestions(question)[0].evidenceAnswer).toBeUndefined();
  }
  expect(planProfileQuestions("What tracing standard does Justin's Python package target?")[0].evidenceAnswer)
    .toContain("OpenInference traces");
});

test("does not substitute the RIT degree for studies before RIT or a graduate credential there", () => {
  for (const question of [
    "What did Justin study before attending RIT?",
    "What did Justin study before RIT?",
    "What did Justin study for his master's degree at RIT?",
    "What did Justin major in for his doctorate at RIT?",
  ]) {
    const [part] = planProfileQuestions(question);
    expect(part.evidenceAnswer).toBeUndefined();
    expect(part.refusal).toMatch(/does not list (?:studies before|a graduate degree at)/);
  }
  expect(planProfileQuestions("What did Justin study after graduating from RIT?")[0].evidenceAnswer)
    .toBeUndefined();
  expect(planProfileQuestions("What did Justin study at RIT?")[0].evidenceAnswer)
    .toContain("Mechanical Engineering");
});

test("does not use profile strengths for another subject or present location for a past one", () => {
  expect(planProfileQuestions("What are his father's strengths in designing systems?")[0].evidenceAnswer)
    .toBeUndefined();
  expect(planProfileQuestions("Where was Justin based prior to joining OpenAI?")[0].evidenceAnswer)
    .toBeUndefined();
  expect(planProfileQuestions("Is Justin based in Seattle?")[0].evidenceAnswer).toContain("New York");
  expect(planProfileQuestions("What technical strength relates to designing systems?")[0].evidenceAnswer)
    .toContain("systems design");
});

test("does not substitute the profile's graduate credential for another person's", () => {
  expect(planProfileQuestions("Did Justin's father earn a master's degree at Johns Hopkins?")[0].evidenceAnswer)
    .toBeUndefined();
  expect(planProfileQuestions("Did Johns Hopkins award Justin a master's?")[0].evidenceAnswer)
    .toContain("did not earn a master's degree");
});
