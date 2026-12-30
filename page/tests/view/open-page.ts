/** Opens the whole page, with a stand-in for the database and for Claude. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type {
  Database,
  DocRef,
  DocSnapshot,
  SampleOptions,
  Typed,
} from "../../src/view/claude";

export type Data = Record<string, unknown>;
export type Seed = Record<string, Data>;

const HTML = readFileSync(join(__dirname, "../../public/index.html"), "utf8");
const BODY = /<body>([\s\S]*)<\/body>/
  .exec(HTML)![1]!
  .replace(/<script[\s\S]*?<\/script>/g, "");

export const tick = (ms = 0): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Waits until there's something to give back, for two seconds at most. */
export async function until<T>(
  look: () => T,
  what: string,
): Promise<NonNullable<Exclude<T, false | "">>> {
  for (let i = 0; i < 200; i++) {
    const found = look();
    if (found) return found as NonNullable<Exclude<T, false | "">>;
    await tick(10);
  }
  throw new Error(`This never came: ${what}`);
}

const copy = <T>(data: T): T => JSON.parse(JSON.stringify(data)) as T;
const failure = (code: string): Error =>
  Object.assign(new Error(code), { code });

/** A database in memory that tells its followers about each change. */
class FakeStore implements Database {
  readonly docs = new Map<string, Data>();
  /** While this is set, every write fails. */
  offline = false;
  /** Writes to documents whose path starts with this fail. */
  refuses = "";
  /** How many more writes work before the connection is gone. */
  writesLeft = Infinity;
  private followers = new Set<() => void>();
  private losers: (() => void)[] = [];

  constructor(seed: Seed) {
    for (const [path, data] of Object.entries(seed)) this.docs.set(path, data);
  }

  all(collection: string): Data[] {
    return this.inside(collection).map((doc) => ({
      ...doc.data(),
      id: doc.id,
    }));
  }

  loseConnection(): void {
    for (const lost of this.losers) lost();
  }

  close(): void {
    this.followers.clear();
  }

  doc(path: string): DocRef {
    return {
      set: (data) =>
        this.write(path, () => this.docs.set(path, copy(data) as Data)),
      update: (data) =>
        this.write(path, () => {
          const old = this.docs.get(path);
          if (!old) throw failure("not_found");
          this.docs.set(path, { ...old, ...copy(data) });
        }),
      delete: () => this.write(path, () => this.docs.delete(path)),
      onSnapshot: (next, lost) =>
        this.follow(() => next(this.snapshot(path)), lost),
    };
  }

  collection(name: string): ReturnType<Database["collection"]> {
    return {
      get: async () => {
        if (this.offline) throw failure("offline");
        return { docs: this.inside(name) };
      },
      onSnapshot: (next, lost) =>
        this.follow(() => next({ docs: this.inside(name) }), lost),
    };
  }

  private async write(path: string, change: () => unknown): Promise<void> {
    const isRefused = this.refuses !== "" && path.startsWith(this.refuses);
    if (this.offline || isRefused) throw failure("offline");
    if (--this.writesLeft < 0) throw failure("offline");
    change();
    for (const tell of this.followers) setTimeout(() => this.tell(tell));
  }

  private tell(follower: () => void): void {
    if (this.followers.has(follower)) follower();
  }

  private follow(follower: () => void, lost: () => void): void {
    this.followers.add(follower);
    this.losers.push(lost);
    setTimeout(() => this.tell(follower));
  }

  private snapshot(path: string): DocSnapshot {
    const data = this.docs.get(path);
    return {
      id: path.split("/").pop()!,
      exists: data !== undefined,
      metadata: { fromCache: false },
      data: () => copy(data ?? {}),
    };
  }

  private inside(collection: string): DocSnapshot[] {
    return [...this.docs.keys()]
      .filter((path) => path.startsWith(`${collection}/`))
      .map((path) => this.snapshot(path));
  }
}

/** jsdom draws nothing, so a picture loads at once and comes out empty. */
function fakePictures(works: boolean): string[] {
  const words: string[] = [];
  class LoadedImage {
    onload?: () => void;
    onerror?: () => void;
    set src(_: string) {
      setTimeout(() => (works ? this.onload : this.onerror)?.());
    }
  }
  Object.assign(globalThis, { Image: LoadedImage });
  Object.assign(HTMLCanvasElement.prototype, {
    getContext: () => ({
      drawImage: () => undefined,
      fillRect: () => undefined,
      fillText: (text: string) => words.push(text),
      measureText: (text: string) => ({ width: text.length * 50 }),
    }),
    toBlob: (done: (blob: Blob | null) => void) =>
      done(works ? new Blob(["png"]) : null),
    toDataURL: () => "data:image/png;base64,",
  });
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: {
      load: async () => {
        if (!works) throw new Error("no font");
      },
    },
  });
  return words;
}

