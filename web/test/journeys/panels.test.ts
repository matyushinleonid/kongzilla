// @vitest-environment jsdom
/**
 * Panels that were built apart and have to agree.
 *
 * Each of these works on its own, and each is checked on its own next door.
 * What is checked here is the seam: a switch in one panel and a button in
 * another that were built a day apart and have to mean the same thing. Nearly
 * everything that has gone wrong in this app has gone wrong in a seam.
 */

import { describe, expect, test } from "vitest";

import { chrome, state, statDefs } from "../../src/store";
import {
  useApp,
  card,
  chip,
  clearRange,
  drawn,
  headButton,
  open,
  reading,
  row,
  stack,
  streets,
  swatch,
  tab,
  type,
} from "./driving";

useApp();

describe("the core loop", () => {
  test("range, flop, read, filter, and back again", async () => {
    const app = await open();
    chip(app, "mtt", "open", "UTG").click();
    app.render();
    const opened = state().players[state().active].percent;
    expect(opened).toBeGreaterThan(16);
    expect(opened).toBeLessThan(18);

    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    expect(state().street).toBe("flop");

    // The default grouping is on, and the filters are not.
    expect(reading(app, "top pair").mark).toBe("blue");
    expect(reading(app, "second pair").mark).toBe("none");
    expect(state().filtersEnabled).toBe(false);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(/The filters are OFF/);
    expect(app.range.querySelectorAll(".cell.filtered")).toHaveLength(0);

    // The lamp says off, and the count says what pressing would leave.
    const flop = streets(app)[0];
    expect(flop.querySelector(".lamp")!.classList.contains("on")).toBe(false);
    const wouldPass = Number(flop.textContent!.match(/[\d.]+$/)![0]);
    expect(wouldPass).toBeGreaterThan(0);
    expect(wouldPass).toBeLessThan(state().liveCombos);

    flop.click();
    app.render();
    expect(state().filtersEnabled).toBe(true);
    expect(flop.querySelector(".lamp")!.classList.contains("on")).toBe(true);
    // The button rounds to a tenth, so compare at the precision it prints.
    expect(state().liveCombos * state().passFraction).toBeCloseTo(wouldPass, 1);
    expect(app.range.querySelectorAll(".cell.filtered").length).toBeGreaterThan(0);

    flop.click();
    app.render();
    expect(state().filtersEnabled).toBe(false);
    expect(state().passFraction).toBeCloseTo(1, 9);
    expect(app.range.querySelectorAll(".cell.filtered")).toHaveLength(0);
  });

  test("a live filter follows the marks, and stops when a card lands", async () => {
    const app = await open();
    type(app, "AA,KK,QQ,JJ");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();

    // Overpairs only: aces, queens and jacks are over the king... queens and
    // jacks are not, so this is the six aces.
    row(app, "overpair").click();
    app.render();
    streets(app)[0].click();
    app.render();
    expect(state().liveCombos * state().passFraction).toBeCloseTo(6, 6);

    // Still on the flop, so adding the sets to the marks adds them here too.
    row(app, "set").click();
    app.render();
    expect(state().liveCombos * state().passFraction).toBeCloseTo(9, 6);
    expect(streets(app)[0].textContent).toMatch(/Flop · 9$/);

    // A card lands. What continued on the flop is now a fact about the flop.
    card(app.board, "3s");
    expect(state().street).toBe("turn");
    expect(streets(app)).toHaveLength(2);
    expect(streets(app)[0].textContent).toMatch(/Flop · 9$/);
    headButton(app.stats, "Clear").click();
    app.render();
    // Clearing the marks cannot reach back into the flop's decision.
    expect(streets(app)[0].textContent).toMatch(/Flop · 0$/);
  });

  test("a card landing takes the combinations it blocks out of the count", async () => {
    const app = await open();
    type(app, "AA");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    streets(app)[0].click();
    app.render();
    expect(streets(app)[0].textContent).toMatch(/Flop · 6$/);

    // The ace of spades lands: three of the six pairs of aces used it.
    card(app.board, "As");
    expect(state().street).toBe("turn");
    expect(streets(app)[0].textContent).toMatch(/Flop · 3$/);
    expect(state().liveCombos).toBe(3);
  });
});

