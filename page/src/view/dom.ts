type Child = Node | string | null | false | undefined;
type Value = string | number | boolean | null | undefined;
type Props = Record<string, Value>;

export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`The page has no #${id}`);
  return element as T;
}

/**
 * Makes an element. Text always goes in as text, so nothing that's saved can
 * become markup. A property that's null or false is left out.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    element.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children) if (child) element.append(child);
  return element;
}

export function button(
  text: string,
  onClick: () => unknown,
  props: Props = {},
): HTMLButtonElement {
  const element = h("button", { type: "button", ...props }, text);
  element.addEventListener("click", () => void onClick());
  return element;
}

export const row = (...children: Child[]): HTMLElement =>
  h("div", { class: "row" }, ...children);
export const soft = (...children: Child[]): HTMLElement =>
  h("p", { class: "soft" }, ...children);
/** A line that screen readers read out when it changes. */
export const status = (text = "", id?: string): HTMLElement =>
  h("p", { class: "say", role: "status", id }, text);

export function say(id: string, text: string): void {
  byId(id).textContent = text;
}

/** Shows a problem in the line at the top of the page. */
export function warn(text: string): void {
  say("state", text);
  byId("state").hidden = false;
}

export function grow(box: HTMLTextAreaElement): void {
  box.style.height = "auto";
  box.style.height = `${box.scrollHeight + 4}px`;
}

export const many = (n: number, one: string, more = `${one}s`): string =>
  `${n} ${n === 1 ? one : more}`;

/** The page is in English, so its dates are too. */
const LOCALE = "en-US";
export const shortDay = (iso: string): string =>
  new Date(iso).toLocaleDateString(LOCALE, {
    month: "short",
    day: "numeric",
  });

export const clock = (hour: number): string =>
  new Date(2026, 0, 5, hour).toLocaleTimeString(LOCALE, { hour: "numeric" });

export const newestFirst = <T extends { at: string }>(items: Iterable<T>) =>
  [...items].sort((a, b) => b.at.localeCompare(a.at));
