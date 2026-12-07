/**
 * What has to hold on every screen and in every engine: the page loads, the
 * engine answers, nothing complains on the way, and nothing runs off the side.
 *
 * Each run leaves a picture of the whole page per engine in the report, for the
 * things no assertion here can see - a control drawn wrong in one browser only.
 */
import { expect, test } from "@playwright/test";

import { deal, dealByTap, openApp, overflowAcross } from "./app.mjs";

test("opens, deals a flop and answers it, with nothing going wrong on the way", async ({
  page,
  hasTouch,
}, testInfo) => {
  const wrong = [];
  page.on("pageerror", (error) => wrong.push(`page error: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") wrong.push(`console: ${message.text()}`);
  });

  await openApp(page);
  if (hasTouch) await dealByTap(page);
  else await deal(page);
  // The ladder for that flop, worked out by the engine in this browser.
  await expect(page.locator(".stat-row .stat-label", { hasText: /^top pair$/ })).toBeVisible();
  await expect(page.locator(".panel-board")).toContainText(/flop/i);

  expect(await overflowAcross(page), "the page is wider than the screen").toBeLessThanOrEqual(1);

  const picture = testInfo.outputPath("app.png");
  await page.screenshot({ path: picture, fullPage: true });
  await testInfo.attach("the app", { path: picture, contentType: "image/png" });

  expect(wrong).toEqual([]);
});