export interface PageOptions {
  hash?: string;
  /** What Claude answers. Without it, Claude is at its limit. */
  answer?: (
    count: number,
    prompt: string,
    options: SampleOptions,
  ) => unknown | Promise<unknown>;
  without?: ("db" | "downloads" | "sample" | "claude")[];
  refuseCopy?: boolean;
  withoutClipboard?: boolean;
  refuseSave?: string;
  brokenPictures?: boolean;
  typed?: Typed;
}

let cleanUp: (() => void)[] = [];

/** Lets go of the page, so that it can't draw over the next one. */
export async function closePage(): Promise<void> {
  await tick(20);
  for (const step of cleanUp) step();
  cleanUp = [];
}

function fakeClaude(store: FakeStore, options: PageOptions) {
  const asked: string[] = [];
  const files: { filename: string; data: Blob }[] = [];
  const hot: { take?: () => Typed } = {};
  const offered: Record<string, unknown> = {
    db: store,
    downloads: {
      save: async (file: { filename: string; data: Blob }) => {
        if (options.refuseSave) throw failure(options.refuseSave);
        files.push(file);
      },
    },
    sample: {
      json: async (prompt: string, how: SampleOptions) => {
        asked.push(prompt);
        if (!options.answer) throw failure("rate_limited");
        return options.answer(asked.length, prompt, how);
      },
    },
  };
  for (const name of options.without ?? []) offered[name] = null;
  const claude = {
    use: async (name: string) => offered[name],
    hot: {
      ready: (boot: (typed?: Typed) => void) => boot(options.typed),
      snapshot: (take: () => Typed) => {
        hot.take = take;
      },
    },
  };
  return { asked, files, hot, claude };
}

export async function openPage(seed: Seed = {}, options: PageOptions = {}) {
  const store = new FakeStore(seed);
  const { asked, files, hot, claude } = fakeClaude(store, options);
  const copied: string[] = [];

  document.body.innerHTML = BODY;
  history.replaceState(null, "", options.hash ?? "#");
  const drawnWords = fakePictures(!options.brokenPictures);
  window.scrollTo = () => undefined;
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: options.withoutClipboard
      ? undefined
      : {
          writeText: async (text: string) => {
            if (options.refuseCopy) throw new Error("refused");
            copied.push(text);
          },
        },
  });
  Object.assign(window, {
    claude: options.without?.includes("claude") ? undefined : claude,
  });

  const listen = jest.spyOn(window, "addEventListener");
  jest.isolateModules(() => {
    jest.requireActual("../../src/main");
  });
  const listeners = listen.mock.calls.map(
    ([type, act]) => [type, act] as const,
  );
  listen.mockRestore();
  cleanUp.push(
    () => store.close(),
    () => {
      for (const [type, act] of listeners)
        window.removeEventListener(type, act);
    },
  );

  const $ = <T extends HTMLElement = HTMLElement>(id: string): T =>
    document.getElementById(id) as T;
  if (!options.without?.length) {
    await until(() => $("state").hidden, "the page with what's saved");
  }
  await tick(20);

  const find = (text: string, inside: ParentNode = document) =>
    [...inside.querySelectorAll("button")].find(
      (each) => each.textContent!.trim() === text && !each.closest("[hidden]"),
    );
  return {
    store,
    asked,
    files,
    copied,
    hot,
    /** The words that were drawn on pictures. */
    drawnWords,
    $,
    find,
    /** The text of the element with this id. */
    text: (id: string): string => $(id).textContent ?? "",
    press(text: string, inside?: ParentNode): void {
      const button = find(text, inside);
      if (!button) throw new Error(`There's no button "${text}"`);
      button.click();
    },
    type(box: HTMLTextAreaElement | HTMLInputElement, text: string): void {
      box.value = text;
      box.dispatchEvent(new Event("input", { bubbles: true }));
    },
    async go(view: string): Promise<void> {
      location.hash = view;
      await tick(20);
    },
    /** The box with the drawn note in it. */
    box: () => $("today-note").querySelector("textarea")!,
    cards: () => [
      ...document.querySelectorAll<HTMLElement>("#look-list .card"),
    ],
  };
}
export type Page = Awaited<ReturnType<typeof openPage>>;

/** What a file holds. jsdom's Blob can't say so itself. */
export function readFile(file: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.readAsText(file);
  });
}

const AT = "2026-12-27T00:00:00Z";
export const VOICE: Seed = { "voice/main": { text: "- Be direct." } };
export const THOUGHT: Seed = {
  "thoughts/t1": { text: "Tests should be small", from: "page", at: AT },
};
/** What a fresh page has: a voice file and one thought. */
export const BASE: Seed = { ...VOICE, ...THOUGHT };
export const savedNote = (
  thoughtId: string,
  text: string,
  more: Data = {},
): Data => ({
  thoughtId,
  text,
  original: text,
  kind: "substack",
  state: "pile",
  flags: [],
  at: AT,
  ...more,
});
