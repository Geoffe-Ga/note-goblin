import { DEFAULT_GAP_DAYS, draw } from "../rules/draw";
import { postLink, SITE_NAMES } from "../rules/post-link";
import { betterHour } from "../rules/hours";
import { dayKey } from "../rules/time";
import { type Trial, trial } from "../rules/trial";
import { type Kind, KINDS, type Note } from "../rules/types";
import {
  button,
  byId,
  clock,
  grow,
  h,
  many,
  row,
  say,
  shortDay,
  soft,
  status,
  warn,
} from "./dom";
import {
  dropDraft,
  flagBox,
  isTyping,
  KIND_NAMES,
  noteBox,
  recordEdit,
  sourceLine,
  textOf,
} from "./note-box";
import { picture } from "./picture";
import {
  allNotes,
  type Drawn,
  heard,
  isReady,
  now,
  openHabits,
  patch,
  quietly,
  saved,
  setDoc,
} from "./store";

const USED_SHOWN = 20;
const DEFAULT_HOUR = 11;

let kind: Kind = "substack";
/** What the paper and the list show now, so nothing in use is rebuilt. */
let paperKey = "";
let usedKey = "";

export const hourOf = (which: Kind): number =>
  Number(saved.settings.morning?.[which] ?? DEFAULT_HOUR);

export function chooseKind(chosen: Kind): void {
  kind = chosen;
  for (const each of KINDS) {
    byId(`kind-${each}`).setAttribute("aria-pressed", String(each === kind));
  }
  renderToday();
}

/** The last draw: this morning's, until something newer is drawn here. */
function currentDraw(): Drawn | undefined {
  const here = saved.current[kind];
  const morning = saved.draws.get(dayKey(new Date()));
  const id = morning?.[kind];
  if (!morning || !id) return here;
  const at = morning.times?.[kind] ?? morning.at;
  if (here && here.at >= at) return here;
  return { id, why: morning.why?.[kind] ?? "", at };
}

/** The drawn note, while it can still be copied or was copied just now. */
function drawnNote(current: Drawn | undefined): Note | null {
  const note = current && saved.notes.get(current.id);
  if (!note) return null;
  const copied = note.state === "used" && current.used;
  return note.state === "pile" || copied ? note : null;
}

export function renderToday(): void {
  const current = currentDraw();
  const note = drawnNote(current);
  const pile = allNotes().filter(
    (n) => n.kind === kind && n.state === "pile",
  ).length;
  const shows = note ? [note.id, note.state] : ["none", pile > 0];
  const key = [kind, ...shows, current?.why, isReady()].join("|");
  if (key !== paperKey) {
    paperKey = key;
    byId("today-empty").hidden = note !== null;
    byId("today-note").hidden = note === null;
    if (note && current) showDrawn(note, current);
    else showEmpty(pile);
  } else if (note?.state === "pile") refreshBox(note);
  if (isReady()) showBelow(pile);
}

const drawnBox = (): HTMLTextAreaElement | null =>
  byId("today-note").querySelector("textarea");

/** Takes over a change from another device, unless someone is typing here. */
function refreshBox(note: Note): void {
  const box = drawnBox();
  if (!box || document.activeElement === box || isTyping(note.id)) return;
  if (box.value === textOf(note)) return;
  box.value = textOf(note);
  grow(box);
}

function showEmpty(pile: number): void {
  const paper = byId("today-empty");
  const waiting = allNotes().some((n) => n.state === "new");
  if (!heard.has("notes")) {
    paper.replaceChildren(h("p", {}, "Fetching your pile…"));
  } else if (pile) {
    paper.replaceChildren(
      h("h3", {}, "Ready when you are"),
      h("p", {}, "One comes out at random. You can change it before you copy."),
      row(
        button(`Draw a ${KIND_NAMES[kind]}`, () => drawOne(), { id: "draw" }),
      ),
    );
  } else if (waiting) {
    paper.replaceChildren(
      h("h3", {}, "New ones are waiting"),
      h("p", {}, "Keep the ones you like, and they can be drawn here."),
      row(button("Look them over", () => goTo("look-over"))),
    );
  } else {
    paper.replaceChildren(
      h("h3", {}, "The pile is empty"),
      h(
        "p",
        {},
        "It starts with a thought. One is enough for about ten posts.",
      ),
      row(button("Add a thought", () => goTo("thoughts"))),
    );
  }
}

function goTo(view: string): void {
  location.hash = view;
}

