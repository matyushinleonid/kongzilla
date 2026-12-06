// @vitest-environment jsdom
/**
 * More than one range in the pot.
 *
 * Two seats, then a table of them: who is being measured against whom, whose
 * filter is whose, and whether the numbers on screen still agree with each
 * other once there are several ranges for them to disagree about.
 */

import { describe, expect, test } from "vitest";

import { mutate, restore, snapshot, state } from "../../src/store";
import {
  type App,
  useApp,
  audit,
  card,
  clearRange,
  drawn,
  headButton,
  open,
  reading,
  row,
  seats2,
  streets,
  swatch,
  tab,
  type,
} from "./driving";

useApp();

describe("two seats and their filters", () => {
  test("a filter belongs to the seat that set it, whichever one is selected", async () => {
    const app = await open();
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));

    // Seat A: four pairs, narrowed to the sets by a flop filter.
    type(app, "AA,KK,77,22");
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "set").click();
    app.render();
    streets(app)[0].click();
    app.render();
    // Sevens and deuces make a set; the board took one of each.
    expect(state().liveCombos * state().passFraction).toBeCloseTo(6, 6);
    const narrowedA = state().effectiveNotation;

    // Seat B: something to measure against.
    seats[1].click();
    app.render();
    type(app, "AKo");

    // Looking from B, A has to be the six sets and not the twenty-two pairs -
    // the filter is A's, and A still has it.
    tab(app, "eq-graph").click();
    app.render();
    const theirs = app.output.querySelectorAll<HTMLElement>(".eq-graph .curve").length;
    expect(theirs).toBe(2);
    const rows = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-row:not(.eq-head)"));
    // B's own hands are on the table: twelve of AKo, less the ones the board
    // blocks, which is none of them here.
    expect(rows).toHaveLength(12);

    // And the equity is of A's continuing range, not of A as written. Sets
    // against ace-king is a rout; the whole range would not be.
    const againstSets = state().equity!.players[1].equity;
    seats[0].click();
    app.render();
    expect(state().effectiveNotation).toBe(narrowedA);
    streets(app)[0].click();
    app.render();
    seats[1].click();
    app.render();
    const againstAll = state().equity!.players[1].equity;
    expect(againstAll).toBeGreaterThan(againstSets);
  });

  test("each seat keeps its colour wherever it is drawn", async () => {
    const app = await open();
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
    type(app, "AA");
    seats[1].click();
    app.render();
    type(app, "KK");
    seats[0].click();
    app.render();
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    tab(app, "eq-graph").click();
    app.render();

    // The strip says A is the accent and B is the warning colour.
    expect(seats[0].querySelector(".seat-bar")!.classList.contains("seat-1")).toBe(false);
    expect(seats[1].querySelector(".seat-bar")!.classList.contains("seat-1")).toBe(true);

    // The graph has to agree, and go on agreeing when the selection changes.
    // Whichever seat is selected draws solid and the other dashed, so a stretch
    // where the two curves agree still reads as two lines rather than as one
    // that changes colour half way.
    const curves = () =>
      Array.from(app.output.querySelectorAll<SVGElement>(".eq-graph .curve")).map((element) =>
        element.getAttribute("class")!,
      );
    const seatOf = (className: string) => className.match(/seat-curve-\d/)![0];
    const dashed = () =>
      curves()
        .filter((name) => name.includes("curve-versus"))
        .map(seatOf);
    expect(curves().map(seatOf).sort()).toEqual(["seat-curve-0", "seat-curve-1"]);
    expect(dashed()).toEqual(["seat-curve-1"]);
    const keys = () =>
      Array.from(app.output.querySelectorAll(".eq-key")).map((element) => element.className);
    expect(keys()).toContain("eq-key key-seat-0");
    expect(keys()).toContain("eq-key key-seat-1");

    seats[1].click();
    app.render();
    expect(curves().map(seatOf).sort()).toEqual(["seat-curve-0", "seat-curve-1"]);
    // The colours stay with their seats; only which one is dashed follows the
    // selection, because the dash says "the other one" and not "seat B".
    expect(dashed()).toEqual(["seat-curve-0"]);
    expect(keys()).toContain("eq-key key-seat-0");
    expect(keys()).toContain("eq-key key-seat-1");
  });
});

