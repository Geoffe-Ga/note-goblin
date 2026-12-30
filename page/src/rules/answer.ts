import { withLink } from "./article-link";
import type { Flag, Kind, Note, Passage, Source } from "./types";

const MOST_NOTES = 10;
const MOST_POSTS = 2;
const CARD_LENGTH = 160;

/** What code can see. Names, illness and the like are for Claude to name. */
const PRIVATE: [string, RegExp][] = [
  ["An email address", /[^\s@]+@[^\s@]+\.[a-z]{2,}/i],
  [
    "A phone number",
    /(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/,
  ],
  ["An amount of money", /[$€£]\s?\d[\d,.]*\s?(?:k|m|million|thousand)?\b/i],
  [
    "A street address",
    /\b\d{1,5}\s+(?:[A-Z][a-z]+\s){1,3}(?:St|Street|Ave|Avenue|Rd|Road|Dr|Drive|Ln|Lane|Blvd|Way|Court|Ct)\b/,
  ],
];

export function spotPrivate(text: string): Flag[] {
  return PRIVATE.flatMap(([what, pattern]) => {
    const match = pattern.exec(text);
    return match ? [{ what, words: match[0].trim() }] : [];
  });
}

type Fields = Record<string, unknown>;

export const fields = (value: unknown): Fields =>
  value && typeof value === "object" ? (value as Fields) : {};

export const clean = (value: unknown): string =>
  typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim() : "";

const list = (value: unknown): Fields[] =>
  Array.isArray(value) ? value.map(fields) : [];

const BACKED = /^(thought|answer|passage)/i;

/** A claim about the writer that nothing backs up, pointed out like the rest. */
function unbacked(facts: unknown): Flag[] {
  return list(facts)
    .filter((fact) => clean(fact.says) && !BACKED.test(clean(fact.from)))
    .map((fact) => ({
      what: "Check that this is true",
      words: clean(fact.says),
    }));
}

function flagsOf(note: Fields, text: string): Flag[] {
  const named = list(note.flags)
    .map((flag) => ({ what: clean(flag.what), words: clean(flag.words) }))
    .filter((flag) => flag.what);
  const seen = spotPrivate(text).filter(
    (flag) => !named.some((other) => other.words === flag.words),
  );
  return [...named, ...seen, ...unbacked(note.facts)];
}

export type Draft = Pick<Note, "kind" | "text"> & {
  flags: Flag[];
  card: string;
  passage: string;
  source: Source | null;
};

function readNote(kind: Kind, note: Fields, known: Passage[]): Draft | null {
  const text = clean(note.text);
  if (!text) return null;
  const from = known.find((passage) => passage.id === clean(note.from));
  return {
    kind,
    text: withLink(text, from?.url),
    flags: flagsOf(note, text),
    card: clean(note.card).slice(0, CARD_LENGTH),
    passage: from ? from.id : "",
    source: from ? { title: from.title, url: from.url } : null,
  };
}

/** Takes only what has the right shape from Claude's answer. */
export function readAnswer(
  value: unknown,
  known: Passage[] = [],
): { question: string; notes: Draft[] } {
  const answer = fields(value);
  const read = (kind: Kind, notes: unknown, most: number): Draft[] =>
    list(notes)
      .map((note) => readNote(kind, note, known))
      .filter((note) => note !== null)
      .slice(0, most);
  return {
    question: clean(answer.question),
    notes: [
      ...read("substack", answer.notes, MOST_NOTES),
      ...read("linkedin", answer.linkedin, MOST_POSTS),
    ],
  };
}
