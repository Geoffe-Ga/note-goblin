import type { Kind, Note } from "../rules/types";
import { grow, h, soft } from "./dom";
import { now, quietly, remove, saved, setDoc } from "./store";

export const KIND_NAMES: Record<Kind, string> = {
  substack: "Substack note",
  linkedin: "LinkedIn post",
};

/** How long after the last key an unfinished change is saved. */
const PAUSE = 700;
const typing = new Map<string, ReturnType<typeof setTimeout>>();

export const isTyping = (id: string): boolean => typing.has(id);
/** The note's text, with any unfinished change in it. */
export const textOf = (note: Note): string =>
  (saved.drafts.get(note.id) ?? note).text;

function saveDraft(id: string, text: string): void {
  typing.delete(id);
  const note = saved.notes.get(id);
  if (!note) return;
  const path = `drafts/${id}`;
  quietly(
    text === note.text ? remove(path) : setDoc(path, { text, at: now() }),
  );
}

function keepDraft(id: string, text: string): void {
  clearTimeout(typing.get(id));
  typing.set(
    id,
    setTimeout(() => saveDraft(id, text), PAUSE),
  );
}

export function dropDraft(id: string): void {
  clearTimeout(typing.get(id));
  typing.delete(id);
  if (saved.drafts.has(id)) quietly(remove(`drafts/${id}`));
}

export function noteBox(note: Note, label: string): HTMLTextAreaElement {
  const box = h("textarea", {
    "aria-label": label,
    rows: 3,
    spellcheck: "true",
    "data-note": note.id,
  });
  box.value = textOf(note);
  box.addEventListener("input", () => {
    grow(box);
    keepDraft(note.id, box.value);
  });
  requestAnimationFrame(() => grow(box));
  return box;
}

export function flagBox(note: Note): HTMLElement | null {
  if (!note.flags?.length) return null;
  const named = note.flags.map(({ what, words }) =>
    words ? `${what} (“${words}”)` : what,
  );
  return h(
    "div",
    { class: "flag" },
    h("p", {}, h("b", {}, "Look before you post: "), `${named.join(", ")}.`),
  );
}

export function sourceLine(note: Note): HTMLElement | null {
  const source = note.source;
  if (!source || !/^https:\/\//.test(source.url)) return null;
  return soft(
    "Draws on your post ",
    h("a", { href: source.url, rel: "noopener noreferrer" }, source.title),
    ".",
  );
}

/** Keeps Claude's words beside the writer's, so later drafts can learn. */
export function recordEdit(note: Note, after: string): void {
  if (!note.original || after === note.original) return;
  quietly(
    setDoc(`edits/${note.id}`, {
      before: note.original,
      after,
      kind: note.kind,
      thoughtId: note.thoughtId,
      at: now(),
    }),
  );
}
