import { betterHour } from "../../src/rules/hours";
import { usedWeekdays } from "../../src/rules/time";
import { trial } from "../../src/rules/trial";
import { note, usedNote } from "../make";

/** A moment in December 2026, in the time zone the tests run in. */
const at = (day: number, hour = 11, minute = 0): string =>
  new Date(2026, 11, day, hour, minute).toISOString();
const used = (day: number, text = `n${day}`) =>
  usedNote(`n${day}`, "t1", at(day, 11, 5), { text, original: `n${day}` });

describe("usedWeekdays", () => {
  it("counts each weekday once, and no weekend", () => {
    const notes = [
      usedNote("a", "t1", at(28)),
      usedNote("b", "t1", at(28, 15)),
      usedNote("c", "t1", at(29)),
      usedNote("saturday", "t1", at(26)),
      note("waiting", "t1"),
    ];
    expect(usedWeekdays(notes)).toEqual(["2026-12-28", "2026-12-29"]);
  });
});

describe("trial", () => {
  const four = [22, 22, 23, 23].map((day) => ({ at: at(day, 9) }));
  const five = [...four, { at: at(27, 15) }]; // a Sunday

  it("waits for the fifth thought", () => {
    expect(trial(four, [])).toEqual({ state: "waiting", left: 1 });
  });

  it("counts weekdays, used notes and changes while it runs", () => {
    const notes = [used(28), used(29, "changed")];
    expect(trial(five, notes, new Date(2026, 11, 30, 12))).toEqual({
      state: "running",
      day: 3,
      length: 10,
      used: 2,
      skipped: ["2026-12-30"],
      posts: 2,
      changed: 1,
    });
  });

  it("starts the next day when that morning's note has gone by", () => {
    const early = [...four, { at: at(28, 9) }];
    const late = [...four, { at: at(28, 12) }];
    const evening = new Date(2026, 11, 28, 20);
    expect(trial(early, [], evening)).toMatchObject({ day: 1 });
    expect(trial(late, [], evening)).toMatchObject({ day: 0, posts: 0 });
  });

  it("ends in the evening of the tenth weekday", () => {
    const tenth = (hour: number) => new Date(2027, 0, 8, hour);
    expect(trial(five, [used(28)], tenth(12))).toMatchObject({
      state: "running",
      day: 10,
    });
    expect(trial(five, [used(28)], tenth(18)).state).toBe("over");
    expect(trial(five, [used(28)], new Date(2027, 0, 9, 9))).toMatchObject({
      state: "over",
      day: 10,
      used: 1,
    });
  });
});

describe("betterHour", () => {
  const well = (day: number, hour: number) =>
    usedNote(`w${day}`, "t1", at(day, hour), { well: true });
  const three = [well(1, 8), well(2, 8), well(3, 8)];

  it("says nothing before five posts did well", () => {
    expect(betterHour([...three, well(4, 11)], "substack", 11)).toBeNull();
  });

  it("names the hour that did better than the usual one", () => {
    const notes = [...three, well(4, 11), well(5, 11)];
    expect(betterHour(notes, "substack", 11)).toEqual({
      hour: 8,
      times: 3,
      of: 5,
    });
    expect(betterHour(notes, "substack", 8)).toBeNull();
    expect(betterHour(notes, "linkedin", 11)).toBeNull();
  });
});
