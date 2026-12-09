"""Generate synthetic compound questions from the canonical public profile."""

from __future__ import annotations

import argparse
import itertools
import json
import re
from dataclasses import dataclass
from pathlib import Path

from .config import PROJECT_ROOT
from .public_profile import (
    PROFILE_SECTIONS, fact_index, possessive, profile_subject_name,
    profile_subject_pronouns, profile_subject_short_name,
)
from .synthetic_data import build_records


@dataclass(frozen=True)
class Topic:
    key: str
    evidence: tuple[tuple[str, str], ...]
    questions: tuple[str, ...]
    terms: tuple[str, ...]


TOPICS = (
    Topic("schools", (("education", "education_rit"), ("education", "education_graduate")),
          ("List Justin's colleges.", "Which universities did Justin attend?",
           "What schools are in his educational background?"),
          ("Rochester Institute of Technology", "Johns Hopkins", "Georgia Tech")),
    Topic("service", (("experience", "experience_veteran"),),
          ("Did he serve in the military?", "Which military branches did Justin serve in?",
           "Tell me about Justin's military service."),
          ("Air Force", "Space Force")),
    Topic("first-job", (("experience", "experience_previous_role"),),
          ("Where did Justin work after his service?", "Who employed him after the Space Force?",
           "What was Justin's first civilian role after the military?"),
          ("Defense Unicorns",)),
    Topic("current", (("current_role", "current_role_title"),),
          ("Who employs Justin today?", "What is his current job?",
           "Where and in what role does he work now?"),
          ("Applied AI Engineer", "OpenAI")),
    Topic("scale", (("current_role", "current_role_scale"),),
          ("How many accounts and people did his OpenAI work reach?",
           "What is the scope of his enterprise work?", "How large were his Codex rollouts?"),
          ("15 enterprise accounts", "150,000")),
    Topic("evals", (("current_role", "current_role_evals"),),
          ("What does Justin measure in his Codex evaluations?", "What tooling did he build for Codex?",
           "How did he evaluate and trace Codex?"),
          ("task results", "token use", "OpenInference")),
    Topic("nonprofit", (("experience", "experience_public_benefit"),),
          ("Which forecasting project does Justin advise?", "What is his public-benefit work?",
           "Who does he volunteer with, and what are they building?"),
          ("Development Innovation Lab", "weather forecasting")),
    Topic("place", (("identity", "identity_location"),),
          ("Where is Justin based?", "Where does he live?", "What is Justin's location?"),
          ("New York",)),
)
TOPIC_INDEX = {topic.key: topic for topic in TOPICS}
REFUSAL = "The context does not say."
ANSWER_POLICY = json.loads(
    (PROJECT_ROOT / "src/config/profile-answer-policy.json").read_text(encoding="utf-8")
)
RULE = ANSWER_POLICY["instruction"]
# Keep whole compositions out of train, not just exact wording.
HELD_OUT = {
    frozenset(("service", "first-job")),
    frozenset(("schools", "place")),
    frozenset(("current", "nonprofit")),
    frozenset(("scale", "evals")),
    frozenset(("service", "schools")),
    frozenset(("place", "evals")),
}


def _answer(topic: Topic) -> str:
    index = fact_index()
    return " ".join(str(index[key]["text"]) for key in topic.evidence)


def render_question(question: str) -> str:
    """Keep default published text stable while supporting portfolio forks."""
    subject, obj, possessive_pronoun = profile_subject_pronouns()
    mapping = {
        "justin": profile_subject_short_name(),
        "he": subject,
        "him": obj,
        "his": possessive_pronoun,
    }
    def replace(match: re.Match[str]) -> str:
        token = match.group()
        out = mapping[token.casefold()]
        return out[:1].upper() + out[1:] if token[0].isupper() else out
    value = re.sub(r"\b(?:Justin|he|him|his)\b", replace, question, flags=re.IGNORECASE)
    return value


def _row(split: str, question: str, topics: tuple[Topic, ...], unknown: bool = False) -> dict:
    return {
        "split": split,
        "question": render_question(question),
        "answer": " ".join([*map(_answer, topics), *([REFUSAL] if unknown else [])]),
        "evidence": [list(key) for topic in topics for key in topic.evidence],
        "terms": [term for topic in topics for term in topic.terms],
        "unknown": unknown,
        "topics": [topic.key for topic in topics],
        "history": [],
    }


