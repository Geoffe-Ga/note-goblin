import { dayKey, isWeekday, usedWeekdays } from "./time";
import type { Note, Thought } from "./types";

/** The trial starts with the fifth thought and lasts ten weekdays. */
const THOUGHTS_NEEDED = 5;
const LENGTH = 10;

/** The hour of the morning note, and the hour when a day counts as done. */
const MORNING = 11;
const EVENING = 18;

export type Trial =
  | { state: "waiting"; left: number }
  | {
      state: "running" | "over";
      /** Which weekday it is, or 0 before the first one. */
      day: number;
      length: number;
      used: number;
      skipped: string[];
      posts: number;
      changed: number;
    };

/** The trial's weekdays up to and including today. */
function weekdaysSince(start: Date, today: Date): string[] {
  const days: string[] = [];
  const day = new Date(start);
  day.setHours(12, 0, 0, 0);
  // The morning note of the starting day may have gone by already.
  if (start.getHours() >= MORNING) day.setDate(day.getDate() + 1);
  while (days.length < LENGTH && dayKey(day) <= dayKey(today)) {
    if (isWeekday(day)) days.push(dayKey(day));
    day.setDate(day.getDate() + 1);
  }
  return days;
}

function isOver(days: string[], now: Date): boolean {
  if (days.length < LENGTH) return false;
  return dayKey(now) > days[LENGTH - 1]! || now.getHours() >= EVENING;
}

export function trial(
  thoughts: Pick<Thought, "at">[],
  notes: Note[],
  now = new Date(),
): Trial {
  const started = thoughts.map((t) => t.at).sort()[THOUGHTS_NEEDED - 1];
  if (!started) {
    return { state: "waiting", left: THOUGHTS_NEEDED - thoughts.length };
  }

  const days = weekdaysSince(new Date(started), now);
  const first = days[0];
  const usedOn = new Set(usedWeekdays(notes));
  const posts = notes.filter(
    (n) =>
      n.state === "used" &&
      n.usedAt &&
      first &&
      dayKey(new Date(n.usedAt)) >= first,
  );
  return {
    state: isOver(days, now) ? "over" : "running",
    day: days.length,
    length: LENGTH,
    used: days.filter((day) => usedOn.has(day)).length,
    skipped: days.filter((day) => !usedOn.has(day)),
    posts: posts.length,
    changed: posts.filter((n) => n.original && n.text !== n.original).length,
  };
}
