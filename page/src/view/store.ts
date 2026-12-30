import { habits, type HabitQuestion } from "../rules/habits";
import type {
  Edit,
  Kind,
  Note,
  Picture,
  Post,
  Thought,
  VoiceRule,
} from "../rules/types";
import { CodedError, type DocRef, services } from "./claude";

/** The draw that a page or the morning message made. */
export interface Drawn {
  id: string;
  why?: string;
  at: string;
  used?: boolean;
}
type MorningDraw = Partial<Record<Kind, string | null>> & {
  why?: Partial<Record<Kind, string>>;
  /** When each kind was drawn, because they may come at different hours. */
  times?: Partial<Record<Kind, string>>;
  at: string;
};
interface Settings {
  gapDays?: number;
  rules?: string[];
  morning?: Partial<Record<Kind, number>> & { off?: string[] };
}

/** Everything that's saved, as last heard from the database. */
export const saved = {
  thoughts: new Map<string, Thought>(),
  notes: new Map<string, Note>(),
  drafts: new Map<string, { id: string; text: string }>(),
  edits: new Map<string, Edit>(),
  posts: new Map<string, Post>(),
  pictures: new Map<string, Picture>(),
  draws: new Map<string, MorningDraw>(),
  voice: null as { text: string } | null,
  proposed: null as { rules: VoiceRule[] } | null,
  learned: null as { answers: Record<string, object> } | null,
  settings: {} as Settings,
  current: {} as Partial<Record<Kind, Drawn>>,
};
export type SavedName = keyof typeof saved;

export const COLLECTIONS = [
  "thoughts",
  "notes",
  "drafts",
  "edits",
  "posts",
  "pictures",
  "draws",
] as const;

/** Where each single document lives, and what stands in for a missing one. */
export const DOCUMENTS = {
  voice: { path: "voice/main", missing: null },
  proposed: { path: "voice/proposed", missing: null },
  learned: { path: "voice/learned", missing: null },
  settings: { path: "settings/main", missing: {} },
  current: { path: "state/current", missing: {} },
} as const;

/** What has arrived. The page can't tell what's missing before that. */
export const heard = new Set<SavedName>();
const NEEDED: SavedName[] = [
  "thoughts",
  "notes",
  "voice",
  "settings",
  "current",
  "draws",
];
export const isReady = (): boolean => NEEDED.every((name) => heard.has(name));

export const allNotes = (): Note[] => [...saved.notes.values()];
export const now = (): string => new Date().toISOString();

/** The questions about the writer's habits that wait for an answer. */
export const openHabits = (): HabitQuestion[] =>
  heard.has("learned")
    ? habits([...saved.edits.values()], saved.learned?.answers)
    : [];

/** One write at a time for each document. A later one waits its turn. */
const queues = new Map<string, Promise<unknown>>();
function write(
  path: string,
  act: (doc: DocRef) => Promise<unknown>,
): Promise<unknown> {
  const before = queues.get(path) ?? Promise.resolve();
  const next = before
    .catch(() => undefined)
    .then(() => {
      if (!services.db) throw new CodedError("no_database");
      return act(services.db.doc(path));
    });
  queues.set(path, next);
  return next;
}

export const setDoc = (path: string, data: object): Promise<unknown> =>
  write(path, (doc) => doc.set(data));
export const patch = (path: string, data: object): Promise<unknown> =>
  write(path, (doc) => doc.update(data));
export const remove = (path: string): Promise<unknown> =>
  write(path, (doc) => doc.delete());

/** For a write that the writer needn't hear about when it fails. */
export function quietly(work: Promise<unknown>): void {
  work.catch(() => undefined);
}
