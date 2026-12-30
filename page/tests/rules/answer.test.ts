import { readAnswer, spotPrivate } from "../../src/rules/answer";

describe("spotPrivate", () => {
  it.each([
    ["Write to sam@example.com.", ["An email address"]],
    ["Call (555) 010-4477.", ["A phone number"]],
    ["It cost $4,200.", ["An amount of money"]],
    ["Meet me at 12 Willow Creek Road.", ["A street address"]],
    ["I rolled that rock forty feet in 2024.", []],
  ])("reads %p", (text, expected) => {
    expect(spotPrivate(text).map((flag) => flag.what)).toEqual(expected);
  });
});

describe("readAnswer", () => {
  const known = [
    { id: "p1", title: "A post", url: "https://example.com/p/a", text: "…" },
  ];

  it("takes what has the right shape and leaves the rest out", () => {
    const answer = {
      notes: [
        {
          text: " Hi\r\nthere ",
          from: "p1",
          flags: [{ what: "A name", words: "Ana" }, 4],
        },
        { text: "" },
        null,
        { text: "x", from: "made-up" },
      ],
      linkedin: "no",
    };
    expect(readAnswer(answer, known).notes).toEqual([
      {
        kind: "substack",
        text: "Hi\nthere\n\nhttps://example.com/p/a",
        flags: [{ what: "A name", words: "Ana" }],
        card: "",
        passage: "p1",
        source: { title: "A post", url: "https://example.com/p/a" },
      },
      {
        kind: "substack",
        text: "x",
        flags: [],
        card: "",
        passage: "",
        source: null,
      },
    ]);
  });

  it.each([null, "text", 4, []])("reads nothing from %p", (value) => {
    expect(readAnswer(value)).toEqual({ question: "", notes: [] });
  });

  it("takes ten notes and two posts at most", () => {
    const answer = {
      notes: Array(14).fill({ text: "a" }),
      linkedin: Array(5).fill({ text: "b" }),
    };
    expect(readAnswer(answer).notes).toHaveLength(12);
  });

  it("points out a claim about the writer that nothing backs up", () => {
    const facts = [
      { says: "For years I refused", from: "none" },
      { says: "I build tools", from: "thought" },
    ];
    const answer = { notes: [{ text: "For years I refused.", facts }] };
    expect(readAnswer(answer).notes[0]!.flags).toEqual([
      { what: "Check that this is true", words: "For years I refused" },
    ]);
  });

  it("names a private detail once, whoever saw it", () => {
    const text = "It cost $40.";
    const flags = [{ what: "Money", words: "$40" }];
    expect(readAnswer({ notes: [{ text, flags }] }).notes[0]!.flags).toEqual(
      flags,
    );
  });
});
