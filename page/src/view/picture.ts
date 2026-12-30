import { readPicture } from "../rules/picture";
import { picturePrompt } from "../rules/prompt";
import { QUOTE, quoteLine, quotePage } from "../rules/quote";
import type { Note, Picture } from "../rules/types";
import { askClaude, explain } from "./claude";
import { button, h, row, status } from "./dom";
import { type FileWords, saveFile } from "./files";
import { textOf } from "./note-box";
import { now, patch, remove, saved, setDoc } from "./store";

const SIDE = QUOTE.side;
const PICTURE_FILE: FileWords = {
  done: "Handed to your device.",
  failed: "It didn't save. Press and hold the picture instead.",
  unavailable:
    "It can't be saved from here. Press and hold the picture instead.",
};
interface Png {
  blob: Blob;
  url: string;
}

/** Makes a PNG, because Substack and LinkedIn take no SVG. */
function toPng(paint: (canvas: CanvasRenderingContext2D) => void) {
  return new Promise<Png>((resolve, reject) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This device can't draw");
    paint(context);
    canvas.toBlob((blob) => {
      if (blob) resolve({ blob, url: canvas.toDataURL("image/png") });
      else reject(new Error("The picture came out empty"));
    }, "image/png");
  });
}

async function drawingPng(svg: string): Promise<Png> {
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const loading = new Image();
    loading.onerror = () => reject(new Error("The picture didn't load"));
    loading.onload = () => resolve(loading);
    loading.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  return toPng((canvas) => canvas.drawImage(image, 0, 0, SIDE, SIDE));
}

/** Drawn by code, so that the words are always right. */
async function quotePng(line: string): Promise<Png> {
  // Without the font, the picture still comes, in the next font of the list.
  await document.fonts.load(QUOTE.font, line).catch(() => undefined);
  return toPng((canvas) => {
    canvas.font = QUOTE.font;
    const page = quotePage(line, (text) => canvas.measureText(text).width);
    canvas.fillStyle = QUOTE.ground;
    canvas.fillRect(0, 0, SIDE, SIDE);
    canvas.fillStyle = QUOTE.mark;
    canvas.fillRect(page.x, page.mark.y, page.mark.width, page.mark.height);
    canvas.fillStyle = QUOTE.ink;
    canvas.font = QUOTE.font.replace("100px", `${page.size}px`);
    for (const { text, y } of page.lines) canvas.fillText(text, page.x, y);
  });
}

interface Shown {
  alt: string;
  png: () => Promise<Png>;
}

/** The picture that the writer asked for, if there is one. */
function pictureOf(note: Note): Shown | null {
  const { quote } = note;
  if (quote) {
    return {
      alt: `A white card with the words: ${quote}`,
      png: () => quotePng(quote),
    };
  }
  const drawn = saved.pictures.get(note.id);
  return drawn ? { alt: drawn.alt, png: () => drawingPng(drawn.svg) } : null;
}

/** The notes that Claude is drawing for, so nobody asks twice at once. */
const drawing = new Set<string>();

const REFRESH = "note-goblin:saved";
/** Shows the pictures that arrived after their notes did. */
export function refreshPictures(): void {
  for (const each of document.querySelectorAll("[data-picture]")) {
    each.dispatchEvent(new Event(REFRESH));
  }
}

/** A note's picture, or the button that asks for one. */
export function picture(note: Note): HTMLElement {
  const wrap = h("div", { class: "picture", "data-picture": note.id });
  const out = status();
  const path = `pictures/${note.id}`;
  const latest = (): Note => saved.notes.get(note.id) ?? note;
  /** What shows now, so that a picture that arrives later can take its place. */
  let shownAs: string | null | undefined;

  async function setQuote(quote: string): Promise<void> {
    await patch(`notes/${note.id}`, { quote });
    latest().quote = quote;
  }

  const putBack = (quote: string): Promise<boolean> =>
    setQuote(quote).then(
      () => true,
      () => latest().quote === quote,
    );

  /**
   * Saves a drawing in place of what was there. The quote goes first, because
   * it would hide the drawing. Says what went wrong, if anything did.
   */
  async function keep(drawn: Picture): Promise<string> {
    const { quote } = latest();
    try {
      if (quote) await setQuote("");
      await setDoc(path, { ...drawn, at: now() });
    } catch {
      if (!quote) return "The drawing didn't save. Try again.";
      return (await putBack(quote))
        ? "The drawing didn't save, so your quote stays. Try again."
        : "The drawing didn't save, and your quote is gone too. Try again.";
    }
    saved.pictures.set(note.id, drawn);
    return "";
  }

  async function draw(): Promise<void> {
    if (drawing.has(note.id)) return;
    drawing.add(note.id);
    out.textContent = "Claude is drawing. It can take a minute.";
    try {
      const isAnother = saved.pictures.has(note.id);
      const answer = await askClaude(
        picturePrompt(textOf(latest()), isAnother),
      );
      const drawn = readPicture(answer);
      const problem = drawn
        ? await keep(drawn)
        : "That drawing couldn't be used. Try again.";
      if (problem) out.textContent = problem;
      else show();
    } catch (error) {
      out.textContent = explain(error);
    }
    drawing.delete(note.id);
  }

  async function orSay(work: () => Promise<void>): Promise<void> {
    try {
      await work();
      show();
    } catch {
      out.textContent = "That didn't work. Try again.";
    }
  }

  const leaveOut = (): Promise<void> =>
    orSay(async () => {
      if (latest().quote) await setQuote("");
      if (saved.pictures.has(note.id)) await remove(path);
      saved.pictures.delete(note.id);
    });

  /** Asks which kind of picture it should be. */
  function offer(): void {
    out.textContent = "";
    const line = quoteLine(textOf(latest()), note.card);
    const kinds = row(
      line &&
        button("Quote a line", () => orSay(() => setQuote(line)), {
          class: "alt",
        }),
      button("Have Claude draw one", draw, { class: "alt" }),
      button("Never mind", show, { class: "link" }),
    );
    kinds.dataset.kinds = "";
    wrap.replaceChildren(kinds, out);
    kinds.querySelector("button")!.focus();
  }

  function showPicture({ alt, png }: Shown): void {
    const image = h("img", { alt, width: SIDE, height: SIDE });
    let file = new Blob();
    const save = button(
      "Save picture",
      async () => {
        const name = `note-goblin-${note.id}.png`;
        out.textContent = await saveFile(name, file, PICTURE_FILE);
      },
      { class: "alt", disabled: true },
    );
    png().then(
      ({ blob, url }) => {
        file = blob;
        image.src = url;
        save.disabled = false;
      },
      () => {
        out.textContent = "This picture couldn't be shown. Ask for another.";
      },
    );
    wrap.replaceChildren(
      image,
      row(
        save,
        button("Another picture", offer, { class: "link" }),
        button("Leave it out", leaveOut, { class: "link" }),
      ),
      out,
    );
  }

  function show(): void {
    out.textContent = "";
    const shown = pictureOf(latest());
    shownAs = shown?.alt ?? null;
    if (shown) showPicture(shown);
    else {
      wrap.replaceChildren(
        button("Add a picture", offer, { class: "link" }),
        out,
      );
    }
  }

  show();
  wrap.addEventListener(REFRESH, () => {
    const isAsking = wrap.querySelector("[data-kinds]") !== null;
    const isNew = (pictureOf(latest())?.alt ?? null) !== shownAs;
    if (isNew && !isAsking && !drawing.has(note.id)) show();
  });
  return wrap;
}
