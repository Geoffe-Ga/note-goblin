/** The look, measured: colors are tokens, words can be read, nothing is fetched. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path: string): string =>
  readFileSync(join(__dirname, "..", path), "utf8");
const css = read("public/style.css");
const ROOT = /^:root \{[^}]*\}/.exec(css)![0];
const THEMES = ["light", "dark"] as const;
type Theme = (typeof THEMES)[number];

/** Each color token, by day and by night. */
const tokens = new Map(
  [
    ...ROOT.matchAll(
      /--([a-z]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\)/g,
    ),
  ].map(([, name, light, dark]) => [name!, { light: light!, dark: dark! }]),
);

/** How bright a color looks, from 0 to 1, as WCAG counts it. */
function brightness(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function contrast(one: string, other: string, theme: Theme): number {
  const [dim, bright] = [one, other]
    .map((name) => brightness(tokens.get(name)![theme]))
    .sort((a, b) => a - b);
  return (bright! + 0.05) / (dim! + 0.05);
}

const GROUNDS = ["desk", "grid", "paper"];
const WORDS = [
  ...["ink", "soft", "act", "warn"].flatMap((word) =>
    GROUNDS.map((ground) => [word, ground] as const),
  ),
  ["desk", "ink"] as const,
  ["actink", "act"] as const,
];

describe.each(THEMES)("the %s colors", (theme) => {
  it.each(WORDS)("let %s be read on %s", (word, ground) => {
    expect(contrast(word, ground, theme)).toBeGreaterThanOrEqual(4.5);
  });
});

it("keeps every color in the list at the top of the styles", () => {
  const rest = css.replace(ROOT, "");
  expect(rest).not.toMatch(/#[0-9a-f]{3,8}\b|rgb|hsl|light-dark/i);
});

it("uses only tokens that the list has", () => {
  const listed = [...ROOT.matchAll(/--([a-z]+):/g)].map(([, name]) => name);
  const used = [...css.matchAll(/var\(--([a-z]+)\)/g)].map(([, name]) => name);
  expect(new Set(used)).toEqual(new Set(listed));
});

it("asks no other site for anything", () => {
  for (const file of ["public/index.html", "public/style.css"]) {
    expect(read(file)).not.toMatch(/https?:|src="\/\/|@import/);
  }
  expect(read("src/fonts.css")).not.toMatch(/https?:/);
});