function setCurrent(drawn: Drawn): Promise<unknown> {
  saved.current = { ...saved.current, [kind]: drawn };
  return setDoc("state/current", saved.current);
}

function drawOne(not?: string): void {
  const { gapDays } = saved.settings;
  const { note, why } = draw(allNotes(), kind, {
    ...(gapDays !== undefined && { gapDays }),
    ...(not !== undefined && { not }),
  });
  if (note && note.id === not) {
    say("today-say", "That's the only one you can draw now.");
    return;
  }
  if (note) {
    setCurrent({ id: note.id, why, at: now() }).catch(() =>
      warn(
        "The draw wasn't saved, so another device may show a different one.",
      ),
    );
  }
  paperKey = "";
  renderToday();
  drawnBox()?.focus({ preventScroll: true });
}

function showDrawn(note: Note, current: Drawn): void {
  if (note.state === "used") showCopied(note, current);
  else showReady(note, current);
}

function closeToRecent(current: Drawn): HTMLElement | null {
  if (current.why !== "week") return null;
  const days = many(saved.settings.gapDays ?? DEFAULT_GAP_DAYS, "day");
  return soft(
    `Only thoughts you've used in the last ${days} are left, so this one is close to a recent post.`,
  );
}

/**
 * Copies at once, because phones refuse it after any wait. A browser without
 * a clipboard counts as a refusal too.
 */
const copyText = async (text: string): Promise<void> =>
  navigator.clipboard.writeText(text);

/**
 * Opens the site's own box with what stands in the note's box now. It copies
 * that too, each time, because a phone app may open without the text.
 */
function openLink(
  note: Note,
  box: HTMLTextAreaElement,
  copied: (text: string) => unknown,
  refused: () => void,
): HTMLAnchorElement {
  const link = h(
    "a",
    { class: "button", id: "open-site", rel: "noopener noreferrer" },
    `Open in ${SITE_NAMES[note.kind]}`,
  );
  const refresh = (): void => {
    link.href = postLink(note.kind, box.value);
  };
  refresh();
  box.addEventListener("input", refresh);
  // The box can also change from another device, without an "input".
  for (const type of ["pointerdown", "focus"]) {
    link.addEventListener(type, refresh);
  }
  // The link does its own work, so this only copies.
  link.addEventListener("click", () => {
    const text = box.value;
    copyText(text).then(() => copied(text), refused);
  });
  return link;
}

const OPEN_HINTS: Record<Kind, string> = {
  substack:
    "Your note is filled in there and copied too. You press Post. On a phone it opens Substack's website, where you may have to sign in once.",
  linkedin:
    "Your post is copied too. On a phone LinkedIn opens empty, so press and hold in its box and choose Paste.",
};
const refusedWords = (kind: Kind): string =>
  `Copy was refused here. If ${SITE_NAMES[kind]} opens empty, copy the text by hand.`;

/** A drawn note, ready to change and post. */
function showReady(note: Note, current: Drawn): void {
  const box = noteBox(note, `${KIND_NAMES[note.kind]}, ready to change`);
  const out = status("", "today-say");
  const byHand = button("I copied it", () => markUsed(box.value), {
    class: "alt",
    hidden: true,
  });

  async function markUsed(text: string): Promise<void> {
    recordEdit(note, text);
    quietly(setCurrent({ ...current, used: true }));
    try {
      await patch(`notes/${note.id}`, {
        state: "used",
        usedAt: now(),
        text,
        before: note.text,
      });
      dropDraft(note.id);
    } catch {
      out.textContent =
        "It's copied, but the pile couldn't be updated. It may come up again.";
    }
  }

  async function copy(): Promise<void> {
    const text = box.value;
    try {
      await copyText(text);
    } catch {
      box.focus();
      box.setSelectionRange(0, box.value.length);
      byHand.hidden = false;
      out.textContent =
        "Copy was refused here, so the text is selected for you to copy by hand.";
      return;
    }
    await markUsed(text);
  }

  const link = openLink(note, box, markUsed, () => {
    byHand.hidden = false;
    out.textContent = refusedWords(note.kind);
  });

  const again = button("Draw again", () => drawOne(note.id), {
    class: "alt",
    id: "again",
  });
  fillPaper(
    closeToRecent(current),
    flagBox(note),
    box,
    sourceLine(note),
    picture(note),
    row(
      link,
      button("Copy", copy, { id: "copy", class: "alt" }),
      byHand,
      again,
    ),
    soft(OPEN_HINTS[note.kind]),
    out,
  );
}

