/**
 * The focus after a click on a link to a part of the shop page ("Continue: your details" to
 * #details, "See your order" to #order). The browser first scrolls to the part, with the room that
 * :target leaves under the sticky header (globals.css), and then moves the focus to it; a section
 * cannot take the focus, so the browser gives it to the page instead. The heading of the part takes
 * the focus once the browser is done: on the next task, without scrolling (preventScroll), so the
 * scroll stays where the browser put it and the address keeps its plain #order or #details.
 * (A focus set during the click itself would be taken away again by the browser.)
 */
export function focusAfterJump(headingId: string): void {
  setTimeout(() => document.getElementById(headingId)?.focus({ preventScroll: true }), 0);
}
