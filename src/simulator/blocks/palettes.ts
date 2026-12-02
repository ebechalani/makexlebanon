/**
 * A palette per game: which categories of blocks the editor of a game shows, and in which order.
 *
 * The block catalog (./catalog.ts) holds every block of the simulator. A game shows only the
 * blocks its robot can use - and only blocks that exist in real mBlock, plus (in Fire Rescue)
 * the Gripper shortcuts that were made for that game:
 *
 *   Fire Rescue   the mBot2 with the gripper: Servos, Gripper and the Colour Sensor at the claw;
 *                 no fan.
 *   Fire Chief    the mBot2 with a fan on DC motor port M1 and a colour sensor fixed to its
 *                 front (it has blocks of its own); no gripper, so no Servos, no Gripper
 *                 shortcuts and no Colour Sensor at the claw.
 *   Warehouse Sort   the same robot and the same blocks as Fire Rescue. Its mat has WHITE lines
 *                 on black, and its robot's Quad RGB sensor has learned that: one hover text
 *                 says so (PALETTE_TOOLTIPS below).
 *   Locker Room   the robot of Warehouse Sort (it carries a Team Box on top, which no block
 *                 touches): the same blocks, and the same hover texts about the white line and
 *                 the cubes; the colour sensor at the claw also reads the referee's colour card.
 *   Fire Fighter  the robot of Fire Rescue, part for part: the same blocks. Its mat has black
 *                 lines on white, as Fire Rescue's, so the line texts stay the catalog's; the
 *                 gripper takes cubes, so two hover texts say "a cube", as Warehouse Sort's do.
 *
 *   Fire Rescue Junior   another version of Fire Rescue (the same robot and field, fewer draws):
 *                 the palette of Fire Rescue, through GAME_VERSIONS below.
 *
 * The name of a palette is the id of its game (Game.id). To get the palette of a game:
 *
 *   paletteCategories('fire-chief')              the ids of its categories, in order
 *   paletteToolbox('fire-chief')                 the toolbox JSON for Blockly      (./toolbox.ts)
 *   paletteBlockTypes('fire-chief')              every block type of its categories (./toolbox.ts)
 *   createEditor(Blockly, div, { palette: 'fire-chief' })                          (./register.ts)
 *
 * A palette only decides what the editor OFFERS. Every block of the catalog stays known to
 * Blockly and to the interpreter in every game, so a program that was made in another game (or
 * loaded from a file) still shows and runs; a block for a part the robot does not have does
 * nothing and says so in the console.
 *
 *   Robot en fête 2027   Warehouse Sort in French: the palette and the hover texts of Warehouse
 *                 Sort, through LANGUAGE_VERSIONS below (in French: ./fr.ts).
 *   Logistique intelligente   the second simulator of Robot en fête 2027 (the regular mission of
 *                 MakeX Inspire 2024, in French only): the robot of Warehouse Sort, so the
 *                 categories of Warehouse Sort, as a palette of its own - it is no version of
 *                 Warehouse Sort (were it in LANGUAGE_VERSIONS, a program saved on its page would
 *                 be filed as a Warehouse Sort program). No English hover texts: the page is
 *                 French only, and its French ones are Warehouse Sort's (./register.ts
 *                 frenchPaletteTooltip).
 *
 *   Drone         the Drone simulator: no mBot2 at all. Its own category first (the drone
 *                 blocks, with their own start hat), then Control, Operators, Variables and My
 *                 Blocks - no Events (their hats are the CyberPi's), no Sensing, no CyberPi, no
 *                 Chassis. Three Control blocks get hover texts of their own: a drone in the air
 *                 hovers while a script waits and after "stop all", and its game is a run, not a
 *                 match (PALETTE_TOOLTIPS below; English only, the page is English).
 *
 * Plain data: no Blockly, no DOM.
 */
import { GRIPPER_SHORTCUT, type CategoryId } from './catalog';

/** The games that have a palette: the same words as Game.id. */
export type PaletteId = 'fire-rescue' | 'fire-chief' | 'warehouse-sort' | 'locker-room' | 'fire-fighter' | 'logistique-intelligente' | 'drone';

/** The palette an editor gets when no game is named (and for a game that has no palette of its own). */
export const DEFAULT_PALETTE: PaletteId = 'fire-rescue';

/** What every mBot2 game has: the CyberPi, the Scratch basics and the two drive motors. */
const COMMON: CategoryId[] = ['cyberpi', 'sensing', 'events', 'control', 'operators', 'variables', 'myblocks', 'chassis'];

/** The categories of each game's palette, in the order they are shown (mBlock order). */
export const PALETTES: Record<PaletteId, readonly CategoryId[]> = {
  'fire-rescue': [...COMMON, 'servo', 'gripper', 'quadrgb', 'ultrasonic', 'colorsensor'],
  'fire-chief': [...COMMON, 'extensionport', 'quadrgb', 'ultrasonic', 'frontcolorsensor'],
  'warehouse-sort': [...COMMON, 'servo', 'gripper', 'quadrgb', 'ultrasonic', 'colorsensor'],
  'locker-room': [...COMMON, 'servo', 'gripper', 'quadrgb', 'ultrasonic', 'colorsensor'],
  'fire-fighter': [...COMMON, 'servo', 'gripper', 'quadrgb', 'ultrasonic', 'colorsensor'],
  'logistique-intelligente': [...COMMON, 'servo', 'gripper', 'quadrgb', 'ultrasonic', 'colorsensor'],
  // (catalog order: the Drone category comes first, as a device's blocks do)
  drone: ['drone', 'control', 'operators', 'variables', 'myblocks'],
};

