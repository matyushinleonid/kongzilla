// @vitest-environment jsdom
/**
 * A press that closes something on its way down still does what it was for.
 *
 * A pinned suit breakdown and an open category both close on a press anywhere
 * else, and they close as the button goes down - which repaints. A button the
 * repaint rebuilt is not the button the press comes up on, so the browser has
 * no click to give it: the board card stayed, the chip kept its colour, the
 * flop went unticked, and the only thing the press did was close the window.
 *
 * jsdom has no hit testing, so it cannot drop a click the way a browser does.
 * What is checked is the cause: the element pressed is still the element on
 * the page once the press has been answered.
 */

import { describe, expect, test } from "vitest";

import { chrome, comboColour, scope, state } from "../../src/store";
import { card, open, pin, row, useApp, type App } from "./driving";

useApp();

/** A press and its release on one element, the way a mouse gives them. */
function pressAndRelease(app: App, element: HTMLElement): void {
  element.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true }));
  app.render();
  expect(element.isConnected, "the element pressed is still on the page").toBe(true);
  element.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true }));
  element.click();
  app.render();
}

/** Shift-pressing a statistics row, which opens its hands for painting. */
function openRow(app: App, label: string): void {
  const event = new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "shiftKey", { value: true });
  row(app, label).dispatchEvent(event);
  app.render();
}

async function flop(): Promise<App> {
  const app = await open();
  card(app.board, "Kh");
  card(app.board, "7h");
  card(app.board, "2c");
  return app;
}

const slot = (app: App, name: string) =>
  app.board.querySelector<HTMLElement>(`[title="Remove ${name}"]`)!;

describe("a press that closes something on its way down", () => {
  test("still takes a board card off when it closes a pinned breakdown", async () => {
    const app = await flop();
    pin(app, "AKs");
    expect(chrome.suitCell).not.toBeNull();

    pressAndRelease(app, slot(app, "7h"));
    expect(chrome.suitCell).toBeNull();
    expect(chrome.boardCards).toEqual(["Kh", "2c"]);
  });

  test("still takes a board card off when it closes an open category", async () => {
    const app = await flop();
    openRow(app, "flushdraw");
    expect(chrome.editing).not.toBeNull();

    pressAndRelease(app, slot(app, "2c"));
    expect(chrome.editing).toBeNull();
    expect(chrome.boardCards).toEqual(["Kh", "7h"]);
  });

  test("still paints a chip when it closes the breakdown pinned over the category", async () => {
    const app = await flop();
    openRow(app, "flushdraw");
    pin(app, "AQs");
    const [combo, , was] = scope()![0];
    const chip = app.range.querySelector<HTMLElement>(
      `.edit-strip .combo-chip[data-combo="${combo}"]`,
    )!;

    pressAndRelease(app, chip);
    expect(chrome.suitCell).toBeNull();
    // The chip is part of the painter, so the category stays open.
    expect(chrome.editing).not.toBeNull();
    expect(comboColour(combo)).not.toBe(was);
  });

  test("still ticks a flop group when it closes a pinned breakdown", async () => {
    const app = await open();
    pin(app, "AKs");
    const pick = Array.from(app.flops.querySelectorAll<HTMLButtonElement>(".flop-pick")).find(
      (candidate) => !candidate.disabled && !candidate.hidden,
    )!;
    const before = state().flopGroups.length;

    pressAndRelease(app, pick);
    expect(chrome.suitCell).toBeNull();
    expect(state().flopGroups.length).toBe(before + 1);
  });
});