describe("painting by hand", () => {
  test("two colours, a pie that adds up, and a mark worth drawing", async () => {
    const app = await open();
    type(app, "AA,KK,QQ");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();

    // Nothing painted: one slice, all of it grey.
    tab(app, "groups").click();
    app.render();
    expect(app.output.querySelectorAll(".pie-key")).toHaveLength(1);
    expect(app.output.querySelector(".pie-key")!.textContent).toMatch(/unpainted/);

    // Blue on the sets, green on the overpairs.
    row(app, "set").click();
    app.render();
    swatch(app, "green").click();
    row(app, "overpair").click();
    app.render();
    expect(reading(app, "set").mark).toBe("blue");
    expect(reading(app, "overpair").mark).toBe("green");
    expect(state().coloursUsed).toBe(2);

    // Three slices now - grey, blue, green - and they add up.
    const keys = Array.from(app.output.querySelectorAll(".pie-key"));
    expect(keys).toHaveLength(3);
    const shares = keys.map((key) => Number(key.textContent!.match(/([\d.]+)%$/)![1]));
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 1);
    // Fifteen live: six aces, three kings, six queens. Blue is the three
    // kings, green the six aces, and the rest is the queens.
    expect(state().liveCombos).toBe(15);
    expect(shares[0]).toBeCloseTo(40, 1);
    expect(shares[1]).toBeCloseTo(20, 1);
    expect(shares[2]).toBeCloseTo(40, 1);

    // Two colours make the mark worth drawing, and it lands on both cells.
    expect(drawn(app, "KK").grouped).toBe(true);
    expect(drawn(app, "AA").grouped).toBe(true);
    expect(drawn(app, "QQ").grouped).toBe(false);

    // Pressing the filter keeps both colours and drops the rest.
    streets(app)[0].click();
    app.render();
    expect(state().liveCombos * state().passFraction).toBeCloseTo(9, 6);
    expect(drawn(app, "QQ").filtered).toBe(true);
    expect(drawn(app, "QQ").passing).toBe("0.0%");
    expect(drawn(app, "AA").filtered).toBe(false);
  });

  test("editing one hand puts a gear up, and putting it back takes it down", async () => {
    const app = await open();
    type(app, "AQs");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();

    row(app, "ace high").click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("blue");

    // Shift-click opens the category's four hands over the matrix.
    row(app, "ace high").dispatchEvent(
      new window.MouseEvent("pointerdown", { bubbles: true, shiftKey: true }),
    );
    app.render();
    const chips = () =>
      Array.from(app.range.querySelectorAll<HTMLButtonElement>(".edit-strip .combo-chip"));
    expect(chips()).toHaveLength(4);
    expect(chips().every((element) => element.classList.contains("paint-blue"))).toBe(true);

    // Out: the category no longer speaks for all of its hands.
    chips()[0].click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("mixed");
    expect(row(app, "ace high").querySelector(".filter-mark")!.textContent).toBe("⚙");
    expect(state().liveCombos).toBe(4);

    // Straight back in: nothing changed, so nothing to warn about.
    chips()[0].click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("blue");

    // Out again, and this time clear the gear by saying what the whole
    // category is - which is what clicking a gear row does.
    chips()[1].click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("mixed");
    row(app, "ace high").click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("blue");
    expect(chips().every((element) => element.classList.contains("paint-blue"))).toBe(true);

    // And clicking it again, now that it is wholly blue, unpaints it.
    row(app, "ace high").click();
    app.render();
    expect(reading(app, "ace high").mark).toBe("none");
  });

  test("Inv gives back exactly what was not painted", async () => {
    const app = await open();
    type(app, "AA,KK,QQ");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    expect(reading(app, "overpair").mark).toBe("blue");
    expect(reading(app, "pp < top card").mark).toBe("none");

    const shares = () => [...state().groupShares];
    const before = shares();
    const total = before.reduce((sum, share) => sum + share, 0);
    expect(before[0]).toBeGreaterThan(0);
    expect(before[1]).toBeGreaterThan(0);

    app.stats.querySelector<HTMLButtonElement>(".palette-action")!.click();
    app.render();

    // The two readings are one range said twice: painted now is unpainted
    // before, to the combination. Adding past the range would mean some hand
    // was on both sides of a division of it, which cannot be.
    const after = shares();
    expect(after[1]).toBeCloseTo(before[0], 6);
    expect(after[0]).toBeCloseTo(before[1], 6);
    expect(after.reduce((sum, share) => sum + share, 0)).toBeCloseTo(total, 6);
    // The pie says the same thing, because it is the same numbers drawn.
    const pie = Array.from(app.output.querySelectorAll(".pie-key")).map((key) =>
      Number(key.textContent!.match(/([\d.]+)%/)![1]),
    );
    expect(pie.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 1);

    // A category painted whole comes out bare, and one that was bare comes out
    // painted where nothing else claims its hands.
    expect(reading(app, "overpair").mark).toBe("none");
    expect(reading(app, "pp < top card").mark).toBe("blue");

    // And twice over is where it started.
    app.stats.querySelector<HTMLButtonElement>(".palette-action")!.click();
    app.render();
    expect(shares()[1]).toBeCloseTo(before[1], 6);
    expect(reading(app, "overpair").mark).toBe("blue");
  });

  test("a colour picked over whole is a colour, not a gear", async () => {
    const app = await open();
    type(app, "KK");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "set").click();
    app.render();
    expect(reading(app, "set").mark).toBe("blue");

    // Take every one of the three live kings out by hand. The category has been
    // picked over, but picked over whole - so it is still of one mind, and a
    // gear would be claiming a disagreement that is not there.
    row(app, "set").dispatchEvent(
      new window.MouseEvent("pointerdown", { bubbles: true, shiftKey: true }),
    );
    app.render();
    // The strip is rebuilt on every render, so it is read again each time.
    const chips = () =>
      Array.from(app.range.querySelectorAll<HTMLButtonElement>(".edit-strip .combo-chip"));
    expect(chips()).toHaveLength(3);

    for (let at = 0; at < 3; at += 1) {
      chips()[at].click();
      app.render();
    }
    expect(reading(app, "set").mark).not.toBe("mixed");

    // Put one back, and now they genuinely disagree.
    chips()[0].click();
    app.render();
    expect(reading(app, "set").mark).toBe("mixed");
  });
});

