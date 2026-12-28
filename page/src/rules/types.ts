/** What the page saves, as it stands in the page's database. */

export const KINDS = ["substack", "linkedin"] as const;
export type Kind = (typeof KINDS)[number];

/** Something the writer should look at before posting. */
export interface Flag {
  what: string;
  words: string;
}

export interface Source {
  title: string;
  url: string;
}

export interface Thought {
  id: string;
  text: string;
  at: string;
  from?: string;
  question?: string;
  answer?: string;
  wroteAt?: string;
}

/** `new` waits to be looked over, `pile` can be drawn, `used` was copied. */
export type NoteState = "new" | "pile" | "used";

export interface Note {
  id: string;
  thoughtId: string;
  kind: Kind;
  state: NoteState;
  text: string;
  at: string;
  /** Claude's own words, before the writer changed any. */
  original?: string;
  /** The text just before it was copied, so that Undo can bring it back. */
  before?: string;
  usedAt?: string;
  keptAt?: string;
  flags?: Flag[];
  /** A line from the note that can stand on a picture. */
  card?: string;
  /** The line on its quote picture, once the writer asked for one. */
  quote?: string;
  passage?: string;
  source?: Source | null;
  well?: boolean;
}

export interface Edit {
  id: string;
  thoughtId: string;
  kind: Kind;
  before: string;
  after: string;
  at: string;
}

export interface Post {
  id: string;
  title: string;
  url: string;
  date: string;
  leave: boolean;
  leaveWhy?: string;
  passages?: { id: string; text: string }[];
}

/** A few sentences from a published post, ready to go to Claude. */
export interface Passage {
  id: string;
  text: string;
  title: string;
  url: string;
}

export interface Picture {
  svg: string;
  alt: string;
}

export interface Sample {
  with: string;
  without: string;
}

export interface VoiceRule {
  id: string;
  rule: string;
  why?: string;
  ask?: string;
  answer?: string;
  sample?: Sample;
  /** The edits that led to the question, for a rule learned from edits. */
  edits?: string[];
}
