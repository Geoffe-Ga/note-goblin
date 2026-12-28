import type { Kind, Note } from "./types";

const POSTS_NEEDED = 5;
const TIMES_NEEDED = 3;

/** A better hour to post at, once five posts are marked as having done well. */
export function betterHour(
  notes: Note[],
  kind: Kind,
  hour: number,
): { hour: number; times: number; of: number } | null {
  const hours = notes
    .filter((n) => n.kind === kind && n.state === "used" && n.well)
    .map((n) => new Date(n.usedAt ?? n.at).getHours());
  if (hours.length < POSTS_NEEDED) return null;

  const times = (at: number): number => hours.filter((h) => h === at).length;
  const best = hours.reduce((a, b) => (times(b) > times(a) ? b : a));
  const better =
    best !== hour && times(best) >= TIMES_NEEDED && times(best) > times(hour);
  return better ? { hour: best, times: times(best), of: hours.length } : null;
}
