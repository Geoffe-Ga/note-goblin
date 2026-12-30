# What Note Goblin does

For a writer who has plenty of thoughts and posts few of them. A thought takes
ten seconds to save. Turning it into something to post takes longer, and that's
the part Note Goblin does, up to the last step: the writer decides and posts.

## The trial

One writer uses it for ten weekdays, on a private page in Claude. The trial
starts with the fifth saved thought.

1. **Take a note.** Save a thought word for word, on the page or by telling
   Claude "take a note" in a chat.
2. **Write.** Claude writes 8 Substack notes and 2 LinkedIn posts from it, of
   different lengths. If the thought is too thin, it asks one question first.
   Notes that repeat older ones are left out. With fewer than five left, it's asked
   once more for as many as are missing.
   About half draw on one of the writer's own articles, and those end with the
   link to it.
3. **Look over.** Keep, change or drop each one. Only kept ones can be drawn.
4. **Draw.** One comes out at random, on the page or in a message on weekdays.
   The note and the LinkedIn post can come at different hours.
   Change it, then open Substack or LinkedIn with the text filled in, or copy it.
   Either way it leaves the pile, and Undo puts it back. A picture comes only when
   it's asked for: one line of the note on a white card, or a drawing by Claude.
5. **Sift.** Go through old notes one at a time, in a chat.

### What it promises

- **Nothing gets posted by itself.** The page only opens Substack or LinkedIn with
  the text filled in. The writer presses Post there.
- **The draw is fair.** Each note that can come up has the same chance, from a
  cryptographically secure source. Two posts from one thought are at least seven
  days apart, unless nothing else is left, and then it says so.
- **Nothing is made up about the writer.** Claude has to name what backs up each
  claim about them. A claim without that gets a flag. This rests on Claude
  following the instruction, so the writer still reads each one.
- **A link opens the article that the note draws on.** It comes from the saved
  list of articles. On the page, code adds it. In a chat, Claude copies it from the
  list and checks it before saving. An article that the writer leaves alone is never
  linked, and a link that the writer takes out stays out.
- **Private details get pointed out.** Code spots email addresses, phone numbers,
  amounts and street addresses. Claude names the rest.
- **The voice file is the writer's.** Claude proposes a rule only after the same
  change in three drafts from two thoughts, shows a sample with it and without
  it, and adds it only on a yes.
- **Unsaved words aren't lost.** When saving fails, the text stays in the box.
- **The writer can take everything out or delete it,** from the Voice view.
- **The page asks no other site for anything.** Its fonts come with it.

### What's saved

The page's database holds one JSON document for each of these.

| Path | What it holds |
| --- | --- |
| `thoughts/<id>` | A thought, with Claude's question and the answer |
| `notes/<id>` | A note or post. Its `state` is `new`, `pile` or `used` |
| `drafts/<id>` | An unfinished change to a note |
| `edits/<id>` | Claude's version and the writer's, for 60 days at most |
| `pictures/<id>` | A drawing for a note |
| `posts/<id>` | A published post, with short passages that notes may draw on |
| `draws/<day>` | What the weekday message drew |
| `voice/main` | The voice file |
| `voice/proposed`, `voice/learned` | Rules to answer, and answers |
| `settings/main`, `state/current` | Hours and days off, and what Today shows |

[`page/src/rules/types.ts`](../page/src/rules/types.ts) has the fields.

### What it can't promise

- Whether a feed shows a post. Substack says little about that, so the page
  marks each rule as Substack's own advice or a guess.
- That an answer from Claude is good. That's what looking over is for.

## After the trial

If the trial works out, Note Goblin may become a connector with a server, for
more than one writer. Each writer's text would then be encrypted with a key of
its own. None of that is built or decided here.
