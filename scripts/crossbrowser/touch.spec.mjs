/**
 * A finger, on an Android phone, an iPhone and an iPad.
 *
 * A finger acts when it lifts rather than when it lands, has no hover to open
 * a breakdown with, and holds where a mouse shift-clicks - so the same app
 * takes a different road through its own code here. Taps are the browser's
 * own; holds are put together from the pointer events a finger produces,
 * because Playwright's touchscreen has nothing but a tap.
 */
import { expect, test } from "@playwright/test";

import { cell, combo, dealByTap, hold, inRange, marker, openApp, statRow } from "./app.mjs";

test.beforeEach(async ({ page }) => {
  await openApp(page);
});

test("a tap puts a hand in, and a second takes it out", async ({ page }) => {
  const before = await inRange(page);
  await cell(page, "72o").tap();
  await expect(page.locator(".panel-range .summary")).not.toHaveText(before);
  await cell(page, "72o").tap();
  await expect(page.locator(".panel-range .summary")).toHaveText(before);
});

test("a held cell pins its breakdown, and every tap on a combination lands", async ({ page }) => {
  await dealByTap(page);
  await hold(cell(page, "AKs"));
  await expect(page.locator(".suit-popup.pinned")).toBeVisible();
  for (const [at, name] of ["AsKs", "AsKs", "AcKc", "AcKc", "AdKd", "AsKs"].entries()) {
    const before = await combo(page, name).getAttribute("title");
    await combo(page, name).tap();
    await expect(combo(page, name), `tap ${at + 1}, on ${name}`).not.toHaveAttribute("title", before);
  }
});

test("a held row opens the painter, a tap paints in it, and its cross closes it", async ({ page }) => {
  await dealByTap(page);
  await hold(statRow(page, "top pair"));
  await expect(page.locator(".panel-range.scoped")).toBeVisible();
  await expect(page.locator(".paint-caption")).toBeVisible();

  const fill = () => cell(page, "AKs").evaluate((element) => element.style.getPropertyValue("--scope-fill"));
  const before = await fill();
  const range = await inRange(page);
  await cell(page, "AKs").tap();
  await expect.poll(fill).not.toBe(before);
  await expect(page.locator(".panel-range .summary")).toHaveText(range);

  await page.locator(".paint-close").tap();
  await expect(page.locator(".panel-range.scoped")).toHaveCount(0);
});

// A finger acts on its release, and the release never reached the window that
// puts the brush down again - so the next marker a finger arrived at was
// painted on arrival, and then its own tap undid it.
test("taps on two markers paint two rows, one each", async ({ page }) => {
  await dealByTap(page);
  const marks = () => page.locator(".stat-row[data-index]:visible .filter-mark").evaluateAll((all) => all.slice(0, 4).map((mark) => mark.className));
  const start = await marks();
  await marker(page, 0).tap();
  await expect.poll(async () => (await marks())[0]).not.toBe(start[0]);
  const first = await marks();
  await marker(page, 1).tap();
  await expect.poll(async () => (await marks())[1]).not.toBe(first[1]);
  expect((await marks())[0]).toBe(first[0]);
});

test("a tap on a board card takes it off while a breakdown is pinned", async ({ page }) => {
  await dealByTap(page);
  await hold(cell(page, "AKs"));
  await expect(page.locator(".suit-popup.pinned")).toBeVisible();
  await page.locator(".panel-board [title='Remove 7h']").tap();
  await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(2);
});
