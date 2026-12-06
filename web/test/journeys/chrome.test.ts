// @vitest-environment jsdom
/**
 * The parts of the app that are not the analysis.
 *
 * The keys, the link a session travels in, what happens when something is
 * wrong, a seat with nothing in it, the pass over every flop there is, and a
 * finger instead of a mouse. Small things, and all of them things a reader
 * meets on their way to the analysis rather than inside it.
 */

import { describe, expect, test, vi } from "vitest";

import { chrome, mutate, restore, snapshot, state, statDefs } from "../../src/store";
import {
  type App,
  useApp,
  card,
  cell,
  classIndex,
  finger,
  headButton,
  open,
  reading,
  row,
  seats2,
  streets,
  swatch,
  tap,
  type,
} from "./driving";

useApp();

describe("the keyboard", () => {
  test("one key does nothing anyone needs, and says so in the sheet", async () => {
    const app = await open();
    expect(app.mascotShown()).toBe(false);

    app.press("a");
    expect(app.mascotShown()).toBe(true);

    // Typing into the range box is typing, not pressing keys at the app: an
    // easter egg that fires while someone spells out A2s+ is a bug.
    const notation = app.range.querySelector<HTMLTextAreaElement>(".notation")!;
    notation.dispatchEvent(new window.Event("focus"));
    notation.dispatchEvent(new window.KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(app.mascotShown()).toBe(true);
    notation.dispatchEvent(new window.Event("blur"));

    // It is in the sheet like everything else, under a heading of its own,
    // because a key that does something has to be findable.
    app.press("?");
    const listed = Array.from(app.sheet.querySelectorAll("kbd")).map((key) => key.textContent);
    expect(listed).toContain("A");
    const headings = Array.from(app.sheet.querySelectorAll(".sheet-group .sub-title")).map(
      (node) => node.textContent,
    );
    expect(headings).toContain("Other");
    expect(app.sheet.textContent).toContain("Show a girl");
    app.press("Escape");
  }, 30000);

  test("the keys work on a keyboard that is not typing latin", async () => {
    const app = await open();
    type(app, "AA,KK");

    // A Cyrillic layout types ф where the shortcuts say R, so the character is
    // no use and the key has to be recognised by where it sits.
    app.press("к", { code: "KeyR" });
    expect(state().boardCards, "R deals a flop from any layout").toHaveLength(3);

    // The same for a modifier combination, which is where this bites hardest:
    // Alt+S on a Mac types ß even in English.
    mutate((engine) => engine.setBoard("Kh 7d 2c"));
    app.render();
    app.press("ы", { code: "KeyS", altKey: true });
    app.render();
    expect(state().filtersEnabled).toBe(false);

    // And a Latin layout that moves the letters about is still read by its
    // letters: on AZERTY the cap marked A is where Q sits, and it means A.
    app.press("a", { code: "KeyQ" });
    expect(app.mascotShown()).toBe(true);
    app.press("q", { code: "KeyA" });
    expect(app.mascotShown(), "the cap marked Q is not the cap marked A").toBe(true);
  }, 30000);

  test("carries a whole session without touching the mouse", async () => {
    const app = await open();
    type(app, "AA,KK");

    app.press("r");
    expect(state().boardCards).toHaveLength(3);
    expect(state().street).toBe("flop");

    app.press("Tab");
    expect(chrome.showCombos).toBe(true);
    app.press("Tab");

    app.press("1");
    expect(state().filtersEnabled).toBe(true);
    app.press("1");
    expect(state().filtersEnabled).toBe(false);

    app.press("s");
    expect(state().active).toBe(1);
    app.press("s");
    expect(state().active).toBe(0);

    app.press("]");
    expect(chrome.output).toBe("overlap");
    app.press("[");
    expect(chrome.output).toBe("groups");

    app.press("s", { altKey: true });
    expect(
      state()
        .groupShares.slice(1)
        .every((share) => share === 0),
    ).toBe(true);

    app.press("Backspace");
    expect(state().board).toBe("");

    app.press("?");
    expect(app.sheet.hidden).toBe(false);
    app.press("Escape");
    expect(app.sheet.hidden).toBe(true);
  });
});

describe("being told when something is wrong", () => {
  test("a range that is not a range is refused, and said so", async () => {
    const app = await open();
    const was = state().players[state().active].notation;
    expect(app.toast.hidden).toBe(true);

    // The box takes anything; the engine takes only a range. What it does not
    // take has to come back as a sentence rather than as nothing happening.
    const notation = app.range.querySelector<HTMLTextAreaElement>(".notation")!;
    notation.dispatchEvent(new window.Event("focus"));
    notation.value = "AKz, 99";
    notation.dispatchEvent(new window.Event("blur"));
    app.render();

    expect(app.toast.hidden, "a refusal nobody sees is a refusal nobody understands").toBe(false);
    expect(app.toast.textContent).toMatch(/AKz|range|parse/i);
    // And the range it could not read is not the range it throws away.
    expect(state().players[state().active].notation).toBe(was);
    expect(app.range.querySelectorAll(".cell")).toHaveLength(169);

    // The message goes by itself; it is not a dialog to be dismissed.
    await vi.waitFor(() => expect(app.toast.hidden).toBe(true), { timeout: 6000 });

    // A board that is not a board is refused the same way.
    mutate((engine) => engine.setBoard("Zz 7h 2c"));
    app.render();
    expect(app.toast.hidden).toBe(false);
    expect(state().board).toBe("");
    app.teardown();
  }, 30000);

  test("a key that did something says what, in the same place", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    // The clipboard is the browser's, and jsdom has none worth the name.
    const written: string[] = [];
    Object.defineProperty(window.navigator, "clipboard", {
      configurable: true,
      value: { writeText: (text: string) => (written.push(text), Promise.resolve()) },
    });

    app.press("t");
    await vi.waitFor(() => expect(written).toHaveLength(1));
    expect(app.toast.hidden).toBe(false);
    expect(app.toast.textContent).toMatch(/copied/i);
    app.teardown();
  }, 30000);
});