describe("more than two ranges in the pot", () => {
  const seats = (app: App) => Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));

  test("a third range takes equity from the first two", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");

    type(app, "AhAs");
    seats(app)[1].click();
    app.render();
    type(app, "QhQs");
    app.render();

    // Two seats: the readout is one pot between them, exactly enumerated.
    const heads = state().equity!;
    expect(heads.exact).toBe(true);
    expect(state().equitySeats).toEqual([0, 1]);
    expect(heads.players[0].equity).toBeGreaterThan(0.85);

    // A third seat arrives empty, so it is not in the pot yet.
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    expect(seats(app)).toHaveLength(3);
    expect(state().players[2].name).toBe("Range C");
    expect(state().equitySeats).toEqual([0, 1]);

    // Fill it, and the pot is three-way: sampled, and still one whole pot.
    seats(app)[2].click();
    app.render();
    type(app, "7h6h");
    app.render();
    const three = state().equity!;
    expect(state().equitySeats).toEqual([0, 1, 2]);
    expect(three.exact).toBe(false);
    expect(three.players).toHaveLength(3);
    const total = three.players.reduce((sum, player) => sum + player.equity, 0);
    expect(total, "one pot, however many are in it").toBeCloseTo(1, 6);
    // The favourite gives up share to the newcomer.
    expect(three.players[0].equity).toBeLessThan(heads.players[0].equity);
    // The other two do not both have to: a third player takes two cards out of
    // the deck, which thins the run-outs and can make somebody's outs *more*
    // likely. Here the queens gain a little, because the sevens are not among
    // the cards they were waiting for.

    // Every seat shows its own share on its badge.
    const badges = Array.from(app.strip.querySelectorAll(".seat-badge")).map(
      (badge) => badge.textContent,
    );
    expect(badges.every((text) => text!.endsWith("%"))).toBe(true);

    // The cross on a seat drops it, and the letters close the gap.
    seats(app)[1].querySelector<HTMLButtonElement>(".seat-drop")!.click();
    app.render();
    expect(seats(app)).toHaveLength(2);
    expect(state().players.map((player) => player.name)).toEqual(["Range A", "Range B"]);
    // What was C is now B, and it kept its hand.
    expect(state().players[1].notation).toBe("7h6h");
  });

  test("two seats is the floor, six the ceiling", async () => {
    const app = await open();
    const add = () => app.strip.querySelector<HTMLButtonElement>(".seat-add");

    for (let at = 2; at < state().maxSeats; at += 1) {
      add()!.click();
      app.render();
    }
    expect(seats(app)).toHaveLength(state().maxSeats);
    // Full: the button goes rather than sitting there doing nothing.
    expect(add()).toBeNull();

    // And the last two cannot be dropped: at two seats the cross goes away
    // rather than sitting there refusing to work.
    const drop = (at: number) => seats(app)[at].querySelector<HTMLButtonElement>(".seat-drop")!;
    while (state().players.length > 2) {
      drop(state().players.length - 1).click();
      app.render();
    }
    expect(seats(app)).toHaveLength(2);
    expect(drop(0).hidden).toBe(true);
    expect(drop(1).hidden).toBe(true);
  });
});

