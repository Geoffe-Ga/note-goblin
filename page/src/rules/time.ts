import type { Note } from "./types";

export const DAY = 86_400_000;

const pad = (n: number): string => String(n).padStart(2, "0");

/** A date as YYYY-MM-DD in the reader's own time zone. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function isWeekday(date: Date): boolean {
  return date.getDay() > 0 && date.getDay() < 6;
}

/** The weekdays on which at least one note was used, oldest first. */
export function usedWeekdays(notes: Note[]): string[] {
  const days = new Set<string>();
  for (const note of notes) {
    if (note.state !== "used" || !note.usedAt) continue;
    const at = new Date(note.usedAt);
    if (isWeekday(at)) days.add(dayKey(at));
  }
  return [...days].sort();
}
