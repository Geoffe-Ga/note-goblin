import { BASE, closePage, openPage, savedNote, until } from "./open-page";

afterEach(closePage);

const hash = "#look-over";
const fresh = (text: string, more = {}) =>
  savedNote("t1", text, { state: "new", ...more });

describe("looking over new notes", () => {
  const seed = {
    ...BASE,
    "notes/a": fresh("Aaa"),
    "notes/b": fresh("Bbbbb"),
    "notes/c": fresh("C", { kind: "linkedin" }),
  };

  it("shows notes first, the shortest on top, under their thought", async () => {
    const page = await openPage(seed, { hash });
    const boxes = page.cards().map((card) => card.querySelector("textarea")!);
    expect(boxes.map((box) => box.value)).toEqual(["Aaa", "Bbbbb", "C"]);
    expect(page.text("look-list")).toContain("Tests should be small");
    expect(page.text("new-count")).toBe("3");
  });

  it("puts a kept note in the pile with its changes, and can undo", async () => {
    const page = await openPage(seed, { hash });
    page.type(page.cards()[0]!.querySelector("textarea")!, "Aaa changed");
    page.press("Keep", page.cards()[0]);
    await until(() => page.cards().length === 2, "one card less");
    expect(page.store.docs.get("notes/a")).toMatchObject({
      state: "pile",
      text: "Aaa changed",
    });
    expect(page.store.docs.get("edits/a")!.before).toBe("Aaa");
    page.press("Undo");
    await until(() => page.cards().length === 3, "the card again");
    await until(() => !page.store.docs.has("edits/a"), "no edit");
  });

  it("deletes a dropped note, and can bring it back", async () => {
    const page = await openPage(seed, { hash });
    page.press("Drop", page.cards()[0]);
    await until(() => !page.store.docs.has("notes/a"), "the note to go");
    await until(() => page.find("Undo"), "Undo");
    page.store.offline = true;
    page.press("Undo");
    await until(() => page.text("undo-say").includes("didn't work"), "words");
    page.store.offline = false;
    page.press("Undo");
    await until(() => page.store.docs.has("notes/a"), "the note");
    expect(page.store.docs.get("notes/a")).toEqual(seed["notes/a"]);
  });

  it("keeps all that are left, except an empty one", async () => {
    const page = await openPage(seed, { hash });
    page.type(page.cards()[2]!.querySelector("textarea")!, " ");
    page.press("Keep", page.cards()[2]);
    expect(page.cards()[2]!.textContent).toContain("nothing in it");
    page.press("Keep all that are left");
    await until(() => page.text("undo-say") === "Kept 2 more.", "the count");
    await until(() => page.cards().length === 1, "one card");
    page.press("Undo");
    await until(() => page.cards().length === 3, "all three");
  });

  it("learns nothing from a note that didn't save", async () => {
    const page = await openPage(seed, { hash });
    const [card] = page.cards();
    // Only the note is gone, so any other write would still work.
    page.store.docs.delete("notes/a");
    page.type(card!.querySelector("textarea")!, "Aaa changed");
    page.press("Keep", card);
    await until(() => card!.textContent!.includes("didn't save"), "words");
    expect(page.store.docs.has("edits/a")).toBe(false);
  });

  it("says when something didn't save", async () => {
    const page = await openPage(seed, { hash });
    page.store.offline = true;
    const [card] = page.cards();
    page.press("Keep", card);
    await until(() => card!.textContent!.includes("didn't save"), "words");
    page.press("Drop", card);
    await until(() => card!.textContent!.includes("didn't work"), "words");
    page.press("Keep all that are left");
    await until(
      () => page.text("look-list").includes("Nothing was kept"),
      "words",
    );
    expect(page.$("undo-row").hidden).toBe(true);
  });
});

