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

/** Cuts a word that's wider than the card, like a long address. */
const cut = (line: string, perLine: number): string[] =>
  line.match(new RegExp(`.{1,${perLine}}`, "gu")) ?? [];

/** The biggest letters that let the whole line fit on the card. */
function fit(text: string): { size: number; lines: string[] } {
  for (let size = BIGGEST; ; size -= STEP) {
    const perLine = Math.floor((SIDE - 2 * MARGIN - 20) / (size * LETTER));
    const lines = wrap(text, perLine);
    const fits =
      lines.length * size * LINE <= MOST_HEIGHT &&
      lines.every((line) => line.length <= perLine);
    if (fits) return { size, lines };
    if (size <= SMALLEST) {
      return { size, lines: lines.flatMap((line) => cut(line, perLine)) };
    }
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

const SVG = "http://www.w3.org/2000/svg";
const MOST_LETTERS = 60_000;

/** All that a drawing may be made of. Anything else is turned down. */
const ELEMENTS = new Set(
  `svg g defs title desc path rect circle ellipse line polyline polygon text
  tspan linearGradient radialGradient stop marker clipPath`.split(/\s+/),
);
/** What an element may say about itself. Anything else is taken off. */
const ATTRIBUTES = new Set(
  `id viewBox width height preserveAspectRatio x y x1 y1 x2 y2 cx cy r rx ry dx
  dy d points transform fill fill-opacity fill-rule stroke stroke-width
  stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset
  stroke-miterlimit stroke-opacity opacity font-family font-size font-weight
  font-style text-anchor dominant-baseline letter-spacing offset stop-color
  stop-opacity gradientUnits gradientTransform fx fy markerWidth markerHeight
  markerUnits refX refY orient marker-start marker-mid marker-end clip-path
  clip-rule`.split(/\s+/),
);
/** A value may point at a part of the same drawing, and nowhere else. */
const POINTS_OUTSIDE = /url\((?!\s*['"]?#)/i;

function cleanElement(element: Element): void {
  for (const { name, value } of [...element.attributes]) {
    const isKept =
      name === "xmlns" || (ATTRIBUTES.has(name) && !POINTS_OUTSIDE.test(value));
    if (!isKept) element.removeAttribute(name);
  }
}

/** The drawing with only known parts in it, or null when it has others. */
function plainSvg(source: string): string | null {
  if (!source.startsWith("<svg") || source.length > MOST_LETTERS) return null;
  const whole = source.includes("xmlns=")
    ? source
    : source.replace("<svg", `<svg xmlns="${SVG}"`);
  // Read as strictly as a saved file would be. A mistake in it ends up as an
  // element that isn't on the list.
  const root = new DOMParser().parseFromString(
    whole,
    "image/svg+xml",
  ).documentElement;
  const elements = [root, ...root.querySelectorAll("*")];
  const isKnown = elements.every(
    (each) => each.namespaceURI === SVG && ELEMENTS.has(each.localName),
  );
  if (root.localName !== "svg" || !isKnown) return null;
  elements.forEach(cleanElement);
  return new XMLSerializer().serializeToString(root);
}

/**
 * Takes only a plain drawing from Claude's answer.
 *
 * It's safe to save and open by itself, and the page also shows it as an
 * image, where nothing in it could run.
 */
export function readPicture(value: unknown): Picture | null {
  const answer = fields(value);
  const svg = plainSvg(clean(answer.svg));
  if (!svg) return null;
  return { svg, alt: clean(answer.alt) || "A picture for this post" };
}
