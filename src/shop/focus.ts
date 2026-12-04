/**
 * The focus after a click on a link to a part of the shop page ("Continue: your details" to
 * #details, "See your order" to #order). The browser first scrolls to the part, with the room that
 * the page's scroll-padding-top leaves under the sticky header (globals.css), and then moves the
 * focus to it; a section cannot take the focus, so the browser gives it to the page instead. The
 * heading of the part takes the focus once the browser is done: on the next task, without scrolling
 * (preventScroll), so the scroll stays where the browser put it and the address keeps its plain
 * #order or #details. (A focus set during the click itself would be taken away again by the browser.)
 *
 * The jump also adds an entry to the browser history, and that entry has no state. The Next.js
 * router ignores a Back or Forward to an entry without its own state: after a visit to another page
 * of the site, Back would show /shop#details in the address but leave the other page on the screen.
 * So the new entry gets the state of the entry the click started from, read during the click (before
 * the browser's jump). Next.js lets a state of its own (with __NA) through unchanged; any other state
 * is left as it is.
 */
export function focusAfterJump(headingId: string): void {
  const kept = window.history.state as { __NA?: unknown } | null;
  setTimeout(() => {
    if (window.history.state === null && kept?.__NA) window.history.replaceState(kept, '');
    document.getElementById(headingId)?.focus({ preventScroll: true });
  }, 0);
}
