import { alike, dropRepeats } from "../rules/alike";
import { type Draft, readAnswer } from "../rules/answer";
import { newId } from "../rules/draw";
import { passages } from "../rules/passages";
import { notesPrompt, type PromptParts } from "../rules/prompt";
import type { Note, NoteState, Passage, Thought } from "../rules/types";
import { askClaude, explain } from "./claude";
import {
  button,
  byId,
  h,
  many,
  newestFirst,
  row,
  say,
  shortDay,
  soft,
  status,
} from "./dom";
import { allNotes, heard, now, patch, remove, saved, setDoc } from "./store";

/** Two thoughts this alike are probably the same one, saved twice. */
const SAME_THOUGHT = 0.75;
/** With fewer notes than this left, Claude replaces the ones that repeat. */
const FEWEST_NOTES = 5;
const SKIPPED =
  "(The writer skipped this question. Work with the thought as it is.)";
const NOT_WRITTEN = "That didn't work. Your thought is saved, so try again.";

/** What's open under a thought. Only one of these shows at a time. */
type Open = "" | "edit" | "angle" | "delete";
interface RowState {
  open: Open;
  /** What's typed in the open box and not saved yet. */
  typed?: string;
  message: string;
}
const states = new Map<string, RowState>();
const stateOf = (id: string): RowState =>
  states.get(id) ?? { open: "", message: "" };

/** The thoughts that Claude is writing for, each with its way to stop. */
const writing = new Map<string, AbortController>();
const rows = new Map<string, { element: HTMLElement; key: string }>();

const notesOf = (id: string): Note[] =>
  allNotes().filter((n) => n.thoughtId === id);

/** Changes what a thought shows, and draws it again even while typing. */
function update(id: string, change: Partial<RowState>): void {
  states.set(id, { ...stateOf(id), ...change });
  rows.delete(id);
  renderThoughts();
}

// ---- Saving a thought ----

