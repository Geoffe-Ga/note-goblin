import { draw, eligible, newId, randomIndex } from "../../src/rules/draw";
import { daysAgo, note, NOW, usedNote } from "../make";

const now = NOW;

describe("randomIndex", () => {
  it("throws away numbers past the last full round", () => {
    const numbers = [0xffffffff, 7];
    const pick = randomIndex(10, (box) => {
      box[0] = numbers.shift()!;
    });
    expect(pick).toBe(7);
  });

  it("picks each place about as often", () => {
    const seen = [0, 0, 0, 0, 0];
    for (let i = 0; i < 20_000; i++) seen[randomIndex(5)]!++;
    // 4,000 each is expected, and 400 off is seven standard deviations.
    for (const times of seen) expect(Math.abs(times - 4000)).toBeLessThan(400);
  });

  it.each([0, -1, 1.5, 2 ** 32])("refuses to pick from %p", (n) => {
    expect(() => randomIndex(n)).toThrow(RangeError);
  });
});

describe("draw", () => {
  it("brings up any note in the pile, and no other", () => {
    const notes = [
      note("a", "t1"),
      note("b", "t2"),
      note("c", "t3"),
      note("new", "t4", { state: "new" }),
      usedNote("used", "t5", daysAgo(30)),
      note("post", "t6", { kind: "linkedin" }),
    ];
    const seen = new Set<string>();
    for (let i = 0; i < 400; i++) {
      seen.add(draw(notes, "substack", { now }).note!.id);
    }
    expect([...seen].sort()).toEqual(["a", "b", "c"]);
  });

  it("offers a recent thought when nothing else is left, and says why", () => {
    const notes = [usedNote("u", "t1", daysAgo(1)), note("a", "t1")];
    const drawn = draw(notes, "substack", { now });
    expect(drawn).toMatchObject({ note: { id: "a" }, why: "week" });
  });

  it("says when the pile is empty", () => {
    expect(draw([], "substack")).toEqual({ note: null, why: "empty" });
  });

  it("brings another note when one is passed over, if there is one", () => {
    const notes = [note("a", "t1"), note("b", "t2")];
    for (let i = 0; i < 50; i++) {
      expect(draw(notes, "substack", { now, not: "a" }).note!.id).toBe("b");
    }
    const only = draw([note("a", "t1")], "substack", { now, not: "a" });
    expect(only.note!.id).toBe("a");
  });
});

describe("eligible", () => {
  const ids = (notes: Parameters<typeof eligible>[0], gapDays?: number) =>
    eligible(notes, "substack", {
      now,
      ...(gapDays !== undefined && { gapDays }),
    }).pool.map((n) => n.id);

  it("skips a thought used in the last seven days", () => {
    const notes = [
      usedNote("u1", "t1", daysAgo(6.9)),
      note("a", "t1"),
      usedNote("u2", "t2", daysAgo(8)),
      note("b", "t2"),
    ];
    expect(ids(notes)).toEqual(["b"]);
    expect(ids(notes, 0)).toEqual(["a", "b"]);
  });

  it("keeps the days of each pile apart", () => {
    const post = usedNote("u", "t1", daysAgo(1), { kind: "linkedin" });
    const waiting = note("a", "t1");
    expect(eligible([post, waiting], "substack", { now })).toEqual({
      pool: [waiting],
      why: "",
    });
  });
});

describe("newId", () => {
  it("makes a new name each time, safe in a path", () => {
    const ids = Array.from({ length: 200 }, newId);
    expect(new Set(ids).size).toBe(200);
    for (const id of ids) expect(id).toMatch(/^[0-9a-z]{15,}$/);
  });
});
