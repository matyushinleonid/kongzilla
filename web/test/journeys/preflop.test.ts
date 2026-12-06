// @vitest-environment jsdom
/**
 * Before the flop, where the range comes from and what it is worth.
 *
 * The charts a seat opens with, editing one rather than replacing it, and
 * equity worked out over every flop there is rather than over the one on the
 * table. The slowest journeys in the suite, because that last one is a pass
 * over twenty-two thousand boards.
 */

import { describe, expect, test, vi } from "vitest";

import { chrome, state } from "../../src/store";
import {
  type App,
  useApp,
  card,
  cell,
  chip,
  clearRange,
  drawn,
  headButton,
  open,
  reading,
  row,
  seats2,
  stack,
  swatch,
  tab,
  type,
} from "./driving";

useApp();

describe("the range read by what its hands are worth", () => {
  const band = (app: App, key: string) =>
    app.stats.querySelector<HTMLElement>(`.stat-row[data-band="${key}"]`)!;
  const bandRow = (app: App) => app.stats.querySelector<HTMLElement>(".band-row")!;
  const handles = (app: App) =>
    Array.from(app.stats.querySelectorAll<HTMLInputElement>(".band-slider"));
  const painted = () =>
    state()
      .groupShares.slice(1)
      .reduce((sum, share) => sum + share, 0);

  const table = async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "22+, A2s+, K9s+, A8o+, KJo+");
    seats2(app)[1].click();
    app.render();
    type(app, "22+, A2s+, K2s+, Q8s+, J9s+, A2o+, K9o+");
    seats2(app)[0].click();
    app.render();
    headButton(app.stats, "Clear").click();
    app.render();
    return app;
  };

  test("the pass over the flops fills them in where the reader is standing", async () => {
    const app = await open();
    type(app, "22+, A2s+, KTo+");
    seats2(app)[1].click();
    app.render();
    type(app, "88+, ATs+, AQo+");
    seats2(app)[0].click();
    app.render();
    expect(state().board).toBe("");

    // Before the pass there is no per-hand equity, so there is nothing to band.
    const block = app.stats.querySelector<HTMLElement>(".block-bands")!;
    expect(block.hidden).toBe(true);

    const run = Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
      button.textContent?.startsWith("Calculate over"),
    )!;
    run.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();

    // And afterwards they are on screen, without having to leave the seat and
    // come back: the pass changes nothing about the session, so nothing else
    // will happen to prompt a fresh reading.
    expect(block.hidden).toBe(false);
    const shares = ["best", "good", "weak", "trash"].map((key) =>
      Number(band(app, key).querySelector(".stat-value")!.textContent!.replace("%", "")),
    );
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 0);
    app.teardown();
  }, 60000);

  test("four bands, adding up to the whole range", async () => {
    const app = await table();
    const shares = ["best", "good", "weak", "trash"].map((key) =>
      Number(band(app, key).querySelector(".stat-value")!.textContent!.replace("%", "")),
    );
    expect(shares.every((share) => share >= 0)).toBe(true);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(100, 0);
    expect(shares.some((share) => share > 0)).toBe(true);

    // The block says what it is, and goes away when there is nobody to measure
    // against - four rows reading nought is worse than no block.
    expect(app.stats.querySelector<HTMLElement>(".block-bands")!.hidden).toBe(false);
    seats2(app)[1].click();
    app.render();
    type(app, "");
    seats2(app)[0].click();
    app.render();
    expect(app.stats.querySelector<HTMLElement>(".block-bands")!.hidden).toBe(true);
  });

  test("pointing at a band lights the hands it means", async () => {
    const app = await table();
    const lit = () =>
      Array.from(app.range.querySelectorAll<HTMLElement>(".cell.lit")).map(
        (cell) => cell.querySelector(".cell-label")?.textContent ?? "",
      );
    const point = (element: HTMLElement, at: "pointerenter" | "pointerleave") => {
      element.dispatchEvent(new window.MouseEvent(at, { bubbles: true }));
      app.render();
    };

    expect(lit(), "nothing is lit until something is pointed at").toHaveLength(0);

    // A band is not a rung of the ladder, so it cannot be hovered as one: it
    // used to put a statistic index nobody has into the hover, and the matrix
    // looked that up and lit nothing.
    point(band(app, "best"), "pointerenter");
    expect(chrome.hovered, "a band is not a statistic").toBeNull();
    expect(chrome.hoveredBand).toBe("best");
    const best = lit();
    expect(best.length).toBeGreaterThan(0);
    expect(best, "aces are worth the most on any board").toContain("AA");

    // Another band is another set of hands, not the same one again.
    point(band(app, "best"), "pointerleave");
    point(band(app, "trash"), "pointerenter");
    const trash = lit();
    expect(trash.length).toBeGreaterThan(0);
    expect(trash).not.toContain("AA");
    expect(trash).not.toEqual(best);

    // And the ladder still lights what it always did.
    point(band(app, "trash"), "pointerleave");
    expect(lit()).toHaveLength(0);
    point(row(app, "top pair"), "pointerenter");
    expect(lit().length).toBeGreaterThan(0);
    app.teardown();
  }, 30000);

  test("a band paints, and the slider takes a slice of it", async () => {
    const app = await table();
    swatch(app, "blue").click();
    app.render();

    // The whole of it first.
    band(app, "trash").click();
    app.render();
    const all = painted();
    expect(all).toBeGreaterThan(0);

    // Now the best fifth of the same band: fewer hands, and the ones worth
    // most - which is what goes in a betting range.
    headButton(app.stats, "Clear").click();
    app.render();
    expect(bandRow(app).querySelector(".band-value")!.textContent).toBe("all of it");
    const [from, to] = handles(app);
    to.value = "20";
    to.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    expect(bandRow(app).querySelector(".band-value")!.textContent).toBe("top 20%");
    expect(Number(from.value)).toBe(0);

    band(app, "trash").click();
    app.render();
    const slice = painted();
    expect(slice).toBeGreaterThan(0);
    expect(slice).toBeLessThan(all);

    // And the other end of it, for the worst of the good.
    // The far handle first: neither may overtake the other, so moving the near
    // one to eighty while the far one is still at twenty stops it at twenty.
    headButton(app.stats, "Clear").click();
    to.value = "100";
    to.dispatchEvent(new window.Event("input", { bubbles: true }));
    from.value = "80";
    from.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    expect(bandRow(app).querySelector(".band-value")!.textContent).toBe("bottom 20%");
  });

  test("the slice applies to a ladder rung as much as to a band", async () => {
    const app = await table();
    swatch(app, "blue").click();
    app.render();
    row(app, "top pair").click();
    app.render();
    const all = painted();
    expect(all).toBeGreaterThan(0);
    // The whole of a rung is still painted as a rung, so it keeps its marker
    // rather than turning into a gear.
    expect(reading(app, "top pair").mark).toBe("blue");

    headButton(app.stats, "Clear").click();
    const [, to] = handles(app);
    to.value = "25";
    to.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
    row(app, "top pair").click();
    app.render();
    expect(painted()).toBeLessThan(all);
    expect(painted()).toBeGreaterThan(0);
    // Part of a rung is hands rather than a category, so the rung says its own
    // hands disagree - which they do.
    expect(reading(app, "top pair").mark).toBe("mixed");
  });
});

