/**
 * The Drone simulator (MakeX Lebanon Season 2027, Drone, open to all ages): the ONE table of
 * numbers.
 *
 * Every other file of the drone and of its screen reads its numbers from DRONE. No number of this
 * table is written a second time anywhere - not in a sentence either: the texts are built from it
 * (numbers.test.ts checks that the defaults and the hover texts of the drone blocks agree with it).
 *
 * Each value says where it comes from:
 *   RULES      the organiser's short rules of 27 November 2026 (rules-v2, "§" = their sections,
 *              "Figures" = their drawings with the positions)
 *   PROPOSED   a number the rules call "proposed for organizer review"
 *   ASSUMPTION a choice of this simulator (lead decisions D1 to D9, design sections 3 and 4); the
 *              Rules window lists them under "What this simulator assumes", and the README asks
 *              the organiser about the open ones
 *
 * Units: cm, seconds, degrees. x to the right, y away from the pilot, z up; the origin is the
 * front-left inside corner of the net, on the floor. Yaw 0 = the nose points away from the pilot
 * (+y); yaw grows clockwise, seen from above (a right turn adds).
 *
 * "Height" of the drone = the height of its UNDERSIDE above the floor (0 when it stands on the
 * floor). The flight model keeps the centre z: height = z - DRONE_HEIGHT / 2.
 *
 * Plain TypeScript, no DOM: it runs under Node too. It imports nothing (core SIM_DT is checked by a
 * test, not imported, so the screen's bundle never reaches the engine through this file).
 */

/** The id of the game: its palette, its examples, its storage keys ('mbot2-sim:drone:...'). */
export const DRONE_GAME_ID = 'drone';

