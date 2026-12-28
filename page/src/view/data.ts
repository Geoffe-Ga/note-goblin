import { dayKey } from "../rules/time";
import { CodedError, services } from "./claude";
import { byId, say } from "./dom";
import { saveFile, TEXT_FILE } from "./files";
import { now, remove } from "./store";
import { rememberThought } from "./thoughts";
import { touchVoice } from "./voice";

/** All that's saved for the writer. The guide for Claude isn't part of it. */
const ALL = [
  "thoughts",
  "notes",
  "drafts",
  "edits",
  "draws",
  "pictures",
  "voice",
  "state",
  "settings",
  "posts",
];

async function read(name: string): Promise<{ id: string }[]> {
  if (!services.db) throw new CodedError("no_database");
  const { docs } = await services.db.collection(name).get();
  return docs.map((doc) => ({ ...doc.data(), id: doc.id }));
}

export async function downloadData(): Promise<void> {
  try {
    const all = await Promise.all(
      ALL.map(async (name) => [name, await read(name)] as const),
    );
    const data = {
      madeBy: "Note Goblin",
      at: now(),
      ...Object.fromEntries(all),
    };
    const file = new Blob([JSON.stringify(data, null, 1)], {
      type: "application/json",
    });
    const name = `note-goblin-${dayKey(new Date())}.json`;
    say("data-say", await saveFile(name, file, TEXT_FILE));
  } catch {
    say("data-say", "What's saved couldn't be read. Try again.");
  }
}

export function askToDelete(): void {
  byId("data-confirm").hidden = false;
  byId("data-no").focus();
}

export function keepData(): void {
  byId("data-confirm").hidden = true;
  byId("data-delete").focus();
}

export async function deleteData(): Promise<void> {
  const yes = byId<HTMLButtonElement>("data-yes");
  yes.disabled = true;
  say("data-say", "Deleting…");
  try {
    for (const name of ALL) {
      for (const { id } of await read(name)) await remove(`${name}/${id}`);
    }
    touchVoice(false);
    byId<HTMLTextAreaElement>("voice-text").value = "";
    byId<HTMLTextAreaElement>("thought").value = "";
    rememberThought("");
    say("data-say", "Everything is deleted.");
  } catch {
    say(
      "data-say",
      "Some of it couldn't be deleted. Press Delete everything again.",
    );
  }
  yes.disabled = false;
  byId("data-confirm").hidden = true;
}
