// @vitest-environment jsdom
/**
 * Getting at the hands behind a shape.
 *
 * A rung of the ladder, a slice of the range, a wedge of the pie and a band of
 * equity are four ways of naming a set of combinations, and each of them can be
 * opened up and painted one hand at a time. What is checked here is that they
 * name the same hands as each other and as the matrix.
 */

import { describe, expect, test, vi } from "vitest";

import {
  chrome,
  equityByCombo,
  restore,
  snapshot,
  state,
  statCombos,
  statDefs,
} from "../../src/store";
import {
  type App,
  useApp,
  card,
  headButton,
  open,
  peek,
  pin,
  reading,
  row,
  seats2,
  streets,
  swatch,
  tab,
  type,
} from "./driving";

useApp();

describe("pointing at a hand", () => {
  /*
   * The panels all speak about hands, so pointing at one anywhere is the same
   * question everywhere: what is this hand, here, on this board. These check
   * that the answer travels - and that the number is a share, because a cell is
   * up to sixteen hands and only some of them may make the thing.
   */
  const lit = (app: App) =>
    Array.from(app.stats.querySelectorAll<HTMLElement>(".stat-row.makes")).map(
      (row) => row.querySelector(".stat-label")!.textContent,
    );
  const share = (app: App, label: string) =>
    Number(row(app, label).style.getPropertyValue("--makes") || "0");

  test("hovering a hand lights what it makes, in shares", async () => {
    const app = await open();
    // Two hearts, and the ace not one of them: putting the ace of hearts on the
    // board would take away the one combination of AKs the test is about.
    card(app.board, "Ad");
    card(app.board, "Qh");
    card(app.board, "8h");
    type(app, "AA,AKs,76s");
    app.render();

    // Aces on an ace-high board are trips, every combination of them.
    peek(app, "AA");
    expect(lit(app)).toContain("set");
    expect(share(app, "set")).toBe(1);
    expect(row(app, "set").classList.contains("makes-some")).toBe(false);

    // Ace-king suited is top pair whichever suit it is - but a flushdraw only
    // in hearts, and the ace of hearts is on the board, so of the three
    // combinations left exactly one has it.
    peek(app, "AKs");
    expect(lit(app)).toContain("top pair");
    expect(share(app, "top pair")).toBe(1);
    // Written into the style with three decimals, which is as fine as a width
    // or a shade ever needs to be.
    expect(share(app, "flushdraw")).toBeCloseTo(1 / 3, 2);
    expect(row(app, "flushdraw").classList.contains("makes-some")).toBe(true);

    // And moving off says nothing at all rather than saying nought.
    peek(app, "AA");
    app.range
      .querySelector<HTMLElement>(".matrix")!
      .dispatchEvent(new window.MouseEvent("pointerleave", { bubbles: true }));
    app.render();
    expect(lit(app)).toEqual([]);
  }, 30000);

  test("a hand in two painted categories wears both colours, and the table keeps its place", async () => {
    const app = await open();
    // Two hearts and the ace elsewhere, so ace-king suited can be top pair and
    // a flushdraw at the same time.
    card(app.board, "Ad");
    card(app.board, "Qh");
    card(app.board, "8h");
    type(app, "AKs,AQs,99,76s");
    seats2(app)[1].click();
    app.render();
    type(app, "JJ+,AKo");
    seats2(app)[0].click();
    app.render();

    headButton(app.stats, "Clear").click();
    app.render();
    const paint = (colour: string, label: string) => {
      swatch(app, colour).click();
      app.render();
      row(app, label).click();
      app.render();
    };
    paint("blue", "top pair");
    paint("green", "flushdraw");

    tab(app, "eq-graph").click();
    app.render();
    const hands = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-hand"));
    const named = (name: string) => hands.find((hand) => hand.textContent === name)!;

    // The ace of hearts with the king of hearts is both, so the row is shared
    // between the two colours rather than one of them winning.
    const both = named("A♥K♥");
    expect(both.dataset.colours).toBe("2");
    expect(both.style.background).toMatch(/linear-gradient/);
    expect(both.style.background).toContain("--group-1");
    expect(both.style.background).toContain("--group-2");

    // Its own suits are top pair and nothing else.
    expect(named("A♠K♠").dataset.colours).toBe("1");
    expect(named("A♠K♠").style.getPropertyValue("--mark")).toBe("var(--group-1)");
    // And a flushdraw with no pair is the other colour on its own.
    expect(named("7♥6♥").dataset.colours).toBe("1");
    expect(named("7♥6♥").style.getPropertyValue("--mark")).toBe("var(--group-2)");

    // The same hand in the breakdown wears the same two colours, and the one
    // that decides - the one the street filters act on - is the first band.
    const popup = pin(app, "AKs");
    const suit = (name: string) =>
      popup.querySelector<HTMLElement>(`.suit-cell[data-name="${name}"]`)!;
    expect(suit("AhKh").style.getPropertyValue("--groups")).toMatch(/linear-gradient/);
    expect(suit("AhKh").dataset.colour).toBe(
      // By its own index rather than by where it sits in the list: the two
      // stopped being the same number when the ladder stopped being numbered
      // in the order it is shown in.
      state().marks[statDefs.find((d) => d.key === "flushdraw")!.index],
    );
    expect(suit("AsKs").style.getPropertyValue("--groups")).toBe("");
    expect(suit("AsKs").dataset.colour).toBe("blue");
    app.press("Escape");

    // The table scrolls, and it used to be rebuilt on every repaint - including
    // the repaints the reader's own pointer set off by crossing its rows, which
    // is what a wheel does to a table under a still pointer. A fresh table
    // arrives scrolled to the top, so scrolling it fought back. Pointing at a
    // hand now moves a class and leaves the table where it is.
    const table = app.output.querySelector<HTMLElement>(".eq-table")!;
    table.scrollTop = 120;
    table.dataset.mark = "original";
    const rows = Array.from(
      app.output.querySelectorAll<HTMLElement>(".eq-table .eq-row:not(.eq-head)"),
    );
    rows[2].dispatchEvent(new window.MouseEvent("pointerenter", { bubbles: true }));
    app.render();
    const after = app.output.querySelector<HTMLElement>(".eq-table")!;
    expect(after.dataset.mark, "the same table, not a new one").toBe("original");
    expect(after.scrollTop).toBe(120);
    expect(rows[2].classList.contains("peek"), "and it knows what is pointed at").toBe(true);

    // A real change does rebuild it, or the view would go stale.
    paint("red", "two pair");
    expect(app.output.querySelector<HTMLElement>(".eq-table")!.dataset.mark).toBeUndefined();
  }, 30000);

  test("a hand pointed at in the equity table is the hand outlined in the matrix", async () => {
    const app = await open();
    card(app.board, "Ad");
    card(app.board, "Qh");
    card(app.board, "8h");
    type(app, "AA,KK");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ,JJ");
    seats2(app)[0].click();
    app.render();
    tab(app, "eq-graph").click();
    app.render();

    // Not the heading, which is an `.eq-row` too and answers to nothing.
    const hands = Array.from(
      app.output.querySelectorAll<HTMLElement>(".eq-table .eq-row:not(.eq-head)"),
    );
    expect(hands.length).toBeGreaterThan(0);
    hands[0].dispatchEvent(new window.MouseEvent("pointerenter", { bubbles: true }));
    app.render();

    // The matrix outlines the cell that hand belongs to, and the statistics
    // light what it makes - from a pointer that never left the output panel.
    const outlined = app.range.querySelector<HTMLElement>(".cell.peek");
    expect(outlined, "the matrix says which hand that is").not.toBeNull();
    expect(outlined!.querySelector(".cell-label")!.textContent).toBe("AA");
    expect(lit(app)).toContain("set");

    // Every hand of the range is washed in the colour it was painted, so the
    // table reads as the same range the matrix is showing.
    const washed = Array.from(app.output.querySelectorAll<HTMLElement>(".eq-hand")).filter(
      (hand) => (hand.dataset.colour ?? "none") !== "none",
    );
    expect(washed.length).toBeGreaterThan(0);
    expect(washed[0].style.getPropertyValue("--mark")).toMatch(/var\(--group-\d\)/);
  }, 30000);
});

