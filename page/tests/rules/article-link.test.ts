import { withLink, withoutLink } from "../../src/rules/article-link";

const URL = "https://example.com/p/creek";

describe("withLink", () => {
  it("puts the article's link on the last line, by itself", () => {
    expect(withLink("One.\n\nTwo.", URL)).toBe(`One.\n\nTwo.\n\n${URL}`);
  });

  it("never leaves two links at the end", () => {
    expect(withLink(`One.\n\n${URL}`, URL)).toBe(`One.\n\n${URL}`);
    expect(withLink("One.\nhttps://example.com/made-up", URL)).toBe(
      `One.\n\n${URL}`,
    );
  });

  it.each([
    undefined,
    "",
    "http://example.com/a",
    "https://a b",
    "javascript:",
  ])("leaves the note alone for %p", (url) => {
    expect(withLink("One.", url)).toBe("One.");
  });
});

describe("withoutLink", () => {
  it("gives the words back as they were", () => {
    expect(withoutLink(withLink("One.\n\nTwo.", URL))).toBe("One.\n\nTwo.");
  });

  it("finds the link after one line break too, with spaces behind it", () => {
    expect(withoutLink(`One.\n${URL}  `)).toBe("One.");
  });

  it("keeps a link inside a sentence, and a note that is only a link", () => {
    for (const text of [`See ${URL}`, `${URL}\n\nThat one.`, URL]) {
      expect(withoutLink(text)).toBe(text);
    }
  });
});