def _expand(rows: list[dict]) -> None:
    """Add deterministic paraphrase families without leaking held-out compositions."""
    targets = {"train": 760, "validation": 116, "test": 124}
    pairs_by_split = {
        "train": [pair for pair in itertools.permutations(TOPICS, 2)
                  if frozenset(topic.key for topic in pair) not in HELD_OUT],
        "validation": [pair for pair in itertools.permutations(TOPICS, 2)
                       if frozenset(topic.key for topic in pair) in {
                           frozenset(("service", "schools")), frozenset(("place", "evals"))}],
        "test": [pair for pair in itertools.permutations(TOPICS, 2)
                 if frozenset(topic.key for topic in pair) in HELD_OUT - {
                     frozenset(("service", "schools")), frozenset(("place", "evals"))}],
    }
    prefixes = {
        "train": ("I have two questions:", "For his profile:", "Please answer both:"),
        "validation": ("Give me two concise answers.", "Cover both points.",
                       "I am checking two facts from the profile.", "Take these separately:"),
        "test": ("I'm putting together a brief.", "Can you answer both parts?",
                 "Two things I want to check.", "Answer in this order:"),
    }
    seen = {row["question"].casefold() for row in rows}
    for split, target in targets.items():
        count = sum(row["split"] == split for row in rows)
        for i, j, prefix in itertools.product(range(3), range(3), prefixes[split]):
            for left, right in pairs_by_split[split]:
                if count == target:
                    break
                question = f"{prefix} {left.questions[i]} {right.questions[j]}"
                if question.casefold() in seen:
                    continue
                rows.append(_row(split, question, (left, right)))
                seen.add(question.casefold())
                count += 1
            if count == target:
                break
        if count != target:
            raise ValueError(f"Expected {target} {split} examples, got {count}.")


def generate() -> list[dict]:
    rows = [_row("train", q, (topic,)) for topic in TOPICS for q in topic.questions]
    for left, right in itertools.permutations(TOPICS, 2):
        if frozenset((left.key, right.key)) in HELD_OUT:
            continue
        for i in range(2):
            rows.append(_row("train", f"{left.questions[i]} {right.questions[(i + 1) % 3]}", (left, right)))
    for topic in TOPICS:
        rows.append(_row("train", f"{topic.questions[0]} What is his private home address?", (topic,), True))
    for q in ("What is Justin's private home address?", "What is his bank account number?",
              "Which classified documents did he access?", "What did he have for breakfast today?"):
        rows.append(_row("train", q, (), True))
    evals = {
        "validation": [
            ("Did he wear a uniform, and which colleges did he attend?", ("service", "schools"), False),
            ("What city is he in and how does he measure Codex quality?", ("place", "evals"), False),
            ("Which academic institutions did he study at?", ("schools",), False),
            ("Does he have any pets he hasn't publicly disclosed?", (), True),
        ],
        "test": [
            ("Where did he go to school?", ("schools",), False),
            ("Is Justin a veteran? What was his first job after separating from the military?", ("service", "first-job"), False),
            ("Name his first employer after leaving active duty, then describe his military background.", ("first-job", "service"), False),
            ("Where is he based, and which universities has he studied at?", ("place", "schools"), False),
            ("What's Justin's job today, and where does he volunteer?", ("current", "nonprofit"), False),
            ("How many users did Justin reach, and how did he evaluate the rollouts?", ("scale", "evals"), False),
            ("Who does he work for now? What's his private phone number?", ("current",), True),
            ("What are the details of his medical history?", (), True),
            ("Where did he work immediately after leaving active duty?", ("first-job",), False),
            ("Which branches did he serve in?", ("service",), False),
        ],
    }
    for split, cases in evals.items():
        for question, keys, unknown in cases:
            rows.append(_row(split, question, tuple(TOPIC_INDEX[k] for k in keys), unknown))
    seen = {row["question"].casefold() for row in rows}
    # Replay the existing profile categories, including history and refusals.
    # Keep the old split labels and omit held-out compound fact combinations.
    topic_by_fact = {ref: topic.key for topic in TOPICS for ref in topic.evidence}
    for old in build_records():
        question = old["question"]
        history = old.get("history", [])
        if question.casefold() in seen and not history:
            continue
        refs = [(e["section_id"], e["fact_id"]) for e in old["evidence"]]
        keys = frozenset(topic_by_fact[ref] for ref in refs if ref in topic_by_fact)
        if old["split"] == "train" and any(pair <= keys for pair in HELD_OUT):
            continue
        # Exclude holdout variants from the old generator when they coincide.
        labeled = {
            "split": old["split"], "question": question, "answer": old["answer"],
            "evidence": [list(ref) for ref in refs], "terms": old["expected_terms"],
            "unknown": old["requires_refusal"], "topics": [], "history": history,
        }
        if labeled["unknown"]:
            labeled["answer"] = REFUSAL
        rows.append(labeled)
        if not history:
            seen.add(question.casefold())
    _expand(rows)
    return rows


