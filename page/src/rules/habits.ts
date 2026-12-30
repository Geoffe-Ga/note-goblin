import { alike, TOO_ALIKE, words } from "./alike";
import { withoutLink } from "./article-link";
import { DAY } from "./time";
import type { Edit, VoiceRule } from "./types";

/** The kinds of change that code can see between two versions of a note. */
export const HABITS = {
  shorter: {
    ask: "You keep making my drafts shorter. Should I write shorter ones?",
    rule: "Keep it shorter than feels natural. Cut anything that repeats the point.",
  },
  longer: {
    ask: "You keep adding to my drafts. Should I leave more in?",
    rule: "Give the idea room: add the detail or the step that makes it clear.",
  },
  dash: {
    ask: "You keep taking out my long dashes. Should I stop using them?",
    rule: "No long dashes. Use a comma, parentheses or a new sentence.",
  },
  ending: {
    ask: "You keep cutting my last line. Should I stop sooner?",
    rule: "Stop one line sooner. Leave out a closing line that sums up.",
  },
  opening: {
    ask: "You keep cutting my first line. Should I start later?",
    rule: "Skip the warm-up. Start with the line that says something.",
  },
  question: {
    ask: "You keep taking out my questions to the reader. Should I ask fewer?",
    rule: "Don't end on a question to the reader.",
  },
  split: {
    ask: "You keep breaking my paragraphs up. Should I write shorter ones?",
    rule: "Short paragraphs: one or two sentences each.",
  },
  emoji: {
    ask: "You keep adding an emoji. Should I use one now and then?",
    rule: "An emoji is fine now and then, one at most.",
  },
  aside: {
    ask: "You keep taking out my asides in parentheses. Should I leave them out?",
    rule: "No asides in parentheses.",
  },
  exclaim: {
    ask: "You keep taking out exclamation marks. Should I stop using them?",
    rule: "No exclamation marks.",
  },
} as const;
export type Habit = keyof typeof HABITS;

const DASH = /[—–]| - /g;
const EMOJI = /\p{Extended_Pictographic}/gu;
const ASIDE = /\([^)]+\)/g;
const EXCLAIM = /!/g;
const ENDS_ASKING = /\?\s*$/;

const count = (text: string, pattern: RegExp): number =>
  text.match(pattern)?.length ?? 0;

const split = (text: string, pattern: RegExp): string[] =>
  text
    .split(pattern)
    .map((part) => part.trim())
    .filter(Boolean);
const paragraphs = (text: string): string[] => split(text, /\n+/);
const sentences = (text: string): string[] =>
  split(text, /(?<=[.!?…][”")]?)\s+|\n+/);

const isGone = (sentence: string, from: string[]): boolean =>
  !from.some((other) => alike(other, sentence) >= TOO_ALIKE);

/** Whether only the first or only the last sentence was cut. */
function cutAt(end: "opening" | "ending", before: string, after: string) {
  const old = sentences(before);
  const left = sentences(after);
  if (old.length < 2 || !left.length) return false;
  const first = isGone(old[0]!, left);
  const last = isGone(old[old.length - 1]!, left);
  return end === "opening" ? first && !last : last && !first;
}

const length = (text: string): number => words(text).length;

/** One test for each habit. Their order is the order of the questions. */
const TESTS: Record<Habit, (before: string, after: string) => boolean> = {
  shorter: (before, after) => length(after) < length(before) * 0.8,
  longer: (before, after) => length(after) > length(before) * 1.25,
  dash: (before, after) => count(before, DASH) > count(after, DASH),
  ending: (before, after) => cutAt("ending", before, after),
  opening: (before, after) => cutAt("opening", before, after),
  question: (before, after) =>
    ENDS_ASKING.test(before) && !ENDS_ASKING.test(after),
  split: (before, after) =>
    paragraphs(after).length > paragraphs(before).length &&
    length(after) <= length(before) * 1.1,
  emoji: (before, after) => count(after, EMOJI) > count(before, EMOJI),
  aside: (before, after) => count(before, ASIDE) > count(after, ASIDE),
  exclaim: (before, after) => count(before, EXCLAIM) > count(after, EXCLAIM),
};
const ALL = Object.keys(TESTS) as Habit[];

/**
 * What the writer did to a draft. An edit may lack a side, if it's damaged.
 *
 * The article's link isn't part of how they write, so it doesn't count.
 */
export function changes(before = "", after = ""): Habit[] {
  const [old, left] = [withoutLink(before), withoutLink(after)];
  return ALL.filter((habit) => TESTS[habit](old, left));
}

const TIMES = 3;
const THOUGHTS = 2;

export interface HabitQuestion extends VoiceRule {
  id: Habit;
  ask: string;
  edits: string[];
}

/**
 * The habits worth a question: the same change in three drafts from two
 * thoughts. One that was answered never comes back.
 */
export function habits(
  edits: Edit[],
  answered: Partial<Record<string, unknown>> = {},
): HabitQuestion[] {
  const seen = edits.map((edit) => ({
    edit,
    did: changes(edit.before, edit.after),
  }));
  return ALL.filter((habit) => !answered[habit])
    .map((id) => {
      const mine = seen.filter(({ did }) => did.includes(id));
      return { id, mine: mine.map(({ edit }) => edit) };
    })
    .filter(
      ({ mine }) =>
        mine.length >= TIMES &&
        new Set(mine.map((edit) => edit.thoughtId)).size >= THOUGHTS,
    )
    .map(({ id, mine }) => ({
      id,
      ...HABITS[id],
      edits: mine.map((edit) => edit.id),
    }))
    .sort((a, b) => b.edits.length - a.edits.length);
}

const KEEP = 60 * DAY;

/** The ids of edits that are too old to learn from. */
export function stale(
  edits: Pick<Edit, "id" | "at">[],
  now = Date.now(),
): string[] {
  return edits.filter((e) => now - Date.parse(e.at) > KEEP).map((e) => e.id);
}
