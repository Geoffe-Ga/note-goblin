# The weekday draw

A scheduled message brings one Substack note and one LinkedIn post on weekdays,
together or each at an hour of its own. Code picks them, never a model, with the
randomness that's used for passwords.

```bash
# Draw from a file of notes
python -m note_goblin.draw notes.json

# Run every check on this side
./scripts/check-all.sh
```

- [`note_goblin/draw.py`](note_goblin/draw.py) uses only Python's own library,
  because the message carries a copy of it and runs it alone.
- [`prompt.md`](prompt.md) is the wording of the scheduled message.
- The page has the same rules in `page/src/rules/draw.ts`. A change to one needs
  the same change to the other.

[scripts/README.md](scripts/README.md) lists the single checks.