describe("equity before the flop", () => {
  test("the pass over the flops fills in the equity views too", async () => {
    const app = await open();
    type(app, "22+, AQs+, AKo");
    const seats = Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat"));
    seats[1].click();
    app.render();
    type(app, "22+, A2s+, K9s+, A8o+, KJo+");
    seats[0].click();
    app.render();

    // With no board it is not worked out on the way past: a second of sampling
    // on every redraw would make the whole app feel broken. It points at the
    // pass that does work it out rather than offering a button of its own.
    tab(app, "eq-matrix").click();
    app.render();
    expect(app.output.querySelectorAll(".eq-cell")).toHaveLength(0);
    expect(app.output.textContent).toMatch(/comes from the pass over flops/);
    expect(
      Array.from(app.output.querySelectorAll("button")).map((button) => button.textContent),
      "no second button",
    ).not.toContain("Calculate equity with no board");

    // Who it is measured against is chosen here, before a flop as after one.
    const versus = app.output.querySelector<HTMLButtonElement>(".versus-output")!;
    expect(versus.hidden).toBe(false);

    // One pass in the statistics panel, and both answers arrive.
    headButton(app.stats, "Clear");
    const run = Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
      button.textContent?.startsWith("Calculate over"),
    )!;
    run.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();

    const cells = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-cell"));
    expect(cells).toHaveLength(169);
    const equityOf = (hand: string) => {
      const cell = cells.find((element) => element.querySelector(".eq-name")?.textContent === hand);
      return Number(cell?.querySelector(".eq-value")?.textContent?.replace("%", ""));
    };
    expect(equityOf("AA")).toBeGreaterThan(80);
    expect(equityOf("AA")).toBeLessThan(90);
    expect(equityOf("22")).toBeLessThan(equityOf("AA"));

    // The graph has both curves, from the one pass.
    tab(app, "eq-graph").click();
    app.render();
    expect(app.output.querySelectorAll(".eq-graph .curve").length).toBeGreaterThan(1);

    // And the answer is about what it was run on: move a range and it goes,
    // rather than a stale curve staying up.
    tab(app, "eq-matrix").click();
    app.render();
    type(app, "22+, AQs+, AKo, 76s");
    app.render();
    expect(app.output.querySelectorAll(".eq-cell")).toHaveLength(0);
    expect(app.output.textContent).toMatch(/comes from the pass over flops/);
  });
});

