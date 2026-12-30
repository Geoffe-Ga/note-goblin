import { withoutLink } from "./article-link";
import type { Kind } from "./types";

export const TOO_ALIKE = 0.6;

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
}

/** Each pair of neighboring words, or the words alone in a very short text. */
function pairs(text: string): Set<string> {
  const all = words(text);
  if (all.length < 3) return new Set(all);
  return new Set(all.slice(1).map((word, i) => `${all[i]} ${word}`));
}

/**
 * How much two texts say the same: 1 is the same text, 0 shares nothing.
 *
 * It counts against the shorter one, so a short note inside a long one is
 * alike.
 */
export function alike(a: string, b: string): number {
  const x = pairs(a);
  const y = pairs(b);
  if (!x.size || !y.size) return 0;
  const same = [...x].filter((pair) => y.has(pair)).length;
  return same / Math.min(x.size, y.size);
}

interface Said {
  kind: Kind;
  text: string;
}

/** Splits new notes into ones to keep and ones that repeat an earlier note. */
export function dropRepeats<T extends Said>(
  fresh: T[],
  before: Said[],
): { kept: T[]; repeats: T[] } {
  const kept: T[] = [];
  const repeats: T[] = [];
  for (const note of fresh) {
    const repeated = [...before, ...kept].some(
      (other) =>
        other.kind === note.kind &&
        alike(withoutLink(other.text), withoutLink(note.text)) >= TOO_ALIKE,
    );
    (repeated ? repeats : kept).push(note);
  }
  return { kept, repeats };
}
