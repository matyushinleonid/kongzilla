// @vitest-environment jsdom
/**
 * Painting inside an open category.
 *
 * Shift-clicking a row opens its hands under the matrix, one chip each. While
 * it is open the matrix paints too: a press on a cell paints the hands of that
 * cell the category holds, the suit breakdown paints one of them, and the
 * strip's three region buttons paint the pairs, the suited or the offsuit
 * ones. Closing the category gives the matrix back to the range.
 *
 * What is checked hardest is that this is the chips by other means - the same
 * hands, the same colours, the same link - and that nothing about the range
 * moves while the matrix is painting.
 */

import { describe, expect, test } from "vitest";

import {
  chrome,
  colourByCombo,
  comboColour,
  restore,
  revision,
  scope,
  snapshot,
  state,
  statDefs,
} from "../../src/store";
import { comboClass } from "../../src/ui/cards";
import {
  card,
  cell,
  classIndex,
  headButton,
  open,
  peek,
  pin,
  reading,
  row,
  seats2,
  suitClick,
  swatch,
  type,
  useApp,
  type App,
} from "./driving";

useApp();

/**
 * A two-heart flop and a range with a little of everything in it.
 *
 * The flushdraws are AhQh, QhJh and JhTh - one combination of three suited
 * cells. Ace high is the whole of AQs and AQo. The queens are the pair under
 * the king. Nothing is painted, so every colour on screen is one a test put
 * there.
 */
async function spot(): Promise<App> {
  const app = await open();
  card(app.board, "Kh");
  card(app.board, "7h");
  card(app.board, "2c");
  type(app, "AQs,QJs,JTs,AQo,KQs,QQ,22");
  headButton(app.stats, "Clear").click();
  app.render();
  return app;
}

/** Shift-pressing a row, which opens its hands for painting. */
function openRow(app: App, element: HTMLElement): void {
  const event = new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "shiftKey", { value: true });
  element.dispatchEvent(event);
  app.render();
}

/** A press on a matrix cell, let go at once - or not, for a drag. */
function pressCell(app: App, label: string, init: MouseEventInit = {}, release = true): void {
  cell(app, label).dispatchEvent(
    new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true, ...init }),
  );
  if (release) window.dispatchEvent(new window.Event("pointerup"));
  app.render();
}

/** The pointer arriving on a cell, the way a drag crosses one. */
function enter(app: App, label: string): void {
  cell(app, label).dispatchEvent(new window.Event("pointerenter"));
  app.render();
}

const strip = (app: App) => app.range.querySelector<HTMLElement>(".edit-strip")!;
const caption = (app: App) => app.range.querySelector<HTMLElement>(".paint-caption")!;
const fill = (app: App, label: string) => cell(app, label).style.getPropertyValue("--scope-fill");
const grid = (app: App) => app.range.querySelector<HTMLElement>(".matrix")!;
const scoped = (app: App) => grid(app).classList.contains("scoped");
const member = (app: App, label: string) => cell(app, label).classList.contains("member");
const regionButton = (app: App, region: string) =>
  strip(app).querySelector<HTMLButtonElement>(`.region-chip[data-region="${region}"]`)!;

/** The colour of each named combination. */
function colours(names: string[]): string[] {
  const hands = new Map((scope() ?? []).map(([combo, name]) => [name, combo]));
  return names.map((name) => {
    const combo = hands.get(name);
    if (combo === undefined) throw new Error(`${name} is not in the open category`);
    return comboColour(combo);
  });
}

/** Every combination in a cell, by the engine's numbering. */
function inCell(label: string): number[] {
  const klass = classIndex(label);
  const out: number[] = [];
  for (let combo = 0; combo < 1326; combo += 1) if (comboClass(combo) === klass) out.push(combo);
  return out;
}

