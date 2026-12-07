/**
 * Finding one's way around the app, the same way in every engine.
 *
 * Everything is reached the way a reader reaches it - a card on the board, a
 * row by its name, a cell by the hand printed on it - so a check that passes is
 * about what is on the screen, not about a hook left in for the purpose.
 */
import { expect } from "@playwright/test";

/** A two-heart flop: flushdraws to paint, and top pair in every AK. */
export const FLOP = ["Kh", "7h", "2c"];

/** Opens the app on a fresh visit and waits for the engine to answer. */
export async function openApp(page) {
  await page.goto("/");
  await expect(page.locator(".panel-range .cell")).toHaveCount(169);
  await expect(page.locator(".panel-range .summary")).toContainText("combos");
}

/** Puts cards on the board by pressing them in the board's card picker. */
export async function deal(page, cards = FLOP) {
  for (const card of cards) await page.locator(`.panel-board .card-cell[data-card="${card}"]`).click();
  await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(cards.length);
}

/** Puts cards on the board with a finger. */
export async function dealByTap(page, cards = FLOP) {
  for (const card of cards) await page.locator(`.panel-board .card-cell[data-card="${card}"]`).tap();
  await expect(page.locator(".panel-board [title^='Remove']")).toHaveCount(cards.length);
}

const exactly = (text) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`);

/** A matrix cell, by the hand printed on it. */
export const cell = (page, label) =>
  page.locator(".panel-range .cell", { has: page.locator(".cell-label", { hasText: exactly(label) }) });

/** A statistics row, by its name. */
export const statRow = (page, label) =>
  page.locator(".stat-row", { has: page.locator(".stat-label", { hasText: exactly(label) }) }).first();

/** One combination in the open suit breakdown, by name - "AsKs". */
export const combo = (page, name) => page.locator(`.suit-popup .suit-cell[data-name="${name}"]`);

/** What the range panel says is in the range: it moves when the range does. */
export const inRange = (page) => page.locator(".panel-range .summary").textContent();

/** How many combinations the range panel says are in the range. */
export const combosInRange = async (page) => Number.parseFloat(await inRange(page));

/** A row's paint marker, among the rows on show. */
export const marker = (page, nth) => page.locator(".stat-row[data-index]:visible .filter-mark").nth(nth);

/**
 * Held still under a finger for longer than the app waits before calling it a
 * hold - the touchscreen's shift-click.
 *
 * Playwright's touchscreen can tap and nothing else, so the press is put
 * together from the pointer events a finger produces: down, a wait, up. Taps
 * everywhere else in these checks are the browser's own.
 */
export async function hold(locator) {
  await locator.scrollIntoViewIfNeeded();
  await locator.evaluate(async (element) => {
    const box = element.getBoundingClientRect();
    const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    const init = { bubbles: true, cancelable: true, pointerId: 41, pointerType: "touch", isPrimary: true, ...at };
    element.dispatchEvent(new PointerEvent("pointerdown", { ...init, buttons: 1 }));
    await new Promise((done) => setTimeout(done, 650));
    element.dispatchEvent(new PointerEvent("pointerup", { ...init, buttons: 0 }));
  });
}

/** The page is no wider than the screen it is on. */
export async function overflowAcross(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
