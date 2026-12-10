/**
 * Competition seasons, categories and downloadable resources.
 *
 * HOW TO ADD PHOTOS
 * -----------------
 * Every category has a `slug`. Drop image files into:
 *
 *     public/gallery/<season year>/<category slug>/
 *
 * e.g. public/gallery/2026/sportswonderland/final-round-01.jpg
 *
 * They appear automatically on the gallery pages. No code change needed.
 * Supported: .jpg .jpeg .png .webp .avif
 */

export type Download = {
  label: string;
  /** Put the file in public/downloads/ and reference it as /downloads/<file> */
  href: string;
  kind: 'rules' | 'scoresheet' | 'combinations' | 'stl' | 'other';
  /**
   * One or two plain sentences shown under the link on the category page: what a reader of the
   * file must know and the file itself does not say (for example what the organiser confirmed
   * after it was written). Left out: the link alone.
   */
  note?: string;
};

export type Category = {
  slug: string;
  name: string;
  ageRange: string;
  /** Robot platform used, e.g. mTiny or mBot2 */
  platform?: string;
  summary: string;
  /**
   * True when an official printed field map exists for this category. The field map shop
   * (`content/shop.ts`) sells the Season 2027 maps, which do not use this flag, and, at a reduced
   * price, the Season 2026 maps, which are the categories with this flag: the shop's tests check
   * that they match.
   */
  hasMap?: boolean;
  /** How the field is played, as labelled on the order list. */
  mapMode?: string;
  downloads?: Download[];
  /**
   * An online simulator for this category. When set, the category page shows a
   * "try the simulator" block, the season page labels the category "Online simulator",
   * the season block on the homepage links to it, and the Simulator page (/simulator)
   * shows it with its picture, in the section of its season.
   */
  simulator?: {
    /** The simulator's page on this site: /simulator/<name>. */
    href: string;
    /** One or two sentences shown next to the button. */
    summary: string;
    /** Picture of the simulator's mat for the Simulator page: a file under public/. */
    mat?: string;
    /** A shorter name for the Simulator dropdown of the menu, when the category's name is long. */
    menuName?: string;
  };
};

export type Season = {
  year: number;
  slug: string;
  title: string;
  subtitle?: string;
  /** 'completed' | 'upcoming' | 'open' */
  status: 'completed' | 'upcoming' | 'open';
  /** Human readable date range. Leave empty if not announced. */
  dates?: string;
  venue?: string;
  intro: string;
  /**
   * What the category galleries contain.
   * 'photos'  — event photography (the 2024 and 2025 archives)
   * 'results' — the ranking cards published for each category
   */
  galleryKind?: 'photos' | 'results';
  categories: Category[];
};

