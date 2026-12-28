import {
  BASE,
  closePage,
  type Data,
  openPage,
  readFile,
  savedNote,
  tick,
  until,
  VOICE,
} from "./open-page";

afterEach(closePage);

const hash = "#voice";
const fileOf = (docs: Map<string, Data>) => docs.get("voice/main")!.text;

describe("a proposed rule", () => {
  const seed = {
    ...VOICE,
    "voice/proposed": {
      rules: [
        { id: "r1", rule: "Joke about yourself.", why: "Seen twice." },
        { id: "r2", rule: "Shout." },
      ],
    },
  };
  const sample = () => ({ without: "Plain one.", with: "Funny one." });

  it("goes in the file only when it's kept, after a sample", async () => {
    const page = await openPage(seed, { hash, answer: sample });
    expect(page.find("Keep it")).toBeUndefined();
    page.press("Show me a sample");
    await until(() => page.find("Keep it"), "the sample");
    expect(page.text("proposed")).toMatch(
      /Without it.*Plain one\..*With it.*Funny one\./s,
    );
    expect(fileOf(page.store.docs)).toBe("- Be direct.");

    page.press("Keep it");
    await until(() => !page.text("proposed").includes("Joke"), "it to go");
    expect(fileOf(page.store.docs)).toBe(
      "- Be direct.\n- Joke about yourself.\n",
    );
    page.press("Leave it out");
    await until(() => page.text("proposed") === "", "none left");
    expect(fileOf(page.store.docs)).not.toContain("Shout");
  });

  it("can be decided without a sample where Claude can't be asked", async () => {
    const page = await openPage(seed, { hash, without: ["sample"] });
    page.press("Show me a sample");
    await until(() => page.find("Keep it"), "the button");
    expect(page.text("proposed")).toContain("can't ask Claude for a sample");
  });

  it.each([
    ["the limit is reached", {}, "at its limit"],
    ["the answer has the wrong shape", { answer: () => ({}) }, "couldn't be"],
  ])("asks to try again when %s", async (_, options, words) => {
    const page = await openPage(seed, { hash, ...options });
    page.press("Show me a sample");
    await until(() => page.text("proposed").includes(words), words);
    expect(page.find("Keep it")).toBeUndefined();
  });

  it("waits for unsaved changes in the file", async () => {
    const page = await openPage(seed, { hash });
    page.type(page.$<HTMLTextAreaElement>("voice-text"), "- Mine.");
    page.press("Leave it out");
    expect(page.text("voice-say")).toContain("Save the file first");
    page.press("Save the file");
    await until(() => page.text("voice-say").startsWith("Saved."), "saved");
    page.store.offline = true;
    page.press("Leave it out");
    await until(() => page.text("voice-say").includes("didn't save"), "words");
  });
});

describe("a habit seen in edits", () => {
  const after =
    "I moved the shelf again today. It took an hour and two bad words.";
  const edit = (thoughtId: string) => ({
    before: `${after} The wall didn't care about any of it. That is the whole lesson here.`,
    after,
    thoughtId,
    kind: "substack",
    at: new Date().toISOString(),
  });

  it("brings one question, and the answer lets the edits go", async () => {
    const page = await openPage(
      {
        ...BASE,
        "edits/1": edit("t1"),
        "edits/2": edit("t1"),
        "edits/3": edit("t2"),
      },
      { hash, answer: () => ({ without: "Long.", with: "Short." }) },
    );
    expect(page.text("proposed")).toContain("keep making my drafts shorter");
    expect(page.$("habit-link").hidden).toBe(false);
    page.press("Show me a sample");
    await until(() => page.find("Keep it"), "the sample");
    expect(page.asked[0]).toContain("Tests should be small");
    page.press("Keep it");
    await until(() => !page.store.all("edits").length, "the edits to go");
    await until(() => page.text("proposed") === "", "the question to go");
    expect(fileOf(page.store.docs)).toContain("shorter than feels natural");
    expect(page.store.docs.get("voice/learned")).toMatchObject({
      answers: { shorter: { answer: "keep" } },
    });
  });

  it("isn't looked for in edits older than 60 days", async () => {
    const old = { ...edit("t1"), at: "2026-01-01T00:00:00Z" };
    const page = await openPage({ ...VOICE, "edits/old": old });
    await until(() => !page.store.docs.has("edits/old"), "the edit to go");
  });
});