describe("what a seat does facing an open", () => {
  // Each game has a row of its own, and only one game is open at a time - so
  // these have to say which, or they answer about the block nobody is in.
  const row = (app: App) => app.range.querySelector<HTMLElement>(".library.open .action-facing")!;
  const opener = (app: App) =>
    app.range.querySelector<HTMLSelectElement>(".library.open .opener-pick")!;
  const chips = (app: App) =>
    Array.from(row(app).querySelectorAll<HTMLButtonElement>(".seat-chip"));
  /** One chip in the row of answers, by the seat on it. */
  const answer = (app: App, label: string) =>
    chips(app).find((element) => element.textContent === label)!;
  /** One action switch, by the action it is for. There is none where the
   *  solver only ever does one thing, so this can come back null. */
  const include = (app: App, which: string) =>
    app.range.querySelector<HTMLButtonElement>(`.include-${which}`);
  const percent = () => state().players[state().active].percent;
  const openMtt = async () => {
    const app = await open();
    stack(app, "mtt", "100bb").click();
    app.render();
    return app;
  };
  const facing = (app: App, seat: string) => {
    opener(app).value = seat;
    opener(app).dispatchEvent(new window.Event("change", { bubbles: true }));
    app.render();
  };

  test("the opener is a dropdown and the chips are everybody who answers it", async () => {
    const app = await openMtt();

    expect(Array.from(opener(app).options).map((o) => o.textContent)).toEqual([
      "vs UTG",
      "vs UTG1",
      "vs LJ",
      "vs HJ",
      "vs CO",
      "vs BTN",
      "vs SB",
    ]);
    // Everybody still to act, in the order they act - the big blind included,
    // whose answers were solved on their own long before the rest of these.
    expect(chips(app).map((element) => element.textContent)).toEqual([
      "UTG1",
      "LJ",
      "HJ",
      "CO",
      "BTN",
      "SB",
      "BB",
    ]);

    // The dropdown lives inside the row of chips, so the row lines up with the
    // others rather than starting under their labels.
    expect(opener(app).parentElement).toBe(row(app));
    expect(row(app).firstElementChild).toBe(opener(app));

    facing(app, "btn");
    expect(chips(app).map((element) => element.textContent)).toEqual(["SB", "BB"]);
  });

  test("a switch per action, and the parts add up to the whole", async () => {
    const app = await openMtt();
    facing(app, "co");
    answer(app, "BTN").click();
    app.render();
    const whole = percent();

    // Facing an open a seat calls some hands and raises others. Both switches
    // are on to begin with, which is the range that arrives on the flop.
    expect(include(app, "call")!.textContent).toBe("☑ include cold calls");
    expect(include(app, "raise")!.textContent).toBe("☑ include 3-bets");
    expect(include(app, "allin"), "nobody shoves a hundred blinds").toBeNull();

    include(app, "call")!.click();
    app.render();
    const raises = percent();
    expect(raises).toBeLessThan(whole);
    expect(drawn(app, "AA").on, "aces always go back in").toBe(true);

    include(app, "call")!.click();
    include(app, "raise")!.click();
    app.render();
    const calls = percent();
    expect(calls).toBeGreaterThan(0);
    expect(calls + raises).toBeCloseTo(whole, 1);
    expect(drawn(app, "AA").on, "so there are none left to call with").toBe(false);

    // Still that spot's chart rather than an edit of one.
    const lit = app.range.querySelector<HTMLElement>(".action-facing .seat-chip.active")!;
    expect(lit.textContent).toBe("BTN");
    expect(lit.classList.contains("edited")).toBe(false);
  });

  test("turning off the last switch turns the other one on", async () => {
    const app = await openMtt();
    facing(app, "co");
    answer(app, "BTN").click();
    app.render();

    // Neither would name nothing at all, and a chip that loads an empty matrix
    // reads as a broken chip.
    include(app, "raise")!.click();
    app.render();
    expect(chrome.actions.raise).toBe(false);
    expect(chrome.actions.call).not.toBe(false);

    include(app, "call")!.click();
    app.render();
    expect(chrome.actions.call).toBe(false);
    expect(chrome.actions.raise).toBe(true);
    expect(percent()).toBeGreaterThan(0);
  });

  test("a chip says what pressing it would load", async () => {
    const app = await openMtt();
    facing(app, "co");
    answer(app, "BTN").click();
    app.render();
    expect(answer(app, "BTN").title).toMatch(/cold calls and 3-bets/);
    const whole = Number(answer(app, "BTN").title.match(/([\d.]+)% of hands/)![1]);
    expect(whole).toBeCloseTo(percent(), 0);

    include(app, "call")!.click();
    app.render();
    expect(answer(app, "BTN").title).toMatch(/— 3-bets/);
    expect(answer(app, "BTN").title).not.toMatch(/cold calls/);
    const raises = Number(answer(app, "BTN").title.match(/([\d.]+)% of hands/)![1]);
    expect(raises).toBeLessThan(whole);
  });

  test("the big blind's own row has three-bets in it too", async () => {
    const app = await openMtt();
    // The shortcut row reaches the same spots the other way round, so the
    // switches belong to it as much as to the row below: a defence is calls
    // and three-bets, and which of those a reader wants is theirs to say.
    chip(app, "mtt", "defend", "BTN").click();
    app.render();
    const defends = percent();
    expect(include(app, "call")).not.toBeNull();
    expect(include(app, "raise")).not.toBeNull();

    include(app, "call")!.click();
    app.render();
    const raises = percent();
    expect(raises).toBeLessThan(defends);
    expect(drawn(app, "AA").on).toBe(true);

    include(app, "call")!.click();
    include(app, "raise")!.click();
    app.render();
    expect(percent() + raises).toBeCloseTo(defends, 1);

    // And the same spot is in both rows, so it is the same chart.
    const fromRow = state().players[state().active].chart;
    facing(app, "btn");
    answer(app, "BB").click();
    app.render();
    expect(state().players[state().active].chart).toBe(fromRow);
  });

  test("shoving is a switch where the solver shoves", async () => {
    const app = await open();
    stack(app, "mtt", "20bb").click();
    app.render();

    // Twenty blinds is where it starts: the small blind limps some of what it
    // plays, raises some and shoves the rest, so all three are switches.
    chip(app, "mtt", "open", "SB").click();
    app.render();
    const whole = percent();
    expect(include(app, "call")!.textContent).toBe("☑ include limps");
    expect(include(app, "raise")!.textContent).toBe("☑ include opens");
    expect(include(app, "allin")!.textContent).toBe("☑ include pushes");

    include(app, "call")!.click();
    include(app, "raise")!.click();
    app.render();
    const shoves = percent();
    expect(shoves).toBeGreaterThan(0);
    expect(shoves).toBeLessThan(whole);
    expect(
      answer(app, "SB") ?? app.range.querySelector(".action-open .seat-chip.active"),
    ).not.toBeNull();
  });

  test("no switches where the solver only ever does one thing", async () => {
    const app = await openMtt();
    // An opening range at a hundred blinds is raises and nothing else, so
    // there is no choice to offer - and a switch that can never come off is a
    // switch that does nothing.
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    expect(include(app, "raise")).toBeNull();
    expect(app.range.querySelector<HTMLElement>(".trim-chip")!.hidden).toBe(false);

    // Painting over the range takes the whole row away, switches and all.
    facing(app, "co");
    answer(app, "BTN").click();
    app.render();
    expect(include(app, "call")).not.toBeNull();
    type(app, "22+");
    expect(app.range.querySelector<HTMLElement>(".library-trim")!.hidden).toBe(true);
  });

  test("every depth that has been solved for it shows the row", async () => {
    const app = await open();
    const seats = () => chips(app).map((element) => element.textContent);

    // Every tournament depth is solved for what each seat does facing an open.
    for (const depth of ["100bb", "80bb", "60bb", "40bb", "20bb"]) {
      stack(app, "mtt", depth).click();
      app.render();
      expect(row(app).hidden, `${depth} should have the row`).toBe(false);
      facing(app, "co");
      expect(seats(), `${depth} answers a CO open`).toEqual(["BTN", "SB", "BB"]);
      answer(app, "BTN").click();
      app.render();
      expect(state().players[state().active].chart).toBe(`mtt-${depth}-defend-btn-vs-co`);
      expect(percent()).toBeGreaterThan(0);
    }

    // The cash games are six-handed, so the same row is shorter: no UTG1 and
    // no LJ to answer with.
    stack(app, "cash", "NL25").click();
    app.render();
    expect(row(app).hidden).toBe(false);
    facing(app, "utg");
    expect(seats()).toEqual(["HJ", "CO", "BTN", "SB", "BB"]);
    answer(app, "BTN").click();
    app.render();
    expect(state().players[state().active].chart).toBe("cash-nl25-defend-btn-vs-utg");
  });

  test("the row says what it is facing", async () => {
    const app = await openMtt();
    const labels = Array.from(
      app.range.querySelectorAll<HTMLElement>(".library-mtt .action-label"),
    ).map((element) => element.textContent);
    expect(labels).toEqual(["Open", "BB vs", "Facing open"]);
  });
});