export const DRONE = {
  // ---- time
  /** s, one tick (= core SIM_DT: a test checks it) */
  DT: 0.01,
  /** PROPOSED (§6): a run lasts 3 minutes */
  RUN_SECONDS: 180,
  /** ASSUMPTION: the clock chip of the screen turns red in the last 30 s */
  CLOCK_RED_SECONDS: 30,
  /** ASSUMPTION: a coded run may play 1, 2 or 4 times faster; a manual run is always 1x */
  CODED_SPEEDS: [1, 2, 4],

  // ---- the field (RULES, Figures)
  /** RULES §1: the inside of the net, 600 x 400 cm; z: "at least 250 cm high" taken as 250 */
  NET: { x: 600, y: 400, z: 250 },
  /** RULES §1, Figures: the pilot box, 300 x 100 cm, centred, 100 cm in front of the net */
  PILOT_BOX: { x0: 150, x1: 450, y0: -200, y1: -100 },
  /** ASSUMPTION: the eye of the pilot view, in the middle of the pilot box, 150 cm up */
  PILOT_EYE: { x: 300, y: -150, z: 150 },
  /** RULES §1, Figures: the start pad S, 50 x 50 cm, its centre at x 110, y 100 */
  START_PAD: { x: 110, y: 100, size: 50 },
  /** RULES §1, Figures: the helipad H, 70 x 70 cm, its centre at x 250, y 100 */
  HELIPAD: { x: 250, y: 100, size: 70 },
  /** RULES §3, Figures: the four windows stand in one row, 250 cm from the front net */
  WINDOW_ROW_Y: 250,
  /**
   * RULES §3, Figures, §11: the four square windows - centre x, opening (between the foam),
   * height of the bottom edge, points. Centres 65, 90, 115 and 140 cm (bottom + opening / 2).
   */
  WINDOWS: [
    { n: 1, x: 110, opening: 80, bottom: 25, points: 10 },
    { n: 2, x: 230, opening: 70, bottom: 55, points: 15 },
    { n: 3, x: 350, opening: 60, bottom: 85, points: 20 },
    { n: 4, x: 470, opening: 50, bottom: 115, points: 25 },
  ],
  /** ASSUMPTION: the foam bar of a frame is 6.5 cm across (a square box here); the sides of a frame run down to the floor */
  FRAME_BAR: 6.5,
  /** RULES Figures: the ball rail at y 150 from x 335 to x 515; ASSUMPTION: a strip 4 cm thick on two legs 4 cm wide */
  RAIL: { y: 150, x0: 335, x1: 515, strip: 4, leg: 4 },
  /** RULES §3: the holder tops are 95 cm above the floor */
  HOLDER_TOP: 95,
  /** ASSUMPTION: a holder is 6 cm high (the top of the strip at 89 cm) */
  HOLDER_HEIGHT: 6,
  /** ASSUMPTION: a holder is 4 x 4 cm */
  HOLDER_SIDE: 4,
  /** RULES §3, Figures: six holders, 30 cm apart */
  HOLDERS_X: [350, 380, 410, 440, 470, 500],
  /** RULES §3 and D9: from left to right as the pilot sees them, in every run */
  BALL_COLOURS: ['red', 'blue', 'red', 'blue', 'red', 'blue'],
  /** RULES §3: balls of 7 cm */
  BALL_DIAMETER: 7,
  /** ASSUMPTION: a ball sits in the mouth of its holder, its centre 3 cm above the holder top (98 cm; its top at 101.5 cm) */
  BALL_SEAT: 3,
  /** ASSUMPTION: where the screen draws a fallen ball, on the floor in front of the rail */
  FALLEN_BALL_Y: 136,
  /** RULES §2: a real drone fits in a box of 22 x 22 x 10 cm (shown in the Rules window only) */
  RULE_BOX: [22, 22, 10],

  // ---- the simulated drone (ASSUMPTION: a round body, an upright cylinder)
  /** 18 cm across */
  DRONE_RADIUS: 9,
  DRONE_HEIGHT: 5,

  // ---- manual flight (mode 2), ASSUMPTION: a small classroom drone (question 8 for the organiser)
  /** cm/s forwards, backwards and sideways at full stick */
  MAX_SPEED: 100,
  /** cm/s up or down at full stick */
  MAX_CLIMB: 60,
  /** degrees per second at full stick */
  MAX_YAW_RATE: 90,
  /** cm/s², horizontal (a limit on the change of the velocity as a vector) */
  ACCEL: 200,
  /** cm/s², vertical */
  ACCEL_Z: 150,
  /** degrees/s² */
  ACCEL_YAW: 600,
  /** a held flight key gives 60 % of a full stick (60 cm/s) */
  KEY_SHARE: 0.6,
  /** with Shift, 25 % (25 cm/s) */
  FINE_SHARE: 0.25,
  /** touch sticks: a knob nearer the middle than 10 % gives nothing */
  DEAD_ZONE: 0.1,
  /** touch sticks: the curve s x (0.4 + 0.6 |s|) - half a stick gives 35 % */
  CURVE_LINEAR: 0.4,
  /** the share of the speed into an obstacle that comes back out of it */
  BOUNCE: 0.3,

  // ---- take-off and landing (ASSUMPTION)
  /** s on the ground with the motors running before a take-off climbs */
  SPIN_UP: 0.5,
  /** height (underside) after a take-off from the floor */
  TAKEOFF_HEIGHT: 80,
  /** a take-off from the top of an obstacle climbs at least this much higher than it rested */
  TAKEOFF_MIN_CLIMB: 20,
  /** cm/s of the climb */
  TAKEOFF_SPEED: 50,
  /** cm/s of a landing */
  LANDING_SPEED: 40,
  /** cm above its rest: the drone has "lifted off" (the take-off points) */
  LIFT_OFF: 1,

  // ---- the blocks (the target follower of a coded run)
  /** cm, the default of "fly" */
  FLY_DEFAULT: 50,
  /** degrees, the default of "turn" */
  TURN_DEFAULT: 90,
  /** cm/s of the fly blocks at Go and after every restart; the default of "set speed" */
  MOVE_SPEED: 50,
  MIN_MOVE_SPEED: 10,
  MAX_MOVE_SPEED: 100,
  /** degrees per second of a turn block (whatever the speed) */
  TURN_RATE: 60,
  /** 1/s: the wanted speed is at most 4 x what is left + APPROACH_FLOOR */
  FOLLOW_GAIN: 4,
  /** cm/s (degrees/s for a turn): the follower never asks for less, so that it arrives */
  APPROACH_FLOOR: 1,
  /** the follower brakes with 80 % of the acceleration */
  BRAKE_SHARE: 0.8,
  /** a block move has arrived within 0.5 cm ... */
  ARRIVED_CM: 0.5,
  /** ... slower than 3 cm/s ... */
  ARRIVED_SPEED: 3,
  /** ... within 0.5 degrees of its turn ... */
  ARRIVED_DEG: 0.5,
  /** ... and turning slower than 3 degrees per second */
  ARRIVED_YAW_RATE: 3,
  /** s of hover at the end of every take-off, fly and turn before the next block */
  SETTLE: 0.3,
  /** D4: a move, a turn, a take-off or a landing that makes no progress for 1 s gives up */
  GIVE_UP: 1,
  /** cm (+ degrees) a tick must gain to count as progress */
  PROGRESS_EPS: 0.001,

  // ---- balls (D9: the air rule is invented, question 2 for the organiser)
  /** cm: the middle of the drone within 12 cm of the middle of the ball, in plan ... */
  WASH_RADIUS: 12,
  /** ... its underside 0 to 25 cm above the top of the ball ... */
  WASH_HEIGHT: 25,
  /** ... for 0.3 s without a break: the air of the propellers blows the ball off */
  WASH_DWELL: 0.3,

  // ---- points (PROPOSED, §11)
  POINTS: { takeOff: 10, redBall: 10, blueBall: -10, landing: 20, bonus: 20, restart: -5 },
  /** a manual run scores 150 at most */
  MAX_MANUAL: 150,
  /** the score of a coded run in which nobody steered is doubled */
  CODED_FACTOR: 2,
  /** ... to 300 at most */
  MAX_CODED: 300,
} as const;

/** The number of a window, 1 to 4 from the left as the pilot sees them. */
export type WindowNumber = 1 | 2 | 3 | 4;

export type BallColour = 'red' | 'blue';