describe("the voice file", () => {
  it("keeps changes in the box when saving fails, and can be downloaded", async () => {
    const page = await openPage(VOICE, { hash });
    page.store.offline = true;
    page.type(page.$<HTMLTextAreaElement>("voice-text"), "- Mine.");
    page.press("Save the file");
    await until(
      () => page.text("voice-say").includes("still in the box"),
      "it",
    );
    page.press("Download as .md");
    await until(() => page.files.length, "the file");
    expect(page.files[0]!.filename).toBe("my-voice.md");
    expect(await readFile(page.files[0]!.data)).toBe("- Mine.");
  });

  it.each([
    [{ refuseSave: "declined" }, "because you said no"],
    [{ refuseSave: "broken" }, "didn't save"],
    [{ without: ["downloads" as const] }, "can't be saved from here"],
  ])("says how the download went with %p", async (options, words) => {
    const page = await openPage(VOICE, { hash, ...options });
    page.press("Download as .md");
    await until(() => page.text("voice-say").includes(words), words);
  });
});

describe("published posts and hours", () => {
  it("lists the posts, and lets one be left alone", async () => {
    const post = (date: string, leave: boolean) => ({
      title: `Post of ${date}`,
      url: "https://example.com/p/x",
      date,
      leave,
      leaveWhy: "personal",
    });
    const page = await openPage(
      {
        ...VOICE,
        "posts/x": post("2026-01-01", false),
        "posts/y": post("2026-02-01", true),
        "settings/main": {
          morning: { substack: 9, off: ["2020-01-01", "2999-01-04"] },
        },
      },
      { hash },
    );
    expect(page.text("post-count")).toContain("1 post can be used, and 1 are");
    expect(page.text("post-list")).toMatch(/^Post of 2026-02-01 \(personal\)/);
    expect(page.text("morning-line")).toMatch(/9 AM.*11 AM.*off: Jan 4\./);

    page.$("post-x").click();
    await until(() => page.store.docs.get("posts/x")!.leave === true, "it");
    page.store.offline = true;
    page.$("post-y").click();
    await until(() => page.text("voice-say").includes("didn't save"), "words");
    expect(page.$<HTMLInputElement>("post-y").checked).toBe(false);
  });
});

describe("the writer's data", () => {
  const seed = {
    ...BASE,
    "notes/a": savedNote("t1", "Aaa"),
    "notes/b": savedNote("t1", "Bbb"),
    "settings/main": { gapDays: 7 },
  };

  it("comes out whole in the download", async () => {
    const page = await openPage(seed, { hash });
    page.press("Download everything");
    await until(() => page.files.length, "the file");
    const data = JSON.parse(await readFile(page.files[0]!.data)) as {
      notes: Data[];
      voice: Data[];
    };
    expect(data.notes).toHaveLength(2);
    expect(data.voice[0]!.text).toBe("- Be direct.");

    page.store.offline = true;
    page.press("Download everything");
    await until(() => page.text("data-say").includes("couldn't be read"), "it");
  });

  it("is deleted only after a second yes", async () => {
    const page = await openPage(seed, { hash });
    const confirm = page.$("data-confirm");
    page.press("Delete everything");
    page.press("Keep it", confirm);
    expect(confirm.hidden).toBe(true);
    page.press("Delete everything");
    await tick(20);
    expect(page.store.docs.size).toBe(5);

    page.store.offline = true;
    page.press("Delete everything", confirm);
    await until(() => page.text("data-say").includes("couldn't be"), "words");
    page.store.offline = false;
    page.press("Delete everything");
    page.press("Delete everything", confirm);
    await until(() => page.text("data-say").endsWith("is deleted."), "it");
    expect(page.store.docs.size).toBe(0);
    expect(localStorage.getItem("ng-thought")).toBeNull();
  });
});
