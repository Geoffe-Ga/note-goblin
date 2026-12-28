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

  it("cuts a word that's wider than the card", () => {
    const lines = quoteCard("w".repeat(100)).match(/>w+</g)!;
    expect(lines.map((line) => line.length - 2)).toEqual([40, 40, 20]);
  });
});

describe("readPicture", () => {
  const draw = (inside: string) => readPicture({ svg: `<svg>${inside}</svg>` });

  it("takes a plain drawing and makes it stand alone", () => {
    const svg =
      '<svg viewBox="0 0 1200 1200"><rect fill="url(#g)" width="9"/></svg>';
    const picture = readPicture({ svg })!;
    expect(picture.svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200"><rect fill="url(#g)" width="9"/></svg>',
    );
    expect(picture.alt).toBe("A picture for this post");
    expect(readPicture({ alt: "A box", svg: picture.svg })).toEqual({
      alt: "A box",
      svg: picture.svg,
    });
  });

  it.each([
    ["a script", "<script>x</script>"],
    ["an empty script", "<script/>"],
    ["a script in capitals", "<SCRIPT>x</SCRIPT>"],
    [
      "a script with a prefix",
      '<x:script xmlns:x="http://www.w3.org/2000/svg"/>',
    ],
    ["a style sheet", "<style/>"],
    ["a link", '<a href="https://example.com"><rect/></a>'],
    ["an image", '<image href="https://example.com/x"/>'],
    ["a reused part", '<use href="https://example.com/x#a"/>'],
    ["a web page", "<foreignObject><p>x</p></foreignObject>"],
    ["an animation", '<set attributeName="fill" to="red"/>'],
    ["HTML", '<p xmlns="http://www.w3.org/1999/xhtml">x</p>'],
    ["a handler after a slash", '<rect/onclick="alert(1)" width="9"/>'],
    ["a tag that never ends", "<rect>"],
    ["too much", " ".repeat(60_001)],
  ])("refuses a drawing with %s", (_, inside) => {
    expect(draw(inside)).toBeNull();
  });

  it.each(["<p>no</p>", "", "<svgx/>", '<svg xmlns="http://example.com"/>'])(
    "refuses %p, which isn't a drawing",
    (svg) => {
      expect(readPicture({ svg })).toBeNull();
    },
  );

  it.each([
    ["a handler", 'onclick="alert(1)"'],
    ["a handler on a new line", '\nonload\n=\n"alert(1)"'],
    ["a style", 'style="fill:url(https://example.com)"'],
    ["a fill from outside", 'fill="url(https://example.com/x)"'],
    ["a quoted fill from outside", "fill=\"url( 'https://example.com')\""],
  ])("takes off %s", (_, attribute) => {
    expect(draw(`<rect ${attribute} width="9"/>`)!.svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="9"/></svg>',
    );
  });

  it("keeps a fill from the drawing itself, quoted or not", () => {
    const svg = draw(`<rect fill="url( '#g' )"/><rect fill="url(#g)"/>`)!.svg;
    expect(svg.match(/fill=/g)).toHaveLength(2);
  });

  it("takes off a handler on the drawing itself", () => {
    expect(readPicture({ svg: '<svg onload="alert(1)"/>' })!.svg).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
  });
});
