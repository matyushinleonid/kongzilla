// @vitest-environment jsdom
/**
 * Starting over.
 *
 * One button in the title bar and one key, both asking first, because the
 * session lives in the address and the address is rewritten in place: once it
 * is gone, Back does not bring it back. What is checked is that the question
 * is a real one - no keeps everything, to the byte - and that yes leaves the
 * app exactly where an empty session would, whatever was open at the time.
 */

import { describe, expect, test, vi } from "vitest";

import { Engine } from "../../wasm/kongzilla_wasm.js";
import { chrome, restore, snapshot, state } from "../../src/store";
import { readHash } from "../../src/share";
import { BINDINGS } from "../../src/ui/hotkeys";
import { card, cell, open, pin, row, seats2, tab, type, useApp, type App } from "./driving";

useApp();

/** The title bar's New button. */
const newButton = (app: App) => app.menubar.querySelector<HTMLButtonElement>(".new-session")!;
/** The question, if it is on screen. */
const dialog = () => document.querySelector<HTMLElement>(".confirm-sheet");
const answer = (which: "yes" | "cancel") =>
  dialog()!.querySelector<HTMLButtonElement>(`.confirm-${which}`)!;

/** Lets the button's handler, which waits on the answer, carry on. */
async function settle(app: App): Promise<void> {
  await new Promise((resolve) => window.setTimeout(resolve, 0));
  app.render();
}

/** What an empty session looks like when it is saved. */
const empty = () => new Engine().snapshot();

/**
 * A session with something in every corner of it, and a window or two open.
 *
 * Every one of these is something starting over has to take away, and every
 * one of them is something Cancel has to leave exactly where it was.
 */
async function busy(): Promise<App> {
  const app = await open();
  card(app.board, "Kh");
  card(app.board, "7h");
  card(app.board, "2c");
  card(app.board, "9d");
  type(app, "AQs,QJs,AQo,QQ");
  seats2(app)[1].click();
  app.render();
  type(app, "KTo,88");
  app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
  app.render();
  app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
  app.render();
  card(app.strip, "Ts");
  card(app.strip, "Td");
  // A dead card, once the dealing is done.
  card(app.strip, "As");
  seats2(app)[0].click();
  app.render();
  app.press(" ");
  row(app, "ace high").click();
  app.render();
  app.press("1");
  app.flops.querySelector<HTMLButtonElement>(".flop-pick")!.click();
  app.render();
  const pot = app.calc.querySelector<HTMLInputElement>(".calc-pot")!;
  pot.value = "100";
  pot.dispatchEvent(new window.Event("input", { bubbles: true }));
  tab(app, "eq-matrix").click();
  app.render();
  chrome.eqThreshold = 60;
  // A category open over the matrix, and a cell's breakdown pinned.
  const shifted = new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true });
  Object.defineProperty(shifted, "shiftKey", { value: true });
  row(app, "flushdraw").dispatchEvent(shifted);
  app.render();
  pin(app, "AQs");
  return app;
}