describe("the equity slider", () => {
  test("stops where the equity changes, and nowhere in between", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7d");
    card(app.board, "2c");
    type(app, "AA,KK,QQ,JJ,AKs");
    seats2(app)[1].click();
    app.render();
    type(app, "A2s+,KQs");
    seats2(app)[0].click();
    app.render();

    const slider = app.stats.querySelector<HTMLInputElement>(".share-slider.slice-to")!;
    const drag = (to: number) => {
      slider.value = String(to);
      slider.dispatchEvent(new window.Event("input", { bubbles: true }));
      app.render();
      return Number(slider.value);
    };

    // The track carries a mark at each stop, so the snapping reads as the shape
    // of the range rather than as a sticky control.
    expect(
      app.stats.querySelector<HTMLElement>(".slice-track")!.style.getPropertyValue("--ticks"),
    ).toMatch(/linear-gradient/);
    expect(slider.step).toBe("any");

    // Dropped anywhere, it lands on a stop - and the stop is what gets painted,
    // so the thumb and the number under it say the same thing.
    const landed = drag(37);
    expect(landed).toBeLessThanOrEqual(37);
    expect(landed).toBeGreaterThan(0);
    expect(chrome.cut!.covered).toBeCloseTo(landed / 100, 6);

    // Everywhere in the gap it just left is the same place, which is why the
    // gap is worth skipping.
    const justAbove = drag(landed + 0.3);
    const higher = drag(landed + 0.6);
    expect(justAbove).toBe(higher);

    // Below it is the stop before, which paints less. The slider paints rather
    // than narrows, so what moves is the share carrying a colour - the range
    // itself stays exactly as it was typed.
    const typed = state().players[state().active].notation;
    const painted = () =>
      state()
        .groupShares.slice(1)
        .reduce((sum, share) => sum + share, 0);
    drag(landed);
    const atStop = painted();
    const below = drag(landed - 0.5);
    expect(below).toBeLessThan(landed);
    expect(painted()).toBeLessThan(atStop);
    expect(state().players[state().active].notation, "painting is not narrowing").toBe(typed);
  }, 30000);
});

describe("a ladder with only the rungs the range can reach", () => {
  /** The statistics on screen, by the name on each. */
  const listed = (app: App) =>
    Array.from(app.stats.querySelectorAll<HTMLElement>(".stat-row"))
      .filter((element) => !element.hidden)
      .map((element) => element.querySelector(".stat-label")?.textContent ?? "");

  test("a rung nothing in the range can make is not on screen", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "AKo");
    app.render();

    // One offsuit hand: top pair and nothing else. A ladder that still listed
    // quads, sets and flush draws would be a page of noughts.
    const only = listed(app);
    expect(only).toContain("top pair");
    for (const gone of ["quads", "set", "flush", "flushdraw", "full house"]) {
      expect(only, `${gone} is out of reach here`).not.toContain(gone);
    }

    // A range that can make them puts them back.
    type(app, "22+, AKs, 65s");
    app.render();
    const more = listed(app);
    expect(more).toContain("set");
    expect(more).toContain("flushdraw");
    expect(more.length).toBeGreaterThan(only.length);

    // With no flop there is no board for anything to be out of reach on, and
    // the ladder is what the reader ticks their hits on: all of it shows.
    for (const dealt of ["Kh", "7h", "2c"]) card(app.board, dealt);
    app.render();
    expect(state().board).toBe("");
    const every = listed(app);
    expect(every).toContain("quads");
    expect(every).toContain("flushdraw");
    expect(every.length).toBeGreaterThan(more.length);
    app.teardown();
  }, 30000);
});

