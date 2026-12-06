/**
 * A mouse and a keyboard, in Chrome, Firefox and Safari.
 *
 * Mostly about presses that land, because that is where the engines differ: a
 * window that rebuilt itself under its own click worked in Chrome and went
 * dead in Firefox after the second click, and a click on the board while a
 * breakdown was pinned went nowhere in either. Every click here is the
 * browser's own, so what one engine drops, the check for that engine drops.
 */
import { expect, test } from "@playwright/test";

import { cell, combo, combosInRange, deal, inRange, openApp, statRow } from "./app.mjs";

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

/** Clicks each combination in turn, and asks that every click changed it. */
async function clickThrough(page, names) {
  for (const [at, name] of names.entries()) {
    const before = await combo(page, name).getAttribute("title");
    await combo(page, name).click();
    await expect(combo(page, name), `click ${at + 1}, on ${name}`).not.toHaveAttribute("title", before);
  }
}

/** Everything still answers: a cell of the matrix, and a combination in a pinned breakdown. */
async function stillAnswering(page) {
  const before = await inRange(page);
  await cell(page, "72o").click();
  await expect(page.locator(".panel-range .summary")).not.toHaveText(before);
  await cell(page, "72o").click();
  await expect(page.locator(".panel-range .summary")).toHaveText(before);
  await cell(page, "AKs").click({ modifiers: ["Shift"] });
  await expect(page.locator(".suit-popup.pinned")).toBeVisible();
  await clickThrough(page, ["AsKs", "AcKc", "AsKs"]);
}

/** Clicks the bare backdrop of whatever sheet is open, well away from the sheet. */
async function pressOutside(page) {
  const size = page.viewportSize();
  await page.mouse.click(6, size.height - 6);
}

// The first change to a chart as loaded takes the chart's own switches away
// from under the matrix, and the matrix used to grow into that room while the
// button was still down: the cell under a still pointer moved, Chrome's brush
// painted the cell it slid onto as well, and the second click went elsewhere.
test("the first click on a chart as loaded puts in one hand, and the next takes it out", async ({
  page,
}) => {
  const before = await combosInRange(page);
  const box = await cell(page, "72o").boundingBox();
  await cell(page, "72o").click();
  await expect.poll(() => combosInRange(page)).toBe(before + 12);
  await cell(page, "72o").click();
  await expect.poll(() => combosInRange(page)).toBe(before);
  // Fitted again once the press was over, which may move it; not during.
  expect((await cell(page, "72o").boundingBox()).width).toBeGreaterThanOrEqual(box.width);
});

test.describe("a pinned suit breakdown", () => {
  test("takes every click, one combination after another", async ({ page }) => {
    await deal(page);
    await cell(page, "AKs").click({ modifiers: ["Shift"] });
    await expect(page.locator(".suit-popup.pinned")).toBeVisible();
    await clickThrough(page, ["AsKs", "AsKs", "AcKc", "AcKc", "AsKs", "AdKd", "AcKc", "AdKd"]);
  });

  test("takes every click with a category open over the matrix", async ({ page }) => {
    await deal(page);
    await statRow(page, "top pair").click({ modifiers: ["Shift"] });
    await expect(page.locator(".panel-range.scoped")).toBeVisible();
    await cell(page, "AKs").click({ modifiers: ["Shift"] });
    await expect(page.locator(".suit-popup.pinned.scoped")).toBeVisible();
    await clickThrough(page, ["AsKs", "AsKs", "AcKc", "AcKc", "AsKs", "AdKd", "AcKc", "AdKd"]);
  });
});

test.describe("a press that closes something on its way down", () => {
  test("still takes a board card off when it closes a pinned breakdown", async ({ page }) => {
    await deal(page);
    await cell(page, "AKs").click({ modifiers: ["Shift"] });
    await page.locator(".panel-board [title='Remove 7h']").click();
    await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(2);
    await expect(page.locator(".suit-popup.pinned")).toBeHidden();
  });

  test("still takes a board card off when it closes an open category", async ({ page }) => {
    await deal(page);
    await statRow(page, "top pair").click({ modifiers: ["Shift"] });
    await page.locator(".panel-board [title='Remove 2c']").click();
    await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(2);
    await expect(page.locator(".panel-range.scoped")).toHaveCount(0);
  });

  test("still paints a chip when it closes the breakdown pinned over a category", async ({ page }) => {
    await deal(page);
    await statRow(page, "top pair").click({ modifiers: ["Shift"] });
    await cell(page, "AKs").click({ modifiers: ["Shift"] });
    const chip = page.locator(".edit-strip .combo-chip").first();
    const before = await chip.getAttribute("class");
    await chip.click();
    await expect(page.locator(".suit-popup.pinned")).toBeHidden();
    await expect(page.locator(".panel-range.scoped")).toBeVisible();
    await expect(page.locator(".edit-strip .combo-chip").first()).not.toHaveAttribute("class", before);
  });

  test("still ticks a flop group when it closes a pinned breakdown", async ({ page }) => {
    await cell(page, "AKs").click({ modifiers: ["Shift"] });
    const pick = page.locator(".flop-pick:not([disabled])").nth(2);
    await expect(pick).toHaveAttribute("aria-pressed", "false");
    await pick.click();
    await expect(page.locator(".suit-popup.pinned")).toBeHidden();
    await expect(page.locator(".flop-pick:not([disabled])").nth(2)).toHaveAttribute("aria-pressed", "true");
  });
});

test("a category open over the matrix is framed, keeps the matrix still, and its faded controls only close it", async ({
  page,
}) => {
  await deal(page);
  const matrix = page.locator(".panel-range .matrix");
  const before = await matrix.boundingBox();
  await statRow(page, "top pair").click({ modifiers: ["Shift"] });
  await expect(page.locator(".paint-caption")).toBeVisible();
  await expect(page.locator(".paint-what")).toHaveText("Painting top pair in blue");
  expect(await matrix.boundingBox()).toEqual(before);

  // A faded control lets the pointer through to the panel behind it, so the
  // press is aimed at where Clear is drawn rather than at the button itself.
  const range = await inRange(page);
  const clear = await page.locator(".panel-range .btn.quick", { hasText: /^Clear$/ }).boundingBox();
  await page.mouse.click(clear.x + clear.width / 2, clear.y + clear.height / 2);
  await expect(page.locator(".panel-range.scoped")).toHaveCount(0);
  await expect(page.locator(".panel-range .summary")).toHaveText(range);
});

test.describe("a window closed by a press outside it", () => {
  test("leaves every click working after New is called off", async ({ page }) => {
    await deal(page);
    await page.locator(".new-session").click();
    await expect(page.locator(".confirm-sheet")).toBeVisible();
    await pressOutside(page);
    await expect(page.locator(".confirm-sheet")).toHaveCount(0);
    await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(3);
    await stillAnswering(page);
  });

  test("leaves every click working after the list of keys", async ({ page }) => {
    await deal(page);
    await page.keyboard.press("?");
    const sheet = page.locator(".sheet-backdrop:not([hidden])");
    await expect(sheet).toBeVisible();
    await pressOutside(page);
    await expect(sheet).toHaveCount(0);
    await stillAnswering(page);
  });
});
