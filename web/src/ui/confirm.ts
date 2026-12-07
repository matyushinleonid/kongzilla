/**
 * Asking before doing something that cannot be taken back.
 *
 * The session lives in the address and the address is rewritten in place, so
 * neither Back nor a reload brings a wiped session back. That is what earns a
 * question; nothing else in the app asks one.
 *
 * The app's own dialog rather than the browser's `confirm()`: that one stops
 * the page, cannot be styled to the theme, and is the kind of box a browser
 * lets a reader switch off for a site, after which it answers yes to
 * everything without asking.
 */

interface Question {
  /** The heading: the action, as a question. */
  title: string;
  /** What will go, said plainly. */
  body: string;
  /** The word on the button that does it. */
  confirm: string;
}

/** The question on screen, if one is: asking twice gets the same answer. */
let asking: Promise<boolean> | null = null;

/**
 * Asks, and resolves to whether the reader said yes.
 *
 * Cancel holds the focus, so a stray Enter after the key that opened this
 * keeps the session rather than wiping it - the safe answer is the default
 * one. Escape and a press outside the box are no as well.
 */
export function confirmAction(question: Question): Promise<boolean> {
  if (asking) return asking;
  asking = new Promise<boolean>((resolve) => {
    const backdrop = document.createElement("div");
    backdrop.className = "sheet-backdrop";

    const sheet = document.createElement("div");
    sheet.className = "sheet confirm-sheet";
    sheet.setAttribute("role", "alertdialog");
    sheet.setAttribute("aria-modal", "true");
    sheet.setAttribute("aria-label", question.title);

    const head = document.createElement("div");
    head.className = "sheet-head";
    const title = document.createElement("h2");
    title.textContent = question.title;
    head.append(title);

    const body = document.createElement("p");
    body.className = "confirm-body";
    body.textContent = question.body;

    const foot = document.createElement("div");
    foot.className = "save-actions";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "btn confirm-cancel";
    cancel.textContent = "Cancel";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.className = "btn confirm-yes";
    yes.textContent = question.confirm;
    foot.append(cancel, yes);

    sheet.append(head, body, foot);
    backdrop.append(sheet);
    document.body.append(backdrop);

    // Every key stops here, wherever the focus has wandered to - a press on
    // the box's text sends it to the page. Behind a question the app's own
    // keys would go on working, R dealing a flop under a box asking whether to
    // wipe it. Enter and Space still press the focused button: that is the
    // browser's doing, and stopping the event on its way does not stop it.
    const onKey = (event: KeyboardEvent) => {
      event.stopImmediatePropagation();
      if (event.key === "Escape") {
        event.preventDefault();
        done(false);
      } else if (event.key === "Tab") {
        // Two buttons are all there is to reach.
        event.preventDefault();
        (document.activeElement === cancel ? yes : cancel).focus();
      } else if (!sheet.contains(document.activeElement)) {
        event.preventDefault();
      }
    };
    window.addEventListener("keydown", onKey, true);

    const done = (answer: boolean) => {
      window.removeEventListener("keydown", onKey, true);
      backdrop.remove();
      asking = null;
      resolve(answer);
    };

    cancel.addEventListener("click", () => done(false));
    yes.addEventListener("click", () => done(true));
    backdrop.addEventListener("pointerdown", (event) => {
      if (event.target === backdrop) done(false);
    });

    cancel.focus();
  });
  return asking;
}
