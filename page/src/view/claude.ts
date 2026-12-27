/** The parts of Claude's page services that this page uses. */

export interface Metadata {
  fromCache?: boolean;
}
export interface DocSnapshot {
  id: string;
  exists: boolean;
  metadata?: Metadata;
  data(): Record<string, unknown>;
}
export interface QuerySnapshot {
  docs: DocSnapshot[];
  metadata?: Metadata;
}
export interface DocRef {
  set(data: object): Promise<unknown>;
  update(data: object): Promise<unknown>;
  delete(): Promise<unknown>;
  onSnapshot(next: (doc: DocSnapshot) => void, lost: () => void): unknown;
}
export interface CollectionRef {
  get(): Promise<QuerySnapshot>;
  onSnapshot(next: (docs: QuerySnapshot) => void, lost: () => void): unknown;
}
export interface Database {
  doc(path: string): DocRef;
  collection(name: string): CollectionRef;
}
export interface Downloads {
  save(file: { filename: string; data: Blob }): Promise<unknown>;
}
export interface SampleOptions {
  modelTier?: "complex";
  cache?: boolean;
  signal?: AbortSignal;
}
export interface Sampler {
  json(prompt: string, options: SampleOptions): Promise<unknown>;
}

/** What's in the boxes, handed over when a new version of the page loads. */
export interface Typed {
  thought?: string;
  voice?: string | null;
}
interface Hot {
  data?: Typed;
  ready?(boot: (typed?: Typed) => void): void;
  snapshot?(take: () => Typed): void;
}
interface Services {
  db: Database;
  downloads: Downloads;
  sample: Sampler;
}
interface Claude {
  use<K extends keyof Services>(name: K): Promise<Services[K] | null>;
  hot?: Hot;
}
declare global {
  interface Window {
    claude?: Claude;
  }
}

/** Each one is null until it answers, and stays null where it's not offered. */
export const services: { [K in keyof Services]: Services[K] | null } = {
  db: null,
  downloads: null,
  sample: null,
};

/** An error with a code, in the form that Claude's services throw. */
export class CodedError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export function codeOf(error: unknown): string {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : "";
}

const MESSAGES: Record<string, string> = {
  rate_limited:
    "Claude is at its limit for now. Your thought is saved, so try again later.",
  not_granted:
    "This page isn't allowed to ask Claude. Tell Claude in the chat to write the notes instead.",
  sampling_disabled:
    "Claude can't be asked from this page. Tell Claude in the chat to write the notes instead.",
  session_expired: "Sign in to Claude again, then try once more.",
  invalid_json: "Claude's answer couldn't be read. Try again.",
  refused: "Claude wouldn't write about this one.",
  cancelled: "Stopped.",
};

export function explain(
  error: unknown,
  otherwise = "That didn't work. Try again.",
): string {
  return MESSAGES[codeOf(error)] ?? otherwise;
}

export async function askClaude(
  prompt: string,
  signal?: AbortSignal,
): Promise<unknown> {
  if (!services.sample) throw new CodedError("sampling_disabled");
  return services.sample.json(prompt, {
    modelTier: "complex",
    cache: false,
    ...(signal && { signal }),
  });
}
