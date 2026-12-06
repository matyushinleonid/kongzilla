// @vitest-environment jsdom
/**
 * Drawing a range, and reading what the panels say back.
 *
 * The first things a reader does: type a range or paint one, put a board out,
 * and look at what the statistics, the matrix and the views make of it. Where
 * a number can be worked out on paper it is asserted exactly - six combinations
 * of aces, all of them an overpair on a king-high board.
 */

import { describe, expect, test } from "vitest";

import { chrome, state } from "../../src/store";
import {
  useApp,
  audit,
  card,
  cell,
  chip,
  clearRange,
  drawn,
  glow,
  headButton,
  headButtons,
  open,
  peek,
  pin,
  pips,
  reading,
  row,
  seats2,
  stack,
  streets,
  suitClick,
  suits,
  swatch,
  tab,
  type,
} from "./driving";

useApp();

describe("opening the app", () => {
  test("lands on a button opening range with nothing else assumed", async () => {
    const app = await open();

    // The range is loaded and the chip that loaded it is lit.
    expect(state().board).toBe("");
    expect(state().players[state().active].combos).toBeCloseTo(720, 0);
    expect(app.range.querySelector(".summary")!.textContent).toMatch(/720 combos in range/);
    expect(chip(app, "mtt", "open", "BTN").classList.contains("active")).toBe(true);

    // Preflop: the palette and the street filters have nothing to act on.
    expect(app.stats.classList.contains("preflop-mode")).toBe(true);
    expect(app.stats.querySelector<HTMLElement>(".palette")!.hidden).toBe(true);
    expect(streets(app)).toHaveLength(0);
    expect(app.board.querySelector(".tally")!.textContent).toMatch(/Pick a flop/);

    // And the deck-wide panel is there whatever else is.
    expect(app.flops.textContent).toMatch(/22,100 flops/);
    expect(app.flops.querySelectorAll(".flop-row").length).toBeGreaterThan(10);
  });
});

describe("numbers you can check on paper", () => {
  test("a single pair of aces on a king-high board", async () => {
    const app = await open();
    type(app, "AA");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Six combinations, none of them blocked by the board.
    expect(state().players[state().active].combos).toBe(6);
    expect(state().liveCombos).toBe(6);
    expect(state().players[state().active].percent).toBeCloseTo((6 / 1326) * 100, 4);
    expect(app.board.querySelector(".tally")!.textContent).toBe("6 combos, none filtered out yet.");

    // Every one of them is an overpair and nothing else.
    expect(reading(app, "overpair")).toMatchObject({ value: "100.0%", empty: false });
    for (const label of ["top pair", "set", "two pair", "flushdraw", "no made hand"]) {
      expect(reading(app, label), label).toMatchObject({ value: "0.0%", empty: true });
    }

    // In combinations rather than percentages, the same thing said differently.
    app.press("Tab");
    expect(reading(app, "overpair").value).toBe("6");
    app.press("Tab");

    // One cell, wholly in the range, and it is the pair on the diagonal.
    expect(drawn(app, "AA")).toMatchObject({ on: true, fill: "100.0%", count: "6" });
    expect(cell(app, "AA").classList.contains("pair")).toBe(true);
    expect(drawn(app, "AKs").on).toBe(false);
  });

  test("the board blocks half of a pair of kings", async () => {
    const app = await open();
    type(app, "KK");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Six in the range, three of them impossible: the king of hearts is out.
    expect(state().players[state().active].combos).toBe(6);
    expect(state().liveCombos).toBe(3);
    expect(reading(app, "set")).toMatchObject({ value: "100.0%" });
    app.press("Tab");
    expect(reading(app, "set").value).toBe("3");
    app.press("Tab");

    // The cell still says six, because the range still holds six.
    expect(drawn(app, "KK").count).toBe("6");
  });

  test("two pairs at once split the panel in a way that adds up", async () => {
    const app = await open();
    type(app, "AA,KK");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Nine live: six aces and three kings.
    expect(state().liveCombos).toBe(9);
    expect(reading(app, "overpair").value).toBe("66.7%");
    expect(reading(app, "set").value).toBe("33.3%");
    app.press("Tab");
    expect(reading(app, "overpair").value).toBe("6");
    expect(reading(app, "set").value).toBe("3");
    app.press("Tab");

    // The default grouping takes both, so everything passes the flop filter.
    expect(reading(app, "overpair").mark).toBe("blue");
    expect(reading(app, "set").mark).toBe("blue");
    streets(app)[0].click();
    app.render();
    expect(state().passFraction).toBeCloseTo(1, 9);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(
      /Combos that pass the filters: 9 \(100\.00%\)/,
    );
  });

  test("one suited hand, one heart combination, and a quarter of a cell", async () => {
    const app = await open();
    // All four AQs, on a board with two hearts: exactly one of them is a
    // flushdraw, and it is the one holding both remaining hearts.
    type(app, "AQs");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    expect(state().liveCombos).toBe(4);
    expect(reading(app, "flushdraw").value).toBe("25.0%");
    expect(reading(app, "ace high").value).toBe("100.0%");

    // Paint only the flushdraw, and the filter keeps exactly that one hand.
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "flushdraw").click();
    app.render();
    expect(reading(app, "flushdraw").mark).toBe("blue");

    streets(app)[0].click();
    app.render();
    expect(state().passFraction).toBeCloseTo(0.25, 9);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(
      /Combos that pass the filters: 1 \(25\.00%\)/,
    );

    // A quarter of the cell got through, drawn as a quarter of its width.
    expect(drawn(app, "AQs")).toMatchObject({
      on: true,
      fill: "100.0%",
      filtered: true,
      passing: "25.0%",
    });
    // One colour in use, so no colour mark is drawn on top of it.
    expect(state().coloursUsed).toBe(1);
    expect(drawn(app, "AQs").grouped).toBe(false);
  });

  test("a fractional weight is half a cell high", async () => {
    const app = await open();
    type(app, "AA,KK:0.5");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Six aces at full weight and six kings at half: nine combinations.
    expect(state().players[state().active].combos).toBeCloseTo(9, 6);
    expect(drawn(app, "AA").fill).toBe("100.0%");
    expect(drawn(app, "KK").fill).toBe("50.0%");
    expect(drawn(app, "KK").count).toBe("3");

    // And the weight follows into the statistics: 6 aces against 1.5 kings.
    expect(state().liveCombos).toBeCloseTo(7.5, 6);
    expect(reading(app, "overpair").value).toBe("80.0%");
    expect(reading(app, "set").value).toBe("20.0%");
  });
});