describe("a table of three, used", () => {
  const drop = (app: App, at: number) =>
    seats2(app)[at].querySelector<HTMLButtonElement>(".seat-drop")!;

  /** Three seats on a flop, filled and selected back to A. */
  async function table(): Promise<App> {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AA,KK");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ,JJ");
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    seats2(app)[2].click();
    app.render();
    type(app, "76s,65s");
    seats2(app)[0].click();
    app.render();
    return app;
  }

  test("the readout names every seat in the pot and says how it knows", async () => {
    const app = await table();

    // Three seats, three lines, each in its seat's colour, and the pot whole.
    expect(app.strip.querySelector(".equity-who")!.textContent).toBe("3-way");
    const lines = Array.from(app.strip.querySelectorAll<HTMLElement>(".equity-line"));
    expect(lines).toHaveLength(3);
    expect(lines.map((line) => line.textContent!.split(":")[0])).toEqual([
      "Range A",
      "Range B",
      "Range C",
    ]);
    expect(lines.map((line) => line.style.getPropertyValue("--seat"))).toEqual([
      "var(--seat-0)",
      "var(--seat-1)",
      "var(--seat-2)",
    ]);
    const shares = state().equity!.players.map((player) => player.equity);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1, 6);

    // Three players cannot be enumerated, and the panel says so rather than
    // letting a sampled number pass for an exact one.
    expect(state().equity!.exact).toBe(false);
    expect(app.strip.querySelector(".equity-panel .hint")!.textContent).toMatch(/^sampled · /);

    // Two players can be, and it changes back when one leaves.
    drop(app, 2).click();
    app.render();
    expect(state().equity!.exact).toBe(true);
    expect(app.strip.querySelector(".equity-panel .hint")!.textContent).toMatch(/^exact · /);
  });

  test("a seat its own filter has emptied is not in the pot", async () => {
    const app = await table();

    // Seat C keeps only its flushdraws, and it has none on this board.
    seats2(app)[2].click();
    app.render();
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "flushdraw").click();
    app.render();
    expect(streets(app)[0].textContent).toMatch(/0$/);
    streets(app)[0].click();
    app.render();

    // With nothing left to be dealt, that seat has no hands in the pot - so the
    // pot is between the two that do, and exactly countable again.
    expect(state().equitySeats).toEqual([0, 1]);
    expect(state().equity!.exact).toBe(true);
    expect(app.strip.querySelector(".equity-who")!.textContent).toBe("Range A vs Range B");
    // And the emptied seat's badge says its name rather than a share of nothing.
    const badges = Array.from(app.strip.querySelectorAll(".seat-badge")).map(
      (badge) => badge.textContent,
    );
    expect(badges[2]).toBe("Range C");
  });

  test("dropping the seat you are looking at lands somewhere sensible", async () => {
    const app = await table();
    seats2(app)[2].click();
    app.render();
    expect(state().active).toBe(2);

    // Drop the one you are on: the selection has to go somewhere, and the
    // ranges left have to be the ones that were not dropped.
    drop(app, 2).click();
    app.render();
    expect(state().players).toHaveLength(2);
    expect(state().active).toBeLessThan(2);
    expect(state().players.map((player) => player.notation)).toEqual(["KK+", "JJ-QQ"]);
    expect(state().equitySeats).toEqual([0, 1]);
  });

  test("dropping the seat a setting points at leaves the setting somewhere real", async () => {
    const app = await table();

    // Point the equity views at C and the statistics column at B.
    tab(app, "eq-graph").click();
    app.render();
    const versus = app.output.querySelector<HTMLButtonElement>(".versus-output")!;
    versus.click();
    app.render();
    versus.click();
    app.render();
    expect(state().versusSeat).toBe(2);
    app.stats.querySelector<HTMLButtonElement>(".versus-button:not(.versus-output)")!.click();
    app.render();
    expect(state().compareSeat).toBe(1);

    // Now take C away. The setting cannot keep pointing at a seat that is not
    // there, and it must not point at a seat that is somebody else now either.
    drop(app, 2).click();
    app.render();
    expect(state().players).toHaveLength(2);
    expect(state().versusSeat).toBe(1);
    expect(app.output.querySelector<HTMLButtonElement>(".versus-output")!.textContent).toBe("vs B");
    // The statistics column still has a real seat to be about.
    expect(state().compareSeat).toBe(1);
    expect(row(app, "overpair").querySelector<HTMLElement>(".stat-versus")!.hidden).toBe(false);
  });

  test("each of three seats keeps its own filter", async () => {
    const app = await table();

    // A keeps only its sets; C keeps everything.
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "set").click();
    app.render();
    streets(app)[0].click();
    app.render();
    const aPass = state().passFraction;
    expect(aPass).toBeLessThan(1);

    // Switching seats shows that seat's filters, not the one set on A.
    seats2(app)[2].click();
    app.render();
    expect(state().filtersEnabled).toBe(false);
    expect(state().passFraction).toBe(1);

    // And back to A, its filter is where it was left.
    seats2(app)[0].click();
    app.render();
    expect(state().filtersEnabled).toBe(true);
    expect(state().passFraction).toBeCloseTo(aPass, 6);
  });

  test("a link carries the whole table, not just the first two seats", async () => {
    const app = await table();
    tab(app, "eq-graph").click();
    app.render();
    app.output.querySelector<HTMLButtonElement>(".versus-output")!.click();
    app.render();

    const before = {
      names: state().players.map((player) => player.name),
      notations: state().players.map((player) => player.notation),
      active: state().active,
      versus: state().versusSeat,
      seats: [...state().equitySeats],
    };
    expect(before.notations).toHaveLength(3);
    expect(before.versus).toBe(1);

    const packed = snapshot();
    restore(packed);
    app.render();

    expect(state().players.map((player) => player.name)).toEqual(before.names);
    expect(state().players.map((player) => player.notation)).toEqual(before.notations);
    expect(state().active).toBe(before.active);
    expect(state().versusSeat).toBe(before.versus);
    expect(state().equitySeats).toEqual(before.seats);
    expect(seats2(app)).toHaveLength(3);
  });

  test("dead cards take cards out of the deck and leave the pot alone", async () => {
    const app = await table();
    const before = state().liveCombos;
    const seatsBefore = [...state().equitySeats];

    // Two of them used to be read as "my hand" and collapse a three-way pot to
    // a hand against one range. They do not: the seats say what is measured,
    // and these cards say only that nobody at the table can hold them.
    card(app.strip, "Ah");
    card(app.strip, "Ad");
    app.render();
    expect(state().hand).toBeNull();
    expect(state().liveCombos).toBeLessThan(before);
    expect(state().equitySeats).toEqual(seatsBefore);
    expect(app.strip.querySelector(".equity-who")!.textContent).toBe("3-way");
  });

  test("a dealt hand is its own kind of seat", async () => {
    const app = await table();

    // Dealt from the dead-card panel, never by typing: the button is the mode,
    // and a click on the grid without it still only thins the deck.
    const deal = app.strip.querySelector<HTMLButtonElement>(".deal-hand")!;
    expect(deal.textContent).toBe("Deal a hand");
    deal.click();
    app.render();
    expect(deal.textContent).toBe("Pick two cards…");
    card(app.strip, "As");
    card(app.strip, "Ks");
    app.render();

    // A fourth seat, named after its cards - and the reader is left where they
    // were. There is nothing to do to a hand, so being moved onto one would
    // mean arriving at a dead panel and clicking back out of it.
    expect(state().players).toHaveLength(4);
    expect(state().players[3].hand).toBe("AsKs");
    expect(state().active).toBe(0);
    expect(state().editable).toBe(true);
    expect(app.range.classList.contains("dealt-hand")).toBe(false);
    expect(deal.textContent).toBe("Deal a hand");

    // It is marked as a hand rather than left to look like a small range.
    expect(seats2(app)[3].classList.contains("is-hand")).toBe(true);
    // And going to it, the panel has nothing to offer.
    seats2(app)[3].click();
    app.render();
    expect(state().editable).toBe(false);
    expect(app.range.classList.contains("dealt-hand")).toBe(true);

    // Its cards are out of the deck for everyone else, which is the whole
    // reason it is not a range.
    expect(state().dealt.sort()).toEqual(["As", "Ks"]);
    seats2(app)[0].click();
    app.render();
    expect(state().effectiveNotation).not.toMatch(/AsKs/);

    // Hotness is about one hand, and now there is one - wherever it is sitting.
    // Dealing no longer moves the reader onto the hand, so a view that made
    // them go to it would be telling somebody who had just dealt one to deal
    // one.
    tab(app, "hotness").click();
    app.render();
    expect(state().active, "still on the range").toBe(0);
    expect(app.output.querySelectorAll(".hot-row").length).toBeGreaterThan(40);

    // And going to the hand asks the same question.
    seats2(app)[3].click();
    app.render();
    expect(app.output.querySelectorAll(".hot-row").length).toBeGreaterThan(40);

    // And it comes apart in one action, whatever the floor on ranges is.
    seats2(app)[3].querySelector<HTMLButtonElement>(".seat-drop")!.click();
    app.render();
    expect(state().players).toHaveLength(3);
    expect(state().dealt).toEqual([]);
  });

  test("typing one combination is still a range", async () => {
    const app = await table();
    type(app, "AhQh");
    app.render();

    // Nobody has seen those cards, so nothing is out of the deck and the seat
    // is still a range: editable, lettered, and counted as one of the two.
    expect(state().players[0].hand).toBeNull();
    expect(state().editable).toBe(true);
    expect(state().dealt).toEqual([]);
    expect(seats2(app)[0].classList.contains("is-hand")).toBe(false);
    expect(app.range.classList.contains("dealt-hand")).toBe(false);
  });

  test("the equity matrix is measured against the seat that was named", async () => {
    const app = await table();
    tab(app, "eq-matrix").click();
    app.render();

    const readFirst = () => {
      const cell = app.output.querySelector<HTMLElement>(".eq-cell .eq-value");
      return Number(cell!.textContent!.replace("%", ""));
    };
    const againstField = readFirst();

    const versus = app.output.querySelector<HTMLButtonElement>(".versus-output")!;
    versus.click();
    app.render();
    expect(state().versusSeat).toBe(1);
    const againstQueens = readFirst();

    versus.click();
    app.render();
    expect(state().versusSeat).toBe(2);
    const againstConnectors = readFirst();

    // Two overpairs below the aces are drawing close to dead. Suited connectors
    // on this board hold a pair of sevens and a straight draw, so they are the
    // harder of the two - and the field, being both, sits between them.
    expect(againstQueens).toBeGreaterThan(againstConnectors);
    expect(againstField).toBeLessThan(againstQueens);
    expect(againstField).toBeGreaterThan(againstConnectors);
  });
});

