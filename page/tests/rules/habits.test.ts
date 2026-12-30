import { changes, HABITS, habits, stale } from "../../src/rules/habits";
import type { Edit } from "../../src/rules/types";
import { daysAgo, NOW } from "../make";

const LONG =
  "I moved the shelf again today. It took an hour and two bad words. The wall didn't care about any of it. That is the whole lesson here.";
const CUT = "I moved the shelf again today. It took an hour and two bad words.";
const edit = (id: string, thoughtId: string): Edit => ({
  id,
  thoughtId,
  kind: "substack",
  before: LONG,
  after: CUT,
  at: daysAgo(1),
});

describe("changes", () => {
  const same = "The red shelf holds more than the blue one ever did.";
  it.each([
    ["nothing", same, same, []],
    ["a dash", "A thing — kept long.", "A thing, kept long.", ["dash"]],
    [
      "the last line",
      "I like the red shelf best of all. Would you agree with me?",
      "I like the red shelf best of all.",
      ["shorter", "ending", "question"],
    ],
    [
      "the first line",
      `Here is a thing. ${same} It was cheap too, and it came with screws.`,
      `${same} It was cheap too, and it came with screws.`,
      ["opening"],
    ],
    [
      "more words",
      same,
      `${same} I built it out of two old doors.`,
      ["longer"],
    ],
    [
      "paragraphs",
      `${same} It was cheap.`,
      `${same}\n\nIt was cheap.`,
      ["split"],
    ],
    ["an emoji", same, `${same} 🪴`, ["emoji"]],
    [
      "an aside",
      "The red shelf (my favorite) holds more books than the blue one does.",
      "The red shelf holds more books than the blue one does.",
      ["aside"],
    ],
    ["shouting", `${same}!`, same, ["exclaim"]],
  ])("sees %s", (_, before, after, expected) => {
    expect(changes(before, after)).toEqual(expected);
  });

  it("reads a damaged edit without failing", () => {
    expect(changes(undefined, undefined)).toEqual([]);
  });

  it("doesn't count the article's link, taken out or put in", () => {
    const text = "The creek was loud. I sat on a rock.";
    const linked = `${text}\n\nhttps://example.com/p/creek`;
    expect(changes(linked, text)).toEqual([]);
    expect(changes(text, linked)).toEqual([]);
  });
});

describe("habits", () => {
  const three = [edit("1", "a"), edit("2", "a"), edit("3", "b")];
  const shorter = (...args: Parameters<typeof habits>) =>
    habits(...args).find((habit) => habit.id === "shorter");

  it("asks after three alike changes from two thoughts", () => {
    expect(shorter(three)).toEqual({
      id: "shorter",
      ...HABITS.shorter,
      edits: ["1", "2", "3"],
    });
  });

  it("doesn't ask sooner, or about one thought alone", () => {
    expect(shorter(three.slice(1))).toBeUndefined();
    expect(
      shorter(three.map((one) => ({ ...one, thoughtId: "a" }))),
    ).toBeUndefined();
  });

  it("asks only once", () => {
    expect(shorter(three, { shorter: { answer: "no" } })).toBeUndefined();
  });
});

describe("stale", () => {
  it("lets edits go after 60 days", () => {
    const edits = [
      { id: "old", at: daysAgo(61) },
      { id: "new", at: daysAgo(59) },
    ];
    expect(stale(edits, NOW)).toEqual(["old"]);
  });
});