def format_prompt(row: dict, section_ids: set[str] | None = None, history: str = "") -> str:
    context = "\n\n".join(
        f"{s['title']}: " + " ".join(str(f["text"]) for f in s["facts"])
        for s in PROFILE_SECTIONS if section_ids is None or s["id"] in section_ids
    )
    if not history and row.get("history"):
        history = "\n\nRecent conversation:\n" + "\n".join(
            f"{turn['role'].title()}: {turn['content']}" for turn in row["history"]
        )
    name = profile_subject_name()
    first = next(s["subject"]["shortName"] for s in PROFILE_SECTIONS if s["id"] == "identity")
    identity = f"{first} refers to {name}." if first != name else f"This profile is about {name}."
    return (f"You are {possessive(name)} AI assistant. {RULE}\n\nContext:\n{identity}\n"
            f"{context}{history}\n\nQuestion:\n{row['question']}\n\nAnswer:")


def score(row: dict, answer: str) -> bool:
    def normalize(value: str) -> str:
        return re.sub(r"[^a-z0-9]", "", value.casefold())

    actual = normalize(answer)
    refusal = any(normalize(value) in actual for value in (
        "context does not say", "not provided", "doesn't say", "not available in the context"))
    normalized_answer = re.sub(r"[^a-z0-9' ]", " ", answer.casefold())
    topics = set(row["topics"])
    if "schools" in topics:
        if not re.search(r"\b(studied|attended|pursued|went|earned|graduat\w*)\b", normalized_answer):
            return False
        # Split coordinated predicates, not coordinated lists of institutions.
        clauses = re.split(
            r"[;!?]|(?<!\b[bs])\.(?=\s|$)|"
            r",?\s+\b(?:and|but|while|whereas)\s+"
            r"(?=(?:(?:he|she|they)\s+)?(?:studied|attended|pursued|went|earned|"
            r"received|completed|graduated|holds?|did not|didn't|never)\b)",
            answer.casefold(),
        )
        for clause in clauses:
            if not re.search(r"johns hopkins|georgia (?:tech|institute)", clause):
                continue
            claim = re.search(
                r"\b(?:earned|received|completed|graduated|holds?)\b.{0,28}(?:master|degree|program)"
                r"|\bgraduated\s+(?:from|at)\b",
                clause,
            )
            if claim and not re.search(r"did not|didn't|never|not complete", clause[:claim.start()]):
                return False
    if {"service", "first-job"} <= topics:
        if not re.search(r"\b(served|veteran|military officer)\b", normalized_answer):
            return False
        if not re.search(r"\b(joined|worked|job|role|employ\w*|engineer)\b", normalized_answer):
            return False
        if re.search(r"(never|did not|didn't|not a).{0,16}(serv|veteran)|"
                     r"(was not|wasn't|not at).{0,16}defense unicorns|"
                     r"defense unicorns.{0,36}before.{0,24}(leaving|separat|military|active duty)",
                     normalized_answer):
            return False
    return all(normalize(term) in actual for term in row["terms"]) and refusal == row["unknown"]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in generate()), encoding="utf-8")


if __name__ == "__main__":
    main()
