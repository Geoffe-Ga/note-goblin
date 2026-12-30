import { alike, dropRepeats } from "../../src/rules/alike";
import type { Kind } from "../../src/rules/types";

const said = (text: string, kind: Kind = "substack") => ({ kind, text });

describe("alike", () => {
  it("is 1 for the same words and 0 for none in common", () => {
    expect(alike("Fix the shelf today.", "fix the shelf, today!")).toBe(1);
    expect(alike("Fix the shelf today.", "Maps are honest liars.")).toBe(0);
    expect(alike("", "Maps")).toBe(0);
  });

  it("compares very short texts word by word", () => {
    expect(alike("Maps lie", "lie")).toBe(1);
  });
});

describe("dropRepeats", () => {
  it("leaves out a note that says the same as another", () => {
    const { kept, repeats } = dropRepeats(
      [
        said("I fix one item on the shelf before I add another one."),
        said("I fix one item on the shelf before I add another."),
        said("Maps lie."),
      ],
      [said("Maps lie.")],
    );
    expect(kept).toHaveLength(1);
    expect(repeats).toHaveLength(2);
  });

  it("doesn't take two notes for the same because they share a link", () => {
    const link = "\n\nhttps://example.com/p/creek";
    const { kept } = dropRepeats(
      [said(`Maps lie.${link}`), said(`Go outside.${link}`)],
      [said("Maps lie.")],
    );
    expect(kept.map((note) => note.text)).toEqual([`Go outside.${link}`]);
  });

  it("lets a LinkedIn post share words with a note", () => {
    const post = said("one two three four", "linkedin");
    expect(dropRepeats([post], [said("one two three four")]).kept).toEqual([
      post,
    ]);
  });
});