export const seasons: Season[] = [
  {
    year: 2027,
    slug: '2027',
    title: 'MakeX 2027 — Fire Rescue Challenge',
    subtitle: 'Season announced',
    status: 'upcoming',
    intro:
      // TO CONFIRM WITH THE ORGANISER: "five ways" was "four ways" - one way for each category - until
      // Fire Rescue was split into Fire Rescue Junior and Fire Rescue Senior (see there).
      'The alarm sounds in 2027. One city, one emergency — and five ways to answer the call, ' +
      // TO CONFIRM WITH THE ORGANISER (see the note at Fire Chief below): it said "to a
      // coordinated two-robot rescue operation" until the draft rules of Fire Chief were
      // written. They describe one robot in a maze.
      'from a cadet’s very first mission plan to a robot that finds the fire on its own, in a maze that can change between rounds. ' +
      // (it said "...; missions, fields and rules will be revealed soon." until the field map shop
      // opened, and then "...; the rules will follow." until the beta version of the rules was
      // published, on 9 December 2026: the `downloads` of the five categories below)
      'The categories are announced below. Their field maps are in our field map shop. ' +
      'The beta version of their rules is on each category page; the rules may still change.',
    categories: [
      {
        slug: 'fire-cadet',
        name: 'Fire Cadet',
        ageRange: '4–7 years',
        platform: 'mTiny',
        summary:
          'The city’s first alarm rings for its youngest heroes. Every rescue starts with a plan.',
        // (the rules file is from the organiser's public folder of Season 2027: the beta version of
        // 9 December 2026, with the beta mark on every page. It is a newer version than the one the
        // simulator follows. See "Rules, scoresheets and other downloads" and "The Fire Cadet
        // simulator" in the README.)
        downloads: [
          { label: 'Fire Cadet Rules (beta version)', href: '/downloads/2027-fire-cadet-rules.pdf', kind: 'rules' },
        ],
        // (no `menuName`: "Fire Cadet" is short)
        simulator: {
          href: '/simulator/fire-cadet',
          summary:
            'Lay a row of mTiny coding cards, or drive the robot with taps on the arrow cards, and watch it rescue ' +
            'Fire City on the competition map. It runs in the browser: no robot and no installation needed.',
          mat: '/simulator/fire-cadet/mat.webp',
        },
      },
      {
        slug: 'fire-fighter',
        name: 'Fire Fighter',
        ageRange: '8–10 years',
        platform: 'mBot2',
        summary: 'The robot rolls out on its own. Same city — higher stakes.',
        // (the rules file is from the organiser's public folder of Season 2027: the beta version of
        // 9 December 2026, with the beta mark on every page. It is the file the simulator follows.
        // See "Rules, scoresheets and other downloads" and "The Fire Fighter simulator" in the README.)
        downloads: [
          {
            label: 'Fire Fighter Rules (beta version)',
            href: '/downloads/2027-fire-fighter-rules.pdf',
            kind: 'rules',
            // (the file is the organiser's own text and is not changed here. It gives no match time,
            // and it puts M, A, K and E "at the four corner destinations, one per corner" without
            // saying which letter stands where; the organiser's answers of 20 November 2026 say both,
            // which is how the simulator plays. Take this note away when the file says it itself.)
            note:
              'After this file was written, the organiser decided that a match lasts 3 minutes, and that the ' +
              'towers always stand in the same places: M at the school (bottom left), A at the hospital (bottom ' +
              'right), K at the bakery (top right), E at the park (top left), and X at the hydrant in the middle.',
          },
        ],
        // (no `menuName`: "Fire Fighter" is short. The ages stay 8–10, as the rules say and the
        // organiser confirmed. "As the rules propose": the file calls its scoring "Proposed scoring for
        // organizer review", and the simulator plays that proposed scoring.)
        simulator: {
          href: '/simulator/fire-fighter',
          summary:
            'Build a program with mBlock-style blocks and watch the mBot2 carry the cubes to the letter towers on ' +
            'the Fire Fighter mat — four red cubes to M, A, K and E, the yellow one to X — scored as the rules ' +
            'propose. It runs in the browser: no robot and no installation needed.',
          mat: '/simulator/fire-fighter/mat.webp',
        },
      },
      // Fire Rescue (11–13 years) was split by the organiser into two categories: "a category 10-12
      // yo where the water buckets will be randomised position everything else at its place. 13-15
      // yo everything is randomized." The names, the ages and what is drawn are the organiser's.
      // TO CONFIRM WITH THE ORGANISER - the two `summary` teasers are NOT the organiser's words:
      // they say what is drawn, and Senior keeps the old teaser of Fire Rescue after that ("Nothing
      // goes as planned ..."), which was written for a category in which everything was drawn.
      // Junior's teaser names "the rule book": that is the rules file of its `downloads`, which says
      // where everything else stands ("always in the left white dashed square (A1, B1, C1 and D1)",
      // each person in the colour of its building) - as the simulator plays it. One question about
      // the teasers is open (README, "Things left to fill in"): "drawn" means drawn by lot, which a
      // student who reads English as a second language may take for "drawn with a pencil".
      // The two rules files are from the organiser's public folder of Season 2027: the beta version
      // of 9 December 2026, with the beta mark on every page (README, "Rules, scoresheets and other
      // downloads").
      // Both play the Fire Rescue field. Both cards show its picture: the one the Fire Rescue game
      // itself shows, in public/simulator/fire-rescue/ (no copy of it per page).
      {
        slug: 'fire-rescue-junior',
        name: 'Fire Rescue Junior',
        ageRange: '10–12 years',
        platform: 'mBot2',
        summary: 'Only the water buckets are drawn. Everything else stands where the rule book shows it.',
        downloads: [
          { label: 'Fire Rescue Junior Rules (beta version)', href: '/downloads/2027-fire-rescue-junior-rules.pdf', kind: 'rules' },
        ],
        simulator: {
          href: '/simulator/fire-rescue-junior',
          summary:
            'Build a program with mBlock-style blocks and watch the mBot2 run it on the Fire Rescue ' +
            'mat — with the four buckets in any of the 24 ways the referee could draw them, and everything ' +
            'else where the rule book shows it, scored by the category rules. ' +
            'It runs in the browser: no robot and no installation needed.',
          mat: '/simulator/fire-rescue/mat.webp',
        },
      },
      {
        slug: 'fire-rescue-senior',
        name: 'Fire Rescue Senior',
        ageRange: '13–15 years',
        platform: 'mBot2',
        summary: 'Everything is drawn: the buckets, the people and where they stand. Nothing goes as planned. Sense the situation, decide, adapt.',
        downloads: [
          { label: 'Fire Rescue Senior Rules (beta version)', href: '/downloads/2027-fire-rescue-senior-rules.pdf', kind: 'rules' },
        ],
        simulator: {
          href: '/simulator/fire-rescue-senior',
          summary:
            'Build a program with mBlock-style blocks and watch the mBot2 run it on the Fire Rescue ' +
            'mat — on any of the 9,216 starting combinations the referee could draw, scored by the category rules. ' +
            'It runs in the browser: no robot and no installation needed.',
          mat: '/simulator/fire-rescue/mat.webp',
        },
      },
      {
        slug: 'fire-chief',
        name: 'Fire Chief',
        ageRange: '14–17 years',
        // TO CONFIRM WITH THE ORGANISER - these two lines are NOT the organiser's words. They
        // were 'mBot2 + vision' and 'Two robots. One operation. Command the whole response.':
        // the teaser from before the draft rules of the category. The draft rules ("Dynamic
        // Maze Challenge") describe ONE autonomous robot that finds its way through a maze,
        // finds the fire and blows at it with a fan. The maze "may change between rounds", and
        // the draft names no camera. The simulator plays exactly that, and it is offered right
        // under this teaser, so the old words told a teacher two different things on one page.
        // The new `summary` says only what the draft rules say, and nothing more certain than
        // they do. The `platform` is NOT from the draft, which names no robot at all: 'mBot2' is
        // what is left of the old 'mBot2 + vision', and the robot the simulator plays this
        // category with - to be confirmed like the summary. To go back to the old teaser, put
        // the two old strings back here and the old half-sentence back into `intro` above.
        platform: 'mBot2',
        summary: 'One robot, on its own. A maze that can change between rounds. Find the fire.',
        // (the rules file is the organiser's draft, from the organiser's public folder of Season
        // 2027: the beta version of 9 December 2026, with the beta mark on every page. See "Rules,
        // scoresheets and other downloads" and "The Fire Chief simulator" in the README.)
        downloads: [
          {
            label: 'Fire Chief Rules (beta version)',
            href: '/downloads/2027-fire-chief-rules.pdf',
            kind: 'rules',
            // (the file is the organiser's own text and is not changed here. It asks for a flame
            // sensor that finds an infrared target, and gives no number of walls; the organiser
            // decided the three things of the note after it, which is how the simulator plays. Take
            // this note away when the file says it itself.)
            note:
              'Decided by the organiser since this draft: the robot finds the fire with a colour sensor that looks ' +
              'forward, not the flame sensor the draft asks for; the fire target is red; and a competition maze has ' +
              '13 or 16 inner walls.',
          },
        ],
        simulator: {
          href: '/simulator/fire-chief',
          summary:
            'Build a program with mBlock-style blocks and watch the mBot2 find its way through the ' +
            'Fire Chief maze to the fire, with a colour sensor and a fan — in any maze you build or ' +
            'draw, scored by the draft rules of the category. ' +
            'It runs in the browser: no robot and no installation needed.',
          mat: '/simulator/fire-chief/mat.webp',
        },
      },
    ],
  },
  {
    year: 2026,
    slug: '2026',
    title: 'MakeX 2026 — Capelli Sport',
    subtitle: 'Sponsored by Capelli Sport',
    status: 'completed',
    // TODO: fill in the real dates and venue of the 2026 national final.
    dates: '',
    venue: '',
    intro:
      'A sports-themed national robotics competition. Students aged 4 to 15 design, build and ' +
      'code robots to complete real match-day missions — colour-based delivery, logistics and ' +
      'field sorting — alongside the official MakeX Inspire and MakeX Starter world seasons.',
    // The 2026 galleries hold the published ranking cards, one per placing.
    galleryKind: 'results',
    categories: [
      {
        slug: 'sportswonderland',
        name: 'Capelli SportsWonderland',
        ageRange: '4–7 years',
        platform: 'mTiny',
        summary:
          'A playful introduction to robotics in a sports world. Children drive their robot along ' +
          'simple paths, discover sports zones, and complete easy missions that build coordination ' +
          'and logic.',
        hasMap: true,
        downloads: [
          { label: 'SportsWonderland Rules v3.0', href: '/downloads/sportswonderland-rules-v3.0.docx', kind: 'rules' },
          { label: 'SportsWonderland Scoresheet', href: '/downloads/sportswonderland-scoresheet.docx', kind: 'scoresheet' },
          { label: 'mTiny SportsWonderland — 8 official combinations', href: '/downloads/mtiny-sportswonderland-8-combinations.pdf', kind: 'combinations' },
          { label: 'SportsWonderland STL files', href: '/downloads/sportswonderland-stl.zip', kind: 'stl' },
        ],
      },
      {
        slug: 'smart-logistics',
        name: 'Capelli Inspire — Smart Logistics',
        ageRange: '8–12 years',
        platform: 'mBot2',
        summary:
          'Students become logistics managers: the robot must move between stations, pick up the ' +
          'right cargo, and deliver it to the correct zone on time.',
        hasMap: true,
        downloads: [
          { label: 'Capelli Smart Logistics Rules v3.0', href: '/downloads/capelli-smartlogistics-rules-v3.0.docx', kind: 'rules' },
          { label: 'Capelli Smart Logistics Scoresheet', href: '/downloads/capelli-smartlogistics-scoresheet.docx', kind: 'scoresheet' },
          { label: 'Capelli Inspire — 8 combinations', href: '/downloads/capelli-inspire-8-combos.pdf', kind: 'combinations' },
        ],
      },
      {
        slug: 'locker-room',
        name: 'Capelli Starter — Locker Room',
        ageRange: '13–15 years',
        platform: 'mBot2',
        summary:
          'A real competition scenario for teens. The robot starts from the locker room, scans the ' +
          'assigned colour, then selects and scores the correct object.',
        hasMap: true,
        downloads: [
          // (the organiser's newest rules, the ones the simulator follows. They replaced v2.3, whose
          // old address redirects here: next.config.mjs. The file name has no version, so that a
          // later version can take its place without breaking a link.)
          {
            label: 'Capelli Starter Locker Room Rules',
            href: '/downloads/capelli-starter-locker-room-rules.pdf',
            kind: 'rules',
            // (the file is the organiser's own text and is not changed here. It still puts the targets
            // "inside the maze" (§2.6, Step 7) and names no place for the pickup zones; the organiser
            // has since confirmed where they are, which is how the simulator plays: MARK_ROLES in
            // src/simulator/locker-room/field.ts. A reader of the file alone would look for the
            // targets in the maze. Take this note away when the organiser sends a corrected file.)
            note:
              'These rules say the targets are “inside the maze”. The organiser has since confirmed where things ' +
              'are: the red and the green team cube start on the small red and green squares in the maze, and the ' +
              'three tokens go to the “warehouses” — the three rectangles at the top of the mat.',
          },
          { label: 'Inspire + Starter cube STL files', href: '/downloads/inspire-starter-cube-stl.zip', kind: 'stl' },
        ],
        simulator: {
          href: '/simulator/locker-room',
          summary:
            'Build a program with mBlock-style blocks and watch the mBot2 carry the Team Box to the Scan ' +
            'Station, scan the team colour, bring the cube of that colour to its big circle to open the ' +
            'stadium gate, then sort the three tokens into their warehouses — with any draw of the two cards, scored ' +
            "by the organiser's newest rules (the rules file on this website). It runs in the browser: no " +
            'robot and no installation needed.',
          mat: '/simulator/locker-room/mat.webp',
          menuName: 'Locker Room',
        },
      },
      {
        slug: 'football',
        name: 'Capelli Sport — Football',
        ageRange: '8–12 years',
        platform: 'mBot2',
        summary:
          'A professionally designed mini-soccer pitch tailored for educational robotics, with safe ' +
          'boundaries, two goal areas and a smooth playing surface.',
        hasMap: true,
        mapMode: 'Manual mission',
        downloads: [
          { label: 'Capelli Sport Soccer Rules v2.3', href: '/downloads/capelli-sport-soccer-rules-v2.3.pdf', kind: 'rules' },
          { label: 'Soccer STL files', href: '/downloads/soccer-stl.zip', kind: 'stl' },
        ],
      },
      {
        slug: 'code-courier',
        name: 'MakeX Inspire — Code Courier',
        ageRange: '8–12 years',
        summary:
          'The official 2026 MakeX Inspire world season. Its theme, “Code Courier”, is built around ' +
          'artificial intelligence and information security as core concepts.',
        hasMap: true,
        mapMode: 'Manual mission',
        downloads: [
          { label: '2026 MakeX Inspire Code Courier Rules Guide v1.0', href: '/downloads/2026-makex-inspire-code-courier-rules-v1.0.pdf', kind: 'rules' },
        ],
      },
      {
        slug: 'signal-rise',
        name: 'MakeX Starter — Signal Rise',
        ageRange: '10–13 years',
        summary:
          'The official 2026 MakeX Starter world season. Its theme, “Signal Rise”, takes signal as ' +
          'the starting point of communication and connection.',
        hasMap: true,
        mapMode: 'Automatic + manual',
        downloads: [
          { label: '2026 MakeX Starter Signal Rise Rules Guide v1.0', href: '/downloads/2026-makex-starter-signal-rise-rules-v1.0.pdf', kind: 'rules' },
        ],
      },
      {
        slug: 'event',
        name: 'Competition day',
        ageRange: 'All ages',
        summary:
          'The national competition day itself — opening ceremony, the halls in full swing, ' +
          'and the awards.',
      },
    ],
  },
  {
    year: 2025,
    slug: '2025',
    title: 'MakeX Lebanon 2025 National',
    status: 'completed',
    dates: '31 May – 1 June 2025',
    venue: '',
    intro: 'The 2025 national competition, held across four age categories.',
    categories: [
      {
        slug: 'fruit-wonderland',
        name: 'Inspire — Fruit Wonderland',
        ageRange: '4–7 years',
        summary: 'The entry-level category for the youngest competitors.',
        downloads: [
          {
            label: 'Inspire Fruit Wonderland Rules (2025)',
            href: '/downloads/2025-inspire-fruit-wonderland-rules.pdf',
            kind: 'rules',
          },
        ],
      },
      {
        slug: 'smart-logistics',
        name: 'Inspire — Smart Logistics',
        ageRange: '8–12 years',
        summary: 'Cargo handling and delivery missions.',
        downloads: [
          {
            label: 'Inspire Smart Logistics National Rules (2025)',
            href: '/downloads/2025-inspire-smart-logistics-national-rules.pdf',
            kind: 'rules',
          },
        ],
      },
      {
        slug: 'starter',
        name: 'Starter',
        ageRange: '8–13 years',
        summary: 'The MakeX Starter world season category.',
      },
      {
        slug: 'challenger',
        name: 'Challenger',
        ageRange: '13–19 years',
        summary: 'The most advanced category, for senior students.',
      },
      {
        slug: 'event',
        name: 'Competition day',
        ageRange: 'All ages',
        summary:
          'The 2025 national weekend — opening, the halls in full swing, and the awards.',
      },
    ],
  },
  {
    year: 2024,
    slug: '2024',
    title: 'MakeX Lebanon 2024 National',
    status: 'completed',
    intro: 'The 2024 national competition, held across four age categories.',
    categories: [
      { slug: 'fruit-wonderland', name: 'Inspire — Fruit Wonderland', ageRange: '4–7 years', summary: 'The entry-level category for the youngest competitors.' },
      { slug: 'smart-logistics', name: 'Inspire — Smart Logistics', ageRange: '8–12 years', summary: 'Cargo handling and delivery missions.' },
      { slug: 'starter', name: 'Starter', ageRange: '8–13 years', summary: 'The MakeX Starter world season category.' },
      { slug: 'challenger', name: 'Challenger', ageRange: '13–19 years', summary: 'The most advanced category, for senior students.' },
    ],
  },
];

