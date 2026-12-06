// @vitest-environment jsdom
/**
 * Holding the equity matrix to an equity.
 *
 * A slider over the matrix that colours only the part of each hand worth at
 * least so much. It is a way of reading one view, so most of what is checked
 * here is what it must not touch: the range, the link, the other panels.
 */

import { describe, expect, test, vi } from "vitest";

import { chrome, equityByCombo, snapshot, state } from "../../src/store";
import { classCombos } from "../../src/ui/cards";
import { clearing } from "../../src/ui/outputPanel";
import { card, cell, classIndex, open, seats2, tab, type, useApp, type App } from "./driving";

useApp();

/** A flop with two spades, the nut flushdraw in one suit of AKs, and somebody to beat. */
async function spot(range = "AKs,AA,KQo"): Promise<App> {
  const app = await open();
  card(app.board, "Qs");
  card(app.board, "7s");
  card(app.board, "2h");
  type(app, range);
  seats2(app)[1].click();
  app.render();
  type(app, "QQ,77,JTs");
  seats2(app)[0].click();
  app.render();
  tab(app, "eq-matrix").click();
  app.render();
  return app;
}

const slider = (app: App) =>
  app.output.querySelector<HTMLInputElement>(".eq-threshold .eq-threshold-slider");

/** Moves the slider the way a drag does: the value, then the input event. */
function drag(app: App, percent: number): void {
  const input = slider(app)!;
  input.value = String(percent);
  input.dispatchEvent(new window.Event("input", { bubbles: true }));
}

/** One cell of the equity matrix, by the hand written on it. */
function eqCell(app: App, label: string): HTMLElement {
  return app.output.querySelector<HTMLElement>(`.eq-cell[data-klass="${classIndex(label)}"]`)!;
}

/** How a cell is drawn under the threshold. */
function shaded(app: App, label: string) {
  const element = eqCell(app, label);
  return {
    on: element.classList.contains("on"),
    cut: element.classList.contains("cut"),
    faint: element.classList.contains("faint"),
    kept: element.style.getPropertyValue("--kept"),
    keptEquity: Number(element.style.getPropertyValue("--kept-equity")),
    equity: Number(element.style.getPropertyValue("--equity")),
  };
}

/** A count the way the readout prints one: whole where it is whole. */
function count(value: number): string {
  return Math.abs(value - Math.round(value)) < 0.05 ? value.toFixed(0) : value.toFixed(1);
}

/** What the engine says each combination of a hand is worth, and how much is held. */
function worth(label: string): Array<{ combo: number; equity: number; weight: number }> {
  const data = equityByCombo()!;
  return classCombos(classIndex(label))
    .map((combo) => ({ combo, equity: data.equity[combo], weight: data.weight[combo] }))
    .filter((hand) => hand.equity >= 0 && hand.weight > 0);
}

describe("what part of some hands clears a line", () => {
  const hands = [
    { combo: 0, equity: 0.8, weight: 1 },
    { combo: 1, equity: 0.5, weight: 0.5 },
    { combo: 2, equity: 0.2, weight: 1 },
  ];

  test("is counted by weight, and the line itself is on the right side of it", () => {
    const half = clearing(hands, 0.5);
    expect(half.weight).toBeCloseTo(2.5, 9);
    expect(half.kept).toBeCloseTo(1.5, 9);
    expect(half.share).toBeCloseTo(0.6, 9);
    expect(half.keptEquity).toBeCloseTo((0.8 + 0.25) / 1.5, 9);
    expect(half.equity).toBeCloseTo((0.8 + 0.25 + 0.2) / 2.5, 9);
  });

  test("at nought everything clears, and above everything nothing does", () => {
    expect(clearing(hands, 0).share).toBe(1);
    expect(clearing(hands, 0).keptEquity).toBeCloseTo(clearing(hands, 0).equity, 9);
    const none = clearing(hands, 0.81);
    expect(none.share).toBe(0);
    expect(none.kept).toBe(0);
    expect(none.keptEquity).toBe(0);
  });

  test("an empty cell has nothing to split", () => {
    expect(clearing([], 0.5)).toEqual({ weight: 0, kept: 0, share: 0, equity: 0, keptEquity: 0 });
  });

  test("single precision on the line is still on the line", () => {
    const third = Math.fround(1 / 3);
    expect(clearing([{ combo: 0, equity: third, weight: 1 }], 1 / 3).share).toBe(1);
  });
});