describe("starting over", () => {
  test("New asks first, holds the focus on Cancel, and Cancel keeps everything", async () => {
    const app = await busy();
    const before = {
      saved: snapshot(),
      hash: window.location.hash,
      chrome: structuredClone(chrome),
    };
    expect(state().players.length).toBe(4);
    expect(newButton(app).textContent).toBe("New");
    expect(newButton(app).title).toBe("Start over with nothing on the table (N)");

    newButton(app).click();
    expect(dialog()).not.toBeNull();
    expect(dialog()!.getAttribute("role")).toBe("alertdialog");
    expect(dialog()!.querySelector("h2")!.textContent).toBe("Start over?");
    expect(document.activeElement).toBe(answer("cancel"));
    // Nothing happens while the question is up.
    expect(snapshot()).toBe(before.saved);

    // Answering is a press inside the box, which closes nothing behind it.
    answer("cancel").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    answer("cancel").click();
    await settle(app);
    expect(dialog()).toBeNull();
    expect(snapshot()).toBe(before.saved);
    expect(window.location.hash).toBe(before.hash);
    expect(chrome.editing).toBe(before.chrome.editing);
    expect(chrome.suitCell).toBe(before.chrome.suitCell);
    expect(chrome.pot).toBe(100);
    expect(chrome.eqThreshold).toBe(60);
  });

  test("Start over leaves the app as an empty session would, whatever was open", async () => {
    const app = await busy();
    const kept = { theme: chrome.theme, columns: structuredClone(chrome.columns) };
    expect(app.range.querySelectorAll("[inert]").length).toBeGreaterThan(0);
    newButton(app).click();
    answer("yes").click();
    await settle(app);

    expect(dialog()).toBeNull();
    expect(snapshot()).toBe(empty());
    expect(readHash()).toBe(empty());
    const view = state();
    expect(view.players.map((player) => player.name)).toEqual(["Range A", "Range B"]);
    expect(view.players.every((player) => player.combos === 0 && player.hand === null)).toBe(true);
    expect(view.board).toBe("");
    expect(view.dealt).toEqual([]);
    expect(view.filtersEnabled).toBe(false);
    expect(view.colour).toBe("blue");
    expect(view.active).toBe(0);

    // The windows and the readings go with it.
    expect(chrome.boardCards).toEqual([]);
    expect(chrome.visible).toBe(0);
    expect(chrome.editing).toBeNull();
    expect(chrome.editingBand).toBeNull();
    expect(chrome.suitCell).toBeNull();
    expect(chrome.dealing).toBeNull();
    expect(chrome.pot).toBe(0);
    expect(chrome.bet).toBe(0);
    expect(chrome.eqThreshold).toBe(0);
    // The category was open over the matrix, so the range controls were off:
    // a fresh table has them all back on, and no frame round the matrix.
    expect(app.range.classList.contains("scoped")).toBe(false);
    expect(app.range.querySelector<HTMLElement>(".paint-caption")!.hidden).toBe(true);
    expect(app.range.querySelectorAll("[inert]")).toHaveLength(0);
    expect(chrome.output).toBe("groups");
    expect(chrome.cut).toBeNull();
    expect(chrome.libraryStack).not.toBe("");
    // But not what is the reader's rather than the session's.
    expect(chrome.theme).toBe(kept.theme);
    expect(chrome.columns).toEqual(kept.columns);

    // And the screen says so.
    expect(app.range.querySelector<HTMLElement>(".edit-strip")!.hidden).toBe(true);
    expect(app.range.querySelector(".matrix")!.classList.contains("scoped")).toBe(false);
    expect(app.range.querySelector<HTMLElement>(".suit-popup")!.hidden).toBe(true);
    expect(app.range.querySelectorAll(".cell.on")).toHaveLength(0);
    expect(app.calc.querySelector<HTMLInputElement>(".calc-pot")!.value).not.toBe("100");
    expect(app.strip.querySelectorAll(".seat")).toHaveLength(2);

    // And it is a session like any other: the matrix edits the range again.
    cell(app, "AA").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    window.dispatchEvent(new window.Event("pointerup"));
    app.render();
    expect(state().players[0].combos).toBe(6);
  });

  test("N asks the same question, Escape says no, and no key works behind it", async () => {
    const app = await busy();
    const saved = snapshot();
    app.press("n");
    expect(dialog()).not.toBeNull();
    // A second press does not stack a second question.
    app.press("n");
    expect(document.querySelectorAll(".confirm-sheet")).toHaveLength(1);
    // Behind the question the app's own keys do nothing: no new flop, no
    // other seat, no cheat sheet.
    app.press("r");
    app.press("s");
    app.press("?");
    expect(snapshot()).toBe(saved);
    expect(app.sheet.hidden).toBe(true);

    // Escape answers the question and nothing else: the category open over
    // the matrix is still open.
    app.press("Escape");
    await settle(app);
    expect(dialog()).toBeNull();
    expect(snapshot()).toBe(saved);
    expect(chrome.editing).not.toBeNull();

    // And now the keys are the app's again.
    app.press("n");
    expect(dialog()).not.toBeNull();
    answer("yes").click();
    await settle(app);
    expect(snapshot()).toBe(empty());
  });

  test("a press outside the box is a no", async () => {
    const app = await busy();
    const saved = snapshot();
    newButton(app).click();
    const backdrop = dialog()!.parentElement!;
    backdrop.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    await settle(app);
    expect(dialog()).toBeNull();
    expect(snapshot()).toBe(saved);
  });

  test("Tab stays between the two answers", async () => {
    const app = await open();
    newButton(app).click();
    expect(document.activeElement).toBe(answer("cancel"));
    app.press("Tab");
    expect(document.activeElement).toBe(answer("yes"));
    app.press("Tab");
    expect(document.activeElement).toBe(answer("cancel"));
    // Tab is not the app's percentages-or-combos key while the box is up.
    expect(chrome.showCombos).toBe(false);
    answer("cancel").click();
    await settle(app);
  });

  test("N typed into a box is a letter, and Ctrl+N is the browser's", async () => {
    const app = await open();
    const notation = app.range.querySelector<HTMLTextAreaElement>(".notation")!;
    notation.dispatchEvent(new window.KeyboardEvent("keydown", { key: "n", bubbles: true }));
    expect(dialog()).toBeNull();
    app.press("n", { ctrlKey: true });
    expect(dialog()).toBeNull();
    app.press("N", { shiftKey: true });
    expect(dialog()).toBeNull();
  });

  test("is on the cheat sheet, with the other things done to a session", async () => {
    const app = await open();
    const binding = BINDINGS.find((candidate) => candidate.keys === "N")!;
    expect(binding.group).toBe("Session");
    app.press("?");
    const rows = Array.from(app.sheet.querySelectorAll(".sheet-row")).map(
      (element) => element.textContent,
    );
    expect(rows).toContain("NStart over, after asking");
    // Every key on the sheet is one key: N is nobody else's.
    const plainN = BINDINGS.filter((candidate) =>
      candidate.match(new window.KeyboardEvent("keydown", { key: "n" })),
    );
    expect(plainN).toEqual([binding]);
  });

  test("a saved session loads back in after starting over", async () => {
    const app = await busy();
    const saved = snapshot();
    newButton(app).click();
    answer("yes").click();
    await settle(app);
    expect(snapshot()).toBe(empty());
    restore(saved);
    app.render();
    expect(snapshot()).toBe(saved);
    expect(state().players.length).toBe(4);
    expect(chrome.boardCards).toEqual(["Kh", "7h", "2c", "9d"]);
  });

  test("starting over twice is the same as once", async () => {
    const app = await busy();
    for (let at = 0; at < 2; at += 1) {
      app.press("n");
      answer("yes").click();
      await settle(app);
    }
    expect(snapshot()).toBe(empty());
    // From an empty session too: the question is still asked.
    newButton(app).click();
    expect(dialog()).not.toBeNull();
    answer("cancel").click();
    await settle(app);
  });

  test("starts the equity matrix from the whole of every hand again", async () => {
    const app = await open();
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2h");
    type(app, "AKs,AA");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();
    const slider = app.output.querySelector<HTMLInputElement>(".eq-threshold-slider")!;
    slider.value = "80";
    slider.dispatchEvent(new window.Event("input"));
    expect(app.output.querySelectorAll(".eq-cell.cut").length).toBeGreaterThan(0);

    newButton(app).click();
    answer("yes").click();
    await settle(app);
    expect(chrome.eqThreshold).toBe(0);
    // A new spot, the same question, and the line is back at nought.
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2h");
    type(app, "AKs,AA");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();
    expect(app.output.querySelector<HTMLInputElement>(".eq-threshold-slider")!.value).toBe("0");
    expect(app.output.querySelectorAll(".eq-cell.cut")).toHaveLength(0);
  });
});

describe("the question itself", () => {
  test("is only ever asked once at a time, and the answer reaches whoever asked", async () => {
    const { confirmAction } = await import("../../src/ui/confirm");
    const first = confirmAction({ title: "One?", body: "", confirm: "Yes" });
    const second = confirmAction({ title: "Two?", body: "", confirm: "Yes" });
    expect(second).toBe(first);
    expect(document.querySelectorAll(".confirm-sheet")).toHaveLength(1);
    expect(dialog()!.getAttribute("aria-label")).toBe("One?");
    document.querySelector<HTMLButtonElement>(".confirm-yes")!.click();
    await expect(first).resolves.toBe(true);
    expect(dialog()).toBeNull();

    const third = confirmAction({ title: "Three?", body: "", confirm: "Yes" });
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await expect(third).resolves.toBe(false);
    // Nothing left listening once it is answered.
    const spy = vi.fn();
    window.addEventListener("keydown", spy);
    window.dispatchEvent(new window.KeyboardEvent("keydown", { key: "x", bubbles: true }));
    window.removeEventListener("keydown", spy);
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
