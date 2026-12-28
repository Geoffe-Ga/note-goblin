import { quoteCard, readPicture } from "../rules/picture";
import { picturePrompt } from "../rules/prompt";
import type { Note, Picture } from "../rules/types";
import { askClaude, explain } from "./claude";
import { button, h, row, status } from "./dom";
import { type FileWords, saveFile } from "./files";
import { textOf } from "./note-box";
import { now, patch, remove, saved, setDoc } from "./store";

const SIDE = 1200;
const PICTURE_FILE: FileWords = {
  done: "Handed to your device.",
  failed: "It didn't save. Press and hold the picture instead.",
  unavailable:
    "It can't be saved from here. Press and hold the picture instead.",
};

/** Turns a drawing into a PNG, because Substack and LinkedIn take no SVG. */
function toPng(svg: string): Promise<{ blob: Blob; url: string }> {
  return new Promise((resolve, reject) => {
    const failed = (): void => reject(new Error("The picture didn't load"));
    const image = new Image();
    image.onerror = failed;
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = SIDE;
      canvas.getContext("2d")?.drawImage(image, 0, 0, SIDE, SIDE);
      canvas.toBlob((blob) => {
        if (blob) resolve({ blob, url: canvas.toDataURL("image/png") });
        else failed();
      }, "image/png");
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

function pictureOf(note: Note): Picture | null {
  const drawn = saved.pictures.get(note.id);
  if (drawn || !note.card) return drawn ?? null;
  return {
    svg: quoteCard(note.card),
    alt: `A yellow card that says: ${note.card}`,
  };
}

/** The notes that Claude is drawing for, so nobody asks twice at once. */
const drawing = new Set<string>();

/** A note's picture, or the button that asks for one. */
export function picture(note: Note): HTMLElement {
  const wrap = h("div", { class: "picture", "data-picture": note.id });
  const out = status();
  const path = `pictures/${note.id}`;

  async function draw(): Promise<void> {
    if (drawing.has(note.id)) return;
    drawing.add(note.id);
    out.textContent = "Claude is drawing. It can take a minute.";
    try {
      const latest = saved.notes.get(note.id) ?? note;
      const answer = await askClaude(
        picturePrompt(textOf(latest), pictureOf(note) !== null),
      );
      const drawn = readPicture(answer);
      if (drawn) {
        await setDoc(path, { ...drawn, at: now() });
        saved.pictures.set(note.id, drawn);
        show();
      } else out.textContent = "That drawing couldn't be used. Try again.";
    } catch (error) {
      out.textContent = explain(error);
    }
    drawing.delete(note.id);
  }

  async function leaveOut(): Promise<void> {
    try {
      if (saved.pictures.has(note.id)) await remove(path);
      if (note.card) await patch(`notes/${note.id}`, { card: "" });
      saved.pictures.delete(note.id);
      note.card = "";
      show();
    } catch {
      out.textContent = "That didn't work. Try again.";
    }
  }

  function showPicture({ svg, alt }: Picture): void {
    const image = h("img", { alt, width: SIDE, height: SIDE });
    let png = new Blob();
    const save = button(
      "Save picture",
      async () => {
        const name = `note-goblin-${note.id}.png`;
        out.textContent = await saveFile(name, png, PICTURE_FILE);
      },
      { class: "alt", disabled: true },
    );
    toPng(svg).then(
      ({ blob, url }) => {
        png = blob;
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
        button("Another picture", draw, { class: "link" }),
        button("Leave it out", leaveOut, { class: "link" }),
      ),
      out,
    );
  }

  function show(): void {
    out.textContent = "";
    const drawn = pictureOf(note);
    if (drawn) showPicture(drawn);
    else {
      wrap.replaceChildren(
        button("Add a picture", draw, { class: "link" }),
        out,
      );
    }
  }

  show();
  return wrap;
}
