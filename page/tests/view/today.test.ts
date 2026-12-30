import { dayKey } from "../../src/rules/time";
import { BASE, closePage, openPage, savedNote, tick, until } from "./open-page";

afterEach(closePage);

const now = () => new Date().toISOString();
const ago = (days: number, hour = 11) => {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(hour, 0, 0, 0);
  return date.toISOString();
};

describe("copying a note", () => {
  const text = "First line.\n\nThe “second” one. 🪴";
  const seed = { ...BASE, "notes/a": savedNote("t1", text) };

  it("copies what stands in the box, and Undo puts the note back", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    expect(page.box().value).toBe(text);

    const changed = `${text} Changed.`;
    page.type(page.box(), changed);
    page.press("Copy");
    await until(() => page.store.docs.get("notes/a")!.state === "used", "used");
    expect(page.copied).toEqual([changed]);
    expect(page.store.docs.get("edits/a")).toMatchObject({
      before: text,
      after: changed,
    });

    (await until(() => page.$("undo-copy"), "Undo")).click();
    await until(() => page.find("Copy"), "the note, ready again");
    expect(page.store.docs.get("notes/a")).toMatchObject({
      state: "pile",
      text,
    });
    await until(() => page.box().value === changed, "the change");
  });

  it.each([
    ["is refused", { refuseCopy: true }],
    ["isn't there", { withoutClipboard: true }],
  ])("selects the text when copying %s", async (_, options) => {
    const page = await openPage(seed, options);
    page.press("Draw a Substack note");
    page.press("Copy");
    await until(() => page.find("I copied it"), "the way by hand");
    const { selectionStart, selectionEnd } = page.box();
    expect([selectionStart, selectionEnd]).toEqual([0, text.length]);
    expect(page.store.docs.get("notes/a")!.state).toBe("pile");

    page.press("I copied it");
    await until(() => page.store.docs.get("notes/a")!.state === "used", "used");
  });

  it("says so when the pile can't be updated", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.store.offline = true;
    page.press("Copy");
    await until(
      () => page.text("today-say").includes("couldn't be updated"),
      "the message",
    );
  });

  it("says so when Undo doesn't work", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.press("Copy");
    const undo = await until(
      () => page.$<HTMLButtonElement>("undo-copy"),
      "Undo",
    );
    page.store.offline = true;
    undo.click();
    await until(() => page.text("today-say").includes("didn't work"), "words");
    expect(undo.disabled).toBe(false);
  });
});

describe("opening the site", () => {
  const text = "First line.\n\nSecond & last.";
  const seed = { ...BASE, "notes/a": savedNote("t1", text) };
  const link = () => document.getElementById("open-site") as HTMLAnchorElement;
  const filledIn = () => new URL(link().href).searchParams.get("message");
  const stay = (event: Event) => event.preventDefault();
  beforeEach(() => document.addEventListener("click", stay));
  afterEach(() => document.removeEventListener("click", stay));

  it("fills in what stands in the box, copies it, and can be undone", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    expect(link().textContent).toBe("Open in Substack");
    expect(filledIn()).toBe(text);

    page.type(page.box(), "Changed.");
    expect(filledIn()).toBe("Changed.");
    link().click();
    await until(() => page.store.docs.get("notes/a")!.state === "used", "used");
    expect(page.copied).toEqual(["Changed."]);

    await until(() => page.$("undo-copy"), "Undo");
    expect(filledIn()).toBe("Changed.");
    page.$("undo-copy").click();
    await until(() => page.find("Copy"), "the note, ready again");
  });

  it("copies again when it's opened after the note was used", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.press("Copy");
    await until(() => page.$("undo-copy"), "Undo");
    link().click();
    await until(() => page.text("today-say") === "Copied again.", "the words");
    expect(page.copied).toEqual([text, text]);
  });

  it("takes over a change that came without a key press", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.box().value = "From another device.";
    link().dispatchEvent(new Event("pointerdown"));
    expect(filledIn()).toBe("From another device.");
  });

  it("opens LinkedIn for a LinkedIn post, and says to paste", async () => {
    const page = await openPage({
      ...BASE,
      "notes/a": savedNote("t1", text, { kind: "linkedin" }),
    });
    page.$("kind-linkedin").click();
    page.press("Draw a LinkedIn post");
    expect(link().hostname).toBe("www.linkedin.com");
    expect(page.text("today-note")).toContain("opens empty");
  });

  it("says when it can't copy again", async () => {
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.press("Copy");
    await until(() => page.$("undo-copy"), "Undo");
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    link().click();
    await until(() => page.text("today-say").includes("by hand"), "the words");
  });

  it.each([
    ["is refused", { refuseCopy: true }],
    ["isn't there", { withoutClipboard: true }],
  ])("keeps the note in the pile when copying %s", async (_, options) => {
    const page = await openPage(seed, options);
    page.press("Draw a Substack note");
    link().click();
    await until(() => page.find("I copied it"), "the way by hand");
    expect(page.text("today-say")).toContain("Substack opens empty");
    expect(page.store.docs.get("notes/a")!.state).toBe("pile");
  });
});

