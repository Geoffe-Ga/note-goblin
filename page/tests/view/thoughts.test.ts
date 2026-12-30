import {
  BASE,
  closePage,
  openPage,
  savedNote,
  tick,
  until,
  VOICE,
} from "./open-page";

afterEach(async () => {
  await closePage();
  localStorage.clear();
});

const hash = "#thoughts";

describe("saving a thought", () => {
  it("saves it word for word, and its notes wait to be looked over", async () => {
    const page = await openPage(VOICE, {
      hash,
      answer: () => ({
        notes: [
          { text: "One small test." },
          { text: "Another way to say something else entirely." },
        ],
        linkedin: [{ text: "At work I threw a test away." }],
      }),
    });
    const box = page.$<HTMLTextAreaElement>("thought");
    page.type(box, "  A thought\nwith <b>two</b> lines ");
    page.press("Save and write notes");
    await until(() => page.text("new-count") === "3", "three notes");

    const [thought] = page.store.all("thoughts");
    expect(thought!.text).toBe("A thought\nwith <b>two</b> lines");
    for (const note of page.store.all("notes")) {
      expect(note).toMatchObject({
        state: "new",
        original: note.text,
        thoughtId: thought!.id,
      });
    }
    expect(page.asked[0]).toContain("Be direct.");
    expect(box.value).toBe("");
    expect(document.querySelector("#thought-list b")).toBeNull();
  });

  it("keeps the words in the box when saving fails, and after a reload", async () => {
    const page = await openPage(VOICE, { hash });
    page.store.offline = true;
    page.type(page.$<HTMLTextAreaElement>("thought"), "Keep me");
    page.press("Just save it");
    await until(
      () => page.text("thought-say").includes("didn't save"),
      "words",
    );
    expect(page.$<HTMLTextAreaElement>("thought").value).toBe("Keep me");
    await closePage();

    const again = await openPage(VOICE, { hash });
    expect(again.$<HTMLTextAreaElement>("thought").value).toBe("Keep me");
    again.press("Just save it");
    await until(() => again.store.all("thoughts").length === 1, "the thought");
    expect(localStorage).toHaveLength(0);
  });

  it("saves nothing when it's empty, and asks about a twin once", async () => {
    const page = await openPage(BASE, { hash });
    page.press("Just save it");
    expect(page.text("thought-say")).toContain("nothing to save");

    page.type(page.$<HTMLTextAreaElement>("thought"), "Tests should be small!");
    page.press("Just save it");
    expect(page.text("thought-say")).toContain("nearly the same");
    await tick(20);
    expect(page.store.all("thoughts")).toHaveLength(1);
    page.press("Just save it");
    await until(() => page.store.all("thoughts").length === 2, "both");

    page.type(page.$<HTMLTextAreaElement>("thought"), "Tests should be small!");
    page.press("Just save it");
    expect(page.text("thought-say")).toContain("nearly the same");
  });
});