describe("a category open over the matrix", () => {
  test("steps back every hand it does not hold, and the cross gives the matrix back", async () => {
    const app = await spot();
    expect(scoped(app)).toBe(false);

    openRow(app, row(app, "flushdraw"));
    expect(strip(app).hidden).toBe(false);
    expect(scoped(app)).toBe(true);
    for (const label of ["AQs", "QJs", "JTs"]) expect(member(app, label), label).toBe(true);
    // In the range but not a flushdraw, and not in the range at all.
    for (const label of ["AQo", "KQs", "QQ", "22", "72o"]) {
      expect(member(app, label), label).toBe(false);
    }
    // Each member says what a press on it will do.
    expect(cell(app, "AQs").title).toBe("AQs — 1 flushdraw combo, 0 blue. Click to paint blue.");
    expect(cell(app, "AQo").title).toBe("AQo — no flushdraw hands here");
    // Filled with how its hands are painted rather than with how much of it is
    // in the range: nothing is painted yet, so every member is bare ground.
    for (const label of ["AQs", "QJs", "JTs"]) {
      expect(fill(app, label), label).toBe(
        "linear-gradient(to right, var(--cell-empty) 0.00% 100%)",
      );
      expect(cell(app, label).classList.contains("grouped"), label).toBe(false);
    }
    expect(fill(app, "AQo")).toBe("none");

    caption(app).querySelector<HTMLButtonElement>(".paint-close")!.click();
    app.render();
    expect(strip(app).hidden).toBe(true);
    expect(scoped(app)).toBe(false);
    expect(app.range.querySelectorAll(".cell.member")).toHaveLength(0);
    expect(cell(app, "AQs").title).toBe("AQs — 4 combos");
    expect(fill(app, "AQs")).toBe("");
    expect(caption(app).hidden).toBe(true);
  });

  test("a press paints the cell's hands in the category, in one change, and a second takes them off", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    const before = { revision: revision(), weights: [...state().classWeights] };

    pressCell(app, "AQs");
    // One change, not one per hand.
    expect(revision()).toBe(before.revision + 1);
    expect(colours(["AhQh", "QhJh", "JhTh"])).toEqual(["blue", "none", "none"]);
    // The other three suits of the cell are ace high, not flushdraws: the press
    // was about the category, so they are left as they were.
    for (const combo of inCell("AQs")) {
      if (combo !== scope()!.find(([, name]) => name === "AhQh")![0]) {
        expect(comboColour(combo)).toBe("none");
      }
    }
    expect([...state().classWeights]).toEqual(before.weights);
    expect(cell(app, "AQs").title).toBe("AQs — 1 flushdraw combo, all blue. Click to unpaint.");
    // The whole cell is the hand it holds, so the whole cell turns blue.
    expect(fill(app, "AQs")).toBe(
      "linear-gradient(to right, color-mix(in srgb, var(--group-1) 62%, var(--cell-empty)) 0.00% 100.00%)",
    );
    // The chip is the same hand, so it says the same thing.
    const chip = strip(app).querySelector<HTMLElement>(
      `.combo-chip[data-combo="${scope()!.find(([, name]) => name === "AhQh")![0]}"]`,
    )!;
    expect(chip.classList.contains("paint-blue")).toBe(true);
    expect(reading(app, "flushdraw").mark).toBe("mixed");

    pressCell(app, "AQs");
    expect(colours(["AhQh"])).toEqual(["none"]);
    expect(revision()).toBe(before.revision + 2);
  });

  test("is the chips by other means: the same hands come out in the same colours", async () => {
    const app = await spot();
    openRow(app, row(app, "ace high"));
    pressCell(app, "AQo");
    const byCell = { colours: [...colourByCombo()], saved: snapshot() };

    pressCell(app, "AQo");
    expect(colourByCombo().some((slot) => slot !== 0)).toBe(false);
    const offsuit = new Set(inCell("AQo"));
    for (const chip of Array.from(
      strip(app).querySelectorAll<HTMLButtonElement>(".combo-chip"),
    ).filter((element) => offsuit.has(Number(element.dataset.combo)))) {
      // The strip is drawn again after every press, so each chip is found anew.
      strip(app)
        .querySelector<HTMLButtonElement>(`.combo-chip[data-combo="${chip.dataset.combo}"]`)!
        .click();
      app.render();
    }
    expect([...colourByCombo()]).toEqual(byCell.colours);
    expect(snapshot()).toBe(byCell.saved);
  });

  test("a drag paints every cell it crosses the same way the first one went", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    pressCell(app, "AQs", {}, false);
    enter(app, "AQo");
    enter(app, "QJs");
    enter(app, "JTs");
    window.dispatchEvent(new window.Event("pointerup"));
    expect(colours(["AhQh", "QhJh", "JhTh"])).toEqual(["blue", "blue", "blue"]);
    expect(reading(app, "flushdraw").mark).toBe("blue");
    // Crossing a hand outside the category on the way did nothing to it.
    expect(inCell("AQo").every((combo) => comboColour(combo) === "none")).toBe(true);

    // Starting on a painted cell takes colour off - all the way along, even
    // over a cell that was never painted.
    pressCell(app, "QJs", {}, false);
    enter(app, "AQs");
    enter(app, "JTs");
    window.dispatchEvent(new window.Event("pointerup"));
    expect(colours(["AhQh", "QhJh", "JhTh"])).toEqual(["none", "none", "none"]);

    // And once the button is up, crossing cells does nothing.
    enter(app, "AQs");
    expect(colours(["AhQh"])).toEqual(["none"]);
  });

  test("leaves the range alone: a press on a hand outside it does nothing at all", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    const saved = snapshot();
    const changes = revision();
    // In the range, not in the category.
    pressCell(app, "AQo");
    // Not in the range: outside the category it would be added to the range.
    pressCell(app, "72o");
    // A right press, which in the range takes a hand out.
    pressCell(app, "KQs", { button: 2 });
    expect(snapshot()).toBe(saved);
    expect(revision()).toBe(changes);
    expect(state().classWeights[classIndex("72o")]).toBe(0);
  });

  test("a right press takes colour off rather than putting it on", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    pressCell(app, "QJs");
    expect(colours(["QhJh"])).toEqual(["blue"]);
    pressCell(app, "QJs", { button: 2 });
    expect(colours(["QhJh"])).toEqual(["none"]);
    // And on a cell that is bare it stays bare, rather than flipping on.
    pressCell(app, "QJs", { button: 2 });
    expect(colours(["QhJh"])).toEqual(["none"]);
  });

  test("paints in whichever colour the palette is on, and picking one keeps the category open", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    // A real press on the swatch, which is what would have closed it.
    const green = swatch(app, "green");
    green.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    green.click();
    app.render();
    expect(chrome.editing).not.toBeNull();
    expect(caption(app).querySelector(".paint-what")!.textContent).toBe(
      "Painting flushdraw in green",
    );
    // The frame round the matrix and the open row are both in the colour a
    // press will lay down.
    expect(app.range.style.getPropertyValue("--brush")).toBe("var(--group-2)");
    expect(app.stats.style.getPropertyValue("--brush")).toBe("var(--group-2)");

    pressCell(app, "AQs");
    expect(colours(["AhQh"])).toEqual(["green"]);
    // A cell partly in another colour is not all green, so a press makes it so
    // rather than taking the colour off.
    app.press(" ");
    expect(state().colour).toBe("red");
    pressCell(app, "AQs");
    expect(colours(["AhQh"])).toEqual(["red"]);
    pressCell(app, "QJs");
    expect(cell(app, "QJs").title).toBe("QJs — 1 flushdraw combo, all red. Click to unpaint.");
  });

  test("closes on Escape and on a press elsewhere, and then the matrix edits the range again", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    app.press("Escape");
    expect(chrome.editing).toBeNull();
    expect(scoped(app)).toBe(false);
    pressCell(app, "72o");
    expect(state().classWeights[classIndex("72o")]).toBeGreaterThan(0);

    openRow(app, row(app, "flushdraw"));
    expect(scoped(app)).toBe(true);
    app.board.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    app.render();
    expect(scoped(app)).toBe(false);
    // Shift-clicking the row again shuts it as well, as it always has.
    openRow(app, row(app, "flushdraw"));
    openRow(app, row(app, "flushdraw"));
    expect(scoped(app)).toBe(false);
  });
});