describe("drawing on the matrix", () => {
  test("painting, weighting and reading a range back as text", async () => {
    const app = await open();
    clearRange(app);
    app.render();
    expect(state().players[state().active].combos).toBe(0);
    expect(app.range.querySelectorAll(".cell.on")).toHaveLength(0);

    // One cell, at full weight: six combinations and the notation to match.
    cell(app, "AA").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    window.dispatchEvent(new window.Event("pointerup"));
    app.render();
    expect(state().players[state().active].notation).toBe("AA");
    expect(state().players[state().active].combos).toBe(6);
    expect(drawn(app, "AA")).toMatchObject({ on: true, fill: "100.0%", count: "6" });

    // Half weight on the next one, off the brush buttons.
    Array.from(app.range.querySelectorAll<HTMLButtonElement>(".brush"))
      .find((button) => button.textContent === "50%")!
      .click();
    app.render();
    expect(chrome.brush).toBe(0.5);
    cell(app, "KK").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    window.dispatchEvent(new window.Event("pointerup"));
    app.render();
    expect(state().players[state().active].notation).toBe("AA,KK:0.5");
    expect(state().players[state().active].combos).toBeCloseTo(9, 6);
    expect(drawn(app, "KK").fill).toBe("50.0%");

    // Up and down on the keyboard move the brush in fives.
    app.press("ArrowUp");
    expect(chrome.brush).toBeCloseTo(0.55, 6);
    app.press("ArrowDown");
    expect(chrome.brush).toBeCloseTo(0.5, 6);

    // Clicking a cell that is already painted takes it out again.
    cell(app, "AA").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    window.dispatchEvent(new window.Event("pointerup"));
    app.render();
    expect(state().players[state().active].notation).toBe("KK:0.5");
  });

  test("hovering a hand opens its suits, and moving off closes them", async () => {
    const app = await open();
    type(app, "AKs");
    expect(state().players[state().active].combos).toBe(4);

    // Nothing is open until the pointer arrives.
    expect(app.range.querySelector<HTMLElement>(".suit-popup")!.hidden).toBe(true);

    const popup = peek(app, "AKs");
    expect(popup.hidden).toBe(false);
    expect(popup.querySelector(".suit-popup-head")!.textContent).toContain("AKs");

    // Four combinations, one per suit, all of them entirely in the range.
    const held = suits(popup);
    expect([...held.keys()].sort()).toEqual(["AcKc", "AdKd", "AhKh", "AsKs"]);
    for (const [name, drawing] of held) {
      expect(drawing.on, name).toBe(true);
      expect(drawing.fill, name).toBe("100.0%");
      expect(drawing.filtered, name).toBe(false);
      expect(drawing.dealt, name).toBe(false);
    }

    // And the cell says nothing about suits, because it holds all of them.
    expect(pips(app, "AKs")).toBe("");

    // Leaving the matrix closes it again.
    app.range
      .querySelector<HTMLElement>(".matrix")!
      .dispatchEvent(new window.Event("pointerleave"));
    app.render();
    expect(app.range.querySelector<HTMLElement>(".suit-popup")!.hidden).toBe(true);
  });

  test("the brush takes one suit out of a hand, and the cell says which are left", async () => {
    const app = await open();
    type(app, "AKs");

    // Pinned, so the pointer can leave the cell for the popup.
    const popup = pin(app, "AKs");
    expect(popup.classList.contains("pinned")).toBe(true);
    expect(popup.querySelector(".suit-popup-hint")!.textContent).toContain("close");
    expect(popup.querySelector(".suit-close")).not.toBeNull();

    // Clicking a held combination takes it out, and the count is in
    // combinations rather than cells.
    suitClick(popup, "AhKh");
    expect(state().players[state().active].combos).toBe(3);
    expect(drawn(app, "AKs").count).toBe("3");
    expect(drawn(app, "AKs").fill).toBe("75.0%");
    expect(suits(popup).get("AhKh")!.on).toBe(false);

    // Three suits out of four, so the cell names them - and not the one gone.
    expect(pips(app, "AKs")).toBe("♠♦♣");

    // Put it back and the cell goes quiet again: all four is no information.
    suitClick(popup, "AhKh");
    expect(state().players[state().active].combos).toBe(4);
    expect(pips(app, "AKs")).toBe("");

    // A lighter brush paints a fraction of one combination.
    app.range.querySelectorAll<HTMLButtonElement>(".brush")[2].click();
    app.render();
    suitClick(popup, "AsKs"); // in at 100%, so this takes it out
    suitClick(popup, "AsKs"); // and this puts it back at the brush
    expect(suits(popup).get("AsKs")!.fill).toBe("50.0%");
    expect(state().players[state().active].combos).toBeCloseTo(3.5, 6);
    // Still no pips: the pips say which suits are there, and all four are. How
    // much of one is there is what the fill in the breakdown is for.
    expect(pips(app, "AKs")).toBe("");
  });

  test("the breakdown greys the suits a filter took", async () => {
    const app = await open();
    type(app, "AKs");
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2d");

    // One of the four makes a flushdraw: the two spades.
    expect(reading(app, "flushdraw").value).toBe("25.0%");

    row(app, "flushdraw").click();
    app.render();
    streets(app)[0].click();
    app.render();

    const popup = peek(app, "AKs");
    const held = suits(popup);
    // AsKs is the hand that continues; the other three are in the range and
    // greyed, which is the same story the cell tells at a coarser grain.
    expect(held.get("AsKs")!.filtered).toBe(false);
    expect(held.get("AsKs")!.passing).toBe("100.0%");
    for (const name of ["AhKh", "AdKd", "AcKc"]) {
      expect(held.get(name)!.on, name).toBe(true);
      expect(held.get(name)!.filtered, name).toBe(true);
      expect(held.get(name)!.passing, name).toBe("0.0%");
    }

    // One suit of the four left standing, and the cell names it.
    expect(pips(app, "AKs")).toBe("♠");
    expect(drawn(app, "AKs").filtered).toBe(true);
    expect(audit(app).pass).toBeCloseTo(1, 6);
  });

  test("a card on the board takes a suit out of the breakdown", async () => {
    const app = await open();
    type(app, "AKs");
    card(app.board, "Kh");
    card(app.board, "8d");
    card(app.board, "3c");

    // The king of hearts takes one of the four off the table: the range still
    // says four, and three of them can actually be held.
    expect(state().players[state().active].combos).toBe(4);
    expect(state().liveCombos).toBe(3);
    const popup = peek(app, "AKs");
    expect(suits(popup).get("AhKh")!.dealt).toBe(true);
    expect(suits(popup).get("AsKs")!.dealt).toBe(false);

    // Holding all three that remain is holding all of them, so no pips: the
    // cell must not read as narrowed by a card removal it did not choose.
    expect(pips(app, "AKs")).toBe("");

    // Dropping one of the three does read as a choice.
    pin(app, "AKs");
    suitClick(popup, "AsKs");
    expect(pips(app, "AKs")).toBe("♦♣");
    expect(state().liveCombos).toBe(2);
    audit(app);
  });

  test("a hovered statistic lights the share of the cell it is about", async () => {
    const app = await open();
    type(app, "AKs,QJo");
    card(app.board, "Ts");
    card(app.board, "4s");
    card(app.board, "2h");

    // AKs: one of its four is a flushdraw. QJo: none of its twelve are.
    row(app, "flushdraw").dispatchEvent(new window.Event("pointerenter"));
    app.render();
    const suited = cell(app, "AKs");
    expect(suited.classList.contains("lit")).toBe(true);
    // A quarter of the cell, at full strength, rather than the whole of it at a
    // quarter strength: the band is the number.
    expect(glow(suited)).toBeCloseTo(0.25, 6);
    expect(cell(app, "QJo").classList.contains("lit")).toBe(false);

    // The breakdown marks the same hand, at the finer grain.
    const popup = peek(app, "AKs");
    expect(suits(popup).get("AsKs")!.lit).toBe(true);
    expect(suits(popup).get("AhKh")!.lit).toBe(false);

    // A row every combination matches lights the whole cell.
    row(app, "flushdraw").dispatchEvent(new window.Event("pointerleave"));
    row(app, "no made hand").dispatchEvent(new window.Event("pointerenter"));
    app.render();
    expect(glow(cell(app, "QJo"))).toBeCloseTo(1, 6);
  });

  test("the shift offer is made in words, not in a glyph", async () => {
    const app = await open();
    type(app, "AKs");

    // A lone arrow says a key is involved and not which one or what it does.
    const hint = row(app, "flushdraw").querySelector<HTMLElement>(".shift-hint")!;
    expect(hint.textContent).toBe("⇧-click for combos");
    // And it is not a control: it must never eat the click it advertises.
    expect(hint.getAttribute("aria-hidden")).toBe("true");

    // The matrix cell makes no separate offer, because hovering it opens the
    // breakdown and the breakdown says the same thing properly.
    expect(cell(app, "AKs").querySelector(".shift-hint")).toBeNull();
    expect(peek(app, "AKs").querySelector(".suit-popup-hint")!.textContent).toContain("⇧-click");
  });

  test("the breakdown shows the colours a hand is painted", async () => {
    const app = await open();
    type(app, "AKs");
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2d");

    swatch(app, "green").click();
    app.render();
    row(app, "flushdraw").click();
    app.render();

    const popup = peek(app, "AKs");
    // The flushdraw is the spade hand, so that is the one wearing the colour.
    expect(suits(popup).get("AsKs")!.colour).toBe("green");
    expect(suits(popup).get("AhKh")!.colour).toBe("none");
  });

  test("the breakdown answers about the range, not about the deck", async () => {
    const app = await open();
    type(app, "AsKs");
    card(app.board, "Qs");
    card(app.board, "7s");
    card(app.board, "2d");

    swatch(app, "green").click();
    app.render();
    row(app, "flushdraw").click();
    app.render();
    row(app, "flushdraw").dispatchEvent(new window.Event("pointerenter"));
    app.render();

    const popup = peek(app, "AKs");
    const held = suits(popup);
    // The one hand in the range is lit and coloured.
    expect(held.get("AsKs")).toMatchObject({ on: true, lit: true, colour: "green" });
    // The other three would be flushdraws too, and are painted green by the
    // same category - but the range does not hold them, so the breakdown says
    // nothing about them. Lighting them would claim hands that are not there.
    for (const name of ["AhKh", "AdKd", "AcKc"]) {
      expect(held.get(name), name).toMatchObject({ on: false, lit: false, colour: "none" });
    }
  });

  test("a pair opens into a triangle and a suited hand into a row", async () => {
    const app = await open();
    type(app, "QQ,AKs");

    // Six combinations for a pair, laid out on two suit axes: there is no such
    // hand as two queens of spades, so the diagonal is empty.
    const pair = peek(app, "QQ");
    expect(pair.querySelectorAll(".suit-cell:not(.absent)")).toHaveLength(6);
    expect(pair.querySelector(".suit-grid")!.classList.contains("one-row")).toBe(false);
    const names = [...suits(pair).keys()];
    expect(names.every((name) => name[1] !== name[3])).toBe(true);

    // A suited hand has one suit per combination, so it gets one row rather
    // than a grid with twelve empty slots in it.
    const suited = peek(app, "AKs");
    expect(suited.querySelector(".suit-grid")!.classList.contains("one-row")).toBe(true);
    expect(suited.querySelectorAll(".suit-cell:not(.absent)")).toHaveLength(4);
    expect(suited.querySelectorAll(".suit-cell.absent")).toHaveLength(0);
    expect([...suits(suited).keys()].every((name) => name[1] === name[3])).toBe(true);

    // Two cards of different suits need saying which axis is which card, so
    // each header carries a rank. One suit across both cards does not, and
    // naming a card there would claim the suit belongs to that one. The popup
    // is one element reused, so each reading is taken while it is showing.
    const heads = (label: string) =>
      Array.from(peek(app, label).querySelectorAll(".suit-head")).map((node) => node.textContent);
    expect(heads("AKs")).toEqual(["♠", "♥", "♦", "♣"]);
    expect(heads("QQ")).toEqual(["", "Q♠", "Q♥", "Q♦", "Q♣", "Q♠", "Q♥", "Q♦", "Q♣"]);
    expect(heads("AKo")).toEqual(["", "K♠", "K♥", "K♦", "K♣", "A♠", "A♥", "A♦", "A♣"]);
  });

  test("escape closes a pinned breakdown before anything else", async () => {
    const app = await open();
    type(app, "AKs");
    const popup = pin(app, "AKs");
    expect(popup.hidden).toBe(false);

    app.press("Escape");
    app.render();
    expect(app.range.querySelector<HTMLElement>(".suit-popup")!.hidden).toBe(true);
  });

  test("the percentage slider takes a band off the top of the ranking", async () => {
    const app = await open();
    const percent = app.range.querySelector<HTMLInputElement>(".percent")!;

    percent.value = "10";
    percent.dispatchEvent(new window.Event("change", { bubbles: true }));
    app.render();
    const ten = state().players[state().active].percent;
    expect(ten).toBeGreaterThan(8);
    expect(ten).toBeLessThan(12);
    // The strongest hands are the ones in it.
    expect(drawn(app, "AA").on).toBe(true);
    expect(drawn(app, "72o").on).toBe(false);

    percent.value = "40";
    percent.dispatchEvent(new window.Event("change", { bubbles: true }));
    app.render();
    expect(state().players[state().active].percent).toBeGreaterThan(ten * 3);
    expect(drawn(app, "AA").on).toBe(true);
  });

  test("the slider parks on the chart, and one stop moves one cell", async () => {
    const app = await open();
    stack(app, "mtt", "100bb").click();
    app.render();
    chip(app, "mtt", "defend", "UTG").click();
    app.render();
    const chart = state().players[state().active].notation;
    const combos = () => state().players[state().active].combos;
    const held = combos();
    const cut = app.range.querySelector<HTMLInputElement>(".slider-cut")!;
    const top = app.range.querySelector<HTMLInputElement>(".slider-top")!;

    // Parked on the chart's own width, which leaves the blue handle room to go
    // further right - the complaint that a handle already at its stop could not
    // take in a hand the chart folds.
    expect(Number(cut.value)).toBe(0);
    expect(Number(top.value)).toBeGreaterThan(50);
    expect(Number(top.value)).toBeLessThan(100);

    const nudge = (which: HTMLInputElement, to: number) => {
      which.value = String(to);
      which.dispatchEvent(new window.Event("input", { bubbles: true }));
      app.render();
    };

    // One press of an arrow key. The browser moves the handle by some amount of
    // its own; what matters is that it lands on the next cell edge and takes
    // one cell with it, rather than swapping the chart for a percentile band.
    const parked = Number(top.value);
    nudge(top, parked + 1);
    expect(combos()).toBeGreaterThan(held);
    expect(combos() - held).toBeLessThan(25);
    // What it added is a hand the chart folded, and everything the chart had is
    // still there at the weight it had.
    expect(state().players[state().active].notation).not.toBe(chart);

    // Back again, and the chart is back whole - mixed cells and all.
    nudge(top, parked);
    expect(state().players[state().active].notation).toBe(chart);

    // The red handle takes the top off instead, a cell at a time.
    nudge(cut, 1);
    expect(drawn(app, "AA").on).toBe(false);
    expect(held - combos()).toBeLessThan(25);
    // Still the chart the reader chose, marked as edited.
    const lit = app.range.querySelector<HTMLElement>(".seat-chip.active")!;
    expect(lit.textContent).toBe("UTG");
    expect(lit.classList.contains("edited")).toBe(true);

    // The far ends still mean what they mean.
    nudge(cut, 0);
    nudge(top, 100);
    expect(drawn(app, "72o").on).toBe(true);
    nudge(top, 0);
    expect(combos()).toBe(0);

    // And loading a chart again parks on it afresh.
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    expect(Number(cut.value)).toBe(0);
    expect(app.range.querySelector<HTMLElement>(".seat-chip.active")!.classList).not.toContain(
      "edited",
    );
  });

  test("dragging left off a pair of stacked handles pulls the red one out", async () => {
    const app = await open();
    const track = app.range.querySelector<HTMLElement>(".slider-track")!;
    const cut = app.range.querySelector<HTMLInputElement>(".slider-cut")!;
    const top = app.range.querySelector<HTMLInputElement>(".slider-top")!;

    // jsdom has no layout, so the track is measured for the test.
    track.getBoundingClientRect = () => ({ left: 0, width: 211, top: 0, height: 18 }) as DOMRect;

    // Park both handles on the same value: an empty band, nothing selected.
    // Each lands on the nearest cell edge, so they are read back rather than
    // assumed - what matters here is which handle a drag picks up.
    const percent = app.range.querySelector<HTMLInputElement>(".percent")!;
    percent.value = "0";
    percent.dispatchEvent(new window.Event("change", { bubbles: true }));
    top.value = "30";
    top.dispatchEvent(new window.Event("input", { bubbles: true }));
    cut.value = "30";
    cut.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    const stacked = Number(top.value);
    expect(Number(cut.value)).toBe(stacked);
    expect(stacked).toBeGreaterThan(29);
    expect(stacked).toBeLessThan(31);
    expect(state().players[state().active].combos).toBe(0);

    // Press on the stack and pull left. The blue handle cannot go left - the
    // end of the band may not pass its start - so the red one has to come out.
    const at = (value: number) => 5.5 + (value / 100) * 200;
    track.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, clientX: at(30) }));
    track.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: at(12) }));
    app.render();
    const pulled = Number(cut.value);
    expect(pulled).toBeGreaterThan(11);
    expect(pulled).toBeLessThan(13);
    expect(Number(top.value)).toBe(stacked);

    // Which is a real band now, off the top of the ranking.
    const band = state().players[state().active].percent;
    expect(band).toBeGreaterThan(15);
    expect(band).toBeLessThan(20);
    expect(drawn(app, "AA").on).toBe(false);

    // The gesture stays with the handle it picked: dragging back past the other
    // handle must not hand the drag over mid-pull.
    track.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: at(44) }));
    app.render();
    expect(Number(top.value)).toBe(stacked);
    expect(Number(cut.value)).toBe(stacked);
    track.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: at(44) }));

    // And pulling right off a stack takes the blue one instead.
    track.dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true, clientX: at(30) }));
    track.dispatchEvent(new window.MouseEvent("pointermove", { bubbles: true, clientX: at(65) }));
    app.render();
    expect(Number(top.value)).toBeGreaterThan(64);
    expect(Number(top.value)).toBeLessThan(66);
    expect(Number(cut.value)).toBe(stacked);
    track.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true, clientX: at(65) }));
  });

  test("the value buttons add the ranges written on them", async () => {
    const app = await open();
    const value = (label: string) => {
      const found = Array.from(
        app.range.querySelectorAll<HTMLButtonElement>(".value-row .quick"),
      ).find((button) => button.textContent === label);
      if (!found) throw new Error(`no ${label} button`);
      return found;
    };

    // Three of them, and they sit on their own line rather than among the
    // buttons that select a shape of the matrix.
    expect(app.range.querySelectorAll(".value-row .quick")).toHaveLength(3);

    type(app, "");
    value("QQ+/AK").click();
    app.render();
    // Three pairs at six, plus both halves of ace-king: 18 + 16.
    expect(state().players[state().active].combos).toBe(34);
    expect(state().players[state().active].notation).toBe("QQ+,AKs,AKo");
    expect(drawn(app, "QQ").count).toBe("6");
    expect(drawn(app, "AKo").count).toBe("12");
    expect(drawn(app, "JJ").on).toBe(false);

    // The buttons add, the way the shape buttons do, so two of them together
    // are the wider of the two rather than the second one alone.
    value("TT+/AQ+").click();
    app.render();
    expect(state().players[state().active].combos).toBe(62);
    expect(state().players[state().active].notation).toBe("TT+,AQs+,AQo+");

    type(app, "");
    value("99+/AJ+/KQ").click();
    app.render();
    // Six pairs, three ace-highs and king-queen: 36 + 48 + 16.
    expect(state().players[state().active].combos).toBe(100);
    expect(drawn(app, "99").on).toBe(true);
    expect(drawn(app, "88").on).toBe(false);
    expect(drawn(app, "KQs").on).toBe(true);
    expect(drawn(app, "KJs").on).toBe(false);
  });
});