describe("the equity slider", () => {
  test("paints the top of the range, and the cross puts back what was there", async () => {
    const app = await open();
    type(app, "AA,KK,QQ,JJ,TT");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "overpair").click();
    app.render();
    expect(reading(app, "overpair").mark).toBe("blue");

    const slider = app.stats.querySelector<HTMLInputElement>(".share-slider.slice-to")!;
    slider.value = "40";
    slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();

    // It paints; it does not narrow.
    expect(chrome.cut).not.toBeNull();
    expect(state().filtersEnabled).toBe(false);
    expect(state().passFraction).toBeCloseTo(1, 9);
    expect(app.stats.querySelector(".share-value")!.textContent).toMatch(/top \d+%\s·\s\d+%\+ eq/);
    // Cutting across the categories is what a gear is for.
    expect(statDefs.some((definition) => reading(app, definition.label).mark === "mixed")).toBe(
      true,
    );

    // And the cross restores exactly what was painted before it ran.
    app.stats.querySelector<HTMLButtonElement>(".cut-clear")!.click();
    app.render();
    expect(chrome.cut).toBeNull();
    expect(reading(app, "overpair").mark).toBe("blue");
    expect(reading(app, "set").mark).toBe("none");
    for (const definition of statDefs) {
      expect(reading(app, definition.label).mark, definition.label).not.toBe("mixed");
    }
  });
});