describe("a seat nobody has typed a range into", () => {
  test("settles instead of asking for a pass it cannot record", async () => {
    const app = await open();
    type(app, "22+, A2s+, KTo+");
    app.strip.querySelector<HTMLButtonElement>(".deal-hand")!.click();
    app.render();
    card(app.strip, "Tc");
    card(app.strip, "Td");
    app.render();

    // The empty seat between them. A pass over no hands is free, so the app
    // runs it without asking - and used to have nothing to show for it
    // afterwards, so it asked again, and again: the button and the note
    // blinked for as long as the reader sat here.
    seats2(app)[1].click();
    app.render();
    expect(state().players[state().active].combos).toBe(0);
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 10000 });

    // And it stays settled: no second run, no third.
    const running: boolean[] = [];
    for (let tick = 0; tick < 12; tick += 1) {
      await new Promise((rest) => setTimeout(rest, 60));
      app.render();
      running.push(chrome.preflopRunning);
    }
    expect(running.some(Boolean), "a pass that keeps running is a panel that blinks").toBe(false);
    expect(chrome.preflop).not.toBeNull();
    app.teardown();
  }, 30000);
});

describe("the equity readout in the strip", () => {
  const who = (app: App) => app.strip.querySelector(".equity-who")!.textContent ?? "";
  const lines = (app: App) =>
    Array.from(app.strip.querySelectorAll<HTMLElement>(".equity-line")).map(
      (line) => line.textContent ?? "",
    );

  test("the range you have open goes first, whichever seat it is", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "AA");
    seats2(app)[1].click();
    app.render();
    type(app, "KK");
    app.render();

    const percent = (line: string) => Number(/([\d.]+)%/.exec(line)![1]);

    // On B: the numbers are B's, and the heading says so in that order. Kings
    // have flopped a set here, so they are a long way ahead.
    expect(who(app)).toBe("Range B vs Range A");
    const theirs = percent(lines(app)[0]);
    expect(theirs).toBeGreaterThan(80);

    // On A: the same pot read from the other side, which is the other answer.
    seats2(app)[0].click();
    app.render();
    expect(who(app)).toBe("Range A vs Range B");
    const mine = percent(lines(app)[0]);
    expect(mine).toBeLessThan(20);
    expect(mine + theirs).toBeCloseTo(100, 1);
    app.teardown();
  }, 30000);

  test("with three in the pot it also says how the named pair is doing", async () => {
    const app = await open();
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    type(app, "AA");
    seats2(app)[1].click();
    app.render();
    type(app, "KK");
    app.strip.querySelector<HTMLButtonElement>(".seat-add")!.click();
    app.render();
    seats2(app)[2].click();
    app.render();
    type(app, "72o");
    seats2(app)[0].click();
    app.render();

    // Three ways: one line each, the open one first.
    expect(who(app)).toBe("3-way");
    expect(lines(app)[0]).toMatch(/^Range A/);
    const threeWay = lines(app).length;

    // Against the whole pot is one question; against one of them is another,
    // and the reader has already named which over in the output panel. So it
    // is answered here as a line rather than by swapping the panel over.
    const versus = app.output.querySelector<HTMLButtonElement>(".versus-output")!;
    versus.click();
    app.render();
    expect(state().versusSeat).not.toBeNull();
    const pair = app.strip.querySelector<HTMLElement>(".equity-pair");
    expect(pair, "the named pair gets a line of its own").not.toBeNull();
    expect(pair!.textContent).toMatch(/^vs Range B:\s*[\d.]+%$/);
    expect(lines(app)).toHaveLength(threeWay + 1);
    // Aces against kings alone on a board of kings is not the three-way number.
    expect(pair!.textContent).not.toBe(lines(app)[0]);

    // And back to the whole pot, the extra line goes.
    while (state().versusSeat !== null) {
      versus.click();
      app.render();
    }
    expect(app.strip.querySelector(".equity-pair")).toBeNull();
    app.teardown();
  }, 30000);
});

