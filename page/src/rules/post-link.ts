import type { Kind } from "./types";

export const SITE_NAMES: Record<Kind, string> = {
  substack: "Substack",
  linkedin: "LinkedIn",
};

/**
 * Where each site writes a new post. Substack hands "text" on to its own box.
 * LinkedIn's website does the same with "text", but it doesn't document that,
 * and its phone app is said to leave the text out.
 */
const COMPOSE: Record<Kind, string> = {
  substack: "https://substack.com/compose",
  linkedin: "https://www.linkedin.com/feed/?shareActive=true",
};

/** Longer addresses than this get cut off or refused on the way. */
const LONGEST = 8000;

/** The address that opens the site's own box with the text in it. */
export function postLink(kind: Kind, text: string): string {
  const link = new URL(COMPOSE[kind]);
  // Not searchParams: that writes a space as "+", which not every app reads.
  const before = link.search ? `${link.search}&` : "?";
  const whole = `${link.origin}${link.pathname}${before}text=${encodeURIComponent(text)}`;
  return whole.length > LONGEST ? COMPOSE[kind] : whole;
}