describe("hovering the statistics", () => {
  test("lights the matrix and re-reads every other row", async () => {
    const app = await open();
    type(app, "AA,KK,AQs");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Nothing hovered: the panel is about the whole range.
    expect(app.range.querySelectorAll(".cell.lit")).toHaveLength(0);
    expect(reading(app, "overpair").value).toBe("46.2%");

    // Hover the flushdraw: only AhQh has one, and the panel says so.
    row(app, "flushdraw").dispatchEvent(new window.MouseEvent("pointerenter", { bubbles: true }));
    app.render();
    expect(chrome.hovered).not.toBeNull();
    expect(reading(app, "flushdraw").value).toBe("100.0%");
    expect(reading(app, "overpair").value).toBe("0.0%");
    const lit = Array.from(app.range.querySelectorAll<HTMLElement>(".cell.lit"));
    expect(lit.map((element) => element.querySelector(".cell-label")!.textContent)).toEqual([
      "AQs",
    ]);
    // A quarter of that cell is the flushdraw, and the band says so: the glow
    // covers the matching share of the cell rather than tinting the whole of it.
    expect(glow(lit[0])).toBeCloseTo(0.25, 3);

    row(app, "flushdraw").dispatchEvent(new window.MouseEvent("pointerleave", { bubbles: true }));
    app.render();
    expect(chrome.hovered).toBeNull();
    expect(app.range.querySelectorAll(".cell.lit")).toHaveLength(0);
    expect(reading(app, "overpair").value).toBe("46.2%");
  });

  test("absolute against cumulative changes what a rung means", async () => {
    const app = await open();
    type(app, "AA,KK,QQ");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");

    // Exactly this: six aces over fifteen live.
    expect(reading(app, "overpair").value).toBe("40.0%");
    expect(reading(app, "set").value).toBe("20.0%");

    // This or better: an overpair is everything above it too, which here is
    // the three sets plus the six aces.
    const mode = headButtons(app.stats)[0];
    expect(mode.textContent).toBe("absolute");
    mode.click();
    app.render();
    expect(mode.textContent).toBe("cumulative");
    expect(reading(app, "overpair").value).toBe("60.0%");
    expect(reading(app, "set").value).toBe("20.0%");
  });
});