describe("hands worth the same are not the same hand", () => {
  test("the better five cards come first", async () => {
    const app = await open();
    // Three diamonds and a ten: a flush beats the set of tens, and loses only
    // when the river pairs the board.
    for (const dealt of ["8d", "Kd", "Ad", "Ts"]) card(app.board, dealt);
    type(app, "Qd7d, Jd6d");
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "Tc");
    card(app.strip, "Th");
    app.render();
    tab(app, "eq-graph").click();
    app.render();

    const rows = Array.from(
      app.output.querySelectorAll<HTMLElement>(".eq-table .eq-row[data-combo]"),
    );
    const named = rows.map((row) => row.querySelector(".eq-hand")!.textContent);
    const worth = rows.map((row) => row.querySelectorAll(".num")[1].textContent);
    expect(named).toHaveLength(2);

    // Against one hand every flush wins exactly as often, so equity has
    // nothing left to say - and the queen-high flush is still the better hand.
    expect(worth[0]).toBe(worth[1]);
    expect(named[0]).toBe("Q\u26667\u2666");
    expect(named[1]).toBe("J\u26666\u2666");
    app.teardown();
  }, 30000);
});

describe("the pie read hand by hand", () => {
  /** Points at a share of the way round the circle, from twelve o'clock. */
  const pointAt = (app: App, share: number) => {
    const svg = app.output.querySelector<SVGSVGElement>(".pie")!;
    // jsdom has no layout, so the circle is measured for the test. The view
    // box runs -1.05..1.05, which makes 210 pixels one unit each side.
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 210, height: 210 }) as DOMRect;
    const angle = share * Math.PI * 2 - Math.PI / 2;
    // Half way out from the middle, which is inside every wedge.
    const x = (Math.cos(angle) * 0.5 + 1.05) * 100;
    const y = (Math.sin(angle) * 0.5 + 1.05) * 100;
    svg.dispatchEvent(
      new window.MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }),
    );
    app.render();
  };

  const grains = (app: App) => Array.from(app.output.querySelectorAll<SVGElement>(".pie .grain"));

  test("wedges drawn strongest hand first, and the hand under the pointer", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "AA, KK, 72o, 33");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ, JJ");
    seats2(app)[0].click();
    app.render();

    headButton(app.stats, "Clear").click();
    app.render();
    tab(app, "groups").click();
    app.render();

    // The pie is drawn out of the hands it is made of rather than as flat
    // wedges, and each is shaded by what the hand is worth.
    const drawn = grains(app);
    expect(drawn.length).toBeGreaterThan(1);
    const heats = new Set(drawn.map((grain) => grain.style.getPropertyValue("--heat")));
    expect(heats.size, "the colour says what each hand is worth").toBeGreaterThan(1);

    // Nothing is painted yet, so the whole circle is one wedge - and walking
    // it round from twelve o'clock is walking down the equities.
    const walk: number[] = [];
    for (let at = 0.01; at < 1; at += 0.02) {
      pointAt(app, at);
      const said = app.output.querySelector(".pie-readout")!.textContent ?? "";
      const equity = Number(/(\d+\.\d+)%/.exec(said)?.[1] ?? NaN);
      if (!Number.isNaN(equity)) walk.push(equity);
    }
    expect(walk.length).toBeGreaterThan(5);
    for (let at = 1; at < walk.length; at += 1) {
      expect(walk[at], "strongest first").toBeLessThanOrEqual(walk[at - 1] + 1e-6);
    }

    // Painting cuts the circle in two, and each wedge is sorted on its own.
    row(app, "set").click();
    app.render();
    // Which group a wedge is stays at the rim, in the group's own colour; the
    // middle of the pie says equity and nothing else.
    const rims = Array.from(app.output.querySelectorAll<SVGElement>(".pie .slice-rim"));
    expect(rims).toHaveLength(2);
    expect(new Set(rims.map((rim) => rim.style.getPropertyValue("--mark"))).size).toBe(2);

    // The pointer names the hand it is over, and the matrix outlines it.
    pointAt(app, 0.02);
    const readout = app.output.querySelector<HTMLElement>(".pie-readout")!;
    expect(readout.classList.contains("live")).toBe(true);
    expect(chrome.peekCombo).not.toBeNull();
    const outlined = app.range.querySelector<HTMLElement>(".cell.peek");
    expect(outlined, "the matrix says which hand that is").not.toBeNull();
    expect(readout.textContent).toMatch(/\d+\.\d\d%/);

    // And lets go of it when the pointer leaves.
    app.output
      .querySelector<SVGSVGElement>(".pie")!
      .dispatchEvent(new window.MouseEvent("pointerleave", { bubbles: true }));
    app.render();
    expect(chrome.peekCombo).toBeNull();
    expect(app.range.querySelector(".cell.peek")).toBeNull();
    app.teardown();
  }, 30000);

  test("a group holding the best and the worst of the range says so", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    // Kings are a set on this board and five-four is nothing at all: one
    // colour holding both is as polar as a group gets.
    type(app, "KK, 54o");
    seats2(app)[1].click();
    app.render();
    type(app, "AA");
    seats2(app)[0].click();
    app.render();
    headButton(app.stats, "Clear").click();
    app.render();
    tab(app, "groups").click();
    app.render();

    const spread = () => {
      const heats = Array.from(app.output.querySelectorAll<SVGElement>(".pie .grain")).map(
        (grain) => Number(grain.style.getPropertyValue("--heat")),
      );
      return Math.max(...heats) - Math.min(...heats);
    };
    // One wedge running from green to red: the colour turns over inside the
    // group, which is the whole of what makes it visible.
    expect(spread()).toBeGreaterThan(0.4);

    // A range of hands that are all worth about the same is one even colour.
    type(app, "T9o, 98o");
    app.render();
    expect(spread()).toBeLessThan(0.2);
    app.teardown();
  }, 30000);

  test("nothing to measure against leaves the flat wedges alone", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "AA, KK, 72o");
    tab(app, "groups").click();
    app.render();

    // The second seat is empty, so there is nothing for a hand to be strongest
    // against, and the pie says what it always said - flat wedges, no reading
    // under the pointer, and nothing invented to fill the gap.
    expect(grains(app)).toHaveLength(0);
    expect(app.output.querySelectorAll(".pie .slice").length).toBeGreaterThan(0);
    expect(app.output.querySelector(".pie-readout")).toBeNull();
    app.teardown();
  }, 30000);

  test("over every flop at once, once the pass has run", async () => {
    const app = await open();
    type(app, "AA, KK, 72o");
    seats2(app)[1].click();
    app.render();
    type(app, "QQ, JJ");
    seats2(app)[0].click();
    app.render();
    tab(app, "groups").click();
    app.render();
    expect(state().board).toBe("");

    // Before the pass there is nothing to divide up, and the panel says so.
    expect(grains(app)).toHaveLength(0);

    // The pass answers both questions at once - what the range makes on a flop
    // it has not seen, and what each hand is worth over those flops - so the
    // wedges can be read hand by hand here too.
    const run = Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".btn")).find((button) =>
      button.textContent?.startsWith("Calculate over"),
    )!;
    run.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    expect(grains(app).length).toBeGreaterThan(1);

    pointAt(app, 0.02);
    expect(chrome.peekCombo).not.toBeNull();
    expect(app.range.querySelector(".cell.peek")).not.toBeNull();
    expect(app.output.querySelector(".pie-readout")!.textContent).toMatch(/\d+\.\d\d%/);
    app.teardown();
  }, 60000);
});