describe("the one nobody is told about", () => {
  test("arrives on a key, and is not fetched until she is asked for", async () => {
    const app = await open();
    // The picture is a quarter of a megabyte, and everybody pays for the
    // markup while nobody should pay for the picture until they press the key.
    expect(app.mascot.querySelector("img"), "not built before the key").toBeNull();
    expect(app.mascot.hidden).toBe(true);

    app.press("a");
    expect(app.mascot.hidden).toBe(false);
    expect(app.mascot.querySelector("img")).not.toBeNull();

    // A press anywhere sends her away - and she fades, so she is still in the
    // tree for a moment after.
    finger(app.mascot, "pointerdown");
    await vi.waitFor(() => expect(app.mascot.hidden).toBe(true), { timeout: 3000 });

    // Asking again costs nothing: it is the same picture, not a second one.
    app.press("a");
    expect(app.mascot.hidden).toBe(false);
    expect(app.mascot.querySelectorAll("img")).toHaveLength(1);

    // Escape closes her like everything else the app puts over the page.
    app.press("Escape");
    await vi.waitFor(() => expect(app.mascot.hidden).toBe(true), { timeout: 3000 });
    app.teardown();
  }, 30000);
});

describe("sharing a session", () => {
  test("a link carries the board, the painting and the filters", async () => {
    const app = await open();
    type(app, "AA,KK,QQ");
    card(app.board, "Kh");
    card(app.board, "7h");
    card(app.board, "2c");
    headButton(app.stats, "Clear").click();
    app.render();
    swatch(app, "red").click();
    row(app, "set").click();
    app.render();
    // And one hand out of a category by hand, so a gear has to survive too.
    row(app, "set").dispatchEvent(
      new window.MouseEvent("pointerdown", { bubbles: true, shiftKey: true }),
    );
    app.render();
    app.range.querySelector<HTMLButtonElement>(".edit-strip .combo-chip")!.click();
    app.render();
    streets(app)[0].click();
    app.render();

    const before = {
      board: state().board,
      notation: state().players[state().active].notation,
      pass: state().passFraction,
      mark: reading(app, "set").mark,
      street: streets(app)[0].textContent,
      shares: [...state().groupShares],
    };
    expect(before.mark).toBe("mixed");
    expect(before.pass).toBeLessThan(1);

    // The link is the session, so reopening from it has to land on the same
    // screen - including the parts nothing else could re-derive.
    const packed = snapshot();
    const reopened = await open();
    restore(packed);
    reopened.render();

    expect(state().board).toBe(before.board);
    expect(state().players[state().active].notation).toBe(before.notation);
    expect(state().passFraction).toBeCloseTo(before.pass, 9);
    expect(reading(reopened, "set").mark).toBe("mixed");
    expect(streets(reopened)[0].textContent).toBe(before.street);
    expect([...state().groupShares]).toEqual(before.shares);
  });

  test("a malformed link is refused without taking the app down", async () => {
    const app = await open();
    const was = state().players[state().active].notation;

    // A link somebody has edited by hand is reported, not thrown: losing the
    // session you are working on because a link was wrong is the worst of both.
    restore("{ not json");
    app.render();
    expect(state().players[state().active].notation).toBe(was);
    expect(app.range.querySelectorAll(".cell")).toHaveLength(169);

    // And one that parses but describes nonsense is refused the same way.
    restore('{"version":1,"board":"Zz 7h 2c","dead":"","active":0,"players":[]}');
    app.render();
    expect(state().players[state().active].notation).toBe(was);
  });
});

