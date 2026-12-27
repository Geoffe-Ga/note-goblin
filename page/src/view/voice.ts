import { NOTE_RULES } from "../rules/prompt";
import { dayKey } from "../rules/time";
import type { Post } from "../rules/types";
import { byId, clock, h, many, say, shortDay } from "./dom";
import { saveFile, TEXT_FILE } from "./files";
import { now, patch, saved, setDoc } from "./store";
import { hourOf } from "./today";
import { renderVoiceRules } from "./voice-rules";

/** Whether the file on the page has changes that aren't saved. */
let touched = false;
let postKey = "";

const fileBox = (): HTMLTextAreaElement =>
  byId<HTMLTextAreaElement>("voice-text");

export function touchVoice(isTouched: boolean): void {
  touched = isTouched;
}
export const unsavedVoice = (): string | null =>
  touched ? fileBox().value : null;

export function renderVoice(): void {
  const box = fileBox();
  if (saved.voice && !touched && document.activeElement !== box) {
    box.value = saved.voice.text;
  }
  byId("rule-list").replaceChildren(
    ...NOTE_RULES.map(({ rule, basis }) =>
      h(
        "li",
        {},
        `${rule} `,
        h(
          "span",
          { class: "soft" },
          basis === "substack" ? "(Substack suggests it.)" : "(A guess.)",
        ),
      ),
    ),
  );
  renderVoiceRules(() => touched);
  say("morning-line", morningLine());
  renderPosts();
}

function morningLine(): string {
  const today = dayKey(new Date());
  const off = (saved.settings.morning?.off ?? [])
    .filter((day) => day >= today)
    .map((day) => shortDay(`${day}T12:00:00`));
  return [
    `The Substack note comes at ${clock(hourOf("substack"))} and the LinkedIn post at ${clock(hourOf("linkedin"))}, on weekdays.`,
    off.length ? `Days off: ${off.join(", ")}.` : "",
    "To change a time or take days off, tell Claude.",
  ]
    .filter(Boolean)
    .join(" ");
}

function renderPosts(): void {
  const all = [...saved.posts.values()].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  const key = JSON.stringify(all.map((post) => [post.id, post.leave]));
  if (key === postKey) return;
  postKey = key;
  const usable = all.filter((post) => !post.leave).length;
  say(
    "post-count",
    all.length
      ? `${many(usable, "post")} can be used, and ${all.length - usable} are left alone. Untick any that notes should never touch.`
      : "None listed yet. Ask Claude to add your published posts.",
  );
  byId("post-list").replaceChildren(...all.map(postLine));
}

function postLine(post: Post): HTMLElement {
  const id = `post-${post.id}`;
  const tick = h("input", { type: "checkbox", id });
  tick.checked = !post.leave;
  tick.addEventListener("change", () => {
    patch(`posts/${post.id}`, { leave: !tick.checked }).catch(() => {
      tick.checked = !tick.checked;
      say("voice-say", "That didn't save. Try again.");
    });
  });
  const why =
    post.leave && post.leaveWhy
      ? h("span", { class: "soft" }, ` (${post.leaveWhy})`)
      : null;
  return h("li", {}, tick, h("label", { for: id }, post.title, why));
}

export async function saveVoice(): Promise<void> {
  try {
    await setDoc("voice/main", { text: fileBox().value, at: now() });
    touched = false;
    say("voice-say", "Saved. The next notes will follow it.");
  } catch {
    say("voice-say", "It didn't save. Your changes are still in the box.");
  }
}

export async function downloadVoice(): Promise<void> {
  const file = new Blob([fileBox().value], { type: "text/markdown" });
  say("voice-say", await saveFile("my-voice.md", file, TEXT_FILE));
}