/** The latest finished season — drives the results-focused sections. */
export const currentSeason = seasons.find((s) => s.status === 'completed') ?? seasons[0];

/** The announced-but-not-yet-run season, if any. */
export const upcomingSeason = seasons.find((s) => s.status === 'upcoming');

export function getSeason(slug: string): Season | undefined {
  return seasons.find((s) => s.slug === slug);
}

export function getCategory(seasonSlug: string, categorySlug: string): Category | undefined {
  return getSeason(seasonSlug)?.categories.find((c) => c.slug === categorySlug);
}

/** Lebanese participation in MakeX events abroad. */
export type InternationalEvent = {
  slug: string;
  name: string;
  location: string;
  year: number;
  kind: 'Championship' | 'International' | 'Intercontinental';
  summary?: string;
};

export const internationalEvents: InternationalEvent[] = [
  {
    slug: 'wuxi-2026',
    name: 'MakeX Championship',
    location: 'Wuxi, China',
    year: 2026,
    kind: 'Championship',
    summary: 'The MakeX World Championship.',
  },
  { slug: 'abu-dhabi-2024', name: 'MakeX International Competition', location: 'Abu Dhabi, UAE', year: 2024, kind: 'International' },
  { slug: 'thailand-2024', name: 'MakeX Intercontinental Competition', location: 'Thailand', year: 2024, kind: 'Intercontinental' },
  { slug: 'abu-dhabi-2023', name: 'MakeX International Competition', location: 'Abu Dhabi, UAE', year: 2023, kind: 'International' },
  { slug: 'thailand-2023', name: 'MakeX Intercontinental Competition', location: 'Thailand', year: 2023, kind: 'Intercontinental' },
];

