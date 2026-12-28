import { BASE, closePage, openPage, VOICE } from "./open-page";

afterEach(closePage);

describe("opening the page", () => {
  it.each([
    ["outside Claude", "claude" as const, "Open this page in Claude."],
    ["without its database", "db" as const, "signed in"],
  ])("says what to do %s", async (_, missing, words) => {
    const page = await openPage(BASE, { without: [missing] });
    expect(page.$("state").hidden).toBe(false);
    expect(page.text("state")).toContain(words);
  });

  it("says when the connection is lost", async () => {
    const page = await openPage(BASE);
    page.store.loseConnection();
    expect(page.$("state").hidden).toBe(false);
    expect(page.text("state")).toContain("was lost");
  });

  it("shows the view in the address, and Today for any other", async () => {
    const page = await openPage(BASE, { hash: "#voice" });
    expect(page.$("view-voice").hidden).toBe(false);
    expect(page.$("tab-voice").getAttribute("aria-current")).toBe("page");
    await page.go("nowhere");
    expect(page.$("view-today").hidden).toBe(false);
    expect(page.$("tab-voice").hasAttribute("aria-current")).toBe(false);
  });

  it("carries unsaved words over to a new version", async () => {
    const typed = { thought: "Half a thought", voice: "- Half a rule." };
    const page = await openPage(VOICE, { typed });
    expect(page.hot.take!()).toEqual(typed);
    const plain = { ...typed, voice: null };
    await closePage();
    const other = await openPage(VOICE, { typed: plain });
    expect(other.hot.take!()).toEqual(plain);
  });
});
