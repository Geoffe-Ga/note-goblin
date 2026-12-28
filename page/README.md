# The page

One page with four views: Today, Thoughts, Look over and Voice. It's written in
TypeScript and bundled into one script. It has no server: Claude's page services
keep the data, save files and pass prompts on to Claude.

```bash
# Make dist/, which is what gets published
npm run build

# Run every check on this side
./scripts/check-all.sh
```

| Folder | What it holds |
| --- | --- |
| `src/rules/` | The rules: drawing, repeats, prompts, habits. No page, no network |
| `src/view/` | What's on the page, one file for each view |
| `public/` | The HTML and the styles. [`DESIGN.md`](../docs/goblin/DESIGN.md) says how it looks |
| `src/fonts.css` | The fonts, which come with the page |
| `tests/` | The same two folders, plus a stand-in for Claude in `view/open-page.ts` |

A rule goes in `src/rules/` when it can be tested without a page. `src/view/`
may use the rules, and never the other way around.

[scripts/README.md](scripts/README.md) lists the single checks.
