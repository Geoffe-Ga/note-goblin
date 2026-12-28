"""Tests for the morning draw. Every note in here is made up."""

import datetime
import json
import pathlib
import runpy
import sys
from typing import Any

import pytest

from note_goblin import draw

NOW = draw.moment("2026-12-28T19:00:00Z")
DRAWS = 300  # Missing one of two notes this many times in a row won't happen


def make(note_id: str, thought: str, **more: Any) -> draw.Note:
    """Make a note in the Substack pile, unless told otherwise."""
    note = {"id": note_id, "thoughtId": thought, "text": f"Text of {note_id}"}
    return {**note, "state": "pile", "kind": "substack", **more}


def make_used(note_id: str, thought: str, days: float) -> draw.Note:
    """Make a note that was used this many days ago."""
    used_at = (NOW - datetime.timedelta(days=days)).isoformat()
    return make(note_id, thought, state="used", usedAt=used_at)


def drawn_ids(notes: list[draw.Note], skip: str = "") -> set[str]:
    """Collect every Substack note that comes up in many draws."""
    return {draw.draw(notes, NOW, skip)["substack"]["id"] for _ in range(DRAWS)}


def test_draws_every_note_in_the_pile_and_no_other() -> None:
    """New, used and LinkedIn ones never come up as a Substack note."""
    notes = [
        make("a", "t1"),
        make("b", "t2"),
        make("new", "t3", state="new"),
        make_used("used", "t4", days=30),
        make("post", "t5", kind="linkedin"),
    ]
    assert drawn_ids(notes) == {"a", "b"}


def test_skips_a_thought_used_in_the_last_seven_days() -> None:
    """Six days ago is too soon, and eight days ago isn't."""
    notes = [
        make_used("u", "t1", days=6.9),
        make("a", "t1"),
        make_used("v", "t2", days=7.1),
        make("b", "t2"),
    ]
    assert drawn_ids(notes) == {"b"}


def test_offers_a_recent_thought_when_nothing_else_is_left() -> None:
    """The reason says that it's close to a recent post."""
    result = draw.draw([make_used("u", "t1", days=1), make("a", "t1")], NOW)
    assert result["substack"]["id"] == "a"
    assert result["substack"]["why"] == "week"


def test_empty_piles() -> None:
    """With no notes there's nothing to draw, and that isn't an error."""
    assert draw.draw([], NOW) == {
        "substack": None,
        "linkedin": None,
        "pile": {"substack": 0, "linkedin": 0},
    }


def test_skips_the_one_that_was_shown() -> None:
    """Asking for another one never brings the same one, if there's a choice."""
    assert drawn_ids([make("a", "t1"), make("b", "t2")], skip="a") == {"b"}
    assert drawn_ids([make("a", "t1")], skip="a") == {"a"}


def test_reads_every_form_that_the_tools_save() -> None:
    """An array, one object on each line, and flat notes all work."""
    rows = [{"id": "a", "data": {"kind": "substack", "text": "x"}, "version": 1}]
    flat = [{"id": "a", "kind": "substack", "text": "x"}]
    for text in (json.dumps(rows), f"\n{json.dumps(rows[0])}\n", json.dumps(flat)):
        assert draw.read(text) == flat


@pytest.mark.parametrize("at", ["2026-12-28T19:00:00Z", ""])
def test_runs_as_a_program(
    at: str,
    tmp_path: pathlib.Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    """The weekday message runs the file and reads what it prints."""
    notes = tmp_path / "notes.json"
    notes.write_text(json.dumps([make("a", "t1", flags=[{"what": "A name"}])]))
    monkeypatch.setattr(sys, "argv", ["draw.py", str(notes), at])

    runpy.run_path(draw.__file__, run_name="__main__")

    assert json.loads(capsys.readouterr().out) == {
        "pile": {"substack": 1, "linkedin": 0},
        "substack": {
            "id": "a",
            "why": "",
            "text": "Text of a",
            "flags": [{"what": "A name"}],
        },
        "linkedin": None,
    }
