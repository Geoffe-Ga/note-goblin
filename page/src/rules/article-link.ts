/**
 * The link to the writer's own article, on a line of its own at the end.
 *
 * Code puts it there from the saved posts, so Claude never types an address.
 */

const LAST_LINE = /\n\s*https:\/\/\S+\s*$/;

/** The words of a note, without a link that ends it. */
export const withoutLink = (text: string): string =>
  text.replace(LAST_LINE, "").trimEnd();

/** The note with its article's link below it. Any other address stays out. */
export function withLink(text: string, url = ""): string {
  if (!/^https:\/\/\S+$/.test(url)) return text;
  return `${withoutLink(text)}\n\n${url}`;
}