/**
 * Hover texts that are different in one game. The block is the same block everywhere; only what
 * it means in that game is different. In Warehouse Sort:
 *  - the lines are white on a black mat (the robot's Quad RGB sensor has learned that, see
 *    warehouse-sort/robot.ts), so "the line" is the white line - the text of the catalog says
 *    "the dark line";
 *  - the gripper takes cubes - the texts of the catalog name Fire Rescue's buckets and persons.
 * On the Drone the texts of the catalog speak of motors that keep running and of a match: a
 * drone in the air hovers, and its game is a run.
 */
export const PALETTE_TOOLTIPS: Partial<Record<PaletteId, Readonly<Record<string, string>>>> = {
  'warehouse-sort': {
    sensing_quadrgb_probe_detects: 'True when this probe is over the white line (or over the black mat).',
    gripper_claw: `Opens or closes the claw and waits until it has finished. Closing on a cube grabs it. ${GRIPPER_SHORTCUT}`,
    sensing_claw_object_detected: 'True when there is a cube in (or just in front of) the claw.',
  },
  // (the white lines and the cubes of Warehouse Sort; the referee's colour card is seen too)
  'locker-room': {
    sensing_quadrgb_probe_detects: 'True when this probe is over the white line (or over the black mat).',
    gripper_claw: `Opens or closes the claw and waits until it has finished. Closing on a cube grabs it. ${GRIPPER_SHORTCUT}`,
    sensing_claw_object_detected: "True when there is a cube or the referee's colour card in (or just in front of) the claw.",
  },
  // (the cubes of Fire Fighter; its lines are black on white, as in Fire Rescue: the line text stays the catalog's)
  'fire-fighter': {
    gripper_claw: `Opens or closes the claw and waits until it has finished. Closing on a cube grabs it. ${GRIPPER_SHORTCUT}`,
    sensing_claw_object_detected: 'True when there is a cube in (or just in front of) the claw.',
  },
  // (a drone in the air hovers while a script waits or after "stop all"; its game is a run, not a match)
  drone: {
    control_wait: 'Pauses this script. A drone in the air hovers where it is while it waits.',
    control_forever: 'Runs the blocks inside again and again until the run ends.',
    control_stop: '"all" ends the whole program: a drone in the air stops and hovers. "this script" ends only this stack of blocks.',
  },
};

/** The hover text a block has in a game, when that game has its own (otherwise undefined: the catalog's text). */
export function paletteTooltip(type: string, gameId: string | undefined): string | undefined {
  return PALETTE_TOOLTIPS[paletteOf(gameId)]?.[type];
}

export const PALETTE_IDS: PaletteId[] = Object.keys(PALETTES) as PaletteId[];

export function isPaletteId(id: unknown): id is PaletteId {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(PALETTES, id);
}

/**
 * Games that are another version of a game above: the same robot on the same field, with the
 * same blocks - only what the referee draws before a match is different. Such a game shows the
 * palette and the hover texts of that game, and a program saved in one opens in the other as a
 * program of the same game (../ui/program-file.ts: programGameOf).
 *
 *   fire-rescue-junior   Fire Rescue Junior (ages 10-12): the Fire Rescue game, but only the
 *                        buckets are drawn (../fire-rescue-junior). Fire Rescue Senior is the
 *                        game 'fire-rescue' itself.
 */
export const GAME_VERSIONS: Readonly<Record<string, PaletteId>> = {
  'fire-rescue-junior': 'fire-rescue',
};

/**
 * Games that are a game above in another language: the same robot, field, referee and blocks -
 * only the words on the screen and on the blocks are another language's. For its palette, its
 * hover texts and its programs such a game is a version of that game, exactly as the games of
 * GAME_VERSIONS (versionOf below): a program saved on one page opens on the other as a program
 * of the same game. Its words are the job of the screen (../ui/text) and of the blocks (./fr.ts,
 * ./locale.ts): the palette itself is the same, paletteToolbox(gameId, 'fr') gives it French words.
 *
 *   robot-en-fete   Robot en fête 2027: Warehouse Sort in French (a category of its own, outside
 *                   the seasons).
 *
 * (A list of its own, not one more line of GAME_VERSIONS: that list is the list of the games that
 * are another version of the same competition, and a test of Fire Rescue Junior pins it.)
 */
export const LANGUAGE_VERSIONS: Readonly<Record<string, PaletteId>> = {
  'robot-en-fete': 'warehouse-sort',
};

/** The game a version is a version of (GAME_VERSIONS, LANGUAGE_VERSIONS), or undefined for any other id. */
export function versionOf(gameId: string | undefined): PaletteId | undefined {
  if (typeof gameId !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(GAME_VERSIONS, gameId)) return GAME_VERSIONS[gameId];
  return Object.prototype.hasOwnProperty.call(LANGUAGE_VERSIONS, gameId) ? LANGUAGE_VERSIONS[gameId] : undefined;
}

/**
 * The palette of a game (give Game.id). Another version of a game (GAME_VERSIONS) gets the
 * palette of that game; a game without a palette of its own gets the default one.
 */
export function paletteOf(gameId: string | undefined): PaletteId {
  if (isPaletteId(gameId)) return gameId;
  return versionOf(gameId) ?? DEFAULT_PALETTE;
}

/** The ids of the categories a game's palette shows, in order (a fresh list: change it as you like). */
export function paletteCategories(gameId?: string): CategoryId[] {
  return [...PALETTES[paletteOf(gameId)]];
}