describe("a second copy of a range", () => {
  const copies = (app: App) =>
    Array.from(app.strip.querySelectorAll<HTMLButtonElement>(".seat-copy"));

  test("the copy button beside the cross, and none on a dealt hand", async () => {
    const app = await open();
    type(app, "22+, AJs+");
    const typed = state().players[state().active].notation;

    // A copy of the range, which joins the table as a seat of its own and
    // takes the next letter rather than a second A.
    copies(app)[0].click();
    app.render();
    expect(state().players).toHaveLength(3);
    const copy = state().players.length - 1;
    expect(state().players[copy].notation).toBe(typed);
    expect(state().players.map((player) => player.name)).toEqual(["Range A", "Range B", "Range C"]);

    // A copy is a range of its own: changing it leaves the original alone.
    seats2(app)[copy].click();
    app.render();
    type(app, "AA");
    expect(state().players[0].notation).toBe(typed);
    expect(state().players[copy].notation).toBe("AA");

    // Two cards out of the deck cannot be dealt twice, so a dealt hand has no
    // copy button at all.
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "As");
    card(app.strip, "Ks");
    app.render();
    const dealt = state().players.findIndex((player) => player.hand !== null);
    expect(dealt).toBeGreaterThanOrEqual(0);
    expect(copies(app)[dealt].hidden).toBe(true);
    expect(copies(app)[0].hidden).toBe(false);

    // And none anywhere once the table is full.
    while (state().players.length < state().maxSeats) {
      app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
      app.render();
    }
    expect(copies(app).every((copy) => copy.hidden)).toBe(true);
    app.teardown();
  }, 30000);
});

describe("the hands behind a row, one at a time", () => {
  /** Shift-pressing a row, which is what opens the strip under the matrix. */
  const shiftPress = (app: App, element: HTMLElement) => {
    const event = new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true });
    Object.defineProperty(event, "shiftKey", { value: true });
    Object.defineProperty(event, "pointerType", { value: "mouse" });
    element.dispatchEvent(event);
    app.render();
  };
  const chips = (app: App) =>
    Array.from(app.range.querySelectorAll<HTMLElement>(".edit-strip .combo-chip")).map(
      (chip) => chip.dataset.combo ?? "",
    );
  /** One row of the By-equity block, by the band it is about. */
  const bandRow = (app: App, key: string) =>
    app.stats.querySelector<HTMLElement>(`.stat-row[data-band="${key}"]`)!;

  test("a band opens like a rung does, strongest hand first", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "22+, A2s+, KTo+");
    seats2(app)[1].click();
    app.render();
    type(app, "88+, ATs+, AQo+");
    seats2(app)[0].click();
    app.render();

    const strip = app.range.querySelector<HTMLElement>(".edit-strip")!;
    expect(strip.hidden).toBe(true);

    // A rung of the ladder opens its hands, as it always did.
    shiftPress(app, row(app, "top pair"));
    expect(strip.hidden).toBe(false);
    const rung = chips(app);
    expect(rung.length).toBeGreaterThan(1);
    expect(strip.querySelector(".field-label")!.textContent).toMatch(
      /^\d+ combos, strongest first$/,
    );
    expect(app.range.querySelector(".paint-what")!.textContent).toBe("Painting top pair in blue");

    // In the order that makes a list of a hundred readable: what each hand is
    // worth against the other range, best first.
    const worth = (combo: string) => {
      const data = equityByCombo()!;
      return data.equity[Number(combo)];
    };
    for (let at = 1; at < rung.length; at += 1) {
      expect(worth(rung[at]), "strongest first").toBeLessThanOrEqual(worth(rung[at - 1]) + 1e-6);
    }

    // And a band of equity opens the same way, which it could not before: it
    // is not a rung, so the row was passing a statistic nobody has.
    shiftPress(app, bandRow(app, "good"));
    expect(strip.hidden).toBe(false);
    expect(app.range.querySelector(".paint-what")!.textContent).toBe("Painting good hands in blue");
    const good = chips(app);
    expect(good.length).toBeGreaterThan(1);
    expect(good).not.toEqual(rung);
    for (let at = 1; at < good.length; at += 1) {
      expect(worth(good[at])).toBeLessThanOrEqual(worth(good[at - 1]) + 1e-6);
    }
    // Every hand in it is worth what the band says it is: good is the half
    // between the best and the middle.
    expect(worth(good[0])).toBeLessThan(0.75);
    expect(worth(good[good.length - 1])).toBeGreaterThanOrEqual(0.5);

    // Pressing the same band again shuts it.
    shiftPress(app, bandRow(app, "good"));
    expect(strip.hidden).toBe(true);
    app.teardown();
  }, 30000);
});

