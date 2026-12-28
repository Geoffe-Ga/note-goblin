/** A quote picture: one line of the note on a page of its own. */

export const QUOTE = {
  side: 1200,
  font: '500 100px Newsreader, Georgia, "Times New Roman", serif',
  ground: "#ffffff",
  ink: "#1d1f1e",
  mark: "#21466f",
} as const;

const MARGIN = 132;
const MOST_HEIGHT = 820;
const LINE = 1.16;
const BIGGEST = 116;
const SMALLEST = 44;
const STEP = 6;
const MARK = { width: 160, height: 12, gap: 60 };
/** The longest line that can still be read at a glance. */
const MOST_LETTERS = 160;

export interface QuotePage {
  size: number;
  x: number;
  /** The short line above the words. */
  mark: { y: number; width: number; height: number };
  lines: { text: string; y: number }[];
}

/** How wide some words are in letters of 100 units. */
export type Measure = (text: string) => number;

/** Cuts a word that's wider than the page, like a long address. */
function cut(word: string, isTooWide: (text: string) => boolean): string[] {
  const parts = [""];
  for (const letter of word) {
    const longer = parts.at(-1)! + letter;
    if (longer.length > letter.length && isTooWide(longer)) parts.push(letter);
    else parts[parts.length - 1] = longer;
  }
  return parts;
}

function wrap(text: string, isTooWide: (text: string) => boolean): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (!isTooWide(longer)) {
      lines.splice(-1, 1, longer);
    } else lines.push(...cut(word, isTooWide));
  }
  return lines;
}

/** Places the words, in the biggest letters that let all of them fit. */
export function quotePage(line: string, measure: Measure): QuotePage {
  const width = QUOTE.side - 2 * MARGIN;
  for (let size = BIGGEST; ; size -= STEP) {
    const isTooWide = (text: string): boolean =>
      (measure(text) * size) / 100 > width;
    const words = wrap(line, isTooWide);
    const height = words.length * size * LINE;
    const hasCut = line.split(/\s+/).some(isTooWide);
    if (size > SMALLEST && (height > MOST_HEIGHT || hasCut)) continue;
    const top = (QUOTE.side - height - MARK.height - MARK.gap) / 2;
    const first = top + MARK.height + MARK.gap + size * 0.85;
    return {
      size,
      x: MARGIN,
      mark: { y: Math.round(top), width: MARK.width, height: MARK.height },
      lines: words.map((text, i) => ({
        text,
        y: Math.round(first + i * size * LINE),
      })),
    };
  }
}

/**
 * The line to quote: the one Claude marked as strong, while the note still
 * says it, or else the note's first sentence.
 */
export function quoteLine(text: string, strong = ""): string | null {
  if (strong && text.includes(strong)) return strong;
  const start = text.trim().split("\n")[0]!;
  const first = /^.+?[.!?…]+["”’)]*(?=\s|$)/u.exec(start)?.[0] ?? start;
  return first && first.length <= MOST_LETTERS ? first : null;
}