describe("a picture", () => {
  const box = { alt: "Two boxes", svg: '<svg><rect width="9"/></svg>' };
  const seed = {
    ...BASE,
    "notes/a": fresh("One. Aaa is strong.", { card: "Aaa is strong." }),
    "notes/b": fresh("word ".repeat(40)),
  };
  const of = (id: string) =>
    document.querySelector<HTMLElement>(`[data-picture="${id}"]`)!;
  const image = (id: string) => of(id).querySelector("img");
  type Opened = Awaited<ReturnType<typeof openPage>>;

  async function quoteIt(page: Opened): Promise<void> {
    page.press("Add a picture", of("a"));
    page.press("Quote a line", of("a"));
    await until(() => image("a"), "the quote");
  }

  it("comes only when it's asked for", async () => {
    const page = await openPage(seed, { hash });
    expect(document.querySelector(".picture img")).toBeNull();
    page.press("Add a picture", of("a"));
    expect(document.activeElement!.textContent).toBe("Quote a line");
    page.press("Never mind", of("a"));
    expect(page.find("Add a picture", of("a"))).toBeDefined();
    expect(page.asked).toHaveLength(0);
  });

  it("quotes the strong line, saves that, and can be left out", async () => {
    const page = await openPage(seed, { hash });
    await quoteIt(page);
    expect(image("a")!.alt).toBe("A white card with the words: Aaa is strong.");
    await until(() => page.drawnWords.length, "the words");
    expect(page.drawnWords.join(" ")).toBe("Aaa is strong.");
    expect(page.store.docs.get("notes/a")!.quote).toBe("Aaa is strong.");

    page.press("Leave it out", of("a"));
    await until(() => page.find("Add a picture", of("a")), "the button");
    expect(page.store.docs.get("notes/a")).toMatchObject({
      quote: "",
      card: "Aaa is strong.",
    });
  });

  it("offers only a drawing when no line is short enough", async () => {
    const page = await openPage(seed, { hash, answer: () => box });
    page.press("Add a picture", of("b"));
    expect(page.find("Quote a line", of("b"))).toBeUndefined();
    page.press("Have Claude draw one", of("b"));
    await until(() => image("b"), "the drawing");
    expect(page.store.docs.get("pictures/b")).toMatchObject({
      alt: "Two boxes",
    });
    page.press("Leave it out", of("b"));
    await until(() => !page.store.docs.has("pictures/b"), "no drawing");
  });

  it("can change from a quote to a drawing", async () => {
    const page = await openPage(seed, { hash, answer: () => box });
    await quoteIt(page);
    page.press("Another picture", of("a"));
    page.press("Have Claude draw one", of("a"));
    await until(() => image("a")?.alt === "Two boxes", "the drawing");
    expect(page.store.docs.get("notes/a")!.quote).toBe("");
  });

  it.each([
    ["notes/", "your quote stays"],
    ["pictures/", "your quote stays"],
  ])("says so when a write to %s fails", async (refuses, words) => {
    const page = await openPage(seed, { hash, answer: () => box });
    await quoteIt(page);
    const before = page.store.docs.get("notes/a")!.quote;
    page.store.refuses = refuses;
    page.press("Another picture", of("a"));
    page.press("Have Claude draw one", of("a"));
    await until(() => of("a").textContent!.includes(words), words);
    expect(page.store.docs.has("pictures/a")).toBe(false);
    expect(before).toBeTruthy();
    expect(page.store.docs.get("notes/a")!.quote).toBe(before);

    page.store.refuses = "";
    page.press("Have Claude draw one", of("a"));
    await until(() => image("a")?.alt === "Two boxes", "the drawing");
  });

  it("says so when a first drawing doesn't save", async () => {
    const page = await openPage(seed, { hash, answer: () => box });
    page.store.offline = true;
    page.press("Add a picture", of("b"));
    page.press("Have Claude draw one", of("b"));
    await until(() => of("b").textContent!.includes("didn't save. Try"), "it");
    expect(image("b")).toBeFalsy();
  });

  it("says so when the quote is lost with the drawing", async () => {
    const page = await openPage(seed, { hash, answer: () => box });
    await quoteIt(page);
    page.press("Another picture", of("a"));
    page.store.writesLeft = 1;
    page.press("Have Claude draw one", of("a"));
    await until(() => of("a").textContent!.includes("gone too"), "words");
  });

  it("still shows a drawing that was saved before", async () => {
    const saved = { ...seed, "pictures/a": { ...box, at: "2026-12-27" } };
    await openPage(saved, { hash });
    expect(image("a")!.alt).toBe("Two boxes");
  });

  it("can be saved", async () => {
    const page = await openPage(seed, { hash });
    await quoteIt(page);
    await until(() => !page.find("Save picture")!.disabled, "the picture");
    page.press("Save picture");
    await until(() => page.files.length, "the file");
    expect(page.files[0]!.filename).toBe("note-goblin-a.png");
  });

  it.each([
    ["when the drawing isn't plain", { answer: () => ({ svg: "no" }) }, "used"],
    ["when Claude is at its limit", {}, "at its limit"],
    [
      "when Claude can't be asked",
      { without: ["sample" as const] },
      "can't be",
    ],
  ])("says so %s", async (_, options, words) => {
    const page = await openPage(seed, { hash, ...options });
    page.press("Add a picture", of("a"));
    page.press("Have Claude draw one", of("a"));
    await until(() => of("a").textContent!.includes(words), words);
  });

  it("says so when it can't be shown, saved or left out", async () => {
    const page = await openPage(seed, { hash, brokenPictures: true });
    await quoteIt(page);
    await until(() => of("a").textContent!.includes("couldn't be shown"), "it");
    page.store.offline = true;
    page.press("Leave it out", of("a"));
    await until(() => of("a").textContent!.includes("didn't work"), "words");
  });
});