describe("editing a chart rather than replacing it", () => {
  const cutHandle = (app: App) => app.range.querySelector<HTMLInputElement>(".slider-cut")!;
  const topHandle = (app: App) => app.range.querySelector<HTMLInputElement>(".slider-top")!;
  const nudge = (app: App, which: HTMLInputElement, to: number) => {
    which.value = String(to);
    which.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
  };
  const combos = () => state().players[state().active].combos;

  test("a nudge of the slider moves one cell, not a hundred hands", async () => {
    const app = await open();
    stack(app, "mtt", "100bb").click();
    app.render();
    chip(app, "mtt", "defend", "UTG").click();
    app.render();
    const chart = state().players[state().active].notation;
    const held = combos();
    const parked = Number(topHandle(app).value);

    // Parked on the chart's own width. Both handles have somewhere to go, and
    // going there moves about a matrix cell - the slider cuts an ordering the
    // chart defines, not a percentile band of the ranking.
    expect(Number(cutHandle(app).value)).toBe(0);
    expect(parked).toBeGreaterThan(50);
    expect(parked).toBeLessThan(100);

    nudge(app, topHandle(app), parked + 1);
    expect(combos()).toBeGreaterThan(held);
    expect(combos() - held, "one cell, not a chart").toBeLessThan(25);

    // Back again and the chart is back whole, mixed cells and all.
    nudge(app, topHandle(app), parked);
    expect(state().players[state().active].notation).toBe(chart);

    // The red handle takes the top off, which is the three-betting part.
    nudge(app, cutHandle(app), 1);
    expect(drawn(app, "AA").on).toBe(false);
    expect(held - combos()).toBeLessThan(25);

    // And the far ends still mean what they mean.
    nudge(app, cutHandle(app), 0);
    nudge(app, topHandle(app), 100);
    expect(drawn(app, "72o").on, "a hand the chart folds").toBe(true);
    nudge(app, topHandle(app), 0);
    expect(combos()).toBe(0);
  });

  test("editing marks the chart rather than putting its light out", async () => {
    const app = await open();
    stack(app, "mtt", "100bb").click();
    app.render();
    chip(app, "mtt", "open", "BTN").click();
    app.render();

    const seat = () => app.range.querySelector<HTMLElement>(".seat-chip.active")!;
    const depth = () => app.range.querySelector<HTMLElement>(".stack-chip.active")!;
    const trim = () => app.range.querySelector<HTMLElement>(".library-trim")!;
    expect(seat().textContent).toBe("BTN");
    expect(seat().classList.contains("edited")).toBe(false);
    expect(trim().hidden, "a chart as it ships can be loaded another way").toBe(false);

    // Painting a cell is an edit. The reader is still in this spot, so the
    // chips stay lit and go dashed - and the switch that says how charts
    // arrive goes away, there being no chart on the table any more.
    cell(app, "72o").dispatchEvent(new window.MouseEvent("pointerdown", { bubbles: true }));
    app.render();
    expect(seat().textContent).toBe("BTN");
    expect(seat().classList.contains("edited")).toBe(true);
    expect(depth().classList.contains("edited")).toBe(true);
    expect(trim().hidden).toBe(true);

    // Loading it again is a fresh chart: the marks come off.
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    expect(seat().classList.contains("edited")).toBe(false);
    expect(trim().hidden).toBe(false);

    // So does dragging a handle, and so does typing.
    nudge(app, cutHandle(app), 5);
    expect(seat().classList.contains("edited")).toBe(true);
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    type(app, "22+");
    expect(seat().classList.contains("edited")).toBe(true);

    // Clearing is starting again rather than editing, so the light goes out.
    clearRange(app);
    expect(app.range.querySelectorAll(".seat-chip.active")).toHaveLength(0);
    expect(trim().hidden).toBe(true);
  });

  test("the chart a seat is on belongs to that seat", async () => {
    const app = await open();
    stack(app, "mtt", "100bb").click();
    app.render();
    chip(app, "mtt", "open", "BTN").click();
    app.render();
    const seat = () => app.range.querySelector<HTMLElement>(".seat-chip.active");

    // Switching seats does not make the other seat's range look like an edit
    // of this one's chart: the chart is a fact about the seat, not about the
    // notation that happens to be in the box.
    seats2(app)[1].click();
    app.render();
    expect(seat(), "the other seat is on no chart").toBeNull();

    seats2(app)[0].click();
    app.render();
    expect(seat()!.textContent).toBe("BTN");
    expect(seat()!.classList.contains("edited")).toBe(false);
  });
});