describe("drawing", () => {
  const two = {
    ...BASE,
    "notes/a": savedNote("t1", "Aaa"),
    "notes/b": savedNote("t2", "Bbb"),
  };

  it("puts a note back when another is drawn", async () => {
    const page = await openPage(two);
    page.press("Draw a Substack note");
    const first = page.box().value;
    page.press("Draw again");
    expect(page.box().value).not.toBe(first);
    const states = page.store.all("notes").map((note) => note.state);
    expect(states).toEqual(["pile", "pile"]);
  });

  it("says when there's no other note", async () => {
    const page = await openPage({ ...BASE, "notes/a": savedNote("t1", "Aaa") });
    page.press("Draw a Substack note");
    page.press("Draw again");
    expect(page.text("today-say")).toContain("the only one");
  });

  it("says when a draw wasn't saved", async () => {
    const page = await openPage(two);
    page.store.offline = true;
    page.press("Draw a Substack note");
    await until(() => !page.$("state").hidden, "the message");
    expect(page.text("state")).toContain("wasn't saved");
  });

  it("shows the morning's draw until another is drawn here", async () => {
    const page = await openPage({
      ...two,
      [`draws/${dayKey(new Date())}`]: { substack: "b", at: now() },
      "state/current": { substack: { id: "a", at: ago(30) } },
    });
    expect(page.box().value).toBe("Bbb");
    page.press("Draw again");
    expect(page.box().value).toBe("Aaa");
  });

  it("takes each kind by its own hour when they come apart", async () => {
    const today = (hour: number) => ago(0, hour);
    const page = await openPage({
      ...two,
      "notes/l": savedNote("t1", "Lll", { kind: "linkedin" }),
      "notes/m": savedNote("t1", "Mmm", { kind: "linkedin" }),
      [`draws/${dayKey(new Date())}`]: {
        linkedin: "l",
        substack: "b",
        times: { linkedin: today(9), substack: today(11) },
        at: today(9),
      },
      "state/current": {
        linkedin: { id: "m", at: today(10) },
        substack: { id: "a", at: today(10) },
      },
    });
    expect(page.box().value).toBe("Bbb");
    page.$("kind-linkedin").click();
    expect(page.box().value).toBe("Mmm");
  });

  it("says when a note is close to a recent post", async () => {
    const page = await openPage({
      ...BASE,
      "notes/a": savedNote("t1", "Aaa"),
      "notes/u": savedNote("t1", "Uuu", { state: "used", usedAt: ago(1) }),
    });
    page.press("Draw a Substack note");
    expect(page.text("today-note")).toContain("in the last 7 days");
  });

  it("keeps an unfinished change for the next visit", async () => {
    const seed = { ...BASE, "notes/a": savedNote("t1", "Aaa") };
    const page = await openPage(seed);
    page.press("Draw a Substack note");
    page.type(page.box(), "Half done");
    await until(() => page.store.docs.has("drafts/a"), "the draft");
    await closePage();

    const later = await openPage(Object.fromEntries(page.store.docs));
    expect(later.box().value).toBe("Half done");
    later.type(later.box(), "Aaa");
    await until(() => !later.store.docs.has("drafts/a"), "no draft");
  });

  it("takes over a change from another device", async () => {
    const page = await openPage({ ...BASE, "notes/a": savedNote("t1", "Aaa") });
    page.press("Draw a Substack note");
    page.box().blur();
    await page.store.doc("drafts/a").set({ text: "From the phone" });
    await until(() => page.box().value === "From the phone", "the change");
  });

  it("points out a private detail above the Copy button", async () => {
    const flags = [{ what: "A person's name", words: "Ana" }, { what: "Work" }];
    const note = savedNote("t1", "Ana was here", { flags });
    const page = await openPage({ ...BASE, "notes/a": note });
    page.press("Draw a Substack note");
    const flag = page.$("today-note").querySelector(".flag")!;
    expect(flag.textContent).toContain("A person's name (“Ana”), Work.");
    expect(
      flag.compareDocumentPosition(page.find("Copy")!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("an empty pile", () => {
  it("keeps the LinkedIn pile apart, and leads to a new thought", async () => {
    const page = await openPage({ ...BASE, "notes/a": savedNote("t1", "Aaa") });
    page.press("LinkedIn post");
    expect(page.text("today-empty")).toContain("The pile is empty");
    page.press("Add a thought");
    await tick(20);
    expect(page.$("view-thoughts").hidden).toBe(false);
    page.$("kind-substack").click();
    expect(page.find("Draw a Substack note")).toBeUndefined();
    await page.go("today");
    expect(page.find("Draw a Substack note")).toBeDefined();
  });

  it("leads to the new notes when there are some", async () => {
    const note = savedNote("t1", "Aaa", { state: "new" });
    const page = await openPage({ ...BASE, "notes/a": note });
    page.press("Look them over", page.$("today-empty"));
    await tick(20);
    expect(page.$("view-look-over").hidden).toBe(false);
  });
});

describe("the two weeks", () => {
  const thoughts = (at: string) =>
    Object.fromEntries(
      [1, 2, 3, 4, 5].map((i) => [`thoughts/t${i}`, { text: `T${i}`, at }]),
    );

  it("counts the thoughts that are missing", async () => {
    const page = await openPage(BASE);
    expect(page.text("today-count")).toContain("4 more thoughts are in");
  });

  it("counts the weekdays while they run", async () => {
    const page = await openPage(thoughts(ago(7, 9)));
    expect(page.text("today-count")).toMatch(/Weekday \d of 10/);
  });

  it("shows the result when they're over", async () => {
    const page = await openPage({
      ...thoughts(ago(30, 9)),
      "notes/u": savedNote("t1", "Uuu", { state: "used", usedAt: ago(20) }),
    });
    expect(page.$("result").hidden).toBe(false);
    expect(page.text("result")).toMatch(/of 10 weekdays.*Skipped: /);
  });
});

describe("what was used", () => {
  it("can be marked as having done well, and may suggest an hour", async () => {
    const well = (i: number) =>
      savedNote("t1", `Post ${i}`, {
        state: "used",
        usedAt: ago(i, 8),
        well: i < 5,
      });
    const page = await openPage({
      ...BASE,
      ...Object.fromEntries(
        [1, 2, 3, 4, 5].map((i) => [`notes/${i}`, well(i)]),
      ),
    });
    expect(page.text("used-list")).not.toContain("went out around");
    const last = page.$("used-list").lastElementChild!;
    page.press("It did well", last);
    await until(
      () => page.text("used-list").includes("went out around 8 AM"),
      "the hour",
    );

    page.store.offline = true;
    page.press("It did well", page.$("used-list").lastElementChild!);
    await until(() => page.text("state").includes("didn't save"), "words");
  });
});