/**
 * A simulator of a mission that is not a category of a season above (the beginner mission of a
 * local event; the Drone, a new category of Season 2027 that has no category page yet). The
 * Simulator page (/simulator) shows these in the section of their `season`, after the simulators
 * of that season's categories, each with its picture.
 */
export type MissionSimulator = {
  /** the name of the mission: "Warehouse Sort" */
  name: string;
  /** the year of the season whose section of the Simulator page lists it */
  season: number;
  /**
   * the label of its card, where a category's card shows its age group: its category and level
   * (Warehouse Sort), or its age group (the Drone)
   */
  label: string;
  /**
   * the second label of its card, where a category's card shows its season: its event (Warehouse
   * Sort), or its season (the Drone)
   */
  event: string;
  /** the simulator's page on this site: /simulator/<name> */
  href: string;
  /** one or two sentences shown on the card */
  summary: string;
  /** picture of the simulator's mat (the Drone: its field) for the Simulator page: a file under public/ */
  mat?: string;
  /** what the picture shows, when it is not the simulator's mat (the Drone's field) */
  matAlt?: string;
};

export const missionSimulators: MissionSimulator[] = [
  {
    name: 'Warehouse Sort',
    // (the owner put it in Season 2026. It is NOT the 2026 category Smart Logistics: the organiser
    // has not said that it is the same mission, so it keeps its own two labels)
    season: 2026,
    // (the rules of this mission give no age group)
    label: 'MakeX Inspire · Beginner',
    event: 'Local event',
    href: '/simulator/warehouse-sort',
    summary:
      'Build a program with mBlock-style blocks and watch the mBot2 sort red and green cubes on the ' +
      'Inspire mat: from the warehouses into the bay of their colour, leaving the blue cube where it is, ' +
      'then park on a finish pad — with any arrangement of the cubes, scored by the rules of the beginner mission. ' +
      'It runs in the browser: no robot and no installation needed.',
    mat: '/simulator/warehouse-sort/mat.webp',
  },
  {
    name: 'Drone',
    // TO CONFIRM WITH THE ORGANISER: the Drone is a new category of Season 2027 (the launch deck), but the
    // season pages still list only its five fire categories. Lead decision D6: listed here, in the Season 2027
    // part of the Simulator page, the menu and the Training card - no season page, category page or homepage
    // change. It can become a category of the season later.
    season: 2027,
    // (the rules: "Open to all ages")
    label: 'All ages',
    event: 'Season 2027',
    href: '/simulator/drone',
    summary:
      'Fly the drone through the four windows, make the three red balls fall and land on the helipad: by hand ' +
      'with the keys or two on-screen sticks, or with a program of blocks, doubled when nobody steers. It runs ' +
      'in the browser: no drone and no installation needed.',
    mat: '/simulator/drone/mat.webp',
    matAlt: 'The field of the Drone simulator, seen from above',
  },
];