describe("equity between two seats", () => {
  test("fills both ranges, reads the graph, and the columns agree", async () => {
    const app = await open();
    type(app, "AA");
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
    seats[1].click();
    app.render();
    type(app, "KK");
    seats[0].click();
    app.render();
    card(app.board, "7h");
    card(app.board, "5d");
    card(app.board, "2c");

    // Aces against kings on a blank board: a long way ahead, and not certain.
    const equity = state().equity!.players[0].equity;
    // Kings need a king, and there are two of them left.
    expect(equity).toBeGreaterThan(0.9);
    expect(equity).toBeLessThan(0.99);
    expect(state().equity!.exact).toBe(true);

    tab(app, "eq-graph").click();
    app.render();
    // Both distributions, drawn.
    expect(app.output.querySelectorAll(".eq-graph .curve")).toHaveLength(2);
    expect(app.output.querySelector(".eq-graph .curve.seat-curve-1")).not.toBeNull();

    // And the table under it: six pairs of aces, each with win and tie.
    const rows = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-row:not(.eq-head)"));
    expect(rows).toHaveLength(6);
    for (const line of rows) {
      const [got, win, tie] = [2, 3, 4].map((index) => Number(line.children[index].textContent));
      expect(got).toBeCloseTo(win + tie / 2, 2);
      expect(win).toBeGreaterThan(70);
    }
  });

  test("one hand against a range, and hotness ranks every card to come", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    // A range in the seats and a hand dealt against it.
    type(app, "22+");
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "As");
    card(app.strip, "Ks");
    app.render();
    // Dealing leaves the reader on their range; the hand is read by going to it.
    expect(state().players[state().players.length - 1].hand).toBe("AsKs");
    Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat")).at(-1)!.click();
    app.render();
    expect(state().hand).toBe("AsKs");

    // Top pair, top kicker against every pocket pair: comfortably ahead. The
    // report lists the seats in seat order, so the hand is read by its seat
    // rather than by assuming it comes first.
    const mine = state().equitySeats.indexOf(state().active);
    expect(state().equity!.players[mine].equity).toBeGreaterThan(0.5);

    tab(app, "hotness").click();
    app.render();
    // The whole deck laid out, with the five gone cards left blank.
    const cards = Array.from(app.output.querySelectorAll(".hot-card"));
    expect(cards).toHaveLength(52);
    expect(cards.filter((element) => !element.classList.contains("gone"))).toHaveLength(47);

    // The list under it, best first, and every card accounted for.
    const listed = Array.from(app.output.querySelectorAll<HTMLElement>(".hot-row"));
    expect(listed).toHaveLength(47);
    const values = listed.map((line) =>
      Number(line.lastElementChild!.textContent!.replace("%", "")),
    );
    expect(values).toEqual([...values].sort((a, b) => b - a));
    expect(app.output.textContent).toMatch(/\d+ cards increase equity, \d+ decrease it/);
  });
});