const DRAFT_KEY = "ng-thought";
/** An unsaved thought stays in this browser too. Private windows may refuse. */
export function rememberThought(text: string): void {
  try {
    if (text) localStorage.setItem(DRAFT_KEY, text);
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // It's only a second copy.
  }
}
export function rememberedThought(): string {
  try {
    return localStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
}

let sureOf = "";
/** Asks once before it saves nearly the same thought again. */
function asksAboutTwin(text: string): boolean {
  const twin = [...saved.thoughts.values()].find(
    (t) => alike(t.text, text) >= SAME_THOUGHT,
  );
  if (!twin || sureOf === text) return false;
  sureOf = text;
  say(
    "thought-say",
    `You saved nearly the same thought on ${shortDay(twin.at)}. Press again to save this one too.`,
  );
  return true;
}

function lockForm(locked: boolean): void {
  byId<HTMLButtonElement>("save-write").disabled = locked;
  byId<HTMLButtonElement>("save-only").disabled = locked;
}

export async function saveThought(andWrite: boolean): Promise<void> {
  const box = byId<HTMLTextAreaElement>("thought");
  const text = box.value.trim();
  if (!text) {
    say("thought-say", "There's nothing to save yet.");
    box.focus();
    return;
  }
  if (asksAboutTwin(text)) return;

  lockForm(true);
  say("thought-say", "Saving…");
  const id = newId();
  const thought = { text, from: "page", at: now() };
  try {
    await setDoc(`thoughts/${id}`, thought);
    box.value = "";
    rememberThought("");
    sureOf = "";
    say("thought-say", "Saved.");
    if (!saved.thoughts.has(id)) saved.thoughts.set(id, { id, ...thought });
    if (andWrite) void writeNotes(id);
  } catch {
    say("thought-say", "It didn't save. Your words are still in the box.");
  }
  lockForm(false);
}

// ---- Asking Claude for notes ----

async function writeNotes(id: string, angle = ""): Promise<void> {
  const thought = saved.thoughts.get(id);
  if (!thought || writing.has(id)) return;
  const stop = new AbortController();
  writing.set(id, stop);
  update(id, { open: "", message: "" });
  let message: string;
  try {
    message = await askForNotes(thought, angle, stop.signal);
  } catch (error) {
    message = explain(error, NOT_WRITTEN);
  }
  writing.delete(id);
  say("thought-say", message);
  update(id, { message });
}

const isNote = (draft: Draft): boolean => draft.kind === "substack";

/**
 * Leaves repeats out, and asks once for others when too few notes are left.
 * If that fails or gets stopped, the ones that are there still count.
 */
async function withoutRepeats(
  drafts: Draft[],
  parts: PromptParts,
  known: Passage[],
  signal: AbortSignal,
): Promise<Draft[]> {
  const { kept, repeats } = dropRepeats(drafts, allNotes());
  const missing = FEWEST_NOTES - kept.filter(isNote).length;
  if (missing <= 0 || !repeats.some(isNote)) return kept;

  const usedUp = new Set(kept.map((draft) => draft.passage));
  const left = known.filter(({ id }) => !usedUp.has(id));
  const before = [...(parts.before ?? []), ...drafts.map(({ text }) => text)];
  const again = { ...parts, passages: left, before, askFirst: false };
  try {
    const value = await askClaude(
      notesPrompt({ ...again, more: missing }),
      signal,
    );
    const others = readAnswer(value, left).notes.filter(isNote);
    const fresh = dropRepeats(others, [...allNotes(), ...kept]).kept;
    return [...kept, ...fresh.slice(0, missing)];
  } catch {
    return kept;
  }
}

/** Asks Claude, saves what came back, and says what that was. */
async function askForNotes(
  thought: Thought,
  angle: string,
  signal: AbortSignal,
): Promise<string> {
  const { id, text, question, answer } = thought;
  const known = passages([...saved.posts.values()], allNotes());
  const before = notesOf(id).map((n) => n.text);
  const { rules } = saved.settings;
  const parts: PromptParts = {
    thought: text,
    voice: saved.voice?.text ?? "",
    passages: known,
    before,
    angle,
    askFirst: before.length === 0,
    ...(rules && { rules }),
    ...(question && answer && { question, answer }),
  };
  const got = readAnswer(await askClaude(notesPrompt(parts), signal), known);
  const kept = await withoutRepeats(got.notes, parts, known, signal);

  // It can be deleted in another window while Claude writes.
  if (!saved.thoughts.has(id))
    return "That thought is gone, so nothing was saved.";

  if (got.question && !got.notes.length) {
    await patch(`thoughts/${id}`, { question: got.question });
    return "One question first.";
  }
  if (!kept.length) {
    return "Claude had nothing new to say about this. Try another angle.";
  }
  const fresh = { thoughtId: id, state: "new", at: now() };
  await Promise.all(
    kept.map((note) =>
      setDoc(`notes/${newId()}`, { ...note, original: note.text, ...fresh }),
    ),
  );
  await patch(`thoughts/${id}`, { wroteAt: now() });
  return `${many(kept.length, "new one")} to look over.`;
}

// ---- One thought in the list ----

async function deleteThought(id: string): Promise<void> {
  const parts = ["notes", "drafts", "edits", "pictures"];
  try {
    await Promise.all(
      notesOf(id).flatMap((n) =>
        parts.map((part) => remove(`${part}/${n.id}`)),
      ),
    );
    await remove(`thoughts/${id}`);
  } catch {
    update(id, {
      open: "",
      message: "Some of it couldn't be deleted. Try again.",
    });
  }
}

const COUNTED: [NoteState, string][] = [
  ["new", "to look over"],
  ["pile", "in the pile"],
  ["used", "used"],
];
function summary(thought: Thought): string {
  const mine = notesOf(thought.id);
  const parts = COUNTED.map(
    ([state, words]) =>
      [mine.filter((n) => n.state === state).length, words] as const,
  )
    .filter(([count]) => count > 0)
    .map(([count, words]) => `${count} ${words}`);
  return `Saved ${shortDay(thought.at)}. ${parts.join(", ") || "No notes yet"}.`;
}

/** A box whose unsaved words outlive a redraw. */
function typedBox<T extends HTMLTextAreaElement | HTMLInputElement>(
  id: string,
  box: T,
  start = "",
): T {
  box.value = stateOf(id).typed ?? start;
  box.addEventListener("input", () => {
    states.set(id, { ...stateOf(id), typed: box.value });
  });
  return box;
}

function close(id: string): void {
  states.set(id, { open: "", message: stateOf(id).message });
  update(id, {});
}

function editPart(thought: Thought): HTMLElement {
  const { id } = thought;
  const box = typedBox(
    id,
    h("textarea", {
      id: `edit-${id}`,
      "aria-label": "Change this thought",
      rows: 4,
    }),
    thought.text,
  );
  async function save(): Promise<void> {
    const text = box.value.trim();
    if (!text) return;
    try {
      await patch(`thoughts/${id}`, { text });
      close(id);
      update(id, { message: "Saved." });
    } catch {
      update(id, { message: "It didn't save. Your words are still here." });
    }
  }
  return h(
    "div",
    {},
    box,
    row(
      button("Save", save),
      button("Cancel", () => close(id), { class: "alt" }),
    ),
  );
}

function writingPart(stop: AbortController): HTMLElement {
  return row(
    h("span", {}, "Claude is writing. It can take a minute or two."),
    button("Stop", () => stop.abort(), { class: "alt" }),
  );
}

function questionPart(thought: Thought): HTMLElement {
  const { id } = thought;
  const box = typedBox(
    id,
    h("textarea", {
      id: `answer-${id}`,
      "aria-label": "Your answer",
      rows: 3,
    }),
  );
  async function go(answer: string): Promise<void> {
    if (!answer) {
      update(id, { message: "Type an answer first, or skip the question." });
      return;
    }
    try {
      await patch(`thoughts/${id}`, { answer });
    } catch {
      update(id, { message: "Your answer didn't save. Try again." });
      return;
    }
    saved.thoughts.set(id, { ...thought, answer });
    states.delete(id);
    await writeNotes(id);
  }
  return h(
    "div",
    { class: "ask" },
    h("p", {}, h("b", {}, thought.question)),
    box,
    row(
      button("Write the notes", () => go(box.value.trim())),
      button("Skip the question", () => go(SKIPPED), { class: "alt" }),
    ),
  );
}

function anglePart({ id }: Thought): HTMLElement {
  const label = "Another angle, if you have one";
  const box = typedBox(
    id,
    h("input", {
      type: "text",
      id: `angle-${id}`,
      placeholder: "Funnier, or about hiring, or leave it empty",
    }),
  );
  function write(): void {
    const angle = box.value.trim();
    states.delete(id);
    void writeNotes(id, angle);
  }
  return h(
    "div",
    { class: "ask" },
    h("label", { for: `angle-${id}` }, label),
    box,
    row(
      button("Write more notes", write),
      button("Cancel", () => close(id), { class: "alt" }),
    ),
  );
}

function deletePart({ id }: Thought): HTMLElement {
  const count = notesOf(id).length;
  const notes = count
    ? ` and its ${many(count, "note or post", "notes and posts")}`
    : "";
  return h(
    "div",
    { class: "ask" },
    h("p", {}, `Delete this thought${notes}? This can't be undone.`),
    row(
      button("Delete", () => deleteThought(id)),
      button("Keep it", () => close(id), { class: "alt" }),
    ),
  );
}

function buttonsPart({ id }: Thought): HTMLElement {
  const mine = notesOf(id);
  const open = (part: Open) => () => update(id, { open: part, message: "" });
  return row(
    mine.some((n) => n.state === "new") &&
      button("Look them over", () => {
        location.hash = "look-over";
      }),
    mine.length
      ? button("Write more", open("angle"), { class: "alt" })
      : button("Write notes", () => writeNotes(id), { class: "alt" }),
    button("Change", open("edit"), { class: "link" }),
    button("Delete", open("delete"), { class: "link" }),
  );
}

const waitsForAnswer = (thought: Thought): boolean =>
  Boolean(thought.question && !thought.answer) && !notesOf(thought.id).length;

/** The part under a thought: what it waits for, or what can be done. */
function openPart(thought: Thought): HTMLElement {
  const stop = writing.get(thought.id);
  if (stop) return writingPart(stop);
  const { open } = stateOf(thought.id);
  if (open === "edit") return editPart(thought);
  if (open === "angle") return anglePart(thought);
  if (open === "delete") return deletePart(thought);
  if (waitsForAnswer(thought)) return questionPart(thought);
  return buttonsPart(thought);
}

function thoughtRow(thought: Thought): HTMLElement {
  return h(
    "li",
    { class: "thought" },
    h("p", { class: "text" }, thought.text),
    soft(summary(thought)),
    openPart(thought),
    status(stateOf(thought.id).message),
  );
}

/** Whether the writer has the cursor in a box of this row. */
function isInUse(element: HTMLElement): boolean {
  const active = document.activeElement;
  return (
    element.contains(active) &&
    (active instanceof HTMLTextAreaElement ||
      active instanceof HTMLInputElement)
  );
}

function rowFor(thought: Thought): HTMLElement {
  const { open, message } = stateOf(thought.id);
  const key = JSON.stringify([
    thought.text,
    thought.question,
    thought.answer,
    writing.has(thought.id),
    open,
    message,
    notesOf(thought.id)
      .map((n) => n.state)
      .sort(),
  ]);
  const old = rows.get(thought.id);
  if (old && (old.key === key || isInUse(old.element))) return old.element;
  const element = thoughtRow(thought);
  rows.set(thought.id, { element, key });
  return element;
}

export function renderThoughts(): void {
  const all = newestFirst(saved.thoughts.values());
  byId("thought-none").hidden = all.length > 0 || !heard.has("thoughts");
  for (const id of rows.keys()) if (!saved.thoughts.has(id)) rows.delete(id);

  const list = byId("thought-list");
  const elements = all.map(rowFor);
  const same =
    elements.length === list.children.length &&
    elements.every((element, i) => list.children[i] === element);
  if (!same) list.replaceChildren(...elements);
}