describe("choosing who to measure against", () => {
  const versus = (app: App) => app.output.querySelector<HTMLButtonElement>(".versus-output")!;

  test("any seat can be named, which is what makes B against C possible", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AhAs");
    seats2(app)[1].click();
    app.render();
    type(app, "QhQs");
    seats2(app)[0].click();
    app.render();

    // With one other range there is nothing to choose: the field is that range,
    // and it says so by name rather than as an anonymous crowd of one.
    expect(state().versusSeat).toBe(1);
    tab(app, "eq-graph").click();
    app.render();
    expect(versus(app).textContent).toBe("vs B");

    // A third range gives the question somewhere to go.
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    seats2(app)[2].click();
    app.render();
    type(app, "7h6h");
    seats2(app)[1].click();
    app.render();

    // Seat B, against the aces and against the sevens, are different questions
    // and both can now be asked without moving any seat anywhere.
    const queens = () => {
      const view = state();
      return view.players[view.active].notation;
    };
    expect(queens()).toBe("QhQs");

    const equityOfQueens = () => {
      tab(app, "eq-graph").click();
      app.render();
      const mine = app.output.querySelector(".eq-key")!.textContent ?? "";
      expect(mine).toMatch(/^Range B · /);
      return Number(mine.match(/([\d.]+)%/)![1]);
    };

    // Against the field to begin with, which is both of them laid over one
    // another - not the three-way pot, which is the readout's question.
    expect(state().versusSeat).toBeNull();
    tab(app, "eq-graph").click();
    app.render();
    expect(versus(app).textContent).toBe("vs all");
    const againstField = equityOfQueens();

    versus(app).click();
    app.render();
    expect(state().versusSeat).toBe(0);
    expect(versus(app).textContent).toBe("vs A");
    const againstAces = equityOfQueens();

    versus(app).click();
    app.render();
    expect(state().versusSeat).toBe(2);
    expect(versus(app).textContent).toBe("vs C");
    const againstSevens = equityOfQueens();

    expect(againstAces).toBeLessThan(20);
    expect(againstSevens).toBeGreaterThan(50);
    expect(againstField).toBeGreaterThan(againstAces);
    expect(againstField).toBeLessThan(againstSevens);

    // And round again to the field.
    versus(app).click();
    app.render();
    expect(state().versusSeat).toBeNull();
  });

  test("the control appears only where it changes what is drawn", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AA");
    seats2(app)[1].click();
    app.render();
    type(app, "KK");
    seats2(app)[0].click();
    app.render();

    // Four views are measured against another range - the two equity ones, the
    // hotness, which asks how the cards to come treat one hand against it, and
    // the pie, whose wedges are drawn strongest hand first. The overlap is
    // about statistics alone, and a control that changed nothing there would
    // teach the reader that it does nothing.
    const showing = (key: string) => {
      tab(app, key).click();
      app.render();
      return !versus(app).hidden;
    };
    expect(showing("eq-matrix")).toBe(true);
    expect(showing("eq-graph")).toBe(true);
    expect(showing("hotness")).toBe(true);
    expect(showing("groups")).toBe(true);
    expect(showing("overlap")).toBe(false);

    // Preflop the two equity views still measure - a pass over the flops works
    // them out - so the control stays with them. Hotness asks how the next card
    // treats a hand, and there is no next card yet.
    mutate((engine) => engine.setBoard(""));
    app.render();
    expect(state().board).toBe("");
    expect(showing("eq-graph")).toBe(true);
    expect(showing("eq-matrix")).toBe(true);
    expect(showing("groups")).toBe(true);
    expect(showing("hotness")).toBe(false);
  });

  test("the graph draws the opponent in that seat's colour", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AhAs");
    seats2(app)[1].click();
    app.render();
    type(app, "QhQs");
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    seats2(app)[2].click();
    app.render();
    type(app, "7h6h");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-graph").click();
    app.render();

    // The field is nobody's range, so it is nobody's colour either.
    const curves = () =>
      Array.from(app.output.querySelectorAll<HTMLElement>(".eq-graph .curve")).map((curve) => ({
        cls: curve.getAttribute("class"),
        seat: curve.style.getPropertyValue("--seat"),
      }));
    expect(curves().some((curve) => curve.cls?.includes("curve-field"))).toBe(true);

    versus(app).click();
    app.render();
    // Named, and now wearing that seat's colour - the same one its tile wears.
    expect(state().versusSeat).toBe(1);
    const named = curves().find((curve) => curve.cls?.includes("seat-curve-1"));
    expect(named?.seat).toBe("var(--seat-1)");
  });
});

