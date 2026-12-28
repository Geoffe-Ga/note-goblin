import { clean, fields } from "./answer";
import type { Picture } from "./types";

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
  // A drawing holds no words. They'd use a font that not every device has.
  root.querySelectorAll("text").forEach((words) => words.remove());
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
