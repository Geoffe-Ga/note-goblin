describe("the page", () => {
  const load = () =>
    jest.isolateModules(() => {
      jest.requireActual("../src/main");
    });

  it("says that it isn't here yet", () => {
    document.body.innerHTML = '<p id="state">Loading…</p>';
    load();
    expect(document.body.textContent).toBe("The page isn't here yet.");
  });

  it("leaves a page without that line alone", () => {
    document.body.innerHTML = "<p>Other words</p>";
    load();
    expect(document.body.textContent).toBe("Other words");
  });
});