describe("a colour that continues part of the time", () => {
  const passSlider = (app: App) => app.stats.querySelector<HTMLInputElement>(".pass-slider")!;
  const passRow = (app: App) => app.stats.querySelector<HTMLElement>(".pass-row")!;

  test("half a colour is half its combinations through the filter", async () => {
    const app = await open();
    type(app, "KK");
    card(app.board, "Qh");
    card(app.board, "7d");
    card(app.board, "2c");

    // Six kings, all of them an overpair, all painted blue by default.
    expect(reading(app, "overpair").mark).toBe("blue");
    expect(streets(app)[0].textContent).toMatch(/6$/);
    expect(passRow(app).hidden).toBe(false);
    expect(passSlider(app).value).toBe("100");
    expect(app.stats.querySelector(".pass-value")!.textContent).toBe("100%");

    // Continue with half of them, and the filter's number halves with it.
    passSlider(app).value = "50";
    passSlider(app).dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    expect(streets(app)[0].textContent).toMatch(/3$/);
    expect(app.stats.querySelector(".pass-value")!.textContent).toBe("50%");
    // The swatch says so too, so the palette carries the whole strategy.
    expect(swatch(app, "blue").dataset.share).toBe("50");
    expect(swatch(app, "blue").classList.contains("partial")).toBe(true);

    // Pressing the filter keeps three of the six.
    streets(app)[0].click();
    app.render();
    const seen = audit(app);
    expect(seen.pass).toBeCloseTo(3, 6);
    // Half of each cell rather than half the cells: the matrix shows it as a
    // cell that is partly filtered rather than as a hand that vanished.
    expect(drawn(app, "KK").on).toBe(true);
    expect(drawn(app, "KK").filtered).toBe(true);
    expect(drawn(app, "KK").passing).toBe("50.0%");

    // All the way down is the same as not painting them at all.
    passSlider(app).value = "0";
    passSlider(app).dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    expect(audit(app).pass).toBeCloseTo(0, 6);
  });

  test("each colour continues at its own rate", async () => {
    const app = await open();
    type(app, "KK,JJ");
    card(app.board, "Qh");
    card(app.board, "7d");
    card(app.board, "2c");

    // Kings are an overpair, jacks sit under the queen. Paint them apart.
    headButton(app.stats, "Clear").click();
    app.render();
    swatch(app, "blue").click();
    app.render();
    row(app, "overpair").click();
    app.render();
    swatch(app, "green").click();
    app.render();
    row(app, "pp < top card").click();
    app.render();
    expect(streets(app)[0].textContent).toMatch(/12$/);

    // A quarter of the green ones: six blue plus a quarter of six green.
    passSlider(app).value = "25";
    passSlider(app).dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    expect(streets(app)[0].textContent).toMatch(/7\.5$/);
    expect(swatch(app, "green").dataset.share).toBe("25");
    expect(swatch(app, "blue").dataset.share).toBe("");

    // Switching the held colour switches which one the slider is about.
    swatch(app, "blue").click();
    app.render();
    expect(passSlider(app).value).toBe("100");
    expect(passRow(app).textContent).toMatch(/blue continues/);

    streets(app)[0].click();
    app.render();
    expect(audit(app).pass).toBeCloseTo(7.5, 6);
  });

  test("the eraser has no share to set", async () => {
    const app = await open();
    type(app, "KK");
    card(app.board, "Qh");
    card(app.board, "7d");
    card(app.board, "2c");
    app.stats.querySelector<HTMLButtonElement>(".swatch.colour-none")!.click();
    app.render();
    // Unpainted hands never continue, so there is nothing to ask about.
    expect(passRow(app).hidden).toBe(true);
  });
});

