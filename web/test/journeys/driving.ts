/**
 * Driving the app the way a reader does.
 *
 * The journeys next door check the paths through the whole app - a sequence of
 * real clicks with the state read off the screen after every one of them,
 * because most of what goes wrong in an interface goes wrong between the steps
 * rather than inside them. This is what they all need to do that: a session
 * with everything wired, and a way to read the screen back.
 *
 * Every journey gets a fresh engine, so nothing leaks from the one before, and
 * everything is driven through the DOM. Where a number can be worked out on
 * paper it is asserted exactly: a range of `AA` on a king-high board is six
 * combinations, all of them an overpair, and if the panel says anything else
 * the panel is wrong.
 *
 * They are several files rather than one because vitest runs a file at a time
 * in a worker of its own: one file of six thousand lines is one core working
 * and three watching.
 */

import { afterEach, beforeAll, expect } from "vitest";

import { createApp, type App as AppUnderTest } from "../../src/app";
import { boot, classLabels, resetChrome, state, statDefs } from "../../src/store";
import { loadColumns } from "../../src/ui/workspace";
import { wasmBytes } from "../harness";

/** Everything on screen, plus the ways a journey drives it. */
export interface App extends AppUnderTest {
  press: (key: string, init?: KeyboardEventInit) => void;
  /** Whether the one nobody is told about is on screen. */
  mascotShown: () => boolean;
}

let bytes: Buffer;
let app: App | null = null;

/**
 * What every journey file starts with: the engine loaded once, and whatever
 * the last journey built taken down before the next one starts.
 */
export function useApp(): void {
  beforeAll(async () => {
    bytes = await wasmBytes();
  });
  afterEach(() => {
    app?.teardown();
    app = null;
  });
}

/**
 * A new session with everything wired, as the page does it.
 *
 * Literally as the page does it: `createApp` is what the entry point calls, so
 * a journey drives the assembly a reader gets rather than a copy of it kept
 * here. `boot` builds a fresh engine, so each one starts where a reader
 * starting the app starts: the button opening range, no board, nothing painted.
 */
export async function open(): Promise<App> {
  // Anything a previous journey left in the chrome is not part of a fresh start.
  resetChrome();
  // The app writes the session into the address as you work, and `boot` reads
  // it back. A fresh visit has no address to read, so neither does a fresh
  // journey - otherwise each one starts inside the last one.
  window.location.hash = "";
  await boot(bytes);
  loadColumns();

  const root = document.createElement("div");
  document.body.replaceChildren(root);
  const built = createApp(root);

  app = {
    ...built,
    press: (key, init = {}) => {
      window.dispatchEvent(new window.KeyboardEvent("keydown", { key, bubbles: true, ...init }));
      built.render();
    },
    mascotShown: () => !built.mascot.hidden,
    teardown: () => {
      built.teardown();
      document.body.replaceChildren();
    },
  };
  return app;
}

/** One pass over the panels of the journey that is running. */
export function redraw(): void {
  app?.render();
}

/* ----- reading the screen -------------------------------------------------- */

/** Types a range into the box, the way a reader does. */
export function type(app: App, text: string): void {
  const notation = app.range.querySelector<HTMLTextAreaElement>(".notation")!;
  notation.dispatchEvent(new window.Event("focus"));
  notation.value = text;
  notation.dispatchEvent(new window.Event("blur"));
  app.render();
}

/** Clicks a card in one of the 4x13 grids. */
export function card(where: HTMLElement, name: string): void {
  where.querySelector<HTMLButtonElement>(`.card-cell[data-card="${name}"]`)!.click();
  app!.render();
}

/** One statistics row, by the name printed on it. */
export function row(app: App, label: string): HTMLElement {
  const found = Array.from(app.stats.querySelectorAll<HTMLElement>(".stat-row")).find(
    (candidate) => candidate.querySelector(".stat-label")?.textContent === label,
  );
  if (!found) throw new Error(`no statistic called ${label}`);
  return found;
}

/** What a row reports: its marker, its number, and whether it is greyed. */
export function reading(app: App, label: string): { mark: string; value: string; empty: boolean } {
  const element = row(app, label);
  return {
    mark: element.querySelector(".filter-mark")!.className.replace("filter-mark mark-", ""),
    value: element.querySelector(".stat-value")!.textContent ?? "",
    empty: element.classList.contains("empty"),
  };
}

/** One matrix cell, by the hand written on it. */
export function cell(app: App, label: string): HTMLElement {
  const found = Array.from(app.range.querySelectorAll<HTMLElement>(".cell")).find(
    (candidate) => candidate.querySelector(".cell-label")?.textContent === label,
  );
  if (!found) throw new Error(`no cell called ${label}`);
  return found;
}

/** Where a hand class sits in the 169, by the name on its cell. */
export function classIndex(label: string): number {
  const at = classLabels.indexOf(label);
  if (at < 0) throw new Error(`no hand class called ${label}`);
  return at;
}