/** One simulator as the Simulator page shows it: a card of a category or of a mission. */
export type SimulatorCard = {
  /** "Fire Rescue", "Warehouse Sort" */
  name: string;
  href: string;
  summary: string;
  mat?: string;
  /** what the picture shows, when it is not the simulator's mat (the Drone's field) */
  matAlt?: string;
  /**
   * the two small labels: age group and season (a category); category and level, and event, or age
   * group and season (an entry of `missionSimulators`)
   */
  labels: [string, string];
  /** the category's own page, for the "About ..." link under the card (a mission has none) */
  about?: string;
  /** a shorter name for the menu's Simulator dropdown ("Locker Room"); without it the menu uses `name` */
  menuName?: string;
};

/**
 * The sections of the Simulator page: one per season that has a simulator, the newest season
 * first (Season 2027, then Season 2026: the organiser's order, "season 2027, season 2026, robot en
 * fête"). In a section: the categories of that season that have a `simulator`, in the order of
 * `seasons`, then the `missionSimulators` of that season, in their order. Everything comes from
 * the lists above, so a simulator added later appears in its section by itself, and a season
 * without a simulator gets no section. The page, the Simulator dropdown of the menu
 * (content/site.ts) and the Training page's card (`simulatorTrack()` below) all take the seasons
 * in this order, so they list them alike. (The two lists can be handed in, for the tests; the page
 * uses the ones of this file.)
 */