describe("comparing two ranges", () => {
  const versus = (app: App) => app.stats.querySelector<HTMLButtonElement>(".versus-button")!;
  const column = (app: App, label: string) =>
    row(app, label).querySelector<HTMLElement>(".stat-versus")!;

  test("a second column reads the other range on the same board", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");

    // Seat A: two aces. Seat B: two kings, which is a set on this board.
    type(app, "AhAs,AhAd");
    seats2(app)[1].click();
    app.render();
    type(app, "KsKd");
    seats2(app)[0].click();
    app.render();

    // No comparison to begin with, and the column is not taking up room.
    expect(state().compareSeat).toBeNull();
    expect(versus(app).textContent).toBe("vs —");
    expect(column(app, "overpair").hidden).toBe(true);

    versus(app).click();
    app.render();
    expect(state().compareSeat).toBe(1);
    expect(versus(app).textContent).toBe("vs B");

    // A holds two overpair combinations and no set; B holds one set and no
    // overpair. Read in combinations, both columns are countable by hand.
    app.press("Tab");
    expect(reading(app, "overpair").value).toBe("2");
    expect(column(app, "overpair").textContent).toBe("0");
    expect(reading(app, "set").value).toBe("0");
    expect(column(app, "set").textContent).toBe("1");
    // The other range being ahead on a row is said in weight, not left to be
    // worked out by subtracting.
    expect(column(app, "set").classList.contains("ahead")).toBe(true);
    expect(column(app, "overpair").classList.contains("ahead")).toBe(false);
    app.press("Tab");

    // Pressing again comes back round to no comparison.
    versus(app).click();
    app.render();
    expect(state().compareSeat).toBeNull();
    expect(column(app, "set").hidden).toBe(true);
  });

  test("the second column follows the first into a hovered statistic", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AhAs,KsKd");
    seats2(app)[1].click();
    app.render();
    type(app, "AhAs,KsKd");
    seats2(app)[0].click();
    app.render();
    versus(app).click();
    app.render();

    // Identical ranges, so the two columns say the same thing.
    app.press("Tab");
    expect(column(app, "overpair").textContent).toBe(reading(app, "overpair").value);

    // Hovering restricts the panel to one statistic; the second column has to
    // be restricted the same way or the two stop being comparable.
    row(app, "set").dispatchEvent(new window.Event("pointerenter"));
    app.render();
    expect(reading(app, "overpair").value).toBe("0");
    expect(column(app, "overpair").textContent).toBe("0");
    expect(column(app, "set").textContent).toBe(reading(app, "set").value);
    row(app, "set").dispatchEvent(new window.Event("pointerleave"));
    app.render();
    app.press("Tab");
  });

  test("comparing a seat with itself shows nothing", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AA");
    versus(app).click();
    app.render();
    expect(state().compareSeat).toBe(1);

    // Switching to the seat being compared against leaves nothing to compare:
    // a range against itself is not a comparison, so the column goes.
    seats2(app)[1].click();
    app.render();
    expect(state().compareSeat).toBeNull();
    expect(column(app, "overpair").hidden).toBe(true);
  });
});

