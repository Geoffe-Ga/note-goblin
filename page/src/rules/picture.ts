import { clean, fields } from "./answer";
import type { Picture } from "./types";

const SIDE = 1200;
const MARGIN = 110;
const MOST_HEIGHT = 820;
const LINE = 1.2;
/** Roughly how wide a bold Helvetica letter is, next to its height. */
const LETTER = 0.54;
const BIGGEST = 104;
const SMALLEST = 44;
const STEP = 6;

const escape = (text: string): string =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function wrap(text: string, perLine: number): string[] {
  const lines: string[] = [];
  for (const word of text.trim().split(/\s+/)) {
    const longer = `${lines.at(-1) ?? ""} ${word}`.trim();
    if (lines.length && longer.length <= perLine) lines.pop();
    lines.push(longer.length <= perLine ? longer : word);
  }
  return lines;
}

/** The biggest letters that let the whole line fit on the card. */
function fit(text: string): { size: number; lines: string[] } {
  for (let size = BIGGEST; ; size -= STEP) {
    const perLine = Math.floor((SIDE - 2 * MARGIN - 20) / (size * LETTER));
    const lines = wrap(text, perLine);
    const fits =
      lines.length * size * LINE <= MOST_HEIGHT &&
      lines.every((line) => line.length <= perLine);
    if (fits || size <= SMALLEST) return { size, lines };
  }
}

/** A quote card drawn by code, so that the words are always right. */
export function quoteCard(line: string): string {
  const { size, lines } = fit(line);
  const top = SIDE / 2 - (lines.length * size * LINE) / 2 + size * 0.85;
  const text = lines.map(
    (words, i) =>
      `<text x="${MARGIN}" y="${Math.round(top + i * size * LINE)}">${escape(words)}</text>`,
  );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIDE} ${SIDE}" width="${SIDE}" height="${SIDE}">`,
    `<rect width="${SIDE}" height="${SIDE}" fill="#ffd23f"/>`,
    `<path d="M960 1200 L1200 960 L1200 1200Z" fill="#fffdf6"/>`,
    `<path d="M960 1200 L960 960 L1200 960Z" fill="#e0b21c"/>`,
    `<g font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${size}" fill="#1b1c22">`,
    ...text,
    `</g></svg>`,
  ].join("");
}

const WHOLE_SVG = /^<svg[\s>][\s\S]*<\/svg>$/;
const MOST_LETTERS = 60_000;
/** Anything that runs, or that reaches outside the drawing. */
const NOT_PLAIN =
  /<(script|foreignObject|image|iframe|use|style|a)[\s>]|\son\w+\s*=|href|url\(\s*['"]?(?!#)/i;

/**
 * Takes only a plain drawing from Claude's answer.
 *
 * The page also shows it as an image, where nothing in it could run.
 */
export function readPicture(value: unknown): Picture | null {
  const answer = fields(value);
  const svg = clean(answer.svg);
  if (!WHOLE_SVG.test(svg) || svg.length > MOST_LETTERS) return null;
  if (NOT_PLAIN.test(svg)) return null;
  return {
    svg: svg.includes("xmlns=")
      ? svg
      : svg.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg"'),
    alt: clean(answer.alt) || "A picture for this post",
  };
}
