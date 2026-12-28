import type { Note } from "../rules/types";
import { button, byId, h, many, row, say, status } from "./dom";
import {
  dropDraft,
  flagBox,
  KIND_NAMES,
  noteBox,
  recordEdit,
  sourceLine,
} from "./note-box";
import { picture } from "./picture";
import { allNotes, now, patch, remove, saved, setDoc } from "./store";

/** What's on the page now. A card stays the same element, so no words are lost. */
interface Card {
  element: HTMLElement;
  box: HTMLTextAreaElement;
}
const cards = new Map<string, Card>();
interface Group {
  element: HTMLElement;
  title: HTMLElement;
  end: HTMLElement;
}
const groups = new Map<string, Group>();

type Step = () => Promise<unknown>;
let undoStep: Step | null = null;

function offerUndo(text: string, step: Step): void {
  undoStep = step;
  byId("undo-row").hidden = false;
  say("undo-say", text);
}

export async function undo(): Promise<void> {
  const step = undoStep;
  if (!step) return;
  undoStep = null;
  try {
    await step();
    byId("undo-row").hidden = true;
  } catch {
    undoStep = step;
    say("undo-say", "Undo didn't work. Try again.");
  }
}

/** Takes the note's edit back too, so that nothing is learned from it. */
const backToNew = (note: Note): Promise<unknown> =>
  Promise.all([
    patch(`notes/${note.id}`, { state: "new" }),
    remove(`edits/${note.id}`),
  ]);

async function moveToPile(note: Note, text: string): Promise<void> {
  await patch(`notes/${note.id}`, { state: "pile", text, keptAt: now() });
  recordEdit(note, text);
  dropDraft(note.id);
}

function makeCard(note: Note): Card {
  const name = KIND_NAMES[note.kind];
  const out = status();
  const box = noteBox(note, `${name}, new`);

  async function keep(): Promise<void> {
    const text = box.value.trim();
    if (!text) {
      out.textContent = "There's nothing in it to keep. Drop it instead.";
      return;
    }
    try {
      await moveToPile(note, text);
      offerUndo("Kept. It's in the pile now.", () => backToNew(note));
    } catch {
      out.textContent = "That didn't save. Try again.";
    }
  }

  async function drop(): Promise<void> {
    const { id, ...data } = note;
    const text = box.value;
    try {
      await remove(`notes/${id}`);
      dropDraft(id);
      offerUndo("Dropped.", () => setDoc(`notes/${id}`, { ...data, text }));
    } catch {
      out.textContent = "That didn't work. Try again.";
    }
  }

  const element = h(
    "div",
    { class: "card" },
    h("p", { class: "kind" }, name),
    flagBox(note),
    box,
    sourceLine(note),
    picture(note),
    row(button("Keep", keep), button("Drop", drop, { class: "alt" })),
    out,
  );
  return { element, box };
}

/** Says whether it kept any. */
async function keepRest(thoughtId: string): Promise<boolean> {
  const left = allNotes().filter(
    (n) => n.state === "new" && n.thoughtId === thoughtId,
  );
  const kept: Note[] = [];
  await Promise.all(
    left.map(async (note) => {
      const text = cards.get(note.id)?.box.value.trim();
      if (!text) return;
      try {
        await moveToPile(note, text);
        kept.push(note);
      } catch {
        // The card stays, so it can be kept again.
      }
    }),
  );
  if (!kept.length) return false;
  offerUndo(`Kept ${kept.length} more.`, () =>
    Promise.all(kept.map(backToNew)),
  );
  return true;
}

function makeGroup(thoughtId: string): Group {
  const title = h("p", { class: "text" });
  const out = status();
  const all = button(
    "Keep all that are left",
    async () => {
      all.disabled = true;
      const isKept = await keepRest(thoughtId);
      out.textContent = isKept ? "" : "Nothing was kept. Try again.";
      all.disabled = false;
    },
    { class: "alt" },
  );
  const end = h("div", {}, row(all), out);
  return { element: h("div", { class: "group" }, title, end), title, end };
}

/** Takes away the cards and groups that have nothing new in them. */
function clearSettled(fresh: Note[]): void {
  for (const [id, { element }] of cards) {
    if (fresh.some((n) => n.id === id)) continue;
    element.remove();
    cards.delete(id);
  }
  for (const [id, { element }] of groups) {
    if (fresh.some((n) => n.thoughtId === id)) continue;
    element.remove();
    groups.delete(id);
  }
}

/** Notes first, the shortest on top, then the LinkedIn posts. */
function inOrder(a: Note, b: Note): number {
  if (a.kind === b.kind) return a.text.length - b.text.length;
  return a.kind === "substack" ? -1 : 1;
}

function showCount(count: number): void {
  const badge = byId("new-count");
  badge.hidden = count === 0;
  badge.textContent = String(count);
  const label = count ? `Look over, ${many(count, "new", "new")}` : "Look over";
  byId("tab-look-over").setAttribute("aria-label", label);
  say(
    "look-intro",
    count
      ? "Keep the ones you'd stand behind. Only those can be drawn."
      : "Nothing new to look over.",
  );
}

export function renderLookOver(): void {
  const fresh = allNotes().filter((n) => n.state === "new");
  showCount(fresh.length);
  clearSettled(fresh);
  for (const note of fresh.sort(inOrder)) {
    let group = groups.get(note.thoughtId);
    if (!group) {
      group = makeGroup(note.thoughtId);
      groups.set(note.thoughtId, group);
      byId("look-list").append(group.element);
    }
    const thought = saved.thoughts.get(note.thoughtId);
    group.title.textContent = thought?.text ?? "From a thought";
    if (cards.has(note.id)) continue;
    const card = makeCard(note);
    cards.set(note.id, card);
    group.end.before(card.element);
  }
}