describe("over every flop at once", () => {
  test("reports how often one hand hits, with nothing on the board", async () => {
    const app = await open();
    // One combination keeps the pass over 22,100 flops quick.
    type(app, "AhKh");
    expect(state().board).toBe("");
    expect(app.stats.classList.contains("preflop-mode")).toBe(true);

    const button = app.stats.querySelector<HTMLButtonElement>(".filter-toggle")!;
    expect(button.textContent).toMatch(/Calculate over all 22,100 flops/);

    // The ladder is there to be marked before the pass has run.
    row(app, "top pair").click();
    app.render();
    expect(state().checkmarks[statDefs.find((d) => d.key === "top-pair")!.index]).toBe(true);
    expect(row(app, "top pair").querySelector(".filter-mark")!.textContent).toBe("✓");

    button.click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();

    // Ace-king suited makes top pair or better on rather a lot of flops.
    expect(chrome.preflop!.hit).toBeGreaterThan(0.2);
    expect(chrome.preflop!.hit).toBeLessThan(0.6);
    expect(app.stats.querySelector(".effective")!.textContent).toMatch(
      /Hits \d+\.\d\d% of the time/,
    );
    expect(reading(app, "flushdraw").value).toMatch(/^\d+\.\d%$/);
  }, 60000);

  test("a tick asks the question, and asking it twice does not re-run the pass", async () => {
    const app = await open();
    type(app, "AhKh");

    // Nothing ticked: the panel says what the number would be about rather
    // than reporting a hit rate of nought.
    const foot = () => app.stats.querySelector(".effective")!.textContent ?? "";
    expect(foot()).toMatch(/averaged over every one of them/);

    // A tick before the pass has run is a question about a pass, so it asks
    // for one. Before this, the mark went on and not one number moved.
    row(app, "top pair").click();
    app.render();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    const withTopPair = chrome.preflop!.hit;
    expect(withTopPair).toBeGreaterThan(0.2);
    expect(foot()).toMatch(/Hits \d+\.\d\d% of the time/);

    // A second tick re-reads the pass instead of walking 22,100 flops again:
    // which statistics count as a hit does not change what the range does.
    const rows = statDefs
      .filter((definition) => !row(app, definition.label).hidden)
      .map((definition) => reading(app, definition.label).value);
    row(app, "two pair").click();
    app.render();
    expect(chrome.preflopRunning, "no second pass").toBe(false);
    expect(chrome.preflop, "the pass is still on screen").not.toBeNull();
    const both = chrome.preflop!.hit;
    expect(both).toBeGreaterThan(withTopPair);
    // The per-row numbers are about the range, not about the ticks, so they
    // do not move at all.
    const after = statDefs
      .filter((definition) => !row(app, definition.label).hidden)
      .map((definition) => reading(app, definition.label).value);
    expect(after).toEqual(rows);

    // Two rungs of the made-hand ladder cannot both be true of one hand, so
    // ticking both adds up exactly.
    row(app, "top pair").click();
    app.render();
    const twoPairAlone = chrome.preflop!.hit;
    expect(twoPairAlone + withTopPair).toBeCloseTo(both, 6);

    // Unticking everything leaves the question rather than a hit rate of nought.
    row(app, "two pair").click();
    app.render();
    expect(foot()).toMatch(/Tick the statistics that count as hitting/);

    // And changing the range does retire the pass, because it was a pass over
    // that range.
    row(app, "top pair").click();
    app.render();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    type(app, "AhQh");
    app.render();
    expect(chrome.preflop).toBeNull();
    expect(foot()).toMatch(/averaged over every one of them/);
  }, 60000);

  test("a pass that costs nothing runs itself; one that costs a second waits", async () => {
    const app = await open();
    const button = () => app.stats.querySelector<HTMLButtonElement>(".filter-toggle")!;
    const numbers = () => reading(app, "flushdraw").value;

    // One hand against every flop is twenty thousand classifications. Nobody
    // should have to ask for that, and nobody is asked.
    type(app, "AhKh");
    app.render();
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(numbers()).toMatch(/^\d+\.\d%$/);
    expect(button().hidden, "nothing left to ask for").toBe(true);

    // Every hand against every flop is twenty-six million, which is seconds of
    // a page that cannot be typed into. That one is asked for.
    type(app, "22+, A2+, K2+, Q2+, J2+, T2+, 92+, 82+, 72+, 62+, 52+, 42+, 32+");
    app.render();
    expect(chrome.preflop).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 600));
    app.render();
    expect(chrome.preflop, "still waiting to be asked").toBeNull();
    expect(button().textContent).toMatch(/Calculate over all 22,100 flops/);

    // Narrow the flops and the same range becomes cheap, so it stops asking.
    // Monotone alone is not enough - every hand against eleven hundred flops is
    // still a million and a half - which is the budget doing its job rather
    // than a round number nobody checked.
    const tickFlops = (label: string) => {
      const row = Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
        (candidate) => candidate.querySelector(".flop-label")?.textContent === label,
      )!;
      row.querySelector<HTMLButtonElement>(".flop-pick")!.click();
      app.render();
    };
    tickFlops("Monotone");
    expect(chrome.preflop, "a million and a half is still worth asking about").toBeNull();
    tickFlops("A high");
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(chrome.preflop!.flops).toBe(state().filteredFlops);
    // A suited hand is a flush far more often on three of a suit, which is the
    // pass really having been over those flops rather than all of them.
    expect(chrome.preflop!.rows.find((row) => row.key === "flush")!.fraction).toBeGreaterThan(0.02);
  }, 90000);

  test("changing how hands are classified asks the pass again rather than emptying it", async () => {
    const app = await open();
    const button = () => app.stats.querySelector<HTMLButtonElement>(".filter-toggle")!;
    const backdoor = () => reading(app, "2 crd bckdr fd").value;

    type(app, "AhKs");
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(button().hidden).toBe(true);
    const before = backdoor();

    // The setting changes how every hand of the pass was classified, so the
    // pass cannot be re-read - it has to be run again. Retiring it and waiting
    // to be asked emptied the panel and put the button back, which reads as the
    // checkbox having broken something.
    app.menubar.querySelector<HTMLInputElement>("input[type=checkbox]")!.click();
    await vi.waitFor(() => expect(chrome.preflop).not.toBeNull(), { timeout: 30000 });
    app.render();
    expect(button().hidden, "nothing to ask for: it asked itself").toBe(true);
    expect(backdoor()).toBe(before);

    // And the rows the setting is about now have numbers in them, where before
    // they were not shown at all.
    expect(reading(app, "1 crd bdfd high").value).toMatch(/^\d+\.\d%$/);
    expect(Number.parseFloat(reading(app, "1 crd bdfd high").value)).toBeGreaterThan(0);
  }, 60000);

  test("each seat keeps its own pass, so comparing two costs one run each", async () => {
    const app = await open();
    const button = () => app.stats.querySelector<HTMLButtonElement>(".filter-toggle")!;
    const run = async () => {
      button().click();
      await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
      app.render();
    };

    type(app, "AhKh");
    await run();
    const suited = reading(app, "flushdraw").value;
    expect(suited).toMatch(/^\d+\.\d%$/);

    // The other seat has not been looked at, so it offers to look.
    seats2(app)[1].click();
    app.render();
    expect(chrome.preflop).toBeNull();
    expect(button().textContent).toMatch(/Calculate over all/);
    type(app, "AhKd");
    await run();
    const offsuit = reading(app, "flushdraw").value;
    expect(offsuit).not.toBe(suited);

    // Back to the first, and its answer is still on screen. Before this, the
    // pass was thrown away on the way out and had to be run a second time to
    // read the same two numbers side by side.
    seats2(app)[0].click();
    app.render();
    expect(chrome.preflop, "the pass came back with the seat").not.toBeNull();
    expect(reading(app, "flushdraw").value).toBe(suited);
    expect(button().hidden, "and needs no asking for").toBe(true);
  }, 90000);

  test("ticking flop groups narrows the pass, and the narrowing outlives the seat", async () => {
    const app = await open();
    const flopRow = (label: string) =>
      Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
        (candidate) => candidate.querySelector(".flop-label")?.textContent === label,
      )!;
    const pick = (label: string) => flopRow(label).querySelector<HTMLButtonElement>(".flop-pick")!;
    const button = () => app.stats.querySelector<HTMLButtonElement>(".filter-toggle")!;

    type(app, "AhKh");
    expect(button().textContent).toMatch(/all 22,100 flops/);

    // Tick monotone: the pass is now over those flops, and every panel that
    // says how many says the same number.
    pick("Monotone").click();
    app.render();
    expect(state().flopGroups).toEqual(["suits/monotone"]);
    const monotone = state().filteredFlops;
    expect(monotone).toBeGreaterThan(0);
    expect(monotone).toBeLessThan(22_100);
    expect(button().textContent).toContain(monotone.toLocaleString());
    expect(app.flops.textContent).toContain(`${monotone.toLocaleString()} of 22,100 flops`);

    button().click();
    await vi.waitFor(() => expect(chrome.preflopRunning).toBe(false), { timeout: 30000 });
    app.render();
    expect(chrome.preflop!.flops).toBe(monotone);
    // Ace-king suited flops a flush on three of its own suit rather often, and
    // essentially never across all flops - which is the point of narrowing.
    expect(chrome.preflop!.rows.find((r) => r.key === "flush")!.fraction).toBeGreaterThan(0.05);

    // The question belongs to the table: the other seat is asked the same one.
    seats2(app)[1].click();
    app.render();
    expect(state().filteredFlops).toBe(monotone);
    expect(button().textContent).toContain(monotone.toLocaleString());

    // Putting them all back is one press, and the summary says so again.
    app.flops.querySelector<HTMLButtonElement>(".pick-clear")!.click();
    app.render();
    expect(state().flopGroups).toEqual([]);
    expect(app.flops.textContent).toContain("22,100 flops");
  }, 90000);

  test("a row says what it is worth under the other headings, and empty ones cannot be ticked", async () => {
    const app = await open();
    const flopRow = (label: string) =>
      Array.from(app.flops.querySelectorAll<HTMLElement>(".flop-row")).find(
        (candidate) => candidate.querySelector(".flop-label")?.textContent === label,
      )!;
    const pick = (label: string) => flopRow(label).querySelector<HTMLButtonElement>(".flop-pick")!;
    const bars = (label: string) => {
      const row = flopRow(label);
      return {
        kept: row.querySelector<HTMLElement>(".bar")!.style.width,
        lost: row.querySelector<HTMLElement>(".bar-lost")!.style.width,
        value: row.querySelector(".stat-value")!.textContent,
      };
    };

    // Nothing ticked is every flop, exactly as before the ticking existed: a
    // full bar and nothing faded behind it.
    expect(bars("Trips").lost).toBe("0%");
    expect(pick("Trips").disabled).toBe(false);
    const rainbow = bars("Rainbow");
    expect(rainbow.lost).toBe("0%");
    const unpairedBefore = Number.parseFloat(bars("Unpaired").kept);

    // Tick monotone. A monotone flop cannot be trips - three of a rank is three
    // of three suits - so that row keeps nothing and stops offering itself.
    pick("Monotone").click();
    app.render();
    expect(bars("Trips").kept).toBe("0%");
    expect(bars("Trips").lost).not.toBe("0%");
    expect(pick("Trips").disabled).toBe(true);
    expect(flopRow("Trips").classList.contains("shut-out")).toBe(true);

    // Its own heading is left alone, so the reader can still see what the other
    // suits would give them and swap the tick for another.
    expect(bars("Rainbow")).toEqual(rainbow);
    expect(pick("Rainbow").disabled).toBe(false);
    // And the ticked row stays pressable, or there would be no way back.
    expect(pick("Monotone").disabled).toBe(false);

    // Every other heading is now counted over monotone flops: what survives is
    // solid, what the tick cost is faded behind it, and the two together are
    // still the group's share of all 22,100 - which is what lets the rows go
    // on being read against each other.
    const unpaired = bars("Unpaired");
    expect(Number.parseFloat(unpaired.kept)).toBeGreaterThan(0);
    expect(Number.parseFloat(unpaired.kept)).toBeLessThan(unpairedBefore);
    expect(Number.parseFloat(unpaired.kept) + Number.parseFloat(unpaired.lost)).toBeCloseTo(
      unpairedBefore,
      1,
    );

    // What a row says in words has to be a share of something the row names.
    // It used to put the percentage in one sentence with the group's own total,
    // which it is not a share of: 936 rainbow flops out of 8,788 read as 50%
    // and was not.
    const paired = flopRow("Paired, top card").title;
    expect(paired).toMatch(/1,872 Paired, top card flops in all/);
    const [, part, percent, whole] = paired.match(
      /([\d,]+) of them also match[^,]+, which is ([\d.]+)% of the ([\d,]+) flops/,
    )!;
    const asNumber = (text: string) => Number(text.replace(/,/g, ""));
    expect((asNumber(part) / asNumber(whole)) * 100).toBeCloseTo(Number(percent), 1);
    // And the whole it names is what the other headings leave, which is the
    // monotone count here - not the 22,100 and not the group's own total.
    expect(asNumber(whole)).toBe(state().filteredFlops);

    // The solid parts of a heading add up to the flops the tick leaves, because
    // its groups divide those flops between them.
    const share = (label: string) => Number.parseFloat(bars(label).kept);
    const pairing = ["Unpaired", "Paired, top card", "Paired, bottom card", "Trips"];
    const selected = (state().filteredFlops / 22_100) * 100;
    expect(pairing.reduce((sum, label) => sum + share(label), 0)).toBeCloseTo(selected, 1);
  }, 60000);
});

