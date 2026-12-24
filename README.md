# MakeX Lebanon — website

The official website for MakeX Lebanon, at [www.makexlebanon.com](https://www.makexlebanon.com).

Built with Next.js 16 and Tailwind CSS 4. Replaces the previous GoDaddy Website Builder site.

---

## Running it locally

```bash
npm install
```

```bash
npm run dev
```

Then open <http://localhost:3000>.

Other commands:

| Command | What it does |
| --- | --- |
| `npm run dev` | Local preview with live reload |
| `npm run build` | Production build — run this before deploying |
| `npm run typecheck` | Checks for mistakes without building |
| `npm run test:sim` | Runs the simulator's own tests — see "The Fire Rescue simulators" below |
| `npm run test:shop` | Runs the field map shop's tests — see "The field map shop" below |
| `npm test` | Runs all the tests: the simulator's and the field map shop's |

> **Known dev-only quirk:** the browser-tab icon and the social share image are generated
> images. They render correctly in `npm run build` and on Vercel, but return a 500 in
> `npm run dev` because of a Turbopack limitation. You can ignore it locally — it does not
> affect the deployed site.

---

## What is already in the site

Migrated from the old GoDaddy site:

- **The logo** — `public/logo.png`, used in the header, the footer and the social share card.
- **All 13 rules, scoresheets and STL archives** — in `public/downloads/`, linked from each
  category page.
- **180 competition photos** — see the table below.

| Season | Category | Images |
| --- | --- | --- |
| 2026 | Capelli SportsWonderland | 29 cards · 4 divisions |
| 2026 | Capelli Inspire — Smart Logistics | 26 cards · 4 divisions |
| 2026 | Capelli Starter — Locker Room | 12 cards · 2 divisions |
| 2026 | Capelli Sport — Football | 4 cards · 1 division |
| 2026 | MakeX Inspire — Code Courier | 16 cards · 2 divisions |
| 2026 | MakeX Starter — Signal Rise | 4 cards · 1 division |
| 2025 | Inspire — Fruit Wonderland | 27 photos |
| 2024 | Inspire — Fruit Wonderland | 154 photos |
| 2024 | Inspire — Smart Logistics | 449 photos |
| 2024 | Starter | 21 photos |
| 2024 | Challenger | 75 photos |
| International | Abu Dhabi 2024 | 238 photos |
| International | Thailand 2024 | 157 photos |
| International | Abu Dhabi 2023 | 88 photos |

**1,300 images in total.** All are re-encoded to WebP (max 1600px) on import, which took the
2024/2025 archive from ~1 GB of originals down to 176 MB.

### 2026 divisions and ranks

The 2026 competition splits each category into **schools** and **clubs** divisions, and then by
age band, so those stay as separate galleries rather than being merged:

```
public/gallery/2026/sportswonderland/schools-4-5/
                                     schools-6-7/
                                     clubs-4-5/
                                     clubs-6-7/
```

Each division folder has a `group.json` (its display label and sort order) and a `captions.json`
(alt text per card). Cards are named by placing — `rank-01-laeticia-bachaalany.webp` — so
filename order is rank order. `rank-00-final-standings.webp` is the podium summary graphic.

Rank, winner name and school come from `scripts/2026-ranks.json`, keyed by
`<category>__<division>`. **All fourteen divisions are filled in** — every card is named by
placing, and the homepage "Season 2026 champions" section is generated from the same file.
To correct a name or add a division later, edit that file and re-run:

```bash
node scripts/import-2026-photos.mjs --force
```

### Videos

`content/outreach.ts` holds the videos, each tagged with a `topic` so `/media` groups them by
subject rather than listing them flat: **Highlights**, **Season launches**, **National
competition**, **International competitions**, **Training & tutorials**. Each video's subject was
recovered from the heading it sat under on the old site. To add one, append to `videos` with a
`topic` from `VIDEO_TOPICS`.

The Vimeo showreel doubles as the **homepage hero background** (`src/components/HeroVideo.tsx`).
It is muted, looped and control-free, mounts only after first paint, and is skipped entirely for
visitors with `prefers-reduced-motion: reduce`. It is scaled to 125% to crop past the film's
burned-in subtitles.

### About the two kinds of gallery

The 2026 galleries hold the **published ranking cards** — one designed graphic per placing,
imported from Google Drive. Because of that, 2026 category pages say "Results" and
"N ranking cards" rather than "Gallery" and "N photos". This is controlled by
`galleryKind: 'results'` on the season in `content/seasons.ts`.

The 2024, 2025 and international galleries hold ordinary **event photography**.

### Why the old site under-reported its own photos

The GoDaddy galleries paginated at 20 images behind a "Show More" button, and the images past
the first 20 were never in the page source — they were rendered client-side. Scraping the HTML
therefore only ever found 20 per gallery. The real file lists were harvested from a browser with
every gallery expanded and are recorded in `scripts/legacy-manifest.json`.

To re-run the photo migration (it skips anything already downloaded):

```bash
node scripts/fetch-legacy-photos.mjs
```

To re-run the 2026 ranking-card import from Google Drive:

```bash
node scripts/import-2026-photos.mjs
```

### Still not imported

`4.National competition 2026/Photos MakeX National 2026/101NCZ_8_shareable/` on the Drive holds
**1,514 unsorted event photographs** from the 2026 competition (`DAN_*.JPG`). They are not
categorised, so they were left out rather than guessed at. Sort a selection into
`public/gallery/2026/<category>/` when you want them on the site.

---

## Adding competition photos

This is the part you will use most. **You never need to edit code to add photos.**

The 2026 galleries are empty and waiting — drop your photos into
`public/gallery/2026/<category>/` and they appear immediately.

Drop image files into the folder for the season and category:

```
public/gallery/<year>/<category>/
```

For example, photos of the 2026 football final go in:

```
public/gallery/2026/football/
```

They appear automatically on:

- the category page — `/season/2026/football`
- the gallery index — `/gallery`
- the category's photo count everywhere else

### The folders that already exist

**2026 season** — `public/gallery/2026/`

| Folder | Category |
| --- | --- |
| `sportswonderland` | Capelli SportsWonderland (4–7) |
| `smart-logistics` | Capelli Inspire — Smart Logistics (8–12) |
| `locker-room` | Capelli Starter — Locker Room (13–15) |
| `football` | Capelli Sport — Football (8–12) |
| `code-courier` | MakeX Inspire — Code Courier (8–12) |
| `signal-rise` | MakeX Starter — Signal Rise (10–13) |

**2025 and 2024 seasons** — `public/gallery/2025/` and `public/gallery/2024/`, each with
`fruit-wonderland`, `smart-logistics`, `starter`, `challenger`.

**International events** — `public/gallery/international/`, with `wuxi-2026`,
`abu-dhabi-2024`, `thailand-2024`, `abu-dhabi-2023`, `thailand-2023`.

### Rules for photo files

- **Formats:** `.jpg`, `.jpeg`, `.png`, `.webp`, `.avif`
- **Order:** photos are sorted by filename. Name them `01-opening.jpg`, `02-round-one.jpg`,
  `03-awards.jpg` to control the order.
- **Alt text** is generated from the filename, so use real words where you can.
  `final-round-winners.jpg` becomes "Final round winners" — this is what screen readers announce
  and what search engines read. Camera filenames like `IMG_4821.jpg` are recognised as
  meaningless and fall back to the category and year instead, e.g.
  "Capelli Sport — Football, MakeX Lebanon 2026 — photo 3".
- **Size:** resize to about 2000px on the long edge before adding. The site compresses and
  serves modern formats automatically, but very large originals slow down the build.

---

## Editing text, categories and contact details

The content lives in these files:

### `content/site.ts`

Organisation name, description, email, phone, social links, the team-portal link (the portal's
registration page, `https://make-x2026.vercel.app/registration`, where a school or club creates its
account and adds its students), and the navigation menu.

### `content/seasons.ts`

Seasons, categories, age ranges, descriptions, which categories have an official printed map
(`hasMap`: the six Season 2026 categories, whose maps the field map shop sells), downloadable
rules, the international events list, and the training tracks.

To add next year's season, copy the `2026` block, change the year, slug, title and categories,
and move it to the top of the `seasons` array. Then create matching folders under
`public/gallery/<year>/`.

### `content/standalone.ts`

The categories of their own, outside every season: today **Robot en fête 2027**, whose French
simulators are named by their mission — **Tri d’entrepôt**, the French version of Warehouse Sort,
and **Logistique intelligente**, the regular mission of MakeX Inspire 2024 (a third would be one
more item of its `simulators`). Its
name, its texts (in French: the cards of its simulators on the Simulator page, its page
`/robot-en-fete`), its simulators and their lines in the menu, and who it is proposed by
(`poweredBy`: **Eddy Bachaalany**, the organiser's choice, with `page.poweredByLabel` "Proposé
par"). That name takes the place of the academy of the season simulators (`POWERED_BY`,
`src/simulator/ui/powered-by.ts`) in the title row of each of its simulators — the simulator's page
hands it to its loader, which sets it in `PoweredByContext`
(`src/simulator/ui/text/title-context.tsx`) above the loading screen and the screen — at the end of
its part of the Simulator page and in the hero of its own page. On the Simulator page the academy's
"Powered by RoboHolic Robotics Academy" stands right after the seasons, before that part. No season
counts it (see "The Tri d’entrepôt simulator (Robot en fête 2027)" and "The Logistique intelligente
simulator (Robot en fête 2027)").

### `content/shop.ts`

The field map shop: the seasons whose maps are on sale (Season 2027 and Season 2026) with their map
prices, the frame price, the maps (with the price of a map that has one of its own, the mark of a
map whose price the organiser gives, and, once the organiser confirms them, their sizes, game items
and frames), and every word of the shop and of its WhatsApp message. See "The field map shop
(/shop)".

---

## Rules, scoresheets and other downloads

Files live in `public/downloads/` and are linked from `content/seasons.ts`.

These have **already been migrated** from the old GoDaddy site. To re-fetch them (for example
after the old site changes), run:

```bash
node scripts/fetch-legacy-assets.mjs
```

Re-running skips files that are already there; pass `--force` to overwrite.

To add a new document later: put the file in `public/downloads/`, then add an entry to that
category's `downloads` array with `kind` set to `rules`, `scoresheet`, `combinations`, `stl`
or `other`. An entry can also have a `note`: one or two plain sentences that the category page
shows under the link — for what a reader of the file must know and the file itself does not say.
Three files have one: the Locker Room rules (see "Which rules" in "The Locker Room simulator"),
and the Season 2027 rules of Fire Fighter and of Fire Chief (below).

**The Capelli Starter — Locker Room rules are not fetched.** The organiser sent newer rules as a
Word file, which replaced v2.3 (the old address redirects: "Old URLs" below).
`capelli-starter-locker-room-rules.pdf` was made from it with LibreOffice, outside the
repository, without changing a word:

- Arial comes out as Liberation Sans (the same widths). The Word file sets three "−10 points."
  in "Arial Unicode MS", which was not installed: a fontconfig file (`FONTCONFIG_FILE`) maps it
  to Liberation Sans too, or they come out in another face.
- The Word file has no title. A copy of it got only `docProps/core.xml` with the title
  "Capelli Starter — Locker Room Mission — Official Rules", so that the PDF has one; `word/`
  stayed byte for byte.
- `soffice --headless --convert-to pdf`, with `HOME` set to an empty folder outside the
  repository (LibreOffice writes its profile there). Check the result with `pdfinfo` (a title,
  no author) and look at every page.

A later version goes in the same way, under the same name, so that every link stays.

### The Season 2027 rules (beta version)

The organiser asked on 4 December 2026: "Publish the rules under beta version", and again on
9 December. Each of the five Season 2027 categories has one download on its category page, of
kind `rules`:

| Category | File in `public/downloads/` | Label | Made from |
| --- | --- | --- | --- |
| Fire Cadet | `2027-fire-cadet-rules.pdf` | Fire Cadet Rules (beta version) | the organiser's Word file "Fire Cadet — Rescue City, Official Rules" of 20 November 2026 (8 pages) |
| Fire Fighter | `2027-fire-fighter-rules.pdf` | Fire Fighter Rules (beta version) | the organiser's Word file "Fire Fighter — Fire City, Official Rules" (6 pages), with a note |
| Fire Rescue Junior | `2027-fire-rescue-junior-rules.pdf` | Fire Rescue Junior Rules (beta version) | the PDF "MakeX Lebanon 2027 Fire Rescue Junior Rules", revised draft of 20 November 2026 (9 pages) |
| Fire Rescue Senior | `2027-fire-rescue-senior-rules.pdf` | Fire Rescue Senior Rules (beta version) | the same for Senior (9 pages) |
| Fire Chief | `2027-fire-chief-rules.pdf` | Fire Chief Rules (beta version) | the organiser's draft "FIRE CHIEF, Dynamic Maze Challenge, DRAFT COMPETITION RULES" (4 pages), with a note |

**Where they come from.** The organiser's Drive folder "public" of Season 2027, one sub-folder per
category. The Drone rules are not in it, and are not published (see "The Drone simulator"). No
Word file is published.

**How they were made** (9 December 2026, outside the repository):

- **The content is the organiser's, unchanged.** The two Word files were made into PDF with the
  recipe of the Locker Room file above: a copy of each, in which only `docProps/core.xml` was
  replaced by a minimal one that holds the title (`word/` stayed byte for byte), then
  `soffice --headless --convert-to pdf` with `HOME` set to an empty folder. Both files ask for the
  Aptos font, which is not installed: a fontconfig file (`FONTCONFIG_FILE`) maps Aptos and Aptos
  Display to Carlito, which is a little narrower. Without it, Aptos comes out as Inter, which is
  wider and breaks lines in the Fire Cadet tables. The emoji of Fire Cadet are drawn with Noto
  Color Emoji. One difference comes from Carlito: on page 4 of Fire Cadet, the picture of the
  Fallen Tree overlaps the picture of Road Closed a little. The organiser placed the three
  obstacle pictures as floating pictures, each at its own distance from its paragraph, and
  Carlito's lines are not as tall as Aptos's. Every picture can still be recognised and no text
  is covered, so the file is left as it is (question for the organiser: put the pictures in line
  with the text in the next Word version). The three PDFs keep every byte of their pages.
- **The Fire Chief draft held an embedded "Content Credentials" (C2PA) file**, a record of the
  software that made the draft (the catalog entries `/AF` and `/Names`). It is taken away: it
  named the software, and once the mark is added it no longer matches the file. Question for the
  organiser: should the rules say in another way how the draft was written?
- **The beta mark**, on every page of every file, one line in the top margin, centred, in
  Helvetica-Bold 9 pt, colour #B91C1C: "BETA VERSION · 9 December 2026 · These rules may still
  change · Latest version: www.makexlebanon.com". It was drawn with reportlab as an overlay and
  merged with pypdf, on top of the page: nothing of the page moved, and the mark keeps at least
  6 pt of white from the page's highest ink (measured on a rendered image of each page). A
  rendered page differs from the unmarked page only inside the mark's box, and the text of the
  PDF, minus the mark's line, is the text of the unmarked file.
- **The metadata:** `/Title` only, for example "MakeX Lebanon 2027 — Fire Cadet Rules (beta
  version)", and `/Producer` (the software). No author, subject, keywords or XMP. Check with
  `pdfinfo`.
- **The script that made and checked them is not in the repository**: it was a one-off, kept
  with the working files outside it. Use the steps above to do it again.

**The two notes.** The files are the organiser's text, so what the organiser decided after them
stands in a `note` under the link (`content/seasons.ts`):

- **Fire Fighter:** "After this file was written, the organiser decided that a match lasts 3
  minutes, and that the towers always stand in the same places: M at the school (bottom left), A
  at the hospital (bottom right), K at the bakery (top right), E at the park (top left), and X at
  the hydrant in the middle." (The file gives no
  match time, and does not say which letter stands in which corner: the answers of 20 November
  2026, "Which rules" in "The Fire Fighter simulator".)
- **Fire Chief:** "Decided by the organiser since this draft: the robot finds the fire with a
  colour sensor that looks forward, not the flame sensor the draft asks for; the fire target is
  red; and a competition maze has 13 or 16 inner walls." (The draft asks for a flame sensor and an infrared target, and
  gives no number of walls: "The Fire Chief simulator".)

**To replace a beta file with the final version:**

1. Make the PDF in the same way, **without the mark**, with the title without "(beta version)",
   and put it in `public/downloads/` **under the same name**, so that every link stays.
2. In `content/seasons.ts`, take "(beta version)" out of the label, and change the comment above
   the download.
3. Take the note away once the file says it itself (or change it to what the file still does not
   say).
4. When all five are final, change the last sentence of the 2027 introduction
   (`content/seasons.ts`) and the sentence of the home page (`src/app/page.tsx`), which say that
   the beta version is out, and their tests (`src/shop/shop-site.test.ts`,
   `src/simulator/ui/site-section.test.ts`, the test "Season 2027 rules").

**The simulators' Rules windows do not link these files yet** (the simulators did not change in
this round). Open item: link each file from its simulator's Rules window.

---

## The field map shop (/shop)

The organiser asked: "On the website add a section to purchase the maps 60$ per map invluding
items. (Frame seperate +15$) When clicking on an item it will be added to the cart and checkout by
sending the info directly to me via whatsapp i confirm and ask to make the paiment".

`/shop` sells the printed field maps of four Season 2027 missions — Fire Cadet, Fire Fighter,
Fire Rescue (one field for Fire Rescue Junior and Fire Rescue Senior) and Fire Chief — at **$60
per map with its game items, and $15 more per map with a frame**. A click on "Add map" or "Add map
with frame" puts the map in "Your order". The buyer writes a name (the school, the city and a note
are optional) and presses **Send the order on WhatsApp**: WhatsApp opens with the order written in
it, addressed to the organiser's number, and nothing reaches the organiser until the buyer presses
Send there. The organiser confirms the order in the chat and says how to pay and how the maps are
delivered or picked up. There is no payment on the website, no server code, no database and no
email: the website keeps no record of the orders; the WhatsApp chat is the record.

On 2026-12-04 the organiser added: "les cartes 2026 existent pour un prix reduit à 35$" (the 2026
maps exist at a reduced price of $35), and answered three questions: all six maps that `/kits`
lists for Season 2026 are sold; the $35 includes the game items, as for the 2027 maps; and a frame
is $15 more per map for them too. So `/shop` also sells the six Season 2026 maps — SportsWonderland,
Smart Logistics, Locker Room, Football, Code Courier and Signal Rise — each with its game items.
They are in a second part of the page, "Season 2026 maps" (`#season-2026`), after the four 2027
maps and before the notice. One order, and one WhatsApp message, can hold maps of both seasons.

On 2026-12-09 the organiser asked: "adjust the price of soccer which is 50$ without the frame.
price of code courrier and signal rise should not be mentionned put it as the organiser". So today
SportsWonderland, Smart Logistics and Locker Room are **$35 per map** ($50 with a frame), Football
(the organiser's "soccer") is **$50 per map** ($65 with a frame), and Code Courier and Signal Rise
show **no price**: "Price from the organiser" stands where a price would, and the organiser gives
the price of the map, and of its frame, on WhatsApp when confirming the order. Both maps can still
be ordered, with or without a frame.

**How the prices work.** Three things in `content/shop.ts` give a map its price:

- **The price of its season:** `mapPrice` in `shop.seasons` ($60 for Season 2027, $35 for Season
  2026). A map has it unless it says otherwise.
- **A price of its own:** `price` on the map in `shopProducts`, in place of the price of its season.
  Football has `price: 50`.
- **The organiser's price:** `priceFromOrganiser: true` on the map (Code Courier, Signal Rise). The
  map then has no price at all in the shop (`price` is `null` on the map the pages use, never 0).

A frame is `shop.framePrice` ($15) more per map, for every map with a price. For a map at the
organiser's price the shop gives no frame price either: the organiser gives it with the price of the
map (Q10 below).

No page, button, label, order line, total or message shows a dollar amount for a map at the
organiser's price, or for a frame on it:

- **Its card** shows "Price from the organiser" and no "with a frame" amount; its frame line is
  "Frame (optional): MakeX Lebanon (the organiser) gives you the price of the map and of its
  frame." (the site's name, handed in by the page); its buttons are
  "Add map" and "Add map with frame", and their labels for screen readers end with "price from the
  organiser".
- **Its line in "Your order"** shows "Price from the organiser" where the amount would stand, and
  no "(+$15 each)" beside its frames.
- **The total counts the priced lines only**, their maps and their frames; the counts of maps and
  frames count every line. So a total has three forms: "$195"; "$115 + price from the organiser";
  "Price from the organiser". With a map at the organiser's price in the order, a sentence under the
  total names it, and names the organiser once: "On WhatsApp, MakeX Lebanon (the organiser) gives
  you the price of the Code Courier map, with or without a frame. This price is not in the total."
  (with both maps: "… of the Code Courier and
  Signal Rise maps, with or without a frame. These prices are not in the total.")
- **The phone bar and the screen reader announcements** use the same three forms ("3 maps, 1 frame
  · $115 + price from the organiser").
- **The message** writes "(price from the organiser)" in place of the amount of such a line, and its
  total is "*Total: $115 + price from the organiser for 2 maps*" (the number of maps at the
  organiser's price) or "*Total: price from the organiser*".

One function words every amount (`amountWords` in `content/shop.ts`, `shopText.amount`): the cards,
the order, the phone bar, the announcements and the message all take their words from it.

The sentences about a season's prices are built from its maps, so they follow the data:

- While every map of a season has the price of its season, the sentences give that one price, as
  for Season 2027: "$60 per map with the game items, $15 more per map with a frame". An older
  season with one price is then "at a reduced price" in its heading and its sentences.
- Else (Season 2026 today) no sentence gives one price for the season, and none says "reduced
  price". The lead of its part of `/shop` names the maps by price, lowest first, then "For these
  four maps, a frame is $15 more per map.", then the maps at the organiser's price. `/kits` and
  `/season/2026` name the maps at the organiser's price first: "The organiser gives the price of
  the Code Courier and Signal Rise maps, with or without a frame. The other four cost $35 or $50 per
  map with the game items, and $15 more per map with a frame." `/contact` says the same in its own
  words: "Our field map shop sells the Season 2027 field maps at $60 per map and the six Season 2026
  field maps. Four of the Season 2026 maps cost $35 or $50 per map. For the Season 2027 maps and
  these four Season 2026 maps, a frame is $15 more per map. The organiser gives the price of the
  Code Courier and Signal Rise maps, with or without a frame. …". The
  description of `/shop` for search engines names the season and its number of missions without a
  price.
- While the organiser gives the price of at least one map, no sentence about all the maps gives a
  frame price: the first step of `/shop` and its description say "with or without a frame" where
  they said "A frame is $15 more per map.", and a sentence that gives the frame price names the
  maps it is for.

**Where it is linked from:** the Training dropdown of the menu and the phone menu ("Field map
shop", `shopLink` in `content/site.ts`); the footer, after Training; a "Season 2027 field maps"
block at the top of `/kits` and on `/season/2027`; the field-map card of `/contact`; a button in
the Season 2027 block of the home page and a link in its closing sentence; the sitemap. The shop's
Season 2026 part, `/shop#season-2026` (`shopSectionHref()` in `content/shop.ts`), is linked from
the "Season 2026 field maps" section of `/kits` ("Order a Season 2026 map"), from "Official field
maps" on `/season/2026`, and from the second link of the `/contact` card. On `/shop` itself, the
link "See the Season 2026 maps", beside the "Season 2027 maps" heading, jumps there.

**No link to /shop is fetched ahead.** Next.js fetches the page behind a link as soon as the link
is in view (or under the pointer), and for `/shop` that also loads the shop's script, about 11 KB
compressed, on the page that shows the link: through the menu, on every page. So every link to
`/shop` or to `/shop#season-2026` has `prefetch={false}`: `shopLink.prefetch` in `content/site.ts`
(the menu, the phone menu, the footer and both links of the field-map card of `/contact`), the
`prefetch` of `Button` (the teaser, the home page's button and the link of `/season/2026`), and the
home page's link and the link of `/kits`. "See the Season 2026 maps" on `/shop` is a plain in-page
link (`#season-2026`), not a Next.js link, so it fetches nothing. A new link to `/shop` needs
`prefetch={false}` too; the shop's tests check the ones there are.

**Its files:**

| File | What it holds |
| --- | --- |
| `content/shop.ts` | The seasons on sale with their map prices, the frame price, the limits, the maps (ids, seasons, categories, short names, pictures; a price of its own or the organiser's price; sizes, game items and frames once confirmed), the checks of that data (`checkShopData()`), what a card says about its map (`cardLines()`), and every word of the shop and of its message (`shopText`) |
| `src/shop/cart.ts` | The logic, with no React: the order's lines and totals (a line at the organiser's price has no amount, and the total leaves it out), the saved order, cleaning and checking the buyer's details, the message and the WhatsApp link |
| `src/shop/focus.ts` | Where the focus goes after "Continue: your details", "See your order" and "See the Season 2026 maps": to the heading of the part, once the browser has scrolled to it |
| `src/shop/order-store.ts` | The order as one store that the page's parts in the browser share (`useOrder()`), kept in the tab's session storage |
| `src/shop/*.tsx` | The parts of the page: `ShopCard` and `ShopMapsTeaser` are drawn on the server; `AddButtons`, `CardFeedback`, `OrderLines`, `OrderDetails`, `PhoneBar`, `LiveRegion`, `JumpLink` and `FocusOnArrival` run in the browser |
| `src/shop/StopScrollOnShopLinks.tsx` | Drawn once by the root layout (`src/app/layout.tsx`), so on every page: a click on a link to a part of the shop first stops the page's smooth scroll (see below). It imports React only, so the shop's script stays on the shop |
| `src/app/shop/page.tsx` | The page |
| `src/shop/*.test.ts` | The tests (`npm run test:shop`) |

**The Season 2026 part and the focus.** After a link from another page to `/shop#season-2026`,
Next.js 16 scrolls to the part but leaves the focus where it was, so the next Tab would start again
at the top of the page. `FocusOnArrival` (`src/shop/JumpLink.tsx`) then moves the focus to the
part's heading, without scrolling. After a first visit, the browser has jumped to the part itself
and set where Tab starts, and the island leaves it alone. After a reload the island leaves it alone
too, but Chromium does not always set where Tab starts: in about half of the reloads measured, the
first Tab went to the top of the page, as it does after a reload of `/shop#order`. `JumpLink` ("See
the Season 2026 maps") works like "See your order" (`focus.ts`).

The page scrolls smoothly to a link that Tab focuses (`scroll-behavior: smooth` in `globals.css`),
and Next.js does not stop that scroll when it opens the next page: Enter pressed while it still ran
(a few tenths of a second, at a normal typing pace) let it carry on in the shop after the router had
scrolled to the part, and the part's heading could end under the sticky header. So a click on a link
to a part of the shop (`/shop#season-2026`) first stops the page's scroll where it is
(`StopScrollOnShopLinks`, a listener on the window in the capture phase, before the router runs).
Other links of the site are left as they are, and so is a click that opens a new tab or window.

The maps' names, ages, platforms and pictures are not typed in the shop: they come from the
categories of each map's season in `content/seasons.ts`. The Season 2026 category names have a
dash ("Capelli Starter — Locker Room"), which the plain ASCII message must not carry, so each 2026
map has a short `name`, the end of its category's name ("Locker Room"; the build checks it). Its
title is "Locker Room field map" on the card, in the order and in the message, and the card's line
"For the Capelli Starter — Locker Room category." keeps the full name. The 2027 pictures are the
simulators' mats (`picture: 'mat'`, `public/simulator/<map>/mat.webp`), shown resized. The 2026
maps have no picture, so their cards have no picture block and no watermark, all six alike in
that.

**What to change, and where:**

- **A price** (see "How the prices work" above; all in `content/shop.ts`, in whole US dollars):
  - **Of a season, or of the frame:** the season's `mapPrice` in `shop.seasons`, or `framePrice`.
    The map price of an older season must be below the newest season's: the build checks it.
  - **Of Football:** its `price` on the line of `2026-football` in `shopProducts` (`price: 50`).
    Without `price`, Football has the price of its season again.
  - **To give Code Courier or Signal Rise a price:** on its line in `shopProducts`, write
    `price: <dollars>` in place of `priceFromOrganiser: true` (or just delete `priceFromOrganiser:
    true` for the price of its season, $35). That one line is the whole change: its card, its
    buttons, its order line, the totals, the message and the sentences of `/shop`, `/kits`,
    `/season/2026` and `/contact` then show its price, and a frame at $15 more.
  - **To put another map at the organiser's price:** write `priceFromOrganiser: true` on its line,
    and take its `price` away if it has one. A map cannot have both: the build refuses it, as it
    refuses a price that is not a whole number of dollars above 0.

  Every text, total and message follows, and an order already in a buyer's tab shows the new
  prices (an order keeps no prices). The shop's tests pin today's prices and sentences
  (`src/shop/*.test.ts`): change them in the same commit.
- **A map's size, game items or frame:** only once the organiser has confirmed them; see "Details
  to add when the organiser confirms them" below.
- **Any other word:** `shopText`, in the same file.
- **The next season's maps:** put the new season first in `shop.seasons`, with its `mapPrice`, and
  its maps first in `shopProducts`, each with a **new** id, its `season` and the slugs of the
  categories that play it (`picture: 'mat'` needs their `simulator.mat` in `content/seasons.ts`).
  Each season's maps stay together, the newest season first: the order panel and the message list
  the maps in that order, and the build checks it. Every season after the first is an older
  season: it gets its own part of `/shop`, its own section on `/kits`, and the "Official field
  maps" of `/season/<year>` leads to its part. The season that was first (2027) keeps its
  maps and their ids: never rename an id, because an order kept in a buyer's tab names its maps by
  it (and Fire Rescue stays one map for Fire Rescue Junior and Fire Rescue Senior). Set
  `hasMap: true` on its categories that have a map in the shop, so that `/kits` and
  `/season/<year>` list them, and in the same commit change the `hasMap` pins in
  `src/simulator/ui/site-section.test.ts` and the comment of `hasMap` in `content/seasons.ts`.
  The shop's tests check that the maps of Season 2026, which came into the shop as an older
  season, are exactly its `hasMap` categories, one map each, in their order, with the ids
  `2026-<slug>` (`src/shop/cart.test.ts` runs that check for every season after the first): the
  2027 maps do not fit it, so limit it to Season 2026. An order saved before a new season was put
  first is dropped when the page reads it.
- **Taking a season off:** remove it from `shop.seasons` and its maps from `shopProducts`. Its part
  of `/shop` and its section on `/kits` go with it, and an order in a tab keeps its other lines.
  `/season/<year>` then shows its `hasMap` list with "Enquire about field maps" again: check that
  this is still true, or remove `hasMap`.
- **A picture for a Season 2026 map:** only a picture that MakeX Lebanon may show. Locker Room has
  one on the site: set `picture: 'mat'` on `2026-locker-room`. For another map, put the file under
  `public/shop/` and set `picture: '/shop/<file>.webp'` (the tests check that the file exists).
  Like the 2027 pictures, it gets the "© MakeX Lebanon" watermark. Add the pictures so that no row
  of two cards mixes a tall card with a short one: from 768 px wide, the six cards stand in three
  rows of two (SportsWonderland and Smart Logistics, Locker Room and Football, Code Courier and
  Signal Rise), so give both maps of a row a picture at the same time. Change the tests that count
  pictures in the same commit.
- **The number the orders go to:** `site.contact.phoneHref` in `content/site.ts`, the `tel:` link.
  The order link, `https://wa.me/<its digits>?text=…`, is made from it (`whatsappUrl()` in
  `src/shop/cart.ts`). Never use `site.contact.whatsapp` for orders: that link opens a chat with no
  text.

**The order is kept in this browser tab only.** It is saved in the tab's session storage under
`makexlebanon:shop-order:v1` (the newest season on sale, 2027, and, for each map, how many maps
and frames), so it survives a reload, a visit to another page of the site and the trip to WhatsApp
and back, and it is gone when the tab is closed. The saved season is the newest season on sale,
whatever the seasons of the maps in the order (their ids tell them apart), so an order kept from
before the 2026 maps loads unchanged. Prices and titles are not stored (so an order kept from
before the prices of 2026-12-09 loads with all its lines, and shows today's prices and "Price from
the organiser"), and neither are the buyer's details: the name, school, city and note live only
in the page, and "Start a new order" clears them. The buyer's details travel in the wa.me address:
WhatsApp receives them when it opens in a browser, and the browser history keeps them. Start a new
order does not clear the browser history; on a shared computer, use a private window.

**Limits:** up to 99 of one map in an order (and as many frames); the name 60 characters (at least
2), the school 80, the city 40, the note 160. When the link is longer than 1,900 characters
(`LONG_LINK` in `src/shop/cart.ts`; only a large order with long details gets there: ten lines
with long details, or long Arabic details), a line under the Send button says "Your message is
long. On a computer, if the WhatsApp app does not open, choose WhatsApp Web on the WhatsApp page,
or make your note shorter." Chrome and Edge on
Windows have long dropped links to an app that are longer than 2,048 characters, with no message
(whether the newest versions still do could not be checked: Q5 below); WhatsApp Web, an ordinary
page, has no such limit.

**The message** is plain English text (WhatsApp shows its first line and the total in bold). Its
first line names the season of the order, or both seasons ("*Field map order (Seasons 2027 and
2026)*"). Then come a numbered line per map with its maps, frames and amount (in an order of both
seasons, each season's lines come under "Season 2027:" or "Season 2026:"), the total, the buyer's
details, the line "I accept that the maps must not be copied or printed (all rights reserved).",
and a request to confirm the order and say how to pay and how to get the maps. A line of a map at
the organiser's price ends with "(price from the organiser)" in place of its amount, and the total
then counts the other lines: "*Total: $115 + price from the organiser for 2 maps* (4 maps, 2
frames)", or "*Total: price from the organiser* (2 maps, 1 frame)" when no line has an amount. The
tests pin seven examples word for word (the golden messages in `src/shop/cart.test.ts`: a 2027
order, a 2026 order, the smallest order, one whose details are cleaned, Football alone, an order of
both seasons with Football, Code Courier and a note of two lines, and an order of Code Courier and
Signal Rise only). "Show the WhatsApp message" shows it on the page exactly as the link carries it,
under the line "In WhatsApp, the words between two * signs show in bold.". **The buyer can change
the message in WhatsApp before pressing Send**, so check every order's lines and total against the
prices before confirming it, and give the price of the maps at the organiser's price, and of their
frames, in the reply.

As the organiser asked ("Add all right reserved restriction of duplicating or printing the map"),
and in the organiser's terms, copying and printing, the shop shows an "All rights reserved" notice
under the maps:

> © <year> MakeX Lebanon. The field maps are protected by copyright. Copying, reproducing or
> printing a map, in whole or in part, is not allowed without written permission from MakeX
> Lebanon.

MakeX Lebanon owns every map sold in the shop, Code Courier and Signal Rise included. For Code
Courier and Signal Rise, the organiser answered on 2026-12-04: "yes makex lebanon is the owner of
these maps", and the organiser made them (Q6). So one notice covers them all: `rightsNotice` in
`content/shop.ts` takes only the year (of the build) and the owner (the site's name), as the footer
has them, and the shop's tests check that it names no other owner. The shop also shows a light "©
MakeX Lebanon" watermark on each picture (white letters with a thin dark edge, so that it shows on
white, on black lines and on colours; drawn in CSS: the image files are unchanged), the line "By
sending your order, you accept that the maps must not be copied or printed." by the WhatsApp button,
and the buyer's line in the message. The watermark is drawn over the pictures only: the full-size
mats stay public, because the simulators load them. A card with no picture has no watermark.

**Why there is no "Shop" item at the top of the menu.** The header must stay on one line (see "If
you change the site header"). At 1024 px, where the desktop menu starts, today's eight items leave
16 px of room; a ninth item "Shop" measured 32 px too wide, and Team Portal wrapped onto two lines.
So the shop is a line of the Training dropdown, next to "Competition kits".

### Details to add when the organiser confirms them

The shop is open with what the organiser said: $60 per Season 2027 map; $35 per Season 2026 map,
but $50 for Football and the organiser's price for Code Courier and Signal Rise; each map with its
game items, and $15 more per map for a frame (for Code Courier and Signal Rise the organiser gives
the frame price too: Q10). A card says nothing more about its map until the
organiser confirms it: for now each card says "The printed map with its game items." and "Frame
(optional): $15 more per map." (for Code Courier and Signal Rise: "Frame (optional): MakeX Lebanon
(the organiser) gives you the price of the map and of its frame."). Each detail below is a change of
data in `content/shop.ts`, on the map's entry in `shopProducts`; the drafts of the 2027 maps, which
are not confirmed, are in the comment above `shopProducts`. The same details are needed for the six
Season 2026 maps, and none of these details is confirmed yet. The same comment has drafts for two of
the maps: Locker Room (its print file, 1235 × 1235 mm, and the items of the rules its simulator
follows) and Signal Rise (its rules guide makes the arena of a map and a frame, 2335 × 2335 mm
inside the frame: ask whether the frame sold with this map is that frame). When you add one, change
the cards that the shop's tests pin (`src/shop/cart.test.ts`, `src/shop/shop-site.test.ts`) in the
same commit.

- **The size of each map:** set `size`, for example `size: '1.25 × 1.25 m'`. The card gains the
  line "Printed map, 1.25 × 1.25 m". The drafts are the sizes of the print files named in each
  game's `field.ts`: 1.25 × 1.25 m for Fire Cadet, Fire Fighter and Fire Rescue, 1.5 × 1.5 m for
  Fire Chief.
- **The game items of each map:** set `includes`, for example `includes: ['4 water towers', '4
  buckets']`. The card's line "The printed map with its game items." becomes "Includes: 4 water
  towers and 4 buckets." The drafts are the items of the rules the simulators follow.
- **What the frame is:** set `frameText` on each map, for example `frameText: 'the wooden border
  that goes around the map.'`. The line "Frame (optional): $15 more per map." becomes "Frame
  (optional, $15 more per map): the wooden border that goes around the map." (for a map at the
  organiser's price: "Frame (optional, price from the organiser): …"). Ask at the same time
  whether Fire Chief's wooden walls are all part of its game items, or whether its outer wall is
  the frame.

Other questions for the organiser (none of them keeps the shop closed):

- **Q1. Delivery or pick-up, and how long it takes.** The shop promises neither: it says that the
  organiser confirms the order, explains how to pay and agrees delivery or pick-up on WhatsApp,
  and the message asks "how I can get the maps". Is that right?
- **Q2. The 2026 maps.** Answered on 2026-12-04: all six Season 2026 maps are sold at $35 with
  their game items, and the frame is $15 more. Changed on 2026-12-09: Football is $50 without a
  frame, and the price of Code Courier and Signal Rise is not shown: the organiser gives it. They
  are in the shop's Season 2026 part; `/kits`, `/season/2026` and `/contact` lead there. Older
  maps: email or call us.
- **Q3. Fire Chief's platform.** "mBot2" is still to confirm in `content/seasons.ts` (see "Things
  left to fill in"), and its card shows it.
- **Q4. The two sentences that replaced "revealed soon".** The Season 2027 introduction and the
  home page said "missions, fields and rules will be revealed soon"; next to maps on sale, a
  teacher would doubt that the maps are final. Since the beta version of the rules is out
  (9 December 2026), they say that the field maps are in the shop and that the beta version of the
  rules is on each category page (`content/seasons.ts`, `src/app/page.tsx`; see "Rules, scoresheets
  and other downloads"). Other words are a change of text only.
- **Q5. Please try the link on real devices**, with a short order and a long one (10 lines, Arabic
  details, a full note): an iPhone and an Android phone, from the browser and from the WhatsApp,
  Instagram and Facebook in-app browsers; what the WhatsApp tab leaves behind when the buyer comes
  back to the browser; a Windows PC with WhatsApp Desktop, in Chrome and in Edge, with a link over
  2,048 characters; a Mac; a computer with WhatsApp Web only, and one with neither.
- **Q6. The owner of the Code Courier and Signal Rise maps.** Answered on 2026-12-04: "yes makex
  lebanon is the owner of these maps", and the organiser made them. Like every other map in the
  shop, they are MakeX Lebanon's, so the notice names no other owner: it is MakeX Lebanon's one
  notice for all ten maps. (The question came from their two rules guides, which say that Shenzhen
  Makeblock Co., Ltd. holds the copyright of the rules guide.)
- **Q7. The right to sell Code Courier and Signal Rise.** Answered on 2026-12-04, by the same
  answer: MakeX Lebanon owns these two maps, so it prints and sells them like the other maps.
- **Q8. Pictures of the 2026 maps.** Should they have pictures? Only pictures that MakeX Lebanon may
  show, given to both maps of a row at the same time (see "A picture for a Season 2026 map" above).
- **Q9. Until when are the 2026 maps sold?** Taking them off is a change of data: see "Taking a
  season off" above.
- **Q10. A frame on a Code Courier or Signal Rise map.** Is it also $15 more, and may the site say
  so? Until the answer, the site shows no amount for it: the card, the order line and the message
  say that the organiser gives the price of the map and of its frame, and the first step of `/shop`
  and its description give no frame price. If the answer is yes, showing a frame price on a map
  without a map price is a change of code, not of data: the frame line of the card
  (`shopText.card`), the line and the total of the order (`lineTotal()` in `src/shop/cart.ts`) and
  the sentences that now say "with or without a frame".

---

## The Fire Rescue simulators: Fire Rescue Junior and Fire Rescue Senior

A browser simulator of the Makeblock mBot2 for the 2027 **Fire Rescue** categories. The student
builds a program with mBlock-style blocks and watches the robot run it on the competition mat,
on any starting combination the referee could draw, scored by the category rules.

**Fire Rescue is two categories.** The organiser split the 2027 category Fire Rescue (it was
11–13 years) into two: "a category 10-12 yo where the water buckets will be randomised position
everything else at its place. 13-15 yo everything is randomized." So there are two pages, on the
same field, with the same robot, referee and examples:

| Category | Ages | What the referee draws | Combinations | Page |
| --- | --- | --- | --- | --- |
| **Fire Rescue Junior** | 10–12 | only which bucket stands on which water tower W1–W4; every person stands where the rule book shows it (square 1, the person of each building in its colour) | 24 | `/simulator/fire-rescue-junior` |
| **Fire Rescue Senior** | 13–15 | everything: the buckets, the square of each person and its colour | 9,216 | `/simulator/fire-rescue-senior` |

```
https://www.makexlebanon.com/simulator/fire-rescue-junior
https://www.makexlebanon.com/simulator/fire-rescue-senior
```

(Fire Fighter, 8–10, and Fire Chief, 14–17, keep their ages: the overlaps with Junior and Senior
stay, as the organiser said.)

**The rules files.** Each category page has its rules as a **beta version** of 9 December 2026:
"MakeX Lebanon 2027 Fire Rescue Junior Rules" and the same for Senior, revised draft of 20
November 2026, from the organiser's public folder of Season 2027 ("Rules, scoresheets and other
downloads"). The Junior file is "the rule book" of Junior's teaser: in it each person stands
"always in the left white dashed square (A1, B1, C1 and D1)", in the colour of their building —
what this simulator calls square 1, and what it plays. The Rules windows link no file yet (open
item).

**Fire Rescue Senior is the Fire Rescue simulator of before the split**, unchanged: the same game
(`src/simulator/fire-rescue/game.ts`, Game id `'fire-rescue'`), the same 9,216 combinations and
codes, the same rules text. Only its title row says "Fire Rescue Senior simulator · mBot2". Because
the Game id stays `'fire-rescue'`, the blocks and settings a student saved on the old page, and the
program files saved there, are found again on the Senior page. The old address
`/simulator/fire-rescue` is a permanent redirect to `/simulator/fire-rescue-senior` (a shared link
or a bookmark keeps the game it had), `/training/simulator/fire-rescue` goes straight there too,
and the old category page `/season/2027/fire-rescue` goes to `/season/2027`, which lists both new
categories (see "Old URLs").

**Fire Rescue Junior is the same game with a smaller draw** (`src/simulator/fire-rescue-junior/`):

- `game.ts` — `fireRescueJuniorGame` is `fireRescueGame` with its own id `'fire-rescue-junior'`
  and its own combinations. The field, the robot, the start zone, the clock, the referee and the
  score sheet are the very same functions: nothing of `src/simulator/fire-rescue/` changed.
- `scenario.ts` — the 24 Junior combinations: the four buckets on W1–W4 in every order, the
  people always those of `defaultScenario()` (the rule book: everybody in square 1, red at A, blue
  at B, yellow at C, green at D). The random draw, the list of all 24 and the code reader only
  ever give one of these 24.
- **Its code is four letters**, the bucket colours on W1 W2 W3 W4: `RGBY` is the rule book. It is
  not a Senior code (`RGBY-A1R-B1B-C1Y-D1G`). The Junior page refuses every Senior code in plain
  words — also one whose people stand as in the rule book (then it says which four letters to type)
  — and every number, with the sentence it gives any text that is no code ("… is not a Fire
  Rescue Junior code."): the Senior page reads numbers too, but never shows one, so a student
  could not know one as a Senior code. Four letters with a colour more than once say how many
  times it is there ("red is there three times")
  (`src/simulator/ui/fire-rescue-junior/junior-code.ts`).
- Its **Combination** panel offers only the buckets; the people are listed, without buttons
  (`src/simulator/ui/fire-rescue-junior/CombinationEditor.tsx`). Its **Test on many
  combinations** window plays all 24, or the one on the stage — no random lists
  (`junior-batch.ts`). Its **Rules** window says what is drawn and that everything else stands
  where the rule book shows it; the rest of the rules is Senior's, word for word (`rules.ts`).
- Its Game id keeps its saved blocks and settings apart from Senior's (`mbot2-sim:fire-rescue-junior:…`
  in the browser). It shows the block palette of Fire Rescue (`GAME_VERSIONS` in
  `src/simulator/blocks/palettes.ts`), and a program file saved in one of the two opens in the
  other without "This program was saved in the … simulator" (`programGameOf` in
  `src/simulator/ui/program-file.ts`). A Junior file opened in another game says "saved in the
  Fire Rescue Junior simulator", a Senior file "saved in the Fire Rescue Senior simulator" (the
  name of its page, `gameName` in `program-file.ts`: the id `'fire-rescue'` alone would give
  "Fire Rescue"). A file saved on the Fire Rescue page before the split says "Fire Rescue
  Senior" too: it is the same game, and the old address leads to the Senior page.
- **Blocks made on the Fire Rescue page are on the Senior page**, under the id `'fire-rescue'`;
  Junior starts with its own, empty workspace. So that a student who used the Fire Rescue page
  (then for ages 11–13) and now opens Junior does not think them lost, Junior says, in a message
  at the bottom of the screen (20 seconds), "Did you make blocks on the Fire Rescue page before?
  They are on the Fire Rescue Senior page now. To use them here, press Save there, then Open
  here." It says so each time it opens with no block but the yellow start block, and only when
  this browser keeps Fire Rescue blocks (`earlier-blocks.ts`: it reads Senior's saved blocks and
  never changes them). Not in the note "Build your program here" in the workspace: on a phone
  that note has no room for three more sentences — they would lie on Blockly's zoom buttons.
- **The examples are the Fire Rescue examples, behind the same lock:** both pages ask
  `/api/simulator/unlock` for the game `'fire-rescue'`. `content/simulator-codes.ts` and the
  examples did not change. On the 24 Junior draws they score (measured headless, the test
  `src/simulator/fire-rescue-junior/game.test.ts` pins it):

  | Example | Points on the 24 Junior draws |
  | --- | --- |
  | `hello`, `line-follow`, `gripper-demo` | 0 on all 24 (as their texts say) |
  | `one-bucket` | 20 on the 6 draws with the red bucket on W1, 0 on the other 18 |
  | `smart-bucket` | 20 on all 24 |
  | `one-person` | 20 on all 24 — the red person always waits in A1 in Junior |
  | `full-mission` | 180 on `RGBY` only; 80 to 120 on the 23 others (on average 100.8 over all 24) |

  Three descriptions were written for a draw that moves the people, and say more than is true in
  Junior (they were not changed): `one-person` says it scores "ONLY when the red person waits in
  A1 … with another combination the square is empty" — in Junior it scores on every draw;
  `smart-bucket` says "for every one of the 9216 combinations" — Junior has 24; `one-bucket` says
  that with another combination "the robot runs into the person" — in Junior the person never
  moves, only the bucket can be the wrong one.

Both cards show the picture of the Fire Rescue mat, the one the game itself shows:
`public/simulator/fire-rescue/mat.webp` (no copy of it next to the new pages).

The same simulator has more games: **Fire Chief** (the maze, ages 14–17), **Warehouse Sort**
(the beginner mission of the MakeX Lebanon Inspire category, local event), **Locker Room**
(Season 2026), **Fire Fighter** (the letter towers, ages 8–10), and **Tri d’entrepôt** (Warehouse
Sort all in French) and **Logistique intelligente** (the regular mission of MakeX Inspire 2024, in
French), the two simulators of Robot en fête 2027, a category of its own: see "The Fire Chief
simulator", "The Warehouse Sort simulator", "The Tri d’entrepôt simulator (Robot en fête 2027)",
"The Logistique intelligente simulator (Robot en fête 2027)", "The Locker Room simulator" and
"The Fire Fighter simulator" further down. One more simulator, **Fire Cadet**, is for another
robot, the mTiny, and has a screen of its own: see "The Fire Cadet simulator". And the **Drone**
(Season 2027, all ages) flies: by hand or with blocks, on a screen of its own — see "The Drone
simulator". `/simulator` lists the ten simulators: eight by season, then Tri d’entrepôt and
Logistique intelligente in the part of Robot en fête 2027 — see "The Simulator page" there. Nothing
is installed, and the student's blocks are saved in their own browser — they are never sent
anywhere. The one thing the simulator asks the website's server for is the ready-made examples: the
server decides, visitor by visitor, which of them to show and to open. See "Member codes for the
simulator examples" below.

Visitors reach each page from the Simulator page (the **Simulator** item of the menu, whose
dropdown also opens each simulator directly: "Fire Rescue Junior" and "Fire Rescue Senior" in its
group "Season 2027"), its category page and the Season 2027 block on the homepage; the Season
2027 page marks both categories with an "Online simulator" label. All of that comes from the
`simulator` entry on each of the two categories in `content/seasons.ts`. Remove an entry and its
links disappear; the simulator page itself stays.

The older, simpler simulator inside the Smart Logistics lessons
(`/training/interactive/smart-logistics`) is separate and shares nothing with this one except
the Blockly library.

### The ruler and the enlarged stage

Two helpers on the stage (the mat with its buttons, on the right of the blocks):

- **Ruler** — a button next to Zones / Sensors / Path. While it is on, every click or tap on
  the mat sets a point. Two points make a line with its length in cm (one decimal); more points
  continue the line, and every corner shows the turn the robot would make there ("90° right").
  From three points on, the total length is shown too. A first point set **on the robot** starts
  at the robot's turning centre — the middle between its two wheels, the point that "moves
  forward" moves — and the line then begins with the turn from where the robot faces now. Read
  from start to end, the numbers are a plan: turn, length, turn, length. A piece that reads
  30.0 cm is what "moves forward 30 cm" drives.
  A point is dragged by pressing on it and moving; a press that does not move is a click. A
  click on an earlier point brings the line back to exactly that point ("drive there and come
  back"); a click close beside a point sets a new point there. **Clear** removes the line, the
  **Esc** key removes the last point (with no point left, it switches the ruler off). The same
  numbers are written as text in a row under the mat, for screen readers and for copying; a long
  text scrolls inside that row. While the ruler is on, the pointer does not drag the robot; the
  buttons that turn it still work. The line stays while a match runs. When the robot is no
  longer where a line was started on it (after **Reset field**, for example), the text says
  "From where the robot was" instead of "From the robot". Nothing of the ruler is saved: after
  a reload it is off.
- **Enlarge** — a button on the top right corner of the mat. While the ruler is on, it stands
  at the end of the ruler's row under the mat instead, so that every place of the mat can be
  clicked. The stage — mat, Start / Stop, clock and score, speed, the hint line, the buttons
  under the mat and the ruler — then covers the whole browser window, with the mat as large as
  the window allows (beside the controls on a wide window, between them on a tall one; on a
  small phone held upright the mat takes the full width and the buttons under it are reached by
  scrolling). The button then reads **Shrink**; the Esc key goes back too. Esc always undoes the
  smallest thing first: a point of the ruler, then the enlarged stage, then the ruler itself.
  It is a view that covers the window, not the browser's full-screen mode, so it works on
  phones and tablets as well. It is not saved either.

The ruler measures millimetres of the mat, the same millimetres the physics uses, so its
numbers do not depend on the size of the screen. Its arithmetic, its words and the rules of the
pointer (how close a click must be to a point, what counts as a click) are in
`src/simulator/ui/ruler.ts`, the rule for the Esc key and the hint line in
`src/simulator/ui/stage-view.ts`, the layout of the enlarged stage in
`src/simulator/ui/simulator.css` (look for "The enlarged stage").

### The 3D view (tilted relief)

A second way to look at the stage. A button on the mat reads **3D view**; it lies at the other
end of the edge that carries the **Enlarge** button. A click tilts the field: the walls, the
towers, the game elements and the robot stand up, each as high as it really is. The button then
reads **From above** and brings the flat view back — it always names the view a click brings. On
the two French screens it reads **Vue 3D** and **Vue de dessus**. The choice is saved in the
student's browser, for each game on its own, together with Zones / Sensors / Path.

Only the picture changes. The physics, the sensors, the referee and the score do not know which
view is shown, so a program does the same in both. The view is drawn by hand on the same 2D
canvas, without a 3D library. The view from above is drawn exactly as before.

A browser that can draw with the graphics card shows a real 3D picture in the place of this
drawing, with a camera that can be moved: see "The real 3D view" below. The drawing described
here is then what is shown whenever that picture cannot be.

**Which games have it.** The eight games that share the general screen: Fire Rescue Junior and
Senior, Fire Chief, Fire Fighter, Locker Room, Warehouse Sort, Tri d’entrepôt and Logistique
intelligente. Not Fire Cadet, whose stage has drawings of its own, and not the Drone, which has a
3D view of its own.

**Which view comes first.** A first visit shows **the view from above**. One constant decides
that: `DEFAULT_VIEW` in `src/simulator/ui/SimulatorApp.tsx` (`relief: false` is the view from
above, `relief: true` is the 3D view). A student who has already chosen keeps their choice.

How the field is seen:

- **The tilt.** The field is seen from its south side, the lower edge of the mat. The view is
  tilted to **60 degrees** above the table; 90 degrees would be the view from above. A row of the
  mat then takes **87 %** of its real depth on the screen, and a thing rises by half of its real
  height. Nothing is turned and nothing gets smaller with distance, so every thing keeps its
  column on the screen when the view changes.
- **The mat** keeps its width and its left edge. Tilted, it is less deep. It sits in the middle of
  the height this frees, so there is room above it for what stands at the far edge. On a small
  stage it moves down a little more if something that stands on the field when a match begins
  would be cut off at the top (in Fire Chief: the flame of the fire at the far wall). It does
  not move while a match is played.
- **Heights** are not written down for this view. Each one is read from what the physics already
  has: the height of a wall, of a game element, of the robot's body, of the claw right now. A new
  game or a changed field needs nothing here.
- **Walls.** A wall up to 100 mm high is a solid box. A wall taller than **100 mm** would hide
  what stands behind it — the walls of Fire Chief are 150 mm high — so it is a see-through pane
  with a solid top edge. A tall wall that runs along the near or the far edge of the mat is
  drawn in another way. Along the near edge it would stand in front of the whole field: it is
  cut down to a kerb **20 mm** high. Along the far edge it has only the table behind it: it
  stays solid, at its full height.
- **Shadows** lie on the floor, to the right of a thing and towards the viewer. They show where a
  thing stands and how high it is. A tall wall casts only the shadow of a wall **60 mm** high, a
  line at its foot; the kerb casts none.
- **The robot** is a box as high as its body. Its top is the drawing of the view from above, laid
  flat on the box; a wheel shows on a long side that faces the viewer. The claw is drawn at the
  height it has right now. A thin outline of its two fingers is drawn over everything that
  stands on the field: a lowered claw is behind the body when the robot faces up the mat. Where
  such an outline would run through the letter on the thing in the claw, the letter is written
  after it and stays whole. Where something stands in front of that letter, the letter is not
  written after the outline: it stays with the top it is written on, and is hidden as far as
  the thing in front covers that top.
- **A thing the claw holds up.** Without perspective, "higher" and "further up the mat" look the
  same. So a dashed mark on the floor shows the place straight under the thing: that is where it
  really is.
- **The Team Box** of Locker Room, while it rides on the robot, is drawn as glass: the screen and
  the lights of the robot still show under it.
- **Zones, Sensors and Path** work as in the view from above. The name of a zone is tried below
  its area first, because what stands in the area rises over the strip above it. The beam of the
  ultrasonic sensor lies on the floor; the dots of the line sensor, the reach of the colour sensor
  and the air of the fan are drawn at the height of the robot's top. The distance the ultrasonic
  sensor reads is written after everything that stands on the field, after the outlines of the
  claw and after the names of the zones, so that none of them covers a part of the number. Only
  the red outline of a start pose that is not allowed is painted later still. The dots of the
  line sensor are painted over everything that stands on the field, as from above; the outlines
  of the claw, the names of the zones and the distance come after them. The dots are not painted
  across a thing in the claw that is in front of the robot: then they are painted with the
  robot, under that thing.

**The pointer.** The robot is taken by its picture: a press anywhere on its top or its sides
grabs it. It does not jump under the pointer, and it then moves as far as the floor under the
pointer moves. Should the view change while the robot is held (the view button, the ruler), the
robot stays where it is and follows the pointer in the view that is shown from then on. The
arrow keys and Q / E work as before.

**The ruler measures on the view from above**, where a pixel is the same distance in every
direction. While the ruler is on, the stage shows the view from above and the view button is
hidden; the 3D view comes back by itself when the ruler is switched off. The first time this
happens in a visit, a short message says so.

The view is in three files in `src/simulator/ui/`:

| File | What is in it |
| --- | --- |
| `relief.ts` | The arithmetic: the numbers above, where the mat sits, the way from a point of the field to the screen and back, the order in which things must be painted, the shadows, and whether the pointer is on the robot |
| `relief-list.ts` | What is painted: one moment of a match becomes a plain list of things to paint, in order, with every colour |
| `relief-paint.ts` | The painter: it carries that list out on the canvas, and nothing else |

The first two use no canvas: every decision is taken there, and the painter decides nothing.
What lies flat — the mat, the zones, the path, the top of the robot and of a game element — is
painted by the painters of the view from above (`src/simulator/ui/render.ts`), laid flat at its
height: it looks as it does there. Which view the stage shows is one question, `showsRelief` in
`src/simulator/ui/stage-view.ts`; `StageCanvas.tsx` asks it for the painter, for the pointer
and for the name of the canvas.

| To change… | Edit |
| --- | --- |
| The tilt (`RELIEF_TILT_DEG`), the height above which a wall is see-through (`SEE_THROUGH_FROM`), the height of the kerb (`KERB_HEIGHT`), the shadow of a tall wall (`TALL_WALL_SHADOW`), where the light comes from (`LIGHT`) | `src/simulator/ui/relief.ts` — and the numbers above: a test in `relief.test.ts` reads them from this section |
| The colours of the side faces, the grey of the shadows, the outlines, the dashed mark | `src/simulator/ui/relief-list.ts` |
| Which view a first visit shows | `DEFAULT_VIEW` in `src/simulator/ui/SimulatorApp.tsx` — and the sentence "A first visit shows …" above: the same test reads it |
| The words of the button, its hints and the message of the ruler | `src/simulator/ui/text/en.tsx` (English), `src/simulator/ui/text/fr-screen.tsx` (French); the name of the canvas for a screen reader, in French: `src/simulator/ui/text/fr-stage.tsx` |

Its tests are `relief.test.ts`, `relief-list.test.ts`, `relief-paint.test.ts` and
`relief-stage.test.ts`, beside the files. Two test files hold fingerprints of whole pictures.
`render-baseline.test.ts` holds those of the view from above: work on the 3D view must leave
them as they are. `relief-paint.test.ts` holds one of the 3D picture of each game: a deliberate
change of the look changes them, and the failed test prints the new ones to copy in.

Known limits of the 3D view:

- **Shadows hardly show on the dark mats** (Locker Room, Warehouse Sort, Tri d’entrepôt,
  Logistique intelligente). They fall on the floor only, never on another thing, and their
  edges are hard.
- **The robot's top is a flat lid**: the drawing of the view from above, not a model of the
  robot. What the Sensors switch draws over the robot rides at the height of that lid.
- **A lowered claw is behind the robot's body** when the robot faces up the mat. Only its
  outline shows it.
- **A thing that is held up looks further away.** The dashed mark on the floor says where it is.
- **The name of a zone is written over everything that stands on the field.** It can lie across
  the robot. Only the distance of the ultrasonic sensor and the red outline of a refused start
  pose are painted after the names. The distance can also lie over a letter on the thing in
  the claw when the two fall on the same spot.
- **The distance can run off the stage.** In the five games whose field has no wall at all, the
  beam of the ultrasonic sensor can end near the edge of the stage. The distance is written
  beside the end of the beam, and a part of it can then be cut off by that edge. The view from
  above does the same.
- **A letter on the thing in the claw that is partly behind another thing** can have the
  outline of the claw across the part that still shows — also for a moment, while a thing in
  front only just reaches it.
- **On a very small stage in Locker Room** (320 pixels wide), the letter of the token in the
  claw and the words "Team Box" can fall on the same spot.
- **Rings.** Three things can each stand partly in front of the next one. No order of painting
  is right then, and for that one pose a patch of a few pixels may be painted in the wrong
  order. (It is rare: in the test that plays 2,400 moments on the eight fields it happens in 4,
  and no wrong point is found in them. Longer runs did find a few wrong points in such poses, in
  Locker Room and in Fire Fighter.)
- **The letter flaps of Fire Fighter** are painted after whatever takes up the same room, so
  that the letter stays readable — also where the other thing is the nearer one.

### The real 3D view (a camera that can be moved)

Where the browser can draw with the graphics card (WebGL 2: every current phone, tablet and
computer), the **3D view** button shows more than the tilted drawing: a real 3D picture of the
same match. The robot is a model of the mBot2 with the gripper of the Smart World Add-on Pack,
the water buckets and the people of Fire Rescue have the shapes the organiser drew for 3D
printing, a lamp throws shadows, and the camera can be moved round the field.

Nothing has to be chosen and nothing can go wrong by it: the tilted drawing of the section above
stays under the 3D picture and is what the student sees while the 3D code is still on its way,
in a browser that cannot draw it, and from the moment the graphics card takes its picture away.
After such a loss, and when the 3D code could not be fetched, the stage does not try again by
itself: the camera buttons go, and the last button of the column stays to ask for a new 3D
picture. A browser that says it can draw with the graphics card and then cannot is not asked
again until the page is loaded anew. Only the picture changes. The physics, the sensors, the
referee and the score do not know which view is shown.

**Which games have it.** The eight games that have the tilted view. Not Fire Cadet and not the
Drone.

**The camera.** A short column of round-cornered buttons lies on the right edge of the mat:

| Button | What it does |
| --- | --- |
| The first one | Moves the camera to its next place: **whole mat** (the field from its lower edge, as large as the stage allows), **behind the robot** (it follows the robot and turns with it), **close to the robot** (low, from the front, to watch the claw). Its name says where the camera stands now, and that a press moves it on. |
| The two arrows | Turn the camera round what it looks at, 15 degrees a press. |
| Plus and minus | Move the camera closer and further away. |
| The last one | Goes back to the simple, tilted picture — for a tablet or a computer that is too slow — and brings the 3D picture back. |

With a mouse the mat can also be dragged: sideways turns the camera, up and down tilts it. (While
the robot can be placed, a press on the robot still drags the robot.) On a touch screen two
fingers do the same, and two fingers moved apart or together bring the camera closer or further
away. One finger does what it always did: on the robot it drags the robot, anywhere else it
scrolls the page. The robot is placed as in the other views: drag it, turn it with the mouse
wheel or with Q and E, move it with the arrow keys. In the 3D picture the arrow keys move it
the way the arrows point on the screen, from whichever side of the mat the camera looks (the
nearest quarter turn); and while the robot is held, the camera stands still.

Which of its three places the camera stands in, and whether the simple picture was asked for, is
remembered in the student's browser — once for the device, not for each game (the key
`mbot2-sim:stage3d`): a tablet that is too slow in one game is too slow in every game. How far
the camera was turned, tilted or moved closer is not remembered: it starts afresh in another
place, after the view from above or the simple picture, and when the page is loaded again.

**The ruler.** While the ruler is on the field is seen from above, as in the tilted view; the 3D
picture comes back when the ruler goes off.

**Slow devices.** The stage paints a frame only when there is something new to see. While a
match runs it watches how long its frames take, and when they take too long it steps down, three
times at most: fewer pixels and smaller shadows, then no shadows, then fewer pixels still. It
does not step up again while the 3D picture stays open; after the view from above or the simple
picture it starts again from the best look. The steps and the numbers that decide them are at
the top of `src/simulator/ui/stage3d/world3d.ts` (`QUALITY`, `SLOW_FRAME_MS`, `SLOW_FRAMES`, and
`LONG_GAPS` for a device so slow that every frame takes more than a quarter of a second).

**What it loads.** The 3D picture is drawn with three.js (a free library, MIT licence; the line
`"three"` in `package.json`, fixed to one version). It and the models are fetched only when a
student first looks at the 3D view: one download of about 195 KB (725 KB once
unpacked). No other page, and no student who stays in the view from above, downloads any of it;
a test keeps it so for the simulator screens (`wiring.test.ts`).

**The organiser's game elements.** The bucket and the person of Fire Rescue are the organiser's
own drawing (the file "Super Juttuli", 23 December 2026). Its numbers are in
`src/simulator/ui/stage3d/pieces-data.ts`; the file itself is not kept in the repository. To
take a new drawing:

1. Save it as a binary STL file in which the piece stands as it stands on the table
   (millimetres, height = z).
2. Run `node scripts/stl-to-piece.mjs FILE.stl`. It prints one entry for every separate solid of
   the file, the smallest first, with its measures above it.
3. Copy the entry of the piece — from `{` to `}`, without the comma after it — over the old one
   in `pieces-data.ts`.
4. Set the places of its letter in `pieces.ts` (`BUCKET_LETTERING`, `PERSON_LETTERING`), and put
   its measures and its number of triangles in `pieces.test.ts` and `wiring.test.ts` and in
   "Its limits" below.
5. Run `npm run test:sim`, and look at the piece in the 3D view.

A drawing whose foot is larger than the box of the rule book is not shown: the stage then draws
its own shape. The physics is not changed by a drawing: it still works with the boxes of the
rule book (`BUCKET_SIZE`, `BUCKET_HEIGHT`, `PERSON_SIZE`, `PERSON_HEIGHT` in
`src/simulator/fire-rescue/field.ts`). Where the drawing and the box differ, the picture shows
the drawing — see the limits below.

**Where its files are.** All in `src/simulator/ui/stage3d/`:

| File | What is in it |
| --- | --- |
| `Stage3DLayer.tsx` | The layer over the stage: it fetches the 3D code, shows the camera buttons, and answers the stage's questions about the pointer |
| `world3d.ts` | The 3D stage itself: the table, the mat, the light, the camera, when a frame is painted, the steps for slow devices |
| `camera.ts` | Where the camera stands in each of its three places, how far it can be turned, tilted and moved, and which point of the floor is under the pointer — plain numbers, each with what it does, at the top of the file |
| `camera-modes.ts` | The names of the three places of the camera: the only part of the camera every simulator page loads |
| `robot-model.ts` | The robot: the mBot2, its gripper or its fan |
| `things-model.ts` | The game elements, the walls and what the referee holds |
| `marks-model.ts` | What the three switches under the mat show (zones, sensors, path), the start zone and the red outline of a refused start pose |
| `pieces.ts`, `pieces-data.ts` | The organiser's game elements |
| `availability.ts` | Whether the browser can draw it, and what the student chose |
| `space.ts`, `contract.ts` | How the field's millimetres lie in the 3D picture, and what the parts promise each other |

The stage itself (`src/simulator/ui/StageCanvas.tsx`) puts the layer over its canvas. That canvas
stays the one that is pressed, focused and named, so the pointer and the keyboard work in the 3D
picture through the code they always used.

**What is tested, and what is not.** `npm test` checks the arithmetic of the camera and of the
pointer, that every model — the robot, the game elements, the walls, the marks — stands where
the physics has its thing, the words in both languages, and that the 3D code reaches no
simulator screen that does not show it. It does not run `world3d.ts`, which puts the parts
together with the graphics card, and it cannot check the picture: Node has no graphics card.
After a change to how something looks, open the simulator in a browser and look at it in the 3D
view.

**Its limits.**

- **The physics is the physics of the view from above.** Every thing is still an upright box:
  nothing tips over, nothing rolls, and the claw goes straight up and down. The 3D picture shows
  that match; it does not make it more real.
- **The organiser's pieces do not fill their boxes exactly.** For the physics a bucket is 40 mm
  high and a person a box of 40 x 40 x 60 mm; the drawn bucket is 50 mm high with a rim 50 mm
  long, and the drawn person is 76 mm high with its head and 50 mm wide at its arms. The robot,
  the claw and the sensors meet the box, so the upper 10 mm of a bucket, its rim, and the head
  and the arms of a person are seen but not touched. The drawn person is also thinner than its
  box (30 mm on a 40 mm box): from its front or its back the robot and the claw stop 5 mm
  before the figure.
- **The model of the robot is drawn by hand** from photographs of the mBot2 with the Smart World
  gripper: it has the measures of the physics, not every screw of the real robot. On the real
  robot the arm swings about a pivot and carries the claw and the ultrasonic sensor with it. In
  the model the frame of the arm stands still, the claw goes straight up on two thin rods in
  front of the nose, the sensor stays where the physics has it, and the servo of the claw sits
  beside the body, not between the fingers.
- **A first visit shows the view from above**, as before (`DEFAULT_VIEW`): the 3D picture is one
  press on **3D view** away.
- **One finger cannot turn the camera** on a touch screen: it scrolls the page, as on every
  other part of the page. Two fingers or the buttons turn it. Nothing on the screen says that
  two fingers move the camera: the sentence is in the tooltip of the turn buttons, which a touch
  screen does not show.
- **No button tilts the camera.** A mouse drag or two fingers do; with the keyboard alone it can
  be turned and moved closer, not tilted.
- **The camera does not look for a free line of sight.** A game element can stand between the
  camera and the robot; the turn buttons bring the robot back into view. (A wall of the Fire
  Chief maze does not hide the robot: a wall that stands in front of it, or close to the camera,
  is drawn as its two lines only, the one on the mat and the one along its top.)
- **The name of a zone does not make way for the robot.** With the zones switched on, a name can
  lie under the robot that stands on it, and over a word the mat itself has printed there. The
  names of the Fire Chief rooms do keep clear of the walls.

### Where its files live

(The files that only Fire Chief has are listed in "The Fire Chief simulator" below.)

| Folder | What is in it |
| --- | --- |
| `src/simulator/core/` | The physics: the robot, its motors and sensors, collisions, the match clock |
| `src/simulator/vm/` | The interpreter that runs a block program, one block at a time |
| `src/simulator/blocks/` | The block language: every block, its colour and its place in the palette |
| `src/simulator/fire-rescue/` | Everything specific to Fire Rescue (the Senior game): the mat, the combinations, the referee, the example programs |
| `src/simulator/fire-rescue-junior/` | Fire Rescue Junior: the same game with its own id and only the 24 bucket draws |
| `src/simulator/members/` | The codes (member codes and advanced codes): what a code looks like, its fingerprint, and the check the server makes |
| `src/app/api/simulator/unlock/` | The address on the website that checks a code and hands out the examples a visitor may see |
| `src/simulator/ui/` | What you see: the screen, its buttons and panels, the drawing of the mat, and its stylesheet (`simulator.css`) |
| `src/simulator/ui/relief.ts`, `relief-list.ts`, `relief-paint.ts` | The 3D view of the stage: its arithmetic, the list of what is painted, the painter — see "The 3D view (tilted relief)" above |
| `src/simulator/ui/stage3d/` | The real 3D view, for a browser that can draw with the graphics card: the camera, the models, the layer over the stage — see "The real 3D view" above |
| `scripts/stl-to-piece.mjs` | Turns a 3D-printing file (STL) of a game element into the numbers the real 3D view draws it from |
| `src/app/simulator/fire-rescue-junior/`, `src/app/simulator/fire-rescue-senior/` | The two pages: their addresses, titles and descriptions |
| `src/simulator/ui/fire-rescue/`, `src/simulator/ui/fire-rescue-junior/` | The screen parts of Senior and of Junior (rules, combination editor; Junior also its words, codes and test lists) |
| `public/simulator/fire-rescue/` | The two pictures of the mat, for both pages: `mat.webp` is the one shown, `mat-sensor.webp` is the one the line sensor reads |
| `public/blockly-media/` | Blockly's own small pictures, shared with the Smart Logistics lessons |

### What to change, and where

| To change… | Edit |
| --- | --- |
| The programs in the **Examples** window, and the texts that explain them | `src/simulator/fire-rescue/samples.ts` |
| The title or the level of an example, and the headings "Starter", "Intermediate", "Advanced" | `src/simulator/fire-rescue/sample-catalog.ts` |
| Who may see and open the examples: the advanced codes, and which example belongs to which group (students' codes come from the Team Portal) | `content/simulator-codes.ts` — see the next section |
| What the **Examples** window says about codes (the hint under the field, "That code does not work.", …) | `src/simulator/ui/examples-words.ts` |
| The measurements of the mat (zones, lines, tower squares, sizes of the elements) | `src/simulator/fire-rescue/field.ts` |
| The scoring (points, bonus, penalties, what counts as delivered) | `src/simulator/fire-rescue/game.ts` |
| The short rules behind the **Rules** button | `src/simulator/ui/fire-rescue/rules.ts` (Senior, and every section after "The field" for both); `src/simulator/ui/fire-rescue-junior/rules.ts` (Junior's "The field") |
| What Fire Rescue Junior draws, and its codes | `src/simulator/fire-rescue-junior/scenario.ts`; the sentences for a refused code: `src/simulator/ui/fire-rescue-junior/junior-code.ts` |
| The words of the Junior screen ("24 combinations are possible: only the buckets …") | `src/simulator/ui/fire-rescue-junior/words.ts` |
| What the ruler says ("32.5 cm, then 90° right, …", "Click the mat to set the first point"), and how close a click must be to a point of the ruler (`RULER_REACH`) | `src/simulator/ui/ruler.ts` |
| How the 3D view looks (its tilt, the see-through walls, the shadows, the colours), and which view a first visit shows | `src/simulator/ui/relief.ts`, `src/simulator/ui/relief-list.ts`, `DEFAULT_VIEW` in `src/simulator/ui/SimulatorApp.tsx` — see the table in "The 3D view (tilted relief)" above |
| The real 3D view: where its camera stands and how far it moves; its light and its steps for slow devices; how the robot or a game element looks | `camera.ts` (the numbers at its top); `world3d.ts`; `robot-model.ts`, `things-model.ts` — all in `src/simulator/ui/stage3d/`, see "The real 3D view" above |
| The shape of the bucket or of the person of Fire Rescue in the real 3D view | `src/simulator/ui/stage3d/pieces-data.ts`, made with `node scripts/stl-to-piece.mjs FILE.stl` |
| The measurements of the robot | `src/simulator/core/robot.ts` |
| The text on the cards that lead to the simulators, the names and the ages of the two categories | `content/seasons.ts` |

The scoring file and the short rules are two separate things: the first one decides the points,
the second is only the summary students read. Change both when a rule changes.

### Member codes for the simulator examples

**Since 12 December 2026 every student has a personal code from the Team Portal.** A school or
club signs up on the portal; each student it adds gets a code there, and the club hands it out
(the school or club also gets a class code for its other students). Since that day a simulator
needs such a code to run (looking at the field, building a program and reading the rules stay
open to everybody), and the code opens the examples for members, as a member code did before.
The member codes stopped working on that day: they open nothing any more. The site asks the
portal about each code; both sites share one secret setting, `SIMULATOR_CHECK_SECRET`, whose
value is typed in Vercel only — exactly the same in both projects, with nothing before or after
it. This site takes spaces, tabs and line breaks off its two ends, and nothing else. What is
left must have at least 32 characters, at least 12 of them different; it must be made only of
the characters of an American (US) keyboard — plain letters, digits, signs and the ordinary
space (no accented letter, no Arabic letter, no emoji, no £ or €, no other kind of space); and
nowhere may it hold the letters "makex", in capitals or small letters (so no "MakeX" either). A
value that breaks the rule counts as missing, and the site's log on Vercel says so:
`SIMULATOR_CHECK_SECRET is missing or too weak` (once on each copy of the server, at the first
student's code it checks). To change the value, type the new one in both projects
(**Settings → Environment Variables**), then redeploy both: in Vercel, **Deployments**, the
latest deployment marked **Production**, **Redeploy**. Then type a student's code in a simulator
and look at the site's log: no line may say `portal check failed`. Such a line names what went
wrong — `status 401`, for instance, when the two values are not the same.

The question the site asks and each answer of the portal are written down in
`src/simulator/members/simulator-check-contract.json`, and the site's tests pin its SHA-256. The
portal is to hold the same file and pin the same SHA-256 in its own tests (still to come there):
from then on, a change of that file is made in both copies, and both pins, together.

The simulators have nine games with examples: **Fire Rescue** (both pages, Fire Rescue Junior
and Fire Rescue Senior, show the same examples: both ask for the game `'fire-rescue'`), **Fire
Chief** (the maze), **Warehouse Sort** (Inspire, beginner), **Locker Room** (Capelli Starter,
Season 2026), **Fire Fighter** (Season 2027, ages 8–10), and the two of Robot en fête 2027,
**Tri d’entrepôt** (Warehouse Sort in French: the game `'robot-en-fete'`) and **Logistique
intelligente** (the regular mission of MakeX Inspire 2024 in French: the game
`'logistique-intelligente'`), for the mBot2, **Fire Cadet** (Season 2027, ages 4–7) for the
mTiny, and the **Drone** (Season 2027, all ages), flown by hand or with blocks. Each has its own
**Examples** window with ready-made programs (in Fire Cadet: rows of
coding cards): seven in Fire Rescue, six in Fire Chief, six in Warehouse Sort, six in Locker Room,
six in Fire Cadet, six in Fire Fighter, six in Tri d’entrepôt (the six of Warehouse Sort, in
French), six in Logistique intelligente, six in the Drone. In every game the examples are in three
groups, and there are two kinds of codes:

| Group | Now in it, in Fire Rescue | Now in it, in Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt, Logistique intelligente and the Drone | Who sees the card | Who can open it |
| --- | --- | --- | --- | --- |
| **Open to everyone** | the three starter examples | the three starter examples | everybody | everybody, without a code |
| **For members** | the two intermediate examples | the two intermediate examples | everybody — with a lock and "Needs a code" | a **student's code** from the Team Portal (or a class code), or an advanced code |
| **For advanced codes only** | the two advanced examples | the one advanced example | nobody else | an **advanced code** |

So there are three kinds of visitor, and each sees the same in every game:

- **No code.** Three open cards, two locked ones. Nothing else.
- **A student's code** from the Team Portal, or a class code. Five open cards. Nothing else.
- **An advanced code.** All the cards of that game — seven in Fire Rescue, six in Fire Chief,
  Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt, Logistique intelligente
  and the Drone — under the headings Starter, Intermediate and Advanced (in the two games of Robot
  en fête 2027: Premiers pas, Intermédiaire, Avancé).

**One set of codes for all nine games.** There is no code "for Fire Rescue", "for Fire Chief",
"for Warehouse Sort", "for Locker Room", "for Fire Cadet", "for Fire Fighter", "for Tri
d’entrepôt", "for Logistique intelligente" or "for the Drone". A student's code opens the examples
for members in every game, and an advanced code opens every example in every game. The advanced
codes you have already handed out work in every game as they are: there is nothing to make and
nothing to hand out again. Cancelling a code cancels it in every game.

An example of the third group is *hidden*, not locked. A visitor, and a student with an ordinary
code, do not see its card, its title, the "Advanced" heading or a count — nothing on
the screen, and nothing in what their browser downloads, tells them that there is more. Not
one word about the examples is part of the pages themselves: the website's server sends each
browser the cards it may show, and it sends an advanced example only after it has checked an
advanced code.

**The two kinds of code look the same.** Both look like `FIRE-7K2M-9QXD` and are typed into the
same field. A student's code (or a class code) comes from the Team Portal and is on no list here:
the site asks the portal about it. An advanced code is one on the list `advancedSimulatorCodes`
in `content/simulator-codes.ts`. The script numbers advanced codes `A1, A2, A3 …` (the member
codes it made before 12 December 2026 are numbered `1, 2, 3 …`; they open nothing any more).

**How somebody uses a code.** In the simulator: **Examples**, type the code under "I have a
code", **Unlock**. Capitals, dashes and spaces do not matter. The cards open at once,
with their descriptions and a "Load this example" button. The browser remembers the code, so
it is typed once per device, and the simulator checks it with the server again on every visit.

The code is remembered once for all games. Somebody who typed a code in Fire Rescue — also
long ago, before Fire Chief existed — finds the examples of Fire Chief, Warehouse Sort, Locker
Room, Fire Cadet, Fire Fighter, Tri d’entrepôt, Logistique intelligente and the Drone open in the
same browser without typing anything, and the other way round. Other tabs of the same browser that
have a simulator open follow at once: a code that is accepted in one tab opens the examples in the
others too (each asks the server what the code opens in its own game). A tab that follows stands as
it does after a fresh load with that code: what an earlier code had opened there is closed until the
server has answered, and if the server cannot be reached the tab says so and offers "Try again".
Only the tab in which a code was typed saves it; a tab that follows never writes it back, and an
answer that comes after the code was forgotten or replaced is dropped — so "Forget" stays forgotten,
and tabs never go on asking each other.

- **A member who gets an advanced code later** presses **Use a different code** in the same
  window and types the new one. Nothing has to be forgotten first. If the new code is
  accepted it takes the place of the old one; if it is not — a typing mistake — everything
  stays as it was.
- **"Forget this code on this device"**, in the same window, removes the code from the
  browser — useful on a shared computer. It is then forgotten for every game, and every other
  tab of that browser that has a simulator open locks its examples in the same moment (also
  the advanced ones): nobody has to remember to close or reload the other tab.
- **A saved code that no longer works is forgotten by itself.** When the website refuses the
  code saved in a browser — a class code that was replaced by a new one, the code of a student
  taken off the list, or a member code after 12 December 2026 — the browser forgets it, for
  every game and in every tab, and the window asks for a code again. A code that is only paused
  (the school or club is waiting for approval, or its codes are stopped) stays saved and works
  again once the pause ends; so does a code that could not be checked.

#### What you change, and where

Everything you decide about the examples and the advanced codes is in one file,
**`content/simulator-codes.ts`** (students' codes are decided on the Team Portal). It has four
parts, in this order, each with its own explanation:

1. `examplesOpenToEveryone` — the examples that need no code
2. `examplesForAdvancedCodesOnly` — the examples only an advanced code shows
3. `simulatorCodes` — the member codes (a long list; they open nothing since 12 December 2026)
4. `advancedSimulatorCodes` — the advanced codes (at the very end of the file)

The explanations inside the file were written while member codes still worked. Where they speak
of member codes — what they open, making, cancelling or handing them out — follow this section
instead: member codes open nothing since 12 December 2026, and only advanced codes are made there
now.

After any change: save, commit and push. The change is live once Vercel has redeployed.

**Moving an example between the three groups.** Every example has an id; the ids of all
nine games are listed at the top of the file:

- Fire Rescue: `'hello'`, `'line-follow'`, `'gripper-demo'`, `'one-bucket'`, `'one-person'`,
  `'smart-bucket'`, `'full-mission'`
- Fire Chief: `'chief-first-wall'`, `'chief-count-lines'`, `'chief-flame-fan'`,
  `'chief-wall-follow'`, `'chief-face-flame'`, `'chief-full-mission'`
- Warehouse Sort: `'sort-leave-start'`, `'sort-white-line'`, `'sort-cube-colour'`,
  `'sort-one-cube'`, `'sort-two-cubes'`, `'sort-all-cubes'`
- Locker Room: `'locker-to-station'`, `'locker-follow-line'`, `'locker-read-card'`,
  `'locker-team-cube'`, `'locker-two-tokens'`, `'locker-whole-mission'`
- Fire Cadet: `'cadet-three-forward'`, `'cadet-there-and-back'`, `'cadet-turn-around'`,
  `'cadet-two-rescues'`, `'cadet-round-the-sign'`, `'cadet-all-four'`
- Fire Fighter: `'fighter-first-grab'`, `'fighter-line-to-t'`, `'fighter-yellow-x'`,
  `'fighter-left-bay'`, `'fighter-right-bay'`, `'fighter-whole-mission'`
- Tri d’entrepôt (Robot en fête 2027): `'fete-leave-start'`, `'fete-white-line'`,
  `'fete-cube-colour'`, `'fete-one-cube'`, `'fete-two-cubes'`, `'fete-all-cubes'`
- Logistique intelligente (Robot en fête 2027): `'logi-ligne-croix'`, `'logi-cube-dessus'`,
  `'logi-un-cube-e8'`, `'logi-pile-e7'`, `'logi-empiler-e6'`, `'logi-toute-mission'`
- Drone: `'drone-first-hop'`, `'drone-hop-helipad'`, `'drone-window-one'`, `'drone-two-windows'`,
  `'drone-red-hover'`, `'drone-every-window'`

Lists 1 and 2 hold the ids of all nine games together, one below the other. Every id of Fire
Chief begins with `chief-`, every id of Warehouse Sort with `sort-`, every id of Locker Room
with `locker-`, every id of Fire Cadet with `cadet-`, every id of Fire Fighter with
`fighter-`, every id of Tri d’entrepôt with `fete-` and every id of Logistique intelligente with
`logi-`, and every id of the Drone with `drone-`, so they cannot be mixed up: `'full-mission'` is
the full mission of Fire Rescue, `'chief-full-mission'` the one of Fire Chief. A line decides about
that one example, in its own game, and about nothing in another game. Tri d’entrepôt shows the six
programs of Warehouse Sort in French, but it is a game of its own: a line about `'sort-one-cube'`
decides nothing for `'fete-one-cube'`. To open or to hide an example on both pages, write both ids.

An example is in a group because of the list its id is on:

| To put an example into the group… | Its id must be… |
| --- | --- |
| **Open to everyone** | on list 1 (`examplesOpenToEveryone`), and not on list 2 |
| **For members** | on neither list |
| **For advanced codes only** | on list 2 (`examplesForAdvancedCodesOnly`), and not on list 1 |

To add an id to a list, write it on a line of its own between the square brackets, in quotes
and followed by a comma — `'one-bucket',`. To take it off, delete that line. Three examples:

- *Show "Smart bucket" to all members* (locked for visitors): delete the line `'smart-bucket',`
  from list 2.
- *Open "Deliver one bucket" to everyone*: add the line `'one-bucket',` to list 1.
- *Hide "Rescue one person" from everybody without an advanced code*: add the line
  `'one-person',` to list 2.

If an id ends up on both lists, the stricter rule wins — the example stays hidden — and the
tests fail and name it (see "Run its tests after every change"). If list 2 is empty, nothing
is hidden, and an advanced code opens exactly what a student's code opens.

Mind the spelling of an id. A misspelt id on list 1 opens nothing; the tests point it out. A
misspelt id on **list 2** — one that is not the id of an example of either game — would hide
nothing: the example you meant to hide would be shown to everybody. So the website refuses to
be built with one: Vercel reports a **failed build**, its log names the line, and the website
stays exactly as it was until you correct the line and push again.

**Cancelling a code.** A student's code is taken back on the Team Portal, where the student is
removed. An advanced code is cancelled here: look it up in your CSV file and note its number — a
number with an A, for example **A7**. In the list `advancedSimulatorCodes`, at the end of
`content/simulator-codes.ts`, find the line that starts with `{ no: 7,` and ends with `// A7`.
Delete that line, or put `//` in front of it. That code then opens nothing, and a browser that
had it saved forgets it on its next visit. The other codes are not affected. (A plain number,
such as **37**, is a member code: those open nothing since 12 December 2026, so there is nothing
to cancel.)

Mind the list. Both lists have a line `{ no: 7,` — one is member code 7, the other is advanced
code A7, and they belong to two different people. The surest way to find an advanced code is
to search the file for its number with the two slashes in front: `// A7`.

A person whose advanced code you cancel has no code any more. If they should go on with the
examples for members, they need a student's code: their school or club adds them on the Team
Portal.

After pushing, check that Vercel reports the deployment as done. If it reports a failed build
— a missing comma or quote in the file is enough — nothing has changed on the website yet: a
code you cancelled still works, and an example you hid is still shown, until the file is fixed
and pushed again.

#### Making codes

Only **advanced codes** are made here now: students get their codes on the Team Portal. Do not
write lines into the lists by hand: run the script with `--advanced`:

```bash
node scripts/generate-simulator-codes.mjs --advanced --count 10 --out ~/Documents/makex-advanced-codes.csv
```

(Without `--advanced` the script makes member codes, which open nothing since 12 December 2026.)

Each run draws new codes and does two things. It writes the codes to the CSV file you named,
with the columns `No`, `Code` and `Given to` — open it in Excel and note who got which code.
And it adds one line per code to one list in `content/simulator-codes.ts`: the member list,
or with `--advanced` the advanced list. Nothing else in that file is touched. The screen says
which kind was made. Then commit and push `content/simulator-codes.ts`.

- The CSV file **must be outside this folder** — the script refuses anything else — and the
  script never overwrites a file, so give every run a new file name. Keep the files of the
  two kinds apart: put "member" or "advanced" in the name. Inside, the numbers tell you
  (`12` is a member code, `A12` an advanced code).
- Run it again whenever you need more: the new lines are added at the end of that list and
  the numbers go on from its last one, also when lines were deleted in between.
- `--replace` empties one list first and starts it again at number 1: the member list, or
  with `--advanced` the advanced list. The other list is not touched. **Every code of that
  kind handed out before stops working.** Use it only to start over.
- The codes are not shown on the screen. If you want to see them there as well, add
  `--print-codes`.
- A new code is never one that is already on either list.
- If the script answers that the file "does not look like the list this script writes", a
  line of one of the two lists of codes was damaged while editing (a lost quote or bracket,
  for instance). It then changes nothing and writes no CSV file. Undo your last edit of
  `content/simulator-codes.ts` and run it again.
- If `content/simulator-codes.ts` is not there at all, the script writes a new one: with the
  same explanations, with the starter examples of every game open to everyone and the advanced
  examples of every game kept for advanced codes — and with no code on it but the new ones, so
  every code handed out before stops working. (You never need this; it is what happens after
  the file was deleted.) The text of that new file is inside the script. **When an example is
  added to a game, or its id, title or level changes, change `content/simulator-codes.ts` and
  the same lines in `scripts/generate-simulator-codes.mjs`**: a test compares the two, and
  another one makes a new file and checks that it hides every advanced example of every game.

**Never commit the plain codes.** `content/simulator-codes.ts` holds only *fingerprints*: rows
of letters and digits worked out from the codes, from which a code cannot be read back. The
CSV files are the only place where the codes themselves exist. Keep them somewhere private,
keep a copy of them, and never put them in this folder, in a commit or in an issue — this
repository is public. (As a safety net, `.gitignore` leaves out any `.csv` file with "codes"
in its name.)

#### What the lock does not do

The honest limits:

- **The repository is public on GitHub.** Anyone who looks there can read every example
  program in the `samples.ts` of every game (`src/simulator/fire-rescue/samples.ts`,
  `src/simulator/fire-chief/samples.ts` and so on) — the advanced ones too — and can read in
  `content/simulator-codes.ts` which examples are kept for advanced codes. The lock and the
  hiding keep the examples out of the *website*, not out of GitHub. If that ever matters, the
  repository has to be made private.
- **Somebody with a code can pass things on**: the code itself, or a loaded example saved as a
  file (the **Save** button), which anyone can open with **Open** (Fire Cadet has no Save, but a
  row of cards can be copied by hand). One code per person keeps
  this in check — when a code gets around, cancel that one code. Give advanced codes only to
  people you trust with the advanced programs.
- **A shared computer remembers.** Once somebody has typed a code in a browser, the examples
  stay open — in every game, and the advanced ones too, if it was an advanced code — for
  everybody who uses that browser on that computer afterwards, until somebody presses "Forget
  this code on this device", or you cancel the code. On school computers, ask people to press
  it when they are done. (Pressing it in one tab locks the examples in every open tab of that
  browser. A very old browser that does not tell its other tabs still shows them there until
  the tab is loaded again.)
- **Forgetting a code does not empty the workspace.** A program that was loaded stays in the
  blocks (in Fire Cadet: in the row of cards) — and is saved in that browser — until somebody
  presses **New** (in Fire Cadet: **New row**) or loads something else. That goes for an advanced
  example as well.
- **A member can notice the field.** The window offers "Use a different code" to everybody
  whose examples are open. That is all it says: it does not say what another code would open,
  or that there is another kind.
- **The fingerprints are public too**, and a code is short. The member codes open nothing any
  more, so only the advanced list matters: it is short, and one fast graphics card that tries
  codes against its fingerprints would take weeks rather than hours to find *an* advanced code
  on a list of ten (it cannot aim at a particular person's code, and you cannot tell which one
  it found). All such a code opens is the programs that are already in this public repository.
- **The limit on wrong codes is a courtesy**, not a wall. After a hundred wrong codes within
  ten minutes from one network — one IPv4 address, such as a school's, or one IPv6 /64 — the
  server checks only one code per second from that network, and answers "wait a moment" in
  between. Nobody is locked out for a time: as soon as the wrong codes stop, a right code opens
  the examples again, a second later at most. A few typing mistakes never get near the limit.
  The wrong codes of a network are counted together for all games: trying codes in another game
  gives no new tries. A student's code that was accepted a few minutes before is usually
  accepted again at once, without waiting behind the wrong codes of others.
- **One network has a share of the questions to the portal.** Each copy of the server asks the
  portal about at most 20 students' codes at once. One network may use up to 15 of those places:
  over 5, it takes another only while 5 stay free for everybody else. The places kept free stay
  free even when nobody else needs them, so two or three networks that are busy at the same moment
  usually share 15 of the 20. A student who gets no place is asked to wait: the page tries again
  by itself for a few seconds and, if there is still none, shows "Too many wrong codes were typed
  on this network in a short time. Please wait a moment, then try again." (it says so even when
  nobody typed a wrong code); the student then presses **Unlock** again a few seconds later. This
  happens mostly when the portal answers slowly. With a portal that takes two and a half seconds
  to answer, it happens to about 2 in 5 of the 75 students of three classes of one school who each
  type their own code within a few seconds (more when the portal is slower still), and to about a
  third of a class behind another address while one network keeps 15 questions on their way: one
  network can make the others wait longer, but it cannot keep them out. With a portal that answers
  within a second, it happens to hardly any. A class code is checked with the portal only until it
  is accepted, then not again in that game for a few minutes, so a class that types one class code
  seldom has to wait.
- **A pause or a removal on the portal takes up to five minutes to arrive.** A student's code
  that the portal accepted can still open the examples for up to five minutes after it was
  paused or removed there, and a page that is already open keeps what it has until it is
  loaded again.
- **The end of a pause takes up to a minute to arrive.** For a minute after the portal called a
  code paused, the site gives that code the same answer without asking again. So once its school
  or club is approved again (its fee paid), the code works a minute later at the latest.

### Run its tests after every change

```bash
npm run test:sim
```

It runs about two and a half thousand checks (2,432 at the start of December 2026, with the Drone);
among them, every example program of every game is played on the real engine with the real referee
and its score is compared, and every practice map of Fire Cadet is proved. They also check
`content/simulator-codes.ts` (a misspelt example id, an example that is on both lists, a damaged
line, a code that is on both lists of codes) and that nothing about an example — not even a title —
can slip back into what every visitor's browser downloads. It takes around three minutes (167 s
measured at the start of December 2026) and must end with `fail 0`. If it does not, do not deploy —
a failing test means a program would now score differently, a block would behave differently, or an
example would be shown to somebody who should not see it.

### If you change the site header

The simulator fills the window under the site header, so it has to know how tall the header
is. That height is written once, in `src/simulator/ui/page-frame.ts` (`--mbot2-site-header`:
4rem on phones, 5rem on wider screens). If the header in `src/components/Header.tsx` ever gets
taller or shorter, change the two numbers there to match, or the mat will no longer fit on a
laptop screen without scrolling.

There is no room for a ninth item at 1024 px: a 'Shop' item measured 32 px too wide (Team
Portal wrapped), so the field map shop is a line of the Training dropdown (see "The field map
shop (/shop)").

### The Gripper blocks are shortcuts: "Inside the Gripper blocks"

Real mBlock has no Gripper category. The three blocks of the simulator's **Gripper** palette
were made for the simulator; in mBlock a student builds each of them as a **My Block**, out of
the "set servo … angle to …" block and a "wait". The simulator says so and shows that original
code, so that students can rebuild it in mBlock:

- The Gripper palette starts with two lines ("Shortcuts made for this simulator. mBlock does
  not have these blocks.") and the button **See the real mBlock code**. A right-click on a
  Gripper block — a long press on a touch screen — has an entry of the same name, and the
  tooltip of each Gripper block points to it.
- Both open the window **Inside the Gripper blocks**: five pairs, on the left a Gripper block,
  on the right the My Block it stands for, both drawn as real blocks.

| Gripper block | The My Block it stands for (default robot) |
| --- | --- |
| gripper opens until done | `define gripper opens`: set servo S2 angle to 0 °, wait 0.4 seconds |
| gripper closes until done | `define gripper closes`: set servo S2 angle to 60 °, wait 0.4 seconds |
| arm raises until done | `define arm raises`: set servo S1 angle to 90 °, wait 0.5 seconds |
| arm lowers until done | `define arm lowers`: set servo S1 angle to 0 °, wait 0.5 seconds |
| arm moves to height (50) % until done | `define arm moves to height (height)`: set servo S1 angle to height * 0.9 °, wait 0.5 seconds |

The window has two buttons; each is a single step of **Undo**:

- **Add these My Blocks to my program** puts the five definitions into the student's workspace
  as ordinary My Blocks: they appear under **My Blocks** and can be changed like any other. A
  second press adds nothing.
- **Show my program the mBlock way** replaces every Gripper block of the program by its My
  Block and adds the definitions that are needed. What is left is made only of blocks mBlock
  has. The examples score the same afterwards.

**Where the angles come from.** Nothing in the window is typed in by hand. The servo ports and
the angles are the measurements of the gripper in `src/simulator/core/robot.ts` (`gripper`:
servo S1 lifts the arm, 0° down and 90° up; servo S2 moves the claw, 0° open and 60° closed).
Each wait is the time that servo needs between its two positions at `servoSpeed` (180° per
second), rounded up to a tenth of a second. Change the robot there and the window, the My
Blocks and the rewritten programs follow. On a real mBot2 the right angles depend on how the
servos are mounted, so expect students to adjust the numbers in their own My Blocks.

Good to know:

- A Gripper block waits exactly until its servo has arrived (or is held up by what it grips);
  a My Block always waits its fixed time. A rewritten program therefore takes a little longer —
  the full mission 108 seconds instead of 103 — and scores the same.
- "arm moves to height" as a Gripper block keeps the height between 0 and 100. The My Block
  does not check it.
- A My Block the student already has under one of the five names is used as it is when it has
  the same number of inputs, moves the same servo and holds no Gripper block or other My Block
  (the student may have tuned its numbers). Any other My Block of that name is left alone, and
  the new one gets a number: "gripper opens 2".

The My Blocks themselves are written in `src/simulator/blocks/gripper-original.ts`, the words
of the window in `src/simulator/ui/gripper-code-words.ts`, the two lines of the palette in
`src/simulator/blocks/toolbox.ts`.

### Known limits

The simulator is a training tool, not a copy of the real field:

- **Nothing tips over.** Towers, buckets and people always stay upright.
- **Pushed objects slide but do not turn.** A real bucket pushed off-centre would also rotate.
- **The claw holds one object at a time.**
- **Distance-only programs are exact only because the simulated robot is perfect** — no wheel
  slip, no sensor noise. A program that drives "20.4 cm, turn, 10.4 cm" without looking at a
  sensor works every time here and will drift on a real mBot2. The examples that use sensors
  show the way.
- **Only the two centre lines can be followed** with the line sensor — the ones that run from
  the Fire Station to the upper and the lower safe zone.
- **The 3D view is a drawing, not a model of the field.** Its own limits are listed at the end of
  "The 3D view (tilted relief)" above; those of the real 3D picture at the end of "The real 3D
  view".

---

## The Fire Chief simulator

The second game of the same simulator: the 2027 **Fire Chief** category, the "Dynamic Maze
Challenge" for ages 14–17. The robot — an mBot2 without the gripper, with a **colour sensor**
that looks forward and a **fan** at its front — starts in the START cell of a 5 × 5 field,
finds its way round the walls to the room with the fire, goes up to the red fire target,
reads "red", faces the target and blows at it for 3 seconds. The walls are different in every
round, so the student sets up the maze, draws a random one or types in a code. **Competition
mazes have 13 or 16 inner walls** (decided by the organiser): the page opens with one, and
every random maze it draws is one — see "Competition mazes: 13 or 16 inner walls" below. It
lives at:

```
https://www.makexlebanon.com/simulator/fire-chief
```

**The rules of this category are a draft** ("MakeX Lebanon 2027, Fire Chief, draft competition
rules": timing, scoring, restarts and the fan action are proposals). The simulator follows that
draft and what the organiser has decided since. Its **Rules** window says so in its first
line, and has a second part, "What this simulator assumes", for what nobody has decided yet
and a student can notice. When the organiser answers one of those questions, see "When the
organiser decides something" below.

**The draft is on the category page**, as a **beta version** of 9 December 2026 (the organiser's
file from the public folder of Season 2027, unchanged but for the beta mark; see "Rules,
scoresheets and other downloads"). Since the draft still asks for a flame sensor and gives no
number of walls, a **note** under the link says what the organiser decided after it: "Decided by
the organiser since this draft: the robot finds the fire with a colour sensor that looks forward,
not the flame sensor the draft asks for; the fire target is red; and a competition maze has 13 or
16 inner walls."
When a new version of the file says these things itself, take the note away. The Rules window
links no file yet (open item).

**The draft names a flame sensor; the game has none.** The draft asks the robot to "use a
flame sensor to locate the infrared fire target". After the draft the organiser decided that
Fire Chief is played with a colour sensor that looks forward and that the fire target is red.
The simulator had a flame sensor for a short time while the page was being built; it is gone,
with its blocks. The word "flame" is still in the code where it means the wooden fire target
(the rules call it "the wooden flame"), in the flame sign the stage draws around the target,
and in two example ids (`chief-flame-fan`, `chief-face-flame`), which never change.

Everything that is general works as in Fire Rescue and is described above: the blocks and
their saving, the ruler and the enlarged stage, the examples and their codes, the title row
with "Powered by …", the header height.

### The Simulator page

The simulators have a section of their own on the website: **Simulator** in the menu, between
Training and Videos, leads to `/simulator`. It is one page (`src/app/simulator/page.tsx`, titled
"Robot simulators") that lists the ten simulators of two robots and a drone — Fire Cadet, Fire
Fighter, Fire Rescue Junior, Fire Rescue Senior, Fire Chief and the Drone (Season 2027), Locker Room
and Warehouse Sort (Season 2026), and Tri d’entrepôt and Logistique intelligente (Robot en fête 2027,
no season); Fire Cadet is played with the mTiny, the Drone with a drone, the others with the mBot2 —
with one part per season, the newest first — "Season 2027", then "Season 2026" (the organiser's
order: "season 2027, season 2026, robot en fête"; `simulatorSeasons()` sorts them so, and the menu
and the Training card take this order from it; the page's description, written by hand in
`src/app/simulator/page.tsx`, lists them in the same order and must be edited when a simulator is
added) — and in each part one card per simulator: the picture of its mat, its two labels (age group
and season, or for a mission without an age group its category and level, and its event), its name
and two sentences. The whole card is one link to the simulator; under the card of a category is the
link "About <category>" to its category page. Nothing about a simulator is written in that page
itself: it shows what `simulatorSeasons()` in `content/seasons.ts` gives. Every category in
`content/seasons.ts` that has a `simulator` entry gets a card in the part of its season, in the
order of that file:

```ts
simulator: {
  href: '/simulator/fire-chief',            // the simulator's page
  summary: 'Two sentences …',               // also shown on the category page
  mat: '/simulator/fire-chief/mat.webp',    // the picture on the card (a file under public/)
},
```

The same entry puts the "Online simulator" label on the season page and the simulator block on
the category page — and, for a category of the coming season (Season 2027), the "Try the
simulator" link in the homepage's block of that season. (The homepage's block of the current
season, Season 2026, links to the category pages only: Locker Room is reached from there through
its category page.) A simulator of a mission that
is not a category of a season (Warehouse Sort, the beginner mission of a local event; the Drone, a
new category of Season 2027 without a category page yet) is an
entry of `missionSimulators` in the same file instead: its `season` (a year) says in which part
it is shown, after the categories of that season; it has two labels of its own (`label`,
`event`) and no "About" link. A card's picture is described as "The mat of the <name> simulator,
seen from above", unless its entry says what the picture shows instead (`matAlt`: the Drone's card
shows its field, "The field of the Drone simulator, seen from above"). A season without a simulator
gets no part. A category that belongs to no season at all (Robot en fête 2027, whose two simulators
are in French: Tri d’entrepôt, the French version of Warehouse Sort, and Logistique intelligente) is
an entry of `standaloneCategories` in `content/standalone.ts`: after the seasons it gets a part of
its own (if it has a simulator: `simulatorCategories()`, which the menu takes too, so a category
without one has neither a part nor a group, as a season without one), headed with its name and in
its language (`lang="fr"`), with one card per item of its `simulators` (two cards side by side from
768 px), each of which takes all its words from that entry ("Ouvrir le simulateur Tri d’entrepôt",
"À propos de Robot en fête 2027"), and whose "About" link leads to the category's own page,
`/<slug>`. `content/seasons.ts` does not know it, so no season, count or list changes for it. The
Training page keeps one card that leads to `/simulator` (`simulatorTrack()` in `trainingTracks`,
same file), "Robot simulators": its badge and its sentence name the seasons and the simulators,
worked out from `simulatorSeasons()` too, so a simulator added later is named there by itself, and
in the same order as the page ("Seasons 2027 · 2026"). The page and the card name both robots and
the drone ("blocks (mBot2) or coding cards (mTiny), or fly the drone"); the page of each game names
its own robot in its title row ("Fire Cadet simulator · mTiny", "Fire Rescue Senior simulator ·
mBot2"), and the Drone's says how it is flown ("Drone simulator · manual or coded").

The **Simulator** item of the menu has a dropdown, built by `simulatorMenu()` in
`content/site.ts` from the same `simulatorSeasons()` and from `content/standalone.ts`: "All
simulators" (this page), then one **group** per part of the page, in its order — "Season 2027",
"Season 2026", then "Robot en fête 2027" — each holding its simulators by their name only, in the
order of the page ("Fire Cadet", "Fire Fighter", "Fire Rescue Junior", "Fire Rescue Senior", "Fire
Chief", "Drone"; "Locker Room", "Warehouse Sort"; « Tri d’entrepôt », « Logistique intelligente »).
The menu is English; the group of a category of its own shows French names only, its own and its
simulators', and says so (`lang="fr"`). A simulator, a season or a category added later gets its
line or its group by itself, in its place; a season or a category without a simulator gets no group
(and no part of the page). Each group also says how many simulators it holds ("6 simulators"): on a
computer a screen reader hears it after the row's name (`aria-describedby`, in the menu's English).

- **On a computer** (1024 px and up) the dropdown lists "All simulators" and the rows of the
  groups, each with a small chevron (pointing right, as in the menus of a computer; none on a
  screen without hover). Hovering a row, or the focus in it, shows the group's list
  beside the dropdown (CSS only, like the dropdowns: the named Tailwind group `group/sub` in
  `src/components/Header.tsx`). The Simulator item stands near the right end of the menu, so below
  1536 px the list opens to the **left** of the dropdown, where there is room at every width; from
  1536 px (`2xl`) it opens to the right. The list touches its
  row (its padding is the gap one sees), so the pointer that crosses to it keeps it open; and while
  the pointer is in the dropdown a list shows and goes 150 ms late. On its way from a row to a line
  low in the list ("Fire Chief") the pointer cuts across the rows below, or passes below the
  dropdown's corner, outside both: the group's **aim**, a see-through triangle from where the
  pointer last was on the row to the edge of the list (a `clip-path` set as the pointer moves on
  the row), holds the group the whole way, so the list stays, at any speed (menu-aim). The pointer
  that goes down the rows leaves it at once; one that rests on it for 300 ms has it taken away (the
  row under it takes over at the next move), and a click on it goes to what lies under it. The
  group with the focus, then the one under the pointer, is drawn over the others. A list that does
  not show is see-through and lets the pointer through (`opacity`, `pointer-events`), but has no
  visibility of its own: the keyboard reaches "All simulators", each row and, right after a row, the
  lines of its group (the list shows at once while the focus is in it), and Shift+Tab goes back the
  same way, through the lines of the group above; each list is named after its group
  (`aria-label`). Escape, with the focus or the pointer on the item, closes the dropdown (the focus
  goes back to "Simulator"). Every link lets go of the focus when it is clicked, and this dropdown
  closes at once: it stays closed until the pointer leaves the item (or comes back onto it, or the
  focus comes in or goes out), so that nothing stays over the new page — from 1024 to 1279 px the
  lists lie over a game's Start, Stop and Pause buttons. The other dropdowns do as they always did.
  The row is a link too, to its part of the Simulator page (`/simulator#season-2027`,
  `/simulator#category-robot-en-fete`: the ids of the headings, which keep the height of the sticky
  header above them, `scroll-mt-24`): on a touch screen, which cannot hover, a tap on a row leads
  there, to the cards of the same simulators.
- **On a phone** the menu lists, under "Simulator", "All simulators" and a button per group
  (`aria-expanded`, `aria-controls`, a chevron) that shows its simulators indented below it. All
  are closed when the menu opens, but the group of the page one is on, which starts open; a tap on
  a simulator opens it and closes the menu.

The dropdown, its groups and their lists are 14rem wide (`w-56`), as the other dropdowns: a long
simulator name breaks onto a second line. A category with a long name gives its simulator a
shorter one for the menu with `menuName` (Capelli Starter — Locker Room is "Locker Room" in the
group "Season 2026"); the Simulator page keeps the full name.

The simulators used to be under Training: `/training/simulator` and
`/training/simulator/<game>`. Those addresses are permanent redirects to the new ones
(`next.config.mjs`), so old links and bookmarks keep working, and the blocks a student saved
stay: the browser keeps them under the name of the game, not under the address of the page.
The pictures of the mats and the Blockly media stay where they were, in `public/simulator/<game>/`
and `public/blockly-media/`: a file there keeps its address next to the page of its game. The
two Fire Rescue pages share the pictures of the Fire Rescue game, in `public/simulator/fire-rescue/`:
there is no copy of them next to `/simulator/fire-rescue-junior` or `/simulator/fire-rescue-senior`.

Above the list, a box (`CodeBox` in `src/app/simulator/page.tsx`) says that from 12 December 2026
running a simulator needs a code, that each student gets one from their school or club (which signs
up on the Team Portal, `site.portal`), and that a child with no school or club writes to the
organiser on WhatsApp (a chat with the number `site.contact.phoneHref`, no text; not the short link
`site.contact.whatsapp`, which no page uses). Its words are true before and after that day. The
descriptions of the simulator pages say "In the browser." (French: "Dans le navigateur."), not
"Free"; `src/simulator/ui/site-section.test.ts` pins both.

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/fire-chief/field.ts` | Every measure of the field, the walls and the fire target; the 25 cells and the 40 places where an inner wall can stand |
| `src/simulator/fire-chief/robot.ts` | The robot of this game: where the colour sensor and the fan sit and what they reach; where the robot starts |
| `src/simulator/fire-chief/scenario.ts` | A maze: which of the 40 walls stand, the room of the fire and its place in the room. Which mazes can be played, the named mazes, the default maze, the random mazes, how many inner walls a competition maze has, the short code |
| `src/simulator/fire-chief/game.ts` | The game and its referee: the four achievements with their points, the 3 minutes, the 3 seconds of the fan, the one restart, the end of an attempt. At its top: the two lists described below |
| `src/simulator/fire-chief/sample-catalog.ts`, `samples.ts` | The examples: titles and levels, and the programs with their descriptions. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/fire-chief/` | What only this game shows: `FireChiefSimulator.tsx` (what the general screen is given), `MazeEditor.tsx` (the Maze panel) with its plain helpers `maze-plan.ts`, `maze-level.ts`, `maze-code.ts`, `maze-words.ts`, `maze-choices.ts`, `maze-batch.ts`, the `rules.ts` of the Rules window and the `words.ts` of the screen |
| `src/app/simulator/fire-chief/page.tsx` | The page: its address, title and description |
| `public/simulator/fire-chief/` | The two pictures of the mat: `mat.webp` is the one shown, `mat-sensor.webp` is the one the line sensor reads |

What the two games share is everything else: the engine (`src/simulator/core/` — it knows
walls, a colour sensor that is fixed to the front of a robot and a fan on a DC motor port for
any game), the interpreter, the blocks and the screen (`src/simulator/ui/SimulatorApp.tsx`).

- **The blocks.** Each game has its own palette (`src/simulator/blocks/palettes.ts`). Fire
  Chief has no Servo and no Gripper group, and two groups Fire Rescue does not have: **mBot2
  Extension Port** (the DC motor that drives the fan) and its own **Colour Sensor** group, for
  the sensor that looks forward ("colour sensor (1) detects [red] ?" and "colour sensor (1)
  colour"). Fire Rescue's group of the same name is another sensor, the one at the claw; no
  palette shows both. The texts on the blocks of these two groups are in
  `src/simulator/blocks/mblock-wording.ts`; that file also says, block by block, what has not
  been compared with real mBlock yet (see "Block texts that are not confirmed" below).
- **The referee has a memory.** In Fire Rescue the points can be read from the field at the
  end. Here they depend on what happened and when, so the referee looks at every moment of the
  attempt and writes down the time of each achievement — the ranking uses the time.
- **The screen's words.** The general screen says "match", "missions" and "combination"; this
  game hands it "attempt", "achievements" and "maze" (`src/simulator/ui/fire-chief/words.ts`;
  all the words a game can change are listed in `src/simulator/ui/screen-words.ts`).

### Where the measures, the decisions and the assumptions are

Every number is written once:

| What | Where |
| --- | --- |
| The mat (1500 mm, 5 × 5 cells of 300 mm), the walls (150 mm high, 3 mm thick, the wall around the field; what a colour sensor reads on them), the fire target (60 mm wide, 120 mm high, 20 mm deep; red; its three places per room), the size limits of the robot | `src/simulator/fire-chief/field.ts` |
| The colour sensor (in the middle of the front, 60 mm above the mat, reads from 15 mm or closer) and the fan (port M1, from 20 % power, 20° to each side, 300 mm) | `src/simulator/fire-chief/robot.ts` |
| The points (10, 20, 30, 40), the 180 seconds, the 3 seconds of the fan action, the one restart, how far the target may move before it counts as moved (5 mm) | `src/simulator/fire-chief/game.ts` |
| How many inner walls a competition maze has (13 or 16) | `src/simulator/fire-chief/scenario.ts` (`COMPETITION_WALL_COUNTS`) |

The top of `src/simulator/fire-chief/game.ts` holds two lists, each line with the name of the
constant behind it:

- **Decisions of the organiser** — what the organiser has answered since the draft: touching
  the target without moving it costs nothing; a fan action counts from outside the room within
  30 cm of the target (it then ends the attempt with 80 points); the 30 points need only the
  position — what the colour sensor reads does not matter to the referee; the target is 6 cm
  wide and 12 cm high; the outer edge of the field is walled; the walls are 3 mm thick; the
  robot finds the fire with a colour sensor that looks forward, and the fire target is red.
  One decision is not in that list, because it is about the maze and not about the referee:
  **a competition maze has 13 or 16 inner walls.** It is written at its constant,
  `COMPETITION_WALL_COUNTS` in `src/simulator/fire-chief/scenario.ts`, and described in
  "Competition mazes: 13 or 16 inner walls" below.
- **Assumptions** — everything neither the draft nor the organiser says, which the simulator
  had to choose. They are numbered 1 to 20 there; in short:
  - *The field:* how long a wall panel is; that the target is 20 mm deep and light enough to
    be pushed; its three places per room; **that it is red on every face**; **what the colour
    sensor reads on a wooden wall** ("yellow", never "red").
  - *The robot:* **which colour sensor it is and where it sits** (one sensor in the middle of
    the front, 60 mm above the mat, looking along one straight line, never wrong); **how close
    it must be** (15 mm or less from the face of the sensor — Makeblock gives 5 to 15 mm for
    its RGB colour sensors, and the simulator takes the strict end: a program that works at
    15 mm also works with a sensor that sees further); the fan (port M1, from 20 % power, 20°
    to each side).
  - *The referee:* when the target counts as moved (5 mm), that it cannot fall over, what
    "touching" (0.5 mm), "standing still" and "facing the target" mean, when a fan action
    begins, the last moment of the time, the restart, the start position, and one more end of
    an attempt ("the program has ended").
  - *The engine:* walls cannot be moved and are perfectly smooth.

  The list ends with the sentences of the draft that the simulator does not judge at all —
  among them "use a flame sensor", which the organiser's decision for a colour sensor
  overrules.

The **Rules** window (`src/simulator/ui/fire-chief/rules.ts`) has the same two parts: the
draft rules with the organiser's decisions, and "What this simulator assumes" — the
assumptions a student can notice. An assumption must never read like a rule.

#### Block texts that are not confirmed

Nobody has compared these texts letter for letter with real mBlock 5 (Makeblock's help pages
could not be opened when they were written). They are all in
`src/simulator/blocks/mblock-wording.ts`, each with a note on what exactly is open:

| Block (as the simulator shows it) | How sure |
| --- | --- |
| Group name "mBot2 Extension Port" | likely: it is the title of Makeblock's help page for these blocks |
| "DC motor [M1] rotates at power (50) %" | likely: the block exists, the word order was not read |
| "DC motor M1 rotates at power (50) % , DC motor M2 rotates at power (50) %" | a guess: a block for both ports exists, its text is open |
| "DC motor [M1] stops rotating" | a guess: the block exists; "stops rotating" and the menu entry "all" are open |
| Group name "Colour Sensor" | a guess: it depends on which colour sensor the robot gets |
| "colour sensor (1) detects [red] ?" | a guess: the usual pattern of an mBuild module; the words and the colours of the menu are open |
| "colour sensor (1) colour" | a guess: the words, and what it gives when it sees no colour ("none" here), are open |

(mBlock spells "color"; the simulator writes "colour" in every text of its blocks.)

#### Questions for the organiser

Each answer turns an assumption into a decision (see the next section for the steps):

1. **Which colour sensor is it**, and where on the robot does it sit? (Its model decides the
   blocks in mBlock, how far it sees and how wide its spot is.)
2. **How close must it be** to read a colour? The simulator takes 15 mm or less.
3. **Is the target red on every face**, or only on its front?
4. **What are the walls made of**, and what should a colour sensor read on them? (The
   simulator draws light wood and reads "yellow" on it, never "red".)
5. **Can the target really stand in a corner?** With the three assumptions above, a 130 mm
   wide robot that drives at a corner target is stopped by the two walls of the corner when
   its nose is exactly 15 mm from the target. So it reads "red" there only while it touches
   both walls or almost does (no pose that reads "red" is clear of both walls by more than
   1.4 mm, or further than 3 mm from either), and with no margin at all: with a sensor that
   reads from 14.999 mm the advanced example scores 30 points on the default maze, with 15 mm
   100. A sensor that sees a few millimetres further, or no corner place, would remove this
   (measured, as the most a robot that reads "red" can be clear of both walls at once: about
   5.3 mm with a range of 20 mm, 8.7 mm with 25 mm, 11.9 mm with 30 mm).
   Three questions in one:
   - **May a robot rest against the two walls of a corner?** The draft allows only "minor
     accidental contact with a wall" (§11). The simulator does not judge it; the two examples
     that go into the corner say "ask the referee first".
   - **How far does the real sensor read?**
   - **Does the corner place stay?**
6. **Where may the target stand**, how deep and how heavy is it, and how far may it be pushed
   before it counts as moved? (Assumed: three places per room, 20 mm, light, 5 mm.)
7. The exact texts of the DC motor blocks and of the colour sensor blocks in mBlock (the
   table above).
8. **What "directed towards the wooden flame" means** (§7). The simulator counts a fan action
   when the straight-ahead line of the fan hits the target, or the middle of the target is at
   most 20 degrees to the side. A robot turned by exactly 20 degrees counts. The sentence of
   the referee says "in this simulator" with that number, because it is no rule.
9. **The words that introduce the category on the website.** `content/seasons.ts` said "Two
   robots. One operation. Command the whole response." on the platform "mBot2 + vision" — the
   teaser from before the draft rules. The summary now says what the draft rules say (one
   robot, a maze that can change between rounds, find the fire), in words that are not the
   organiser's: see "Things left to fill in". The platform now reads "mBot2". That is **not**
   from the draft, which names no robot at all: it is what is left of "mBot2 + vision", and
   the robot the simulator plays this category with. Are these words right, and is the mBot2
   the platform — or what should stand there?
10. **Which number of inner walls is used in which round?** The organiser has decided that a
    competition maze has 13 or 16 inner walls, and has not said which of the two belongs to
    which round. The simulator offers both side by side and says nothing about rounds.
11. **Must every cell of a competition maze be reachable?** The decision names only the
    number of walls. The page asks for that number and a way from START to both rooms, so a
    maze built by hand with 13 or 16 walls and closed-off cells counts as a competition maze.
    If every cell must be reachable, add that condition to `isCompetitionMaze()` in
    `scenario.ts` and to `mazeKind()` in `maze-level.ts`.

#### When the organiser decides something

1. Change the constant (if the number changes).
2. In the comment of the constant, change the word `ASSUMPTION` to `DECISION`.
3. In the header of `game.ts`, move the line from the list of assumptions to the list of
   decisions. (A decision about the maze and not about the referee — the 13 or 16 inner walls
   of a competition maze — is written at its constant in `scenario.ts` instead of in that
   header.)
4. In `src/simulator/ui/fire-chief/rules.ts`, move the sentence from `FIRE_CHIEF_ASSUMPTIONS`
   into `FIRE_CHIEF_RULES` and word it as a rule.
5. `npm run test:sim`. Two tests tell you what you forgot: "decisions and assumptions" in
   `src/simulator/fire-chief/game.test.ts` compares the comments with the two lists, and
   `src/simulator/ui/fire-chief/rules.test.ts` compares **every number in the Rules window**
   with the constant that holds it. A number in the window that is on no list of that test
   fails it, so a new sentence with a number needs a line in its `CHECKS`.

### Competition mazes: 13 or 16 inner walls

**Decided by the organiser:** a competition maze has **13 or 16 inner walls** (the wall around
the field is not counted). With fewer walls a maze is a practice maze. The organiser has not
said which of the two numbers is used in which round, so no text of the simulator says it.

- **Why.** Where walls are missing, open squares make the ways short and the maze easy. 16 is
  the most a maze can have while every cell can still be reached: such a maze has corridors
  only, and exactly one way to each room. With 13, three walls of such a maze are gone and
  there are rings to drive round.
- **Can a robot circle for ever in a maze with rings?** One that keeps a hand on the wall
  cannot, on this field: START and both rooms lie against the outer wall, so the wall the hand
  follows from START leads through both rooms. A test walks it on squared paper
  (`scenario.test.ts`: 10 500 mazes — 3000 with 13 walls, 3000 with 16, 3000 of the mixed
  generator and 1500 that no generator draws — each with the left and with the right hand:
  both rooms reached in 21 000 of 21 000 walks, after 42 cells at most). A program that chooses
  its turns another way and does not remember where it has been can still circle — that is part
  of the challenge.
- **The one constant.** `COMPETITION_WALL_COUNTS = [13, 16]` in
  `src/simulator/fire-chief/scenario.ts`. Every text that names the numbers is built from it:
  the Rules window, the two random buttons of the Maze panel, the box "How hard is this
  maze?", the test window. A test (`maze.test.ts`: "every text of the screen that names the
  numbers …") fails for a line of the screen's code that writes 13 or 16 itself. The sentences
  that say "corridors only" count on the larger number being 16 (`PERFECT_MAZE_WALLS`, the
  number of a maze with one way only); the tests say so if the numbers ever change.
- **What a competition maze is, on the whole page:** it has 13 or 16 inner walls **and** a way
  from START to both rooms (`isCompetitionMaze()` in `scenario.ts`; the editor's `mazeKind()`
  in `maze-level.ts` gives the same answer). Every other maze is a **practice maze** — one with
  10 walls as much as one with a closed room. The two words mean this wherever the page says
  them. (A maze with 13 or 16 walls that was built by hand can have closed-off cells that are
  no room — `LC-18J6-69T0` has 13 walls and 4 such cells, `LC-Z8G6-69T0` 16 walls and 2: by
  the two conditions it is a competition maze, and the page calls it one, but it does not say
  "corridors only" about it. No random draw makes such a maze. See question 11.)
- **The generator.** `randomScenarioWithWalls(rng, count)` makes a random maze with exactly
  `count` inner walls the way the older `randomScenario()` makes its mixed mazes: a maze with
  corridors only, from which walls are taken away by chance. So every cell of it can be
  reached and it can always be played. `randomScenario()` itself is unchanged — the same seed
  gives the same maze of 4 to 16 walls as before (a test holds it to ten codes that were
  written down before the change and to one number made from the codes of seeds 1 to 2000;
  seeds 0 to 19 999 were also compared once with the website as it was before) — but the page
  does not draw from it any more.
- **The random mazes are of one sort.** The maze with corridors only is dug depth first
  (`perfectMazeWalls()`: one way on until it is stuck, then back), which gives long corridors
  and few dead ends. Counted on 20 000 mazes of each kind, against mazes drawn evenly among all
  mazes with corridors only (Wilson's algorithm, then the same walls taken away): 4.3 dead ends
  on average against 7.8 with 16 walls, 2.8 against 5.2 with 13; START has a single way out in
  13 % against 31 % of the mazes with 16 walls, 8 % against 20 % with 13. A competition maze
  built by hand can be of the other sort. The advanced example scored 100 points on those too
  (1000 of each kind, the fire at all six places: 12 000 attempts), more slowly on average
  (57.2 s with 13 walls, 74.8 s with 16) and with the same slowest times (116.0 s, 133.6 s).
- **What the page does with it.** It opens with a competition maze (see "The default maze"
  below); the Maze panel has one button for a random competition maze with 13 inner walls and
  one for 16; the box "How hard is this maze?" names the kind of the maze on the stage; each
  ready-made maze says on its button what it is; "Test on many mazes" draws random competition
  mazes of either kind; the Rules window has the decision among the rules of the field.
- **A code names the maze it always named.** Nothing about the code changed. `LC-4406-N0E0`,
  the code of the old default maze, is still "Crossroads" with the fire in the corner of the
  living room, and a visitor whose browser has saved a maze gets that maze back.

**Measured** with the advanced example ("The whole mission on any maze"), on one maze from each
seed 1, 2, 3, … (`randomScenarioWithWalls(makeRng(seed), count)`), the first 5000 different
ones of each kind, each maze with the fire at all six places (30 000 attempts of each kind, on
the simulator's perfect robot, which never slips):

| Inner walls | 100 points | Average time | Half of them under | Slowest | Cells the left hand drives to the fire room (on paper) |
| --- | --- | --- | --- | --- | --- |
| 13 | 30 000 of 30 000 | 50.7 s | 48.0 s | 116.0 s | 14.9 on average, 36 at most |
| 16 | 30 000 of 30 000 | 68.2 s | 64.3 s | 133.6 s | 20.8 on average, 42 at most |

In every attempt the mission was complete (3 seconds of fan on the fire) well inside the 180
seconds. The first 2000 mazes of each kind alone give 50.8 s / 116.0 s and 68.6 s / 133.6 s.
The test window's own list for seed 1 is another set of mazes (`randomMazes(5000, 1, count)`
in `maze-batch.ts` draws them all from one run of random numbers): 100 points in all 60 000
attempts, the same slowest times, averages of 50.8 s and 68.3 s, but half of them under 47.4 s
and 61.7 s — the middle value depends on the sample more than the others.
(The suite repeats this on a small scale: 30 mazes of each kind in `samples.test.ts`.)

### The Maze panel

The panel "Maze" under the stage (it takes the place of Fire Rescue's "Combination"):

- **The plan.** The 5 × 5 field with START and the two rooms. Each of the 40 places of an
  inner wall is a button: a click or a tap puts the wall up or takes it away, and the stage
  shows it at once. With the keyboard, the plan is one stop of the Tab key; the arrow keys go
  from wall to wall and the space bar switches the wall. A screen reader hears "Wall between
  A1 and B1, pressed". A change puts the field back to the start, as in Fire Rescue — also
  during an attempt.
- **Random competition maze:** two buttons, **13 inner walls** and **16 inner walls**. A press
  draws a new competition maze of that kind and a random place for the fire. They take the
  place of the old button "Random maze", which drew a maze with 4 to 16 walls: three random
  buttons and "Default maze" do not fit a 360 px phone in a way that stays clear, and a draw
  that mixes practice mazes and competition mazes would blur the two words. For an easier
  maze there are the three ready-made practice mazes, and any maze gets easier with a tap on
  one of its walls. (The buttons are a list the game hands to the general panel:
  `RANDOM_MAZE_DRAWS` in `maze-choices.ts`, shown by `CombinationPanel.tsx`. Fire Rescue
  hands over none and keeps its one "Random" button.)
- **Default maze:** back to the maze a new visitor sees first (see "The default maze" below).
- **Ready-made mazes** (the named mazes of the game). Each button has a small second line:
  "competition maze" (Detour, 13 walls; One way only, 16 walls) or "practice maze" (Open
  field, Two doors, Crossroads). The sentence under the buttons begins with the same words. A
  ready-made maze changes the walls only: the fire stays where the student put it.
- **The fire:** its room and its place in the room (corner, back wall, side wall).
- **How hard is this maze?** A level from 1 to 5, then **the kind of the maze with its
  walls** — "Competition maze: 13 inner walls.", "Competition maze: 16 inner walls, corridors
  only." or "Practice maze: 10 inner walls. A competition maze has 13 or 16 inner walls." (a
  practice maze is told what a competition maze has that it has not: the walls, the way to
  both rooms, or both) — and what was counted about the ways: the shortest way from START into
  the room of the fire, its turns, the dead ends. The level comes from the number of walls
  (none: 1, up to 6: 2, up to 11: 3, up to 15: 4, more: 5) and is one higher when the shortest
  way is 10 cells or longer. It is counted, not measured with a program, and the panel says
  so. The rules are in `src/simulator/ui/fire-chief/maze-level.ts`.
- **The code**, for example `LC-H8G6-69T0` (the default maze): the room of the fire (L or B),
  its place (C, B or S), then eight characters for the 40 walls. **Copy** copies it; typed or
  pasted into the field it brings the maze back. A text that is no code gets one plain
  sentence that says what a code looks like (`maze-code.ts`).

**A maze in which a room cannot be reached** is no competition maze — the draft asks for a way
from START to both rooms. The simulator still lets the student **start an attempt in it, for
practice**: a maze built by hand passes through such states, a closed room or a box around
START is a useful exercise, and nothing in the engine or the referee needs the ways. As long
as the maze is like this, the panel says what is wrong in the game's own words ("There is no
way from START to the bedroom: take a wall away.") in a note of its own, that it is a
practice maze and what a competition maze has, and it shows the closed cells in grey. Its
code can be copied and typed in like any other, and it is still there after a reload. (The
reasons are written down in `maze-words.ts`.)

**Test on many mazes** (the button in the title row) plays the program on a list of mazes:
10, 50 or 200 **random competition mazes**, in which the fire stands at each of its six places
in turn; the named mazes, each with the fire at its six places; or the maze on the stage with
the fire at its six places. While a random list is chosen, one small choice beside the seed
says which kind: **"Competition mazes with: 13 inner walls / 16 inner walls (corridors
only)"** — 13 when the window opens. That is one choice of two for all three lists; six lists
would have been more to read, and a list that mixed the two kinds could not be asked for 16
walls alone. The mixed list of before (4 to 16 walls) is gone with the old "Random maze"
button, for the same reason. Beside the progress ("10 / 10") the results name the kind they
come from ("Competition mazes with 13 inner walls"), so they cannot be taken for the other kind
when the choice changes before "Run again" (`batch-window.test.ts` clicks it through in
jsdom). With "This maze" chosen and a practice maze on the stage, a line says so and what a
competition maze has. For every run the table shows the points, the time
at which they were reached (the ranking uses it) and how the attempt ended in the referee's
own words. The lists are in `src/simulator/ui/fire-chief/maze-batch.ts`; a game hands the
general window its kinds of random lists as `BatchRandom.kinds` (`BatchDialog.tsx`).

### What to change, and where

| To change… | Edit |
| --- | --- |
| A measure of the field, the walls or the fire target | `src/simulator/fire-chief/field.ts` |
| Where the colour sensor sits and how far it sees, what the fan reaches, or where the robot starts | `src/simulator/fire-chief/robot.ts` |
| The points, the time of an attempt, the seconds of the fan action, the restart, when the target counts as moved | `src/simulator/fire-chief/game.ts` |
| The sentences of the **Rules** window | `src/simulator/ui/fire-chief/rules.ts` (and the list `CHECKS` in `rules.test.ts` when a number is new) |
| The named mazes, the default maze, how random mazes are made | `src/simulator/fire-chief/scenario.ts` |
| How many inner walls a competition maze has | `COMPETITION_WALL_COUNTS` in `src/simulator/fire-chief/scenario.ts` — one line; then `npm run test:sim` (see "Competition mazes" above) |
| How the level of a maze is counted, the words "competition maze" and "practice maze" and the sentence about the kind | `src/simulator/ui/fire-chief/maze-level.ts` |
| The two random buttons of the Maze panel, the words on the ready-made mazes | `src/simulator/ui/fire-chief/maze-choices.ts` |
| The lists of "Test on many mazes" and its two kinds of random lists | `src/simulator/ui/fire-chief/maze-batch.ts` |
| The examples | `src/simulator/fire-chief/samples.ts` and `sample-catalog.ts`; who may see them: `content/simulator-codes.ts` |
| The words "attempt", "achievement", "maze" and the hints of the buttons | `src/simulator/ui/fire-chief/words.ts` |
| The texts on the Colour Sensor and DC motor blocks | `src/simulator/blocks/mblock-wording.ts` |
| The cards and links that lead to the simulator | `content/seasons.ts`, `content/site.ts` |

#### Adding a named maze

Named mazes are drawn, not typed as numbers. In `src/simulator/fire-chief/scenario.ts`, add
an entry to `NAMED_MAZES`:

```ts
{
  id: 'zigzag',                      // never change an id later
  name: 'Zigzag',
  level: 3,                          // 1 (easiest) to 5: see below
  about: 'Nine walls. …',            // one sentence for the student
  scenario: maze('living', 'side', [ // the room of the fire and its place: corner, back or side
    '+---+---+---+---+---+',
    '| L |           | B |',         // "|" between two cells = a wall, a space = no wall
    '+   +---+---+   +   +',         // "---" under a cell = a wall, spaces = no wall
    …                                // 11 lines of 21 characters; see the top of scenario.ts
  ]),
},
```

That is all: the maze gets its button in the Maze panel and is part of "Test on many mazes".
`npm run test:sim` then tells you what else to do:

- A maze without a way from START to both rooms stops everything with "a maze of scenario.ts
  cannot be played".
- `level` must be the level the Maze panel counts for it (see "How hard is this maze?" above),
  so that the panel does not show two different levels for one maze.
- A few tests say "five named mazes" and "30 runs" in so many words (`scenario.test.ts`,
  `maze.test.ts`, `ui-games.test.ts`): change the numbers there.

A new named maze says by itself whether it is a competition maze (13 or 16 inner walls) or a
practice maze: on its button, in its sentence and in the list of the test window.

#### The default maze

The maze a new visitor sees first is the one `defaultScenario()` returns in the same file: the
walls of **"Detour"** — a competition maze with 13 inner walls — with the fire in the **corner
of the living room**, code `LC-H8G6-69T0`. (Until the organiser decided on 13 or 16 inner
walls it was "Crossroads", with ten walls. A visitor whose browser has saved a maze keeps that
maze.) The fire is not where the ready-made "Detour" has it, at the side wall of the bedroom:
the two examples that keep the left hand on the wall come to the living room first, so a
first visitor sees them find the fire; and a ready-made maze changes the walls only.

What the six examples do on it (each is a test in `samples.test.ts`):

| Example | On the default maze |
| --- | --- |
| Stop in front of the first wall | drives three cells up the middle and stops 7.5 cm in front of the wall above C2: 10 points after 5.7 s |
| Count grid lines to drive two cells | one cell up, a quarter turn to the left, two cells by counting lines: "Cells counted: 2", 10 points |
| Read red, then start the fan | sees a wall on the way up, shows "Choose: Open field" and stays in START (it knows the open field only) |
| Follow the right-hand wall to a room | ten cells round the right side into the bedroom: 30 points after 30 s |
| Find the fire in a room and check its colour | twelve cells with the left hand into the living room, finds the fire in its corner, reads red, blows: 100 points after 41 s |
| The whole mission on any maze | the same way: 100 points after 41 s |

Four example descriptions name the default maze (what the line counter counts there, the room
the right hand reaches, and the 41 seconds of the last two), and a test holds each of them to
it; so do the hint of the "Default maze" button and the example code under the code field.
Think twice before changing it, and run `npm run test:sim` when you do.

#### Adding an example

1. Write the program in `src/simulator/fire-chief/samples.ts`, built with the same helpers as
   the six that are there, and add it to `SAMPLE_PROGRAMS`.
2. Give it an id, a title and a level in `src/simulator/fire-chief/sample-catalog.ts`. The id
   starts with `chief-`: an id must not exist twice, in either game.
3. Decide who sees it, in `content/simulator-codes.ts`: add the id to `examplesOpenToEveryone`
   for an example without a lock, or to `examplesForAdvancedCodesOnly` to hide it from
   everybody without an advanced code. On neither list, it is an example for members.
4. `npm run test:sim`. The tests play every example in many mazes (`samples.test.ts`): add
   the points you expect from the new one there, and change the test that counts the
   examples ("six examples …"). The guard that keeps the examples out of the browser
   (`src/simulator/members/client-guard.test.ts`) reads the new title and id from the
   catalog by itself, but one of its tests counts them: change that number too. The website
   is not built while an id on one of the two lists is misspelt.

Use only blocks of the Fire Chief palette — blocks that exist in real mBlock. A test checks it.

### How the examples lock treats the games

Described in full in "Member codes for the simulator examples" above. In short:

- **One address, nine games.** Every simulator asks `/api/simulator/unlock`, and each says which
  game it is (Fire Rescue Junior and Senior both say `'fire-rescue'`: they show the same
  examples). The answer holds the cards and the programs of that game only, and says the name
  of the game back. A page takes an answer only when it is about its own game: should a tab
  stay open while the website is put back to a state from before Fire Chief, that older server
  answers every question with the examples of Fire Rescue — the Fire Chief page then shows
  "could not be reached" instead of the cards of the other game. (An answer without a name
  counts as Fire Rescue's, so the two Fire Rescue pages, Junior and Senior, go on working with
  such a server: both ask for `'fire-rescue'`.) The same happens after a rollback to the first
  release of Fire Chief, whose server answered rightly but did not say the name back: a Fire
  Chief tab that is still open then shows no examples and says "the website could not be
  reached", although it was. Loading the page again cures it, and so does putting the newer
  server back.
- **One set of codes.** A student's code opens the member examples of every game, an advanced
  code shows every example of every game. There is nothing to make or to hand out for Fire
  Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt or Logistique
  intelligente.
- **Typed once.** The browser keeps the code in one place for all games.
- **The same three groups.** Fire Chief has three starter examples open to everyone, two for
  members and one that only an advanced code shows — and, without such a code, no card, no
  heading and no hint that it exists.
- **Wrong codes are counted together** for all games.

### Known limits of Fire Chief

- **The rules are a draft**, and so is everything that follows from them.
- **The fire target cannot fall over**, and it does not move at all when the robot hits it
  squarely where it stands flat against its wall. A real target can fall.
- **Walls cannot be moved** and are perfectly smooth: a robot that touches one slides along it.
- **The robot is perfect** — no wheel slip, no sensor noise. The examples that count cells by
  distance work every time here and will drift on a real robot.
- **The texts of the Colour Sensor and DC motor blocks** have not been compared letter for
  letter with real mBlock (see "Block texts that are not confirmed" above).
- **The colour sensor is an assumption from end to end**: which sensor, where it sits, that it
  reads from 15 mm or closer, that it is never wrong. With the target in a corner the robot
  reads "red" only while it touches the two walls of that corner (question 5 above).
- **No reading of the colour sensor is worth a point.** The referee counts the position only,
  so a program that never reads a colour scores the same.
- **The colour sensor reads only from 1.5 cm**, and on the screen that is a few dots: a robot
  that looks as if it stood at the target can read "none". The screen says so in four places:
  under the "Colour sensor" row of the Sensors panel (always to be read), on the closed
  Sensors panel when the robot is close to something and reads "none" ("colour none (too
  far)" — without the number: wherever the 1.5 cm are written, "in this simulator" stands
  with them, and the closed panel has no room for that on a phone), as a short line in front
  of the robot in the **Sensors** view (it ends exactly where the range ends — flat ends,
  nothing is painted beyond — and takes the colour that is read), and in the Rules window.
- **Walls are drawn thicker than they are** (6 dots at least, the real wall is 3 mm), around
  their true middle line. The robot stops at the real wall, and the ruler measures the real
  field: measured to the edge of a drawn wall it reads up to 1.5 cm short. The Rules window
  says to measure to the middle of a drawn wall.
- **The air of the fan is drawn 20 degrees to each side**, and the referee asks for the
  *middle* of the target within those 20 degrees (or for the straight-ahead line of the fan to
  hit the target). So the drawn air can lie on a part of the target while the fan action does
  not count; the sentence of the referee then gives the angle. While the fan blows, the fan on
  the robot has a bright ring: close to the target the air itself is hidden.
- **The line above the mat says the end of an attempt in the referee's first words** ("Mission
  complete at 0:14.4 with 80 of 100 points."), on two lines at most where the stage stands
  beside the blocks. The whole sentence is at the top of the Score sheet and in the Console.
  In a window that is only just wide enough for that layout (1024 dots) two lines can be too
  short for the text: its end is then cut off ("…"), and the pointer shows the whole line.
- **A program that still holds flame sensor blocks** (saved in a browser or in a file while
  the page was being built) opens without them: the blocks are taken out, the rest of the
  program stays, and two sentences at the bottom of the screen say so ("2 flame sensor blocks
  were taken out of this program, because the simulator has no flame sensor any more. Look at
  the places where they were: a slot there is empty now, or shows a number or a text that you
  did not choose."). Without this, Blockly would refuse the whole program. The code is
  `withoutRetiredBlocks` in `src/simulator/ui/program-file.ts`; the page with the flame sensor
  was never published, so it can go once nobody can hold such a program any more.
- **The level of a maze** is counted from its walls and its shortest way. It says nothing
  about how hard the maze is for one particular program.
- **Which number of walls is used in which round is not decided**, so the page offers both
  kinds side by side and says nothing about rounds.
- **Random mazes are competition mazes only.** The page no longer draws a random practice maze
  (4 to 16 walls); `randomScenario()` still makes them, for the tests.

## The Warehouse Sort simulator

The third game of the same simulator: **Warehouse Sort**, the beginner mission of the MakeX
Lebanon **Inspire** category ("Beginner — Warehouse Sort (MakeX Lebanon, Local)"). Four cubes
stand in four warehouses near the corners of the mat: three are red or green, one is **blue**.
The robot — the mBot2 of Fire Rescue, with its gripper and the colour sensor at the claw —
starts at the bottom of the mat facing up, checks each cube's colour, takes the red and green
ones to the bay of their colour (red bay right of the middle, green bay left of it), leaves the
blue one where it is, and parks on one of the two round finish pads (left and right). A match
lasts 90 seconds. It lives at:

```
https://www.makexlebanon.com/simulator/warehouse-sort
```

The mat is the print file `Capelli_Inspire_1235mm.pdf` (1235 × 1235 mm, black, with **white**
lines), **turned 90° to the right** (clockwise): the owner of the site decided that the robot
starts facing up, so the start zone, which the print file has on its right edge, is in the
middle of the bottom edge. Everything on the mat turned with it. The **blue cube** is the owner's
addition too: the written rules have red and green cubes only. The rules give no sizes and leave
several things open, and in two places they say something else than the printed mat; the
simulator follows the mat and says so. Its **Rules** window has the rules in short beginner
words, and a second part, "What this simulator assumes", for everything the simulator had to
choose. This is the beginner category: every
text on the screen is short and plain, and many students read English as a second language —
keep it that way.

Everything that is general works as in Fire Rescue and is described above: the blocks and
their saving, the ruler and the enlarged stage, the examples and their codes (one set of codes
for all games), the title row with "Powered by …", the header height.

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/warehouse-sort/field.ts` | Every measure of the mat (from the vectors of the print file, turned), the colours, the cubes, and the vector drawing of the mat the sensors read in tests (`MAT_VECTOR`) |
| `src/simulator/warehouse-sort/sponsor-logo.ts` | The outlines of the sponsor's letters in the middle of the mat (the floor sensors see them) |
| `src/simulator/warehouse-sort/robot.ts` | The robot: Fire Rescue's mBot2, with its line sensor set for white lines on a black mat; where it starts |
| `src/simulator/warehouse-sort/scenario.ts` | An arrangement: the colour of the cube in each warehouse — one blue, the other three red or green (24 of them) — its short code, the random draw, the default |
| `src/simulator/warehouse-sort/game.ts` | The game and its referee, and at its top the questions for the organiser Q1 – Q15 — the same numbers as the list below — each with the constant behind it |
| `src/simulator/warehouse-sort/play.ts` | Play a program without a screen, on one or on all 24 arrangements (the tests use it) |
| `src/simulator/warehouse-sort/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/warehouse-sort/` | What only this game shows: `WarehouseSortSimulator.tsx` (what the general screen is given), `ArrangementEditor.tsx` (the Cube colours panel) with `arrangement-panel.ts`, `arrangement-code.ts` (a typed code), `arrangement-batch.ts` (the lists and the ranking of "Test on many arrangements"), `rules.ts` (the Rules window) and `words.ts` (the screen's words) |
| `src/app/simulator/warehouse-sort/page.tsx` | The page: its address, title and description |
| `public/simulator/warehouse-sort/` | The two pictures of the mat: `mat.webp` (2500 px) is shown, `mat-sensor.webp` (1250 px) is what the line sensor reads |

The page is on the Simulator page, in the part "Season 2026". It is not a
category of a season in `content/seasons.ts`, so its card there comes from
`missionSimulators` in that file (see "The Simulator page" above): "MakeX Inspire ·
Beginner", "Local event". The rules give no age group, so none is shown. It is not the 2026
category Smart Logistics either: the organiser has not said that it is the same mission.

What the general screen got for this game — optional props that the other two games do not
pass, so their screens are as they were:

- **`batchRandomLists={false}`**: "Test on many arrangements" offers no random lists. There
  are only 24 arrangements; the window offers **All 24 arrangements** and **This
  arrangement**.
- **`batchTieBreak`**: with equal points the rules rank by the number of cubes in the right
  bay, then by the time of the last correct delivery. The test window ranks the runs that way
  ("Worst first", best and worst run) and shows a column **Last delivery** instead of "Time of
  the points".
- **`batchSummaryLabel`**: the score sheet names a cube with its colour ("Pick up cube W1
  (red)"), which changes from one arrangement to the next; the summary of the test window names
  the warehouse ("Pick up the cube of W1", counted over the runs in which that warehouse holds a
  red or green cube), calls the line of the blue cube "Blue cube moved", and leaves out the time
  for a tie.
- **`batchSummaryOrder`**: that summary lists the lines in the order of the score sheet, W1 to
  W4 in turn. (The summary takes the lines in the order it first meets them, and every run
  lacks the lines of the warehouse of its blue cube: the first run, BR-RG, has no W1 lines, so
  without this order "Pick up the cube of W1" came last, after the penalties.)
- On the stage a body of the kind `cube` is drawn as a solid block, and a zone can be round
  (`ZoneOverlay.shape: 'ellipse'`): the **Zones** view shows the finish pads as they are.
- **`stageMargin={TABLE_STRIP}`**: the stage shows the whole 100 mm strip of table around the
  mat (the other games show 45 mm), because here the robot and the cubes can leave the mat and
  stop only at the edge of the table. The mat is drawn a little smaller for that.
- **`titleWrapsOnPhone`** (also on the title row of the loader): "Warehouse Sort simulator" is
  longer than a 360 px phone has room for, so there it goes over two lines instead of being cut
  off. The other two titles fit and are cut off as before where they do not.
- Two words of its own for the **Console** (`words.ts`, `ScreenWords.grabbed` and
  `tableEdge`): closing the claw on a cube says "Gripped the W2 cube." — the referee counts
  "picked up" only once the cube is lifted 1 cm or carried 4 cm — and running into the end of
  the table says "Bumped into the edge of the table." (the other games keep "Picked up …" and
  "the table wall").
- Three **hover texts** of its own (`PALETTE_TOOLTIPS` in `src/simulator/blocks/palettes.ts`):
  "detects line" speaks of the white line, and "gripper opens/closes" and "object detected at
  claw" speak of a cube instead of Fire Rescue's bucket or person.

### The field (measured from the print file, turned)

All in mm, origin at the top-left corner of the mat **as the screen shows it** (turned), +y down.
Measured from the vectors of the print file turned 90° to the right (the PDF's "rotate right",
`/Rotate 90`; `pdftocairo -svg`, 1 pt = 1235 / 3500.79 mm); `field.test.ts` holds the turned print
file's own numbers, and the numbers of the print file as printed with the name each shape has
now. A point x, y of the field before the turn is at 1234.93 − y, x now (pdftocairo draws the page
at 3500.58 pt, 0.006 % smaller than the page: every number has always been measured on that
drawing). The two pictures of the mat are the same pictures, turned pixel for pixel and saved
without loss.

| What | Measure |
| --- | --- |
| Mat | 1235 × 1235, black (35, 31, 32) |
| White lines | 26.2 wide (a few 25.0 – 27.3); the long line up the middle at x 630.1, from the top line (y 134) down into the start zone (y 1004.5) |
| Yellow band along the edge | 17 – 20 wide, with a gap in the middle of the left and the right edge (y 483 – 763) |
| Warehouses W1 – W4 | thin yellow frames of 110 × 155 (W4: 107 × 155) near the corners, each with an orange square of 38 – 40 × 40 where a cube stands. The rules do not name them; the simulator numbers them like a page is read, on the field as the screen shows it: W1 top left, W2 top right, W3 bottom left, W4 bottom right (before the turn they had other numbers) |
| Red bay / green bay | 104.8 × 174.6, red at (734.9, 531.3) right of the middle, green at (419.6, 533.9) left of it |
| Finish pads | two round pictures, 157.1 × 160.2, centres (171.4, 620.1) on the left and (1090.5, 619.4) on the right |
| Start zone | the area inside the outer edge of the yellow frame at the bottom: x 491.7 – 755.1, y 970.2 – 1235 (263.5 × 264.8) |
| Robot | 237 × 130 with its claw open; it starts facing up on the long line at (630.1, 1151.1), 13.9 mm from the front and the back of the start zone, 73.4 on its left, 60.1 on its right |
| Cube (ASSUMPTION) | 40 × 40 × 40, light (the robot can push it). The blue cube is drawn in the blue of the MakeX mats (0, 174, 239) with a "B" |
| Table around the mat (ASSUMPTION) | 100 mm on every side, the engine's table of every game: the robot and the cubes can leave the mat and stop at its edge |

The **line sensor** of this robot is set for a **light line on a dark mat** (`lightLine`,
border at brightness 70): "line" means the white line, and the line blocks — line status,
deviation, "detects line" — work on the white lines. The real Quad RGB sensor learns this when
it is taught on the mat (press its button twice and sweep it over line and background); the
simulator's robot comes taught. No block was added for it.

### The referee

| Line | Points | When |
| --- | --- | --- |
| Leave the start zone | +5 | the first moment a part of the robot is outside the start zone (kept) — also over the bottom edge of the mat, where the zone ends (question 11) |
| Pick up a red or green cube (each) | +5 | the gripper holds it and lifts it at least 10 mm, or has moved it 40 mm while holding it; once per cube |
| A red or green cube in the bay of its colour (each) | +15 | at the end: the whole cube inside the bay, on the mat, not held, not touching the robot (closer than 0.5 mm, seen from above **and** in height: a raised claw above a cube does not touch it) |
| A red or green cube in the bay of the other colour (each) | −5 | the same conditions. "And no points for that cube": no +15, and that cube also loses its +5 for being picked up (question 10). A cube only partly in a bay counts neither way |
| The blue cube | 0 / −5 | ASSUMPTION (question 15): −5, once, when at the end the blue cube is not where it was put — it was picked up or lifted at any time (also when a restart put it back), the robot holds it, or it is more than 5 mm from its place (the largest distance of one of its corners, as Fire Chief measures its target). A touch that does not move it costs nothing. It never scores, and there is no "wrong bay" for it. The sheet says "Blue cube (W3): left alone 0" or "moved: …, −5", and a match in which it was moved does not end "every goal complete" (nor counts as such in the test window). A cube the claw held at a restart goes back to its square; if another cube stands there, the engine puts it as close as there is room, and more than 5 mm from its square counts as moved |
| Park on a finish pad | +10 | at the end the robot touches one of the two pads |
| Clean run | +5 | no restart was used |
| Restart (each) | −10 | the robot goes back to the start zone, the clock runs on; a cube in the gripper goes back to its warehouse (the blue one too), every other cube stays; points earned stay; no limit |

Highest score: 5 + 3 × 5 + 3 × 15 + 10 + 5 = **80**. The total is never below 0. The match
ends at 90 s, when the team presses "Finished", or when the program has ended and the robot
stands still; then the field is judged as it lies. The score sheet also shows the **time of the
last correct delivery** (tie-breaker 3 of the rules): the latest moment at which a cube that
counts at the end was put down in its bay. A cube completely off the mat scores nothing — also
not its pick-up points — and stays where it is; a cube the gripper still holds out over the
table is held, not off the mat. Cubes cannot stand on each other: the engine slides a cube that
is put down on another cube off it (as with Fire Rescue's buckets).

Not simulated: field damage (−20), the operator rules, the referee returning a cube that left
the mat (−5).

### The examples, as measured

Six examples, in `src/simulator/warehouse-sort/samples.ts`, written for the field as the screen
shows it (the robot faces up) and for the blue cube. Every example that takes a cube **looks
first**: it drives its open claw around the cube — the fingers are 12 mm from it on each side
and do not touch it — reads the colour sensor at the claw, and only then closes the claw. Blue:
it backs away and the cube stays exactly where it stood. None of them reads which way the robot
points; they move by "forward … cm" and "turn … degrees" only. Measured by `samples.test.ts` on
all 24 arrangements, on the vector mat and on the picture the browser reads (the same points
on both):

| Id | Level | What it does | Points | Ends at |
| --- | --- | --- | --- | --- |
| `sort-leave-start` | starter | drives 30 cm up, out of the start zone | 10 on all 24 | 1.85 s |
| `sort-white-line` | starter | follows the white line right of the start zone to its T-end and stops 6.2 mm short of the cube of W4 | 10 on all 24 | 3.17 s |
| `sort-cube-colour` | starter | drives at the cube of W3 until the claw sensor sees it, shows "Cube: red", "Cube: green" or "Cube: blue" and lights the LEDs in that colour; stops 7.0 mm short of the cube | 10 on all 24 | 3.27 s |
| `sort-one-cube` | intermediate | looks at the cube of W4; blue: leaves it and takes the cube of W3 instead; the cube goes to the bay of its colour | 30 on all 24 | 11.19 s (W4 not blue, 18 arrangements), 16.71 s (W4 blue, 6) |
| `sort-two-cubes` | intermediate | one cube from the bottom row (W4, or W3 where W4 is blue) and one from the top row (W2, or W1 where W2 is blue), each to the bay of its colour, then parks on the left pad | 60 on all 24 | 32.43 s (blue in W1 or W3), 37.83 s (W2), 37.95 s (W4) |
| `sort-all-cubes` | advanced | looks at all four cubes (W4, W2, W1, W3), leaves the blue one, sorts the other three, parks on the left pad | 80 on all 24 (the most there is) | 53.51 – 60.84 s; last delivery 41.58 – 54.40 s |

**The blue cube is never moved**: in all 144 matches (6 examples × 24 arrangements) it does not
move by a single step of the engine, the gripper never holds it, and the score sheet says "left
alone". The "Try …" of each description is tested too (the one-cube example with parking added
scores 40 on all 24; the advanced one in three other warehouse orders scores 80 on all 24 —
all 24 orders were measured once, in a scratch script: 80 in all 576 matches, 53.5 – 65.9 s).

They drive by distance: the simulated robot is perfect. With wheels that slip by up to 0.5 %,
1 % and 2 % (measured once, in a scratch script, 72 matches each), the advanced example kept its
80 points in 44 %, 25 % and 10 % of the matches, the two-cube example its 60 in 44 %, 25 % and
11 %, the one-cube example its 30 in 99 %, 89 % and 50 %; the starters never lost a point. A
robot that drifts can push the blue cube with its fingers: in 2, 8 and 13 of the 72 advanced
matches, 1, 3 and 7 of the two-cube ones, 0, 0 and 4 of the one-cube ones. The three starters
are open to everyone, the two intermediate ones need a code, the advanced one is shown
to advanced codes only — the same rule as in the other games, in `content/simulator-codes.ts`.

### Questions for the organiser

Each one is answered in the simulator in the way given here, and listed at the top of
`src/simulator/warehouse-sort/game.ts` with the constant or function behind it — as Q1 – Q15,
with the same numbers as here. (Two things are not questions: the owner of the site decided
them. The field is turned 90° to the right, so the robot starts facing up; and one cube is blue
and must be left alone. The rules describe the mat as printed — "start zone on the right", "RED
rectangle (upper middle)" — and have no blue cube.)

1. **The start zone.** The rules call it "a large green area on the right"; the mat has a
   yellow-framed area with a blue picture there (the print file has a green rectangle hidden
   under that picture). The simulator uses the yellow-framed area. Does the yellow frame belong
   to the zone? The simulator says yes.
2. **The finish pads.** The rules call them "yellow circles with checkerboards"; the mat has two
   round pictures without a checkerboard, top and bottom centre of the print file (left and
   right on the turned field). The simulator uses those.
3. **Touching or entirely inside?** §5 says "park touching the circle", §8 "the robot's
   projection is entirely inside one circle". A pad is 160.2 × 157.1 mm; the mBot2 with its
   gripper is 237 × 130 mm (the smallest circle around it is about 270 mm), so it can never be
   entirely inside. The simulator scores **touching**.
4. **85 or 80?** §6 says "Example max = 85", but its own line items add up to
   5 + 4 × 5 + 4 × 15 + 10 + 5 = 100 for four cubes — and with the blue cube three cubes are
   sorted: 5 + 3 × 5 + 3 × 15 + 10 + 5 = 80. The simulator uses the line items (80).
5. **The clean run bonus** ("no human touch after GO"): taken as written, a robot that never
   moves gets it — and so a team has 5 points before the start. The simulator follows the
   rules as written.
6. **Cube size and weight** are not in the rules. The simulator uses a light 40 mm cube (it fits
   the orange squares and the gripper).
7. **"Visibly carried"**: how far? The simulator counts 40 mm moved while held (or a lift of
   10 mm, as the rules say).
8. **A restart** ("human touch"): are the points earned before it kept, and where does a cube
   the robot holds go? The simulator keeps the points and puts that cube back on its own
   warehouse; every other cube stays.
9. **A cube off the mat**: the rules let the referee return it to its warehouse for −5, or leave
   it there "(no score)". The simulator never returns it: the cube stays off the mat and scores
   nothing — not even its 5 points for being picked up. Is that right? (A cube the robot still
   holds out over the table is not off the mat.)
10. **A cube in the wrong bay**: "−5 (and no points for that cube)". The simulator takes the −5
    only for a cube completely inside the other bay, on the mat, not touching the robot (the
    conditions of a correct delivery), and reads "no points for that cube" as written: it also
    loses its 5 points for being picked up — the same reading as "no score" in question 9. A
    cube only partly inside the other bay costs nothing. Is that right? (The other reading, "no
    +15 only", would give a cube in the wrong bay 5 points more.)
11. **Leaving the start zone over the edge of the mat**: the zone runs to the edge of the mat
    (the bottom edge on the turned field), so a robot that drives backwards off the mat there
    has also "crossed the Start boundary" and gets the 5 points without driving into the field.
    Should only the frame's side towards the field count?
12. **The table around the mat**: what happens when the robot leaves the mat? The rules say only
    that teams may drive freely "as long as they stay on the mat". The simulator has no
    penalty; a table 100 mm wide around the mat stops the robot and the cubes.
13. **Can the total go below 0?** The simulator says no, as in Fire Rescue.
14. **The time of the last correct delivery** (tie-breaker 3): is it the moment the last cube
    that counts at the end was put down in its bay? That is what the simulator shows.
15. **What does touching or moving the blue cube cost?** The rules have no blue cube, so they
    do not say. The simulator: −5, once, when at the end the blue cube is not where it was put
    — the robot picked it up or lifted it at any time (also if a restart put it back), holds it
    at the end, or it is more than 5 mm from its place. A touch that does not move it costs
    nothing; a blue cube in a bay scores nothing and is no "wrong bay". One constant each:
    `BLUE_PENALTY` and `BLUE_MOVED_MM` in `game.ts`. Two edges of that answer: a cube that was
    only dragged in the claw (less than 40 mm, never lifted) and is put back on its square by a
    restart is "left alone" (the console says "back in its place"); but if another cube stands
    on its square at that restart, it is put down next to it and counts as moved when that is
    more than 5 mm away. Should the referee judge it from where the restart put it?

### What to change, and where

- **What the blue cube costs**: `BLUE_PENALTY` (5) and `BLUE_MOVED_MM` (5 mm) in `game.ts`;
  the Rules window and the score sheet's note take the numbers from there. Change the README's
  referee table and question 15 by hand.
- **A rule decided by the organiser**: the constant in `game.ts` (its list at the top says
  which), then the sentence in `src/simulator/ui/warehouse-sort/rules.ts` — its test
  (`rules.test.ts`) compares every number of the window with the constants and says which
  sentence to change. Move a sentence from "What this simulator assumes" into the rules part
  once it is decided.
- **The cube size or weight**: `CUBE_SIZE`, `CUBE_MASS` in `field.ts`. The examples are
  measured for a 40 mm cube: run `npm run test:sim` and look at `samples.test.ts`.
- **An example**: as in Fire Chief ("Adding an example" above), with an id that begins with
  `sort-`, in `src/simulator/warehouse-sort/`; then decide its group in
  `content/simulator-codes.ts` and change the same lines in
  `scripts/generate-simulator-codes.mjs`. Use only blocks of this game's palette.

### Known limits of Warehouse Sort

- **The rules leave much open** (the list above); every choice of the simulator is in the
  second part of its Rules window.
- **The robot is perfect** — no wheel slip, no sensor noise. The examples drive by distance and
  will drift on a real robot.
- **The pictures on the mat** (the pads, the start-zone art, the pictures in the bays) are read
  by the line sensor from the picture of the mat in the browser; the tests read a vector
  drawing in which each picture is one flat colour (see `MAT_VECTOR` in `field.ts`). Over the
  pads, the HOME hexagon and the picture in the green bay the sensor names that flat colour
  "white" — the name most of the real picture gets, not all of it (`PICTURE_COLORS`). Line or
  background agrees with the picture on 88 – 96 % of each picture.
- **The texts of the colour sensor blocks at the claw** are Fire Rescue's and have not been
  compared with real mBlock 5 for this robot.
- **Cubes do not stack.** A cube put down on top of another cube slides off it, and both move
  by about 2 cm in one step (engine behaviour, the same for Fire Rescue's buckets).
- **Closing the claw on a turned cube** straightens it in one step of the simulation (a cube at
  45° snaps to 90°): engine behaviour, the same for Fire Rescue's buckets.
- **The score shows 5 points before the start** (the clean run bonus, question 5).
- **Arrangement codes are letters only** ("GR-BR": R, G or B). Unlike Fire Rescue, a number is
  no code: the rows of the test window are numbered 1 – 24, and a row number must not name
  another arrangement.
- **One blue cube, always.** In the Cube colours panel, blue for another warehouse moves the
  blue cube there: the two cubes swap their colours, and a short sentence says which cube
  changed. Red or green for the blue cube is refused (there must be one), as is a change that
  leaves no red or no green cube.

---

## The Tri d’entrepôt simulator (Robot en fête 2027)

**Tri d’entrepôt** is the Warehouse Sort simulator **all in French**, the simulator of **Robot en
fête 2027** — a category of its own, outside every season. The organiser asked for it ("ajoute une
catégorie robot en fête qui sera la version française de warehouse sort") and decided: everything
in French, the blocks included ("tout, blocs compris"); exactly the same mission ("oui, exactement
la même"); no age group ("pas d'âge affiché"); a category on its own, "Robot en fête 2027", with its
own card and page, in French ("une catégorie seule", "à part, sa propre fiche", "fiche en
français"). Robot en fête 2027 names its French simulators by their mission: this one is « Tri
d’entrepôt »; the second, « Logistique intelligente » (the regular mission of MakeX Inspire 2024,
"Smart Logistics"), has a section of its own below. It lives at:

```
https://www.makexlebanon.com/simulator/tri-entrepot
https://www.makexlebanon.com/robot-en-fete           (the category's page: what it is, and a button to each of its simulators)
```

The game inside keeps the id `robot-en-fete` (the work a student saves in the browser,
`mbot2-sim:robot-en-fete:*`, and the ids of the examples); its program files are named
`tri-entrepot-program-<day>.json`, and an English page that opens one says "This program was saved
in the Tri d’entrepôt simulator."

**It is the same mission as Warehouse Sort**: the same mat, the same four cubes and 24
arrangements, the same robot, points, clock and referee. A match gives the same points, the same
times and the same lines of the score sheet as the same match in Warehouse Sort — only the words
are French (`src/simulator/robot-en-fete/game.test.ts` plays every example on every arrangement in
both and compares them). Everything on its page is French: the buttons, the messages, the Rules
window, the score sheet, the console, "Tester sur plusieurs dispositions", the Cube colours panel
("Couleurs des cubes"), the six examples, the blocks ("avancer de … cm", "la pince s’ouvre") and
Blockly's own words ("Créer une variable", "Mes blocs"). The French speaks to the student with
"tu", and writes French numbers: `18,9 cm`, `1:23,4`, `0,5×`.

A few names are this game's own:

| English (Warehouse Sort) | French (Tri d’entrepôt) |
| --- | --- |
| warehouses W1 – W4 ("the W1 cube") | entrepôts E1 – E4 ("le cube E1") |
| codes with R, G, B: `GR-BR` | codes with R, V, B: `VR-BR` (a code with G is read too: `GR-BR` is the same arrangement) |
| arrangement, bay, finish pad, restart | disposition, baie, aire d'arrivée, relance |
| Starter, Intermediate, Advanced | Premiers pas, Intermédiaire, Avancé |

**What stays English.** The website around it: the header, the menu (in the Simulator dropdown,
after the seasons, its group "Robot en fête 2027" holds the lines "Tri d’entrepôt" and "Logistique
intelligente": French names in the English menu, the group marked `lang="fr"`), the footer, the breadcrumbs of `/robot-en-fete` (Home / Simulator / Robot en fête 2027) and the
share picture. And the **values a program gets**:
the colour sensor gives `red`, `green`, `blue`, … `none`, a condition is `true` or `false`, the
same on both pages, as we believe the robot gives them (not verified: question 1 below). The
screen shows them as the program holds them — in the Variables panel, on the CyberPi screen, in
a printed line ("Cube : red") — and where a sensor reading is shown, the Sensors panel adds the
French in brackets: `red (rouge)`. The block menus show French and store the English value
(`rouge` in the menu, `red` in the program).

### Where it is on the website

Its entry is **`content/standalone.ts`**, a list of the categories of their own: its name, its
robot, the lead of its page, the words of its page, and its `simulators` — Tri d’entrepôt, with
its address, its sentences, the words of its card and its picture (the mat of Warehouse Sort), then
Logistique intelligente (see its section below); a simulator's line in the menu is its name. Every
text is in French, and every one is required, so nothing on a card or a page can fall back to
English. Another simulator is one more item of `simulators`, as Logistique intelligente was: its
card, its part of the category's page, its line in the menu and the sitemap follow by themselves,
with no change to any page. `content/seasons.ts`
does not know it: no season page, no count of categories, the homepage, the Training card and
the lists of Season 2026 and Season 2027 are exactly as they were. From that entry:

- **The Simulator page** shows, after the two seasons (Season 2027, then Season 2026), a part of its own headed "Robot en fête
  2027", in French (`lang="fr"`), with one card per simulator, like the others: the mat, the
  labels "En français" and "mBot2", "Simulateur Tri d’entrepôt", its sentences, "Ouvrir le
  simulateur Tri d’entrepôt", and under it "À propos de Robot en fête 2027", the link to the
  category's page. The page's English description says it in one more sentence: "And Robot en
  fête 2027 (in French): Tri d’entrepôt, the French version of Warehouse Sort, and Logistique
  intelligente, the regular mission of MakeX Inspire 2024."
- **Its page `/robot-en-fete`** (`src/app/robot-en-fete/page.tsx`): its name, its lead, the robot
  ("mBot2", no age) and one part per simulator, "Essaie le simulateur Tri d’entrepôt" then "Essaie
  le simulateur Logistique intelligente", each with the button "Ouvrir le simulateur". The French texts say `lang="fr"`; the breadcrumbs are English. It
  has no photos, no downloads and no other categories next to it: it belongs to no season.
- **The menu**: a group "Robot en fête 2027" in the Simulator dropdown, after the groups of the
  seasons, with the lines "Tri d’entrepôt" and "Logistique intelligente"; the group and its lines
  say `lang="fr"` (`simulatorMenu()` in `content/site.ts`, drawn by `src/components/Header.tsx`).
- **The sitemap** has the category's page and the pages of its simulators.

The simulator's page itself, `src/app/simulator/tri-entrepot/page.tsx`, has a French title
("Simulateur mBot2 — Tri d’entrepôt (Robot en fête 2027)") and description; its title row reads
"Simulateur Tri d’entrepôt · mBot2". The page of the website stays
`<html lang="en">`; the simulator's screen and its loading screen say `lang="fr"`. There is no
`hreflang` link between it and Warehouse Sort's page (it would change the English page too).

### How the French is put together

| What | Where |
| --- | --- |
| The screen in French | `src/simulator/ui/robot-en-fete/RobotEnFeteSimulator.tsx`: the general screen given the French word table, `text={FR_TEXT}`, filled in as Warehouse Sort's (`WarehouseSortSimulator.tsx`) with the French game and its French words, rules, panel words, code reader and test lists (the other files of `src/simulator/ui/robot-en-fete/`; its name in `title.ts`). `RobotEnFeteLoader.tsx`: the loading screen, French already, with only the French words of the title row (`text/fr-title.tsx`) |
| The words of the screen | One word table per language: `src/simulator/ui/text/en.tsx` (English) and `fr.tsx` with its parts `fr-common`, `fr-screen`, `fr-title`, `fr-match`, `fr-panels`, `fr-console`, `fr-stage`, `fr-gripper` (French). `text={FR_TEXT}` sets the French table above the whole screen; a page that sets none — every English page — reads the English one, by the very same code as before |
| The game in French | `src/simulator/robot-en-fete/game.ts`: Warehouse Sort's game, made by the same function (`createWarehouseSortGame` in `src/simulator/warehouse-sort/game.ts`) with the French words of the referee (`referee-words.ts`) and the French names and codes (`scenario-words.ts`). Its id `robot-en-fete` names the work a student saves here and the examples; its program files are named after its simulator, `tri-entrepot-program-<day>.json` |
| The blocks in French | `src/simulator/blocks/fr.ts`: every block, menu and hover text of the palette, and our French for Blockly's own words (Blockly's French file comes with the `blockly` package). The blocks are the same blocks with the same stored values: a program file saved on one page opens on the other. The code of the blocks reads these words through `blocks/french.ts`, only on its French paths, and `fr.ts` hands them in when it is loaded — by the French table of the screen, so only the French page downloads them |
| The examples in French | `src/simulator/robot-en-fete/sample-catalog.ts` (titles, headings) and `samples.ts` (descriptions, notes, names, printed texts). They stay on the server, like every game's |

**A number typed into a block.** The French screen writes a decimal comma; in the French blocks a
number bubble takes a comma as the decimal point too: typing `18,9` gives 18.9. The bubble then
shows the number as Blockly does, with a point (`18.9`), as mBlock does. The white bubbles of
"mettre … à" and of `<`, `>` and `=` are bubbles of text, as in mBlock: there `30,5` stays a text,
which the program — as the robot — counts as no number. When Start is pressed, the console says
so for each such text (« 30,5 » est un texte dans cette bulle, pas un nombre … : écris 30.5, avec un
point); `src/simulator/ui/comma-texts.ts` finds them. The English screen says nothing.

**Blockly's own words.** Blockly writes some words itself, outside our tables. The French page
gives the shortcuts in its menus, toasts and screen-reader hints the French names of the keys
("Annuler   Ctrl + Z", "Alt + Maj + A"), puts `lang="fr"` on Blockly's question windows ("Nom de
la nouvelle variable"), and reads "menu : rouge", "Modifier nombre : 100" with a no-break space
(`src/simulator/blocks/locale.ts`, `register.ts`, `ui/BlocklyEditor.tsx`). The hover texts of the
French blocks reach Blockly already cut into lines (`frenchTooltipLines` in `register.ts`): Blockly
cuts a long one at every space, the no-break space too, so a `»` or a `:` could start a line. A
block moved with the keyboard is read "Déplacer la pince… après …", then "Déplacer après …":
Blockly names the block only in the first sentence of a move. What Blockly writes in
its own code stays as it is: the ", " between the parts of a block it reads out, and its
"%1 piles de blocs" (one form).

### The examples

The six examples of Warehouse Sort, in French: the same blocks, numbers and order, only their
texts are French. They score exactly what Warehouse Sort's do, on all 24 arrangements (measured by
`src/simulator/robot-en-fete/samples.test.ts`, tick by tick beside the English twin):

| Id | Level | Title | Points | Ends at |
| --- | --- | --- | --- | --- |
| `fete-leave-start` | starter | Sortir de la zone de départ et s’arrêter | 10 on all 24 | 1.85 s |
| `fete-white-line` | starter | Suivre la ligne blanche jusqu’au T | 10 on all 24 | 3.17 s |
| `fete-cube-colour` | starter | Lire la couleur d’un cube | 10 on all 24 | 3.27 s |
| `fete-one-cube` | intermediate | Mettre un cube dans sa baie | 30 on all 24 | 11.19 – 16.71 s |
| `fete-two-cubes` | intermediate | Deux cubes, puis se garer | 60 on all 24 | 32.43 – 37.95 s |
| `fete-all-cubes` | advanced | Trier les cubes et se garer | 80 on all 24 | 53.51 – 60.84 s |

The same codes open them, by the same rule: three open to everyone, two for
members, one for advanced codes only. But they are examples of their own, with ids that begin with
`fete-`: in `content/simulator-codes.ts` a line about `'sort-one-cube'` decides nothing for
`'fete-one-cube'`. To open or to hide an example on both pages, write both ids (see "Member codes
for the simulator examples" above). An example changed in Warehouse Sort is not changed here by
itself: change its French twin in `samples.ts` too (`samples.test.ts` fails until both are the
same program).

### What to change, and where

| To change … | Edit … |
| --- | --- |
| a word of the screen (a button, a window, a message, the console) | `src/simulator/ui/text/fr-*.tsx` (the English of the same word is in `en.tsx`) |
| a word of the blocks, of their menus and hover texts, or of Blockly's own menus | `src/simulator/blocks/fr.ts` |
| a line of the score sheet or of the console about the referee | `src/simulator/robot-en-fete/referee-words.ts` |
| the names of the warehouses, colours and places, or the letters of the codes | `src/simulator/robot-en-fete/scenario-words.ts` |
| the Rules window | `src/simulator/ui/robot-en-fete/rules.ts` (`rules.test.ts` checks every number against the game and the English window) |
| the other words of this game (score sheet notes, hints), the Cube colours panel, the test lists, the messages about a typed code | `words.ts`, `arrangement-words.ts`, `arrangement-batch.ts`, `arrangement-code.ts` in `src/simulator/ui/robot-en-fete/` |
| an example | `src/simulator/robot-en-fete/samples.ts` and `sample-catalog.ts`; its group in `content/simulator-codes.ts` and the same lines in `scripts/generate-simulator-codes.mjs` |
| its card, its category's page, its menu line, another simulator | `content/standalone.ts` |
| the title and description of the simulator's page | `src/app/simulator/tri-entrepot/page.tsx`; its name in the title row: `src/simulator/ui/robot-en-fete/title.ts` |
| a rule of the mission | in Warehouse Sort first (`src/simulator/warehouse-sort/game.ts`), then the sentences of both Rules windows: the two games share the referee |

Keep the French as it is written now: "tu" for the student, the infinitive on a button
("Démarrer", "Replacer"), a no-break space before `:` `;` `!` `?` and inside « », `’` as
the apostrophe, a decimal comma. The tests check each of these (`src/simulator/ui/text/text.test.ts`,
`src/simulator/blocks/fr.test.ts` and the tests next to each French file), that every text of the
shared screen goes through the word table (`src/simulator/ui/text/inventory.test.ts`), and that the
English pages did not change.

### Questions for the organiser

1. **Colour names on the robot.** On your mBot2 with mBlock 5 in French, does the colour block
   give `red` or `rouge` for a red cube? The simulator keeps `red` and shows `red (rouge)` on the
   Sensors panel. If it is `rouge`, the values of the program change: a change of its own.
2. **The block words.** Could somebody with mBlock 5 in French compare our block texts with
   mBlock's (`src/simulator/blocks/fr.ts`; mainly CyberPi, Châssis mBot2, capteur quad RGB,
   servos)? In particular: is the start block **"lorsque CyberPi démarre"** (our choice, from
   French mBot sheets) or "quand CyberPi démarre"? And "lorsque le bouton A est pressé", "bouton A
   pressé ?"?
3. **What stays English.** The site's menu, header, footer and breadcrumbs stay English; in the
   menu, after the seasons, the group "Robot en fête 2027" holds the lines "Tri d’entrepôt" and
   "Logistique intelligente" (French names, marked `lang="fr"`). Warehouses E1 – E4 and codes with V for "vert": fine?
4. **Its page and its place.** Its own page at `/robot-en-fete`; on the Simulator page a part of
   its own after the seasons, headed "Robot en fête 2027"; not on the Training page's card. Is
   that what you want?
5. **Numbers.** The French screen writes `18,9 cm`; the number bubbles accept `18,9` and show
   `18.9`, as mBlock does. Fine?

### Known limits of Tri d’entrepôt

- **Everything of Warehouse Sort** ("Known limits of Warehouse Sort" above): it is the same game.
- **Our own French.** The words of the blocks, the screen and the examples are our own
  translation, written for children of 8 to 12 and their teachers; they have not been compared
  with mBlock 5 in French (question 2).
- **The number bubbles show a point** (`18.9`) while the sentences around them write a comma
  (question 5).
- **Blockly says "%1 piles de blocs"** for any number of stacks but one, also for none (one form
  in its own French file).
- **The values of a program are English** (`red`, `true`): question 1.
- **A text bubble keeps a comma** (`30,5` is no number there, as on the robot): the console says
  so at Start.
- **One French text is read with the site's English voice**: the website's own announcement of the
  page's title after a link inside the site (Next's route announcer, in `<body>`, which stays
  `lang="en"` with the whole site: design D8).
- **On a phone** the strip above the blocks takes two rows (English: one) and "Son activé" two
  lines: no shorter French says the same.
- **In a window narrower than 404 px** (phones of 390 and 360 px) the box of the clock and the
  score stands under Démarrer, Stop and Pause, on a second line (English: on a 360 px phone too).
  It has room for a score of two digits from the start, so it never moves during a match
  (`src/simulator/ui/simulator.css`).
- **Blockly's own punctuation**: the ", " between the parts of a block that a screen reader hears
  is written by Blockly's code.

---

## The Logistique intelligente simulator (Robot en fête 2027)

**Logistique intelligente** is the second simulator of **Robot en fête 2027**, the category of its
own in French (the first is Tri d’entrepôt, above): the **regular mission of MakeX Inspire 2024,
"Smart Logistics"**, played with the mBot2, **all in French** — the screen, the blocks, the Rules
window, the score sheet, the console and the six examples. The organiser chose it and decided: the
regular mission only ("Mission normale seule"; the mysterious missions may come later), named by
its mission ("Nom de la mission"), programs only, with the French blocks ("Programmes seulement":
no controller mode), everything in French as Tri d’entrepôt, and no age group. Its title row and
its loading screen say « Proposé par Eddy Bachaalany », the category's `poweredBy`. It lives at:

```
https://www.makexlebanon.com/simulator/logistique-intelligente
https://www.makexlebanon.com/robot-en-fete           (the category's page: a part for each of its two simulators)
```

**The mission.** Ten yellow cubes of 5 cm stand on the **storage cross** in the middle of a black
mat with white lines, in **two layers of five**: on each of the five squares of the cross a stack
of two, a cube below (cubes 1 – 5) and a cube on top (cubes 6 – 10). The robot starts in the
**start area** at the bottom middle and takes them to the **eight warehouses** E1 – E8, orange
squares of 4 cm on the mat (E1 and E4, in the top corners, are turned 45°: diamonds). At the end of
the match a cube is **valid** when it covers a whole warehouse, stands on the mat and does not touch
the robot — or when it lies on such a cube and touches only that one; a warehouse counts at most
two valid cubes. 50 points for each valid cube, at most 500 (ten cubes in eight warehouses: at least
two stacks of two are needed). 20 points off each time the robot leaves the arena. A match lasts
150 seconds. Nothing is drawn: the cubes always start the same way (one setup, code `CROIX`).

There is **no English twin**: the game is French only, so the referee writes its French sentences
itself (`game.ts`), with no word table of its own (Tri d’entrepôt needs one because Warehouse Sort
exists in English). Everything general is Tri d’entrepôt's: the French screen (`text={FR_TEXT}`),
the French blocks, "tu" for the student, a decimal comma (`63,58 %`, `1:02,3`), a no-break space
before `:` `;` `!` `?` `%` and inside « », the sensor values as the program holds them, shown
`yellow (jaune)` (see "How the French is put together" above). The robot is Tri d’entrepôt's mBot2,
the very same object: the gripper, the colour sensor at the claw, the ultrasonic sensor, the quad
RGB sensor set for white lines on black.

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/logistique-intelligente/field.ts` | Every measure of the print file `map_inspire.pdf` (1250 mm), each a named constant with its source (MEASURED, PICTURE, RULE, ASSUMPTION, DECISION): the arena and the frame (`ARENA_SIZE` 1200, `GREY_BAND`, `FRAME_HEIGHT`, `FRAME_THICKNESS`), the white lines (`WHITE_LINES`, `DIAGONALS`, `LINE_WIDTH`), the warehouses (`WAREHOUSES`, `WAREHOUSE_IDS`, `WAREHOUSE_SIZE`), the storage cross (`STORAGE_SQUARES`, `STORAGE_CENTRE`), the start area (`START_AREA`, `START_LINE_X`), the cubes (`CUBE_SIZE`, `CUBE_MASS`), the colours, and the drawn stand-in of the mat the tests read (`MAT_VECTOR`, 127 layers in the order of the print file) |
| `src/simulator/logistique-intelligente/robot.ts` | The robot: Tri d’entrepôt's mBot2 (`LOGISTIQUE_ROBOT` is `WAREHOUSE_SORT_ROBOT`, imported, not copied); where it starts (`START_POSE`) |
| `src/simulator/logistique-intelligente/scenario.ts` | The **one setup** (`RULES_SETUP`, code `CROIX`, read in any case): nothing is drawn |
| `src/simulator/logistique-intelligente/game.ts` | The game and its referee: the ten cubes, the four walls of the frame, the zones, the score sheet and every French sentence of the referee. At its top, the open points Q1 – Q18 (the questions below) with the constant behind each |
| `src/simulator/logistique-intelligente/play.ts` | Play a program without a screen (`playLogistique`; the tests use it) |
| `src/simulator/logistique-intelligente/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/logistique-intelligente/` | What only this game shows: `LogistiqueSimulator.tsx` (what the general screen is given: `text={FR_TEXT}`, `fixedSetup`, `restartButton={false}`, `scoreDigits={3}`), `LogistiqueLoader.tsx` (the loading screen; it takes the category's `poweredBy`), `SetupList.tsx` (the panel « Le terrain »), `rules.ts` (the Rules window), `words.ts` (the screen's words), `title.ts` (its name in the title row) |
| `src/app/simulator/logistique-intelligente/page.tsx` | The page: its address, its French title ("Simulateur mBot2 — Logistique intelligente (Robot en fête 2027)") and description; no `hreflang` (it has no English page) |
| `public/simulator/logistique-intelligente/` | The two pictures of the mat, both lossless: `mat.webp` (2400 px) is shown on the stage and on the card of the Simulator page, `mat-sensor.webp` (1200 px) is what the line sensor reads |

Its tests: `field.test.ts`, `scenario.test.ts`, `game.test.ts`, `integration.test.ts` and
`samples.test.ts` in `src/simulator/logistique-intelligente/`; `words.test.ts`, `rules.test.ts` and
`screen.test.ts` in `src/simulator/ui/logistique-intelligente/`; `core/engine-stacks.test.ts` and
`ui/render-stacks.test.ts` for the two additions below.

**On the website** it is the second item of the `simulators` of Robot en fête 2027 in
**`content/standalone.ts`**, and nothing else had to be written for it: the Simulator page shows its
card in the part "Robot en fête 2027", after Tri d’entrepôt's (side by side from 768 px: "Simulateur
Logistique intelligente", its own mat, "Ouvrir le simulateur Logistique intelligente", "À propos de
Robot en fête 2027"); the page `/robot-en-fete` has a second part, « Essaie le simulateur Logistique
intelligente », with the button « Ouvrir le simulateur »; in the Simulator dropdown of the menu, the
group "Robot en fête 2027" holds the lines "Tri d’entrepôt" and "Logistique intelligente" (French
names, the group marked `lang="fr"`, "2 simulators" for a screen reader); the sitemap has its page.
The lead of `/robot-en-fete` names both simulators now (question 12 below). Its program files are
named `logistique-intelligente-program-<day>.json`; the work a student saves in the browser is under
`mbot2-sim:logistique-intelligente:*`.

What the shared code got for this game. Every change is behind something the other eight games
leave out (an optional field, an optional prop, a new key), so they run exactly the lines they ran
before: in scratch scripts, their examples were played on the engine before and after the change
(six hashes, the same), and every drawing call of the stage was recorded while they played (the
same, byte for byte); every older test still passes (only the tests that count the games changed).

| File | The change |
| --- | --- |
| `src/simulator/core/types.ts`, `core/engine.ts` | **`Body.keepsRiders`**: a cube that keeps the cube resting on it. Gripped by the claw, it carries that cube along — moved, raised, turned and put down with it, and pushed back with it by the frame — instead of letting it drop through. Only the cubes of this game set it (`carryRiders`, called in five places of the engine) |
| `src/simulator/ui/render.ts` | A cube that is a platform is drawn as a cube (with a dark number on yellow), and the cubes riding on the held cube are drawn over the robot |
| `src/simulator/ui/SimulatorApp.tsx`, `ui/ControlBar.tsx` | `scoreDigits`: the score's number keeps room for three digits from the first second (0, 50 … 500), as an inline width; the stylesheet is unchanged |
| `src/simulator/blocks/palettes.ts`, `blocks/register.ts` | the palette `'logistique-intelligente'` (Warehouse Sort's categories), and Warehouse Sort's French hover texts for it |
| `src/simulator/ui/program-file.ts` | its name, "Logistique intelligente", for its program files |
| `src/simulator/ui/text/fr-common.tsx` | the four walls of the frame read « le cadre » in the console |

### The field (measured from the print file)

All in mm, **origin at the top-left inner corner of the frame** (not of the printed mat, as in
Warehouse Sort), +y down. Measured from the vectors of the organiser's print file (InDesign, at 1:1:
every designed size is a round number — lines 25.000, storage squares 50.000, warehouses 40.000);
`field.test.ts` holds the print file's numbers and checks every constant against them.

| What | Measure |
| --- | --- |
| Arena | 1200 × 1200 inside the frame (rules p. 10/6). The print is 1250 mm: a grey band 30 wide round a black field of 1190. The frame is taken as centred on the print (assumption: the print is symmetric to 0.001 pt), so 5 of the grey band show inside it on every side; the printed mat runs from −25 to 1225 |
| Frame (simulator) | four fixed walls just outside 0 … 1200, 20 thick and **50 high (assumption: the rules give no height)**: the robot's chassis (90 high) and a cube on the mat cannot pass; the raised claw can |
| White lines | 25 wide, RGB 255, 255, 255 on the black field (35, 31, 32): the top line with two light-yellow patches; the square loop round the cross (centre (600, 602)); the stem from the loop down through the bottom line, 43 into the start area; the bottom line with its arms and T bars towards E5 – E8; the two 45° arms towards E1 and E4; two lone bars under E2 and E3 |
| Storage cross | five 50 squares, centre (600, 602): x 525 … 675, y 527 … 677; the centre square yellow, the four round it orange; a dashed magenta circle round it |
| Warehouses (middles) | E1 (69.484, 71.684) turned 45°, E2 (384.66, 51.1), E3 (813.41, 51.1), E4 (1130.716, 71.684) turned 45°, E5 (220.5, 391), E6 (979.5, 391), E7 (57.5, 985.25), E8 (1142.5, 985.25). Each a yellow 40 square with an orange 38 one on it (a 1 mm yellow border). The rules' text says 50 mm, their figure and the mat 40 (question 1) |
| Start area | x 476 … 724, y 950 … 1200 (248 × 250; the rules: 250 × 250), a blue and a red half |
| Robot | 237 × 130 with its claw open; it starts facing up with its middle on the stem at (600, 1123.5): 6.5 free in front and behind, 59 on each side |

The drawn stand-in agrees with the picture the line sensor reads on 99.64 % of the points for line
or background and 99.24 % for the colour name; the edges of the lines lie 0.274 mm apart on average,
0.65 mm at most (94 crossings). The examples score the same on both.

**What the sensors read** (the quad RGB sensor is set for a light line, threshold 70):

| Mat colour | Light (0 – 100) | Line? | Colour name |
| --- | --- | --- | --- |
| black field | 12.7 | background | black |
| white lines | 100.0 | **line** | white |
| light yellow (the two patches of the top line, the centre square of the cross; also the 1 mm border of a warehouse, see below) | 85.6 | **line** | yellow |
| orange (a warehouse, the four other squares of the cross) | 64.6 | background | yellow |
| grey band inside the frame | 56.3 | background | white |
| magenta circle | 33.9 | background | purple |
| a cube, at the claw's colour sensor | — | — | yellow |

So the line blocks follow the white lines and the light yellow too (the Rules window says so), and
a program can tell a yellow patch (yellow and line) from a warehouse (yellow and background). The
85.6 is the colour at one point: the 1 mm yellow border of a warehouse has it too, but a probe reads a
spot of five points 1.8 mm across, which always takes in orange or black with the border — swept
across the borders of E5 in 0.05 mm steps, on the drawing and on the picture, it reads at most 69,
never a line (`ui/logistique-intelligente/rules.test.ts`).

### The cubes and the stacks

The ten cubes are 50 mm, light (a robot always pushes them), and numbered on the stage (real cubes
have no number): cubes 1 – 5 below, on the squares « haut », « gauche », « centre », « droite »,
« bas », and cubes 6 – 10 on top, each on the cube whose number is 5 less. Measured in the engine
(`core/engine-stacks.test.ts`):

- **The arm decides what the claw takes.** The block "le bras va à la hauteur … %" puts the claw's
  underside at 5 + 0.7 × the number mm. At **63,58 %** or more (49.5 mm and up) the claw takes the
  top cube of a stack alone; at **63,57 %** or less it takes the bottom cube, and **the cube on it
  comes along** (`keepsRiders`): the pair is carried, turned and put down together, and only those
  two cubes move (tried at claw heights from 5 to 49.4 mm, with turns at 180 RPM: the top cube ends
  0 mm and 0° off).
- **A cube put down on a cube** stays on it when its middle is over the cube below (put down 24.9
  mm off: it stays; 25.1 mm: it lands on the mat). A top cube pushed 20 or 24 mm stays on; pushed
  26 mm or more it comes down **flat, flush beside** its support, and the console says « Le cube n
  est tombé du cube m. ». **Next to the frame there is no room for it**: where its support stands
  closer than one cube (50 mm) to the frame — the faces of a cube in E2, E3, E7 or E8 are 26.1 or 32.5
  mm from it — a top cube that falls towards the frame goes over it instead, lands flush outside and is
  taken off by the referee (R18, no −20); the cube under it does not move (cubes with `keepsRiders`
  only: `core/engine.ts` `overTheWall`). Without that, the frame would push it back and it would shove
  the cube under it out of its warehouse (23.9 mm in E2, 17.5 mm in E8: 100 points became 0).
- **A stack can be built higher than two.** A pair taken by its bottom cube can be put on a single
  cube (3 high); three trips build a tower of 5, its top at 250 mm. A single cube cannot be put on a
  pair (the arm cannot raise it high enough). The referee counts at most two cubes a warehouse.
- **The frame** stops the robot's body and a cube on the mat. A cube carried high enough in the claw
  (its base 49.5 mm or more above the mat) passes over it and leaves the arena as it crosses, still
  held: the referee takes it off (R18); the claw carrying it is over the frame too, and that costs
  −20 (R19). A cube held lower is stopped by the frame, as the robot is.
- Nothing tips, rolls or bounces; a pushed cube slides and stops when the push stops.

### The referee

| Line | Points | When |
| --- | --- | --- |
| Cube 1 … Cube 10 (one line per cube) | 50 / 0 | at the end: valid by rule (1) — it covers a whole warehouse (every corner of the 40 mm square, its yellow border included, under the cube seen from above), stands on the mat and does not touch the robot — or by rule (2) — it rests on a cube valid by (1), touches no other cube and not the robot. A warehouse counts at most two valid cubes (rule (3)) |
| Robot sorti du terrain | 0, −20 per exit | each time a part of the robot passes over the frame (R19): −20 at once, no warning first; out, back in, out again is two |

**The field is judged once, at the end**, as it lies at the last moment of the match, **bottom-up**:
the cubes on the mat first, then the cubes on them, and a cube on a cube reads the result of the cube
under it — it counts only if that one counts by rule (1) (question 3). Every line says why it scores
or not: « Couvre tout l’entrepôt E8 et touche le tapis. », « Posé sur le cube 5, qui couvre tout
l’entrepôt E7. », « Couvre seulement une partie de l’entrepôt E2. », « Posé sur le cube 4, mais touche
aussi le cube 3. », « Troisième cube de la pile de l’entrepôt E5 : un entrepôt compte au plus deux
cubes valides. », « Dans la pince du robot. ». At 0:00 the sheet reads five « Dans la zone de
stockage. » and five « Dans la zone de stockage, sur le cube m. ».

- **Covers** has no tolerance: a centred cube has 5.0 mm to spare on each side and may be turned up
  to 17.1°; E1 and E4 are covered only by a cube turned 45° ± 17.1°.
- **Touches** means closer than 0.5 mm, seen from above **and** in height: a raised claw above a cube
  does not touch it. A top cube lying partly on a neighbour's top touches it; two cubes that meet only
  along an edge do not (question 18); a cube resting on a cube is not that cube's contact, so a stack
  of three in one warehouse scores 100, the third cube 0 (question 17).
- **A cube that leaves the arena** (a corner of it more than 0.5 mm past the inner side of the frame,
  question 15), held or not, is taken off the field at once (R18): « Le cube n sort du terrain à 1:02,3 :
  vu de dessus, il passe au-dessus du cadre. L’arbitre l’enlève : il ne rapporte plus rien. » It costs
  no points (R18 gives no penalty: question 16).
- **The total** is never below 0. The match ends at 150 s, with « Terminé » (the team's "over"), or
  when the program has ended and the robot stands still; the **completion time** is that moment, and
  the sheet gives it (« Temps de ce score – à points égaux, les règles classent devant le temps le plus
  court »). There is **no Restart button** (the rules: "teams are not allowed to restart"); to try
  again, press Démarrer. The countdown of 5 s is not simulated.
- The conduct and safety rules (R01 – R17, R20 – R24) cannot be broken by a program, and the referee
  does not judge them; the Rules window says so in one sentence — except R14 ("contacting robots"),
  which a student breaks by pressing a CyberPi button during a match: the buttons work and cost
  nothing here, and the window says it is a fault in competition (question 9).

The referee costs 3.1 µs a tick (45 ms for a match of 150 s).

### The examples, as measured

Six examples in `src/simulator/logistique-intelligente/samples.ts`, measured by `samples.test.ts` on
the drawn mat and on the picture the browser reads (the same on both). All end with the program
ended; none bumps anything, makes the referee speak (no fall, no fault) or presses against anything.
They drive by distance (« avancer de … cm », 50 RPM), quarter and half turns, but the line follower.

| Id | Level | Title | What it does | Points | Ends at |
| --- | --- | --- | --- | --- | --- |
| `logi-ligne-croix` | starter | Suivre la ligne jusqu’à la croix | 5 cm onto the white line, follows it up with the quad RGB sensor, stops when the ultrasonic sensor sees the first stack closer than 10 cm (its finger tips 34.3 mm before cube 5); the screen says « Arrivé ! » | 0 | 1.85 s |
| `logi-cube-dessus` | starter | Prendre le cube du dessus | arm up (100 %), up to the stack of the square « bas », the claw closes on cube 10 (2.60 s) and keeps it; the screen says « Cube : yellow » | 0 (the cube is in the claw) | 3.27 s |
| `logi-un-cube-e8` | starter | Un cube dans l’entrepôt E8 | cube 10 as before, carried to the right to E8 and let go (7.14 s), 0.25 mm off the middle | 50 | 7.91 s |
| `logi-pile-e7` | intermediate | Une pile entière dans l’entrepôt E7 | arm down: the claw takes cube 5 (2.10 s) and cube 10 comes along; the pair to E7 (let go 6.28 s), cube 5 0.25 mm off the middle | 100 | 7.05 s |
| `logi-empiler-e6` | intermediate | Empiler deux cubes dans l’entrepôt E6 | arm up: cube 9 (taken 8.05 s) into E6 (10.58 s), then cube 6 (taken 19.34 s) on it (21.52 s), 0 mm off | 100 | 22.29 s |
| `logi-toute-mission` | advanced | Toute la mission : 500 points | the five stacks, each taken by its bottom cube: the square « bas » to E7, « droite » to E8, « gauche » to E5, « haut » to E6, « centre » to E3 (let go 6.32, 20.82, 32.69, 43.10, 55.87 s); every lower cube within 0.05 mm of the middle, every upper cube 0 mm off; the screen counts « Piles posées : 1 » … « 5 » | **500** (complete) | 56.64 s |

No example covers E1 or E4 (a cube turned 45°): the Rules window says « Aucun exemple ne le fait : à
toi d’essayer. ». The "Essaie"s, measured too: the line follower with 5 cm instead of 10 stops with
the open fingers 15.3 mm along cube 5, on both sides, touching nothing; the arm at 50 % or 63,57 %
takes the pair, at 63,58 % cube 10 alone; turning the other way gives the same points in E7 or E8;
in `logi-empiler-e6`, 20,75 cm instead of 23,25 leaves cube 6 25 mm off cube 9 and still worth 100,
20,65 cm makes it fall beside cube 9 and push it out of E6 (0).

**A start that is moved or turned is not made up for** — the examples drive by distance. Tried in
steps of 0.5 mm and 0.1°, each does the same only for a start

| Example | left / right | up / down | turned |
| --- | --- | --- | --- |
| `logi-ligne-croix` | 45.5 mm either way | the whole start area (6.5 mm) | the whole start area (6°) |
| `logi-cube-dessus` | 7 mm either way | 4.5 mm up … 6.5 mm down | 0.8° either way |
| `logi-un-cube-e8` | 5 mm either way | 4.5 mm either way | 0.5° left … 0.4° right |
| `logi-pile-e7` | 5 mm either way | 4.5 mm either way | 0.4° left … 0.5° right |
| `logi-empiler-e6` | 5 mm either way | 5 mm either way | 0.3° either way |
| `logi-toute-mission` | 2.5 mm either way | 5 mm up … 4.5 mm down | 0.2° either way |

and one step further it does something else. The screen moves the robot in steps of 5 mm and turns
it in steps of 1°; one such step:

| Example | 5 mm left | 5 mm right | 5 mm up | 5 mm down | 1° left | 1° right |
| --- | --- | --- | --- | --- | --- | --- |
| `logi-ligne-croix` | 0 | 0 | 0 | 0 | 0 | 0 |
| `logi-cube-dessus` | 0 (holds cube 10) | 0 (holds cube 10) | 0 (bumps cubes 7 and 9) | 0 (holds cube 10) | 0 (bumps cubes 6 and 8) | 0 (bumps cubes 6 and 8) |
| `logi-un-cube-e8` | 50 | 50 | 50 (bumps cubes 7 and 9) | 0 | 0 | 0 |
| `logi-pile-e7` | 100 | 100 | 100 (bumps the stacks beside) | 0 | 0 | 0 |
| `logi-empiler-e6` | 100 | 100 | 100 | 100 | 0 | 0 |
| `logi-toute-mission` | 300 | 400 | 500 | 300 | 0 | 0 |

The line follower drives straight on when neither middle probe sees the line: without that, a start
21 mm to the side, or 5 mm lower, sat still until 150 s. The advanced example is the scripted route
that proved 500 possible in the design (60.65 s), written as blocks with two my-blocks « prendre la
pile » and « poser la pile »: 56.64 s. On a real robot all of them will drift.

The same codes open them, by the same rule: three open to everyone, two for
members, one for advanced codes only. Their ids begin with `logi-` (see "Member codes for the
simulator examples" above).

### What this simulator assumes

The second part of the **Rules** window, « Ce que ce simulateur suppose », tells a child or a
teacher what they can notice (`src/simulator/ui/logistique-intelligente/rules.ts`; `rules.test.ts`
checks every number of every sentence against the game's constants). Its note says these are not
rules: the rules do not say them, or say two different things, so the simulator had to choose. The
whole list, with the question below that would settle each:

| Q | What the simulator does | The constant |
| --- | --- | --- |
| 1 | A warehouse is 40 mm (the mat and the rules' figure; the rules' text says 50) | `WAREHOUSE_SIZE` |
| 2 | The frame is 50 mm high: the robot's body and a cube on the mat cannot pass; the raised claw passes over it, and that is a fault | `FRAME_HEIGHT` |
| 3 | A cube on a cube counts only if the cube under it counts by rule (1) | `judgeCubes()` |
| 4 | The first fault costs 20 points at once: no warning first | `VIOLATION_POINTS` |
| 5 | One fault per exit of the robot: out, back in, out again is two | `observe()` |
| 6 | The total is never below 0 | `score()` |
| 7 | « Terminé », or the program ended and the robot still, is the team's "over"; the completion time is that moment (150 s when the time runs out) | `finished()` |
| 8 | The claw may take a stack by its bottom cube and carry the pair | `Body.keepsRiders` |
| 9 | The CyberPi buttons work during a match and cost nothing (in competition, touching the robot is a fault: the window says so) | — |
| 10 | The robot starts facing up, in the middle of the start area, on the stem; the student may move and turn it inside the start area before the match | `START_POSE` |
| 11 | A cube is exactly 50 mm (the rules: ± 2 mm) | `CUBE_SIZE` |
| 12 | The lead of `/robot-en-fete` names both simulators | `content/standalone.ts` |
| 13 | A cube the robot holds does not count in its size | — |
| 14 | The warehouses are E1 – E8, from left to right and from the top down, and the cubes 1 – 10 (the rules name neither) | `WAREHOUSE_IDS`, `cubeId()` |
| 15 | The arena ends at the inner side of the frame, and "leave" means any part (more than 0.5 mm) | `LEAVE_MM` |
| 16 | A cube that leaves the arena is taken off: 0 points, no −20 (the claw that carries a cube over the frame is over it too: that fault of the robot costs −20) | `observe()` |
| 17 | A stack of three in one warehouse scores 100; the third cube 0 | `cubesTouch()` |
| 18 | A top cube that meets a neighbouring cube only along an edge still counts | `cubesTouch()` |
| — | « Couvrir tout l’entrepôt »: seen from above, the cube hides the whole square, its yellow border included; « toucher »: closer than 0.5 mm, from above and from the side | `TOUCH_MM` |
| — | The start area on the mat is 24,8 cm wide (25 cm in the rules); the grey band of 5 mm inside the frame is part of the field | `START_AREA`, `GREY_BAND` |
| — | No countdown: the clock starts with the program; during a match nobody can move the robot or a cube by hand | the simulator |
| — | The robot is perfect: no wheel slip, no sensor noise; it keeps to the sizes of the rules (23,7 × 13 cm, 9,5 cm high arm up) | the simulator |

### Questions for the organiser

In French, to pass on as they are; each says what the simulator does now. The list Q1 – Q18 at the
top of `src/simulator/logistique-intelligente/game.ts` names the constant behind each.

1. **Taille des entrepôts.** Le texte des règles dit 5 cm × 5 cm (p. 11), le dessin et le tapis 4
   cm. Le simulateur utilise 4 cm. Est-ce juste ? (Un cube de 5 cm ne pourrait couvrir un carré de 5
   cm que posé sans aucune erreur.)
2. **Hauteur du cadre.** Les règles ne la donnent pas. Le simulateur met 5 cm : bras levé, la pince
   peut passer au-dessus, et c’est une faute. Quelle est la hauteur du cadre de vos terrains ?
3. **Cube du dessus.** Un cube posé sur un autre cube compte-t-il si le cube du dessous ne compte
   pas (par exemple s’il est encore dans la pince ou s’il touche le robot) ? Le simulateur dit :
   non.
4. **Avertissement.** La première faute est-elle un simple avertissement ? Le simulateur enlève 20
   points dès la première.
5. **Robot qui reste dehors.** Le robot sort du terrain et y reste : une faute ou plusieurs ? Le
   simulateur compte une faute par sortie (sortir, revenir, ressortir = deux fautes).
6. **Score négatif.** Le total peut-il descendre sous 0 ? Le simulateur dit : non.
7. **Temps de fin.** Quand le programme est fini et que le robot ne bouge plus, est-ce comme si
   l’équipe disait « terminé » ? Le simulateur dit : oui, et le temps de fin est ce moment-là.
8. **Porter une pile entière.** Le robot peut-il prendre une pile par son cube du dessous et porter
   les deux cubes ensemble ? Les règles ne limitent pas la méthode (p. 6). Le simulateur dit : oui.
9. **Boutons du CyberPi.** Appuyer sur un bouton du CyberPi pendant le match, c’est toucher le robot
   (R14). Le simulateur laisse les boutons marcher et ne compte pas de faute, mais la fenêtre des
   règles dit que c’est une faute en compétition. D’accord ?
10. **Position de départ.** Le simulateur place le robot au milieu de la zone de départ, tourné vers
    le haut, et l’élève peut le déplacer dans la zone avant le match. D’accord ?
11. **Taille des cubes.** Les règles disent 5 cm à 2 mm près. Le simulateur utilise 5 cm exactement.
    D’accord ?
12. **Page Robot en fête 2027.** Le texte d’accueil de la page ne parlait que de Tri d’entrepôt. Le
    site dit maintenant : « Deux simulateurs du mBot2, entièrement en français, blocs compris : Tri
    d’entrepôt, la version française de Warehouse Sort, et Logistique intelligente, la mission
    normale de MakeX Inspire 2024. » D’accord ?
13. **Hauteur du robot.** Un cube que le robot tient compte-t-il dans les 20 cm de hauteur ? Le
    simulateur dit : non.
14. **Noms sur l’écran.** Le simulateur appelle les entrepôts E1 à E8 et numérote les cubes de 1 à
    10 (les règles ne les nomment pas). D’accord ?
15. **Où finit le terrain ?** Les règles disent que le terrain, c’est le tapis et le cadre (p. 10).
    Pour R18 et R19, le terrain s’arrête-t-il au bord intérieur du cadre ou à son bord extérieur ?
    Et « sortir », est-ce une partie du robot ou le robot entier ? Le simulateur dit : bord
    intérieur, et une partie suffit.
16. **Cube sorti du terrain.** R18 s’appelle « Scoring Props Leaving Arena Violation », mais ne
    donne pas de pénalité. Un cube qui sort coûte-t-il 20 points ? Le simulateur dit : non, le cube
    est seulement enlevé et ne rapporte rien.
17. **Pile de trois cubes.** Si une équipe pose trois cubes l’un sur l’autre dans un entrepôt,
    combien de points ? Le simulateur dit : 100 (le cube du dessous et celui du milieu ; le
    troisième ne compte pas). L’autre lecture donne 50 : le cube du milieu touche deux cubes.
18. **Cubes qui se touchent par une arête.** Un cube du dessus, bien posé, dont l’arête touche un
    cube voisin posé sur le tapis, compte-t-il ? Le simulateur dit : oui. (Un cube du dessus qui
    repose en partie sur un cube voisin ne compte pas.)

### What to change, and where

| To change … | Change … |
| --- | --- |
| a measure of the field (a line, a warehouse, the cross, the start area) | its constant in `src/simulator/logistique-intelligente/field.ts`, with its source; `field.test.ts` compares the print file's numbers. The game, the zones, the Rules window and « Le terrain » read it from there |
| the warehouse size or the frame's height, once the organiser answers (questions 1, 2) | `WAREHOUSE_SIZE`, `FRAME_HEIGHT` in `field.ts`; then measure the examples again (`samples.test.ts` fails first) and the numbers here |
| a rule the organiser decides | the constant or the referee in `game.ts` (its list Q1 – Q18 says which), then the sentence in `src/simulator/ui/logistique-intelligente/rules.ts` — its test compares every number with the constants. Move a sentence from « Ce que ce simulateur suppose » into the rules once it is decided, and change the lists here |
| the points, the penalty, the match time | `POINTS_PER_CUBE`, `VIOLATION_POINTS`, `MATCH_DURATION` in `game.ts` (`MAX_SCORE` follows) |
| a sentence of the referee (the score sheet, the console) | `game.ts` (`SAY`, `SHEET`, `FAULTS`); `game.test.ts` holds each one |
| a word of the screen | `src/simulator/ui/logistique-intelligente/words.ts`; the panel « Le terrain »: `SetupList.tsx`; the shared French: `src/simulator/ui/text/fr-*.tsx` |
| a word of the blocks | `src/simulator/blocks/fr.ts` (shared with Tri d’entrepôt) |
| an example | `samples.ts` (and `sample-catalog.ts` for a new id, title or level), `samples.test.ts`, the tables here; the id begins with `logi-`. Then its group in `content/simulator-codes.ts` and the same lines in `scripts/generate-simulator-codes.mjs`. Do not write the title of an example, or a sentence of its text, anywhere a browser gets: the guard (`client-guard.test.ts`) fails |
| its card, its part of `/robot-en-fete`, its line in the menu, the lead of `/robot-en-fete` | its item of `simulators`, and the category's `summary` and `page.description`, in `content/standalone.ts` |
| the title and description of its page | `src/app/simulator/logistique-intelligente/page.tsx`; its name in the title row: `src/simulator/ui/logistique-intelligente/title.ts` |

Keep the French as Tri d’entrepôt's: "tu", a no-break space before `:` `;` `!` `?` `%` and inside
« », `’` as the apostrophe, a decimal comma, and « dessous / dessus » for the two layers (never « en
haut / en bas »).

### Known limits of Logistique intelligente

- **Many points of the rules are open** (the questions above); every choice is in the second part
  of the Rules window. The frame's height (5 cm) and the warehouse size (4 cm) are the two that
  change most what a program must do.
- **Nothing tips.** A cube that loses its support comes down flat on the mat, flush beside the cube
  it was on — it may jump up to 25 mm sideways — and the console says « Le cube n est tombé du cube
  m. »; a pushed cube slides without turning over. Next to the frame, where there is no room beside
  its support, it goes over the frame and is taken off; a real cube would tip against the frame.
- **A stack can be built higher than two** (a pair put on a single cube, a tower of 5): nothing
  stops it, and a third cube never scores.
- **The cube is exactly 50 mm** (the rules allow ± 2 mm), and the robot is perfect: no wheel slip,
  no sensor noise. The examples drive by distance: here they score exactly, on a real robot they
  will drift; turned 1° at the start, the scoring ones score 0.
- **The frame's height is an assumption** (5 cm): another height changes what passes over it — the
  raised claw (its underside up to 75 mm) and a cube it carries.
- **The claw holds one cube**; the others only ride on it (`keepsRiders`), as they would on a real
  cube.
- **No example covers E1 or E4**: they need a cube turned 45°.
- **Not simulated**: the mysterious missions, the controller, the robot inspection before the match,
  the countdown, a referee's judgement by eye (every cube is measured to the millimetre), and the
  team's conduct.
- **Not tried on a real phone or Safari**, nor with a screen reader: the page was checked in
  Chromium only, at 1440, 1024 and 390 px wide.

---

## The Locker Room simulator

The fourth game of the same simulator: **Locker Room**, the Season 2026 category **Capelli
Starter — Locker Room** (ages 13–15, mBot2). The robot is the team's helper on match day. It
starts in the **Locker Room** (bottom left) with the **Team Box** on it, drives to the **Scan
Station** (bottom right), where the referee holds up a **colour card** — RED or GREEN, the team
colour of the match — and then lifts the Team Box off the robot (the coach's approval). The
robot then takes the **cube of the team colour** from its pickup zone — a small square in the
middle of the maze — to the **big circle** of that colour, which opens the **stadium gate**, and
last it sorts the **three tokens** (RED, GREEN, BLUE) from the zones A, B and C into the
**warehouses** of their colours, the three targets at the top of the mat. A match lasts 150
seconds. It lives at:

```
https://www.makexlebanon.com/simulator/locker-room
```

**Which rules.** The simulator follows the organiser's **latest rules** ("Starter — Locker Room
Mission", 150 s, half points for a token that is only partly inside its target, the 4-second
pause cancelled), and **these are also the rules file you can download on the category page**
(`public/downloads/capelli-starter-locker-room-rules.pdf`, made from the organiser's Word file:
"Rules, scoresheets and other downloads" above says how). They replaced the older **v2.3**,
which still had the mandatory 4-second pause, no half points and no match time. Its old address
`/downloads/capelli-starter-locker-room-rules-v2.3.pdf` is a permanent redirect to the new file
(`next.config.mjs`); the v2.3 file itself is only in the git history
(`git show 35c7d37:public/downloads/capelli-starter-locker-room-rules-v2.3.pdf > v2.3.pdf`).
Where the pickup zones and the targets are, which neither version made clear, the organiser has
confirmed (question 1 below). **The file itself still says the targets are "inside the maze"**
(§2.6 and Step 7) and names no place for the pickup zones: it is the organiser's text and is
not changed here. So the category page says under the download what the organiser confirmed —
the `note` of that download in `content/seasons.ts` — until a corrected file comes (question 20).
The **Rules** window says in its first line which rules it follows and where to download them:
the sentence ends with a link to `/season/2026/locker-room` (`LOCKER_ROOM_RULES_LINK` in
`rules.ts`, the optional `rulesNoteLink` of the general screen; the other three games pass
none).

The mat is the print file `Capelli-Starter_1235mm.idml` (an InDesign file, one page of 1235 ×
1235 mm, black, with **white** lines). Its pictures (the Locker Room art, the coach badge, the
zone pictures, the blue disc, the logos) are linked files that are not in the IDML: their look
comes from the organiser's own render of the whole mat in the rules v2.3 (page 2; the newer
rules have no picture of the mat), cut out at the frames of the print file, and is therefore
soft. The rules give no sizes and leave several things open; every choice the simulator had to
make is in the second part of the Rules window, "What this simulator assumes", and in the
questions below. This category is for ages 13–15, and many students read English as a second
language: every text on the screen is short and plain — keep it that way.

Everything that is general works as in Fire Rescue and is described above: the blocks and their
saving, the ruler and the enlarged stage, the examples and their codes (one set of codes for all
games), the title row with "Powered by …", the header height. The block palette is the one of
Warehouse Sort (only blocks of real mBlock 5, plus the Gripper shortcuts).

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/locker-room/field.ts` | Every measure of the mat (from the vectors of the print file), the colours, the cubes, the gate, the Team Box and the card, and the vector drawing of the mat the sensors read in tests (`MAT_VECTOR`). **`MARK_ROLES`**: the one table that says which marks are the pickup zones and which the targets |
| `src/simulator/locker-room/robot.ts` | The robot: the mBot2 of Warehouse Sort, part for part; where it starts |
| `src/simulator/locker-room/scenario.ts` | A draw: the Team Colour card (RED/GREEN) and the Zone Assignment card (option 1 – 6, numbered as in the rules §3.2) — 12 draws — the short code ("G5"), the random draw, the default |
| `src/simulator/locker-room/game.ts` | The game and its referee, the timings at the Scan Station, and at its top the open questions L1 – L11, each with the constant behind it |
| `src/simulator/locker-room/play.ts` | Play a program without a screen, on one or on all 12 draws (the tests use it) |
| `src/simulator/locker-room/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/locker-room/` | What only this game shows: `LockerRoomSimulator.tsx` (what the general screen is given), `CardsEditor.tsx` (the Cards panel) with `cards-panel.ts`, `cards-code.ts` (a typed code), `cards-batch.ts` (the lists of "Test on many draws"), `rules.ts` (the Rules window) and `words.ts` (the screen's words) |
| `src/app/simulator/locker-room/page.tsx` | The page: its address, title and description |
| `public/simulator/locker-room/` | The two pictures of the mat: `mat.webp` (2500 px) is shown, `mat-sensor.webp` (1250 px) is what the line sensor reads |

The category has a `simulator` entry in `content/seasons.ts`, so the Simulator page shows it in
the part "Season 2026" (before Warehouse Sort, a mission and not a category), the season page
labels it "Online simulator", its category page has the "Try the … simulator" block, and the
Training page's card names it.

What the general screen got for this game — optional, and the other three games pass none of
it, so their screens are as they were:

- **`restartButton={false}`**: the match controls have **no Restart button**. The rules never
  name a restart — they only void a run when anyone but the referee touches the robot after GO
  (question 19) — and the Rules window says just that. The game itself allows none
  (`restartRules: { maxRestarts: 0 }`).
- **What the referee holds is drawn on the stage** (`World.props`, see below): the Team Box on
  top of the robot (drawn see-through, so that the CyberPi and its LEDs still show), and the
  colour card in front of the claw while the referee holds it, with its name ("GREEN card")
  beside it. A game without props draws nothing more.
- **A zone of another shape** (`ZoneOverlay.outline`): the **Zones** view draws the RED and the
  GREEN warehouse as the turned rectangles they are.
- **What the referee is doing right now** (`ScoreReport.now`): while the robot waits at the Scan
  Station, the status line above the stage says "The referee shows the GREEN card in front of
  the robot." (and the step before and after it) in place of the count of goals, so that a robot
  standing still for 4 s is explained without opening the score sheet or the console.
- The **Console** names the things of this game plainly: "Picked up the GREEN team cube.", "Put
  down the token of zone A on the mat.", "Bumped into the stadium gate." (`bodyName` in
  `src/simulator/ui/format.ts`; the names of the other games are unchanged.)
- As in Warehouse Sort: `stageMargin={TABLE_STRIP}` (the whole 100 mm table strip, the robot can
  leave the mat), `batchRandomLists={false}` (**All 12 draws** and **This draw**),
  `batchSummaryLabel` (the summary names "Step 5: the team colour cube in its circle" and "Step
  7: the RED token", without the colour or the zone of one draw), and `showLastPrint`.
- **`batchTieBreak`**: the rules rank by the better of two runs and say nothing about equal
  points. The test window does not invent a tie-breaker — equal points keep their order — and
  its column **Last step** shows when the last step with a time was done (Steps 1, 2, 3, 5, 6).
  The **Best run** and **Worst run** tiles say "last step at 0:28.0" (`BatchTieBreak.tileWords`),
  not "at 0:28.0": the tokens count at the end, so a plain "at" would read as the moment the
  points were reached. (Warehouse Sort passes no `tileWords` and keeps "at".)

What the engine got for this game (also optional: the three other games get no new field at
all, which `src/simulator/core/engine-referee-props.test.ts` checks; their examples, traces and
sensor readings were also compared before and after the change, once, in a scratch script): a
referee can take a wall off the field (`RefereeCall.removeWalls`:
the gate opens), a referee can hold things or put them on the robot (`Referee.props()`,
`World.props`, `RefereeProp`: nothing collides with them, the ultrasonic sensor does not see
them, the colour sensor at the claw reads one that has a colour), and a zone can have an outline.

The screen's word for one starting arrangement is a **draw** ("Test on many draws", "Random
draw", "Default draw"), and its panel is **Cards**: the Team Colour card (RED/GREEN), the six
zone cards by number (each shows its three colours), and the three zones as they lie on the mat
(C at the top, B, A at the bottom) with a colour each. A colour picked for a zone moves that
token there, and the token that was there takes its place — one sentence says which zone changed
too — so the panel never shows anything that is not one of the six cards. The code is the two
cards as the referee draws them: `G5` = team GREEN, option 5 (BLUE in A, RED in B, GREEN in C),
the default draw (not the first of anything). A code like `G7` or `Y2`, or a number alone, gets
one plain sentence.

### The field (measured from the print file)

All in mm, origin at the top-left corner of the mat, +y down. Measured from the vectors of the
IDML (1 pt = 1235 / 3500.787 mm); `field.test.ts` holds the print file's own numbers.

| What | Measure |
| --- | --- |
| Mat | 1235 × 1235, black (35, 31, 32) |
| White lines | 26.2 wide; the maze x 446.2 – 785.6, y 445.4 – 785.2; the long line on the left x 235.7 – 261.9, y 408.8 – 822.4, with two **yellow** pieces in it (y 507.6 – 566.3 and 665.1 – 723.7); the bottom line from the Locker Room to the Scan Station, centre y 1108.1 |
| Yellow band | 20 wide, gaps in the middle of the top (x 484.5 – 759.3) and the bottom edge (x 483.8 – 749.7) |
| Locker Room | its frame (yellow, 12 wide) included, to the edge of the mat: x 0 – 252.8, y 981.4 – 1235. Inside the frame alone there are only 236.0 mm |
| Scan Station | frame included: x 982.3 – 1235, y 983.0 – 1235 |
| Big circles | RED centre (1107.7, 505.3), r 103.5; GREEN centre (623.6, 933.2), r 104.8 |
| Warehouses at the top (the targets, `MARK_ROLES`) | three rectangles of 104.8 × 62.9: red at (130.8, 118.5) and green at (1102.5, 118.9), both turned 45°; light blue (the BLUE one) x 568.8 – 673.6, y 87.1 – 150.0, not turned. A 50 mm cube fits completely into a turned one only turned with it: straight, a cube of at most 44.4 mm would fit; centred, it may be 17.7° off |
| Pickup zones (`MARK_ROLES`) | in the maze: red square x 600.9 – 642.8, y 485.5 – 527.4 (**41.9 mm**: the 50 mm team cube stands on it centred, straight, over its edges); green square the same x, y 702.3 – 744.2 |
| Zones A, B, C | the part of each picture that shows, 56.0 × 57.7: A (the lowest) y 747.5, B y 582.2, C (the top) y 429.1; x 102.8 (C 105.6) |
| Blue disc (a picture) | centre (618.4, 615.1), r 68.1, between the two squares — no role |
| Gate mark | dotted rectangle x 430.5 – 488.1, y 829.0 – 915.6 |
| Gate (ASSUMPTION) | a wall with that footprint, 60 high, until it opens |
| Cube (MEASURED, from the published STL) | **50 × 50 × 70** (not Warehouse Sort's 40 mm assumption); light |
| Team Box (ASSUMPTION) | 90 × 110 × 80 on top of the chassis; not part of the robot's footprint; no sensor sees it |
| Card (ASSUMPTION) | 60 wide, 100 high, 2 thick, held upright with its face 5 mm beyond the claw tips: the colour sensor at the claw reads it, with the arm down or up |
| Robot | 237 × 130 with its claw open; it starts facing right on the bottom line at (77.9, 1108.1), 7.9 mm from the back and the front of the Locker Room, 61.8 and 61.9 on its sides |
| Table around the mat (ASSUMPTION) | 100 mm on every side, as in Warehouse Sort |

The two small orange squares of the print file (in the top-left corner of the Locker Room and
the top-right corner of the Scan Station) lie **under** the Locker Room picture and the Scan
Station's glow and do not show on the organiser's render; the simulator does not draw them. The
line sensor is set for white lines on black as in Warehouse Sort: white reads as line, the
yellow pieces read as line and as "yellow", everything else (red, green, light blue, the
pictures) as background.

### The referee

| Line | Points | When |
| --- | --- | --- |
| Step 1: leave the Locker Room | +5 | the first moment the **whole** robot is outside the Locker Room (frame included) with the Team Box on it; kept |
| Step 2: reach the Scan Station | +10 | the first moment the whole robot is inside the Scan Station (frame included) with the Team Box on it; kept |
| Step 3: coach approval | +15 | the robot stands still (no wheel turns) completely inside the Scan Station with the Team Box: the referee shows the card of the team colour **0.5 s** later, takes it away at **2.5 s**, and lifts the Team Box at **4.0 s** (`CARD_SHOW_S`, `CARD_AWAY_S`, `BOX_LIFT_S`). If the robot moves before that, the card goes away, the box stays on, and it all starts again at the next stop in the station. The score sheet's line says live what the referee is doing. **The referee does not check that the program read the card**: the simulator cannot see what a program reads, so a robot that only stands there for 4 s gets the +15 too (the rules: "the robot scans the color card"; question 16). The Rules window says so |
| Step 5: deliver the team-colour cube | +20 / −10 | the **first** moment a team cube stands on the mat, released, not touching the robot, completely inside one of the big circles decides it once: the team-colour cube in the circle of that colour +20, anything else −10 — also the cube of the **other** colour in **its own** circle (the rules say only "Wrong color circle"; question 18). Later deliveries change nothing. The card does not have to be read first. (Both team cubes delivered on the same 1/100 s: the team colour's cube is looked at first) |
| Step 6: stadium gate bonus | +5 | with a correct Step 5; the gate is taken off the field at that moment |
| Touching the gate | −10 | the robot touches the closed gate — once per match; a cube pushed against it is not the robot |
| Step 7: each token | +10 / +5 / −10 | at the end, for a token on the mat, not held, not touching the robot: completely inside the warehouse of its colour +10, partly inside +5, otherwise (not on its own warehouse at all) at least partly inside a warehouse of another colour −10. Every warehouse holds a whole 50 mm cube, when the cube stands almost like the warehouse: in the middle it may be turned up to 17.7° off it (`turnRoom` in `game.ts`; the Rules window says "about 17 degrees"), so a token in the turned RED and GREEN ones must be turned with them (the claw holds a cube square to the robot, so the robot puts it down facing along the tree's turned lines). A token that is only partly inside because of its turn gets a line that says so. (On a target too small for a whole cube — none now — +5 would count as done: `cubeFitsInside` in `game.ts`) |

**The closed gate does not keep the robot out of the maze** (question 17): it is a block on the
floor that the robot can drive around (the maze has no walls), and the tokens count whether the
gate is open or not. The latest rules give Step 7 no condition on the gate; their story sorts
the tokens "once the gate is open", and the older v2.3 said "Only then may the robot enter the
maze area".

Highest score: 5 + 10 + 15 + 20 + 5 + 3 × 10 = **85**, and a robot can reach it:
`integration.test.ts` plays a program of real blocks that scores all 85 on the draws G5 and R5
(in 56.5 and 66.1 s). The Rules window works the reachable score out from the marks. The
total is never below 0. The match ends at 150 s, with
"Finished" (the referee's "STOP"), or when the program has ended and the robot stands still —
so **a program must keep running while it waits at the Scan Station**, or the match ends before
the box is lifted. A token in a big circle, or a team cube in a warehouse, counts for nothing.
Not simulated: a voided run, field damage, the two runs of the ranking.

### The examples, as measured

Six examples in `src/simulator/locker-room/samples.ts`, measured by `samples.test.ts` on all 12
draws, on the vector mat and on the picture the browser reads (the same points on both), and
again with the robot moved 5 mm and 1 cm up and down in the Locker Room before Start (the same
points). The three that carry cubes stop once on their way at a white line that crosses it (the
my-block "forward to a white line", at 20 RPM). Every such stop is driven facing up the mat, so
it tells the robot **how far up it is, and no more**: it makes up for a start moved up or down,
not for one that is turned or moved to the left or right (the numbers are below the table). The
team cubes stand on the small squares in the maze and the tokens go into the warehouses at the
top (question 1).

| Id | Level | What it does | Points | Ends at |
| --- | --- | --- | --- | --- |
| `locker-to-station` | starter | drives 98.2 cm and stops inside the Scan Station (the program ends before the box can be lifted) | 15 on all 12 | 5.92 s |
| `locker-follow-line` | starter | follows the white bottom line until a probe sees the station's yellow frame, then 16.4 cm more | 15 on all 12 | 7.01 s |
| `locker-read-card` | starter | stops in the station, waits for the card, shows "Team: red/green" on the screen and the LEDs, waits until the box is lifted | 30 on all 12 | 10.42 s |
| `locker-team-cube` | intermediate | the card, then the cube of the colour it read from its square into the big circle of that colour (the gate opens). GREEN: back along the bottom line, up to the white line at the bottom of the maze (the claw is then around the cube), back down into the circle. RED: up to the short white line right of the maze, on to the cube's height, left to the cube, a half turn, into the circle | 55 on all 12 | RED 24.15 s, GREEN 19.18 s |
| `locker-two-tokens` | intermediate | up "the road" (x 340 mm, not printed) to the white line next to zone A; takes the tokens of zones A and B, reads each one's colour and puts it completely into the warehouse of that colour (into the turned RED and GREEN ones along the white diagonal lines, so the token is turned with them); it never opens the gate, and its text says the tokens count all the same here (question 17) | 25 on all 12 | 26.40 s (RED and BLUE in A and B), 30.16 s (RED and GREEN), 34.26 s (GREEN and BLUE) |
| `locker-whole-mission` | advanced | the card, the team cube, then zones A, B and C into their warehouses | **85 on all 12** (every point there is) | RED 63.69 s, GREEN 58.71 s |

On the default draw G5: 15, 15, 30, 55, 25 and 85 points. The "Try"s, measured too: a shorter
drive in the first starter (97.5 cm still earns the station, 97.4 cm not); the robot moved 1 cm up
or down before the line follower starts (15 on all 12 draws); a 1 s wait in the card starter (15:
the box is not lifted yet); the two ways of the team cube swapped (20 on all 12: a wrong delivery,
−10, the gate stays closed); zone C too in the token example (35 on all 12, 40.78 s — the text
gives the 45.79 cm of zone C, because the zones are not evenly spaced: the same step again from
the two numbers in the blocks, 44.57, misses the token and scores 25); the zones in
the order C, B, A in the advanced one (85 on all 12, but slower on all 12: 64.27 s RED, 62.51 s
GREEN — after every token the robot goes up to the top, so zone A is best taken first). The line
follower's try used to be "wait 5 seconds at the end", which earns the +15 of Step 3 without
reading the card — that taught that Step 3 needs no scan (question 16); reading the card is the
next example.

No example ever pushes a cube, touches the gate or makes a wrong delivery: the closing claw moves a
cube by 0.32 mm at most, to the middle of its fingers. The numbers that follow a white-line stop,
and the heights of the zones, have two decimals: they are measured so that the claw closes within
0.75 mm of the middle of each cube on the drawing and on the picture (the sensor sees a line one
tick of the simulation sooner or later, and the picture's line edges lie about 0.5 mm off the
drawing's).

**A start that is turned, or moved to the left or right, is not made up for** — the three that
carry cubes drive by distance, and the stop at a white line only tells them how far up they are.
Tried in steps of 0.1° and 0.5 mm, on the vector mat and on the picture the browser reads, each
keeps its points on all 12 draws only for a start

| Example | turned by | moved (along the bottom line) by |
| --- | --- | --- |
| `locker-team-cube` | 1.2° to the left … 1.1° to the right | anything that stays inside the Locker Room (7.5 mm each way) |
| `locker-two-tokens` | 0.6° to the left … 0.4° to the right | 4 mm to the left … 3 mm to the right |
| `locker-whole-mission` | 0.2° to the left … 0.3° to the right (on the picture: 0.2°) | 2.5 mm to the left … 3 mm to the right (on the picture: 2.5 mm) |

and one step further at least one draw scores less. The two mats give the same ends but for the
advanced example, which on the picture — what a student's browser plays on — holds one step less
far to the right. The screen turns the robot in steps of 1° and moves it in steps of 5 mm (1 mm
with Shift): turned 1° to the right, the advanced example scores 55 on the RED draws and 75 to 80
on the GREEN ones (on the picture 75 on all six; a browser showed 75 on the default draw); moved
5 mm to the right, 80 on all 12. No text of an example promises otherwise: the note on "forward to
a white line" says "This does not help if it started turned, or too far left or right", and
`samples.test.ts` holds both the numbers (on both mats) and the wording. On a real robot all of
them will drift.

The three starters are open to everyone, the two intermediate ones need a code, the
advanced one is shown to advanced codes only (`content/simulator-codes.ts`).

### Questions for the organiser

Each one is answered in the simulator in the way given here (the list L1 – L11 at the top of
`src/simulator/locker-room/game.ts` names the constant behind each).

The website's own photos of the 2026 competition day (`public/gallery/2026/locker-room/`, shown
on `/season/2026/locker-room`) bear on several of them; they are cited below. We could not tell
from the photos whether they show a field before a match or after one, so they settle nothing on
their own:

1. **Which marks are the pickup zones, and which are the targets? — Decided by the organiser.**
   (L1, `MARK_ROLES` in `field.ts`.) The organiser wrote: "red and green that robot should place
   in the circles should be placed in the squares in center, the warehouses are on the top of
   the map". So the team cubes start on the small red and green squares in the maze, and the
   tokens go to the three rectangles at the top — the "warehouses": RED at the top left, BLUE
   (light blue) in the middle, GREEN at the top right; the blue disc is a picture with no role.
   It agrees with the latest rules ("3 colored target rectangles: RED, GREEN, and BLUE", though
   they say "inside the maze"), with the sizes (the three rectangles are 104.8 × 62.9 mm and hold
   the 50 mm cube; a 41.9 mm square cannot) and with the photo `event-025.webp` (a red cube on
   the small red square early in a match). It was asked because v2.3 said both "RED pickup zone
   (top-left)" and "the cube located in the center zone on the matching RED or GREEN square". The
   table can still be changed in `MARK_ROLES`; `game.test.ts` plays the earlier reading with it.
2. **The two orange squares** in the corners of the Locker Room and the Scan Station: the print
   file hides them under pictures. Are they printed? Is it where the Team Box stands?
3. **The light-blue rectangle** at the top: what is it for? — Answered with question 1: it is the
   BLUE warehouse.
4. **The two yellow pieces** in the long line on the left: do they have a role?
5. **The timings at the Scan Station** (L3): when does the referee show the card, take it away
   and lift the Team Box? The simulator: 0.5 s, 2.5 s and 4.0 s after the robot came to rest.
6. **Must the robot scan the card before it delivers?** The simulator does not require it.
7. **The card** (L4): the rules say "a color cube" and "the card". Where is it held? Does the
   ultrasonic sensor see it? The simulator: a card held just in front of the claw, seen by the
   colour sensor at the claw only. The photo `event-008.webp` shows a green cube standing just in
   front of a robot in the Scan Station — a cube, not a card held up.
8. **Touching the gate** (L7): every touch −10, or once per match? The simulator: once.
9. **A token partly inside a target of another colour** (L8): −10? The simulator says yes.
10. **The cube**: is the published "Inspire + Starter" cube (50 × 50 × 70) the one of this
    category? (Warehouse Sort assumes 40 mm.)
11. **The Team Box**: its size (the simulator: 90 × 110 × 80 on top of the robot, drawn
    orange). Does it count for the robot's size at the start? The photo `event-025.webp` shows a
    light-blue box with a handle on a robot.
12. **"Drives out" and "reaches"** (L2): the whole robot? The simulator says yes. Does the
    yellow frame belong to the zones? Without it the 237 mm robot does not fit inside the Locker
    Room facing straight (236 mm inside the frame). On a real field the Locker Room runs to the
    edge of the mat: could a robot leave it backwards over the edge? (Not in the simulator: its
    100 mm table stops the robot first — the robot is at least 130 mm across.)
13. **The table around the mat** and **the gate's size**: the simulator has a 100 mm table and a
    60 mm high gate on its dotted rectangle. The photos (`event-008.webp`, `event-021.webp`,
    `event-025.webp`) show tables with a raised rim right at the edge of the mat, and the gate as
    a yellow block with an arm, on the dotted rectangle.
14. **Can the total go below 0?** The simulator says no, as in the other games.
15. **The first delivery decides Step 5** (L5), and a token in a big circle or a team cube in a
    warehouse counts for nothing (L6): is that right?
16. **How does the referee know that the robot scanned the card?** (L3.) The rules: "At the Scan
    Station, the robot scans the color card. The referee removes the card. The referee lifts the
    Team Box … +15" and "After scanning, the referee removes the cube and lifts the Team Box"
    (§2.2). The simulator cannot see what a program reads, so its referee lifts the box 4.0 s
    after the robot stopped, read or not: a program that only drives into the station and waits
    gets the +15 (30 points on all 12 draws). The Rules window says this. Must the robot show
    what it read (a screen, the LEDs)? Giving the +15 only when the program read the colour sensor
    while the card was out would be a change of the referee, not made without an answer.
17. **May the robot sort the tokens while the gate is closed, and do they count?** (L11.) The
    latest rules: "Once the gate is open, the robot finishes by sorting the rest of the equipment
    inside the maze" (§1), the gate is "near the entrance to the maze" (§2.4), and "If Step 5 was
    wrong or skipped, the gate stays closed" (Step 6) — but Step 7 has no condition on the gate.
    v2.3, Phase 4: "If correct delivery was made, the referee declares the gate open. Only then
    may the robot enter the maze area." With the decided layout the team cubes stand in the maze,
    so a robot goes in before the gate can open, and the tokens go to the warehouses at the top,
    outside it. The simulator: the tokens count whether the gate is open or not, and the closed
    gate is a block the robot can drive around. The intermediate example "Sort two tokens" never
    opens the gate (its text says so).
18. **The cube of the other colour in its own circle** (L5): the rules say "Wrong color circle:
    −10". Team GREEN puts the RED cube into the RED circle: −10 (the simulator), or "not
    delivered", 0? The simulator gives −10 and the gate stays closed; the Rules window says so.
19. **Restarts.** The rules never name one: they only void a run when "anyone except the referee
    touches the robot or the field after GO" (§8.3). May a team restart a run, and what would it
    cost? The simulator has no Restart button, and the Rules window says "The rules say nothing
    about restarts" — not "There are no restarts", which would be a rule of our own making.
20. **The rules file and the confirmed layout.** The file still says "Inside the maze, there are
    3 colored target rectangles" (§2.6) and "delivers it to the matching color target inside the
    maze" (Step 7), and it does not say where the pickup zones are. The organiser confirmed the
    places by message (question 1). Can the organiser send a corrected file? Until then the
    category page says the confirmed places under the download (the `note` in
    `content/seasons.ts`); take the note away when the file says it itself.
21. **Who draws the two cards?** The rules: "Two random cards are drawn", and the setup steps
    "Draw the Team Color card", "Draw the Zone Assignment card" — by the referee, or by the team?
    The Rules window says "Two cards are drawn" and no more.
22. **How closely is "completely inside" a warehouse judged?** (L1.) The rules: +10 "completely
    inside", half points "if PARTIALLY inside". The simulator measures: every corner of the 50 mm
    token inside the printed 104.8 × 62.9 mm rectangle. That leaves 6.4 mm to each side across
    the warehouse, and a token in its middle may be turned up to 17.7° off the warehouse — so in
    the turned RED and GREEN ones a token that stands straight on the mat gets +5 only. Will a
    referee judge it like that, by eye? The Rules window says it under "What this simulator
    assumes" ("turned almost the same way … about 17 degrees off, not more"), not as a rule.

### What to change, and where

- **The pickup zones and the targets** (question 1, decided): `MARK_ROLES` in `field.ts`, now
  `pickup: { red: 'redSquare', green: 'greenSquare' }` and
  `target: { red: 'redDiamond', green: 'greenDiamond', blue: 'cyanRect' }`. The cubes, the
  referee, the Zones view, the score sheet and the Rules window follow it by themselves (the
  highest reachable score, which targets are turned, and the mark with no role are worked out).
  The examples drive by distance to the marks: `samples.test.ts` fails first and names the
  numbers in `samples.ts` to change. The numbers after a white-line stop are measured (the
  comment at the top of `samples.ts` says how): measure them again when a line, the picture or
  the robot changes.
- **The timings at the Scan Station**: `CARD_SHOW_S`, `CARD_AWAY_S`, `BOX_LIFT_S` in `game.ts`;
  the Rules window takes them from there. The examples wait 2 s after the card is gone — check
  `samples.test.ts`.
- **A rule decided by the organiser**: the constant in `game.ts` (its list at the top says
  which), then the sentence in `src/simulator/ui/locker-room/rules.ts` — its test compares every
  number of the window with the constants. Move a sentence from "What this simulator assumes"
  into the rules part once it is decided.
- **The cube, the gate, the Team Box, the card**: `CUBE_SIZE`, `CUBE_HEIGHT`, `CUBE_MASS`,
  `GATE_HEIGHT`, `TEAM_BOX`, `CARD` in `field.ts`.
- **An example**: as in Fire Chief ("Adding an example" above), with an id that begins with
  `locker-`, in `src/simulator/locker-room/`; then decide its group in
  `content/simulator-codes.ts` and change the same lines in
  `scripts/generate-simulator-codes.mjs`. Do not write the title of an example, or a sentence of
  its description, anywhere else: the guard (`client-guard.test.ts`) fails. Note that the word
  "Starter" is the name of a level of the examples, so the simulator's own files that a browser
  gets cannot say "Capelli Starter" (the page says "Locker Room" and "Capelli").

### Known limits of Locker Room

- **The rules leave much open** (the list above); every choice is in the second part of the
  Rules window.
- **The pictures on the mat are soft**: the print file links them, and the only source is the
  organiser's render in the rules v2.3 (0.49 px per mm). The line sensor reads them from the
  picture in the browser; the tests read the vector drawing, in which a picture is one flat
  colour.
- **The robot is perfect** — no wheel slip, no sensor noise. The intermediate and advanced
  examples drive by distance and will drift on a real robot; their one stop at a white line
  makes up for a start moved up or down, not for one that is turned or moved to the left or
  right — the advanced example loses points from 0.3° or 3 mm ("The examples, as measured").
- **The Team Box hides part of the robot on the stage** (it is drawn see-through on top).
- **No restarts, no voided run**: touching the robot is not simulated, so neither is a run that
  counts 0. The CyberPi buttons work during a match; at the competition nobody may steer the
  robot.
- **The two runs of the ranking** are not simulated: the test window can play all 12 draws.
- **The gate is perfectly smooth** (engine behaviour, as every wall of the simulator): a robot that
  turns right beside it is pushed away along it instead of catching on it (about 15 cm in under a
  second, measured), and a cube put down on top of the gate — carried there with the arm up — is
  moved off it, possibly to the other side, in one step. Nothing goes through it.
- **Cubes do not stack.** A cube put down on top of another cube slides off it, and both move by
  up to about 3 cm in one step (engine behaviour, as in Warehouse Sort).
- **Closing the claw on a turned cube** straightens it (a cube at 45° ends square to the claw):
  engine behaviour, as in Warehouse Sort. The team cubes stand straight on their squares; a
  token for the turned RED or GREEN warehouse must be put down turned with it (45°, give or take
  17.7°), so the robot faces along the tree's turned lines when it lets go.
- **The referee does not check the scan** (question 16) and **the closed gate does not keep the
  robot out of the maze** (question 17): both are said in the Rules window.

---

## The Fire Cadet simulator

The fifth simulator of the site, and the first for another robot: the Makeblock **mTiny**, for the
Season 2027 category **Fire Cadet – Rescue City** (ages 4–7). The robot is the rescue robot of
Fire City. It starts in the **Fire Station** at the bottom of a 7 × 7 map and pushes four rescue
items to their places — the **Water** to the Fire (at the School, the Factory, the House or the
Bakery), the **Cat** to the Safe Zone, the **Injured Person** to the Hospital and the **Emergency
Equipment** back to the Fire Station — round three obstacles, and parks in the Fire Station again
for the return bonus. There are two ways to play, as in the rules: **Junior** (ages 6–7) lays a row
of mTiny coding cards and presses the round GO button; **Mini** (ages 4–5) drives the robot tap by
tap with the four arrow cards of a direction panel. A match lasts 120 seconds. It lives at:

```
https://www.makexlebanon.com/simulator/fire-cadet
```

**Which rules.** The organiser's rules "Fire Cadet – Rescue City" (version 1, a Word file) and the
organiser's answers of 19 November 2026: the robot starts and ends in the Fire Station at the
bottom, the Fire can be at four places, the robot gets two sticks at its front to push an item,
and every item stands on a 4 cm base for now. The **Rules** window tells the rules in short.

The category page now has the rules as a download, as a **beta version** of 9 December 2026
("Rules, scoresheets and other downloads"). That file is a **newer version** of the organiser's
Word file, saved on 20 November 2026, one day after the one this simulator follows. It differs in
these places (question 25):

- it adds the line "The day of the competition the map will be placed on a table
  1350mmx1350mmx500mm (Length x Width x Height).";
- the Cat, the Injured Person and the Emergency Equipment are placed "at a random location on the
  map" (it said "at a rescue location", and "at a location" for the Equipment);
- the robot must push the Equipment "back to one of the two Fire Stations" (it said "back to the
  Fire Station");
- the line "Manual and Automatic divisions are ranked separately." is taken out;
- it has more pictures (small pictures beside the rescue items and the obstacles): the emoji of
  the Fire and of the three obstacles are replaced by pictures ("Fire 🔥 marker" becomes "Fire
  marker").

The newer file says nothing either of the two sticks at the robot's front or of the 4 cm bases,
which the organiser answered on 19 November (question 26). The map is the
organiser's print file "Robo-Ville mTiny National 2027" (1250 mm); the map PDF is not published
(a personal name in its metadata). The picture on the stage is made from it.

**The obstacles: decided by the lead engineer (D1 and D5).** The rules say "If the robot touches
an obstacle: −1 point. If an obstacle is moved, the referee returns it to its original position
while the match timer continues." So in this simulator **as soon as anything touches an obstacle**
— the robot, or an item the robot pushes against it — **the referee lifts it off the map at once**,
and puts it back on its own square, unturned, as soon as nothing is nearer to its base than 5 mm.
**An obstacle costs 1 point the first time it is touched, by the robot or by an item the robot
pushes**: once for each obstacle, whoever touched it, so 3 at most, and the total never goes below
0. The rules also say "The robot must not push an obstacle away to open the road": pushing an item
into an obstacle is the robot pushing it away, so it costs the same point, and the referee says
"The Cat touched the Road Closed sign: -1. On the real map, go round it." So the robot never gets
stuck on an obstacle and is never pushed off the squares by one: it goes on with its row from
where it is, on the squares. (The design had fixed blocks instead, with the robot stuck 7.7 cm off
the squares for the rest of the match after a single hit; that cost a child far more than the 1
point of the rules. With D1 alone an item's touch cost nothing, and a row that pushed items
through the obstacles of maps 4, 5 and 8 scored all 25 points sooner than the way round; D5 gave
the item's touch its point. Question 3 asks the organiser.)

This category is for children of 4 to 7 who mostly cannot read yet, and their teachers. Every
control a child uses is a picture of at least 48 × 48 px, and every sentence on the screen is
short and plain — keep it that way. Many teachers read English as a second language.

**It does not use the general screen.** There are no blocks, no block palette, no Open / Save
of program files, no sensors, no console and no "Test on many". The screen is its own
(`src/simulator/ui/fire-cadet/`); what it shares with the other games is the engine, the stage,
the run loop, the score sheet, the windows and the examples with their codes (one set of codes
for all games: "Member codes for the simulator examples" above).

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/fire-cadet/numbers.ts` | **The one table of numbers**, `FIRE_CADET`: the map, the times of a card, the sizes of the robot, its sticks, the items and the obstacles, the points. Every value says where it comes from (RULE, ORGANISER, MEASURED, SPEC, ASSUMPTION). No other file writes one of these numbers again, not in a sentence either |
| `src/simulator/fire-cadet/field.ts` | The map as measured from the print file: the eight marked places, the four squares of the Water / Equipment Area, the thirteen road squares, the drawn stand-in of the mat (`MAT_VECTOR`) |
| `src/simulator/fire-cadet/scenario.ts` | A **map** (one combination): where the Fire is, where the four items and the three obstacles start; the eight practice maps (`PRACTICE_MAPS`); the short code ("P3", "S-A6-D5-C5-C7-E3-F5-F7"); the rules of an own map and their sentences |
| `src/simulator/fire-cadet/robot.ts` | The mTiny with its two sticks (`MTINY_ROBOT`), and where it starts |
| `src/simulator/fire-cadet/cards.ts` | The two interpreters: a row of cards (Junior) and the direction panel (Mini); the rules of a row; the time of a row |
| `src/simulator/fire-cadet/game.ts` | The game and its referee: the score sheet, the obstacles (D1, D5), every sentence of the referee |
| `src/simulator/fire-cadet/solver.ts` | Finds the shortest row for all 25 points on a map. The own-map editor uses it (it says only "found" and the time, never the row), and the tests prove the practice maps with it |
| `src/simulator/fire-cadet/play.ts` | Play a row without a screen, on one map or on all eight (the tests use it) |
| `src/simulator/fire-cadet/test-helpers.ts` | For the tests only: random own maps, a whole match watched tick by tick |
| `src/simulator/fire-cadet/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above). `samples.ts` writes each row as a plain object: there is no block builder for cards |
| `src/simulator/ui/fire-cadet/` | The screen: `FireCadetSimulator.tsx` (the whole screen), `FireCadetLoader.tsx`, `MatchBar.tsx` (the mode switch, the clock, the points, the speed), `GoButton.tsx` (the round GO / STOP / AGAIN button), `CardRow.tsx` with `card-row.ts` (the row and the card box), `CodingCard.tsx` (our drawings of the cards), `DirectionPanel.tsx`, `MapPicker.tsx`, `MapEditor.tsx` with `map-editor.ts` ("My own map"), `map-code.ts` (codes and what the browser remembers), `ScoreStrip.tsx` (the score in pictures), `Banner.tsx` with `banner.ts` (the one sentence under the map), `PlanningClock.tsx` with `planning-clock.ts`, `RulesWindow.tsx` with `rules.ts`, `paint.ts` (what the stage draws), `pictures.tsx` (the small pictures), `words.ts` (every word of the screen), `fire-cadet.css` |
| `src/app/simulator/fire-cadet/page.tsx` | The page: its address, title and description |
| `public/simulator/fire-cadet/mat.webp` | The picture of the map (2500 px, 2 px per mm). There is no `mat-sensor.webp`: the mTiny has no floor sensor here |

The category has a `simulator` entry in `content/seasons.ts`, so the Simulator page shows it first
in the part "Season 2027", the menu's dropdown has the line "Fire Cadet" in its group "Season 2027", the season
page labels it "Online simulator", its category page has the "Try the Fire Cadet simulator" block,
the homepage's 2027 block has "Try the simulator", and the Training page's card names it. It has
no `menuName` ("Fire Cadet" is short; question 21).

What the shared code got for this game. Every change is behind something the four older games
leave out (an optional field, an optional prop, a parameter with a default), so they run exactly
the lines they ran before. Their examples were played before and after the change, once, in a
scratch script, with the same result byte for byte, and every older test still passes (only the
tests that count the games were changed).

| File | The change |
| --- | --- |
| `src/simulator/core/types.ts`, `core/engine.ts` | **Fixed sticks** (`GripperConfig.fixedSticks`): what stands between the two sticks turns with the robot when it turns. **The referee can take bodies off the field** (`RefereeCall.removeBodies`: a delivered item, a touched obstacle) **and put them back** (`RefereeCall.restoreBodies`: where it stood at the start of the match, unturned, only when nothing is nearer than `RESTORE_CLEARANCE`, 5 mm; else nothing happens and the referee asks again on a later tick). **A game can name its own interpreter** (`Game.createVM`) |
| `src/simulator/core/simulation.ts` | uses `game.createVM` when a game has one |
| `src/simulator/ui/useSimulation.ts` | the two "Nothing will happen …" warnings only for block programs; no sensor picture is loaded when a game has none |
| `src/simulator/ui/render.ts`, `StageCanvas.tsx` | optional **painters**: a game can draw the robot, its items and flat things on the mat itself |
| `src/simulator/ui/TitleBar.tsx` | the prop `robot` ("· mTiny"; "· mBot2" when none is given) |
| `src/simulator/ui/examples-words.ts`, `ExamplesDialog.tsx` | the sentence on how loading works can be given ("Loading one puts its cards in your row and sets its map …") |
| `src/simulator/ui/widgets.tsx` | `Modal` has a third frame, `align: 'full'`: the own-map editor fills a phone's screen |

Their tests: `core/engine-sticks.test.ts`, `core/engine-referee-bodies.test.ts`,
`ui/render-painters.test.ts`, `ui/widgets-modal.test.ts`.

### The field (measured from the print file)

All in mm, origin at the top-left corner of the map, +y down. A square is written with a letter
for its column (A to G) and a number for its row (1 to 7): A1 is the School at the top left, D7
the Fire Station at the bottom.

| What | Measure |
| --- | --- |
| Map | 1250 × 1250, 7 × 7 squares (`MAT`, `GRID_COUNT`) |
| Black lines | 178.000 apart (`GRID_PITCH`), the first one's middle 179.764 from the edge (`GRID_FIRST_LINE`), 7.06 wide |
| A square (a target) | to the middle of the lines; at the edge of the map, to the edge: the first column and row are 179.764 wide, the middle five 178, the last 180.236 |
| Where things stand | on a lattice of 178 mm (one Forward card): x = 90.764 + 178 × column, the same for y. That is the middle of the 25 inner squares and at most 1.12 mm from the middle of an edge square |
| Marked places (a white dashed frame) | School A1, the top Fire Station D1 (no job), Factory G1, House G3, Safe Zone D4, Hospital A5, Bakery G5, the Fire Station D7 (start, finish, and the Equipment's place) |
| Water / Equipment Area | A6, B6, A7, B7 (no dashed frame) |
| Road squares | a drawn road under the middle: C3, D3, E3, B4, D5, F7; within 30 mm of it: C2, E2, C4, B5, F5, G4, E7. The practice maps put their obstacles only there |
| Table around the map (ASSUMPTION) | 100 mm on every side, as in Warehouse Sort and Locker Room |

### The robot and the two sticks

The robot is a box of 114 × 106.5 mm (98 high) that turns around its middle. The organiser
answered: "2 sticks will be added on the left and right to push it in front of the robot". Here
each stick is 30 mm long beyond the front of the body and 8 mm thick, on the left and the right
edge of the front, so the free width between them is 90.5 mm; the robot reaches 87 mm ahead of
its turning point. The real sizes are not decided (question 4).

- **Forward** pushes an item: it rests against the body, between the sticks, its middle 77 mm
  ahead of the turning point.
- **A turn** takes it along: what stands between the sticks turns with the robot (fixed sticks,
  in the engine). With real geometry and no such rule, a 40 mm item does not stay between the
  sticks through quarter turns at any stick length from 20 to 32 mm (at most 7 of 12 sequences of
  turns worked; measured in the design). So the rule is what the organiser's answer asks for, made
  into one rule of the engine.
- **Backward** leaves the item where it is.

Measured: the whole robot fits inside the Fire Station on its start place in all four
directions, with 2.0 mm to spare at the tips of the sticks (4.24 mm looking down); an item
caught from any side ends 77 mm ahead of the turning point; 48 moves end on the start place to
0.001 mm. **What breaks at other sizes** (tell the organiser when the real sizes come):

| Size | Works | Breaks | Why |
| --- | --- | --- | --- |
| Stick length (beyond the front of the body) | 21 to 32 mm | 20 mm and less: the item is not held in a turn. 33 mm and more: the robot does not fit inside one square, so no return bonus and no legal start | the middle of a 40 mm item is 20 mm ahead of the body; 57 + 32 = 89 mm = half a square |
| Item base | up to 59 mm with 30 mm sticks | 60 mm and more: not held in a turn | the base must be less than twice the stick length |
| Item base, if the referee looked only when the robot has stopped | up to 32 mm | 33 mm sticks out of the far side of the target by 1 mm; 40 mm by 8 mm; 50 mm by 18 mm | 57 + base must be at most 89 mm. Counted "at the first moment" (as here), every base works |
| Free width between the sticks | 40 mm and more for a 40 mm item | under the item's width | the item must fit between them |
| Obstacle base | up to 150 mm | 152 mm and more: a robot that turns in the next square touches it | the tips of the sticks sweep a circle of 102 mm |

**Sticks longer than the item** break nothing. A 40 mm obstacle stands between the sticks (90.5 mm
apart), 25.25 mm from each, so an item pushed into it is what touches it, and the referee names
the item (−1, D5). Measured with 30 mm sticks and items of 26 mm (the tips of the sticks get 3.4 mm
past the front of the obstacle, beside it) and 30 mm. Only an obstacle 90 mm wide or more is met by
the tips of longer sticks before the item: the referee then says that the robot touched it, which
is true, and it is the same −1.

`numbers.test.ts` holds the limits of the stick length, the item base and the free width: if real
sizes break one, it says which, and sizes of the "Works" column pass. `game.test.ts` plays sticks
longer than the item. No test holds the obstacle base row (the design measured it).

### The cards and the panel

**Junior: a row of cards.** The row always begins with the yellow start card; the round GO button
starts it, like the button of the Tap Pen. The cards are the ones seen at the organiser's events:

| Card | The robot |
| --- | --- |
| Forward, Backward (blue) | one square ahead or back, without turning: 178 mm in 1.6 s |
| Turn left, Turn right (blue) | a quarter turn on the spot: 1.3 s |
| x2, x3, x4, x5 (yellow) | the one arrow card right before it runs 2, 3, 4 or 5 times in all |

The robot rests 0.4 s between two moves, not after the last one, so "Forward, x3" takes 3 × 1.6 +
2 × 0.4 = 5.6 s. Times are counted in whole ticks of the engine (0.01 s), the way the
interpreter counts them, so the time worked out for a row is exactly the time of the match.
A number card must stand right after an arrow card, and an arrow takes one number card at most:
the row refuses anything else and says why in a few words ("Put an arrow card first.", "One
number card for each arrow.", "A number card comes after an arrow."). Removing an arrow removes
its number card; moving it moves its number card with it. A row holds **70 cards** at most ("The
row is full: 70 cards."): the shortest card is a turn, and a 71st card could never be finished
inside 120 s — 70 turns end at 118.6 s, so a 71st would start at 119.0 s and be cut off by the
clock (worked out from the times, so it changes with them). During a match the row is locked; the
running card has a white ring. The match clock starts when the row starts, and the match ends
when the whole row has run (that time counts), at 120 s or at STOP.

**Mini: the direction panel.** A yellow panel with the four arrow cards: one tap is one whole
move. A tap while the robot moves is kept for after the move — only the newest one — so a child
can tap the next move ahead (and change their mind until it starts). Holding a card down does not
repeat it. The arrow keys do the same. The match ends at 120 s or at STOP. A real pen probably
ignores such a tap or keeps every tap, so the Rules window tells children to wait until the robot
stops on a real pen (question 2).

The programs are plain objects, so a row travels through the examples lock as it is:
`{ "format": "mtiny-cards", "version": 1, "cards": ["forward", "x3", "left"], "field": "P1" }`
(`field` only on an example: loading it sets that map), and `{ "format": "mtiny-panel",
"version": 1 }`. Speeds: Junior 1x, 2x, 4x; Mini 1x only (driving tap by tap at 2x is another
game). There are no restarts, no pause and no countdown: GO is the referee's start, STOP is the
student saying "STOP". The planning stopwatch of Junior (the rules give 120 s to plan) only counts
and says when 2 minutes are over; it locks nothing (question 15).

### The referee

| Line | Points | When |
| --- | --- | --- |
| Water to the Fire | +5 | the first moment the Water's whole base is inside the square with the Fire; the referee then takes it off the field and the points stay |
| Cat to the Safe Zone | +5 | … inside D4 |
| Injured Person to the Hospital | +5 | … inside A5 |
| Equipment to the Fire Station | +5 | … inside D7, the Fire Station at the bottom |
| Robot back in the Fire Station | +5 | when the match ends: the whole robot, sticks included, completely inside D7 — and it was completely outside D7 before |
| Obstacles touched | −1 each | the robot (its body or a stick) or an item the robot pushes touched it (D5); once for each obstacle, whoever touched it, so −3 at most |

The most is 25 = 4 × 5 + 5, and it can be reached on all eight practice maps. The total is never
below 0. The four items can be done in any order. Edge cases, in short:

- **An obstacle touched** (D1, D5): the referee lifts it at the first touch and puts it back on
  its own square once nothing is within 5 mm of its place. Driven into head-on, the robot touches
  it 0.88 s into the card and goes on to the end of the card, on its square line. An item pushed
  against it lifts it too and costs the same point: "The Equipment touched the Road Closed sign:
  -1. On the real map, go round it." Touched again later, by the robot or by an item: no second
  point ("The robot touched the Road Closed sign again. The referee puts it back."; "… too." when
  something else touched it first). The score sheet ("Touched: the Road Closed sign.") and the
  score strip (a red "-1") count an item's touch like the robot's own. An item left on an
  obstacle's place keeps it off the map until the place is free. An obstacle that moved while
  nothing touched it was turned along by the sticks: that counts as the robot's touch.
- **An item in a wrong marked place** brings nothing and costs nothing; it stays on the map. The
  referee says so once ("The Cat is in the Hospital. It belongs in the Safe Zone."), and only when
  the item was moved and has come to rest there — not while it is pushed through a marked place,
  and not for an item that started on one.
- **A delivery** counts 0.35 s into the card that drives the item in (when the robot has driven
  32.4 mm of that card); the item is gone from the next tick and the robot drives on without it. The
  Equipment goes home into D7: the robot must leave, catch it and drive in behind it.
- **The return bonus** needs the robot to have left D7 first: Forward, Backward scores 5;
  turning on the spot scores nothing. It is looked at once, when the match ends: STOP 0.6 s
  before the robot is home gives no bonus. During the match it is never shown as earned, nor added
  to the points: a robot that is home says "The robot is in the Fire Station now. The bonus counts
  when the match ends." (it may still drive out again).
- **Leaving the map** costs nothing: the robot stops with the tips of its sticks 100 mm outside
  (the edge of the table) and the referee says "The robot left the map." once. An item partly off
  the map is in no target; nobody puts it back.
- **The very end**: a delivery on the tick of exactly 120.00 s still counts.
- **Not simulated**: a run the referee stops because somebody touched the robot, the two rounds
  and the ranking. The Rules window says so.

The banner under the map shows the referee's newest sentence for 3 s ("The Cat is in the Safe
Zone. 5 points.", "The robot touched the Fallen Tree: -1. The referee puts it back."), then what to
do next. The score sheet (for the teacher) is titled "Score sheet · Junior" or "Score sheet ·
Mini", because the two are ranked apart.

### The screen, as measured

One column on a phone or a tablet: the map block sticks to the top of the window (with the clock,
the points and the banner), the bar with the round button sticks to the bottom, and the row, its
buttons and the card box scroll between them. On the first screen the title row and the mode
switch stand above the map block and push the row and the box under the bar, so when the screen
opens the page scrolls them away once (only when the work area is not in view, and only down), and
GO brings the row (Junior) or the panel (Mini) into view the same way. The banner under the map is
as wide as the screen, not only as the map, and has three lines at most. In a window under 560 px
high — a phone held sideways — the map block does not stick (it and the bar would cover the whole
window): the page scrolls as one, and every card and arrow can be reached. From 1024 px wide: two
columns, the map on the left, the row and the cards on the right. Measured in Chromium, in a build,
after that first scroll:

| Window | Side of the map | Mat | Room under the banner | Row, buttons and box |
| --- | --- | --- | --- | --- |
| 390 × 844 | 366 px | 316 px | 277 px | 260 px: fits |
| 390 × 664 (a phone with its browser bars shown) | 201 px | 173 px | 262 px | all but the last 8 px of the box |
| 360 × 640 | 200 px | 172 px | 239 px | a short scroll |
| 768 × 1024 | 545 px | 470 px | 262 px | 192 px: fits |

On the classroom screen the map is 399 px at 1024 × 768 (the right column fits with no scroll),
531 px at 1440 × 900 and 711 px at 1920 × 1080. Where the left column is narrow (up to about
1280 × 800) the banner takes the whole line over the map and the clock and the points lie on the
map's top edge, as on a phone; the eight map buttons stand in one line only where the picker itself
is 426 px wide, else in two lines of four (map 8 was cut off at 1024 × 768, 1366 × 768 and 1280 ×
720). The first GO of a visit closes the Map section, so that the score sheet stays in view in the
short column under the map. In Mini the four arrows of the panel are in view under the banner on
the three phones (the line under the panel may need a short scroll). Every control is 48 px or more
(the panel cards are 64 px under 700 px of height, 56 px under 660 px), and on this page the
breadcrumb links Home and Simulator of the shared title row too; the squares of the own-map editor
are 53.4 px at 390 px wide and 49.1 px at 360. A refusal's bubble lets taps through to the buttons
under it. The Rules window's text takes the keyboard when it opens, so the arrow keys, Page Down,
Space and End scroll it. The banner reads a refusal out again when it comes twice. The browser remembers the row, the map, the mode, the speed and which sections are open
(`mbot2-sim:fire-cadet:…`).

### The practice maps

There is **no official list** of field combinations yet (the organiser). So the simulator has
eight **practice maps of this simulator** — never called official on the screen — from the easiest
(P1) to the hardest (P8), and "My own map", where a teacher can place the Fire, the four items and
the three obstacles to copy any combination. "Surprise" gives one of the eight — never the one on
the stage.

| Map | Code | Fire | Water | Cat | Injured Person | Equipment | Road Closed, Fallen Tree, Broken Vehicle | Cards | Moves (turns) | Time | Without the obstacles |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P1 | `S-A6-D5-C5-C7-E3-F5-F7` | School | A6 | D5 | C5 | C7 | E3, F5, F7 | 18 | 27 (5) | 52.1 s | 52.1 s |
| P2 | `B-B6-E5-B4-F7-C2-D3-E2` | Bakery | B6 | E5 | B4 | F7 | C2, D3, E2 | 22 | 29 (7) | 55.5 s | 55.5 s |
| P3 | `H-B7-C5-E3-D6-C2-E2-B4` | House | B7 | C5 | E3 | D6 | C2, E2, B4 | 26 | 36 (10) | 68.6 s | 68.6 s |
| P4 | `S-B7-B3-C3-E6-B5-C4-E7` | School | B7 | B3 | C3 | E6 | B5, C4, E7 | 34 | 42 (12) | 80.0 s | 74.3 s |
| P5 | `F-A7-E6-C3-F2-D5-E3-B4` | Factory | A7 | E6 | C3 | F2 | D5, E3, B4 | 32 | 45 (11) | 86.3 s | 84.6 s |
| P6 | `B-A6-C6-F2-A7-G4-F5-B5` | Bakery | A6 | C6 | F2 | A7 | G4, F5, B5 | 33 | 47 (11) | 90.3 s | 82.9 s |
| P7 | `H-A7-F6-B2-B4-D5-C4-D3` | House | A7 | F6 | B2 | B4 | D5, C4, D3 | 40 | 51 (13) | 97.7 s | 88.6 s |
| P8 | `F-B6-G6-E3-F2-D5-D3-G4` | Factory | B6 | G6 | E3 | F2 | D5, D3, G4 | 41 | 53 (15) | 101.1 s | 92.6 s |

"Cards", "Moves" and "Time" are those of the proof row of each map in `practice.test.ts`: a
shortest row for all 25 points, as the solver finds it (on map 6 the solver itself lays the same 47
moves and 90.3 s in 34 cards; the proof row puts them in 33).
Each map is **proved in the engine** by `practice.test.ts`: its row scores 25 at exactly that time,
the robot stands on a square after every card, the referee never says "wrong place", and no
obstacle is touched. Every obstacle stands on a road square; every Fire place and every Water
square is used twice; on map 6 the Equipment starts in the Water / Equipment Area. On maps 1 to 3
the obstacles stand beside the ways; from map 4 on they stand on the shortest ways, and the proof
rows go round them. ("Without the obstacles" is the time with no obstacle on the map. The row of
that time, played on the real map, pushes items into the obstacles or touches them, and each
obstacle touched costs 1 point (D5): measured, it scores 22 on map 4 (in 74.3 s), 24 on map 5
(84.6 s), 24 on map 6 (82.9 s), 22 on map 7 (88.6 s) and 22 on map 8 (92.6 s), never the 25 of the
proof row; the referee tells the child to go round on the real map, and question 3 asks the
organiser.) In a code the first
letter is the Fire (S School, F Factory, H House, B Bakery), then the squares of the Water, the
Cat, the Injured Person, the Equipment and the three obstacles; capitals, blanks and hyphens do
not matter, and a practice map always gets its short code (`P3`).

Map 8 leaves 18.9 s. If the real card times are slower (all times more than 120 / 101.1, about
1.19 times as long), map 8 falls out of the 120 s first, and `practice.test.ts` says so.

**My own map** keeps these rules at every tap: one thing per square; the Water on one of its four
squares; the Cat, the Injured Person and the Equipment on any other square except their own target
and D7 (a marked place is allowed: the rules put them "at a rescue location"); the three obstacles
on squares without a dashed frame (the editor does not check that the square has a road: grass and
the pond are allowed; question 8); always all four items and all three obstacles.
That allows 71,983,941,120 maps. The editor says, a moment after every tap, whether this simulator
**finds** a row for all 25 points inside 120 s ("found", never "possible": the solver never backs
away from an item). Measured on 3,000 random own maps (seed 2027): 18 have no row; 57 have one
only over 120 s; 2,925 have one inside 120 s (shortest 51.5 s, middle 92.0 s, nine in ten under
107.4 s, longest 120.0 s; 21 to 54 cards, middle 36). Every one of those 2,925 rows scored 25 in
the engine at exactly its time, with the referee of D5 (two of them end at exactly 120.00 s, where
the clock ends the match on the same tick), and so did all 2,912 rows inside 120 s of 3,000 other
random own maps (seed 7). In none of these matches did the robot or an item it pushes touch an
obstacle: the solver never drives into an obstacle's square, and an item between the sticks never
reaches the next square's obstacle (measured, an item never came nearer than 4.6 cm to one, the
robot never nearer than 4.0 cm). So "found" never relies on pushing an item into an obstacle.
`solver.test.ts` plays the first 300 rows of the survey and the rows of 150 of the other maps
again on every run.

### The examples, as measured

Six rows of cards in `src/simulator/fire-cadet/samples.ts`, each made for one practice map (its
`field`: loading it sets that map). `samples.test.ts` plays each on its own map and on all eight,
and checks every number and every claim of its text.

| Id | Level | Title | Map | Row | Cards | Moves | Time | Points on its map |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `cadet-three-forward` | starter | Three cards for the cat | P1 | `F F F` | 3 | 3 | 5.6 s | 5: Cat |
| `cadet-there-and-back` | starter | There and back again | P1 | `F3 B3` | 4 | 6 | 11.6 s | 10: Cat, return |
| `cadet-turn-around` | starter | Turn around with the toolbox | P3 | `F R2 F` | 4 | 4 | 7.0 s | 10: Equipment, return |
| `cadet-two-rescues` | intermediate | Two rescues and home | P1 | `F3 B L F3 B3 L F2` | 11 | 14 | 27.0 s | 15: Cat, Injured Person, return |
| `cadet-round-the-sign` | intermediate | Round the closed road | P5 | `L B R F3 L F B L F3 R F` | 13 | 15 | 28.1 s | 10: Cat, return; the Road Closed sign on D5 is not touched |
| `cadet-all-four` | advanced | All four rescues | P1 | `F3 B L F3 L F R2 F5 B5 B R F3` | 18 | 27 | 52.1 s | 25: all five lines, no obstacle |

(F Forward, B Backward, L Turn left, R Turn right; a digit after a letter is the number card
behind it: `F3 B L` is Forward, x3, Backward, Turn left.) Every row is valid, every match ends by
itself when the row has run, none touches an obstacle on its own map and none gets a "wrong
place" sentence. The "Try"s of the texts, measured too: `F3` in place of `F F F` on map 1, 5
points in 5.6 s; `F L2 F` on map 3, 10 points in 7 s; "there and back" on map 2, 5 points.

**What each one scores on the eight maps** — a row of cards fits one map. (−1) = one obstacle
touched, each time by the robot itself (no example pushes an item into an obstacle on any of the
eight maps): that costs 1 point and nothing more. `samples.test.ts` holds this whole table.

| Example | P1 | P2 | P3 | P4 | P5 | P6 | P7 | P8 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `cadet-three-forward` | **5** | 0 | 0 | 0 | 0 (−1) | 0 | 0 (−1) | 0 (−1) |
| `cadet-there-and-back` | **10** | 5 | 5 | 5 | 4 (−1) | 5 | 4 (−1) | 4 (−1) |
| `cadet-turn-around` | 5 | 5 | **10** | 5 | 5 | 5 | 5 | 5 |
| `cadet-two-rescues` | **15** | 5 | 5 | 4 (−1) | 4 (−1) | 4 (−1) | 4 (−1) | 4 (−1) |
| `cadet-round-the-sign` | 5 | 10 | 5 | 4 (−1) | **10** | 5 | 5 | 5 |
| `cadet-all-four` | **25** | 5 | 5 | 4 (−1) | 4 (−1) | 4 (−1) | 4 (−1) | 4 (−1) |

The three starters teach one idea each (one card is one square; a number card and Backward; an
item turns with the robot), the two intermediate ones put two ideas together, the advanced one is
the whole mission on the easiest map. They use maps 1, 3 and 5 only, so the other maps stay for the
children's own rows. The three starters are open to everyone, the two intermediate ones need a
code, the advanced one is shown to advanced codes only (`content/simulator-codes.ts`).

**A note on the solver.** The own-map editor runs the solver in the browser, and it can work out
a 25-point row for any map — map 1 included, whose shortest row is the advanced example. The screen
shows only "found: N moves, S seconds", never the row, and the proof rows of the practice maps are
in a test file only. Somebody who reads the site's JavaScript could still run it. The lead engineer
decided to keep it (a practice tool).

### What this simulator assumes

The second part of the **Rules** window, "What this simulator assumes", tells what a child or a
teacher can notice (`src/simulator/ui/fire-cadet/rules.ts`; `ASSUMPTIONS_SHOWN` there says which
sentence stands for which assumption, and `rules.test.ts` checks that none is missing and that
every number comes from `numbers.ts`). The whole list, one line each — A are the assumptions the
lead engineer took before the design, N those the design added, D1 and D5 the lead's decisions on
the obstacles. The question to the organiser that would settle each is in brackets.

| # | Assumption |
| --- | --- |
| A1 | One Forward or Backward card moves the robot exactly one square, 17.8 cm; one Turn card turns it 90° on the spot. (Q1) |
| A2 | A move takes 1.6 s, a turn 1.3 s, the rest between two cards 0.4 s. (Q5) |
| A3 | Junior: Forward, Backward, Turn left, Turn right, x2 to x5; the yellow start card is always first and the round button starts the row; a row the robot may not understand cannot be built — the row refuses it and says why. (Q6, Q7) |
| A4 | Mini: the four arrow cards of the yellow panel; one tap is one whole move; no joystick. (Q2) |
| A5 | The items and the obstacles stand on 4 × 4 cm bases; the sticks are 3 cm long and 0.8 cm thick, on the two front corners. (Q4) |
| A6 | A target is its square, to the middle of the black lines (to the edge at the edge of the map); an item counts at the first moment its whole base is inside. (Q10) |
| A7 | Touching an obstacle costs 1 point once for each obstacle, 3 at most, whether the robot or an item it pushes touched it (D5); the robot is not put back to the start. (A7 also said the obstacles are fixed and the robot stays stuck: replaced by D1.) (Q3, Q3a, Q3b, Q3c) |
| A8 | The return bonus: the whole robot, sticks included, completely inside D7 when the match ends, and only if it was completely outside D7 before. (Q11) |
| A9 | The total is never below 0. (Q17) |
| A10 | Junior: the match ends when the row has run (that time is recorded), at 120 s or at STOP. Mini: at 120 s or at STOP. (Q14) |
| A11 | The programming time is a stopwatch that locks nothing. (Q15) |
| A12 | The robot starts on the middle of D7, looking up the map; it may drive over every square (roads, grass and water are pictures). (Q12, Q19) |
| A13 | The Water starts on any of A6, B6, A7, B7; the Fire is a flat sign that nothing bumps into. (Q9, Q13) |
| A14 | Practice maps of this simulator and an own map; never called official. (Q8) |
| A15 | A visitor opens the three starter examples, a member code five, an advanced code all six, as in the other simulators. (Q22) Since 12 December 2026 a student's code from the Team Portal opens the five, and a member code opens nothing. |
| A16 | The Rules window tells the rules of version 1 and links no file; the category page has the newer file of 20 November 2026 as a beta version. (Q20, Q25) |
| A17 | Our own simple drawings, in the colours seen at the organiser's events. (Q23) |
| A18 | For children and teachers, on phones, tablets and classroom screens: a screen of its own with big pictures, few words and 48 px or more for every touch. (Q24) |
| N1 | Everything stands on a lattice of 178 mm (x = 90.764 + 178 × column), at most 1.12 mm from the middle of an edge square. |
| N2 | The robot turns around the middle of its body. |
| N3 | An item between the two sticks goes round with the robot when it turns; Forward pushes it, Backward leaves it. (Q4) |
| N4 | Items and obstacles are 50 mm high, the sticks 5 to 25 mm above the mat, the wheels 40 mm, their track 74 mm. (They change nothing that is measured here.) |
| N5 | A move takes exactly its time, speeding up and braking included; the rest comes only between two moves; x3 is three moves with rests. (Q5) |
| N6 | A delivered item is gone from the next tick. |
| N7 | Mini: a tap during a move is kept for after it, only the newest one. (Q2) |
| N8 | Speeds: Junior 1x, 2x, 4x; Mini 1x only. |
| N9 | A row holds 70 cards at most. (Q6) |
| N10 | The robot and the items can leave the map; they stop at the edge of the table, 100 mm outside; no points lost; an item partly off the map is in no target. (Q16) |
| N11 | No countdown, no pause, no restart; the red STOP button is the student saying "STOP". |
| N12 | My own map: one thing per square; the Water on its four squares; the other items anywhere but their own target and D7; the obstacles on squares without a dashed frame; always three obstacles, one of each kind. (Q8, Q18) |
| N13 | The match time on the score sheet is the time the match ended. |
| N14 | An example is tied to its practice map by the word `field` in its program. |
| N15 | "Surprise" gives one of the eight practice maps, never the one on the stage (a random own map need not be playable). |
| N16 | On a small screen an item or obstacle is drawn at least 22 px across, with its true base under it. |
| N17 | Replaced by D1. (It said: after a hit, the row goes on from where the robot is stuck.) |
| N18 | The own-map editor says whether this simulator finds a row for 25 points inside 120 s; it never shows the row. |
| N19 | Mini and Junior are two interpreters of one game (no sensors, no "if"), chosen by a word in the program. |
| N20 | No sound, no program files (Open, Save), no "Test on many". |
| N21 | The Junior match clock starts at the round button; laying the cards takes no time. (Q14) |
| N22 | The banner shows the referee's newest sentence for 3 s. |
| N23 | Dropped with D1. (It said: a robot pressed against a fixed obstacle cannot turn round it. With D1 nothing fixed is left that a turning robot can be pressed against but the edge of the table, which that rule never covered: measured.) |
| N24 | The referee says that an item is in a wrong marked place only when the item has moved and has come to rest there, or at the end of the match. |
| D1 | As soon as anything touches an obstacle the referee lifts it, and puts it back on its own square, unturned, once nothing is nearer to its base than 5 mm. (D1 also said that only the robot's touch costs a point: replaced by D5.) (Q3) |
| D5 | An item the robot pushes against an obstacle costs 1 point too, like the robot's own touch: once for each obstacle, whoever touched it. The referee adds "On the real map, go round it." (Q3b) |

### Questions for the organiser

Most important first. Each says what the simulator does now.

1. **One card against one square.** A real mTiny drives 18.6 cm for one Forward card on the
   maker's own map blocks of 18.6 cm (verified for Forward; Backward is likely the same). Your Fire
   City map is 125 cm wide with 7 squares of 17.8 cm, so a real robot would probably end about 0.8
   cm further with every move (5.6 cm after 7 moves). Is the map printed at 125 cm at the
   competition? Has a whole run been tried on it? *Now: one card = one square of 17.8 cm (A1).*
2. **Mini: tapping while the robot moves.** What does a real Tap Pen do when a child taps a card
   again while the robot still moves: ignore the tap, or keep every tap and run them in order?
   Only the four arrow cards of the yellow panel, one tap one move, or may Mini also use the
   joystick of the pen? *Now: the four cards; a tap during a move is kept for after it, only the
   last one (A4, N7). Part 2 of the Rules window tells children to wait on a real pen.*
3. **A robot that touches an obstacle.** The rules say −1 when the robot touches an obstacle, that
   the robot "may not push an obstacle away and use the blocked road", and that the referee
   returns a moved obstacle to its place while the clock runs (l.183). Are the obstacles loose or
   fixed to the map? When does the referee put a moved one back: at once, or once the robot has
   gone? What happens to a robot that pushes an obstacle away and drives on along the blocked
   road? And three more:
   (a) **Is the −1 once for each obstacle, or for every touch?** The rules say both "If the robot
   touches an obstacle: −1 point" (l.179-181) and "Each obstacle touched: −1 point" (l.243-245).
   (b) **An item against an obstacle.** We chose −1: if the robot pushes a rescue item into an
   obstacle, that costs 1 point, as if the robot had touched it (once for each obstacle). Is that
   what the referee does? Or is it "pushing an obstacle away to use the blocked road", and the
   referee does more: stops the run, or takes more points? (Without a point for it, a row that
   pushes items through the obstacles of practice maps 4, 5 and 8 scores all 25 points sooner than
   the way round, and with equal points the shorter time ranks higher.)
   (c) **Back to the start?** Your mTiny rules of last season said "Touching a cone makes the team
   lose 1 point and the Judge resets the mTiny to its starting position while the timer is
   running." Does anything like that apply in 2027?
   *Now (D1, D5): as soon as anything touches an obstacle the referee lifts it off the map, and
   puts it back on its own square as soon as nothing is within 5 mm of its place; −1 once for each
   obstacle (a), whether the robot or an item it pushes touched it (b), and then the referee says
   "The Cat touched the Road Closed sign: -1. On the real map, go round it."; the robot is not put
   back to the start (c). So the robot is never stuck and goes on with
   its row, on the squares. While an obstacle is off the map, the robot — or an item it pushes —
   could pass through its square: the simulator takes the point but does not check the blocked
   road, and the Rules window tells children to drive around the obstacles. If real obstacles are
   fixed to the map, a real robot that hits one stays stuck there, and we would change this.*
4. **The real sizes**: the base of the 4 items and of the 3 obstacles, their height, and the two
   sticks (length beyond the front of the robot, thickness, how far apart, how high). *Now: 4 × 4
   cm bases, sticks 3 cm long and 0.8 cm thick on the two front corners (A5).* What works in the
   simulator ("The robot and the two sticks" above): sticks 2.1 to 3.2 cm long; an item base under
   twice the stick length and narrower than the gap between the sticks. Will an item really stay
   between the sticks when the robot turns? Please try it with a real mTiny: the simulator assumes
   it does (N3).
5. **The time of a card.** How long does one move, one turn, and the pause between two cards take
   on a real mTiny? A short video or a stopwatch would do. *Now: 1.6 s, 1.3 s and 0.4 s (A2). With
   these, every practice map can be done inside 120 s; the hardest needs 101.1 s.*
6. **Which cards are allowed in Junior**, and how many of each? Only Forward, Backward, Turn left,
   Turn right and x2 to x5 (as on your tables in 2024-2026), or also Loop, brackets and the other
   cards of the kit? Is there a limit on the number of cards? *Now: those eight cards, at most 70
   in a row (A3, N9).*
7. **How a program is started in 2027, and rows the robot may not understand.** Does the row begin
   with the yellow start card, and is it started with the round Start button of the Tap Pen, as at
   your 2024-2026 events? What does a real mTiny do with a number card right after the start card,
   or with x2 followed by x3? *Now: the yellow start card is always there and the round button
   starts the row; such rows cannot be built here (A3).*
8. **The official field combinations.** Will there be a list, as last season (8 combinations)?
   Where may items and obstacles stand: may the Cat, the Injured Person or the Equipment start on a
   marked place (a House, the School, the top Fire Station), and do the obstacles always stand on
   roads? *Now: 8 practice maps of this simulator, never called official, and "My own map": items
   on any square but their own target and the start square, obstacles on squares without a dashed
   frame — the editor does not check that the square has a road, so grass and the pond are
   allowed, and its refusal says only "An obstacle cannot stand on a marked place." (A14, N12).*
9. **Where the Water starts.** The rules list what a combination shows (l.108-114), and the Water
   is not on that list. Does the Water always start on the same spot? Which one? And may the
   Equipment also start in the Water / Equipment Area, as its name says? *Now: the Water on any of
   the four squares of the area; the Equipment of practice map 6 starts there too (A13).*
10. **When a delivery counts**: at the first moment the base is fully inside the target, or only
    when the robot has stopped? *Now: the first moment (A6). With the simulator's sizes, a 4 cm
    item still sticks out of the far side by 0.8 cm when the robot has stopped in the middle of
    the target, so the answer matters.*
11. **The return bonus**: must the robot have left the Fire Station first? *Now: yes (A8).*
12. **Which way the robot faces at the start**, and does it stand in the middle of the Fire
    Station? The rules say only "fully inside the starting area" (l.49, l.118). *Now: in the
    middle, looking up the map (A12).*
13. **The Fire marker**: is it flat, so that the robot and the items can go over it? *Now: flat;
    nothing bumps into it (A13).*
14. **The Junior match clock.** Does it start when the row starts (tapping the cards with the pen
    not counted)? Does the match end, and is the time recorded, when the robot has run the whole
    row - or only at STOP or after 120 seconds? *Now: it starts with the row and ends when the row
    has been run, and that time is recorded (A10, N21).*
15. **The programming time**: is it enforced at 120 s? *Now: a stopwatch that only tells (A11).*
16. **Leaving the map**: may the robot or an item leave the map, and what happens then? *Now: they
    may; it costs nothing; an item partly off the map is in no target (N10).*
17. **The total**: can it go below 0? *Now: never (A9).*
18. **The obstacles**: always 3, one of each kind? *Now: yes (N12).*
19. **The roads**: may the robot drive over grass, water and buildings? *Now: yes; the roads are
    pictures (A12).*
20. **The rules file and the season page.** Answered: on 9 December 2026 the organiser asked us to
    publish the rules as a beta version. The season's introduction said "missions, fields and
    rules will be revealed soon" until the field map shop opened, then "Their field maps are in
    our field map shop; the rules will follow.", and now says that the beta version of the rules
    is on each category page and that the rules may still change. *Now: the category page has the
    file of 20 November 2026, with the beta mark; the Rules window links no file (A16).*
21. **The name in the menu**: "Fire Cadet", or "Fire Cadet — Rescue City"? *Now: "Fire Cadet".*
22. **The ready-made examples**: is it right that a visitor can open the three starter examples, a
    member code opens five and an advanced code all six, as in the other simulators? *Now: yes
    (A15) — since 12 December 2026 with a student's code from the Team Portal in place of a member
    code.*
23. **Pictures**: may the simulator show the real coding cards, the real robot and the real items
    as pictures, or should it keep its own simple drawings? *Now: our own drawings, in the colours
    seen at your events (A17).*
24. **Who uses it**: do the children use the simulator themselves on phones and tablets, or mostly
    the teachers on a classroom screen? *Now: both; big pictures and few words, 48 px or more for
    every touch (A18).*
25. **Which version should the simulator follow?** The category page has your newer rules file of
    20 November 2026; the simulator follows the version of 19 November ("Which rules" above lists
    how they differ). Should the simulator follow the newer file: the items at a random location,
    the Equipment back to one of the two Fire Stations? *Now: the simulator plays the version of
    19 November (A16).*
26. **What the page should add to the file.** On 19 November you answered that the robot gets two
    sticks at its front to push an item, and that every item stands on a 4 cm base for now. The
    newer file does not say either. Should the category page say it in a note under the file, as
    it does for Fire Fighter and Fire Chief? *Now: no note.*

### What to change, and where

| To change … | Change … |
| --- | --- |
| a size or a time (a card, the robot, the sticks, an item, an obstacle) | its line in `src/simulator/fire-cadet/numbers.ts`, nothing else: the game, the screen and the Rules window read it from there. Then run the tests: `numbers.test.ts` says which limit of "What breaks at other sizes" a size breaks, `practice.test.ts` whether a practice map still fits in 120 s, and `samples.test.ts` which numbers in the texts of the examples changed (they are written by hand: change them in `samples.ts`, and the tables here) |
| a rule the organiser decides | the referee in `game.ts`, then the sentence in `src/simulator/ui/fire-cadet/rules.ts` (move it from "What this simulator assumes" into the rules part once it is decided; `rules.test.ts` checks every number), and the lists here |
| the obstacles, if they turn out to be fixed to the map | not a number: the D1 part of the referee in `game.ts`. Without it the engine's smooth walls would slide a robot that turns while pressed against an obstacle round it (by up to 97 mm, measured in the design); the design's engine rule against that (N23) was dropped with D1 |
| the margin before a lifted obstacle goes back (5 mm) | `RESTORE_CLEARANCE` in `src/simulator/core/engine.ts` (the engine's, for every game that puts a body back; `numbers.ts` and the Rules window read it) |
| a practice map | `PRACTICE_MAPS` in `scenario.ts` and its line in `practice.test.ts` (the row, cards, moves, turns and times: the test proves it in the engine); then the table "What each one scores on the eight maps" in `samples.test.ts` and here |
| an example | `samples.ts` (and `sample-catalog.ts` for a new id, title or level), `samples.test.ts`, the tables here; the id begins with `cadet-`. Then its group in `content/simulator-codes.ts` and the same lines in `scripts/generate-simulator-codes.mjs`. Do not write the title of an example or a sentence of its text anywhere else: the guard (`client-guard.test.ts`) fails |
| who sees which example | `content/simulator-codes.ts` ("Member codes for the simulator examples" above) |
| a word on the screen | `src/simulator/ui/fire-cadet/words.ts` (the Rules window: `rules.ts`). No other screen file holds an English sentence (`screen.test.ts` checks) |
| a picture | `paint.ts` (the stage), `pictures.tsx` (the small pictures), `CodingCard.tsx` (the cards) |
| the text on the cards that lead to it | the `simulator` entry of the category `fire-cadet` in `content/seasons.ts` |

### Known limits of Fire Cadet

- **Nothing was measured on a real mTiny.** The sizes and times are the specification's or
  assumptions (questions 1, 4, 5). One card is one square of 17.8 cm here; a real robot probably
  drives 18.6 cm.
- **The item is carried rigidly.** An item between the sticks turns with the robot exactly; a real
  one would slide towards the stick that leads the turn. A pushed item never slides sideways or
  turns by itself.
- **No friction, no slip, no drift**: 48 moves end on the start place to 0.001 mm.
- **An item that was left behind** (the robot backed away from it) can only be caught again along
  the line it was pushed on: a robot that passes on the next line misses it.
- **The blocked road is not checked** (D1, D5, question 3): while an obstacle is off the map, the
  robot can drive through its square, and a robot that pushes an item against an obstacle lifts it
  and can then push on through. That costs 1 point for each obstacle (D5) and nothing more: on
  practice maps 4, 5 and 8 the rows through the obstacles score 22, 24 and 22 points, in 74.3 s,
  84.6 s and 92.6 s (the proof rows, which go round: 25 in 80.0 s, 86.3 s and 101.1 s). The rules
  forbid using a blocked road: the Rules window says "drive around the obstacles", and the referee
  says "On the real map, go round it." each time an item touches an obstacle. A real referee may do
  more than take 1 point (question 3b). An obstacle goes back only once its place is free: an item
  left on it keeps it off the map.
- **The edge of the table**: a robot or an item that leaves the map stops at the table, 100 mm
  outside, and is then off the squares for the rest of the match. A robot that turns while pressed
  against the table's edge is pushed about 15 mm away from it (the engine's smooth walls, as in the
  four older games). A robot that stands on a square never reaches the edge when it turns.
- **Two items at once**: the engine pushes a chain, and the second item is squeezed aside.
- **The solver** finds rows square by square and never backs away from an item: "found no row"
  means none without leaving an item behind somewhere. It runs in the browser (see "A note on the
  solver" above).
- **Not simulated**: the real Tap Pen and the real cards (the screen's cards and panel stand for
  them), the joystick of the pen, a run stopped because somebody touched the robot, the two rounds
  and the ranking.
- **Not tried with a screen reader** (VoiceOver, NVDA) or on a real phone or Safari: the names and
  live regions were checked in the page, touch in Chromium only.

---

## The Drone simulator

The tenth simulator of the site, and the first that flies: the Season 2027 category **Drone**, open
to all ages, a new category of the season that has no category page yet. A small drone takes off
from the **start pad**, flies through **four windows** standing in one row, makes the **three red
balls** fall from their rail while the three blue ones stay on it, and lands on the **helipad**.
Before each run the student chooses how it is flown: **Manual** — by hand, with the keyboard, or
with two sticks on the screen of a phone or a tablet — or **Coded** — a program of blocks flies it,
and its score is doubled when nobody steers. A manual run scores 150 at most, a coded one 300. A run
lasts 180 seconds. It lives at:

```
https://www.makexlebanon.com/simulator/drone
```

**Which rules.** The organiser's short rules, "Drone Rules" of MakeX Lebanon 2027 ("Open to all
ages | Draft | 27 November 2026"): one mission, flown by hand or with a program, as the team chooses
before each run. Their run time, scoring, penalties and ranking are **"proposed for organizer
review"**: the organiser has not confirmed them, and the note at the top of the **Rules** window
says so. Where the rules leave something open, the simulator had to choose: every choice is in the second
part of the Rules window, "What this simulator assumes" (below, word for word), and the open points
are the questions for the organiser below. The rules file is still not published on the site: it
is not in the organiser's public folder of Season 2027, whose rules were published as a beta
version on 9 December 2026 ("Rules, scoresheets and other downloads"), and the Drone has no
category page, so it has no download (question 9). The Rules window tells the rules in short.

**What the student sees.** The field in 3D, either from the pilot box — the eye of a pilot standing
in it, as in a real run (**Pilot** view) — or from behind the drone (**Chase** view, for practice).
It is drawn by hand on a 2D canvas, without a 3D library. Beside it, always, a small map of the field
from above, with the drone and the way its front points, and a height gauge with the bands of the
four windows. To judge depth: the drone's shadow on the floor and a line down to it, a shadow stripe
under each window, a floor grid, the front guards in orange, and the windows lit amber while the
drone is inside an opening on a pass that can still count, green once they have scored, grey when
they can no longer score. Under the field: the score sheet and the console. The block editor is
beside them on a computer and below them on a phone.

The category is open to all ages, and many of the students and their teachers read English as a
second language: every text on the screen is short and plain, and says nothing more certain than
the simulator knows — keep it that way. What is general works as in the other simulators and is
described above: the blocks and their saving in the browser, the examples and their codes (one set
of codes for all games), the title row with "Powered by …", the header height. The screen itself is
the Drone's own: it uses none of the robot games' stage, control bar or drawing.

### Where it is on the website

The Drone is not one of the categories of Season 2027 in `content/seasons.ts` — the season page, the
homepage and the season's "five ways" still list only its five fire categories — but an entry of
**`missionSimulators`** in the same file, with `season: 2027` (lead decision D6; the entry is marked
"TO CONFIRM WITH THE ORGANISER": it can become a category of the season later). From that entry:

- the **Simulator page** shows its card in the part "Season 2027", after Fire Chief (the missions of
  a season come after its categories): the labels "All ages · Season 2027", the name "Drone
  simulator", its two sentences, and no "About" link — a mission has no category page;
- the card's picture is the **field seen from above**, `public/simulator/drone/mat.webp` (1280 ×
  1280, a lossless WebP), drawn by the simulator's own map, `paintCardPicture` in
  `src/simulator/ui/drone/top-view.ts`. Its words say so: the entry's `matAlt`, "The field of the
  Drone simulator, seen from above", takes the place of "The mat of the … simulator, seen from
  above" — the only card that has one;
- the **menu**'s dropdown has the line "Drone" in its group "Season 2027", which now says "6
  simulators";
- the **Training** page's card names it ("… Fire Chief and Drone (Season 2027) …"), and its sentence
  says "or fly the drone by hand or with blocks";
- the **sitemap** lists `/simulator/drone`.

The season page, the category pages and the homepage do not change. The page,
`src/app/simulator/drone/page.tsx`, is titled "Drone simulator — fly by hand or with blocks"; the
title row of the screen reads "Drone simulator · manual or coded".

The browser remembers (`settings.ts`, under `mbot2-sim:drone:settings`) the kind of run, the camera,
the speed of a coded run and which of the two sections is open; the blocks are kept under
`mbot2-sim:drone:workspace`. The score sheet is open or closed as the student left it. Until the
student opens or closes it, no choice is saved for it (`null`) and the layout decides, once, when the
screen opens: open on a computer's layout (64rem and wider), closed on a phone's, so that in a coded
run the blocks come sooner (lead decision B3).

### How the game is put together

The game, `src/simulator/drone/`, and its screen, `src/simulator/ui/drone/`:

| File | What is in it |
| --- | --- |
| `src/simulator/drone/numbers.ts` | **The one table** of numbers, `DRONE`: the field (from the rules' figures), the drone, the flight, take-off and landing, the follower of the blocks, the air rule of the balls, the points. Each value says where it comes from: RULES, PROPOSED (the rules' proposed scoring) or ASSUMPTION (the simulator's choice). The game, the Rules window and the screen's words take their numbers from it. Two other places write some of them out: the blocks' hover texts and default values (`src/simulator/blocks/catalog.ts`, `blocks/fr.ts`), which `numbers.test.ts` checks against the table, and the examples' descriptions and notes (`samples.ts`), whose descriptions `samples.test.ts` checks (the notes on the blocks are not checked) |
| `src/simulator/drone/field.ts` | The field worked out from the table: `WINDOWS`, `BALLS`, `OBSTACLES` (25 boxes: per window its bottom bar, top bar and two sides, then the rail's strip and two legs, then the six holders), `START_POSE` |
| `src/simulator/drone/flight.ts` | The flight model: the sticks, the wanted velocity, take-off and landing, the collisions with the boxes and the net, the balls, and the follower of the blocks' moves |
| `src/simulator/drone/io.ts` | The drone's robot for the shared interpreter (`createDroneIO`): what each drone block asks of the drone, and what the drone says about a block it cannot do (`IO_WORDS`) |
| `src/simulator/drone/referee.ts` | The referee: what scores and when, the lines of the score sheet, and every sentence it says (`REFEREE_WORDS`) |
| `src/simulator/drone/sim.ts` | One run (`createDroneSim`): its kind, its clock, the program, the pilot's actions, the referee, and what the screen is told |
| `src/simulator/drone/play.ts` | Play a run without a screen: `playProgram` (a coded run) and `playPilot` (a manual run flown by a function); the tests use them |
| `src/simulator/drone/test-helpers.ts` | `waypointPilot`: flies a manual run as a careful pilot with the keys would, so that whole manual runs are measured, not guessed |
| `src/simulator/drone/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/drone/` | The screen: `DroneSimulator.tsx` and `DroneLoader.tsx`; `DroneStage.tsx` and `view3d.ts` (the 3D view); `top-view.ts` (the small map, and the card's picture); `HeightGauge.tsx` and `gauge.ts`; `RunBar.tsx` and `run-state.ts` (the switches and the run's buttons); `Sticks.tsx` and `sticks.ts` (the two on-screen sticks); `keys.ts` (the keyboard); `useDroneSim.ts` (the frame loop); `banner.ts`; `settings.ts`; `blank-program.ts`; `rules.ts` and `RulesWindow.tsx` (the Rules window); `words.ts` (every word of the screen); `drone.css` |
| `src/app/simulator/drone/page.tsx` | The page: its address, title and description |
| `public/simulator/drone/mat.webp` | The card's picture: the field seen from above |

Its tests: `numbers.test.ts`, `field.test.ts`, `flight.test.ts`, `io.test.ts`, `referee.test.ts`,
`sim.test.ts`, `integration.test.ts` and `samples.test.ts` in `src/simulator/drone/`; `banner`,
`gauge`, `keys`, `rules`, `run-state`, `screen`, `settings`, `sticks`, `top-view`, `view3d` and
`words` (each `.test.ts`) in `src/simulator/ui/drone/`; and `src/simulator/vm/drone-blocks.test.ts`
for the blocks.

**One tick of 0.01 s** (`sim.ts`), the same in a manual and in a coded run, in this order:

1. the pilot's actions (Take off, Land, Stop, Restart, Finished) have already been applied, at once,
   between ticks; the sticks given since the last tick count from this one;
2. in a coded run whose program still flies, the interpreter takes its turn: the drone blocks call
   the drone's robot, which sets the command and the speed, or starts a take-off or a landing;
3. the wanted velocity comes from the sticks (the pilot) or from the command (the program);
4. the flight model moves the drone; then the command is checked (a give-up is said in the console,
   with the block that gave the command);
5. the clock counts the tick;
6. each new contact becomes a console line ("Bumped into the frame of window 2."); then the referee
   watches, and what it says goes to the banner and the console;
7. the end: the landing scored in this tick, or the 180 s are over. The drone stays where it is.

Nothing is random but the program's own `random()`, which is seeded: two runs with the same inputs
are the same, tick for tick.

What the shared code got for this game. Every change is behind something the other games leave
out — a category, blocks and a palette of their own, an optional member of the robot
(`RobotIO.drone`), a start hat that no other program has — so the other games run exactly the lines
they ran before. Every example of the other games but Logistique intelligente was played on its
draws, tick by tick, before and after the change: the six fingerprints (Fire Rescue Senior, Fire
Chief and Warehouse Sort together; Locker Room; Fire Cadet; Fire Rescue Junior; Fire Fighter; Tri
d’entrepôt) are the same as on `main`. The fingerprints are older than Logistique intelligente: its
examples are played by its own `samples.test.ts`, which still passes. Every older test still passes
(only the tests that count the games, the blocks and the palettes, and the Warehouse Sort test that
lists the missions of the Simulator page, were changed).

| File | The change |
| --- | --- |
| `src/simulator/blocks/catalog.ts` | The category **Drone** — the first of the catalog, as a device's blocks come first — and its eight blocks, `drone_…` |
| `src/simulator/blocks/palettes.ts` | The palette `'drone'`: Drone, then Control, Operators, Variables and My Blocks — no Events, Sensing, CyberPi or Chassis. Three Control blocks get hover texts of their own: a drone in the air hovers while a script waits and after "stop all", and its game is a run, not a match |
| `src/simulator/blocks/fr.ts` | The French of the eight blocks (a shared test asks every block for its French; the page itself is English) |
| `src/simulator/core/io.ts` | `DroneIO` and `DroneDirection`, and the optional `RobotIO.drone`: only the drone's robot has it |
| `src/simulator/vm/handlers.ts`, `vm/index.ts`, `vm/builder.ts` | What the eight blocks do, through `RobotIO.drone` — on a robot without one, each drone block says once "This block is for the drone. This robot cannot fly, so here the block does nothing." and the next block runs; the hat "when the run starts" starts a script as "when CyberPi starts up" does; the builder's helpers, with which the examples and the tests are written |
| `src/simulator/ui/text/fr-console.tsx` | That sentence in French, for a drone program opened on a French page |
| `src/simulator/members/all-examples.ts`, `ui/member-unlock.ts` | The game `'drone'` behind the examples lock (`members/unlock.ts` and `app/api/simulator/unlock/route.ts`: their comments) |
| `content/simulator-codes.ts` (its head), `scripts/generate-simulator-codes.mjs` | The Drone's six ids on lists 1 and 2, and "all nine games" in their texts |

### The field (from the rules' figures)

In cm; x to the right, y away from the pilot, z up; the origin is the front-left inside corner of the
net, on the floor (`numbers.ts`, checked by `field.test.ts`).

| What | Where, and how big | From |
| --- | --- | --- |
| Net (the flight zone) | 600 × 400, 250 high ("at least 250 cm high": taken as 250) | the rules; closed on all six sides: the simulator (question 1) |
| Pilot box | 300 × 100, x 150 – 450, y −200 to −100: in the middle, 100 in front of the net | the rules |
| The eye of the Pilot view | the middle of the pilot box, (300, −150), 150 above the floor | the simulator |
| Start pad S | 50 × 50, its middle at (110, 100) | the rules' figure |
| Helipad H | 70 × 70, its middle at (250, 100) | the rules' figure |
| The row of windows | y 250: 250 from the front net | the rules |
| Window 1 | its middle at x 110; opening 80 × 80; bottom edge 25, top edge 105; 10 points | the rules |
| Window 2 | x 230; 70 × 70; 55 to 125; 15 points | the rules |
| Window 3 | x 350; 60 × 60; 85 to 145; 20 points | the rules |
| Window 4 | x 470; 50 × 50; 115 to 165; 25 points | the rules |
| Ball rail | y 150, from x 335 to x 515: 100 in front of windows 3 and 4 | the rules' figure |
| Holders | six, at x 350, 380, 410, 440, 470 and 500 (30 apart), their tops 95 above the floor | the rules |
| Balls | 7 across; red, blue, red, blue, red, blue from left to right as the pilot sees them | the rules (the same order in every run) |

What the simulator adds, with sizes of its own (ASSUMPTION in `numbers.ts`): the frames are foam bars
**6.5** across, square, and the two sides of a frame run down to the floor (they are its legs); the
rail is a strip **4** thick on two legs 4 wide; a holder is 4 × 4 and 6 high (the strip's top at 89);
a ball sits in the mouth of its holder, its middle **3** above the holder's top (at 98; its top at
101.5). The drone is an upright cylinder 18 across and 5 high; the rules' box, 22 × 22 × 10 with the
propeller guards, is only shown in the Rules window.

### Flying it: keys, sticks and blocks

**The keys** (`src/simulator/ui/drone/keys.ts`), mode 2. They are read by where the key is
(`event.code`), not by the letter on it, so the same keys fly on a French (Z Q S D) or an Arabic
keyboard:

| Key | What it does |
| --- | --- |
| W / S | up / down |
| A / D | turn left / right |
| ↑ / ↓ / ← / → | forward / back / left / right, seen from the drone: forward is where its orange front points |
| Shift, held | slow: a key gives 25 % of a full stick instead of 60 % |
| T | take off |
| L | land |
| Esc | Stop |

A held flight key gives 60 % of a full stick; a forward or back key together with a sideways one
flies the diagonal no faster than one key flies straight. The keys fly only while the run runs —
before Go, a flight key or T only says to press Go first — and only when they are aimed at the page
or at the flight part of the screen: not at the menu, the title row or the program column, where the
blocks have the keys (the screen says so). While the run runs, Space, Enter and the paging keys
aimed at the page or at the flight area do nothing (they would press Finished or scroll the field
away); Esc also lets go of the flight keys still held, and leaving the window lets go of every key.

**The sticks.** On a device with a touch screen (`any-pointer: coarse`), a run flown by hand has two
sticks on the screen (`Sticks.tsx`), mode 2 as on the remote of a real drone: the left stick climbs
and sinks (up and down) and turns (across), the right stick flies forward and back (up and down) and
sideways (across). A coded run shows them only after a takeover. A knob nearer the middle than 10 %
gives nothing; past that, a stick at s gives s × (0.4 + 0.6 |s|): half a
stick gives 35 %, a full stick 100 %. Take off and Land are the run's buttons.

Measured (`flight.test.ts`): with a full stick forward the drone reaches 100 cm/s in 0.50 s;
released, it stops in 0.50 s within 24.5 cm. With a key (60 %) it stops within 8.7 cm, with Shift
(25 %) within 1.44 cm. Full throttle climbs at 60 cm/s (reached in 0.40 s); a full turn stick turns
90 degrees per second and, released, stops within 6.3 degrees. Released sticks hold the drone exactly
where it stops: there is no wind and no drift.

**Take-off and landing.** Take off (T, the Take off button, or the block) spins the motors for
0.50 s on the ground, then climbs straight up to 80 cm above the floor — from the top of a frame or
of the rail at least 20 cm higher — and hovers. From the start pad the take-off points come at
**0.62 s** (the drone is 1 cm up), and it hovers at 79.5 cm after **2.70 s**; the wait of a take off
block ends after its hover of 0.3 s, at **2.99 s** (the tick in which the drone arrives counts as the
first of the hover). Under the bottom bar of window 1 a take-off gives up at 2.19 s, 13.5 cm up, and
the drone hovers there. Land goes straight down at 40 cm/s and stops the motors when
the drone rests on the floor, a frame or the rail: from 50 cm in 1.38 s, from 80 cm in 2.13 s.

**The blocks.** The category Drone comes first in the palette, then Control, Operators, Variables and
My Blocks:

| Block | What it does |
| --- | --- |
| when the run starts | The hat: the blocks below run at Go, and again from the first block after a restart |
| take off | Starts the motors and climbs to 80 cm (from a frame or the rail: at least 20 cm higher); the next block waits until the drone hovers |
| land | Straight down; the next block waits until the motors have stopped |
| fly [forward / back / left / right / up / down] N cm | A straight line, seen from the drone, then a hover (50 by default) |
| turn [left / right] N ° | On the spot, at 60 degrees per second, then a hover (90 by default) |
| set speed to N cm/s | How fast the fly blocks go from now on: 10 to 100 cm/s (50 at Go and after a restart), up and down at most 60 |
| height (cm) | How high the bottom of the drone is above the floor (0 when it stands on the floor) |
| flying? | True while the motors run |

**The follower.** A fly or a turn block gives the drone a target: it flies there, speeding up and
then braking to stop on it, and hovers 0.3 s before the next block starts. Each move starts from the
target of the one before, so small errors never add up. Measured at 50 cm/s, from the command to the
end of its hover (`flight.test.ts`): forward 100 cm in **2.87 s**, forward 200 cm in **4.87 s**, up
25 cm in **1.40 s**, a turn of 90° in **2.34 s**, a turn of 270° in **5.34 s**. In a program each
block costs one tick more: the next block starts in the next tick.

**Giving up** (lead decision D4). A move, a turn, a take-off or a landing that gets no closer for 1 s
gives up, and the program goes on with its next block from where the drone is; the console says "The
drone could not get there: something is in the way. The next block starts from where the drone is."
A fly into a frame gives up 2.07 s after its command. A fly aimed beyond the net gives up 0.99 to
1.38 s after the drone first touches the net, instead of sliding along it: turned 60° to the left
over the start pad, a fly forward 400 reaches the net after 2.46 s and gives up 1.14 s later, 27.0 cm
further along it.

What the drone says about a block it cannot do goes to the console, with that block: "The drone is
on the ground: take off first. This block was skipped.", "The drone is taking off or landing: this
block was skipped.", "The motors are already running: take off does nothing.", and a speed outside 10
to 100 cm/s is flown at 10 or 100 (and said). A program opened from another game may hold mBot2
blocks: on the drone they do nothing, and the console says so once.

### The referee

The referee (`src/simulator/drone/referee.ts`) watches every tick and scores as the rules propose:

| What | Points | When it scores |
| --- | --- | --- |
| Take-off from the start pad | 10 | the first time the drone lifts off the start pad after Go (not again after a restart) |
| Windows 1, 2, 3 and 4 | 10, 15, 20 and 25 | the whole drone has passed through the opening while flying, either way; each window once, in the order 1 to 4 |
| Each red ball fallen | 10 | counted at the end of the run (a fallen ball never comes back) |
| Landing on the helipad | 20 | on the floor, motors stopped, the whole round body inside the 70 × 70 square. The run ends there |
| Bonus | 20 | at the end: the four windows, the three red balls down, no blue ball down, and the landing |
| Each blue ball fallen | −10 | counted at the end |
| Each restart | −5 | |

**Windows.** The four frames stand in one row, and their thickness, 6.5 cm, is a band across the
field. A pass is a visit to that band that leaves it on the other side. It counts when, on every tick
of the visit, the motors ran and the slice of the drone inside the frame's thickness was inside the
opening. Touching the frame costs nothing (the flight model keeps the drone out of the bars). A window
scores once ("Window 1 passed again: each window scores once."), and only in the order 1 to 4: a
skipped window cannot score once a later one has scored ("… a skipped window cannot score any more"),
and the field greys it. Flying past, over or under a window scores nothing, and the drone may try
again; a visit that comes back out on the side it came from is no pass. A crossing near a window
that can still score, but not through its opening (over it, beside it, or with the motors stopped),
is said: "Window 2 does not count: the whole drone must pass through the opening while flying."

**Landing elsewhere.** A landing beside the helipad, anywhere else on the floor, or on a frame or the
rail scores nothing; the drone stays there with its motors stopped, and the pilot takes off again or
restarts. While a coded run is still doubled these sentences leave out "Take off again": a take-off
by the team would end the doubling.

**Balls.** A ball falls when the drone touches it, or from the air of the propellers: the middle of
the drone within 12 cm of the ball's, seen from above, and its bottom 0 to 25 cm above the ball's
top, for 0.3 s without a break (an invented rule: question 2). A fallen ball stays down for the rest
of the run, also after a restart.

**Restarts.** Only when the drone is not flying: it goes back to the start pad, 5 points off, and the
clock keeps running; points and fallen balls stay, and a coded run's program starts again from its
first block.

**The doubling.** A coded run in which nobody steered is doubled, to 300 at most. It is lost only by
a takeover — a flight key, or a take-off by the team (T while the drone is on the ground); the
sticks are not on the screen while the program flies the drone — which stops the program for good:
the run goes on as a manual run. Land, Stop, Restart and Finished never cost it, nor does a T pressed
while the program flies the drone (it does nothing). A Land pressed by the team is never steering: if
it brings the drone down on the helipad, the landing scores and the run stays doubled, although the
rules allow Land and Stop in a coded run only "for safety" (question 4). A run never scores below 0;
the doubling comes after that, and when the lines above make less than 0 the sheet's last line says
so ("The lines above make −30; a run score is never below 0, so 0 counts twice.").

**The end.** A run ends when the landing scores, when the 180 s are over, or when the student presses
Finished. When the program of a coded run ends and the drone is still in the air, or on the ground
somewhere else, the run goes on, and the referee and the banner say so ("Your program has ended. The
run goes on until a landing on the helipad scores, the time is up or you press Finished."). The
run's time is the landing's, or 3:00 for a run that does not end on the helipad (the rules'
ranking).

**The score sheet** lists, in this order: Take-off from the start pad; Window 1 to Window 4; Red balls
fallen (10 each); Landing on the helipad; Bonus: all three missions complete. Then, under
"Penalties" ("Penalties and doubling" in a coded run): Blue balls fallen (−10 each), Restarts (−5
each) and, in a coded run, "Coded run, nobody steered: total × 2".

**The rules' two worked examples** are played as whole runs (`integration.test.ts`):

- **Example 1, manual, 80 of 150.** Take off; forward through window 1, back through window 2,
  forward through window 3; land behind window 3, restart, take off; over the rail, where two red
  balls and one blue ball fall; land on the helipad: 10 + 10 + 15 + 20 + 20 − 10 + 20 − 5 = 80.
  Flown by the waypoint pilot of the tests at the speed of the keys, it lands at **43.72 s**, with
  windows 1, 2 and 3 at 5.56, 11.35 and 17.56 s. Without its three hovers over the balls it still
  scores 80.
- **Example 2, coded, 110 of 300.** The blocks take off, fly forward 200, fly right 120, fly back
  200, fly right 20, land — the example `drone-two-windows`: take-off 10, windows 1 and 2 (25) and
  the landing (20) make 55, doubled **110**. It lands at **19.44 s**, with windows 1 and 2 at 6.36
  and 12.52 s.

### The examples, as measured

Six example programs. They are coded runs, so their points are doubled. `samples.test.ts` plays each
as a whole run with `playProgram(program, { finishAfterProgram: 1 })`: the run ends when the landing
scores, or 1 s after the program has ended, with Finished. None of them bumps into anything, gives up
or writes a warning. Their descriptions write the times as the clock shows them, the hundredths cut
off ("in 18.5 seconds").

| id | level | title | points | time |
| --- | --- | --- | --- | --- |
| `drone-first-hop` | starter | First hop off the start pad | 20 | Finished at 12.97 s (it lands back on the start pad at 11.96 s: no landing points) |
| `drone-hop-helipad` | starter | Hop over to the helipad | 60 | landed at 8.80 s |
| `drone-window-one` | starter | Through window 1 and back | 80 | landed at 18.56 s (window 1 at 6.36 s; the way back scores nothing) |
| `drone-two-windows` | intermediate | Two windows and a landing | 110 | landed at 19.44 s (windows at 6.36 and 12.52 s) |
| `drone-red-hover` | intermediate | Hover over each red ball | 120 | landed at 34.00 s (the red balls at 11.46, 17.30 and 23.14 s) |
| `drone-every-window` | advanced | Every window, every red ball | 300 | landed at 42.27 s (windows at 4.86, 10.40, 16.25 and 22.10 s; the red balls at 25.70, 30.24 and 34.82 s) |

As in every game, the three starter examples are open to everyone, the two intermediate ones are for
members, and the advanced one is for advanced codes only (see "Member codes" above).

### What this simulator assumes

The second part of the Rules window, word for word (`DRONE_ASSUMPTIONS` in
`src/simulator/ui/drone/rules.ts`; every number in it is written from `numbers.ts`, and
`rules.test.ts` checks each one). Its note: "The rules leave these open, or a simulator has to fix
them. They are not rules."

**The net and the field**

- The net is closed on all six sides, roof and floor included: the drone cannot leave it, so that end
  of a run never happens here.
- The frames are foam bars 6.5 cm thick; their sides stand on the floor. The ball rail is a bar 4 cm
  thick on two legs.
- The balls stand red, blue, red, blue, red, blue in every run.

**The drone**

- The drone is a round shape 18 cm across and 5 cm high; its front guards are orange. It never
  crashes or tips over.
- It flies at most 100 cm/s forwards, backwards and sideways, 60 cm/s up or down, and turns 90
  degrees per second.
- A flight key gives 60% of that, and two keys at once no more; with Shift 25%. The two sticks give up
  to 100%.
- Take off: the motors spin for 0.5 s, then it climbs to 80 cm above the floor. From the top of a
  frame or the rail it climbs at least 20 cm.
- Land: it goes straight down at 40 cm/s and stops its motors when it rests on the floor, a frame or
  the rail.
- There is no wind and no drift: the drone holds its place exactly when nobody moves it.

**Windows**

- A window scores when every part of the drone crosses the frame inside the opening while its motors
  run. Touching the frame on the way costs nothing.
- Passing a window again scores nothing. Flying past, over or under a window scores nothing; the
  drone may try again.

**Balls**

- A ball falls when the drone touches it.
- It also falls from the air of the propellers: the middle of the drone within 12 cm of it, its
  bottom 0 to 25 cm above it, for 0.3 s.
- A fallen ball stays down for the rest of the run, also after a restart.

**Landing**

- A landing scores when the drone stands on the floor with its motors stopped and its whole round
  shape inside the helipad square.
- A drone that lands on a frame or on the rail stays there with its motors stopped: no landing
  points. Take off again (in a coded run that ends the doubling), or restart.
- A drone on the floor with its motors running has not landed: press Land.

**The run**

- Take-off scores 10 the first time the drone lifts off the start pad after Go.
- Restart works only when the drone is not flying. In a coded run that is still doubled, the program
  starts again from its first block.
- A restart is instant here; on the field, walking into the net and back takes time from the clock.
- When the program of a coded run ends, the run goes on until a landing on the helipad scores, the
  time is up or you press Finished.
- In a coded run, a flight key, or T on the ground, stops the program. The run then goes on as a
  manual run and is not doubled.
- Land, Stop and Restart keep the doubling; T while the drone flies does nothing. On a touch screen
  the sticks show only when you fly by hand.
- In a coded run, a Land you press is never steering: if the drone then lands on the helipad, the
  landing scores and the run stays doubled.
- Stop stops the program: a take-off ends at its height, a flying drone hovers, a landing goes on.
  Stop does not end the run; Finished ends it.
- When the 3 minutes are over the run ends at once, wherever the drone is.
- A manual run plays at normal speed. A coded run may also play 2 or 4 times faster; the clock goes
  faster too.

**The view**

- The pilot view is the eye of a pilot in the middle of the pilot box, 150 cm above the floor.
- The chase view, behind the drone, is for practice: in a real manual run the pilot must see the
  drone directly.
- The small map shows the field from above, with the drone and the way its front points.
- A window turns amber while the whole flying drone is inside its opening, green once it has scored,
  grey when it can no longer score.
- The gauge at the left edge shows the height of the drone in cm, beside the openings of windows 1 to
  4 and the line of the balls.

**Not in this simulator**

- Batteries, the minute to get ready, the check of the drone, safety glasses and the people in the
  pilot box.
- The second run and the ranking between teams: each run here is one run.
- The referee stopping a run for safety, and a window or the rail that falls and is put back: here
  the frames and the rail never move.

### Questions for the organiser

Nine questions: eight about the game, each with what the simulator does until it is answered (its
default; the name in brackets is where the default lives), and one about the rules file.

1. **Is the roof of the net closed?** (`NET`, `flight.ts`) Default: the net is closed on all six
   sides; "the drone leaves the net" cannot happen.
2. **Can the air of the propellers make a ball fall, and how close must the drone be?**
   (`WASH_RADIUS`, `WASH_HEIGHT`, `WASH_DWELL`) Default: yes, when the middle of the drone stays
   within 12 cm of the ball, its bottom 0 to 25 cm above it, for 0.3 s.
3. **A landing on a window frame or on the rail?** (`flight.ts`, `referee.ts`) Default: no landing
   points; the drone stays there with its motors stopped; the pilot takes off again or restarts.
4. **What exactly costs the doubling of a coded run?** (`sim.ts`) Default: any stick or flight key
   used by a team member, and a take-off by the team (T while the drone is on the ground); Land,
   Stop, Restart and Finished never, nor a T pressed while the program flies the drone (it does
   nothing). A Land by the team that brings the drone down on the helipad scores the landing, and the
   run stays doubled. The rules allow Land and Stop in a coded run "for safety": may a team's Land
   earn the landing points?
5. **Take-off points after a restart?** (`referee.ts`) Default: 10 once per run, the first time the
   drone lifts off the start pad after Go.
6. **When is a landing "on the helipad"?** (`HELIPAD`, `DRONE_RADIUS`) Default: the drone stands on
   the floor, motors stopped, its whole round body (18 cm) inside the 70 × 70 cm square.
7. **The program ends while the drone is in the air?** (`sim.ts`) Default: the run goes on until a
   landing on the helipad scores, the 3 minutes are over or the team says Finished.
8. **How fast are the drones the teams will use?** (`MAX_SPEED`, `MAX_CLIMB`, `MAX_YAW_RATE`,
   `TAKEOFF_HEIGHT`) Default: 100 cm/s forwards and sideways, 60 cm/s up or down, 90° per second,
   take-off to 80 cm — a small classroom drone.
9. **Should the Drone rules be published too, and where?** The rules of the five fire categories
   are on their category pages as a beta version (9 December 2026). The Drone rules are not in
   your public folder of Season 2027, and the Drone has no category page. Should the website
   publish them, and where: on the Drone's simulator page, on a new category page of Season 2027,
   or somewhere else? Default: not published; the Rules window tells the rules in short.

### What to change, and where

| To change … | Change … |
| --- | --- |
| Any number: the field, the drone's speeds, take-off and landing, the follower, the air rule, the points, the run time | `DRONE` in `src/simulator/drone/numbers.ts`, one line. The field, the referee, the Rules window and the screen's words follow it. The blocks' hover texts and defaults are written out in `src/simulator/blocks/catalog.ts` and `blocks/fr.ts`, and the examples' descriptions and notes in `samples.ts`: change them too (`numbers.test.ts` fails until the hover texts and defaults match, `samples.test.ts` until the descriptions do; nothing checks the notes). Then `npm run test:sim`: the tests that pin a measured time or score say what moved — the examples (`samples.test.ts`, and their descriptions in `samples.ts`) and the worked examples (`integration.test.ts`) |
| What the referee says, or a line of the score sheet | `REFEREE_WORDS` and `score()` in `src/simulator/drone/referee.ts` |
| What the drone says about a block | `IO_WORDS` in `src/simulator/drone/io.ts` |
| A word of the screen | `DRONE_WORDS` in `src/simulator/ui/drone/words.ts` |
| The Rules window | `src/simulator/ui/drone/rules.ts`: part 1, the rules; part 2, what this simulator assumes |
| The keys | `src/simulator/ui/drone/keys.ts`, and the key hint in `words.ts` |
| An example's program or description | `src/simulator/drone/samples.ts`; its title or level: `sample-catalog.ts`; who may open it: `content/simulator-codes.ts` (see "Member codes" above) |
| The card on the Simulator page, the line in the menu, the name on the Training card | the Drone's entry in `missionSimulators`, `content/seasons.ts` |
| The card's picture | draw it again: bundle a small entry file that imports `paintCardPicture` and `CARD_PICTURE_SIZE` from `src/simulator/ui/drone/top-view.ts` with esbuild (`node_modules/.bin/esbuild entry.ts --bundle --format=iife`); in Chromium (Playwright), load the bundle into a page with a canvas of 1280 × 1280, call `paintCardPicture(ctx)` and save the canvas as a PNG (`canvas.toDataURL('image/png')`); convert the PNG to a lossless WebP (Pillow: `save(…, 'WEBP', lossless=True)`, or `cwebp -lossless`) over `public/simulator/drone/mat.webp`. `site-section.test.ts` checks that the file is a lossless WebP (VP8L) of 1280 × 1280 |
| The Drone as a category of Season 2027, with a page | a new category of the 2027 season in `content/seasons.ts`, with a `simulator` entry, in place of the `missionSimulators` entry: the season page, the homepage and the tests that count the categories change with it |

### Known limits of the Drone simulator

- **A perfect drone.** No wind, no drift, no battery that runs down, no tilt and no crash: the drone
  holds its place exactly when nobody moves it, and a frame, the rail or the net only stops it (it
  bounces back a little).
- **A graze slides over.** When the drone meets a bar with only about 1 cm of its height — its bottom
  just below the top of the bar, or its top just above the underside — the flight model pushes it
  over or under the bar, and it flies on.
- **One fixed eye.** The Pilot view is one eye in the middle of the pilot box, 150 cm up: a real pilot
  moves the head, sees with two eyes and walks along the box. The shadow, the drop line, the shadow
  stripes, the height gauge and the small map help, but judging how far away the drone is stays
  harder on a screen.
- **The air rule is invented** (question 2): whether the air of the propellers makes a ball fall, and
  from how close, depends on the drone and on the balls. The numbers are a guess.
- **The drone is a cylinder**, 18 cm across and 5 cm high; a real drone with its guards is about
  square (it fits a box of 22 × 22 cm), and its corners reach further.
- **Stop is not an emergency stop.** It stops the program and the sticks: a take-off ends at its
  height, a flying drone hovers, and a landing goes on. No button cuts the motors in the air.
- **A hidden page pauses the run.** The clock runs only while the page is shown: in another tab or on
  a locked phone it stops, and the keys and sticks held are let go; when the page comes back, the run
  goes on where it was.
- **The drone never leaves the net** (question 1): that end of a run never happens here.
- **A restart is instant** here; on the field, walking into the net to fetch the drone and back takes
  time from the clock.
- **Not simulated**: the batteries, the minute to get ready, the check of the drone, the safety
  glasses and the people in the pilot box, the second run and the ranking.
- **Not tried on a real phone or tablet**, nor in Safari or with a screen reader: the page was checked
  in Chromium, at 1440 × 900 and 1024 × 768, and with touch at 390 × 844, 375 × 780, 360 × 780 and
  844 × 390 (a phone held sideways).

---

## The Fire Fighter simulator

The seventh simulator of the site, for the Season 2027 category **Fire Fighter** (ages 8–10,
mBot2), the mission "Fire Fighter — Fire City". The robot is the mBot2 of Fire Rescue, part for
part. It starts in the **Fire Station** at the bottom middle of a white mat with black lines. Five
**cubes** stand on the mat, 5 × 5 cm and 7 cm tall: four red ones on the marked squares of the
two **pickup bays** (left and right) and a yellow one on the **red square** above the Fire Station.
Five **letter towers** wait for them: **M** at the school (bottom left), **A** at the hospital
(bottom right), **K** at the bakery (top right), **E** at the park (top left) and **X** at the
hydrant in the middle. The robot must put one red cube under each of M, A, K and E, and take the
yellow cube to X — once it has taken the yellow cube, X must be its next delivery. A cube pushed far
enough in under a tower makes its letter show: M A K E X. 20 points for each tower, at most 100;
4 points off for each tower pushed off its picture square. A match lasts 180 seconds. It lives at:

```
https://www.makexlebanon.com/simulator/fire-fighter
```

**Which rules.** The organiser's rules "Fire Fighter — Fire City" ("Official Rules, Ages 8–10",
the Word file `Fire_Fighter_Mission_Rules_1.docx`), whose scoring is headed **"Proposed scoring
for organizer review"**: the organiser has not confirmed it yet. The simulator plays it as written,
and the first line of its **Rules** window says "The scoring is a proposal the organiser has not confirmed yet." With the rules came the
organiser's answers of 20 November 2026: a match lasts **3 minutes** ("the same as Fire Rescue");
the letters stand **"M bottom left and then counter clockwise"** (with the logo at the top: M bottom
left, A bottom right, K top right, E top left, X at the hydrant), always the same, no draw; a tower
is **"Width 10.5 cm length 4 cm"**, and "the extra white is the square where the cube will be posed
(5×5cm) under the tower". After the design the organiser answered two more of our questions (the
same day): tower X opens **"Up, toward the hydrant line"**, and the space between a tower's two side
supports is **"About 6 cm"** — both as the simulator already played them (questions 1 and 2 below).
Later the organiser answered four more, again as the simulator already played them: the tower is
**10 cm** high, the letter shows **only when the whole cube is inside the white dashed square**, the
towers **can slide**, and pushing the yellow cube off its square counts as **collecting it**
(questions 3, 4, 7 and 15 below).
The rules file is published on the category page as a **beta version** of 9 December 2026: the
organiser put it in the public folder of Season 2027 and asked us to publish the rules as a beta
version (question 11; "Rules, scoresheets and other downloads"). It is made from the same Word
file, byte for byte, as the one this simulator follows, with its proposed scoring. It gives no match
time and does not say which letter stands in which corner, so a **note** under the link says what
the organiser answered on 20 November: "After this file was written, the organiser decided that a
match lasts 3 minutes, and that the towers always stand in the same places: M at the school (bottom
left), A at the hospital (bottom right), K at the bakery (top right), E at the park (top left), and
X at the hydrant in the middle." The Rules window tells the
rules in short and links no file yet (open item: link it, with `rulesNoteLink`, as Locker Room's
does). The map is
the organiser's print file `Fire_Fighter1250mm.pdf` (1250 mm); the map PDF is not published. The
pictures on the stage are made from it.

**The ages.** The rules say 8–10; the organiser's Drive folder of the category is named "8-9 yo".
The site keeps 8–10, as the organiser said earlier (question 16).

This category is for children of 8 to 10, and many of them and their teachers read English as a
second language: every text on the screen is short and plain, and says nothing more certain than
the simulator knows — keep it that way. Everything that is general works as in Fire Rescue and is
described above: the blocks and their saving, the ruler and the enlarged stage, the examples and
their codes (one set of codes for all games), the title row with "Powered by …", the header height.
The block palette is the one of Fire Rescue (Servo, Gripper, Quad RGB, ultrasonic and colour
sensor, plus the Gripper shortcuts); two hover texts speak of cubes, as Warehouse Sort's do.

### How the game is put together

| File | What is in it |
| --- | --- |
| `src/simulator/fire-fighter/field.ts` | Every measure of the print file, each a named constant with its source (MEASURED, ORGANISER, RULE, PICTURE, ASSUMPTION): the 32 black lines (`LINES`, B00 – B31, in the order of the print file), the picture tiles and their colours (`TILES`, `TILE_COLORS`), the towers (`TOWER_WIDTH`, `TOWER_DEPTH`, `TOWER_GAP`, `SUPPORT_WIDTH`, `TOWER_HEIGHT`, `DASHED_SQUARES`, `SIDE_MARKS`, `LETTER_AREA`, `OPENING`, `TOWER_STEMS`, `PICTURE_SQUARES`), the cubes (`CUBE_SIZE`, `CUBE_SQUARES`, `CUBE_HOMES`), and the drawn stand-in of the mat the tests read (`MAT_VECTOR`, 163 layers in the order of the print file; the dashes are written out as the numbers that define them) |
| `src/simulator/fire-fighter/robot.ts` | The robot: Fire Rescue's mBot2, copied part for part (`FIRE_FIGHTER_ROBOT`); how far its claw reaches past its line sensor (`clawAheadOfLineSensor`, 82 mm); where it starts (`START_POSE`) |
| `src/simulator/fire-fighter/scenario.ts` | The **one setup** (`RULES_SETUP`, code `MAKEX`): nothing is drawn |
| `src/simulator/fire-fighter/game.ts` | The game and its referee: the bodies (ten side supports in five rigid groups, five cubes), the zones, the letter flaps, the score sheet and every sentence of the referee. At its top, the open points **F1 – F13** (questions 1 – 13 below), each with the constant behind it |
| `src/simulator/fire-fighter/play.ts` | Play a program without a screen (`playFireFighter`; the tests use it) |
| `src/simulator/fire-fighter/sample-catalog.ts`, `samples.ts` | The six examples. They stay on the server (see "Member codes" above) |
| `src/simulator/ui/fire-fighter/` | What only this game shows: `FireFighterSimulator.tsx` (what the general screen is given), `FireFighterLoader.tsx`, `SetupList.tsx` (the read-only list "The field" in place of the Combination panel), `rules.ts` (the Rules window) and `words.ts` (the screen's words) |
| `src/app/simulator/fire-fighter/page.tsx` | The page: its address, title and description |
| `public/simulator/fire-fighter/` | The two pictures of the mat: `mat.webp` (2500 px) is shown, `mat-sensor.webp` (1250 px) is what the line sensor reads |

Its tests: `field.test.ts`, `scenario.test.ts`, `game.test.ts`, `integration.test.ts` and
`samples.test.ts` in `src/simulator/fire-fighter/`, and `rules.test.ts` and `screen.test.ts` in
`src/simulator/ui/fire-fighter/`.

The category has a `simulator` entry in `content/seasons.ts`, so the Simulator page shows it in the
part "Season 2027" (after Fire Cadet, in the order of that file), the menu's dropdown has the line
"Fire Fighter" in its group "Season 2027", the season page labels it "Online simulator", its category page has
the "Try the Fire Fighter simulator" block, the homepage's 2027 block has "Try the simulator", and
the Training page's card names it. It has no `menuName` ("Fire Fighter" is short).

What the shared code got for this game. Every change is behind something the other games leave
out (an optional field, an optional prop, a word), so they run exactly the lines they ran before.
Their examples were played before and after the change, in two scratch scripts, with the same
result byte for byte, and every older test still passes (only the tests that count the games were
changed).

| File | The change |
| --- | --- |
| `src/simulator/core/types.ts`, `core/engine.ts`, `core/engine-collide.ts` | **Rigid groups** (`Body.group`): bodies with the same group are one piece made of several boxes — the two side supports of a tower. Whatever pushes one moves all of them by the same amount, what stops one stops all, and they never push each other. A group never turns: the engine's helper that straightens a body between the open fingers leaves its members alone, and so do Fire Cadet's fixed sticks. **Contacts with a member are decided by the side that met**: the side whose gap closed last since everything was apart, not the side of least overlap, so how much room a cube has does not depend on the speed of the robot (with the side of least overlap it was 5.0 mm at 10 RPM and 7 mm at 100 RPM) |
| `src/simulator/core/types.ts`, `ui/render.ts` | `RefereeProp.labelMm`: how high the letters of a prop's label are, in mm of the mat (the letters on the flaps: 30 mm). Left out, as by every other game: 11 px on the screen, as before |
| `src/simulator/ui/SimulatorApp.tsx`, `ui/screen-words.ts` | **`fixedSetup`** and the word `scenarioSummary`: a category with one setup and no draw. The title row has no "Test on many …" button, and the field's section shows only the game's own list — no code, no Random, no Default, no code field, no count — with "one setup" beside its heading |
| `src/simulator/ui/format.ts` | `bodyName`: `cube:red-…` reads "a red cube" in the console ("Picked up a red cube.") |
| `src/simulator/blocks/palettes.ts` | the palette `'fire-fighter'` |

Their tests: `core/engine-groups.test.ts` (the groups, the guard, the contact rule, a seeded random
test of approaches near a tower: no tower comes apart or turns), `ui/fire-fighter/screen.test.ts`
(`fixedSetup`, `labelMm`), `blocks/palettes.test.ts`, `ui/ui-games.test.ts`.

### The field (measured from the print file)

All in mm, origin at the top-left corner of the mat (the side with the MakeX Lebanon logo is the
top), +y down. Measured from the vectors of the PDF (1 pt = 25.4 / 72 mm) and, for the cubes'
squares, from the colours of the pictures; `field.test.ts` holds the print file's own numbers (in
points) and checks every constant against them.

| What | Measure |
| --- | --- |
| Mat | 1250 × 1250 (the page is 3543.31 pt = 1250.001 mm), white |
| Black lines | 25.4 wide (72 pt), RGB 35, 31, 32. An **outer loop**: the left line x 380.633, the right line x 885.339, the top line y 248.748, the bottom line y 1110.412 (hidden under the Fire Station picture); **branches** to the park and the school, the bakery and the hospital, and to the two bays; the **hydrant stem** x 637.700, from the top line down to X's T bar; the **Fire Station stem** x 633.834, from the Fire Station up to the yellow T bar. The yellow square is joined to nothing but the Fire Station stem: X is reached only from the top line |
| Picture tiles | 250 × 250: E park (top left), K bakery (top right), M school (bottom left), A hospital (bottom right), X hydrant (middle), the **Fire Station** (the start zone, x 503.045 – 753.045, y 985.412 – 1235.412); the two bays 120 × 240; the **yellow square** (the red frame) 100 × 100, x 583.833 – 683.833, y 772.058 – 872.058 |
| A tower's outline | a white **dashed square**, 60.000 × 60.700 between the centre lines of its 4.939 mm dashes (64.939 × 65.639 to their outer edge, 55.061 × 55.761 to their inner edge), between two dashed **side marks** (40.000 deep to their outer edge); the whole outline is 104.894 wide between the centre lines: the organiser's 10.5 cm. The square sticks out 12.8 mm in front of and behind the side marks |
| Towers (middles of their dashed squares) | M (128.301, 1114.985), A (1104.762, 1114.985), K (1102.645, 138.214), E (129.856, 138.214), X (633.833, 624.310) |
| Openings (`OPENING`) | M, A and X to the top, K and E to the bottom: the side their stem comes from (rules §3: "The referee faces each tower opening toward its track"; for X the organiser's answer) |
| T bars, near edge → tower | M and A 58.95, K 56.63, E 60.37, X 130.05 |
| Cubes (middles of the boxes around their printed corner brackets) | red: left bay (64.203, 573.689) and (64.338, 697.204), right bay (1175.498, 561.227) and (1175.428, 693.132); yellow (633.713, 827.638), 0.12 left of the Fire Station stem and 5.6 below the middle of its red frame |
| Robot | 237 × 130 with its claw open; it starts facing up with its middle on the Fire Station stem at (633.834, 1158.912): 6.5 free in front and behind inside the Fire Station, 65.8 on its left, 54.2 on its right |
| Table around the mat | 100 on every side, the engine's table of every game: the robot and the cubes can leave the mat and stop at its edge |

The drawn stand-in (`MAT_VECTOR`) agrees with the print file to 0.00054 mm. Against the picture the
line sensor reads, on white and on the lines: 99.5 % the same line or background, 99.35 % the same
colour name; the line edges lie 0.31 mm apart on average (4.4 mm at most, where a line meets a
picture). The examples score the same on both. Two things of the print: the **hydrant stem is 3.87
mm right of the middle of tower X** (a cube pushed along it goes in with 1.13 mm to spare), and the
lower T bar of the right bay lies 2.1 mm over the bay picture (question 17).

### The tower and the letter

**A tower is two side supports and a flap.** The supports are game elements of 22.5 × 40 × 100
mm, their inner faces 60 mm apart (the organiser: "about 6 cm"), standing on the side marks of the
outline; with the organiser's 10.5 cm they are solid, 2.25 cm thick (the rules' photos show thin
plywood plates: question 2). They have the same `Body.group`, so they slide together as one piece
and never come apart or turn. They cannot be gripped. The **flap** between them is only drawn (a
`RefereeProp`: nothing collides with it, no sensor sees it), from 7 cm — the top of a cube — up to
10 cm; it shows the tower's letter, 30 mm high, while the letter shows, and follows the tower when
it slides. The 250 × 250 picture tile under a tower is its **picture square**.

**The letter shows** when a cube

1. went into the tower **through its opening** — its stay in the tower began with its middle on the
   opening's side of the middle of the dashed square (a cube that goes in from the back never
   counts: tower X opens to the top, so the straight way from the yellow square into X's back
   scores nothing, and the score sheet and the console say why);
2. stands on the mat: not held, on nothing;
3. has its **whole base inside the white dashed square, measured to the outer edge of its dashes**
   (`LETTER_AREA`), where the tower now stands. The dashed line counts as inside.

What that leaves, measured in the engine (`game.test.ts`, `field.test.ts`):

| | Room |
| --- | --- |
| Along the opening | the cube's middle up to **7.8 mm** off the middle of the square, towards the opening or the back (7.8 mm: the letter shows; 7.9 mm: it does not) |
| Across | **5.0 mm** on each side: the supports are 60 mm apart. 5.00 mm off goes in; 5.05 mm catches the front of a support and pushes the tower away (tower X 45.02 mm), at 10, 20, 50 and 100 RPM alike |
| Turned | a cube pushed straight in by the closed claw: 9.5° goes in (the tower is nudged 3.3 mm sideways), 10° pushes the tower |
| From the back | never |

**The claw does not fit with a cube.** The open claw is 80 mm wide outside, 66 mm on a cube and 36
mm closed and empty; the supports are 60 mm apart. So a delivery is: let go about 1 cm before the
tower, back off **more than 5 cm**, close the empty claw, push the cube in, back off. (Measured: a
cube that sits exactly in the middle of the claw comes free after 5.0 cm; at 4.95 cm or less the
closing claw takes hold of it again and the robot carries it back out — no points. The yellow
cube of the examples sits 0.026 mm deeper in the claw, so for it 5.0 cm is not enough and 5.05 cm
is.)

**The claw against a support.** The engine has no motor that stalls. Opening the claw 15 mm inside
an empty tower pushes the tower 15.7 mm along its opening. Closing it around one support stops
against the support and moves nothing; a turn afterwards drags the tower along, by (−22.1, 20.7)
mm. A real claw would stop. A centred cube sticks out 5 mm in front of the 40 mm tower, so the
closed claw's tips never get inside in a normal delivery.

**The T bars of the corner towers come too late for this robot.** Its claw reaches 82 mm further
ahead than its line sensor (finger tips 167 mm, sensor 85 mm ahead of the axle), but the T bars of
M, A, K and E lie only 56.6 – 60.4 mm before their towers: a robot that stops when its sensor sees
the bar has its claw 21.6 – 25.4 mm inside the tower already. At X the bar lies 130 mm before the
tower, and works (question 6).

**Tower A is within reach of the right line.** A robot with its middle on the right line that faces
right has its claw tips 0.08 mm inside tower A's left support, and a turn on the spot there, between
y 1055 and 1175, sweeps the open claw (radius 171.7 mm) up to 4.8 mm into tower A. On the left the
same moves clear tower M by 28 mm or more. That holds for the simulator's solid 10.5 cm tower
(question 2). The examples turn only where the sweep of the claw stays at least 5 mm clear of every
tower (`samples.test.ts` checks it): the bay examples drive 13 cm up before they turn towards the
right line.

### The referee

| Line | Points | When |
| --- | --- | --- |
| M · school: a red cube | 20 / 0 | at the end: a red cube under M whose letter shows, and no part of the robot touches it |
| A · hospital: a red cube | 20 / 0 | the same |
| K · bakery: a red cube | 20 / 0 | the same |
| E · park: a red cube | 20 / 0 | the same |
| X · hydrant: the yellow cube, as the next delivery | 20 / 0 | at the end: the yellow cube under X whose letter shows, no part of the robot touches it, and X was the robot's next delivery after it took the yellow cube |
| Towers on their picture squares | 0, −4 per tower | at the end, for each tower whose 105 × 40 mm base, where it now stands, no longer touches its picture square: 0 for that tower's line and 4 points off, once per tower. Touching the edge is enough (rules §7.2); a tower pushed off and back counts as on its square |

**Each tower is judged once, at the end**, with the field as it lay at the last moment of the match.
A cube counts for the tower whose letter it shows; a cube of the wrong colour (the yellow one under M,
a red one under X) scores 0, and the sheet says which cube the tower needs. A cube the robot still
holds, or still touches (within 0.5 mm), scores 0: the robot must move clear. Highest score 100, and a
robot can reach it (the advanced example). The total is never below 0.

**A delivery** is the first moment, during one **stay** of a cube in a tower (the time its base
overlaps the space between the two supports without leaving it), at which the letter shows because
of that cube and no part of the robot is within 0.5 mm of it. At most one per stay: touching or
nudging a cube that is already under a tower makes no new delivery; a cube taken out from between
the supports and pushed in again makes one. A cube of the wrong colour makes a delivery too.

**The yellow cube.** The robot has **taken** it at the first moment its claw holds it, or its
middle has left its red square. Whether X is "the next delivery" is decided once, by the first
delivery from that moment on: the yellow cube at X — yes; anything else, the yellow cube under
another tower too — no, for the rest of the match. Deliveries before the robot took the yellow cube
do not matter. While it is still open, the status line above the stage says "The robot took the
yellow cube: X must be its next delivery."

**The sentences.** Every line of the score sheet says why it scores or not ("A red cube is under
tower K and the letter K shows.", "A cube is at the entrance of tower M: push it farther in, inside
the white dashed square.", "A cube went in from the back of tower X. Tower X opens to the top: a cube
counts only when it goes in from there.", "The yellow cube is under X, but X was not the robot's next
delivery after it took the yellow cube: first a red cube went under tower M (0:41.2)."); while the
match runs a line can say "… It counts once the robot has moved clear.", on the closed sheet "… when
the match ended: it does not count." The console says each moment once: the yellow cube taken, a
delivery, the yellow cube no longer able to score, a cube in from the back, a tower off its picture
square. The summary of the closed sheet reads, for example, "20 / 100 points · 1 of 5 deliveries".

**The end.** The match ends at 180 s, with "Finished", or when the program has ended and the robot
stands still (as in the other mBot2 games: a convention of the simulator, not a rule). It does not
end early when all five letters show: the robot must still move clear. There is **no Restart
button**: the rules name no restarts, and the Rules window says "The rules say nothing about
restarts." The rules give no rule about how many runs a team has; the simulator plays one.

### The examples, as measured

Six examples in `src/simulator/fire-fighter/samples.ts`, measured by `samples.test.ts` on the vector
mat and on the picture the browser reads (the same on both). All drive by distance ("move forward …
cm", "turn … °", 50 RPM), but the line follower. In every one no tower moves by 0.01 mm or more, no
cube moves before the claw takes it, the robot never bumps a tower, and every scoring cube goes in
through its tower's opening and ends within 0.1 mm of the middle of its square. How a cube goes into
a tower is the same at every tower (the my-block **"slide the cube in"** in the intermediate and
advanced examples, written out block by block in the third starter): let go 1 cm before the tower,
back off 5.5 cm, close the claw, forward 6 cm, back 6 cm, open the claw.

| Id | Level | Title | What it does | Points | Deliveries | Ends at |
| --- | --- | --- | --- | --- | --- | --- |
| `fighter-first-grab` | starter | First grab: the yellow cube | drives 18.93 cm, takes the yellow cube, lifts it, the LEDs turn yellow, the screen says "I have the yellow cube" | 0 (it holds the cube at the end) | — | 2.32 s |
| `fighter-line-to-t` | starter | Line follower to the T | drives 11 cm (past the Fire Station picture), follows the Fire Station stem up to the T, 3.14 cm more, takes the yellow cube | 0 | — | 1.54 s, at y 969.36 |
| `fighter-yellow-x` | starter | Yellow cube under the X tower | takes the yellow cube, drives round the hydrant picture and comes down the hydrant line into X | 20 | X 11.67 s | 12.41 s |
| `fighter-left-bay` | intermediate | Two red cubes: park and school | the two red cubes of the left bay to E and M | 40 | E 15.27 s, M 29.46 s | 30.20 s |
| `fighter-right-bay` | intermediate | Two red cubes: bakery and hospital | the two red cubes of the right bay to K and A | 40 | K 14.76 s, A 28.24 s | 28.98 s |
| `fighter-whole-mission` | advanced | The whole Fire Fighter mission | the yellow cube to X first, then the left bay to E and M, the right bay to A and K | **100** | X 11.67, E 25.33, M 39.52, A 55.43, K 68.91 s | 69.65 s |

The "Try"s, measured too: the first starter with 15 cm or 16.25 cm catches nothing (from 16.5 cm it
catches the cube); the line follower moved 10 mm to the side, turned up to 6° (the most the Fire
Station allows where the robot stands), or both, still takes the cube (15 mm to the side works on the
drawing but not on the picture; 20 mm fails on both). Started after only 8 cm, it sees a "T" in the
Fire Station picture and stops at once; from 9 cm it works. The bay examples drive 13 cm up before
they turn: with 10 cm or less the turn on the right line pushes tower A (0.58 mm at 10 cm, 4.0 mm at
8 cm).

**A start that is moved or turned is not made up for** — the examples drive by distance. Tried in
steps of 0.5 mm and 0.1°, each keeps its points only for a start

| Example | left / right | up / down | turned |
| --- | --- | --- | --- |
| `fighter-yellow-x` | 5.0 mm left … 4.5 mm right | 4.5 mm up … 6.5 mm down | 0.5° either way |
| `fighter-left-bay`, `fighter-right-bay` | 4.5 mm either way | 6.5 mm either way | 0.2° either way |
| `fighter-whole-mission` | 4.5 mm either way | 4.5 mm up … 6.5 mm down | 0.2° either way |

and one step further it loses points ("down" stops at 6.5 mm: the Fire Station leaves no more room).
The screen moves the robot in steps of 5 mm and turns it in steps of 1°; one such step:

| Example | 5 mm left | 5 mm right | 5 mm up | 5 mm down | 1° left | 1° right |
| --- | --- | --- | --- | --- | --- | --- |
| `fighter-yellow-x` | 20 | 0 (X pushed 45.0 mm) | 0 | 20 | 0 (X pushed 45.5 mm) | 0 (X pushed 45.5 mm) |
| `fighter-left-bay` | 0 (E pushed) | 20 (M pushed) | 40 | 40 | 0 | 0 (E pushed 3.4 mm) |
| `fighter-right-bay` | 0 (A and K pushed) | 0 | 40 | 40 | 0 (K pushed) | 0 |
| `fighter-whole-mission` | 20 | 20 | 80 (no X) | 100 | 0 | 0 |

**The back-off trap.** In the third starter, backing off exactly 5.0 cm before closing the claw
scores 0: the claw grabs the yellow cube a second time and the robot pulls it out of the tower ("No
cube under tower X."); 5.05 cm scores 20 (the cube sits 0.026 mm deeper than the middle of the claw,
see above; `samples.test.ts` pins it). That is also why "5 mm up" gives 0 for the third starter and
80 for the advanced one. The texts and the notes say "Back off more than 5 cm before you close the
claw". (The design had expected a pinched cube and a claw that stays open; measured, the claw grabs
the cube again, and the tower moved only when the back-off was shortened and the 6 cm push kept.)

Every block is one of the Fire Fighter palette; all six load in the block editor, and a saved
workspace plays the same result. The three starters are open to everyone, the two intermediate ones
need a code, the advanced one is shown to advanced codes only (`content/simulator-codes.ts`).
On a real robot all of them will drift: a real robot has to find the black lines again on its way
(following the lines on the long legs would make them robust; not done).

### What this simulator assumes

The second part of the **Rules** window, "What this simulator assumes", tells a child or a teacher
what they can notice (`src/simulator/ui/fire-fighter/rules.ts`; `rules.test.ts` checks every number
of every sentence against the game's constants). Its note says that these are choices of the
simulator, not rules, except what the organiser gave: the tower's size and the room between its
sides. The whole list, with the open point of `game.ts` (F1 – F13) and the question below that
would settle it:

| # | What the simulator does | Who decided |
| --- | --- | --- |
| F1 | Tower X opens to the top, towards the hydrant line; M and A open to the top, K and E to the bottom (towards their stems). A cube that goes in from the back does not count, and the sheet and the console say why. (`OPENING`) | **the organiser** ("Up, toward the hydrant line"); the corner towers: the rules ("toward its track") and the map |
| F2 | The two sides of a tower stand 60 mm apart; with the 10.5 cm width they are solid, 22.5 mm thick; a cube in the middle has 5 mm on each side. (`TOWER_GAP`, `SUPPORT_WIDTH`) | **the organiser** ("About 6 cm"); the thickness follows from it, solid sides are our choice (the photos show thin plates: question 2) |
| F3 | A tower is 10 cm high; the flap with the letter is drawn from 7 cm up, and nothing collides with it. The lever a real cube pushes is not simulated: the letter follows the rule above. (`TOWER_HEIGHT`, `FLAP_BOTTOM`) | **the organiser** ("Tower height is 10 cm"); the flap and the lever are ours (question 3) |
| F4 | The letter shows when the whole base of the cube is inside the white dashed square, measured to the outer edge of its dashes; a cube pushed 8 mm or more past the middle towards the back does not show it either. (`LETTER_AREA`) | **the organiser** (the whole cube inside the dashed square: "yes"); measuring to the outer edge of the dashes, and the back, are our choices (question 4) |
| F5 | A claw that holds a cube (66 mm) is too wide for the 60 mm between the sides: the robot lets go and pushes the cube in with the closed claw (36 mm). Opening the claw inside a tower pushes the tower (no motor stalls here). | follows from F2 (the organiser's answer says the same); still asked (question 5) |
| F6 | The claw reaches 8.2 cm further than the line sensor: at M, A, K and E the T bar is so close to the tower that the claw would already be inside the tower when the sensor sees the bar. (`clawAheadOfLineSensor`, `TOWER_STEMS`) | the robot and the map (question 6) |
| F7 | The robot has taken the yellow cube when its claw holds it, or when the middle of the cube has left its red square. (`YELLOW_SQUARE`) | **the organiser** (pushing it off its square: "collecting it") |
| F8 | A delivery: a cube under any tower with its letter showing and the robot clear of it — also under the wrong tower, so the yellow cube under K first breaks the yellow rule. Touching or nudging a cube already under a tower is not a new delivery; taking it out and pushing it in again is. | assumption (question 8) |
| F9 | A cube the robot still touches at the end scores 0: "move clear" is read as "no longer touching" (0.5 mm). (`TOUCH_MM`) | assumption (question 9) |
| F10 | A tower that moved but still touches its picture square keeps its 20 points; its letter is judged where it now stands. | the rules (§7.2) (question 10) |
| F11 | The scoring is the rules' "Proposed scoring for organizer review", played as written; the rules file is on the category page as a beta version, with a note (match time, letters); the Rules window links no file. (`DELIVERY_POINTS`, `MOVED_TOWER_PENALTY`, `MAX_SCORE`) | the rules (question 11) |
| F12 | No restarts, no Restart button. | the rules name none (question 12) |
| F13 | The robot starts inside the Fire Station, at first facing up with its middle on the Fire Station stem; a student may move and turn it inside the Fire Station picture. (`START_POSE`) | assumption (question 13) |
| — | Each cube starts in the middle of its marked square, upright and square to the mat. (`CUBE_HOMES`) | assumption (question 14) |
| — | A support weighs as much as a cube: a robot that bumps a tower slides it. (`TOWER_MASS`) | **the organiser** (the towers "can slide"); the weight is our choice |
| — | A tower can slide but never turns and never falls over; a cube always stands upright (the engine cannot turn or tip things: the rules' "A tower may slide or turn" is half simulated). | the engine |
| — | The match also ends with "Finished", or when the program has ended and the robot stands still. | the simulator, as in the other mBot2 games |
| — | A referee's judgement by eye is not simulated: the simulator measures every cube to the millimetre. | the simulator |

### Questions for the organiser

Each says what the simulator does now; questions 1, 2, 3, 7 and 15 are answered, and question 4 in part. The list F1 – F13 at the top
of `src/simulator/fire-fighter/game.ts` names the constant behind questions 1 – 13.

1. **Which way does tower X face, and can a cube go in from the back? — Answered by the
   organiser** (F1, `OPENING`): "Up, toward the hydrant line." The cube slides into X from the
   hydrant's black line, so the robot goes round and comes down the hydrant line. A cube pushed in
   from the back — from the yellow square below — does not count: the letter does not show, and the
   sheet and the console say why. That is what the simulator did before the answer; nothing changed.
2. **The space between a tower's two side supports — Answered by the organiser** (F2, `TOWER_GAP`,
   `SUPPORT_WIDTH`): "About 6 cm", as the white square printed on the map. A gripper that holds a
   cube does not fit, so the robot lets go and pushes the cube in — as the simulator already did
   (60 mm, 5 mm of room on each side of the cube). Still open about the tower, if it matters: the
   rules' photos show thin plywood plates, and a cube that almost fills the gap between them, where
   the simulator has solid sides 2.25 cm thick (with the organiser's 10.5 cm). Thin sides would
   change where the robot can turn near tower A ("The tower and the letter" above). And are the
   cube's edges rounded enough to guide it in when it is a little off the middle?
3. **The tower's height — Answered by the organiser** (F3, `TOWER_HEIGHT`): "Tower height is
   10 cm", as the simulator already had it. Still open, if it matters: how low does the flap's lever
   hang?
4. **When does the letter show? — Answered in part by the organiser** (F4, `LETTER_AREA`): only
   when the whole cube is inside the white dashed square ("yes"). Still open: the square can be read three
   ways: its inner edge (55.1 × 55.8 mm: 2.5 mm of room across, 2.9 along), its centre line
   (60.0 × 60.7 mm: 5.0 / 5.35) or its outer edge (64.9 × 65.6 mm: 7.47 / 7.82). The simulator takes
   the outer edge, the dashed line included. Which does a referee use? And: a cube pushed past the
   middle, towards the back (8 mm or more) — does the letter still show? The simulator: no.
5. **The robot's gripper and the supports** (F5): a gripper that holds a cube from both sides does
   not fit the 6 cm gap. Is that intended — must the robot push the cube in? (The rules say "Slide
   the cube between the two side supports … Release the cube".) The organiser's answer to question 2
   says the robot lets go and pushes the cube in; whether that is the intended way is still asked.
6. **The T bars at M, A, K and E** (F6): with a claw like the simulator's mBot2 (8.2 cm ahead of the
   line sensor), the claw would be 2.2 – 2.5 cm inside the tower when the sensor reaches the bar.
   Are the bars meant as the place to stop?
7. **"Collect" the yellow cube — Answered by the organiser** (F7): pushing it off its square counts
   as "collecting it", as does picking it up — as the simulator already did.
8. **What is a delivery?** (F8) The simulator: a cube under any tower with its letter showing and
   the robot no longer touching it — also a cube under the wrong tower (the rules: "A cube at the
   wrong tower must be moved"), so the yellow cube put under K first breaks the yellow rule. Touching
   or nudging a cube that is already under a tower is not a new delivery; taking it out and pushing
   it in again is. Is that how a referee counts "before making another delivery"?
9. **A cube the robot still touches at the end** (F9): the simulator scores it 0 (it reads "move
   clear" as "no longer touching"). Right?
10. **A tower that moved but still touches its picture square, with a correct cube under it**
    (F10): 20 points (the rules: "A correct delivery can still earn all 20 points"). The simulator
    judges the letter where the tower now stands.
11. **The rules file** (F11) — **Answered by the organiser:** on 9 December 2026 the organiser
    asked us to publish the rules as a beta version. The file is on the category page, with the
    beta mark and a note on the match time and the letters ("Rules, scoresheets and other
    downloads"). It still says "Proposed scoring for organizer review", so the Rules window still
    says "The scoring is a proposal the organiser has not confirmed yet"; it links no file yet.
12. **Restarts** (F12): the rules name none. The simulator has no Restart button.
13. **The start** (F13): anywhere inside the Fire Station tile, facing any way? The simulator puts
    the robot facing up on the black line, and lets a student move it inside the tile.
14. **The cubes' places**: in the middle of each marked square? The yellow cube in the middle of the
    red corner marks (5.6 mm below the middle of its red frame)?
15. **Can the towers slide? — Answered by the organiser** (`TOWER_MASS`): "towers can slide", as
    in the simulator, where a robot that bumps a tower slides it. Their weight is still our choice.
16. **The ages**: the rules say 8–10, the Drive folder "8-9 yo"; the site keeps 8–10 (as the
    organiser said earlier).
17. **The map**: the hydrant stem is 3.87 mm right of the middle of tower X (in the simulator a cube
    that follows it has 1.13 mm to spare), and the lower T bar of the right bay lies 2.1 mm over the
    bay picture. Intended?

### What to change, and where

| To change … | Change … |
| --- | --- |
| a measure of the field (a line, a tile, a tower, a cube's square) | its constant in `src/simulator/fire-fighter/field.ts`, with its source; `field.test.ts` compares the print file's numbers. The game, the Zones view, the Rules window and the field list read it from there |
| which way a tower opens | `OPENING` in `field.ts`, one value per tower (F1). The referee and the Rules window follow by themselves; the examples that use that tower must take another route: `samples.test.ts` fails first |
| the room between a tower's sides, or its size | `TOWER_GAP`, `TOWER_WIDTH`, `TOWER_DEPTH` in `field.ts` (`SUPPORT_WIDTH` follows); `TOWER_HEIGHT`, `FLAP_BOTTOM` for the heights. Then measure the examples again (`samples.test.ts`) and the numbers of "The tower and the letter" |
| when the letter shows | `LETTER_AREA` in `field.ts` (F4); the referee's `letterShows()` in `game.ts` |
| a rule the organiser decides | the constant or the referee in `game.ts` (its list F1 – F13 says which), then the sentence in `src/simulator/ui/fire-fighter/rules.ts` — its test compares every number with the constants. Move a sentence from "What this simulator assumes" into the rules part once it is decided, mark it as the organiser's answer, and change the lists here |
| the points, the penalty, the match time | `DELIVERY_POINTS`, `MOVED_TOWER_PENALTY`, `MATCH_DURATION` in `game.ts` (`MAX_SCORE` follows) |
| a sentence of the referee | `game.ts` (`SAY`, the score sheet's lines); `game.test.ts` holds each one |
| a word of the screen | `src/simulator/ui/fire-fighter/words.ts`; the list "The field": `SetupList.tsx` |
| an example | `samples.ts` (and `sample-catalog.ts` for a new id, title or level), `samples.test.ts`, the tables here; the id begins with `fighter-`. Then its group in `content/simulator-codes.ts` and the same lines in `scripts/generate-simulator-codes.mjs`. Do not write the title of an example, or a sentence of its text, anywhere else: the guard (`client-guard.test.ts`) fails. The screens say "tower X", never "the X tower" (a title says that), and never "Two red cubes" or "First grab" |
| the text on the cards that lead to it, the category's name and ages | the `simulator` entry of the category `fire-fighter` in `content/seasons.ts` |
| the rules file (a new version, or the final one) | published as a beta version (`public/downloads/2027-fire-fighter-rules.pdf`, the `downloads` entry in `content/seasons.ts`): put the new file under the same name, change the label and the note, and change the test "Fire Fighter: … one download" and the test "Season 2027 rules" in `src/simulator/ui/site-section.test.ts` ("Rules, scoresheets and other downloads" above). Open item: the Rules window can link it (`rulesNoteLink`, as Locker Room's does) |

A game with rigid groups must not put bodies back with a restart or move them with
`RefereeCall.removeBodies` / `restoreBodies`: those move one member of a group alone (the comment
of "Rigid groups" in `core/engine.ts` says so). Fire Fighter has no restarts and removes nothing.

### Known limits of Fire Fighter

- **The scoring is a proposal** (question 11), and many points of the rules are open (the list
  above); every choice is in the second part of the Rules window.
- **The robot is perfect** — no wheel slip, no sensor noise. The examples drive by distance: here
  they score exactly, on a real robot they will drift. Turned 1° at the start, the scoring ones lose
  everything ("The examples, as measured").
- **A tower slides but never turns or tips**, and a cube never tips: the engine moves a pushed thing
  straight. The rules' "A tower may slide or turn" is half simulated.
- **The claw does not stall** against a support: opened inside a tower it pushes the tower, and a
  claw closed around a support drags the tower when the robot turns ("The tower and the letter").
- **The flap is only drawn**: a raised claw would pass through it, and the letter follows the
  rule of "The tower and the letter", not a lever a cube lifts.
- **The sides of a tower are solid**, 2.25 cm thick (the rules' photos show thin plates: question
  2): where the robot can turn near tower A depends on it.
- **The pictures on the mat** are read by the line sensor from the picture in the browser: the
  Fire Station picture has dark spots that read as a line (the line follower drives 11 cm before it
  looks). Most tests read the drawn stand-in, in which a picture is one flat colour; the examples
  are played on the picture too.
- **Not simulated**: a referee's judgement by eye (every cube is measured to the millimetre), the
  rounds and how many runs a team has, the real flap's lever.
- **Not tried on a real phone or Safari**, nor with a screen reader: the page was checked in
  Chromium only, at 1440 and 390 px wide.

---

## Deploying

The site is designed for Vercel, the same platform already hosting the 2026 team portal.

1. Push this repository to GitHub.
2. In Vercel, **Add New → Project**, and import `ebechalani/makexlebanon`.
3. Accept the defaults — Vercel detects Next.js automatically. On the same page, under
   **Environment Variables**, add one: `SIMULATOR_CHECK_SECRET`, with the same value as in the
   team portal's project (see "Member codes for the simulator examples"; to change it later:
   **Settings → Environment Variables**, then redeploy).
4. Deploy, and check the preview URL: type a student's code in a simulator, then look at the
   site's log — no line may say `portal check failed`.
5. Only once the preview looks right: in **Settings → Domains**, add `makexlebanon.com` and
   `www.makexlebanon.com`, and follow Vercel's DNS instructions in your GoDaddy DNS panel.

Changing DNS is the point of no return for the old site, so leave it until last.

After the first deploy, every push to `main` redeploys automatically.

### Old URLs

`next.config.mjs` permanently redirects the previous GoDaddy paths to their new locations, so
existing links and search results keep working:

| Old path | New path |
| --- | --- |
| `/makex-2026-capelli-sport` | `/season/2026` |
| `/national` | `/competitions/national` |
| `/international` | `/competitions/international` |
| `/training-&-hints` | `/training` |
| `/traininngs` | `/workshops` |
| `/competition-kits` | `/kits` |
| `/national-2025-1` | `/season/2025` |
| `/categories-2024-2025-1` | `/competitions/national` |
| `/newsletters` | `/newsletters` (kept, now a real page) |

One redirect is of this site's own: the Locker Room rules v2.3,
`/downloads/capelli-starter-locker-room-rules-v2.3.pdf`, go to the organiser's newer rules that
replaced them, `/downloads/capelli-starter-locker-room-rules.pdf`.

When Fire Rescue was split into Fire Rescue Junior and Fire Rescue Senior, three more came (see
"The Fire Rescue simulators"):

| Old path | New path |
| --- | --- |
| `/simulator/fire-rescue` | `/simulator/fire-rescue-senior` (the same game, with everything drawn) |
| `/training/simulator/fire-rescue` | `/simulator/fire-rescue-senior` (straight there, no chain of two redirects) |
| `/season/2027/fire-rescue` | `/season/2027` (it lists both new categories) |

An old address written with a slash at the end takes one step more: `/simulator/fire-rescue/`
goes to `/simulator/fire-rescue` and then to `/simulator/fire-rescue-senior` (and
`/season/2027/fire-rescue/` likewise). The first step is Next.js's own permanent redirect, which
takes the slash off every address of the site and is checked before the redirects of
`next.config.mjs` (`node_modules/next/dist/lib/load-custom-routes.js` puts it first), so no
redirect of ours can make it one step. Only switching that rule off for the whole site
(`skipTrailingSlashRedirect`) could, and this site does not do that. Browsers and search engines
follow both steps, and the query string is kept. It was always so for the other old addresses
too (`/training/simulator/fire-rescue/`, `/national/`).

The other simulator pages under `/training/simulator` are described in "The Simulator page".

---

## Migration coverage

Every page of the old site was audited with `node scripts/audit-old-site.mjs`, which prints each
old page's headings, text, downloads, outbound links and embedded media.

**Carried across:** all six 2026 categories and their rules/scoresheets/STL files; the 2024,
2025 and international photo archives; the logo; the 2025 category rules; the "Victory in Abu
Dhabi" newsletter; the printable brochure; all seven videos (`/media`); the eleven workshops and
launches (`/workshops`); the competition-kit descriptions (`/kits`); the field-map order list
including mission type (the WhatsApp ordering link is replaced by the field map shop, which sells
the Season 2027 and Season 2026 maps); the referee/volunteer sign-up;
and all four social accounts (Facebook, Instagram, YouTube, TikTok).

**Deliberately dropped** — these were faults on the old site, not content:

- the homepage hero repeated three times
- six copies of "Under construction…" on Training & Hints
- both newsletters labelled "Issue N1" when only one PDF exists
- broken `transparent_placeholder.png` images

**Not carried across, and why:**

- **Workshop photos** — `/traininngs` had 14 images alongside its event list. The events are on
  `/workshops`; the photos are not. Drop them into `public/gallery/workshops/` if you want them.
- **`/categories-2024-2025-1` graphics** — 7 category diagrams, superseded by the per-category
  pages.
- **"MakeX PowerPoint presentation 2025"** — embedded in the old page rather than linked, so
  there is no file to fetch. Send it over and it can be added to `/season/2025`.
- ~~Newsletter "Issue N2"~~ — found after all: the old page hid it in a client-side iframe.
  Issue 1 is the Visme flipbook "Back to School, Back to STEAM" (September 2024, embedded on
  /newsletters); Issue 2 is the "Victory in Abu Dhabi" PDF.

---

## Things left to fill in

These are marked with `TODO` or `NOTE` comments in `content/seasons.ts`:

- **2026 dates and venue** — currently blank, so the badges are hidden. Add them to the `2026`
  season's `dates` and `venue` fields.
- **2026 event photos** — the ranking cards are in, but the 1,514 unsorted competition
  photographs on the Drive are not. See "Still not imported" above.
- **Ranking-card captions** — each 2026 gallery has a `captions.json` describing the division
  and age band. Edit it to add winner names, which become the alt text.
- **The Fire Chief category text — to confirm.** `content/seasons.ts` introduced Fire Chief as
  "Two robots. One operation. Command the whole response." on the platform "mBot2 + vision":
  the teaser from before the draft rules. The draft rules of the category describe one robot
  in a maze that changes, with a fan and a sensor that finds the fire, and no camera — and the
  category page shows the simulator, which plays exactly that, right under the teaser. So the
  teaser now reads "One robot, on its own. A maze that can change between rounds. Find the
  fire." on the platform "mBot2", and the introduction of the 2027 season ends "… to a robot
  that finds the fire on its own, in a maze that can change between rounds" instead of "… to a
  coordinated two-robot rescue operation". These three wordings are not the organiser's own.
  The summary and the introduction say only what the draft rules say. The platform does not
  come from the draft, which names no robot: "mBot2" is what is left of "mBot2 + vision" and
  the robot the simulator plays this category with — it is to be confirmed like the rest. Ask
  the organiser, then replace them (`summary`, `platform`, and `intro` of the 2027 season)
  with the organiser's words — or put the old ones back.
- **The Fire Rescue Junior and Senior texts — to confirm.** The organiser gave the names, the
  ages and what is drawn. The two teasers in `content/seasons.ts` are not their words: Junior "Only
  the water buckets are drawn. Everything else stands where the rule book shows it."; Senior
  "Everything is drawn: the buckets, the people and where they stand." followed by the old Fire
  Rescue teaser "Nothing goes as planned. Sense the situation, decide, adapt.". The 2027
  introduction now says "five ways to answer the call" (it said "four ways", one per category),
  and the homepage block "Five ways to answer the call". Ask the organiser, then replace them.
  **"The rule book" is now answered:** Junior's teaser says "Everything else stands where the rule
  book shows it", and the rule book is now on the category page (the beta version of the Junior
  rules, "Rules, scoresheets and other downloads"). It says that each person stands "always in the
  left white dashed square (A1, B1, C1 and D1)", in the colour of their building — red at A, blue
  at B, yellow at C, green at D — as the simulator plays it. One question is still open, to ask at
  the same time:
  - **"Drawn".** Both teasers say what is "drawn" (by lot, by the referee). A student who reads
    English as a second language may read "drawn with a pencil". The organiser's own word was
    "randomised". Which word should the teasers use?
- **The Drone — to confirm.** The Drone is a new category of Season 2027, but the season pages
  list only its five fire categories: it is shown as an entry of `missionSimulators` (marked "TO
  CONFIRM WITH THE ORGANISER" in `content/seasons.ts`), on the Simulator page, in the menu and on
  the Training card, with no category page. Its simulator plays the draft rules of 27 November
  2026, whose scoring is a proposal, and asks the organiser nine questions (the ninth: should its
  rules be published too, and where), each with what the simulator does until it is answered: see
  "Questions for the organiser" in "The Drone simulator".
- **The field map shop — details to add when the organiser confirms them.** The size and the game
  items of each map and what the frame is, for the 2027 and the 2026 maps (until then the cards say
  only what the organiser said: the game items come with each map, and a frame is $15 more, but the
  organiser gives the price of Code Courier and Signal Rise and of their frames), six questions
  (delivery, Fire Chief's platform, the two sentences that replaced "revealed soon", pictures of the
  2026 maps, until when they are sold, and whether a frame on Code Courier or Signal Rise is also
  $15) and a try on real devices. None of them
  keeps the shop closed: see "Details to add when the organiser confirms them" in "The field map
  shop (/shop)".
- **Training tracks** — four of the seven are marked `coming-soon`. Write the content, then
  change `status` to `available` and add an `href` in `content/seasons.ts`. (A track can also
  set `cta` to change the wording of its link — the simulator's card says "Open the simulator"
  instead of "Open training".)

---

## Project layout

```
content/            All editable text and data
  site.ts           Contact details, nav, org info
  seasons.ts        Seasons, categories, downloads, events, training
  standalone.ts     Categories of their own, outside the seasons (Robot en fête 2027, in French: Tri d’entrepôt, Logistique intelligente)
  shop.ts           The field map shop: maps, prices, words
  simulator-codes.ts  Advanced codes and the example lists of the simulators (fingerprints only; its member codes open nothing since 12 December 2026)
public/
  gallery/          Competition photos, by year and category
  downloads/        Rules, scoresheets, STL archives
  simulator/        Pictures of the seven mats and of the Drone field, for the simulators (Fire Rescue Junior and Senior share one; Tri d’entrepôt shows Warehouse Sort's)
scripts/
  fetch-legacy-assets.mjs
  generate-simulator-codes.mjs   Makes new advanced codes for the simulator (with --advanced)
src/
  app/              Pages and routing
  components/       Header, Footer, Gallery, shared UI
  lib/gallery.ts    Reads the photo folders
  shop/             The field map shop: order, WhatsApp message, page parts
  simulator/        The simulators: Fire Rescue Junior and Senior, Fire Chief, Warehouse Sort, Tri d’entrepôt (Warehouse Sort in French) and Logistique intelligente of Robot en fête 2027, Locker Room, Fire Fighter (mBot2), Fire Cadet (mTiny) and the Drone (see their sections above)
```