/** A note that was copied just now, with a way back. */
function showCopied(note: Note, current: Drawn): void {
  const box = noteBox(note, `${KIND_NAMES[note.kind]}, copied`);
  box.readOnly = true;
  const out = status("", "today-say");

  async function putBack(): Promise<void> {
    undo.disabled = true;
    const before = note.before ?? note.text;
    try {
      await patch(`notes/${note.id}`, {
        state: "pile",
        usedAt: "",
        text: before,
      });
      if (before !== note.text) {
        const draft = { text: note.text, at: now() };
        quietly(setDoc(`drafts/${note.id}`, draft));
      }
      await setCurrent({ ...current, used: false });
    } catch {
      undo.disabled = false;
      out.textContent = "That didn't work. Try again.";
    }
  }

  const undo = button("Undo", putBack, { id: "undo-copy", class: "alt" });
  fillPaper(
    h(
      "p",
      { class: "kind" },
      "Copied, and out of the pile. If it isn't filled in where you post, paste it.",
    ),
    box,
    sourceLine(note),
    picture(note),
    row(
      openLink(
        note,
        box,
        () => (out.textContent = "Copied again."),
        () => (out.textContent = refusedWords(note.kind)),
      ),
      undo,
      button("Draw another", () => drawOne(note.id), { class: "alt" }),
    ),
    out,
  );
}

function fillPaper(...parts: (HTMLElement | null)[]): void {
  byId("today-note").replaceChildren(...parts.filter((part) => part !== null));
}

function showBelow(pile: number): void {
  const progress = trial([...saved.thoughts.values()], allNotes());
  const inPile = `${many(pile, KIND_NAMES[kind])} in the pile.`;
  say("today-count", `${inPile} ${progressLine(progress)}`.trim());
  byId("habit-link").hidden = openHabits().length === 0;
  showResult(progress);
  showUsed();
}

function progressLine(progress: Trial): string {
  if (progress.state === "over") return "";
  if (progress.state === "waiting") {
    const left = many(progress.left, "more thought is", "more thoughts are");
    return `The two weeks start once ${left} in.`;
  }
  const { day, length, used } = progress;
  return day
    ? `Weekday ${day} of ${length}, and you used a note on ${used}.`
    : "The two weeks start on the next weekday.";
}

function showResult(progress: Trial): void {
  const result = byId("result");
  result.hidden = progress.state !== "over";
  if (progress.state !== "over") return;
  const { used, length, posts, changed, skipped } = progress;
  const days = skipped.map((day) => shortDay(`${day}T12:00:00`)).join(", ");
  result.replaceChildren(
    h("h3", {}, "Your two weeks are done"),
    h(
      "p",
      {},
      `You used a note on ${used} of ${many(length, "weekday")}. That was ${many(posts, "post")}, and you changed ${changed} of them before copying.`,
    ),
    h("p", {}, days ? `Skipped: ${days}.` : "No weekday was skipped."),
    h(
      "p",
      {},
      "Tell Claude whether the goblin gets built, or what has to change first.",
    ),
  );
}

function showUsed(): void {
  const used = allNotes()
    .filter((n) => n.state === "used" && n.usedAt)
    .sort((a, b) => b.usedAt!.localeCompare(a.usedAt!))
    .slice(0, USED_SHOWN);
  byId("used").hidden = used.length === 0;
  const key = used.map((n) => `${n.id}${n.well}${n.text.length}`).join();
  if (key === usedKey) return;
  usedKey = key;
  byId("used-list").replaceChildren(
    ...KINDS.map(betterHourLine).filter((line) => line !== null),
    ...used.map(usedLine),
  );
}

function betterHourLine(which: Kind): HTMLElement | null {
  const better = betterHour(allNotes(), which, hourOf(which));
  if (!better) return null;
  const { times, of, hour } = better;
  return h(
    "li",
    {},
    h(
      "b",
      {},
      `${times} of your ${of} ${KIND_NAMES[which]}s that did well went out around ${clock(hour)}. Tell Claude if you want that hour instead.`,
    ),
  );
}

function usedLine(note: Note): HTMLElement {
  const didWell = button(
    "It did well",
    () =>
      patch(`notes/${note.id}`, { well: !note.well }).catch(() =>
        warn("That didn't save. Try again."),
      ),
    { class: "alt", "aria-pressed": String(note.well === true) },
  );
  return h(
    "li",
    {},
    h("p", { class: "text" }, note.text),
    soft(`${KIND_NAMES[note.kind]}, ${shortDay(note.usedAt!)}`),
    didWell,
  );
}
