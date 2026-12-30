import { passages } from "../../src/rules/passages";
import {
  notesPrompt,
  picturePrompt,
  samplePrompt,
} from "../../src/rules/prompt";
import type { Post } from "../../src/rules/types";
import { daysAgo, NOW } from "../make";

const THIN = "too thin";

describe("notesPrompt", () => {
  it("holds everything there is to work with", () => {
    const prompt = notesPrompt({
      thought: "THOUGHT",
      voice: "VOICE",
      before: ["OLD"],
      angle: "ANGLE",
      question: "QUESTION",
      answer: "ANSWER",
      rules: ["RULE"],
      passages: [{ id: "p1", title: 'A "b"', text: "PASSAGE" }],
    });
    for (const part of [
      "THOUGHT",
      "VOICE",
      "- OLD",
      "ANGLE",
      "QUESTION",
      "ANSWER",
      "- RULE",
      "PASSAGE",
      `post="A 'b'"`,
    ]) {
      expect(prompt).toContain(part);
    }
  });

  it("leaves out the parts that are empty", () => {
    const prompt = notesPrompt({ thought: "a", voice: "b" });
    expect(prompt).not.toMatch(/<passage id|Notes that exist|<angle>|<answer>/);
    expect(prompt).not.toContain("undefined");
  });

  it("asks for a question only when told to, and never after an answer", () => {
    const parts = { thought: "a", voice: "b" };
    expect(notesPrompt(parts)).not.toContain(THIN);
    expect(notesPrompt({ ...parts, askFirst: true })).toContain(THIN);
    expect(
      notesPrompt({ ...parts, askFirst: true, question: "q", answer: "c" }),
    ).not.toContain(THIN);
  });

  it("asks Claude to back up each claim about the writer", () => {
    expect(notesPrompt({ thought: "a", voice: "b" })).toContain('"facts"');
  });

  it("can ask for a few more notes only", () => {
    const prompt = notesPrompt({ thought: "a", voice: "b", more: 2 });
    expect(prompt).toContain("Write 2 more Substack notes");
    expect(prompt).not.toMatch(/Write 8|2 LinkedIn posts/);
  });

  it("speaks of passages in LinkedIn posts only when there are both", () => {
    const parts = { thought: "a", voice: "b" };
    const passages = [{ id: "p1", title: "A", text: "PASSAGE" }];
    const hint = "one of the LinkedIn posts is among them";
    expect(notesPrompt({ ...parts, passages })).toContain(hint);
    expect(notesPrompt(parts)).not.toContain(hint);
    expect(notesPrompt({ ...parts, passages, more: 2 })).not.toContain(hint);
  });

  it("leaves web addresses to the page, and shows Claude none", () => {
    const before = ["OLD\n\nhttps://example.com/p/a"];
    const prompt = notesPrompt({ thought: "a", voice: "b", before });
    expect(prompt).toContain("Never write a web address");
    expect(prompt).toContain("- OLD");
    expect(prompt).not.toContain("https://");
  });
});

describe("the other prompts", () => {
  it("asks for one post with a rule and without it", () => {
    const prompt = samplePrompt("VOICE", "RULE", "THOUGHT");
    expect(prompt).toMatch(/THOUGHT[\s\S]*VOICE[\s\S]*<rule>RULE<\/rule>/);
  });

  it("asks for a different picture only after one was turned down", () => {
    expect(picturePrompt("TEXT", false)).not.toContain("different idea");
    expect(picturePrompt("TEXT", true)).toMatch(/TEXT[\s\S]*different idea/);
  });

  it("asks for a cut-paper scene in the picked colors, without words", () => {
    const prompt = picturePrompt("TEXT", false);
    const colors = new Set(prompt.match(/#[0-9a-f]{6}/g));
    expect(colors).toEqual(
      new Set(["#eee7da", "#7d776c", "#5d7f86", "#8fb0b3", "#b2674a"]),
    );
    expect(prompt).toContain("No words, letters, numbers, arrows, faces");
  });
});

describe("passages", () => {
  const post = (id: string, more: Partial<Post>): Post => ({
    id,
    title: id,
    url: `https://example.com/p/${id}`,
    date: "2026-01-01",
    leave: false,
    ...more,
  });

  it("skips posts left alone and passages used this month", () => {
    const posts = [
      post("a", {
        passages: [
          { id: "a-1", text: "1" },
          { id: "a-2", text: "2" },
        ],
      }),
      post("b", { leave: true, passages: [{ id: "b-1", text: "3" }] }),
      post("c", {}),
    ];
    const notes = [
      { passage: "a-1", at: daysAgo(20) },
      { passage: "a-2", at: daysAgo(31) },
    ];
    expect(passages(posts, notes, NOW)).toEqual([
      { id: "a-2", text: "2", title: "a", url: "https://example.com/p/a" },
    ]);
  });
});
