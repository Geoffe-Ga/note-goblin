/** Starts the page: hears what's saved, and gives each button its work. */
import { stale } from "./rules/habits";
import { KINDS } from "./rules/types";
import {
  type DocSnapshot,
  type Metadata,
  services,
  type Typed,
} from "./view/claude";
import { askToDelete, deleteData, downloadData, keepData } from "./view/data";
import { byId, grow, say, warn } from "./view/dom";
import { renderLookOver, undo } from "./view/look-over";
import { refreshPictures } from "./view/picture";
import {
  COLLECTIONS,
  DOCUMENTS,
  heard,
  isReady,
  quietly,
  remove,
  saved,
  type SavedName,
} from "./view/store";
import {
  rememberedThought,
  rememberThought,
  renderThoughts,
  saveThought,
} from "./view/thoughts";
import { chooseKind, renderToday } from "./view/today";
import {
  downloadVoice,
  renderVoice,
  saveVoice,
  touchVoice,
  unsavedVoice,
} from "./view/voice";

const VIEWS = ["today", "thoughts", "look-over", "voice"];
const SLOW = 10_000;
const thoughtBox = byId<HTMLTextAreaElement>("thought");
const voiceBox = byId<HTMLTextAreaElement>("voice-text");

function render(): void {
  renderToday();
  renderThoughts();
  renderLookOver();
  renderVoice();
  refreshPictures();
}

/** Shows the view that the address names, or Today. */
function route(): void {
  const wanted = location.hash.slice(1);
  const view = VIEWS.includes(wanted) ? wanted : "today";
  for (const each of VIEWS) {
    byId(`view-${each}`).hidden = each !== view;
    const tab = byId(`tab-${each}`);
    if (each === view) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  // A box in a hidden view has no height, so it's measured once it shows.
  document
    .querySelectorAll<HTMLTextAreaElement>(`#view-${view} [data-note]`)
    .forEach(grow);
  scrollTo(0, 0);
}

const onClick = (id: string, act: () => unknown): void =>
  byId(id).addEventListener("click", () => void act());

function wire(): void {
  addEventListener("hashchange", () => {
    route();
    byId("main").focus({ preventScroll: true });
  });
  for (const kind of KINDS) onClick(`kind-${kind}`, () => chooseKind(kind));
  byId("thought-form").addEventListener("submit", (event) => {
    event.preventDefault();
    void saveThought(true);
  });
  thoughtBox.addEventListener("input", () => rememberThought(thoughtBox.value));
  voiceBox.addEventListener("input", () => touchVoice(true));
  onClick("save-only", () => saveThought(false));
  onClick("undo", undo);
  onClick("voice-save", saveVoice);
  onClick("voice-download", downloadVoice);
  onClick("data-download", downloadData);
  onClick("data-delete", askToDelete);
  onClick("data-no", keepData);
  onClick("data-yes", deleteData);
}

let swept = false;
/** Lets old edits go, once for each visit. */
function sweep(): void {
  if (swept || !heard.has("edits")) return;
  swept = true;
  for (const id of stale([...saved.edits.values()])) {
    quietly(remove(`edits/${id}`));
  }
}

/** Follows everything that's saved, and draws the page at each change. */
function follow(slow: ReturnType<typeof setTimeout>): void {
  const { db } = services;
  if (!db) return;
  const lost = (): void => {
    clearTimeout(slow);
    warn("The connection to what you've saved was lost. Open the page again.");
  };
  const arrived = (name: SavedName, metadata?: Metadata): void => {
    if (!metadata?.fromCache) heard.add(name);
    if (isReady()) {
      clearTimeout(slow);
      byId("state").hidden = true;
    }
    sweep();
    render();
  };
  for (const name of COLLECTIONS) {
    db.collection(name).onSnapshot(({ docs, metadata }) => {
      const entries = docs.map((doc) => [
        doc.id,
        { ...doc.data(), id: doc.id },
      ]);
      Object.assign(saved, { [name]: new Map(entries as [string, object][]) });
      arrived(name, metadata);
    }, lost);
  }
  for (const [name, { path, missing }] of Object.entries(DOCUMENTS)) {
    db.doc(path).onSnapshot((doc: DocSnapshot) => {
      Object.assign(saved, { [name]: doc.exists ? doc.data() : missing });
      arrived(name as SavedName, doc.metadata);
    }, lost);
  }
}

async function start(): Promise<void> {
  if (!thoughtBox.value) thoughtBox.value = rememberedThought();
  route();
  render();
  const { claude } = window;
  if (!claude) {
    say(
      "state",
      "What you've saved can't be reached here. Open this page in Claude.",
    );
    return;
  }
  const slow = setTimeout(
    () =>
      say(
        "state",
        "This is taking a while. Still trying to reach what you've saved.",
      ),
    SLOW,
  );
  void claude.use("downloads").then((it) => (services.downloads = it));
  void claude.use("sample").then((it) => (services.sample = it));
  services.db = await claude.use("db");
  if (services.db) follow(slow);
  else {
    clearTimeout(slow);
    say(
      "state",
      "What you've saved can't be reached here. Open this page in Claude, signed in.",
    );
  }
}

/** Begins with what was typed before a new version of the page took over. */
function boot(typed?: Typed): void {
  if (typed?.thought) thoughtBox.value = typed.thought;
  if (typeof typed?.voice === "string") {
    voiceBox.value = typed.voice;
    touchVoice(true);
  }
  start().catch(() =>
    warn("Something went wrong while loading. Open the page again."),
  );
}

wire();
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ thought: thoughtBox.value, voice: unsavedVoice() }));
if (hot?.ready) hot.ready(boot);
else boot(hot?.data);