describe("two seats side by side", () => {
  test("each keeps its own range, board reading and painting", async () => {
    const app = await open();
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
    expect(seats).toHaveLength(2);

    type(app, "AA");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    expect(reading(app, "overpair").value).toBe("100.0%");

    seats[1].click();
    app.render();
    expect(state().active).toBe(1);
    // A seat nobody has filled in is empty, and the board is shared.
    expect(state().players[1].combos).toBe(0);
    expect(state().board).toBe("Kh 7h 2c");
    type(app, "KK");
    expect(reading(app, "set").value).toBe("100.0%");
    expect(reading(app, "overpair").value).toBe("0.0%");

    // Painting one seat does not paint the other.
    headButton(app.stats, "Clear").click();
    app.render();
    swatch(app, "green").click();
    row(app, "set").click();
    app.render();
    expect(reading(app, "set").mark).toBe("green");

    seats[0].click();
    app.render();
    expect(state().players[state().active].notation).toBe("AA");
    expect(reading(app, "overpair").value).toBe("100.0%");
    expect(reading(app, "set").mark).not.toBe("green");

    // And each thumbnail draws its own range.
    expect(seats[0].querySelectorAll(".thumb-matrix i.on").length).toBeGreaterThan(0);
    expect(seats[1].querySelectorAll(".thumb-matrix i.on").length).toBeGreaterThan(0);
  });
});

describe("the numbers on screen agree with each other", () => {
  test("a small range walked from flop to river, audited at every step", async () => {
    const app = await open();
    // Four pairs and two suited hands: small enough to check by hand, varied
    // enough that the board changes what they are.
    type(app, "AA,KK,77,AQs,54s");
    expect(state().players[state().active].combos).toBe(26);

    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    // The board takes three sevens and one AQs: 26 - 3 - 1 = 22.
    expect(state().liveCombos).toBe(22);
    let seen = audit(app);
    expect(seen.total).toBe(22);
    expect(seen.pass).toBeNull();
    // Aces and kings are both over the queen, so both are overpairs; the
    // sevens are a set, AQs is top pair, and 54s has missed entirely.
    expect(seen.rows.get("overpair")).toBe(12);
    expect(seen.rows.get("set")).toBe(3);
    expect(seen.rows.get("top pair")).toBe(3);
    expect(seen.rows.get("no made hand")).toBe(4);

    // The default grouping is top pair or better plus the flushdraws, and the
    // board is two-tone in spades - so 5s4s comes along and its three offsuit
    // cousins do not. Eighteen made hands and one draw.
    expect(seen.rows.get("flushdraw")).toBe(1);
    streets(app)[0].click();
    app.render();
    seen = audit(app);
    expect(seen.pass).toBe(19);
    expect(seen.streets).toEqual([19]);
    expect(seen.pie).toBeCloseTo(19, 6);

    // The king of hearts lands. It blocks half the kings, so the flop's own
    // number falls with it - and the footer follows. Nineteen less the three
    // pairs of kings that used it.
    card(app.board, "Kh");
    expect(state().street).toBe("turn");
    seen = audit(app);
    expect(seen.streets).toHaveLength(2);
    expect(seen.streets[0]).toBe(16);
    expect(seen.pass).toBe(16);

    // Repaint for the turn and press its filter: the chain reads down.
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "set").click();
    app.render();
    streets(app)[1].click();
    app.render();
    seen = audit(app);
    expect(seen.streets[0]).toBeGreaterThanOrEqual(seen.streets[1]);
    expect(seen.pass).toBe(seen.streets[1]);
    // Only the sets are left, and on a king-high board that is the kings and
    // the sevens: three of each, and the kings lost half to the turn card.
    expect(seen.pass).toBe(6);

    // The river, and a third link in the chain.
    card(app.board, "4d");
    expect(state().street).toBe("river");
    seen = audit(app);
    expect(seen.streets).toHaveLength(3);
    expect(seen.streets[0]).toBeGreaterThanOrEqual(seen.streets[1]);
    expect(seen.streets[1]).toBeGreaterThanOrEqual(seen.streets[2]);
    expect(seen.pass).toBe(seen.streets[1]);

    // Lifting the turn's filter leaves whatever else is on - and Clear took the
    // flop's away earlier, so nothing is, and every panel has to say so.
    streets(app)[1].click();
    app.render();
    seen = audit(app);
    expect(seen.filtersOn).toBe(false);
    expect(seen.pass).toBeNull();
    expect(seen.total).toBe(state().liveCombos);

    // Pressing the flop's again gives the chain one link, and the deepest link
    // is the number the footer reports.
    streets(app)[0].click();
    app.render();
    seen = audit(app);
    expect(seen.filtersOn).toBe(true);
    expect(seen.pass).toBe(seen.streets[0]);
    // Only the sets are painted, and the river took nothing from them.
    expect(seen.pass).toBe(6);
  });

  test("the audit holds through painting, inverting and the equity slider", async () => {
    const app = await open();
    type(app, "22+,AQs+,AJo+");
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    audit(app);

    // Painting by category.
    headButton(app.stats, "Clear").click();
    app.render();
    audit(app);
    row(app, "top pair").click();
    app.render();
    swatch(app, "green").click();
    row(app, "set").click();
    app.render();
    const painted = audit(app);
    expect(painted.pass).toBeNull();
    expect(painted.pie).toBeCloseTo(painted.total, 1);

    // Inverting.
    app.stats.querySelector<HTMLButtonElement>(".palette-action")!.click();
    app.render();
    audit(app);

    // The slider, which cuts across the categories.
    const slider = app.stats.querySelector<HTMLInputElement>(".share-slider.slice-to")!;
    slider.value = "35";
    slider.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    audit(app);

    // And with a filter over the top of all of it.
    streets(app)[0].click();
    app.render();
    const filtered = audit(app);
    expect(filtered.pass).toBeGreaterThan(0);
    expect(filtered.pass).toBeLessThan(filtered.total);

    // Undo the slider and audit again.
    app.stats.querySelector<HTMLButtonElement>(".cut-clear")!.click();
    app.render();
    audit(app);
  });

  test("a fractional range keeps every panel honest about halves", async () => {
    const app = await open();
    // Six aces at full weight, six kings at a quarter: 7.5 combinations.
    type(app, "AA,KK:0.25");
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");
    expect(state().players[state().active].combos).toBeCloseTo(7.5, 6);
    expect(state().liveCombos).toBeCloseTo(7.5, 6);

    const seen = audit(app);
    expect(seen.total).toBeCloseTo(7.5, 1);
    expect(seen.rows.get("overpair")).toBeCloseTo(7.5, 1);
    expect(seen.cells).toBeCloseTo(7.5, 1);
    // Both cells are overpairs here, so the filter keeps all of it.
    streets(app)[0].click();
    app.render();
    const after = audit(app);
    expect(after.pass).toBeCloseTo(7.5, 1);
    expect(app.board.querySelector(".tally")!.textContent).toMatch(/7\.5 combos/);
  });

  test("an empty range says nothing rather than something wrong", async () => {
    const app = await open();
    clearRange(app);
    app.render();
    card(app.board, "Qs");
    card(app.board, "2h");
    card(app.board, "7s");

    expect(state().liveCombos).toBe(0);
    expect(state().passFraction).toBe(0);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(/Total number of combos: 0/);
    expect(app.board.querySelector(".tally")!.textContent).toBe("0 combos, none filtered out yet.");
    // No slice of nothing, and no stray colour in the matrix.
    tab(app, "groups").click();
    app.render();
    expect(app.output.textContent).toMatch(/Nothing in the range to group/);
    expect(app.range.querySelectorAll(".cell.on")).toHaveLength(0);
    // And pressing a filter on an empty range is not an error.
    streets(app)[0].click();
    app.render();
    expect(state().passFraction).toBe(0);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(/pass the filters: 0/);
  });
});