export function simulatorSeasons(
  seasonList: Season[] = seasons,
  missions: MissionSimulator[] = missionSimulators,
): Array<{ year: number; simulators: SimulatorCard[] }> {
  const years = [...new Set([...seasonList.map((season) => season.year), ...missions.map((mission) => mission.season)])];
  return years
    .sort((a, b) => b - a)
    .map((year) => ({
      year,
      simulators: [
        ...seasonList
          .filter((season) => season.year === year)
          .flatMap((season) =>
            season.categories.flatMap((category): SimulatorCard[] =>
              category.simulator
                ? [
                    {
                      name: category.name,
                      href: category.simulator.href,
                      summary: category.simulator.summary,
                      mat: category.simulator.mat,
                      labels: [category.ageRange, `Season ${season.year}`],
                      about: `/season/${season.slug}/${category.slug}`,
                      ...(category.simulator.menuName ? { menuName: category.simulator.menuName } : {}),
                    },
                  ]
                : [],
            ),
          ),
        ...missions
          .filter((mission) => mission.season === year)
          .map(
            (mission): SimulatorCard => ({
              name: mission.name,
              href: mission.href,
              summary: mission.summary,
              mat: mission.mat,
              labels: [mission.label, mission.event],
              ...(mission.matAlt ? { matAlt: mission.matAlt } : {}),
            }),
          ),
      ],
    }))
    .filter((section) => section.simulators.length > 0);
}

