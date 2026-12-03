/**
 * The list of example programs of the Drone simulator (MakeX Lebanon, Season 2027, the Drone
 * category, open to all ages): for each one its id, its title and its level - and the headings of
 * the three levels.
 *
 *   drone-first-hop       starter       First hop off the start pad
 *   drone-hop-helipad     starter       Hop over to the helipad
 *   drone-window-one      starter       Through window 1 and back
 *   drone-two-windows     intermediate  Two windows and a landing
 *   drone-red-hover       intermediate  Hover over each red ball
 *   drone-every-window    advanced      Every window, every red ball
 *
 * Every id starts with "drone-": the ids of the examples must be different across all games - the
 * owner's lists in content/simulator-codes.ts name an example by its id alone, so a line there
 * decides about one page only. The ids do not change when a title does.
 *
 * No title has a colon, and no title is a phrase of the screen (../members/client-guard.test.ts
 * looks for the titles in everything a browser gets, in any letter case): the screen may say
 * "window 1" or "the red balls", never a whole title. No id is a class name of the screen
 * (those begin with "drone-" too: "drone-app", "drone-stage" ...) or a storage key.
 *
 * =====================================================================================
 *  THIS FILE STAYS ON THE WEBSITE'S SERVER. NEVER IMPORT IT FROM THE SIMULATOR SCREEN.
 *
 *  The same rule as for the examples of every other game: not every visitor may know that every
 *  example exists, so the simulator screen holds no list of examples at all - not a title, not
 *  even the heading of a level. It asks the server, which answers with the cards and the
 *  headings this visitor may see. Nothing that runs in the browser (src/simulator/ui, anything
 *  with 'use client', a page of the website) may import this file or ./samples.ts.
 *
 *  The server hands them out through /api/simulator/unlock, to a request that names the game
 *  "drone" (see ../members/all-examples.ts and ../members/unlock.ts). Only
 *  ../members/all-examples.ts and ./samples.ts import this list; the guard test of the server
 *  (../members/client-guard.test.ts) fails when anything else does.
 * =====================================================================================
 *
 * To change the title or the level of an example, or the heading of a level, change it here:
 * ./samples.ts takes them from this file. The programs themselves and the texts that explain
 * them are in ./samples.ts.
 *
 * Plain TypeScript, no DOM, no Blockly, and no import of any other file.
 */

export type ExampleLevel = 'starter' | 'intermediate' | 'advanced';

/** The id, the title and the level of an example: what a card of the Examples window shows before it is opened. */
export interface ExampleCard {
  /** stable name, used by the server and by the tests; starts with "drone-" */
  id: string;
  title: string;
  level: ExampleLevel;
}

/** Every example, in the order of the Examples window (which groups them by level). */
export const SAMPLE_CATALOG: readonly ExampleCard[] = [
  { id: 'drone-first-hop', title: 'First hop off the start pad', level: 'starter' },
  { id: 'drone-hop-helipad', title: 'Hop over to the helipad', level: 'starter' },
  { id: 'drone-window-one', title: 'Through window 1 and back', level: 'starter' },
  { id: 'drone-two-windows', title: 'Two windows and a landing', level: 'intermediate' },
  { id: 'drone-red-hover', title: 'Hover over each red ball', level: 'intermediate' },
  { id: 'drone-every-window', title: 'Every window, every red ball', level: 'advanced' },
];

/** The id, title and level of one example. Throws for an id that is not on the list. */
export function exampleCard(id: string): ExampleCard {
  const card = SAMPLE_CATALOG.find((entry) => entry.id === id);
  if (!card) throw new Error(`"${id}" is not on the list of examples (drone/sample-catalog.ts).`);
  return { id: card.id, title: card.title, level: card.level };
}

/** The heading over the cards of one level in the Examples window. */
export interface ExampleLevelHeading {
  id: ExampleLevel;
  /** the word on the coloured label: "Starter" */
  title: string;
  /** the few words after it: what the examples of this level are about */
  about: string;
}

/**
 * The three levels, in the order of the Examples window. A heading is only to be sent together
 * with a card of that level: a visitor who may not see the advanced example does not get the
 * "Advanced" heading either. (The words after a heading are this game's own: no other game, and
 * no text of the screen, has them.)
 */
export const EXAMPLE_LEVELS: readonly ExampleLevelHeading[] = [
  { id: 'starter', title: 'Starter', about: 'take off, land, one window' },
  { id: 'intermediate', title: 'Intermediate', about: 'two windows, three red balls' },
  { id: 'advanced', title: 'Advanced', about: 'every mission and the bonus' },
];