describe("a hand against a hand", () => {
  const drop = (app: App, at: number) =>
    seats2(app)[at].querySelector<HTMLButtonElement>(".seat-drop")!;

  test("the two lettered ranges can be sent away and two dealt hands left in the pot", async () => {
    const app = await open();
    const deal = () => app.strip.querySelector<HTMLButtonElement>(".deal-hand")!;

    deal().click();
    app.render();
    card(app.strip, "Ts");
    card(app.strip, "Td");
    app.render();
    deal().click();
    app.render();
    card(app.strip, "Ac");
    card(app.strip, "Kh");
    app.render();
    expect(state().players.map((player) => player.hand)).toEqual([null, null, "TdTs", "AcKh"]);

    // The cross on a lettered tile works like any other: the pair the app
    // starts with is two seats, not two fixtures, and a reader who has dealt
    // the hands they came to compare wants the empty ranges gone.
    expect(drop(app, 0).hidden).toBe(false);
    drop(app, 1).click();
    app.render();
    drop(app, 0).click();
    app.render();
    expect(state().players.map((player) => player.hand)).toEqual(["TdTs", "AcKh"]);
    // Two seats is the floor, so now the crosses go rather than refusing.
    expect(drop(app, 0).hidden).toBe(true);
    expect(drop(app, 1).hidden).toBe(true);

    // Both hands are still out of the deck, and the pot is the two of them.
    expect([...state().dealt].sort()).toEqual(["Ac", "Kh", "Td", "Ts"]);
    expect(state().equitySeats).toEqual([0, 1]);
    expect(app.strip.querySelector(".equity-who")!.textContent).toBe("T♦T♠ vs A♣K♥");

    // Tens against ace-king offsuit: the number every solver and every chart
    // agrees on is a shade over 57%, and the panel says so.
    const equity = state().equity!;
    expect(equity.players[0].equity).toBeCloseTo(0.573, 2);
    expect(equity.players[1].equity).toBeCloseTo(0.427, 2);

    // Nothing to paint on either seat - a hand is two cards - so the matrix
    // says that rather than offering a grid that does nothing.
    expect(state().editable).toBe(false);
    expect(app.range.classList.contains("dealt-hand")).toBe(true);

    // And the board still runs under them, which is what the pot was for.
    card(app.board, "Th");
    card(app.board, "7d");
    card(app.board, "2c");
    app.render();
    expect(state().equity!.players[0].equity).toBeGreaterThan(0.9);

    // A range can come back, and it comes back as A: the letters are a count
    // of the ranges on the table, not a memory of the ones that were.
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    expect(state().players.map((player) => player.name)).toEqual(["TdTs", "AcKh", "Range A"]);
  });
});