/** Training tracks for mentors and students. */
export type TrainingTrack = {
  name: string;
  ageRange: string;
  status: 'available' | 'coming-soon';
  href?: string;
  summary: string;
  /** Text of the link on the track's card. Leave out for the usual "Open training". */
  cta?: string;
};

/** "A", "A and B", "A, B and C" */
function namesList(names: string[]): string {
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
}

/**
 * The card of the Training page that leads to the Simulator page (the simulators have a section
 * of their own, /simulator, "Simulator" in the menu; this card is the way there for whoever still
 * looks for them under Training). Its badge and its sentence name the seasons and the simulators
 * of the Simulator page, worked out from the same `simulatorSeasons()`, so that a simulator added
 * above is named here too. (The badge is not an age group: the Simulator page shows each one's.)
 */
export function simulatorTrack(sections = simulatorSeasons()): TrainingTrack {
  const years = sections.map((section) => section.year);
  const named = sections.map(
    (section) => `${namesList(section.simulators.map((simulator) => simulator.name))} (Season ${section.year})`,
  );
  return {
    name: 'Robot simulators',
    ageRange: `${years.length > 1 ? 'Seasons' : 'Season'} ${years.join(' · ')}`,
    status: 'available',
    href: '/simulator',
    summary:
      `Program the robot with blocks (mBot2) or coding cards (mTiny), or fly the drone by hand or with blocks, and watch it play on the competition field: ${named.join(', ')}. ` +
      'Works in the browser, no robot or drone needed.',
    cta: 'Go to the simulators',
  };
}

export const trainingTracks: TrainingTrack[] = [
  {
    name: 'Inspire — Smart Logistics',
    ageRange: '7–12 years',
    status: 'available',
    href: '/training/interactive/smart-logistics',
    summary: 'Setup, sensor calibration and scoring strategy for the logistics field.',
  },
  simulatorTrack(),
  { name: 'Inspire — Fruit Wonderland', ageRange: '4–7 years', status: 'coming-soon', summary: 'Introductory driving and mission basics.' },
  { name: 'Starter — All Core Journey', ageRange: '8–13 years', status: 'coming-soon', summary: 'Core mechanics and autonomous routines.' },
  { name: 'Explorer — Digital Pioneer', ageRange: '13–15 years', status: 'coming-soon', summary: 'Advanced sensing and control.' },
  { name: 'Challenge — Ultimate Winner', ageRange: '13–19 years', status: 'coming-soon', summary: 'Competition-level strategy and engineering.' },
];