describe("the frame round an open category", () => {
  /** Every control in the range panel switched off, by its class. */
  const locked = (app: App) =>
    Array.from(app.range.querySelectorAll<HTMLElement>("[inert]")).map((element) => {
      expect(element.classList.contains("locked"), element.className).toBe(true);
      return element.className.replace(/\s*locked\s*/, " ").trim();
    });

  test("says over the heading what is being painted, in what, and that the range stays", async () => {
    const app = await spot();
    expect(caption(app).hidden).toBe(true);
    expect(app.range.classList.contains("scoped")).toBe(false);

    openRow(app, row(app, "flushdraw"));
    expect(app.range.classList.contains("scoped")).toBe(true);
    expect(caption(app).hidden).toBe(false);
    expect(caption(app).querySelector(".paint-what")!.textContent).toBe(
      "Painting flushdraw in blue",
    );
    expect(caption(app).querySelector(".paint-safe")!.textContent).toBe("range unchanged");
    // Laid over the heading, inside it, so nothing under it moves.
    expect(caption(app).parentElement!.classList.contains("panel-head")).toBe(true);
    // One frame round the heading, the matrix and the strip.
    const frame = app.range.querySelector<HTMLElement>(".paint-frame")!;
    for (const part of [".panel-head", ".matrix", ".edit-strip"]) {
      expect(frame.querySelector(part), part).not.toBeNull();
    }
    expect(strip(app).querySelector(".field-label")!.textContent).toBe("3 combos, strongest first");

    // The next colour on the palette, from the keyboard: the caption and the
    // frame follow it, and the category stays open.
    app.press(" ");
    expect(chrome.editing).not.toBeNull();
    expect(caption(app).querySelector(".paint-what")!.textContent).toBe(
      "Painting flushdraw in green",
    );
    expect(app.range.style.getPropertyValue("--brush")).toBe("var(--group-2)");
  });

  test("switches off what would change the range, and switches it back on after", async () => {
    const app = await spot();
    expect(locked(app)).toEqual([]);

    openRow(app, row(app, "flushdraw"));
    expect(locked(app).sort()).toEqual(
      [
        "select",
        "weight-column",
        "sliders",
        "row quick-row",
        "row quick-row value-row",
        "libraries",
        "notation",
      ].sort(),
    );
    // The count of what is in the range stays lit: it not changing while the
    // matrix is painted is the proof of what the caption says.
    expect(app.range.querySelector(".summary")!.hasAttribute("inert")).toBe(false);
    for (const part of [".matrix", ".edit-strip", ".paint-caption"]) {
      expect(app.range.querySelector(part)!.closest("[inert]"), part).toBeNull();
    }

    app.press("Escape");
    expect(locked(app)).toEqual([]);
    expect(app.range.querySelectorAll(".locked")).toHaveLength(0);
  });

  test("a press on a faded control closes the category and does nothing else", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    const saved = snapshot();
    // A faded control lets the pointer through, so the press lands on the
    // panel behind it - which is not part of the painter.
    const clear = Array.from(app.range.querySelectorAll<HTMLElement>(".btn.quick")).find(
      (button) => button.textContent === "Clear",
    )!;
    expect(clear.closest("[inert]")).not.toBeNull();
    app.range.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    app.render();
    expect(chrome.editing).toBeNull();
    expect(snapshot()).toBe(saved);
    expect(clear.closest("[inert]")).toBeNull();
  });

  test("a press on the caption keeps it open, and its cross closes it", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    caption(app)
      .querySelector(".paint-what")!
      .dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    app.render();
    expect(chrome.editing).not.toBeNull();

    caption(app).querySelector<HTMLButtonElement>(".paint-close")!.click();
    app.render();
    expect(chrome.editing).toBeNull();
    expect(caption(app).hidden).toBe(true);
    expect(app.range.classList.contains("scoped")).toBe(false);
  });

  test("fills a cell with the share of its hands in each colour, the rest left bare", async () => {
    const app = await spot();
    // A third heart makes every one-heart hand a flushdraw - six of the twelve
    // AQo - so a cell can be partly painted.
    card(app.board, "4h");
    app.render();
    openRow(app, row(app, "flushdraw"));
    expect(scope()!.filter(([combo]) => comboClass(combo) === classIndex("AQo"))).toHaveLength(6);
    const blue = "color-mix(in srgb, var(--group-1) 62%, var(--cell-empty))";
    const green = "color-mix(in srgb, var(--group-2) 62%, var(--cell-empty))";

    pressCell(app, "AQo");
    expect(fill(app, "AQo")).toBe(`linear-gradient(to right, ${blue} 0.00% 100.00%)`);

    // One of the six repainted through the breakdown: a sixth of the cell
    // green, after the blue.
    app.press(" ");
    suitClick(pin(app, "AQo"), "AhQs");
    expect(fill(app, "AQo")).toBe(
      `linear-gradient(to right, ${blue} 0.00% 83.33%, ${green} 83.33% 100.00%)`,
    );
    // And one taken off altogether: that sixth is bare ground.
    suitClick(app.range.querySelector<HTMLElement>(".suit-popup")!, "AhQs");
    expect(fill(app, "AQo")).toBe(
      `linear-gradient(to right, ${blue} 0.00% 83.33%, var(--cell-empty) 83.33% 100%)`,
    );
  });
});

