import { postLink } from "../../src/rules/post-link";

const TEXT = "First line.\n\nThe “second” one, 50% & more #tag + 🪴";

describe("postLink", () => {
  it("opens Substack's own box with the whole text in it", () => {
    const link = new URL(postLink("substack", TEXT));
    expect(link.origin + link.pathname).toBe("https://substack.com/compose");
    expect(link.searchParams.get("text")).toBe(TEXT);
    expect(link.search).not.toContain("+");
  });

  it("opens LinkedIn's box, and keeps what opens it", () => {
    const link = new URL(postLink("linkedin", TEXT));
    expect(link.origin + link.pathname).toBe("https://www.linkedin.com/feed/");
    expect([...link.searchParams]).toEqual([
      ["shareActive", "true"],
      ["text", TEXT],
    ]);
  });

  it("leaves out a text that's too long for an address", () => {
    expect(postLink("substack", "a".repeat(9000))).toBe(
      "https://substack.com/compose",
    );
  });
});