/** How a cell is drawn: in the range, how much of it, and how much got through. */
export function drawn(
  app: App,
  label: string,
): {
  on: boolean;
  fill: string;
  filtered: boolean;
  passing: string;
  grouped: boolean;
  count: string;
} {
  const element = cell(app, label);
  return {
    on: element.classList.contains("on"),
    fill: element.style.getPropertyValue("--fill"),
    filtered: element.classList.contains("filtered"),
    passing: element.style.getPropertyValue("--passing"),
    grouped: element.classList.contains("grouped"),
    count: element.querySelector(".cell-count")?.textContent ?? "",
  };
}

/** Hovers a cell and returns the suit breakdown it opens. */
export function peek(app: App, label: string): HTMLElement {
  cell(app, label).dispatchEvent(new window.Event("pointerenter", { bubbles: false }));
  app.render();
  return app.range.querySelector<HTMLElement>(".suit-popup")!;
}

/** Pins a cell's breakdown open, the way shift-clicking it does. */
export function pin(app: App, label: string): HTMLElement {
  cell(app, label).dispatchEvent(
    new window.MouseEvent("pointerdown", { bubbles: true, shiftKey: true }),
  );
  app.render();
  return app.range.querySelector<HTMLElement>(".suit-popup")!;
}

/** How the breakdown draws each combination, by name. */
export function suits(popup: HTMLElement): Map<
  string,
  {
    on: boolean;
    fill: string;
    filtered: boolean;
    passing: string;
    colour: string;
    dealt: boolean;
    lit: boolean;
  }
> {
  const found = new Map<
    string,
    {
      on: boolean;
      fill: string;
      filtered: boolean;
      passing: string;
      colour: string;
      dealt: boolean;
      lit: boolean;
    }
  >();
  for (const element of popup.querySelectorAll<HTMLElement>(".suit-cell:not(.absent)")) {
    found.set(element.dataset.name!, {
      on: element.classList.contains("on"),
      fill: element.style.getPropertyValue("--fill"),
      filtered: element.classList.contains("filtered"),
      passing: element.style.getPropertyValue("--passing"),
      colour: element.dataset.colour ?? "none",
      dealt: element.classList.contains("dealt"),
      lit: element.classList.contains("lit"),
    });
  }
  return found;
}

/** Clicks one combination in the breakdown. */
export function suitClick(popup: HTMLElement, name: string): void {
  const element = popup.querySelector<HTMLElement>(`.suit-cell[data-name="${name}"]`);
  if (!element) throw new Error(`no ${name} in the breakdown`);
  element.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
  window.dispatchEvent(new window.Event("pointerup"));
  app!.render();
}

/**
 * One touch event, which jsdom has no class for.
 *
 * It knows `MouseEvent` and not `PointerEvent`, and what tells the two kinds of
 * press apart is `pointerType` - so the field is put on by hand. Everything the
 * app reads off a touch is here, which is what makes the mobile behaviour
 * testable at all without a phone.
 */
export function finger(
  element: EventTarget,
  name: string,
  init: { clientX?: number; clientY?: number; id?: number } = {},
): Event {
  const event = new window.MouseEvent(name, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
  });
  Object.defineProperty(event, "pointerType", { value: "touch" });
  Object.defineProperty(event, "pointerId", { value: init.id ?? 1 });
  element.dispatchEvent(event);
  return event;
}

/** A finger that lands, waits, and lets go without going anywhere. */
export function tap(element: EventTarget, at: { clientX?: number; clientY?: number } = {}): Event {
  const down = finger(element, "pointerdown", at);
  finger(element, "pointerup", at);
  element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  return down;
}

/** How much of a cell the hover band covers, as a fraction. */
export function glow(element: HTMLElement): number {
  return Number(element.style.getPropertyValue("--glow").replace("%", "")) / 100;
}

/** The suit pips drawn on a cell, as one string. */
export function pips(app: App, label: string): string {
  return Array.from(cell(app, label).querySelectorAll(".cell-suits .pip"))
    .map((pip) => pip.textContent)
    .join("");
}

/** The buttons in a panel's header. */
/** The seat tiles in the top strip. */
export function seats2(app: App): HTMLButtonElement[] {
  return Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
}

/** A button in a panel's header, by the word on it. */
export function headButton(panel: HTMLElement, label: string): HTMLButtonElement {
  const found = headButtons(panel).find((button) => button.textContent === label);
  if (!found) throw new Error(`no ${label} button in the header`);
  return found;
}

export function headButtons(panel: HTMLElement): HTMLButtonElement[] {
  return Array.from(panel.querySelectorAll<HTMLButtonElement>(".panel-head .btn"));
}

/** The street filter buttons that are on screen. */
export function streets(app: App): HTMLButtonElement[] {
  return Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".street-filter")).filter(
    (button) => !button.hidden,
  );
}

/** A palette swatch. */
export function swatch(app: App, colour: string): HTMLButtonElement {
  return app.stats.querySelector<HTMLButtonElement>(`.swatch.colour-${colour}`)!;
}