describe("the equity threshold", () => {
  test("is over the matrix, and only once there are equities to hold it to", async () => {
    const app = await open();
    tab(app, "eq-matrix").click();
    app.render();
    // A fresh session has a chart in one seat and nothing in the other, so
    // there is nothing to measure against and nothing to hold anybody to.
    expect(slider(app)).toBeNull();
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2h");
    expect(slider(app)).toBeNull();

    seats2(app)[1].click();
    app.render();
    type(app, "QQ,77,JTs");
    seats2(app)[0].click();
    app.render();
    const input = slider(app)!;
    expect(input).not.toBeNull();
    const row = input.closest(".eq-threshold")!;
    const grid = app.output.querySelector(".eq-matrix")!;
    expect(
      row.compareDocumentPosition(grid) & window.Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(input.min).toBe("0");
    expect(input.max).toBe("100");

    // Off to begin with: every cell whole, and the count says all of it.
    expect(input.value).toBe("0");
    expect(app.output.querySelectorAll(".eq-cell.cut")).toHaveLength(0);
    const combos = count(state().liveCombos);
    expect(app.output.querySelector(".eq-threshold-value")!.textContent).toBe("0%");
    expect(app.output.querySelector(".eq-threshold-kept")!.textContent).toBe(
      `${combos} of ${combos} combos · 100%`,
    );

    // Only in this view: the graph has no threshold.
    tab(app, "eq-graph").click();
    app.render();
    expect(slider(app)).toBeNull();
  });

  test("splits a cell by the hands in it rather than dimming it by their average", async () => {
    const app = await spot();
    const aks = worth("AKs");
    expect(aks).toHaveLength(4);
    // The spade is the nut flushdraw; the other three are two overcards.
    const sorted = [...aks].sort((a, b) => b.equity - a.equity);
    const line = Math.round(((sorted[0].equity + sorted[1].equity) / 2) * 100);
    expect(sorted[0].equity * 100).toBeGreaterThan(line);
    expect(sorted[1].equity * 100).toBeLessThan(line);

    drag(app, line);
    const drawn = shaded(app, "AKs");
    expect(drawn.on).toBe(true);
    expect(drawn.cut).toBe(true);
    expect(drawn.kept).toBe("25.0%");
    expect(drawn.faint).toBe(true);
    // The quarter that clears wears what the quarter is worth, not the cell's
    // average - which is still the number in the corner.
    expect(drawn.keptEquity).toBeCloseTo(sorted[0].equity, 3);
    const average = aks.reduce((sum, hand) => sum + hand.equity, 0) / 4;
    expect(drawn.equity).toBeCloseTo(average, 3);
    expect(eqCell(app, "AKs").querySelector(".eq-value")!.textContent).toBe(
      (average * 100).toFixed(0),
    );

    // The tooltip names the suits and ticks the one over the line.
    const lines = eqCell(app, "AKs").title.split("\n");
    expect(lines[1]).toBe(`1 of 4 combos at or above ${line}%`);
    expect(lines[2]).toMatch(/^✓ AsKs /);
    expect(lines.slice(3).every((text) => text.startsWith("   "))).toBe(true);

    // Every other cell agrees with the engine's own numbers, hand by hand.
    for (const label of ["AA", "KQo"]) {
      const expected = clearing(worth(label), line / 100);
      const other = shaded(app, label);
      expect(other.kept).toBe(`${(expected.share * 100).toFixed(1)}%`);
      expect(other.cut).toBe(expected.share < 1 - 1e-6);
    }
  });

  test("counts a hand held part of the time as part of a hand", async () => {
    const app = await spot("AsKs:0.5,AhKh,AdKd,AcKc,AA");
    const aks = worth("AKs");
    const flush = aks.find((hand) => hand.weight < 1)!;
    expect(flush.weight).toBeCloseTo(0.5, 6);
    const rest = Math.max(...aks.filter((hand) => hand !== flush).map((hand) => hand.equity));
    const line = Math.round(((flush.equity + rest) / 2) * 100);

    drag(app, line);
    // Half a combination out of three and a half.
    expect(shaded(app, "AKs").kept).toBe(`${((0.5 / 3.5) * 100).toFixed(1)}%`);
    expect(eqCell(app, "AKs").title).toContain("AsKs");
    expect(eqCell(app, "AKs").title).toContain("(50% held)");
    expect(eqCell(app, "AKs").title.split("\n")[1]).toBe(`0.5 of 3.5 combos at or above ${line}%`);
  });

  test("changes nothing about the range, the link, or the other panels", async () => {
    const app = await spot();
    const before = {
      saved: snapshot(),
      hash: window.location.hash,
      cells: Array.from(app.range.querySelectorAll<HTMLElement>(".cell")).map(
        (element) => `${element.className}|${element.getAttribute("style")}`,
      ),
      stats: app.stats.textContent,
    };
    const input = slider(app)!;
    for (const percent of [10, 55, 100, 0, 73]) drag(app, percent);
    app.render();

    expect(snapshot()).toBe(before.saved);
    expect(window.location.hash).toBe(before.hash);
    expect(
      Array.from(app.range.querySelectorAll<HTMLElement>(".cell")).map(
        (element) => `${element.className}|${element.getAttribute("style")}`,
      ),
    ).toEqual(before.cells);
    expect(app.stats.textContent).toBe(before.stats);
    expect(chrome.eqThreshold).toBe(73);
    // The same slider throughout: a drag is not interrupted by the view being
    // drawn again under it.
    expect(slider(app)).toBe(input);
  });

  test("at a hundred no hand clears, and every one is still visibly in the range", async () => {
    const app = await spot();
    drag(app, 100);
    const held = app.output.querySelectorAll<HTMLElement>(".eq-cell.on");
    expect(held.length).toBe(3);
    for (const element of held) {
      expect(element.classList.contains("cut")).toBe(true);
      expect(element.classList.contains("faint")).toBe(true);
      expect(element.style.getPropertyValue("--kept")).toBe("0.0%");
    }
    const combos = count(state().liveCombos);
    expect(app.output.querySelector(".eq-threshold-kept")!.textContent).toBe(
      `0 of ${combos} combos · 0%`,
    );
    // And back to nought puts every cell back whole.
    drag(app, 0);
    expect(app.output.querySelectorAll(".eq-cell.cut")).toHaveLength(0);
  });

  test("stays where it was put when the view is drawn again from a new board", async () => {
    const app = await spot();
    drag(app, 40);
    const kept = () => app.output.querySelector(".eq-threshold-kept")!.textContent;
    const onTheFlop = kept();

    // A turn card: new equities, a new view, the same line.
    card(app.board, "3d");
    expect(slider(app)!.value).toBe("40");
    for (const label of ["AKs", "AA", "KQo"]) {
      const expected = clearing(worth(label), 0.4);
      expect(shaded(app, label).kept).toBe(`${(expected.share * 100).toFixed(1)}%`);
    }
    expect(kept()).toMatch(/ combos · \d+%$/);

    // Away to another view and back.
    tab(app, "groups").click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();
    expect(slider(app)!.value).toBe("40");

    // A range that changes changes what clears, not where the line is.
    type(app, "AKs");
    expect(slider(app)!.value).toBe("40");
    expect(kept()).not.toBe(onTheFlop);
  });

  test("is measured against whoever the view is measured against", async () => {
    const app = await open();
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2h");
    type(app, "AKs,AA");
    // Two opponents: one the aces crush, one that has them crushed.
    seats2(app)[1].click();
    app.render();
    type(app, "JTo");
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    seats2(app)[2].click();
    app.render();
    type(app, "QQ");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();
    drag(app, 50);

    const versus = () => app.output.querySelector<HTMLButtonElement>(".versus-output")!;
    versus().click();
    app.render();
    expect(state().versusSeat).toBe(1);
    expect(shaded(app, "AA").cut).toBe(false);
    versus().click();
    app.render();
    expect(state().versusSeat).toBe(2);
    expect(slider(app)!.value).toBe("50");
    expect(shaded(app, "AA").cut).toBe(true);
    expect(shaded(app, "AA").kept).toBe("0.0%");
  });

  test("before the flop it waits for the pass, and then holds the pass's equities", async () => {
    const app = await open();
    type(app, "AA,AKs,72o");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();
    // Nothing to hold anybody to until the pass has worked the equities out.
    expect(slider(app)).toBeNull();
    Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn"))
      .find((button) => button.textContent?.startsWith("Calculate over"))!
      .click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    expect(slider(app)).not.toBeNull();
    drag(app, 50);
    // Aces are ahead of queens, seven-deuce and ace-king are not.
    expect(shaded(app, "AA").cut).toBe(false);
    expect(shaded(app, "72o").kept).toBe("0.0%");
    for (const label of ["AA", "AKs", "72o"]) {
      const expected = clearing(worth(label), 0.5);
      expect(shaded(app, label).kept).toBe(`${(expected.share * 100).toFixed(1)}%`);
    }
  }, 60000);

  test("pointing at a cell still points at the hand everywhere else", async () => {
    const app = await spot();
    drag(app, 50);
    eqCell(app, "AKs").dispatchEvent(new window.Event("pointerenter"));
    app.render();
    expect(chrome.peekClass).toBe(classIndex("AKs"));
    expect(cell(app, "AKs").classList.contains("peek")).toBe(true);
    expect(eqCell(app, "AKs").classList.contains("peek")).toBe(true);
    // And the threshold is still drawn on it.
    expect(eqCell(app, "AKs").classList.contains("cut")).toBe(true);
  });
});