describe("a finger rather than a mouse", () => {
  /**
   * What a phone does differently, tested where the difference lives.
   *
   * None of this needs layout: whether the page can scroll comes down to
   * whether the app takes the gesture, and taking it is an event handler
   * calling `preventDefault` or not. jsdom cannot scroll, so these check the
   * decision rather than the scrolling - the part that was wrong.
   */

  test("a touch that turns into a scroll paints nothing", async () => {
    const app = await open();
    // The app opens on a chart, so the cell has to be emptied before a press
    // can be seen to do anything.
    type(app, "");
    app.render();
    const target = cell(app, "AA");
    expect(state().classWeights[classIndex("AA")]).toBe(0);

    // The finger lands. Nothing happens yet, and - the whole point - the app
    // does not take the gesture, so the browser is still free to scroll with it.
    const down = finger(target, "pointerdown", { clientY: 100 });
    app.render();
    expect(down.defaultPrevented, "the app must not claim a touch on the way down").toBe(false);
    expect(state().classWeights[classIndex("AA")]).toBe(0);

    // The browser decides it was a scroll and says so. Nothing was pressed.
    finger(target, "pointermove", { clientY: 40 });
    finger(target, "pointercancel", { clientY: 40 });
    app.render();
    expect(state().classWeights[classIndex("AA")]).toBe(0);
  }, 30000);

  test("a tap paints the cell it lands on", async () => {
    const app = await open();
    type(app, "");
    app.render();
    tap(cell(app, "AA"));
    app.render();
    expect(state().classWeights[classIndex("AA")]).toBe(1);

    // And tapping it again takes it out, the same as clicking twice.
    tap(cell(app, "AA"));
    app.render();
    expect(state().classWeights[classIndex("AA")]).toBe(0);
  }, 30000);

  test("holding stands in for the shift key", async () => {
    vi.useFakeTimers();
    try {
      const app = await open();
      type(app, "");
      app.render();

      // There is no shift on a phone, and the suit breakdown is behind it. A
      // finger held still opens the same window, and does not paint on the way.
      finger(cell(app, "AA"), "pointerdown");
      vi.advanceTimersByTime(600);
      app.render();
      expect(chrome.suitCell).toBe(classIndex("AA"));
      expect(state().classWeights[classIndex("AA")], "a hold is not a press").toBe(0);

      // Letting go after a hold does not then also press: the gesture is spent.
      finger(cell(app, "AA"), "pointerup");
      app.render();
      expect(state().classWeights[classIndex("AA")]).toBe(0);

      // A finger that sets off before the hold is up is going somewhere, so it
      // is a scroll and not a hold.
      chrome.suitCell = null;
      finger(cell(app, "KK"), "pointerdown", { clientY: 200 });
      finger(cell(app, "KK"), "pointermove", { clientY: 150 });
      vi.advanceTimersByTime(600);
      app.render();
      expect(chrome.suitCell).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  }, 30000);

  test("holding a statistics row opens its combinations", async () => {
    vi.useFakeTimers();
    try {
      const app = await open();
      card(app.board, "Kh");
      card(app.board, "7d");
      card(app.board, "2c");
      type(app, "AA,KK");
      app.render();

      const target = row(app, "overpair");
      finger(target, "pointerdown");
      vi.advanceTimersByTime(600);
      app.render();
      expect(chrome.editing, "the same window shift-clicking opens").toBe(
        statDefs.find((definition) => definition.key === "overpair")!.index,
      );

      // The hint offers what this reader can actually do rather than a key they
      // have not got - which is decided by the screen, not by the row.
      expect(target.querySelector(".shift-hint")!.textContent).toMatch(/click for combos|hold for/);
    } finally {
      vi.useRealTimers();
    }
  }, 30000);
});