describe("a slice of the range rather than its top", () => {
  /** Which hands are carrying a colour, by the name on the cell. */
  const painted = (app: App) =>
    Array.from(app.range.querySelectorAll<HTMLElement>(".cell"))
      .map((cell, index) => ({
        label: cell.querySelector(".cell-label")?.textContent ?? "",
        shares: state().classColours[index] ?? [],
      }))
      .filter((cell) => cell.shares.slice(1).some((share) => share > 0))
      .map((cell) => cell.label);

  test("two handles, and a bigger copy of them under the pointer", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "22+, A2s+, KJs+, AJo+");
    headButton(app.stats, "Clear").click();
    app.render();

    const row = app.stats.querySelector<HTMLElement>(".share-row")!;
    const readout = app.stats.querySelector<HTMLElement>(".share-value")!;
    const handles = (where: string) =>
      Array.from(app.stats.querySelectorAll<HTMLInputElement>(`${where} .share-slider`));
    const drag = (handle: HTMLInputElement, to: number) => {
      handle.value = String(to);
      handle.dispatchEvent(new window.Event("input", { bubbles: true }));
      app.render();
    };

    // Two of them in the row and two in the popup, so either can be dragged.
    expect(handles(".share-row > .slice-track")).toHaveLength(2);
    expect(handles(".slice-popup")).toHaveLength(2);
    expect(readout.textContent).toBe("all");

    // The top, which is what the single handle used to do.
    const [small, smallTo] = handles(".share-row > .slice-track");
    drag(smallTo, 40);
    expect(readout.textContent).toMatch(/^top \d+%/);
    const top = new Set(painted(app));
    expect(top.size).toBeGreaterThan(0);

    // And the middle, which it could not: hands too weak for the top of the
    // range and too strong for the bottom of it. Cells rather than combos, so a
    // hand whose suits straddle the line is in both - what has to be true is
    // that the slice starts below the top and reaches hands the top never did.
    const above = chrome.cut!.threshold;
    drag(small, 40);
    drag(smallTo, 75);
    expect(readout.textContent).toMatch(/^\d+\u2013\d+%/);
    expect(chrome.cut!.from).toBeGreaterThan(0);
    expect(chrome.cut!.threshold).toBeLessThan(above);
    const middle = painted(app);
    expect(middle.length).toBeGreaterThan(0);
    expect(
      middle.some((hand) => !top.has(hand)),
      "a middle slice is not the top",
    ).toBe(true);

    // The bottom of it reads as the bottom rather than as a pair of numbers.
    drag(smallTo, 100);
    expect(readout.textContent).toMatch(/^bottom \d+%/);

    // The popup is shut until the pointer arrives, and it names the hand the
    // far handle has come to rest on along with what that hand is worth.
    const popup = app.stats.querySelector<HTMLElement>(".slice-popup")!;
    expect(popup.hidden).toBe(true);
    row.dispatchEvent(new window.Event("pointerenter", { bubbles: false }));
    expect(popup.hidden).toBe(false);
    const said = app.stats.querySelector<HTMLElement>(".slice-readout")!.textContent ?? "";
    // The combination, not the hand class: the slice is drawn through the
    // suits, and which one it stopped on is the thing worth naming.
    expect(said).toMatch(/down to [AKQJT2-9][cdhs][AKQJT2-9][cdhs] at \d+\.\d%/);
    expect(chrome.cut!.hand).not.toBeNull();
    expect(said).toContain(chrome.cut!.hand!);

    // The big handles drive the same cut, and the small ones follow them.
    const [, bigTo] = handles(".slice-popup");
    drag(bigTo, 60);
    expect(chrome.cut!.from + chrome.cut!.covered).toBeLessThan(0.65);
    expect(Number(smallTo.value)).toBeCloseTo(Number(bigTo.value), 6);

    // And it goes away a moment after the pointer does - a moment, because the
    // bigger slider sits above the row and reaching it means leaving the row.
    // Closing on the instant made it almost unreachable.
    row.dispatchEvent(new window.Event("pointerleave", { bubbles: false }));
    expect(popup.hidden, "not the instant the pointer leaves").toBe(false);
    row.dispatchEvent(new window.Event("pointerenter", { bubbles: false }));
    await new Promise((rest) => setTimeout(rest, 400));
    app.render();
    expect(popup.hidden, "coming back cancels the closing").toBe(false);
    row.dispatchEvent(new window.Event("pointerleave", { bubbles: false }));
    await vi.waitFor(() => expect(popup.hidden).toBe(true), { timeout: 3000 });

    // The whole of it is no slice at all.
    drag(small, 0);
    drag(bigTo, 100);
    expect(chrome.cut).toBeNull();
    expect(readout.textContent).toBe("all");
    app.teardown();
  }, 30000);
});

