"""Draw the morning's note and post, with the randomness used for passwords.

This file runs alone, because the weekday message carries a copy of it.

Usage: python3 draw.py notes.json [YYYY-MM-DDTHH:MM:SSZ] [note id to skip]

notes.json holds the page's notes: a JSON array, or one JSON object on each
line, either flat or as {"id": ..., "data": {...}}. The result is printed as
{"substack": {...} or null, "linkedin": ..., "pile": {...}}.
"""

import datetime
import json
import pathlib
import secrets
import sys
from typing import Any

KINDS = ("substack", "linkedin")
GAP = datetime.timedelta(days=7)

Note = dict[str, Any]


def read(text: str) -> list[Note]:
    """Read notes in any of the forms that the database tools save."""
    if text.lstrip().startswith("["):
        rows = json.loads(text)
    else:
        lines = (line.strip() for line in text.splitlines())
        rows = [json.loads(line) for line in lines if line.startswith("{")]
    return [{**row.get("data", row), "id": row["id"]} for row in rows if "id" in row]


def moment(iso: str) -> datetime.datetime:
    """Read a time as the page writes it."""
    return datetime.datetime.fromisoformat(iso)


def in_state(notes: list[Note], kind: str, state: str) -> list[Note]:
    """List the notes of one kind that are in this state."""
    return [n for n in notes if n.get("kind") == kind and n.get("state") == state]


def recent_thoughts(used: list[Note], now: datetime.datetime) -> set[str]:
    """Name the thoughts that were used in the last seven days."""
    dated = [note for note in used if note.get("usedAt")]
    return {n["thoughtId"] for n in dated if now - moment(n["usedAt"]) < GAP}


def eligible(
    notes: list[Note], kind: str, now: datetime.datetime, skip: str = ""
) -> tuple[list[Note], str]:
    """List the notes that can come up, and why the choice may be a poor one.

    The reason is "empty" with no notes, "week" when only thoughts that were
    used in the last seven days are left, and "" for any other draw.
    """
    pile = in_state(notes, kind, "pile")
    if not pile:
        return [], "empty"
    recent = recent_thoughts(in_state(notes, kind, "used"), now)
    fresh = [note for note in pile if note["thoughtId"] not in recent]
    pool = fresh or pile
    others = [note for note in pool if note["id"] != skip]
    return others or pool, "" if fresh else "week"


def draw_one(
    notes: list[Note], kind: str, now: datetime.datetime, skip: str
) -> dict[str, Any] | None:
    """Draw one note, with what the weekday message needs to know about it."""
    pool, why = eligible(notes, kind, now, skip)
    if not pool:
        return None
    note = secrets.choice(pool)
    flags = note.get("flags") or []
    return {"id": note["id"], "why": why, "text": note["text"], "flags": flags}


def draw(notes: list[Note], now: datetime.datetime, skip: str = "") -> dict[str, Any]:
    """Draw one note of each kind, and count what each pile holds."""
    return {
        "pile": {kind: len(in_state(notes, kind, "pile")) for kind in KINDS},
        **{kind: draw_one(notes, kind, now, skip) for kind in KINDS},
    }


def main(arguments: list[str]) -> None:
    """Draw from the file that's named first, and print the result."""
    path, at, skip = [*arguments, "", ""][:3]
    now = moment(at) if at else datetime.datetime.now(datetime.UTC)
    notes = read(pathlib.Path(path).read_text(encoding="utf-8"))
    print(json.dumps(draw(notes, now, skip), ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1:])