describe("the suit breakdown inside an open category", () => {
  test("paints one hand at a time, and only the category's", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    const popup = pin(app, "AQs");
    expect(chrome.editing).not.toBeNull();
    expect(popup.classList.contains("scoped")).toBe(true);
    const element = (name: string) =>
      app.range.querySelector<HTMLElement>(`.suit-popup .suit-cell[data-name="${name}"]`)!;
    expect(element("AhQh").classList.contains("member")).toBe(true);
    expect(element("AsQs").classList.contains("outside")).toBe(true);
    expect(element("AhQh").title).toBe("AhQh — unpainted. Click to paint blue.");
    // Filled the way its cell is: bare while unpainted.
    expect(element("AhQh").style.getPropertyValue("--scope-fill")).toBe("var(--cell-empty)");

    const saved = snapshot();
    suitClick(app.range.querySelector<HTMLElement>(".suit-popup")!, "AsQs");
    expect(snapshot()).toBe(saved);
    expect(state().classWeights[classIndex("AQs")]).toBe(1);

    suitClick(app.range.querySelector<HTMLElement>(".suit-popup")!, "AhQh");
    expect(colours(["AhQh"])).toEqual(["blue"]);
    expect(element("AhQh").title).toBe("AhQh — blue. Click to unpaint.");
    expect(element("AhQh").dataset.colour).toBe("blue");
    expect(element("AhQh").style.getPropertyValue("--scope-fill")).toBe(
      "color-mix(in srgb, var(--group-1) 62%, var(--cell-empty))",
    );
    // The range is still all four of them.
    expect(state().classWeights[classIndex("AQs")]).toBe(1);

    suitClick(app.range.querySelector<HTMLElement>(".suit-popup")!, "AhQh");
    expect(colours(["AhQh"])).toEqual(["none"]);

    // Escape shuts the category first - it sits over the breakdown - and the
    // breakdown, still pinned, goes back to editing the range.
    app.press("Escape");
    expect(chrome.editing).toBeNull();
    expect(chrome.suitCell).toBe(classIndex("AQs"));
    const again = app.range.querySelector<HTMLElement>(".suit-popup")!;
    expect(again.classList.contains("scoped")).toBe(false);
    expect(again.querySelectorAll(".suit-cell.outside")).toHaveLength(0);
    suitClick(again, "AsQs");
    expect(state().classWeights[classIndex("AQs")]).toBeLessThan(1);
  });
});