describe("what a seat tile says at a glance", () => {
  /** One seat's thumbnail, read as the three things it draws. */
  const thumb = (app: App, seat: number) => {
    const card = seats2(app)[seat];
    const cells = Array.from(card.querySelectorAll<HTMLElement>(".thumb-matrix i"));
    const lights = Array.from(card.querySelectorAll<HTMLElement>(".street-light"));
    return {
      held: cells.filter((cell) => cell.classList.contains("on")).length,
      faded: cells.filter((cell) => cell.classList.contains("filtered")).length,
      strip: card.querySelector<HTMLElement>(".seat-streets")!,
      // One character per street: lit, unlit, or not dealt yet.
      lights: lights
        .map((light) => (light.hidden ? "-" : light.classList.contains("on") ? "on" : "off"))
        .join(" "),
    };
  };

  test("the hands a filter has taken away are faded, and a light says which street took them", async () => {
    const app = await open();
    type(app, "22+, A2s+, KJs+, AJo+");
    // Nothing dealt: there is no street to have a filter on, so no lights.
    expect(thumb(app, 0).strip.hidden).toBe(true);
    expect(thumb(app, 0).held).toBeGreaterThan(20);
    expect(thumb(app, 0).faded).toBe(0);

    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    expect(thumb(app, 0).strip.hidden).toBe(false);
    // One street dealt, one light, and nothing filtered yet.
    expect(thumb(app, 0).lights).toBe("off - -");
    expect(thumb(app, 0).faded).toBe(0);

    // Keep only the top pairs on this flop, which most of the range misses.
    headButton(app.stats, "Clear").click();
    app.render();
    row(app, "top pair").click();
    app.render();
    streets(app)[0].click();
    app.render();

    const filtered = thumb(app, 0);
    expect(filtered.lights).toBe("on - -");
    expect(filtered.faded).toBeGreaterThan(0);
    expect(filtered.faded).toBeLessThanOrEqual(filtered.held);
    // Faded rather than dropped: the tile says what the seat was given as well
    // as what it is still playing.
    expect(filtered.held).toBe(thumb(app, 0).held);

    // A turn card is a second street to filter, lit on its own account.
    card(app.board, "9d");
    app.render();
    expect(thumb(app, 0).lights).toBe("on off -");
    streets(app)[1].click();
    app.render();
    expect(thumb(app, 0).lights).toBe("on on -");

    // And the filter belongs to the seat that set it: the other one has none.
    seats2(app)[1].click();
    app.render();
    type(app, "QQ+, AKs");
    expect(thumb(app, 1).lights).toBe("off off -");
    expect(thumb(app, 1).faded).toBe(0);
    expect(thumb(app, 0).lights).toBe("on on -");
  });
});