describe("equity before the flop, from both sides", () => {
  /** The statistics panel's pass button, while there is one to press. */
  const runPass = (app: App) =>
    Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
      button.textContent?.startsWith("Calculate over"),
    );

  /** Every equity number the matrix is showing, by hand. */
  const matrix = (app: App): Map<string, number> => {
    const found = new Map<string, number>();
    for (const cell of app.output.querySelectorAll<HTMLElement>(".eq-cell")) {
      const name = cell.querySelector(".eq-name")?.textContent;
      const value = cell.querySelector(".eq-value")?.textContent;
      if (name && value) found.set(name, Number(value.replace("%", "")));
    }
    return found;
  };

  test("one pass answers both seats, without a second press", async () => {
    const app = await open();
    type(app, "22+, AQs+, AKo");
    seats2(app)[1].click();
    app.render();
    type(app, "22+, A2s+, K9s+, A8o+, KJo+");
    seats2(app)[0].click();
    app.render();

    tab(app, "eq-matrix").click();
    app.render();
    runPass(app)!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    const fromA = matrix(app);
    expect(fromA.get("AA")).toBeGreaterThan(80);

    // The other seat is the same question backwards, and the pass worked out
    // both curves - so switching to it shows numbers rather than asking again.
    seats2(app)[1].click();
    app.render();
    const fromB = matrix(app);
    expect(app.output.querySelectorAll(".eq-cell"), "the grid is drawn").toHaveLength(169);
    expect(fromB.size, "the other seat is answered too").toBeGreaterThan(30);
    expect(app.output.textContent).not.toMatch(/comes from the pass over flops/);
    // Which is B's own range being measured, not A's numbers relabelled: B is
    // the wider range, so its pairs are the weaker side of the same match-up.
    expect(fromB.get("22")).toBeLessThan(fromA.get("22")!);
    expect(fromB.get("AA")).toBeGreaterThan(70);
  });

  test("filling the second seat after a pass asks for the equity again", async () => {
    const app = await open();
    type(app, "22+, AQs+, AKo");

    // A pass with nobody to measure against is a breakdown and nothing else,
    // and the equity views say so rather than pointing at a button.
    const run = () =>
      Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
        button.textContent?.startsWith("Calculate over"),
      );
    tab(app, "eq-matrix").click();
    app.render();
    expect(app.output.textContent).toMatch(/Needs something to measure against/);
    run()!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    expect(app.output.querySelectorAll(".eq-cell")).toHaveLength(0);

    // Now fill the other seat. The breakdown is still good - it is about this
    // seat's range, which has not moved - but the equity is about this range
    // against another one and was never worked out at all. So there is
    // something to ask for, and a button to ask it with: without this the
    // reader was left with views that pointed at a button that was not there.
    seats2(app)[1].click();
    app.render();
    type(app, "22+, A2s+, K9s+, A8o+, KJo+");
    seats2(app)[0].click();
    app.render();

    expect(app.output.textContent).toMatch(/comes from the pass over flops/);
    // Two seats are waiting now - this one for its equity, the new one for
    // everything - and the button says so rather than naming half the job.
    const again = Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
      button.textContent?.startsWith("Calculate over"),
    );
    expect(again, "the button comes back, saying what is left to do").toBeDefined();
    expect(again!.textContent).toContain("2 ranges");

    again!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    expect(app.output.querySelectorAll(".eq-cell")).toHaveLength(169);
    // And the breakdown it already had is still there.
    expect(chrome.preflop).not.toBeNull();
  });

  test("a dealt hand is something to measure against, from either side", async () => {
    const app = await open();
    type(app, "22+, AQs+, AKo");
    seats2(app)[1].click();
    app.render();
    type(app, "");
    seats2(app)[0].click();
    app.render();

    const deal = app.strip.querySelector<HTMLButtonElement>(".deal-hand")!;
    deal.click();
    app.render();
    card(app.strip, "Kh");
    card(app.strip, "Ks");
    app.render();
    expect(state().active, "dealing leaves the reader on their range").toBe(0);

    // Run it from the range's own seat. This used to come back empty: the hand
    // was blocked by every card dealt at the table, its own two included, so
    // there was nothing left on the other side to measure against - and the
    // only way through was to go and press the button on the hand's own page.
    tab(app, "eq-matrix").click();
    app.render();
    runPass(app)!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();

    const against = matrix(app);
    expect(against.size).toBeGreaterThan(0);
    expect(against.get("AA")).toBeGreaterThan(70);
    expect(against.get("77")).toBeLessThan(30);
    // The hand holds two kings, so the range is down to one pair of them.
    expect(against.get("KK")).toBeGreaterThan(0);

    // And the hand's own seat has its side of it already.
    const hand = seats2(app).find((seat) => seat.classList.contains("is-hand"))!;
    hand.click();
    app.render();
    expect(app.output.querySelectorAll(".eq-cell").length).toBe(169);
    expect(matrix(app).get("KK")).toBeGreaterThan(40);
  });

  test("the ticked flop groups are the flops the equity is over", async () => {
    const app = await open();
    type(app, "77, AKo");
    seats2(app)[1].click();
    app.render();
    type(app, "22+, A2s+, K9s+, A8o+");
    seats2(app)[0].click();
    app.render();

    tab(app, "eq-matrix").click();
    app.render();
    runPass(app)!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    const anywhere = matrix(app);

    // Tick a group of flops. That is a different question, so the standing
    // answer goes and the pass is offered again.
    const paired = Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
      (row) => row.querySelector(".flop-label")?.textContent === "Paired, top card",
    )!;
    paired.querySelector<HTMLButtonElement>(".flop-pick")!.click();
    app.render();
    expect(app.output.textContent).toMatch(/comes from the pass over flops/);

    runPass(app)!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    const onPaired = matrix(app);

    // A board paired at the top hands the field trips and leaves ace-king with
    // one pair to make, so it is worth less there than anywhere.
    expect(onPaired.get("AKo")).toBeLessThan(anywhere.get("AKo")! - 1);
  });

  test("every way of holding a hand is the same hand before the flop", async () => {
    const app = await open();
    type(app, "AA, KK, AKs");
    seats2(app)[1].click();
    app.render();
    type(app, "22+, A2s+, K9s+, A8o+");
    seats2(app)[0].click();
    app.render();

    tab(app, "eq-graph").click();
    app.render();
    runPass(app)!.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();

    // Suits mean nothing but suitedness with no board down, so the six ways of
    // holding aces are one hand - and the table says so with one number rather
    // than six readings of the sampler's luck.
    const rows = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-row[data-combo]"));
    // "A♠A♥" and the like: the two ranks are the first and third characters.
    const cell = (row: HTMLElement) => {
      const hand = row.querySelector(".eq-hand")!.textContent!;
      return `${hand[0]}${hand[2]}`;
    };
    const equity = (row: HTMLElement) => row.children[2].textContent;
    const aces = rows.filter((row) => cell(row) === "AA");
    expect(aces, "six ways to hold them").toHaveLength(6);
    expect(new Set(aces.map(equity)).size, "one number for the six").toBe(1);

    // Same for the twelve of a suited hand's cell, and the kings.
    const suited = rows.filter((row) => cell(row) === "AK");
    expect(suited.length).toBeGreaterThan(1);
    expect(new Set(suited.map(equity)).size).toBe(1);

    // Both curves are drawn, from the one pass.
    expect(app.output.querySelectorAll(".eq-graph .curve").length).toBeGreaterThan(1);
  });
});
