/** Short ways to make what the page saves. All of it is made up. */
import { DAY } from "../src/rules/time";
import type { Note } from "../src/rules/types";

export const NOW = Date.parse("2026-12-28T19:00:00Z");
export const daysAgo = (days: number): string =>
  new Date(NOW - days * DAY).toISOString();

export const note = (
  id: string,
  thoughtId: string,
  more: Partial<Note> = {},
): Note => ({
  id,
  thoughtId,
  state: "pile",
  kind: "substack",
  text: id,
  at: daysAgo(0),
  ...more,
});

export const usedNote = (
  id: string,
  thoughtId: string,
  usedAt: string,
  more: Partial<Note> = {},
): Note => note(id, thoughtId, { state: "used", usedAt, ...more });