describe("part of a row rather than the whole of it", () => {
  /** The band row's slider pair, its readout, and its reset. */
  const band = (app: App) => {
    const element = app.stats.querySelector<HTMLElement>(".band-row")!;
    return {
      element,
      handles: Array.from(element.querySelectorAll<HTMLInputElement>(".band-slider")),
      value: element.querySelector<HTMLElement>(".band-value")!,
      clear: element.querySelector<HTMLButtonElement>(".band-clear")!,
    };
  };
  /** Drags one of its handles, the way a reader does. */
  const drag = (app: App, handle: HTMLInputElement, to: number) => {
    handle.value = String(to);
    handle.dispatchEvent(new window.Event("input", { bubbles: true }));
    app.render();
  };
  /** A press that goes down, comes up and clicks, as a mouse on a row does. */
  const stroke = (app: App, element: HTMLElement) => {
    element.dispatchEvent(
      new window.MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
    );
    window.dispatchEvent(new window.MouseEvent("pointerup", { bubbles: true }));
    element.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    app.render();
  };

  /** Where a statistic sits in the engine's list, by the name printed on it. */
  const indexOf = (label: string) => statDefs.find((def) => def.label === label)!.index;

  /** Two ranges on a flop, which is the least that gives a row a top and a bottom. */
  const together = async (mine: string, theirs: string): Promise<App> => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, mine);
    seats2(app)[1].click();
    app.render();
    type(app, theirs);
    seats2(app)[0].click();
    app.render();
    return app;
  };

  test("the control is not there while there is nothing to be strong against", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "22+, A2s+, KJs+, AJo+");
    // The part it takes is the top of a row by equity, so with one range on
    // the board there is no top: a control that could only do nothing is not
    // shown at all.
    expect(band(app).element.hidden).toBe(true);

    seats2(app)[1].click();
    app.render();
    type(app, "QQ+, AKs");
    seats2(app)[0].click();
    app.render();
    expect(band(app).element.hidden).toBe(false);
    expect(band(app).value.textContent).toBe("all of it");
  });

  test("a press paints the top of the row by equity, and only that much", async () => {
    const app = await together("22+, A2s+, KJs+, AJo+", "QQ+, AKs");
    headButton(app.stats, "Clear").click();
    app.render();

    const label = "top pair";
    const before = statCombos(indexOf(label));
    expect(before.length, "a row with enough hands in it to take a quarter of").toBeGreaterThan(8);

    const [low, high] = band(app).handles;
    drag(app, low, 0);
    drag(app, high, 25);
    expect(band(app).value.textContent).toBe("top 25%");

    row(app, label).click();
    app.render();

    // The list comes back strongest first, so the hands that took the colour
    // have to be the front of it rather than a quarter chosen some other way.
    const after = statCombos(indexOf(label));
    const painted = after.filter(([, , colour]) => colour !== "none");
    expect(painted.length).toBeGreaterThan(0);
    expect(painted.length).toBeLessThan(after.length);
    const front = after.slice(0, painted.length).map(([combo]) => combo);
    expect(painted.map(([combo]) => combo)).toEqual(front);
    // About a quarter of it: the cut falls between two hands rather than
    // through one, so the count is near the share rather than exactly it.
    expect(painted.length / after.length).toBeGreaterThan(0.1);
    expect(painted.length / after.length).toBeLessThan(0.45);

    // Half a row painted is what the gear means.
    expect(reading(app, label).mark).toBe("mixed");
  });

  test("it is armed for one press and then puts itself back", async () => {
    const app = await together("22+, A2s+, KJs+, AJo+", "QQ+, AKs");
    headButton(app.stats, "Clear").click();
    app.render();
    const [low, high] = band(app).handles;
    drag(app, low, 0);
    drag(app, high, 30);
    expect(chrome.rowBand).toEqual({ low: 0, high: 30 });

    stroke(app, row(app, "top pair"));
    // Leaving it set meant every press after it was quietly partial too, which
    // reads as the panel painting the wrong hands rather than as a setting.
    expect(chrome.rowBand).toEqual({ low: 0, high: 100 });
    expect(band(app).value.textContent).toBe("all of it");

    // And the press after it paints the whole row, as a press always did.
    const label = "second pair";
    const index = indexOf(label);
    stroke(app, row(app, label));
    const after = statCombos(index);
    if (after.length > 0) {
      expect(after.every(([, , colour]) => colour !== "none")).toBe(true);
      expect(reading(app, label).mark).not.toBe("mixed");
    }
  });

  test("the triangle and the row are the same press", async () => {
    const app = await together("22+, A2s+, KJs+, AJo+", "QQ+, AKs");
    headButton(app.stats, "Clear").click();
    app.render();
    const [low, high] = band(app).handles;
    drag(app, low, 0);
    drag(app, high, 25);

    const label = "top pair";
    const index = indexOf(label);
    const mark = row(app, label).querySelector<HTMLElement>(".filter-mark")!;
    stroke(app, mark);

    const after = statCombos(index);
    const painted = after.filter(([, , colour]) => colour !== "none");
    expect(painted.length).toBeGreaterThan(0);
    expect(painted.length).toBeLessThan(after.length);
    expect(reading(app, label).mark).toBe("mixed");
    expect(chrome.rowBand).toEqual({ low: 0, high: 100 });
  });

  test("a band's triangle takes the same slice its row does", async () => {
    const app = await together("22+, A2s+, KJs+, AJo+", "QQ+, AKs");
    headButton(app.stats, "Clear").click();
    app.render();
    const whole = () =>
      state()
        .groupShares.slice(1)
        .reduce((sum, share) => sum + share, 0);

    const trash = app.stats.querySelector<HTMLElement>('.stat-row[data-band="trash"]')!;
    stroke(app, trash);
    const all = whole();
    expect(all).toBeGreaterThan(0);

    headButton(app.stats, "Clear").click();
    app.render();
    const [, high] = band(app).handles;
    drag(app, high, 20);
    // The triangle, not the row: pressing the marker beside a band is the same
    // act as pressing the band, and answering them differently was the surest
    // way to make the slider look broken.
    stroke(app, trash.querySelector<HTMLElement>(".filter-mark")!);
    expect(whole()).toBeGreaterThan(0);
    expect(whole()).toBeLessThan(all);
    expect(chrome.rowBand).toEqual({ low: 0, high: 100 });
  });

  test("the cross puts it back to the whole of a row", async () => {
    const app = await together("22+, A2s+, KJs+, AJo+", "QQ+, AKs");
    const [low, high] = band(app).handles;
    drag(app, low, 40);
    drag(app, high, 60);
    expect(band(app).value.textContent).toBe("40\u201360%");
    band(app).clear.click();
    app.render();
    expect(chrome.rowBand).toEqual({ low: 0, high: 100 });
    expect(band(app).value.textContent).toBe("all of it");
  });
});

describe("the palette", () => {
  test("offers five colours and a way to take them off", async () => {
    const app = await open();
    const swatches = Array.from(app.stats.querySelectorAll<HTMLButtonElement>(".swatch"));
    expect(swatches.map((swatch) => swatch.dataset.colour)).toEqual([
      "blue",
      "green",
      "red",
      "violet",
      "amber",
      "none",
    ]);

    // Every one of them paints, and each is its own colour on the row it
    // painted: a swatch the stylesheet has no colour for would draw the marker
    // in the fallback grey and look like a bug in the range rather than in the
    // palette.
    const marks = new Set<string>();
    for (const swatch of swatches.slice(0, 5)) {
      swatch.click();
      app.render();
      expect(state().colour).toBe(swatch.dataset.colour);
      marks.add(swatch.style.getPropertyValue("--mark"));
    }
    expect(marks.size, "five colours, five values").toBe(5);
  }, 30000);
});

