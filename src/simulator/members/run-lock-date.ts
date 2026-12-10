/**
 * The day from which running a simulator needs a code. One date for the website's server
 * (../../app/api/simulator/unlock/route.ts, through ./portal-check.ts) and for the simulator
 * screen (../ui/member-unlock.ts): a plain file, with no secret and no import.
 */

/** Running a simulator needs a code from 12 December 2026, 00:00 in Beirut (UTC+2 that day). */
export const RUN_LOCK_FROM = Date.UTC(2026, 11, 11, 22, 0, 0);