describe("the library", () => {
  test("walks the depths and the games, and the light follows", async () => {
    const app = await open();

    // A hundred blinds on the button: wide.
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    const deep = state().players[state().active].percent;
    expect(deep).toBeGreaterThan(50);

    // Twenty blinds, big blind against an under-the-gun raise: wider still,
    // because it is cheap to call.
    stack(app, "mtt", "20bb").click();
    app.render();
    chip(app, "mtt", "defend", "UTG").click();
    app.render();
    expect(state().players[state().active].percent).toBeGreaterThan(deep);

    // And the raked cash game, where the same seat opens tighter.
    stack(app, "cash", "NL25").click();
    app.render();
    chip(app, "cash", "open", "BTN").click();
    app.render();
    const raked = state().players[state().active].percent;
    expect(raked).toBeLessThan(deep);
    expect(chip(app, "cash", "open", "BTN").classList.contains("active")).toBe(true);

    // The same game without the rake, which is the one thing that separates the
    // two chips: paying rake on every pot is a reason to play fewer of them, so
    // the rakeless button opens wider than the raked one.
    stack(app, "cash", "cEV").click();
    app.render();
    chip(app, "cash", "open", "BTN").click();
    app.render();
    expect(state().players[state().active].percent).toBeGreaterThan(raked);

    // Rakeless six-max is also shallow enough for the small blind to limp, so
    // the big blind has an isolate the raked set has no chart for.
    expect(chip(app, "cash", "defend", "SB limp")).toBeDefined();

    // Editing the range by hand does not put the light out - the reader is
    // still in that spot - but it goes dashed, and the switch that says how
    // charts arrive goes away with the chart it was about.
    const lit = () => app.range.querySelector<HTMLElement>(".seat-chip.active")!;
    expect(lit().classList.contains("edited")).toBe(false);
    expect(app.range.querySelector<HTMLElement>(".library-trim")!.hidden).toBe(false);
    type(app, "22+");
    expect(lit(), "the chart is still the spot the reader chose").toBeDefined();
    expect(lit().classList.contains("edited")).toBe(true);
    expect(app.range.querySelector<HTMLElement>(".stack-chip.active")!.classList).toContain(
      "edited",
    );
    expect(app.range.querySelector<HTMLElement>(".library-trim")!.hidden).toBe(true);

    // Clearing is starting again rather than editing, so the light does go out.
    clearRange(app);
    expect(app.range.querySelectorAll(".seat-chip.active")).toHaveLength(0);
  });

  test("clearing the marks does not leave the next range with no opinion", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    expect(reading(app, "top pair").mark).toBe("blue");

    headButton(app.stats, "Clear").click();
    app.render();
    expect(reading(app, "top pair").mark).toBe("none");

    // A different range is a different question, so the default comes back
    // rather than leaving a range the panel says nothing about.
    stack(app, "cash", "NL25").click();
    app.render();
    chip(app, "cash", "open", "BTN").click();
    app.render();
    expect(reading(app, "top pair").mark).toBe("blue");
    expect(app.output.querySelectorAll(".pie-key").length).toBeGreaterThan(1);
  });
});

describe("the flops panel", () => {
  test("deals a flop of the kind asked for, and says which kind it was", async () => {
    const app = await open();
    const flopRow = (label: string) =>
      Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
        (candidate) => candidate.querySelector(".flop-label")?.textContent === label,
      )!;

    flopRow("Monotone").querySelector<HTMLButtonElement>(".deal-flop")!.click();
    app.render();
    let cards = state().boardCards;
    expect(cards).toHaveLength(3);
    expect(new Set(cards.map((name) => name[1])).size).toBe(1);
    expect(flopRow("Monotone").classList.contains("current")).toBe(true);

    flopRow("Trips").querySelector<HTMLButtonElement>(".deal-flop")!.click();
    app.render();
    cards = state().boardCards;
    expect(new Set(cards.map((name) => name[0])).size).toBe(1);
    expect(flopRow("Trips").classList.contains("current")).toBe(true);
    expect(flopRow("Monotone").classList.contains("current")).toBe(false);

    // Folded away it is a strip, and the summary is still there. It counts all
    // 22,100 whatever is on the table: what is being asked is how often a kind
    // of flop comes, and the one in front of you is one of them. Only your own
    // cards take flops out of the reckoning, because only they are unavailable.
    app.flops.querySelector<HTMLButtonElement>(".fold")!.click();
    app.render();
    expect(app.flops.querySelectorAll(".flop-row")).toHaveLength(0);
    expect(app.flops.textContent).toMatch(/22,100 flops/);
  });
});
