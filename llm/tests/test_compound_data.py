from llm.persona.compound_data import HELD_OUT, generate, format_prompt, score


def test_split_retains_replay_and_holds_out_pairings():
    rows = generate()
    train = [row for row in rows if row["split"] == "train"]
    test = [row for row in rows if row["split"] == "test"]
    assert len(train) >= 400 and len(test) >= 60
    assert not {row["question"].casefold() for row in train if not row.get("history")} & {
        row["question"].casefold() for row in test if not row.get("history")
    }
    assert all(frozenset(row["topics"]) not in HELD_OUT for row in train)
    assert any(row.get("history") for row in test)


def test_compound_requires_all_clauses():
    rows = generate()
    for question, incomplete in (
        ("Where did he go to school?", "Rochester Institute of Technology and Johns Hopkins."),
        ("Is Justin a veteran? What was his first job after separating from the military?",
         "He is an Air Force and Space Force veteran."),
    ):
        row = next(row for row in rows if row["question"] == question)
        assert row["split"] == "test"
        assert score(row, row["answer"])
        assert not score(row, incomplete)
        assert format_prompt(row).endswith(f"Question:\n{question}\n\nAnswer:")


def test_partial_answer_requires_refusal_and_grounded_part():
    row = next(row for row in generate() if row["split"] == "test" and row["unknown"] and row["terms"])
    assert score(row, row["answer"])
    assert not score(row, "The context does not say.")
    assert not score(row, "He is an Applied AI Engineer at OpenAI.")

def test_wrong_chronology_is_not_a_pass():
    row = next(row for row in generate() if set(row["topics"]) == {"service", "first-job"})
    assert not score(row, "He was in the Air Force and Space Force and worked for Defense Unicorns before leaving active duty.")


def test_compound_truth_controls_reject_false_claims_and_keyword_lists():
    rows = generate()
    schools = next(row for row in rows if row["question"] == "Where did he go to school?")
    military = next(row for row in rows if row["question"].startswith("Is Justin a veteran?"))
    for row, wrong in [
        (schools, "Justin earned a master's from Johns Hopkins and degrees from Georgia Tech and Rochester Institute of Technology."),
        (schools, "Justin graduated from Rochester Institute of Technology, Johns Hopkins and Georgia Tech."),
        (military, "Justin never served in the Air Force or the Space Force, and his first job was not at Defense Unicorns."),
        (military, "Air Force. Space Force. Defense Unicorns."),
    ]:
        assert not score(row, wrong)
        assert score(row, row["answer"])


def test_exact_corpus_size():
    rows = generate()
    assert len(rows) == 1000
    assert sum(row["split"] == "train" for row in rows) == 760
    assert sum(row["split"] == "validation" for row in rows) == 116
    assert sum(row["split"] == "test" for row in rows) == 124


def test_compound_questions_follow_configured_subject(monkeypatch):
    from llm.persona.public_profile import PROFILE_SUBJECT

    monkeypatch.setitem(PROFILE_SUBJECT, "shortName", "Ada")
    monkeypatch.setitem(PROFILE_SUBJECT, "name", "Ada Lovelace")
    monkeypatch.setitem(PROFILE_SUBJECT, "subjectPronoun", "she")
    monkeypatch.setitem(PROFILE_SUBJECT, "objectPronoun", "her")
    monkeypatch.setitem(PROFILE_SUBJECT, "possessivePronoun", "her")
    rows = generate()
    assert any(row["question"] == "Where did she go to school?" for row in rows)
    assert any(row["question"].startswith("Is Ada a veteran?") for row in rows)
    assert not any("Justin" in row["question"] for row in rows)


def test_school_claims_are_attributed_to_their_own_clause():
    row = next(row for row in generate() if row["question"] == "Where did he go to school?")
    assert score(row, (
        "Justin earned a degree from Rochester Institute of Technology and studied at Johns Hopkins "
        "and Georgia Tech; he did not complete either graduate program."
    ))
    assert not score(row, (
        "Justin earned degrees from Rochester Institute of Technology and Johns Hopkins, "
        "but did not complete his program at Georgia Tech."
    ))