describe("the suit breakdown under a pressed pointer", () => {
  /** Each combination's element in the open breakdown, by name. */
  const elements = (app: App) =>
    new Map(
      Array.from(app.range.querySelectorAll<HTMLElement>(".suit-popup .suit-cell[data-name]")).map(
        (element) => [element.dataset.name!, element],
      ),
    );

  // A breakdown rebuilt by its own press pulls the element out from under a
  // pointer that is still down. Chrome shrugs; Firefox stops sending that
  // pointer's presses to anything in the window, so from the third click on a
  // combination did nothing until the window was closed.
  test("keeps every combination the same element through presses, repaints and hovers", async () => {
    const app = await spot();
    for (const category of [false, true]) {
      if (category) openRow(app, row(app, "flushdraw"));
      const hand = category ? "AhQh" : "AsQs";
      const popup = pin(app, "AQs");
      const before = elements(app);
      expect(before.size).toBe(4);
      const was = category ? colours([hand]) : [state().classWeights[classIndex("AQs")]];

      suitClick(popup, hand);
      const now = category ? colours([hand]) : [state().classWeights[classIndex("AQs")]];
      expect(now, "the press did something").not.toEqual(was);
      suitClick(popup, hand);
      before.get("AcQc")!.dispatchEvent(new window.Event("pointerenter"));
      app.render();
      suitClick(popup, "AcQc");

      const after = elements(app);
      for (const [name, element] of before) expect(after.get(name), name).toBe(element);
      expect(app.range.querySelector(".suit-popup")).toBe(popup);
      app.press("Escape");
      if (category) app.press("Escape");
    }
  });

  test("is built again for another cell, and when it is pinned or let go", async () => {
    const app = await spot();
    const hovered = elements_of(app, "AQs", false);
    const pinned = elements_of(app, "AQs", true);
    expect(pinned.get("AsQs")).not.toBe(hovered.get("AsQs"));
    expect(app.range.querySelector(".suit-popup .suit-close")).not.toBeNull();
    const other = elements_of(app, "KQs", true);
    expect(other.has("KsQs")).toBe(true);
    expect(other.has("AsQs")).toBe(false);
  });
});