/** An output tab. */
export function tab(app: App, key: string): HTMLButtonElement {
  return app.output.querySelector<HTMLButtonElement>(`.output-tab[data-tab="${key}"]`)!;
}

/** Empties the matrix, by the button that says so. */
export function clearRange(app: App): void {
  Array.from(app.range.querySelectorAll<HTMLButtonElement>(".btn.quick"))
    .find((button) => button.textContent === "Clear")!
    .click();
  app.render();
}

/** A library chip, by its row and label. */
export function chip(app: App, game: string, row: string, label: string): HTMLButtonElement {
  const found = Array.from(
    app.range.querySelectorAll<HTMLButtonElement>(`.library-${game} .action-${row} .seat-chip`),
  ).find((candidate) => candidate.textContent === label);
  if (!found) throw new Error(`no ${label} chip in ${game}/${row}`);
  return found;
}

/** A stack chip. */
export function stack(app: App, game: string, label: string): HTMLButtonElement {
  const found = Array.from(
    app.range.querySelectorAll<HTMLButtonElement>(`.library-${game} .stack-chip`),
  ).find((candidate) => candidate.textContent === label);
  if (!found) throw new Error(`no ${label} stack chip in ${game}`);
  return found;
}

/**
 * Everything on screen, read off the screen, with the invariants checked.
 *
 * The numbers in four panels are four views of one calculation, and the way
 * they go wrong is by disagreeing: a button counting its own frozen set while
 * the footer counts what survived every filter, and both looking plausible on
 * their own. So they are read together and cross-checked, rather than each
 * being compared against a constant somebody typed into a test.
 */
export function audit(app: App): {
  total: number;
  pass: number | null;
  streets: number[];
  rows: Map<string, number>;
  pie: number;
  cells: number;
  filtersOn: boolean;
} {
  const view = state();
  const footer = app.stats.querySelector(".effective")!.textContent ?? "";
  const total = Number(footer.match(/Total number of combos: ([\d.]+)/)![1]);
  const passMatch = footer.match(/Combos that pass the filters: ([\d.]+)/);
  const pass = passMatch ? Number(passMatch[1]) : null;
  const onOff = footer.match(/The filters are (ON|OFF)/)![1];

  // The footer's total is the range the board and the dead cards have left.
  expect(total).toBeCloseTo(view.liveCombos, 1);
  expect(app.board.querySelector(".tally")!.textContent).toContain(formatted(view.liveCombos));
  expect(onOff === "ON").toBe(view.filtersEnabled);
  expect(pass === null).toBe(!view.filtersEnabled);

  // The street buttons read down as a chain, and the deepest one that is on is
  // the same number the footer calls the survivors.
  const buttons = streets(app);
  const counts = buttons.map((button) => Number(button.textContent!.match(/([\d.]+)$/)![1]));
  for (let index = 1; index < counts.length; index += 1) {
    expect(counts[index], `street ${index} cannot hold more than ${index - 1}`).toBeLessThanOrEqual(
      counts[index - 1] + 1e-6,
    );
  }
  const deepest = buttons.reduce(
    (found, button, index) =>
      button.querySelector(".lamp")!.classList.contains("on") ? index : found,
    -1,
  );
  if (pass !== null) {
    expect(deepest, "the filters are on, so some street must be lit").toBeGreaterThanOrEqual(0);
    expect(counts[deepest], "the button and the footer are one fact said twice").toBeCloseTo(
      pass,
      1,
    );
  }

  // Every combination has exactly one made rung, so in absolute mode that block
  // adds up to the whole of what the panel is about.
  const rows = new Map<string, number>();
  let made = 0;
  app.press("Tab"); // combinations rather than percentages
  for (const definition of statDefs) {
    const element = row(app, definition.label);
    if (element.hidden) continue;
    const value = Number(element.querySelector(".stat-value")!.textContent);
    rows.set(definition.label, value);
    if (definition.block === "made") made += value;
    expect(value, definition.label).toBeLessThanOrEqual(total + 1e-6);
  }
  app.press("Tab");
  if (view.mode === "absolute" && total > 0) {
    const panelTotal = pass ?? total;
    expect(made, "the made-hand block is a partition").toBeCloseTo(panelTotal, 1);
  }

  // The pie is of what the filters left, and its slices add up to it.
  const pie = view.groupShares.reduce((sum, share) => sum + share, 0);
  expect(pie).toBeCloseTo(pass ?? total, 1);

  // And the cells hold the range they are drawn from.
  const cells = view.classCombos.reduce((sum, count) => sum + count, 0);
  expect(cells).toBeCloseTo(view.players[view.active].combos, 1);

  return { total, pass, streets: counts, rows, pie, cells, filtersOn: view.filtersEnabled };
}

/** The way the panels print a combination count. */
export function formatted(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/* ----- the journeys -------------------------------------------------------- */