describe("the equity matrix", () => {
  test("names every hand and puts its equity in the corner", async () => {
    const app = await open();
    type(app, "AA,KK,AQs");
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    // Equity is equity against somebody, so the other seat gets a range.
    seats2(app)[1].click();
    app.render();
    type(app, "JJ,TT,AKo");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-matrix").click();
    app.render();

    const cells = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-cell"));
    expect(cells).toHaveLength(169);
    // Laid out and named like the range matrix, so a hand is in the same place
    // under the same name.
    expect(cells[0].querySelector(".eq-name")!.textContent).toBe("AA");
    expect(cells[1].querySelector(".eq-name")!.textContent).toBe("AKs");
    expect(cells[14].querySelector(".eq-name")!.textContent).toBe("KK");

    // Only the hands in the range carry a number, and it is in the corner.
    const filled = cells.filter((element) => element.classList.contains("on"));
    expect(filled.length).toBe(3);
    for (const element of filled) {
      const value = element.querySelector(".eq-value")!;
      expect(value.textContent).toMatch(/^\d+$/);
      expect(Number(value.textContent)).toBeGreaterThanOrEqual(0);
      expect(Number(value.textContent)).toBeLessThanOrEqual(100);
      // The hand and its equity first, then every combination of it with its
      // own, which is where a cell split by the threshold comes from.
      const [first, ...combos] = element.title.split("\n");
      expect(first).toMatch(/: \d+\.\d%$/);
      expect(combos.length).toBeGreaterThan(0);
      for (const line of combos)
        expect(line).toMatch(/^\s+[2-9TJQKA][shdc][2-9TJQKA][shdc] \d+\.\d%$/);
    }
    // A hand not in the range is still named, and says nothing else.
    const bare = cells.find((element) => !element.classList.contains("on"))!;
    expect(bare.querySelector(".eq-name")!.textContent).not.toBe("");
    expect(bare.querySelector(".eq-value")).toBeNull();

    // Aces are ahead of the ace-king in the dead slots; a pair of queens on the
    // board would not be, so the numbers have to differ between cells.
    const values = filled.map((element) => Number(element.querySelector(".eq-value")!.textContent));
    expect(new Set(values).size).toBeGreaterThan(1);
  });

  test("the dice are drawn, not set from a font", async () => {
    const app = await open();
    // A dice character lives in a Unicode block plenty of systems have no font
    // for, and a missing glyph renders as an empty box - so it is an SVG.
    // Dealing lives with the flops: one button for the whole selection at the
    // top, one per row for that row's kind.
    const any = app.flops.querySelector<HTMLElement>(".deal-any")!;
    expect(any.querySelector("svg.die")).not.toBeNull();
    expect(any.querySelectorAll(".die-pip")).toHaveLength(5);
    expect(any.title).toMatch(/Deal a random flop/);

    const deal = app.flops.querySelector<HTMLButtonElement>(".deal-flop")!;
    expect(deal.querySelector("svg.die")).not.toBeNull();
    expect(deal.textContent).toBe("");

    deal.click();
    app.render();
    expect(state().boardCards).toHaveLength(3);

    // And the board panel no longer carries a row of buttons for either of
    // them: clearing is a cross in its heading.
    expect(app.board.querySelector(".board-actions")).toBeNull();
    expect(app.board.querySelector(".panel-head .board-clear")).not.toBeNull();
  });

  test("suits are pips wherever a hand is printed", async () => {
    const app = await open();
    type(app, "AA,KK");
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
    seats[1].click();
    app.render();
    type(app, "AKo");
    seats[0].click();
    app.render();
    tab(app, "eq-graph").click();
    app.render();

    // The table names hands the way the matrix does: rank, then a coloured pip.
    const first = app.output.querySelector<HTMLElement>(".eq-row:not(.eq-head) span:nth-child(2)")!;
    expect(first.textContent).toMatch(
      /^[2-9TJQKA][\u2660\u2665\u2666\u2663][2-9TJQKA][\u2660\u2665\u2666\u2663]$/,
    );
    expect(first.querySelectorAll("i.pip")).toHaveLength(2);
    expect(
      Array.from(first.querySelectorAll("i.pip")).every((pip) => /suit-[cdhs]/.test(pip.className)),
    ).toBe(true);

    // No letter-suit notation anywhere the reader is looking.
    expect(app.output.textContent).not.toMatch(/\b[2-9TJQKA][cdhs][2-9TJQKA][cdhs]\b/);

    // The text box keeps its letters, because that is what gets pasted.
    expect(app.range.querySelector<HTMLTextAreaElement>(".notation")!.value).toMatch(/[A-Z]/);
  });
});

