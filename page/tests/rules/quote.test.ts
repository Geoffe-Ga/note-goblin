import { QUOTE, quoteLine, quotePage } from "../../src/rules/quote";

/** A stand-in font in which every letter is half as wide as it's high. */
const measure = (text: string): number => text.length * 50;
const page = (line: string) => quotePage(line, measure);
const words = (line: string) => page(line).lines.map(({ text }) => text);

describe("quotePage", () => {
  it("keeps every word, in order", () => {
    const line = "Finding the courage to open the file took nine days.";
    expect(words(line).length).toBeGreaterThan(1);
    expect(words(line).join(" ")).toBe(line);
  });

  it("shrinks a long line, down to a size that can still be read", () => {
    expect(page("Short").size).toBe(116);
    expect(page("word ".repeat(30)).size).toBeLessThan(116);
    expect(page("word ".repeat(300)).size).toBe(44);
  });

  it("shrinks before it cuts a word, and cuts only at the smallest", () => {
    expect(words("w".repeat(30))).toEqual(["w".repeat(30)]);
    const cut = words(`a ${"w".repeat(100)} b`);
    expect(cut.join("").replaceAll(" ", "")).toBe(`a${"w".repeat(100)}b`);
    expect(cut.length).toBeGreaterThan(3);
  });

  it("keeps the words and the mark inside the page", () => {
    for (const line of ["Short", "word ".repeat(32), "w".repeat(160)]) {
      const { x, size, mark, lines } = page(line);
      expect(mark.y).toBeGreaterThan(100);
      expect(lines[0]!.y - size).toBeGreaterThan(mark.y + mark.height);
      expect(lines.at(-1)!.y).toBeLessThan(QUOTE.side - 100);
      for (const { text } of lines) {
        const right = x + (measure(text) * size) / 100;
        expect(right).toBeLessThanOrEqual(QUOTE.side - x);
      }
    }
  });
});

describe("quoteLine", () => {
  it("takes the strong line while the note still says it", () => {
    expect(quoteLine("One. Two is strong. Three.", "Two is strong.")).toBe(
      "Two is strong.",
    );
    expect(quoteLine("One. Two is weak.", "Two is strong.")).toBe("One.");
  });

  it.each([
    ["First. Second.", "First."],
    ["Is it? Yes.", "Is it?"],
    ["“Really?” they said. Yes.", "“Really?”"],
    ["Version 1.2 is out. Good.", "Version 1.2 is out."],
    ["No end\n\nSecond part.", "No end"],
  ])("takes the first sentence of %p", (text, line) => {
    expect(quoteLine(text)).toBe(line);
  });

  it("takes nothing when there's no short line", () => {
    expect(quoteLine("word ".repeat(40))).toBeNull();
    expect(quoteLine("  ")).toBeNull();
  });
});