/** The breakdown of one cell, hovered or pinned, as elements by name. */
function elements_of(app: App, label: string, pinned: boolean): Map<string, HTMLElement> {
  const popup = pinned ? pin(app, label) : peek(app, label);
  return new Map(
    Array.from(popup.querySelectorAll<HTMLElement>(".suit-cell[data-name]")).map((element) => [
      element.dataset.name!,
      element,
    ]),
  );
}

describe("the three regions of the matrix, as buttons", () => {
  test("paint the pairs, the suited or the offsuit hands of the category", async () => {
    const app = await spot();
    openRow(app, row(app, "ace high"));
    expect(regionButton(app, "pair").textContent).toBe("Pairs 0");
    expect(regionButton(app, "pair").disabled).toBe(true);
    expect(regionButton(app, "suited").textContent).toBe("Suited 4");
    expect(regionButton(app, "offsuit").textContent).toBe("Offsuit 12");

    const changes = revision();
    regionButton(app, "suited").click();
    app.render();
    expect(revision()).toBe(changes + 1);
    expect(inCell("AQs").every((combo) => comboColour(combo) === "blue")).toBe(true);
    expect(inCell("AQo").every((combo) => comboColour(combo) === "none")).toBe(true);
    expect(regionButton(app, "suited").classList.contains("active")).toBe(true);
    expect(regionButton(app, "suited").title).toBe("Unpaint the suited ones");

    regionButton(app, "offsuit").click();
    app.render();
    // The whole category, by halves, is the category: a plain marker, no gear.
    expect(reading(app, "ace high").mark).toBe("blue");

    regionButton(app, "suited").click();
    app.render();
    expect(inCell("AQs").every((combo) => comboColour(combo) === "none")).toBe(true);
    expect(regionButton(app, "suited").classList.contains("active")).toBe(false);
    expect(reading(app, "ace high").mark).toBe("mixed");

    openRow(app, row(app, "pp < top card"));
    expect(regionButton(app, "pair").textContent).toBe("Pairs 6");
    regionButton(app, "pair").click();
    app.render();
    expect(inCell("QQ").every((combo) => comboColour(combo) === "blue")).toBe(true);
  });

  test("a region partly in another colour is painted over, not taken off", async () => {
    const app = await spot();
    openRow(app, row(app, "ace high"));
    pressCell(app, "AQs");
    app.press(" ");
    expect(state().colour).toBe("green");
    expect(regionButton(app, "suited").classList.contains("active")).toBe(false);
    regionButton(app, "suited").click();
    app.render();
    expect(inCell("AQs").every((combo) => comboColour(combo) === "green")).toBe(true);
  });
});