describe("one thing on top of another", () => {
  const stackChip = (app: App, label: string) =>
    Array.from(app.range.querySelectorAll<HTMLButtonElement>(".stacks .chip")).find(
      (chip) => chip.textContent === label,
    )!;
  const seatChip = (app: App, row: string, label: string) =>
    Array.from(app.range.querySelectorAll<HTMLButtonElement>(`.action-${row} .seat-chip`)).find(
      (chip) => chip.textContent === label,
    )!;
  const flopRow = (app: App, label: string) =>
    Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
      (row) => row.querySelector(".flop-label")?.textContent === label,
    )!;
  const tickFlops = (app: App, label: string) => {
    flopRow(app, label).querySelector<HTMLButtonElement>(".flop-pick")!.click();
    app.render();
  };
  const notation = () => state().players[state().active].notation;

  test("excluding 0-EV hands survives a change of depth", async () => {
    const app = await open();
    const trim = app.range.querySelector<HTMLButtonElement>(".trim-chip")!;

    seatChip(app, "open", "UTG").click();
    app.render();
    const whole100 = notation();

    trim.click();
    app.render();
    const trimmed100 = notation();
    expect(trimmed100).not.toBe(whole100);

    // Changing depth reloads the same spot - and has to reload it the way the
    // reader asked for it. The two were built a day apart: the switch, and the
    // depth carrying a spot across.
    stackChip(app, "80bb").click();
    app.render();
    expect(state().players[state().active].chart).toBe("mtt-80bb-open-utg");
    expect(chrome.libraryNoZeroEv, "the switch is not undone by a depth").toBe(true);
    const trimmed80 = notation();

    // Not "it differs from the hundred": an early open's profitable core barely
    // moves between depths, because the hands that move are exactly the ones
    // this leaves out. What has to hold is that the eighty came in trimmed -
    // which is told by turning the switch off and watching it grow.
    trim.click();
    app.render();
    expect(state().players[state().active].chart).toBe("mtt-80bb-open-utg");
    expect(notation(), "the depth arrived trimmed").not.toBe(trimmed80);
    expect(state().players[state().active].percent).toBeGreaterThan(16);
  }, 60000);

  test("dead cards, ticked flops and a pass all speak about the same flops", async () => {
    const app = await open();
    type(app, "AhKh");
    app.render();

    tickFlops(app, "A high");
    const wide = state().filteredFlops;
    expect(app.flops.textContent).toContain(`${wide.toLocaleString()} of 22,100 flops`);

    // Holding two aces yourself takes ace-high flops off the table, and every
    // panel that counts them has to say the same number.
    card(app.strip, "As");
    card(app.strip, "Ad");
    app.render();
    const narrow = state().filteredFlops;
    expect(narrow).toBeLessThan(wide);
    expect(app.flops.textContent).toContain(narrow.toLocaleString());

    // The pass is over those flops and no others.
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(chrome.preflop!.flops).toBe(narrow);
    // Having run, there is nothing to ask for: the button is gone. Running it
    // again would hand back the same answer, since the pass is kept under what
    // it was a pass over.
    expect(app.stats.querySelector<HTMLElement>(".filter-toggle")!.hidden).toBe(true);
    card(app.strip, "Ad");
    app.render();
    expect(chrome.preflop, "moving a dead card retires the pass").toBeNull();
    expect(app.stats.querySelector(".filter-toggle")!.textContent).toContain(
      state().filteredFlops.toLocaleString(),
    );
  }, 60000);

  test("the flops panel deals from what is ticked, and the ticks wait for the board to clear", async () => {
    const app = await open();
    tickFlops(app, "Monotone");
    tickFlops(app, "A high");
    const picked = state().filteredFlops;
    expect(picked).toBeGreaterThan(0);

    // Dealing from the panel deals one of the flops the reader chose.
    app.flops.querySelector<HTMLButtonElement>(".deal-any")!.click();
    app.render();
    const cards = state().boardCards;
    expect(cards).toHaveLength(3);
    expect(new Set(cards.map((name) => name[1])).size, "monotone").toBe(1);
    expect(
      cards.some((name) => name.startsWith("A")),
      "ace high",
    ).toBe(true);

    // With a flop on the table there is nothing to average over, so the ticks
    // go away - and they are put away rather than thrown away.
    expect(
      Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-pick")).every((p) => p.hidden),
    ).toBe(true);
    expect(state().flopGroups).toEqual(["suits/monotone", "high-card/A"]);

    app.board.querySelector<HTMLButtonElement>(".board-clear")!.click();
    app.render();
    expect(state().board).toBe("");
    expect(flopRow(app, "Monotone").classList.contains("picked")).toBe(true);
    expect(state().filteredFlops).toBe(picked);
  }, 60000);

  test("a link carries the ticked flops along with the seats and the hand", async () => {
    const app = await open();
    type(app, "AA,KK");
    seats2(app)[1].click();
    app.render();
    type(app, "22+,A2s+");
    app.render();

    // A hand, a second range, and a narrowing: three things added at different
    // times to the same link.
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "Qs");
    card(app.strip, "Qh");
    app.render();
    seats2(app)[0].click();
    app.render();
    tickFlops(app, "Two-tone");
    const before = {
      seats: state().players.length,
      hand: state().players[2].hand,
      groups: [...state().flopGroups],
      flops: state().filteredFlops,
      range: notation(),
    };

    const link = snapshot();
    restore(link);
    app.render();
    expect(state().players).toHaveLength(before.seats);
    expect(state().players[2].hand).toBe(before.hand);
    expect(state().flopGroups).toEqual(before.groups);
    expect(state().filteredFlops).toBe(before.flops);
    expect(notation()).toBe(before.range);
    expect(flopRow(app, "Two-tone").classList.contains("picked")).toBe(true);
  }, 60000);

  test("a seat holding a hand cannot be edited, and the flops can still be narrowed", async () => {
    const app = await open();
    type(app, "AhKh");
    app.render();

    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "As");
    card(app.strip, "Ks");
    app.render();
    seats2(app)[2].click();
    app.render();
    expect(state().editable).toBe(false);

    // The narrowing belongs to the table rather than to a seat, so a seat with
    // nothing to edit is no reason for it to stop working.
    tickFlops(app, "Monotone");
    expect(state().flopGroups).toEqual(["suits/monotone"]);
    const monotone = state().filteredFlops;

    // And the hand is a range of one, so its pass is cheap and just runs.
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(chrome.preflop!.flops).toBe(monotone);
    // One suited hand on three of a suit is a flush rather often.
    expect(chrome.preflop!.rows.find((row) => row.key === "flush")!.fraction).toBeGreaterThan(0.1);
  }, 60000);
});