describe("asking Claude", () => {
  it("passes one question on, and sends the answer along", async () => {
    const page = await openPage(BASE, {
      hash,
      answer: (count) =>
        count === 1
          ? { question: "Which test?" }
          : { notes: [{ text: "The login test." }] },
    });
    page.press("Write notes");
    const box = await until(
      () => page.$<HTMLTextAreaElement>("answer-t1"),
      "the question",
    );
    expect(page.text("thought-list")).toContain("Which test?");
    page.press("Write the notes");
    expect(page.text("thought-list")).toContain("Type an answer first");

    page.type(page.$<HTMLTextAreaElement>("answer-t1"), "The login one");
    expect(box).toBeDefined();
    page.press("Write the notes");
    await until(() => page.store.all("notes").length === 1, "the note");
    expect(page.asked[1]).toContain("The login one");
    expect(page.asked[1]).not.toContain("too thin");
  });

  it("goes on without an answer when the question is skipped", async () => {
    const thought = { ...BASE["thoughts/t1"], question: "Which test?" };
    const page = await openPage(
      { ...VOICE, "thoughts/t1": thought },
      { hash, answer: () => ({ notes: [{ text: "Any test." }] }) },
    );
    page.store.offline = true;
    page.press("Skip the question");
    await until(
      () => page.text("thought-list").includes("didn't save"),
      "words",
    );
    page.store.offline = false;
    page.press("Skip the question");
    await until(() => page.store.all("notes").length === 1, "the note");
    expect(page.asked[0]).toContain("skipped this question");
  });

  it("says when Claude is at its limit, and keeps the thought", async () => {
    const page = await openPage(BASE, { hash });
    page.press("Write notes");
    await until(() => page.text("thought-list").includes("at its limit"), "it");
    expect(page.store.all("thoughts")).toHaveLength(1);
  });

  it("says when this page can't ask", async () => {
    const page = await openPage(BASE, { hash, without: ["sample"] });
    page.press("Write notes");
    await until(
      () => page.text("thought-list").includes("can't be asked"),
      "words",
    );
  });

  it("can be stopped", async () => {
    const page = await openPage(BASE, {
      hash,
      answer: (_, __, { signal }) =>
        new Promise((_resolve, reject) => {
          signal!.addEventListener("abort", () =>
            reject(Object.assign(new Error(), { code: "cancelled" })),
          );
        }),
    });
    page.press("Write notes");
    page.press("Stop");
    await until(() => page.text("thought-list").includes("Stopped."), "words");
  });

  it("saves nothing for a thought that was deleted meanwhile", async () => {
    let finish!: (answer: unknown) => void;
    const page = await openPage(BASE, {
      hash,
      answer: () => new Promise((resolve) => (finish = resolve)),
    });
    page.press("Write notes");
    await until(() => page.asked.length, "the question to Claude");
    await page.store.doc("thoughts/t1").delete();
    await tick(20);
    finish({ notes: [{ text: "The login test." }] });
    await until(() => page.text("thought-say").includes("is gone"), "words");
    expect(page.store.all("notes")).toEqual([]);
  });

  it("asks for more from another angle, and leaves repeats out", async () => {
    const page = await openPage(
      { ...BASE, "notes/a": savedNote("t1", "A test that fails is a gift.") },
      {
        hash,
        answer: () => ({ notes: [{ text: "A test that fails is a gift." }] }),
      },
    );
    page.press("Write more");
    page.press("Cancel");
    page.press("Write more");
    page.type(page.$<HTMLInputElement>("angle-t1"), "Funnier");
    page.press("Write more notes");
    await until(
      () => page.text("thought-list").includes("nothing new to say"),
      "words",
    );
    expect(page.asked[0]).toContain("<angle>Funnier</angle>");
    expect(page.store.all("notes")).toHaveLength(1);
  });

  describe("when some notes repeat older ones", () => {
    const old = {
      ...BASE,
      "notes/a": savedNote("t1", "A test that fails is a gift."),
      "notes/b": savedNote("t1", "Nobody reads a long test."),
    };
    const first = [
      "A test that fails is a gift.",
      "Nobody reads a long test.",
      "Start with the button people press.",
      "My slowest suite was also my proudest.",
      "Delete one today and see who asks.",
    ].map((text) => ({ text }));

    it("asks once for others in their place", async () => {
      const page = await openPage(old, {
        hash,
        answer: (count) =>
          count === 1
            ? { notes: first }
            : {
                notes: [
                  { text: "Nobody reads a long test." },
                  { text: "Name it after what breaks." },
                  { text: "Small ones run while you wait." },
                  { text: "One too many, so it stays out." },
                ],
                linkedin: [{ text: "Nobody asked for this one here." }],
              },
      });
      page.press("Write more");
      page.press("Write more notes");
      await until(
        () => page.text("thought-list").includes("5 new ones"),
        "five new ones",
      );
      expect(page.asked).toHaveLength(2);
      expect(page.asked[1]).toContain("Write 2 more Substack notes");
      expect(page.asked[1]).toContain("- Start with the button people press.");
      const texts = page.store.all("notes").map((note) => note.text);
      expect(texts).toHaveLength(7);
      expect(texts).toContain("Small ones run while you wait.");
    });

    it("keeps the first ones when it's stopped while asking again", async () => {
      const page = await openPage(old, {
        hash,
        answer: (count, _, { signal }) =>
          count === 1
            ? { notes: first }
            : new Promise((_resolve, reject) => {
                signal!.addEventListener("abort", () =>
                  reject(Object.assign(new Error(), { code: "cancelled" })),
                );
              }),
      });
      page.press("Write more");
      page.press("Write more notes");
      await until(() => page.asked.length === 2, "the second request");
      page.press("Stop");
      await until(
        () => page.text("thought-list").includes("3 new ones"),
        "three new ones",
      );
      expect(page.store.all("notes")).toHaveLength(5);
    });

    it("shows what there is when asking again doesn't work", async () => {
      const page = await openPage(old, {
        hash,
        answer: (count) => {
          if (count > 1) throw new Error("at its limit");
          return { notes: first };
        },
      });
      page.press("Write more");
      page.press("Write more notes");
      await until(
        () => page.text("thought-list").includes("3 new ones"),
        "three new ones",
      );
      expect(page.asked).toHaveLength(2);
    });
  });

  it("draws on published posts, except the ones left alone", async () => {
    const post = (name: string, leave: boolean) => ({
      title: `Post ${name}`,
      url: `https://example.com/p/${name}`,
      date: "2026-01-01",
      leave,
      passages: [{ id: `${name}-1`, text: `Passage ${name}` }],
    });
    const page = await openPage(
      { ...BASE, "posts/x": post("x", false), "posts/y": post("y", true) },
      {
        hash,
        answer: () => ({
          notes: [{ text: "From x.", from: "x-1" }, { text: "All mine." }],
        }),
      },
    );
    page.press("Write notes");
    await until(() => page.cards().length === 2, "the notes");
    const texts = page.store.all("notes").map((note) => note.text);
    expect(texts.sort()).toEqual([
      "All mine.",
      "From x.\n\nhttps://example.com/p/x",
    ]);
    expect(page.asked[0]).toContain("Passage x");
    expect(page.asked[0]).not.toContain("Passage y");
    const link = document.querySelector<HTMLAnchorElement>("#look-list a")!;
    expect(link.href).toBe("https://example.com/p/x");
  });
});

