/**
 * The app in every engine a reader is likely to have, on demand.
 *
 * `make browser` is Chrome alone, and quick, and that is the right default.
 * This is the other question - does it behave the same in Firefox, in Safari,
 * and under a finger on a phone - and it is asked when something gives reason
 * to: a bug only one browser shows, or a change to how presses are handled.
 * Nothing in `check`, `browser` or CI runs it.
 *
 * Safari is WebKit, the engine under Safari on a Mac and under every browser on
 * an iPhone. Phones and a tablet are emulated: their screen, their touch input
 * and a mobile user agent, in the engine that phone actually ships.
 */
import { defineConfig, devices } from "@playwright/test";

const LAPTOP = { width: 1512, height: 900 };
const DESKTOP = ["everywhere.spec.mjs", "desktop.spec.mjs"];
const TOUCH = ["everywhere.spec.mjs", "touch.spec.mjs"];

export default defineConfig({
  testDir: ".",
  outputDir: "/app/build/crossbrowser/results",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ["list"],
    ["html", { outputFolder: "/app/build/crossbrowser/report", open: "never" }],
  ],
  use: {
    baseURL: "http://127.0.0.1:4173",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node serve.mjs",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: false,
  },
  projects: [
    { name: "chrome", testMatch: DESKTOP, use: { ...devices["Desktop Chrome"], viewport: LAPTOP } },
    { name: "firefox", testMatch: DESKTOP, use: { ...devices["Desktop Firefox"], viewport: LAPTOP } },
    { name: "safari", testMatch: DESKTOP, use: { ...devices["Desktop Safari"], viewport: LAPTOP } },
    { name: "android", testMatch: TOUCH, use: { ...devices["Pixel 7"] } },
    { name: "iphone", testMatch: TOUCH, use: { ...devices["iPhone 15"] } },
    { name: "ipad", testMatch: TOUCH, use: { ...devices["iPad Pro 11"] } },
  ],
});
