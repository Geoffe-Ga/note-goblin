import { DAY } from "./time";
import type { Note, Passage, Post } from "./types";

const REST = 30 * DAY;

/** What new notes may draw on: no post left alone, nothing used this month. */
export function passages(
  posts: Post[],
  notes: Pick<Note, "passage" | "at">[],
  now = Date.now(),
): Passage[] {
  const recent = notes.filter((n) => now - Date.parse(n.at) < REST);
  const used = new Set(recent.map((n) => n.passage));
  return posts
    .filter((post) => !post.leave)
    .flatMap((post) =>
      (post.passages ?? [])
        .filter(({ id }) => !used.has(id))
        .map(({ id, text }) => ({
          id,
          text,
          title: post.title,
          url: post.url,
        })),
    );
}
