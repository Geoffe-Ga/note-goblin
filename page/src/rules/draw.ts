import { DAY } from "./time";
import type { Kind, Note } from "./types";

export const DEFAULT_GAP_DAYS = 7;

type Fill = (box: Uint32Array<ArrayBuffer>) => unknown;

export interface DrawOptions {
  now?: number;
  /** Days before another note from the same thought can come up. */
  gapDays?: number;
  /** The id of the note to pass over, when another one is asked for. */
  not?: string;
  /** Fills the box with random bits. Only a test needs its own. */
  fill?: Fill;
}

/** `empty` with no notes, `week` when only recent thoughts are left. */
export type DrawReason = "" | "empty" | "week";

const secureFill: Fill = (box) => crypto.getRandomValues(box);

/**
 * An even pick from 0 to n - 1.
 *
 * A plain remainder would favor the first notes a little, so values past the
 * last full round are thrown away.
 */
export function randomIndex(n: number, fill: Fill = secureFill): number {
  if (!Number.isInteger(n) || n < 1 || n > 0xffffffff) {
    throw new RangeError("There is nothing to draw from.");
  }
  const limit = Math.floor(0x100000000 / n) * n;
  const box = new Uint32Array(1);
  do {
    fill(box);
  } while (box[0]! >= limit);
  return box[0]! % n;
}

function recentThoughts(notes: Note[], now: number, gap: number): Set<string> {
  const recent = notes.filter(
    (n) => n.state === "used" && n.usedAt && now - Date.parse(n.usedAt) < gap,
  );
  return new Set(recent.map((n) => n.thoughtId));
}

/** The notes that can come up now, and why the choice may be a poor one. */
export function eligible(
  notes: Note[],
  kind: Kind,
  options: DrawOptions = {},
): { pool: Note[]; why: DrawReason } {
  const { now = Date.now(), gapDays = DEFAULT_GAP_DAYS, not } = options;
  const mine = notes.filter((n) => n.kind === kind);
  const pile = mine.filter((n) => n.state === "pile");
  if (!pile.length) return { pool: [], why: "empty" };

  const recent = recentThoughts(mine, now, gapDays * DAY);
  const fresh = pile.filter((n) => !recent.has(n.thoughtId));
  const pool = fresh.length ? fresh : pile;
  const others = pool.filter((n) => n.id !== not);
  return {
    pool: others.length ? others : pool,
    why: fresh.length ? "" : "week",
  };
}

export function draw(
  notes: Note[],
  kind: Kind,
  options: DrawOptions = {},
): { note: Note | null; why: DrawReason } {
  const { pool, why } = eligible(notes, kind, options);
  if (!pool.length) return { note: null, why };
  return { note: pool[randomIndex(pool.length, options.fill)]!, why };
}

/** A name for a new document: random letters, then the time. */
export function newId(): string {
  const letters = Array.from({ length: 9 }, () => randomIndex(36).toString(36));
  return letters.join("") + Date.now().toString(36);
}