describe("an open category, and everything else", () => {
  test("follows the board: a card that changes the category changes what the matrix paints", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    expect(member(app, "AQs")).toBe(true);
    // The third heart makes the ace-queen of hearts a flush, so it is no longer
    // a draw - and every hand with one heart in it now is.
    card(app.board, "3h");
    expect(member(app, "AQs")).toBe(false);
    expect(member(app, "AQo")).toBe(true);
    expect(member(app, "QQ")).toBe(true);
    const saved = snapshot();
    pressCell(app, "AQs");
    expect(snapshot()).toBe(saved);
    pressCell(app, "AQo");
    const oneHeart = scope()!.filter(([combo]) => comboClass(combo) === classIndex("AQo"));
    expect(oneHeart.length).toBe(6);
    expect(oneHeart.every(([combo]) => comboColour(combo) === "blue")).toBe(true);
  });

  test("follows the seat, and paints only the seat it is on", async () => {
    const app = await spot();
    seats2(app)[1].click();
    app.render();
    type(app, "QTs,K9s");
    headButton(app.stats, "Clear").click();
    app.render();
    seats2(app)[0].click();
    app.render();
    // A new range anywhere gives every seat with nothing painted the default
    // back, so the first seat is cleared again now that the second has one.
    headButton(app.stats, "Clear").click();
    app.render();

    openRow(app, row(app, "flushdraw"));
    expect(member(app, "AQs")).toBe(true);
    expect(member(app, "QTs")).toBe(false);
    app.press("s");
    expect(state().active).toBe(1);
    expect(chrome.editing).not.toBeNull();
    expect(member(app, "AQs")).toBe(false);
    expect(member(app, "QTs")).toBe(true);
    expect(member(app, "K9s")).toBe(false);
    pressCell(app, "QTs");
    expect(colours(["QhTh"])).toEqual(["blue"]);

    // Back on the first seat nothing was painted.
    app.press("s");
    expect(colourByCombo().some((slot) => slot !== 0)).toBe(false);
  });

  test("a band of equity opens the matrix the same way a rung does", async () => {
    const app = await spot();
    seats2(app)[1].click();
    app.render();
    type(app, "KTo,K9o,88");
    seats2(app)[0].click();
    app.render();
    const band = app.stats.querySelector<HTMLElement>('.stat-row[data-band="trash"]')!;
    openRow(app, band);
    expect(chrome.editingBand).toBe("trash");
    expect(scoped(app)).toBe(true);
    const hands = scope()!;
    expect(hands.length).toBeGreaterThan(0);
    const cells = new Set(hands.map(([combo]) => comboClass(combo)));
    for (let index = 0; index < 169; index += 1) {
      const element = app.range.querySelectorAll<HTMLElement>(".cell")[index];
      expect(element.classList.contains("member")).toBe(cells.has(index));
    }
    const first = [...cells][0];
    const label = app.range
      .querySelectorAll<HTMLElement>(".cell")
      [first].querySelector(".cell-label")!.textContent!;
    pressCell(app, label);
    const mine = hands.filter(([combo]) => comboClass(combo) === first);
    expect(mine.every(([combo]) => comboColour(combo) === "blue")).toBe(true);
  });

  test("a dealt hand has nothing to paint, so nothing is opened over the matrix", async () => {
    const app = await spot();
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "Ts");
    card(app.strip, "Td");
    const hand = state().players.findIndex((player) => player.hand !== null);
    expect(hand).toBeGreaterThan(-1);
    seats2(app)[hand].click();
    app.render();
    expect(state().editable).toBe(false);

    // However it came to be open: the shift-click is not on offer here.
    chrome.editing = statDefs.find((definition) => definition.label === "flushdraw")!.index;
    app.render();
    expect(scope()).toBeNull();
    expect(scoped(app)).toBe(false);
    // No strip with nothing in it, no frame and no caption - and nothing locked,
    // because there is no painting going on for it to protect.
    expect(strip(app).hidden).toBe(true);
    expect(caption(app).hidden).toBe(true);
    expect(app.range.querySelectorAll("[inert]")).toHaveLength(0);
  });

  test("what the matrix paints goes into the link, and comes back out of it", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    pressCell(app, "AQs");
    pressCell(app, "JTs");
    const link = window.location.hash;
    const saved = snapshot();
    const painted = [...colourByCombo()];

    // Wiped by hand, then the session put back from what was saved.
    headButton(app.stats, "Clear").click();
    app.render();
    expect(colourByCombo().some((slot) => slot !== 0)).toBe(false);
    restore(saved);
    app.render();
    expect([...colourByCombo()]).toEqual(painted);
    expect(window.location.hash).toBe(link);
    // The open category is a window, not part of the session.
    expect(saved).not.toContain("editing");
  });

  test("a street filter takes the painting as the matrix left it", async () => {
    const app = await spot();
    openRow(app, row(app, "flushdraw"));
    pressCell(app, "AQs");
    pressCell(app, "QJs");
    app.press("Escape");
    app.press("1");
    expect(state().filtersEnabled).toBe(true);
    // Two flushdraws painted, two left after the flop filter.
    expect(state().players[0].combos).toBeGreaterThan(2);
    const footer = app.stats.querySelector(".effective")!.textContent ?? "";
    expect(footer).toMatch(/Combos that pass the filters: 2\b/);
  });
});