describe("the output views", () => {
  test("each one says what it needs before it will say anything else", async () => {
    const app = await open();
    type(app, "22+");

    // Preflop, with nothing to measure against: every view says so plainly
    // rather than drawing an empty chart.
    for (const [key, wanted] of [
      ["overlap", /Pick a flop/],
      ["eq-matrix", /Needs something to measure against/],
      ["eq-graph", /Needs something to measure against/],
      ["hotness", /flop or a turn so there is a card still to come/],
    ] as const) {
      tab(app, key).click();
      app.render();
      expect(app.output.textContent, key).toMatch(wanted);
    }

    // A flop is enough for the overlap.
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    // The made-against-draws cut needs a hand that is both, so give it one:
    // AhQh is ace high and the nut flushdraw at the same time.
    type(app, "22+,AQs");
    tab(app, "overlap").click();
    app.render();
    expect(app.output.querySelector(".overlap-table")).not.toBeNull();
    // Made hands down the side, draws across the top, and no diagonal to read.
    const columns = Array.from(app.output.querySelectorAll(".overlap-col")).map(
      (element) => element.textContent,
    );
    expect(columns).toContain("flushdraw");
    expect(columns).not.toContain("top pair");

    // A cell of it paints the hands that are both.
    const actionable = app.output.querySelectorAll<HTMLElement>(".overlap-cell.actionable");
    expect(actionable.length).toBeGreaterThan(0);
    headButton(app.stats, "Clear").click();
    app.render();
    app.output.querySelector<HTMLElement>(".overlap-cell.actionable")!.click();
    app.render();
    expect(
      state()
        .groupShares.slice(1)
        .some((share) => share > 0),
    ).toBe(true);
  });
});
