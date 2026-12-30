import type { Kind } from "./types";

export const SITE_NAMES: Record<Kind, string> = {
  substack: "Substack",
  linkedin: "LinkedIn",
};

/**
 * Where each site writes a new post, and what it calls the text.
 *
 * substack.com/compose leads to this same Substack address. But on an iPhone
 * the Substack app takes that one over and drops the text. It leaves this one
 * to the browser, where the text stays. LinkedIn's app takes over its address
 * and drops the text too, and no address is known that avoids it.
 */
const COMPOSE: Record<Kind, { page: string; text: string }> = {
  substack: { page: "https://substack.com/?action=compose", text: "message" },
  linkedin: {
    page: "https://www.linkedin.com/feed/?shareActive=true",
    text: "text",
  },
};

/** Longer addresses than this get cut off or refused on the way. */
const LONGEST = 8000;

/** The address that opens the site's own box with the text in it. */
export function postLink(kind: Kind, text: string): string {
  const { page, text: name } = COMPOSE[kind];
  // Not searchParams: that writes a space as "+", which not every app reads.
  const whole = `${page}&${name}=${encodeURIComponent(text)}`;
  return whole.length > LONGEST ? page : whole;
}
