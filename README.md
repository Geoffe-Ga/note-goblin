# Note Goblin

Note Goblin turns a jotted thought into short posts you'd put your name to.
You save a thought, Claude writes a few Substack notes and LinkedIn posts from
it in your voice, and you keep the ones you'd stand behind. On weekdays one
comes out of the pile at random, ready to change and copy.

It never posts anything by itself. You copy each one and post it by hand.

**Where it stands:** a two-week trial for one writer. It runs as a private page
in Claude, so there's no server and no account here. [The spec](docs/spec.md)
says what the trial does and what may come after it.

## What's in here

| Folder | What it is |
| --- | --- |
| [`page/`](page/README.md) | The page, in TypeScript |
| [`morning/`](morning/README.md) | The weekday draw, in Python |
| [`docs/`](docs/spec.md) | What it does, and why |

This repository is public, so no writer's thoughts, notes, voice file or page
address belong in it. Every example in the tests is made up.

## Set up

You need Node 22.12 or newer and Python 3.11 or newer.

```bash
npm ci --prefix page
python -m venv morning/.venv
source morning/.venv/bin/activate
python -m pip install -r morning/requirements.txt -r morning/requirements-dev.txt
pre-commit install
```

## Check your work

```bash
# Everything, as CI does
./scripts/check-all.sh

# One side
./scripts/check-all.sh page

# Fix what can be fixed for you
./scripts/fix-all.sh
```

Every script in `scripts/` runs the script of the same name in each folder, and
says which side failed. The checks were set up with
[Start Green Stay Green](https://github.com/Geoffe-Ga/start_green_stay_green).

Each pull request also gets [a review from Claude](.github/review-rules.md)
once the checks pass.

## License

This project has no license yet, so nobody else has permission to use, copy
or change it.