describe("a saved thought", () => {
  it("can be changed, and keeps the new words when saving fails", async () => {
    const page = await openPage(BASE, { hash });
    page.press("Change");
    page.press("Cancel");
    page.press("Change");
    const box = () => page.$<HTMLTextAreaElement>("edit-t1");
    expect(box().value).toBe("Tests should be small");
    page.type(box(), "Tests should be tiny");
    page.store.offline = true;
    page.press("Save");
    await until(
      () => page.text("thought-list").includes("still here"),
      "words",
    );
    expect(box().value).toBe("Tests should be tiny");
    page.store.offline = false;
    page.press("Save");
    await until(() => page.text("thought-list").includes("Saved."), "saved");
    expect(page.store.docs.get("thoughts/t1")!.text).toBe(
      "Tests should be tiny",
    );
  });

  it("isn't drawn again under a cursor", async () => {
    const page = await openPage(BASE, { hash });
    page.press("Change");
    const box = page.$<HTMLTextAreaElement>("edit-t1");
    box.focus();
    await page.store.doc("notes/n").set(savedNote("t1", "New one"));
    await tick(30);
    expect(page.$("edit-t1")).toBe(box);
  });

  it("takes its notes, edits and drafts with it, after asking", async () => {
    const other = { text: "Other words here", at: "2026-12-26T00:00:00Z" };
    const page = await openPage(
      {
        ...BASE,
        "notes/a": savedNote("t1", "Aaa"),
        "edits/a": { before: "x", after: "y", at: new Date().toISOString() },
        "drafts/a": { text: "z" },
        "notes/b": savedNote("t2", "Bbb"),
        "thoughts/t2": other,
      },
      { hash },
    );
    const first = () => page.$("thought-list").firstElementChild!;
    page.press("Delete", first());
    expect(first().textContent).toContain("its 1 note or post?");
    page.press("Keep it", first());
    page.press("Delete", first());
    page.store.offline = true;
    page.press("Delete", first());
    await until(() => first().textContent!.includes("couldn't be"), "words");
    page.store.offline = false;
    page.press("Delete", first());
    page.press("Delete", first());
    await until(() => !page.store.docs.has("thoughts/t1"), "it to go");
    expect([...page.store.docs.keys()].sort()).toEqual([
      "notes/b",
      "thoughts/t2",
      "voice/main",
    ]);
  });
});
