import { quoteCard, readPicture } from "../../src/rules/picture";

const sizeOf = (line: string): number =>
  Number(/font-size="(\d+)"/.exec(quoteCard(line))![1]);

describe("quoteCard", () => {
  it("holds the words, and never as markup", () => {
    const card = quoteCard('Small <b> & "sharp"');
    expect(card).toContain("&#60;b&#62;");
    expect(card).not.toContain("<b>");
  });

  it("shrinks a long line, down to a size that can still be read", () => {
    expect(sizeOf("Short")).toBe(104);
    expect(sizeOf("word ".repeat(30))).toBeLessThan(104);
    expect(sizeOf("word ".repeat(300))).toBe(44);
  });
});

describe("readPicture", () => {
  it("takes a plain drawing and makes it stand alone", () => {
    const svg =
      '<svg viewBox="0 0 1200 1200"><rect fill="url(#g)" width="9"/></svg>';
    const picture = readPicture({ svg });
    expect(picture!.svg).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(picture!.alt).toBe("A picture for this post");
    expect(readPicture({ alt: "A box", svg: picture!.svg })).toEqual({
      alt: "A box",
      svg: picture!.svg,
    });
  });

  it.each([
    "<svg><script>x</script></svg>",
    '<svg onload="x"></svg>',
    '<svg><image href="https://example.com/x"/></svg>',
    '<svg><rect fill="url(https://example.com/x)"/></svg>',
    `<svg>${" ".repeat(60_001)}</svg>`,
    "<p>no</p>",
    "",
  ])("refuses %.60s", (svg) => {
    expect(readPicture({ svg })).toBeNull();
  });
});
