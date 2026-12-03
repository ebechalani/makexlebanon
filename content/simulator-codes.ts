/**
 * Codes for the examples of the simulators - for all nine games, Fire Rescue, Fire Chief,
 * Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt (Robot en fête 2027),
 * Logistique intelligente (Robot en fête 2027) and Drone.
 *
 * Each game has an Examples window with ready-made programs: seven in Fire Rescue, six in
 * Fire Chief, six in Warehouse Sort, six in Locker Room, six in Fire Cadet, six in Fire Fighter,
 * six in Tri d’entrepôt, six in Logistique intelligente, six in Drone. This file decides who gets
 * which of them. The examples are in three groups, and there are two kinds of codes:
 *
 *   GROUP                         WHO SEES THE CARD            WHO CAN OPEN IT
 *   open to everyone              everybody                    everybody, without a code
 *   for members                   everybody, with a lock       a member code, or an advanced code
 *   for advanced codes only       nobody else                  an advanced code
 *
 * Both kinds of code look alike (FIRE-7K2M-9QXD) and are typed into the same field. A member
 * code opens the examples for members. An advanced code opens every example. An example of the
 * third group is hidden from everybody else: a visitor, and a member with an ordinary member
 * code, do not see its card, its title or the heading above it - nothing tells them that it
 * exists.
 *
 * ONE SET OF CODES FOR ALL NINE GAMES. There is no code "for Fire Rescue", "for Fire Chief",
 * "for Warehouse Sort", "for Locker Room", "for Fire Cadet", "for Fire Fighter", "for Tri
 * d’entrepôt", "for Logistique intelligente" or "for Drone": a member code opens the examples for
 * members in every game, an advanced code opens every example in every game. Somebody who has
 * typed a code in one game does not have to type it again in another. Cancelling a code cancels
 * it in all nine.
 *
 * The four things you decide here, in this order:
 *
 *   1. which examples are open to everyone, without a code   (now: the three starter examples of each game)
 *   2. which examples only an advanced code shows            (now: the advanced examples of each game)
 *   3. which member codes work
 *   4. which advanced codes work                             (at the very end of the file)
 *
 * An example that is on neither list 1 nor list 2 is "for members". Lists 1 and 2 hold the
 * examples of all nine games together: an example is named by its id, every id of Fire Chief
 * begins with "chief-", every id of Warehouse Sort with "sort-", every id of Locker Room with
 * "locker-", every id of Fire Cadet with "cadet-", every id of Fire Fighter with "fighter-", every
 * id of Tri d’entrepôt with "fete-", every id of Logistique intelligente with "logi-" and every id
 * of Drone with "drone-".
 *
 * Tri d’entrepôt (Robot en fête 2027) is the Warehouse Sort mission in French: the same six
 * programs, with French titles and texts, on a page of its own. Its examples have ids of their
 * own, so a line about an example of Warehouse Sort ("sort-") decides nothing on the French page
 * ("fete-"): to open or to hide an example on both pages, write both ids. Logistique intelligente
 * (Robot en fête 2027) is the regular mission of MakeX Inspire 2024 in French, with six examples
 * of its own ("logi-").
 *
 * Read "Member codes for the simulator examples" in README.md first. After every change:
 * save, commit and push. The change is live once Vercel has redeployed the site.
 */

// =====================================================================================
//  1. EXAMPLES OPEN TO EVERYONE
// =====================================================================================

/**
 * The examples anyone may open WITHOUT a code. Empty = every example needs a code.
 *
 * To open an example to everyone, write its id between the square brackets, in quotes and
 * followed by a comma. The ids are:
 *
 *   Fire Rescue (seven)
 *
 *     'hello'          Hello, mBot2                              (starter)
 *     'line-follow'    Follow the black line                     (starter)
 *     'gripper-demo'   Gripper: grab, put down, lift             (starter)
 *     'one-bucket'     Deliver one bucket                        (intermediate)
 *     'one-person'     Rescue one person                         (intermediate)
 *     'smart-bucket'   Smart bucket: any colour, any square      (advanced)
 *     'full-mission'   Full mission: 180 points on the default combination
 *                                                                (advanced, a complete solution)
 *
 *   Fire Chief (six)
 *
 *     'chief-first-wall'     Stop in front of the first wall               (starter)
 *     'chief-count-lines'    Count grid lines to drive two cells           (starter)
 *     'chief-flame-fan'      Read red, then start the fan                  (starter)
 *     'chief-wall-follow'    Follow the right-hand wall to a room          (intermediate)
 *     'chief-face-flame'     Find the fire in a room and check its colour  (intermediate)
 *     'chief-full-mission'   The whole mission on any maze                 (advanced)
 *
 *   Warehouse Sort (six)
 *
 *     'sort-leave-start'     Leave the start zone and stop                 (starter)
 *     'sort-white-line'      Follow the white line to a T                  (starter)
 *     'sort-cube-colour'     Read the colour of a cube                     (starter)
 *     'sort-one-cube'        Put one cube in its bay                       (intermediate)
 *     'sort-two-cubes'       Two cubes, then park                          (intermediate)
 *     'sort-all-cubes'       Sort the cubes and park                       (advanced)
 *
 *   Locker Room (six)
 *
 *     'locker-to-station'      Drive to the Scan Station                   (starter)
 *     'locker-follow-line'     Follow the bottom line                      (starter)
 *     'locker-read-card'       Read the colour card                        (starter)
 *     'locker-team-cube'       Deliver the team cube                       (intermediate)
 *     'locker-two-tokens'      Sort two tokens                             (intermediate)
 *     'locker-whole-mission'   The whole Locker Room mission               (advanced)
 *
 *   Fire Cadet (six)
 *
 *     'cadet-three-forward'    Three cards for the cat                     (starter)
 *     'cadet-there-and-back'   There and back again                        (starter)
 *     'cadet-turn-around'      Turn around with the toolbox                (starter)
 *     'cadet-two-rescues'      Two rescues and home                        (intermediate)
 *     'cadet-round-the-sign'   Round the closed road                       (intermediate)
 *     'cadet-all-four'         All four rescues                            (advanced)
 *
 *   Fire Fighter (six)
 *
 *     'fighter-first-grab'     First grab: the yellow cube                 (starter)
 *     'fighter-line-to-t'      Line follower to the T                      (starter)
 *     'fighter-yellow-x'       Yellow cube under the X tower               (starter)
 *     'fighter-left-bay'       Two red cubes: park and school              (intermediate)
 *     'fighter-right-bay'      Two red cubes: bakery and hospital          (intermediate)
 *     'fighter-whole-mission'  The whole Fire Fighter mission              (advanced)
 *
 *   Tri d’entrepôt (Robot en fête 2027) (six)
 *
 *     'fete-leave-start'     Sortir de la zone de départ et s’arrêter      (starter)
 *     'fete-white-line'      Suivre la ligne blanche jusqu’au T            (starter)
 *     'fete-cube-colour'     Lire la couleur d’un cube                     (starter)
 *     'fete-one-cube'        Mettre un cube dans sa baie                   (intermediate)
 *     'fete-two-cubes'       Deux cubes, puis se garer                     (intermediate)
 *     'fete-all-cubes'       Trier les cubes et se garer                   (advanced)
 *
 *   Logistique intelligente (Robot en fête 2027) (six)
 *
 *     'logi-ligne-croix'     Suivre la ligne jusqu’à la croix              (starter)
 *     'logi-cube-dessus'     Prendre le cube du dessus                     (starter)
 *     'logi-un-cube-e8'      Un cube dans l’entrepôt E8                    (starter)
 *     'logi-pile-e7'         Une pile entière dans l’entrepôt E7           (intermediate)
 *     'logi-empiler-e6'      Empiler deux cubes dans l’entrepôt E6         (intermediate)
 *     'logi-toute-mission'   Toute la mission : 500 points                 (advanced)
 *
 *   Drone (six)
 *
 *     'drone-first-hop'      First hop off the start pad                 (starter)
 *     'drone-hop-helipad'    Hop over to the helipad                     (starter)
 *     'drone-window-one'     Through window 1 and back                   (starter)
 *     'drone-two-windows'    Two windows and a landing                   (intermediate)
 *     'drone-red-hover'      Hover over each red ball                    (intermediate)
 *     'drone-every-window'   Every window, every red ball                (advanced)
 *
 * Mind the two that look alike: 'full-mission' is the one of Fire Rescue, 'chief-full-mission'
 * the one of Fire Chief.
 *
 * For example, to open the three starter examples of Fire Rescue:
 *
 *     export const examplesOpenToEveryone: string[] = [
 *       'hello',
 *       'line-follow',
 *       'gripper-demo',
 *     ];
 *
 * What adding an id does: every visitor sees that example as a normal card in the Examples
 * window of its game, with its description and its "Load this example" button - no code
 * needed. An id that is misspelt opens nothing. To lock an example again, take its line out:
 * it is then "for members" - shown to everybody with a lock, opened by a code.
 *
 * Do not write an id here that is also on list 2 below. If one is on both lists, the stricter
 * rule wins: the example stays hidden.
 */
export const examplesOpenToEveryone: string[] = [
  // Fire Rescue: the three starter examples
  'hello',
  'line-follow',
  'gripper-demo',
  // Fire Chief: the three starter examples
  'chief-first-wall',
  'chief-count-lines',
  'chief-flame-fan',
  // Warehouse Sort: the three starter examples
  'sort-leave-start',
  'sort-white-line',
  'sort-cube-colour',
  // Locker Room: the three starter examples
  'locker-to-station',
  'locker-follow-line',
  'locker-read-card',
  // Fire Cadet: the three starter examples
  'cadet-three-forward',
  'cadet-there-and-back',
  'cadet-turn-around',
  // Fire Fighter: the three starter examples
  'fighter-first-grab',
  'fighter-line-to-t',
  'fighter-yellow-x',
  // Tri d’entrepôt (Robot en fête 2027): the three starter examples
  'fete-leave-start',
  'fete-white-line',
  'fete-cube-colour',
  // Logistique intelligente (Robot en fête 2027): the three starter examples
  'logi-ligne-croix',
  'logi-cube-dessus',
  'logi-un-cube-e8',
  // Drone: the three starter examples
  'drone-first-hop',
  'drone-hop-helipad',
  'drone-window-one',
];

// =====================================================================================
//  2. EXAMPLES FOR ADVANCED CODES ONLY
// =====================================================================================

/**
 * The examples that ONLY an advanced code shows. Everybody else - a visitor without a code,
 * and a member with an ordinary member code - does not get to see that these examples exist:
 * no card, no title, no "Advanced" heading.
 *
 * The ids are the same fifty-five as above. To hide an example from everybody but the holders of
 * an advanced code, write its id here. To show it to all members again (with a lock for
 * visitors), take its line out.
 *
 * Empty = nothing is hidden: an advanced code then opens exactly what a member code opens.
 *
 * Mind the spelling. An id that is misspelt here would hide nothing - the example you meant
 * would be shown to everybody. So the website refuses to be built with one: Vercel reports a
 * failed build that names the line, and the site stays as it was until the line is put right.
 */
export const examplesForAdvancedCodesOnly: string[] = [
  // Fire Rescue: the two advanced examples
  'smart-bucket',
  'full-mission',
  // Fire Chief: the advanced example
  'chief-full-mission',
  // Warehouse Sort: the advanced example
  'sort-all-cubes',
  // Locker Room: the advanced example
  'locker-whole-mission',
  // Fire Cadet: the advanced example
  'cadet-all-four',
  // Fire Fighter: the advanced example
  'fighter-whole-mission',
  // Tri d’entrepôt (Robot en fête 2027): the advanced example
  'fete-all-cubes',
  // Logistique intelligente (Robot en fête 2027): the advanced example
  'logi-toute-mission',
  // Drone: the advanced example
  'drone-every-window',
];

// =====================================================================================
//  3. THE MEMBER CODES
// =====================================================================================

/**
 * The list of the member codes that work. A member code opens every example that is not on
 * list 2 above.
 *
 * The codes themselves are NOT in this file, and must never be: this repository is public.
 * Each line holds the number of a code and its fingerprint - a row of letters and digits that
 * is worked out from the code, and from which the code cannot be read back. The codes are in
 * the CSV file that was written when they were made (No, Code, Given to). Keep that file
 * somewhere private, outside this folder.
 *
 * TO CANCEL ONE MEMBER CODE: look up its number in your CSV file, find the line with that
 * number below (for code 37: "no: 37") and put two slashes in front of it:
 *
 *     // { no: 37, fingerprint: '...' },
 *
 * Deleting the line works too. Once the site has been redeployed, that code opens nothing any
 * more, and a browser that had it saved locks the examples again on its next visit. Take the
 * two slashes away and the code works again.
 *
 * (The advanced codes have a list of their own, at the very end of this file, with their own
 * numbers. In your CSV files an advanced code is numbered A1, A2, A3 ... and a member code
 * 1, 2, 3 ... - so "37" is always a line of THIS list, and "A37" never is.)
 *
 * TO MAKE MORE MEMBER CODES: never write lines by hand. Run
 *
 *     node scripts/generate-simulator-codes.mjs --count 50 --out ~/Documents/more-codes.csv
 *
 * It adds the new lines at the end of this list, numbered on from the last one.
 */
export const simulatorCodes: { no: number; fingerprint: string }[] = [
  { no: 1, fingerprint: '1566bd6476aa12334a6cb7d345c4b8ec5f0e0ae236aab5ddeee6a4a2b15027b8' },
  { no: 2, fingerprint: '0dc456e9101c8086906d0f37dd0fc22b3ad636586051e5b26be62cd444e0e139' },
  { no: 3, fingerprint: 'd77acc0b5448ef078fb1682f528151629356c79bc546d643894063cff8434715' },
  { no: 4, fingerprint: '5a20c61fd20ca2fbd931c523136f5932211b5ed1546883350969c315aeeccf10' },
  { no: 5, fingerprint: '97f03b86444d4c0a2d4fcb525e62f792a5f1dd04e2ac1f73500fab3ff2a6e4c7' },
  { no: 6, fingerprint: '117fd3288b8b54f991f33d5a3bfe459459e11077a9d0c66f7905d45bf4f4c112' },
  { no: 7, fingerprint: '68d1894a08958b2a27c4a9c373289c5110ba48bdc6f769e096539396f94fefec' },
  { no: 8, fingerprint: 'c15bf5b9ec404e7e91336544eb26df91b0463c3b7517066d1a7420538f5efb47' },
  { no: 9, fingerprint: '5a03a4ec2cbd2685937162f2d3edd02593f6c63eac2c3795693490d7306409af' },
  { no: 10, fingerprint: '60354250a2c9bb243e2d4198dd8f0e8be50e5f48612adf4be07994fbcb18b36a' },
  { no: 11, fingerprint: '83fbd8ebb393c7917fc82eabf71b0e44ac55291c0667aae34f6175ac553ffafd' },
  { no: 12, fingerprint: 'd84d6b115061d8784e3e56782777278a7a50890c8a251687084f8efa1e8514f8' },
  { no: 13, fingerprint: '64f065109874e4ef96037c69733c6abc38fb49a09725c7eff4774a2864daa884' },
  { no: 14, fingerprint: 'c9e1a245bc2857256c1a14545958c78f47a328f7025bac10b4df87224990cff7' },
  { no: 15, fingerprint: '955b19f04db76ac02d3c722a8e60db3f2b747710e0963b69c9a1f0733a809178' },
  { no: 16, fingerprint: '1c24303d6ab42453bc5be0364d94196493d278f2442505cd988ecc4118790687' },
  { no: 17, fingerprint: '5bf01cb2e1861e1e2d227da0e0cc3abad9321491e6dd6e7dbad7c8695fd16bed' },
  { no: 18, fingerprint: 'd589a4aad4e1e08a4cdff8b2e3e1b0d3cf110f8a298f3f0e9c3ba7c8c2743612' },
  { no: 19, fingerprint: '058253dcf4273fca030615185cd5293c2d6db3848ab58ea8ea38ce3a9ec803cf' },
  { no: 20, fingerprint: '8992ea3b1430903134301b27eed786a17953ce5fd32f88f87961620c582ab209' },
  { no: 21, fingerprint: '3607a8ca69300566ebb02b933f8e7d151250e2f8fa15f8287d29d0331afa4ee6' },
  { no: 22, fingerprint: '5fda20722e524c9550a44d7c62197b56d87d1dc3ea4f02ba384858113ea23a67' },
  { no: 23, fingerprint: '32b452973bc3d33a1c7d360d27f1047cfc3e6fddce75709dcf4beebc5eadcd50' },
  { no: 24, fingerprint: '9cb52ce7d74d094c94aa5126b5da3a1d0b08e0e1df79ec4685ff2d536e5525bd' },
  { no: 25, fingerprint: 'f64a69fbe1644d8c1b9d23d536b00880a0cb676c5d567faf027235a80167f76d' },
  { no: 26, fingerprint: '3c0069a2317b036ad1f87f760763409c2104879bf4e171d7e2ec1582597d8ee4' },
  { no: 27, fingerprint: 'db5abfc2fe4530914091ac7db9d939091789f84ad10d5678659c45e8a88516c5' },
  { no: 28, fingerprint: '521b48fb6c9e08b2ecd835661b9aea457428660cbb728e759c6f184dc2c3b23f' },
  { no: 29, fingerprint: 'a147b126e4809ae50cdd461b5cd0c532d61fdd57939feb33caeed5f8414a2e15' },
  { no: 30, fingerprint: '34b61169b487c06838aaa5fb272850983567ca4a5528e36c47c71065a6f6cd1c' },
  { no: 31, fingerprint: '9105564ab99407b1e3dcedb3da3f32636848953bc64b1abc8a089564fe9ac6da' },
  { no: 32, fingerprint: '99d2e52d9a7ed41c10271a5893b18365a1a494dc7a634713458bf0417770fdbb' },
  { no: 33, fingerprint: '7c1fbc431b73c96d04ad8353d28293d5662cc118e054e9795987fcc64981cf79' },
  { no: 34, fingerprint: '7280b6306b565991926219de6f3d5a40e4723e1938512bea49329b0593793674' },
  { no: 35, fingerprint: 'db83ff06123165052000da84f061c3e36f6cb033466b039d0e36b0b242cfdee0' },
  { no: 36, fingerprint: '9caae8b4f56e7c06d2c1111efa269fc8ee282bb250770121522467ee4f3edb2b' },
  { no: 37, fingerprint: 'e2279d1621ebdf2d8ff809fb1939bdbf2af1f03b3a3f1116a81671ee310988c5' },
  { no: 38, fingerprint: 'e2fe3d47236955f41f0fc3d9b76ade470f666a6cf0aa81329d3ec2b93ec6dd7d' },
  { no: 39, fingerprint: '604ead9fbfceea0a36428cd239ced8a39eb1d3321f88c6b80d7c784cb6f6997e' },
  { no: 40, fingerprint: '32a6646364bcac436d9fc04c5cac87470470a69305023ac2dcc8e77d1fcc95af' },
  { no: 41, fingerprint: 'e3815276f0990c778c2c33ce5c93b00ae449994c0b4d1cada8688d74579144f7' },
  { no: 42, fingerprint: '62cda5f273dd2956d0a6d4f97526375b2f62335514453331787938a42578e097' },
  { no: 43, fingerprint: '4e0aef73809fb181bd7643c172c28a78d78ca7ef589f705709bdc0f95267a2e2' },
  { no: 44, fingerprint: '75d6fcbae00e3096a193c09188219eac900d4aa12770ffcd67bd0b1f9d66466e' },
  { no: 45, fingerprint: '2aebb6e17396c41efe5e02d7e6434978c43be7b4c0f531521c6774ada1c104a1' },
  { no: 46, fingerprint: 'dedecac66898ed3f196b59e7cbe829ebec4ad9c59934bb03958e09dcdbba5a60' },
  { no: 47, fingerprint: 'd2aee3db388fdbd742b2ec564627d07c0c2a282afe5c7e11b8a0890a1bf6d4c1' },
  { no: 48, fingerprint: '45b175f13addf763c2fe849e5d8a252a7e846deb30d050f69719550325465907' },
  { no: 49, fingerprint: 'e2f4901a89c6fec250b63859d942997ffc11bdddd91fa439b5c00de123b30dab' },
  { no: 50, fingerprint: 'fd65160b42232039806b5341c406f3970d301c6166f12ace669f2fa2a19de1ab' },
  { no: 51, fingerprint: 'e52a20c918c0bb76f4594ea6d5a1f7b4039ece77c7a45db99c8124b9e64464ea' },
  { no: 52, fingerprint: 'b3bdb866be4ebd9355f2df323f4606642dcbd171c47e75a8396d392cf29904fa' },
  { no: 53, fingerprint: 'c2d0b82146ffbde3a44e4052d0ef26a581797a40f176ff72364d1599033e18d9' },
  { no: 54, fingerprint: '819a78df8429ccf8f121422d7993795cbf4f0216618c2e44c77c0a732d9d2472' },
  { no: 55, fingerprint: '18d7c83613707a868f1a6dcffe442835444ab049aecf97e7499f8e08f42c6824' },
  { no: 56, fingerprint: '83f082352723deb5b26d0136821329fc25e4d6e9c8ff13f4255bda28d901fa1b' },
  { no: 57, fingerprint: 'd7000649ce938091a17aa7a8ef8f06d0b7ad5d09356f5b7b829e6ba82cac5592' },
  { no: 58, fingerprint: '9514052347fef7287cf8d521d3ba3b0a8f74e369789c15a6601b7dcde25389db' },
  { no: 59, fingerprint: '2538e6b8c65c456891e8c49e318fa8aead48836a9c83569962ab13abe4e8e8e4' },
  { no: 60, fingerprint: '4b395c00914c662faeb2dd33597a1e9ab1f6c8c89954bb1c36c1e241e790c1a5' },
  { no: 61, fingerprint: '442e602b9f6b601f970616708e7b4a635b9eccd2ab211e741637303adecf0439' },
  { no: 62, fingerprint: 'd42005051005f0e493ffd9b6340d881a128aed80c13b07311b664afef23920ae' },
  { no: 63, fingerprint: '9826ccfb0459116f0b2a4fb2c1e921c94cff0f6738920277c6f23d81105c8ac2' },
  { no: 64, fingerprint: '6ae4e7414fc7085b9b1fbf8e0a8fbe1808bf9b9b74a4147b6fab69220c772e82' },
  { no: 65, fingerprint: '4e81e19a99c90736cf3bc20f48624fad40eccaadaed241d66f8e05a20cc6831c' },
  { no: 66, fingerprint: 'c4c0b7cabd08fa2d7768e33f82aa5e8b070ae1f1ee90af498e3d8eef4f3bd043' },
  { no: 67, fingerprint: '878eeebccd9512b419fa49738f8ea4e3d38b244d391f4133e8da583850bd7e0e' },
  { no: 68, fingerprint: '4fe0ded6658e452b2be2f02cb871503f4e50e733bc4bbe59c61c733f2a320932' },
  { no: 69, fingerprint: '23b3531648fb2ac6ec4f231f5a61f6772268077334dd57b038b2b28eae192120' },
  { no: 70, fingerprint: '189acafec0fe18f29adf8790f73003dd42f1bc907b674b1de2977c7729f10f65' },
  { no: 71, fingerprint: 'dba7375aa155f1aa4bcb75c3f668c58cbf7ecaf3f1a66e4d934a5ec50af8c02e' },
  { no: 72, fingerprint: '593b974bb658cb43ae5074daa7b086846fef512568f70babe9443fc46a191cc9' },
  { no: 73, fingerprint: '7f5fb29e4cdc2905d785f536e7446cf0e2926a6f22ccd98d8b88839ec7b43649' },
  { no: 74, fingerprint: '6785a057b0f8a548c4d90ce6b0e1fcfbdeae5024dbc40d99bc7549de56ee39a6' },
  { no: 75, fingerprint: '2361ef50902ea2864fc70f166a7790760324b581051b202cd2b2f2363061639f' },
  { no: 76, fingerprint: '0e45d05918082a29796005c63a74ed04930bf09d8ed1d5d42d5080f3c1da5049' },
  { no: 77, fingerprint: 'cd635e6915e1473030251391a4f6fb4e70e0655dfad63fc4bb9c57b1125b9da9' },
  { no: 78, fingerprint: '4bd7ad4a67fac6d0de156f74cb8c4d0ce803c2213132569713724a6a4c599a5b' },
  { no: 79, fingerprint: 'e98a41267c6ea8593e396314bd6f83bbf342f2e3a9e5de619a1a9054874239e3' },
  { no: 80, fingerprint: '8021fd2fcb6d13cb49efb5c0b55f47bafdfe232493c2e86ff798a5635eb8ee1b' },
  { no: 81, fingerprint: '847cd94fe7b3fdaa73343b911e72b129fad79efa839c3b540eca081eaf79fe98' },
  { no: 82, fingerprint: 'ec70e02d42c8c03e5735b440e709e1318e8bf4681e67c2a66312d9da284a324e' },
  { no: 83, fingerprint: '1f7359c1bf19d4704fbcfcca33c3b1361ee319af78fbf534d5bfefa23a28540e' },
  { no: 84, fingerprint: '0422eda317dcfd17a7cb956a44d43856e2a94e27929e57341d8402254331b167' },
  { no: 85, fingerprint: '96461753d1a93b77a61fbbe1732a59701e9374ee45aed1cac7216041591a4fcf' },
  { no: 86, fingerprint: '42cb4f1c9f6b7d3a44c4635fb5f5e2608852e8cbdc71996b409d9969ff82930f' },
  { no: 87, fingerprint: '5edbe0720e26bf9bcdb2cdedbcf1a73e6bf38af9c83e6ea596b099aae50d71a8' },
  { no: 88, fingerprint: '32b52fac9387183587cf9f4bff7f72a3ab80e0f33d1283bbeff61dffa9ad6195' },
  { no: 89, fingerprint: '4077d3b8b246b1e3e4e4ffc03dd416ebac7098a28d21566afea8c8a7d185f3d2' },
  { no: 90, fingerprint: 'c4d0f62387b609823aa7a928868683eb940cb69efdb4baa169d6c64b863f7072' },
  { no: 91, fingerprint: '91223c044f47776eec557da17740f0607d9e1366c310b62002ba625a6dcfe25a' },
  { no: 92, fingerprint: '54eb2a18a18caead5ef4b4004b2cbc6b57fc4d84cf3d49fad400ea1d3bab5cac' },
  { no: 93, fingerprint: '62cafeb2cfc8a8804582870ec621345371e868ac2978081275e03b353d4a4b77' },
  { no: 94, fingerprint: '57dbe19a7e089694e5811c76e546680b07e77fec75abcb3e1702bb1a6a675359' },
  { no: 95, fingerprint: '43686b7cf157141d21045af05f9efd778bff6bc950fb4864ed4faa3e338ed91a' },
  { no: 96, fingerprint: '0207a48f690438712071c43c9d74585f05d40a1ba4522dafdfde730d042aa74c' },
  { no: 97, fingerprint: 'ddef801dc0cdccfd28b68f9fde4b47f1545d253282e3b248654e9882b198164e' },
  { no: 98, fingerprint: 'ed86523316a9e5a8564095ef356aae4a5560c616e8b16a65191732a2f8fd46fc' },
  { no: 99, fingerprint: 'f57cc31d78eccbc93304e5abef957f602c4efaf78bca9291879b60d231e77898' },
  { no: 100, fingerprint: '27f3be3dd9194b8e63bcfd0f218b5e69bbd5130d8454f14ddc2aa3055c978363' },
  { no: 101, fingerprint: 'f6ea907845f710109394dbeadb672a854652303f858d18173f91d26ccad9ceb8' },
  { no: 102, fingerprint: '06d865d785ac35eeba50f88e8d827fde85cfaee609833640ad9bcd192bb32952' },
  { no: 103, fingerprint: '391d19b6d2c3db1ac860a58b76715d573af972f21fa28c53e6057f28bd65f649' },
  { no: 104, fingerprint: '771fa936197edf6770af18f41b814abc823628ca621a8ec1b565e4adf6b9d2c9' },
  { no: 105, fingerprint: '623c42d9eecd808052d44041f40556a9e6b3c68f069ed9dc6429559cf3d2f20d' },
  { no: 106, fingerprint: '578d60dfe30480b1f233a9811e30e4cb45b96b4ef8d6f3d3c630dd0f53dbc4a9' },
  { no: 107, fingerprint: 'c42db3cf786b471e4b97959ea1f79b4d188fa9e9d6ce196104d15c5cab7522f0' },
  { no: 108, fingerprint: '80e0c1b4d78e35121ddce661d119c334bd8c442f3c8572d32d36999c00272e40' },
  { no: 109, fingerprint: 'e73228bd22d3abb9822dd343342dd63c77fa0874851b6dc0f62c1ad6ef7f3cf9' },
  { no: 110, fingerprint: '8f3f6a698ce5965d7d015c2d70c8b6a5613c1d58ac6f68da7c0cf897a513c589' },
  { no: 111, fingerprint: '25a19be53e17af2c4b2613da6c671a2a3d157916af5b35c92398982ebbaa1e64' },
  { no: 112, fingerprint: '1f2d81e045332666ea2221bb87cbef444662a383fad847dd6befb4e9246af194' },
  { no: 113, fingerprint: '792058b2f2d53860906c6ff4c537d232f187cc9a7ef96a3873c95054eaa789d3' },
  { no: 114, fingerprint: '6c1261cf8abf354198c6c723db369bc89a2b6b769df2aa0e7ec08b0e3df1543a' },
  { no: 115, fingerprint: '6be30814060c67a7e010dfd1d27eafa96478256c991cd7fd5d4b2783bfa0511e' },
  { no: 116, fingerprint: '56cc789baeaf8e0f75a39d75282e13f75714a207c3c234e939fac54f285e73fe' },
  { no: 117, fingerprint: '587088a4af309470b142f799c25d329c9b61d056b74beb1bad121e9070327363' },
  { no: 118, fingerprint: '7250abaa295c0107af7faee0975bb4577f0a6787843701a737227471a0f46350' },
  { no: 119, fingerprint: '749564982fec3e26986eba51a72468d3879711e49d1e65e954df6bc462d1d777' },
  { no: 120, fingerprint: 'bcb65bb58028368443cc806e43f040117dc6c88fe345d862f1c33951836de47a' },
  { no: 121, fingerprint: '6b9e645297c7353c7ba3383290d566dcea4da2edb4e9bf7e1ba7bbb2f0cb0fb1' },
  { no: 122, fingerprint: 'dab6dfaa6dc2eb2cab1872a89b3d9d3fee06e5002253778e0350b7580cd34895' },
  { no: 123, fingerprint: 'e4813c38b09e4ce7532cdc37be2c253b461bed2e12d7274ec7cc6d8ecb94dccb' },
  { no: 124, fingerprint: '96b8b5ad0bdb6d4c9632eedd3e5013864dd4751b7d46dbfc6b652b6e98369159' },
  { no: 125, fingerprint: '60aabb7ec2442d9d55264da781c7f7eaf14afcd936e93d33ecd641a7e486da6a' },
  { no: 126, fingerprint: '158ae40aaa1af7edaac696b03ed07347a467cf8034c764f72ab5d39b296c15a9' },
  { no: 127, fingerprint: 'd3c1f871c1ba89f4b110573b0bc334f57cb0c6f644b5fb39b2e80bd03bc3889d' },
  { no: 128, fingerprint: '64c0c60bb9e1339a4cee0748515ff72c0c5bd5428c59a7761e03c1a8dc31bc95' },
  { no: 129, fingerprint: '6a995fd31273bd844d4dc7f77628a3fc53854c2aab05f010c127e21293b6bec1' },
  { no: 130, fingerprint: 'e87a4f3deb218ec8585e2f9b1e54471a2ca4551fbe1e80d108501e8e7be99a0a' },
  { no: 131, fingerprint: '2f9c6dfcfb78e5ff59789a6f2e9469627bf0e9c89a4050cb5c6c807a100b2e00' },
  { no: 132, fingerprint: '22d2802a8046fdeb447170ac825e7329553605a4ae60eb9afd784f546870d7e4' },
  { no: 133, fingerprint: '9a83e6261255f4748a62ba03cc1ef2cd98634722690f45c1353282cf84c869a2' },
  { no: 134, fingerprint: '2ed9e0fc272ff37628b6fc2bc288195d6d1bd806125955444320d74b7598f6a4' },
  { no: 135, fingerprint: 'e4deac93df8fff98762b637b38fdf6fce33cff9ad766aaaf30a1cb92f76eda9b' },
  { no: 136, fingerprint: 'd8da81f2bf816e28703a853236a9ec567f5db8dadc4b866dd2fa113b7c94ea3d' },
  { no: 137, fingerprint: '113795dae8f3c32aa329eb7985157e7e4014999736970988ecec14637cc31e4f' },
  { no: 138, fingerprint: 'f0426accf833aab63819a6e160342c6d0ffb30b6db508c1bcbeeda6d89e4ea62' },
  { no: 139, fingerprint: '096f7e89081c50eaf4bc9ff88d081145360d2db3ede2f391abf7a07f2f297a95' },
  { no: 140, fingerprint: 'dfe4bef5f1a766e2c2cc98f8b08e28cb756cdd458b5bf9aad28a8f5c41e1f093' },
  { no: 141, fingerprint: 'c21c78062da2ab95a51d80fe3c0b709828e88ad31a3de2d4ef16503d1435e294' },
  { no: 142, fingerprint: 'f6f90698244032346e5a0a679089391ece802498bfad9cdd603c93eeb3d7dccb' },
  { no: 143, fingerprint: '894c3306130a7007baf7f50035edcfffde0e693daf56d1108db1657ebc788f8a' },
  { no: 144, fingerprint: '8d21c5bc50f00401c09be9068eb5680a0243eab4034fc1c220ba10ebde99cd0d' },
  { no: 145, fingerprint: '870a1514aa02588ce4507d554d75839cc26a1f57927ae214eb37e56b4d27440f' },
  { no: 146, fingerprint: '3207ef63323d6295dfd24f25828c4ff1b10445af92259a933bb843e3bdf9ee8e' },
  { no: 147, fingerprint: 'e85acc06686593f45e2606ff724446f4c889ccc998e055f4712e47f9f7b2fe43' },
  { no: 148, fingerprint: '77a52922603a1b3fecb3df210dfb4e18de007090a562b30eb03d994bd5279318' },
  { no: 149, fingerprint: 'a867b491a0edb19a26eb02705acaa818fd07e2af466802193e4179389fd09046' },
  { no: 150, fingerprint: '236f99156ab39c289e715cd9f2aaa4c6a677c40fa0ad7d06af2730cd248341a7' },
  { no: 151, fingerprint: '8680ea7c4faccad1bc9ef1e6e517e55f00c7e22000bec3bcdeef0975b7b28908' },
  { no: 152, fingerprint: 'c1a7e165ada6fbc10ab17e1ec90a619f7e80ac34c92ab5dc0e7bb907729ea9af' },
  { no: 153, fingerprint: 'c4ddd18074253105177fd2b51323c9ab275f7f36462b2cc63d308852cff97bc1' },
  { no: 154, fingerprint: '272977a3dbcfc942ff2e6510a8ce115e3fb55f792f0851fb20a0da6db90c018e' },
  { no: 155, fingerprint: 'a4fc1b861b6ba1b1fbef756f919012ab73df899cabc87a5f9e1520569ba275b9' },
  { no: 156, fingerprint: '6376695766b64083bad4d45c9c7d3118db9d0e9ea141913858aa0d1a7a020e41' },
  { no: 157, fingerprint: 'dcec20f34646718d90ccdda74c6aeda1228d9096150bcd7a3369cb3eef0e1602' },
  { no: 158, fingerprint: 'c2ec2ade3d37c333cc6a981410a9075eb3351eebc9da6c7562bc1e350ad4aa83' },
  { no: 159, fingerprint: 'e5a6baca384f8580c5fe07da47200d490c369a338b9f6f22babc20379e7f3388' },
  { no: 160, fingerprint: 'f5809505f9ca3409e01fae4fbb4de29a5bcb7db53fd3c59ac36b73287118f9d0' },
  { no: 161, fingerprint: '1aaf2a666285df096f4678bf55ad08a12609eb8a40d707559692fb8ef47c913a' },
  { no: 162, fingerprint: 'c25a2026f835ee79a3cb0553084f76f060c85732ac22662f48ee7df21aa20983' },
  { no: 163, fingerprint: 'c75a798cca9ee3a9b0223685fb716485aae99bd2e81f247cf52fe1b77dcd37e5' },
  { no: 164, fingerprint: 'e72899644a1fe0b9f91923bbd3c2b0cd750417128a23b68a389da460dcab5121' },
  { no: 165, fingerprint: 'cb5e0ea63b7be9c8e8935f33f6e2145eb4e6e2396dc1aedf9fcb2d01cfa0ce3c' },
  { no: 166, fingerprint: 'a16771de989b77bb9f833ea8bf5eb7580fafb21b41791940a6ddea3f280029c4' },
  { no: 167, fingerprint: '9fb393e4ea5aa7702b49fa1b2a443e40d0fea56e111d3304af7097cb3ba621b3' },
  { no: 168, fingerprint: '5e5bee2b86c833ac1ef2dfe23e1210bafcf4a2ed7c7b54c340fec263bec481be' },
  { no: 169, fingerprint: 'd1c15d3b2751c276de607731f91e66ba5eb2787eb0b744083e520aafb330afd9' },
  { no: 170, fingerprint: '98acc174f010b99c5070ff48a7f8f05765ac8374bb76281fea9657df3c463cb9' },
  { no: 171, fingerprint: 'df4cf6a658dd328afee32fa6d2417b313b31da7bcdaaeb6369f3cce66182ecd7' },
  { no: 172, fingerprint: '730340005bb422127a770c5fa936cc3417cf5335857ac6e0040eadcb3170af06' },
  { no: 173, fingerprint: 'ebfe7dcd70edf8f2cb8dcdf4ff6c7be9b2f2dfd5fe2c94f1e7ccad02202e2bd3' },
  { no: 174, fingerprint: '0d6758368564f270fad61e296fc8bc3da2462ebcc2187ec4a41f07adf0fa2cc2' },
  { no: 175, fingerprint: '684452ec3992f20c3498665ca4096247e8067784b74862ed38c87841f89b4d00' },
  { no: 176, fingerprint: 'da659653d3b3dc95ccfddefa1eb149532822c541adac29216302173df03d92ab' },
  { no: 177, fingerprint: '782223ca0cd51aa46fef79529aea6e9d62904fdcf6b30e26fc26d031b643f784' },
  { no: 178, fingerprint: '085c60b5993944b62f79c08b5fc44b8b6959ef59c35189da8b14ea65c8646d1a' },
  { no: 179, fingerprint: 'f5ef02a3b30867d96a9feaa114a70ee80eb75709040a8cb816f00954a81ffac0' },
  { no: 180, fingerprint: 'd96247985ba568b320b6a5852c349032cd37e2c796a88192eb43f8e4ca31717f' },
  { no: 181, fingerprint: '4a4e65eecaeb9427c81474d5c9e84c808aed4184da757b5bb6d16237661a1d63' },
  { no: 182, fingerprint: '84d783657c680956cdfa76b68591b4a9fea593d6ed4aff5657aecb52fab24a52' },
  { no: 183, fingerprint: '12c950da2cfcd114b596d7b3855e12b0523ff635c6120b96f3763da9e7d0da20' },
  { no: 184, fingerprint: '975e1a58b83219552e4499c83efe550145e1aa1b69421206f18608fad7cb09aa' },
  { no: 185, fingerprint: '916ab63ff653431fb113d2b8f6e3381ccd9b1fbc642f12281096161434026ff1' },
  { no: 186, fingerprint: '32cbe88d30691d476dd430e3fdf62e3f4a5da4952c9817657219d31ff4bd078f' },
  { no: 187, fingerprint: '4b6d0997af8ea27a5df1ba6824933b76fd45d795e218d2bdc5e18da3ee4c48c0' },
  { no: 188, fingerprint: '136173d3f2868f649ea7ec164d06f1c4c8bd1299910d405d515ebfc875c25851' },
  { no: 189, fingerprint: '239730cb948f5083387e301cf711d3f9b17dc5dad069f7ec4c689cdca14c485a' },
  { no: 190, fingerprint: '7b48efb638048446a8df74b4d350fc06e0e051bbc133fa04bc8914780e3f7533' },
  { no: 191, fingerprint: '184d132327b344c9b5dd06589524ce8345b007fb01b1a328c49f02edb0592750' },
  { no: 192, fingerprint: 'ca35bd4a06e7b539502c9ae5b1cdf33cd25e2cec6bab544c34a974470ba512bf' },
  { no: 193, fingerprint: '2045bf3d2a2afddd0861e526dc191a26372244322a2afc7e5bd27d3984f1afe6' },
  { no: 194, fingerprint: '2ee38b83415acb49daf1dac45b1b68481568db95d7429c4b31206379da66d039' },
  { no: 195, fingerprint: 'd7b9ff36488725e8fc76a8429760283905c5ea5345403b3d9d3bc69549551f5e' },
  { no: 196, fingerprint: 'bc2a4d120fc7a6241a214d591bd4bdb602b8f3bfcc56e6145b037e9c11a6ca9d' },
  { no: 197, fingerprint: 'f1fbe1f73aba16d9af9539813e3ff37a95aa9c180327eb01aa6198a9ded2f4e3' },
  { no: 198, fingerprint: 'f5e96de906c2c3ae8c0a32d1e54d8e37b867edfa63e034d0fcf69ddcf6c52ba9' },
  { no: 199, fingerprint: '0bfc2bc6ae9dab082862b4d0fceee36f471958d22149d2d9ad7d5bf31621f69b' },
  { no: 200, fingerprint: 'a1bf0de7803ad60615e1c856f71af1bfd65cc47bfa7961d814cea320af54f4f0' },
  { no: 201, fingerprint: '7becce7b0d6db391112f5028682c79cc9de5f4345549cd4613ae24e59b9518a9' },
  { no: 202, fingerprint: 'd10eeb5e53f4ec1b74db0a9bc37cc991b2c4e93b1c23a6bf60f4da24737418c2' },
  { no: 203, fingerprint: 'f6c112b548cb3972272598a08bf7a12ff62b54a647c755b8c61efd3d2f6463e1' },
  { no: 204, fingerprint: '7abf8f5bfb7dc65a800de0e337be732b1f6dca6411fd563d2627d50350ccab39' },
  { no: 205, fingerprint: 'f3b2b9842d36405a7f5c91c1e4898f4ad318f39b0f1d93e8b275b622e0e36761' },
  { no: 206, fingerprint: 'b64d05ad45de95e6ce5fe310dec982acd2ace289a84435ddf1d96ba2b58921e4' },
  { no: 207, fingerprint: 'ba0f07d4129abff4c40447decfdbca8f91a7338d07da8d1f59b747dafe7d6ea1' },
  { no: 208, fingerprint: '4128eaca03afadfd5d7ca7a9f258e7f83d9126f35f8d5671b3c95653de6dbefd' },
  { no: 209, fingerprint: '0ed659d217d6c7b643dabd4b418e31d1552e73ab73987c553db998d87284e03a' },
  { no: 210, fingerprint: 'd76ff2c900f77d64dea1b7cc9140dd8aa092e76b41a4fe010ccca24618d02744' },
  { no: 211, fingerprint: 'ee2288d632dead0a0137e98389f28816bee2120e80341d1f0d378d00612c4379' },
  { no: 212, fingerprint: '1607e0dec5ac56a55c4a50a0083c42662cd2bb20e0317a3f0a429a7661e1b985' },
  { no: 213, fingerprint: 'ca18043fc80a90379b326a177ad9a6a55e81b048fc1340b1c4ed83b2e78028ab' },
  { no: 214, fingerprint: '7ba8d272ec5c23ecc909400343153a8054cd7b07d6c14d5ff221d500382b1ac4' },
  { no: 215, fingerprint: '87ce9618abdea0f2d4541e4b47a340bb0039f922553a7d398226027943773ceb' },
  { no: 216, fingerprint: '863f8c4153470e4c0ce81d1ffab409f2cd5199e8bca78e11849b775b68be7d54' },
  { no: 217, fingerprint: '14b42a90f9a876ea4a8ec95aa7ea4fb3e135872fa2d6275df8e86e13807b7f19' },
  { no: 218, fingerprint: '6543aa8f80db8d5864286f0d93558c9a01b67f4d6903b83082cf35bf8681e19a' },
  { no: 219, fingerprint: 'b34457156f43eb3e2dc1a1c0b0fed25336787773d1dcb3105290e23e9493189f' },
  { no: 220, fingerprint: 'f2716b0c82b0862897916d6447a90c1383e66f2e5fe76a74a6e1bafb08b04c44' },
  { no: 221, fingerprint: '4f62bf4ccac8b08c1e0502da052d27ba920943fa8390b61585947c1e33672fea' },
  { no: 222, fingerprint: 'a347b79fbf7d20ed75ea02b94504df99d6635b0095b955ddc56951f5369f4e84' },
  { no: 223, fingerprint: '7addd7e480e36228f8540e798762b046c9c83427c2f8867ec0e834424b2223b1' },
  { no: 224, fingerprint: 'df4d4008bbbfd8282b6207dd91f18893be501be155135dae8498e06ae5b74bcd' },
  { no: 225, fingerprint: 'acd954e65ff719fc5fba7bd02f153b2c1e3537ac3b320bca7e4101bc45f02d24' },
  { no: 226, fingerprint: '21318ee494cb0088c00b8f396e6000302cecb82902ea05752ccd773087801108' },
  { no: 227, fingerprint: '40ba21831d8562e15d6aab3ec8e6793b940577dd49a207d110a489dfc92eb432' },
  { no: 228, fingerprint: '6fb096b53134ac67b6ac1c50319b0aaa9a886608b29cdbc9014b79eba644ec00' },
  { no: 229, fingerprint: '8396e3114c3c708a7d1ff73cf80d3ab8d692e8768fd8c0690d9f668e00bd75f8' },
  { no: 230, fingerprint: '5d5c2fa3eaa8d8807f0be60d46de3667347048cb375cf3f7a56c1af87d5e7343' },
  { no: 231, fingerprint: 'd5cd51d604449adc4e485d284b951617cabe9ed2e5bc25da8dc37c3644731a21' },
  { no: 232, fingerprint: 'ecdda9d6ba4f4a7f87b88a6fbb21f095ae59a2eb516685ab2066d269a71b8420' },
  { no: 233, fingerprint: 'c6d0003bddb581fc4c1b9b9d8abf301448976c8fd6cf0752a6412d0676d81778' },
  { no: 234, fingerprint: 'fbff74b5558950a88d9554fc6150a59cfedcd006a525ef43cacf5b7b6f155fd4' },
  { no: 235, fingerprint: 'c5ab2345c80ec9ce09885f7482af76ffd95abf65b0ffdc1ace7b7f96f8073d8e' },
  { no: 236, fingerprint: 'b69f36e5fd4812bca626b4cc32414a9bf772ce418837d274f28d069dbe87c1e0' },
  { no: 237, fingerprint: '2bfe30b44aa596b7f2fd8ad884ed9a41d061ea8250e88e01732932248c5fbef2' },
  { no: 238, fingerprint: 'c6a1e93b4c6c2a07257c0fc0ba619d50f23a85eb7e976434639d25c187752074' },
  { no: 239, fingerprint: '867bfc82b32a368b5fa2b323655e6997c033c81a0bf59c47c8c55f6944c65f9e' },
  { no: 240, fingerprint: 'ddb5f7e69f09c0d836c927d335f0c94be568bafea7bec2c136139b45e4910745' },
  { no: 241, fingerprint: '748acdf9ba4552e77f38bc664e657046e08971ca912957f5f3937eb7d59ed66a' },
  { no: 242, fingerprint: '6a86f57f49d5894bec121aa5a9d0cd9ddd46a2778e66a8fba1e75647604327fa' },
  { no: 243, fingerprint: '8bf73a64d0b18cd497212292158402781a40aa7a58768a0234e0269107c72816' },
  { no: 244, fingerprint: '1c8907d2e04034a97dcaebe092999c9341f52592b4bf66522e1cdebefc94ad0c' },
  { no: 245, fingerprint: 'fc2f0ddfd8bc61684fd6e507691d9ff1faf9e12ca61454477a834817e8461356' },
  { no: 246, fingerprint: '6cb46ec6faa7c0f741a028a579d8f3a525ef8bddf515efb88aac5e29bf8d5d80' },
  { no: 247, fingerprint: '49e293385529addea84ce28a4ceff70a3cfdb0d091cf8c3b684be973ed2b0a82' },
  { no: 248, fingerprint: 'bd2124355418978bfbbb4dcedb4d85fcbfd8f7ae73fa69379369a0f4ea1983d1' },
  { no: 249, fingerprint: '84d75fdd3bc2603c42066b10c345a08eb2a946a5dea9f76f3dc4722f0fb2c303' },
  { no: 250, fingerprint: '4fa9d67088df681ed4266ded46f8e619528d6cf9dd91941e384f3cc475d5a238' },
  { no: 251, fingerprint: '2957472bfb1469fc2b1a219460bb332d709c18430c0c19e8e3bfb4fe91a9e3cc' },
  { no: 252, fingerprint: '503446f404a0533e697027e51b4789b7b181cb017f551abf198986510d181fa1' },
  { no: 253, fingerprint: 'f168b8215724c1a98d856939b56347a518bcacc3f6f1121bbbf00f0210d1abab' },
  { no: 254, fingerprint: 'b652c737c4e2fc951b3fd18f7224b998539bcf1ef22b45c4c81988901a5d6110' },
  { no: 255, fingerprint: 'ccedfc3019339ded7a1308a3480262a39ca93f7b23a179c66754fcc68f38a3eb' },
  { no: 256, fingerprint: '8446f40fcb31562fd92a3ab0afa799c685b437ea1e4b519d3dc5a7c33344b54f' },
  { no: 257, fingerprint: '91f85f0964ac52241d4582f2e4b1f26425b3e7abacd129ab059e616be10f4c14' },
  { no: 258, fingerprint: '6281d0ee9826f9580e8f2ddfe48c7bd4a9ba485116512d5eb3b1e5d9bc40aaf6' },
  { no: 259, fingerprint: '894490052b46a61e8a557d44c969bb6e66a169a09d95d5c4753c599ba9cc74ca' },
  { no: 260, fingerprint: 'b9c8e58ed22422e2cc7975e49f0febd867f08ef70a79a8feefcf404e199b16d4' },
  { no: 261, fingerprint: 'fb2ec9373e0a437720a6c1867d9d1411a97766f7363a74d62305fcaa66be3e6e' },
  { no: 262, fingerprint: '4bd5a4149efe36e9d18f39908e3cd6e3551fac00d9beda4994be7a13b84a02d0' },
  { no: 263, fingerprint: '7d84e7717539f0e9a664ad81c78caf9bf118a11f4dbb238c711fd138446b4318' },
  { no: 264, fingerprint: 'e0ff7aece90e9f29ebcba18f422bd9a8bd15d13fc16f889205051dc727cdf251' },
  { no: 265, fingerprint: '1a8651a993f7728b47175f8cbf2c8fc753860f36dbeaeb0468a6dc53796c7c37' },
  { no: 266, fingerprint: '499a33489fd63c0801d03db20bf9c698cb3bb718b382766c390a7302d3e28a16' },
  { no: 267, fingerprint: '73b48c64a94380d68565ed0efebde89144269eed52d9752526def5110be13ec8' },
  { no: 268, fingerprint: '4f80d46003845017edb4a5765c471db24219d01569974a034054102ce36d494f' },
  { no: 269, fingerprint: '30cb95aa891bb7055bfeff7d1d786016475150e1ae3e7fc2fa4640ba64a49401' },
  { no: 270, fingerprint: '6acd02b6d6c29254e8676d0e8d64e3ce77db6071128da7345f133be51778723b' },
  { no: 271, fingerprint: '74b093fc5d752098dc5a70c6695afdb74765decdc1560b01d2bb7f80e96db2b1' },
  { no: 272, fingerprint: '3807b6612f82a4bad1015de9ea741ba7cc5e19ffb286627f742646854b98f7dd' },
  { no: 273, fingerprint: 'e4ef221efb96c80ecd1e0edbf9322a2bda2da3164b1197b43feedcd92b784fdc' },
  { no: 274, fingerprint: 'b9d7b121553f0a2566b77f1ab277cf47ccad399cd7e02fa17a4e9daaa2aebf3b' },
  { no: 275, fingerprint: 'e5f1e3f6373f1b645b3d32b3ae4697c06044ec51828c4db77c043b96899b32a5' },
  { no: 276, fingerprint: '8e7264c413b3f3c75f94f60ee7b10afebb38ba3d6abba1b4f27aed74bfe82cef' },
  { no: 277, fingerprint: '7d1a9a580be92ddbf34770b4052538621eaa66ec87b272c1d4f95925b5de46d5' },
  { no: 278, fingerprint: '68ffa419a14be8e99368a958220d9fb54c7b6478ae074e9e6cff68ebad637ee3' },
  { no: 279, fingerprint: 'e69afa74053777cfc1410ea733324fbe19d931f1db9005a2b1e06581f9b631af' },
  { no: 280, fingerprint: '35f9c66d3f411eff71f8d9820d9bec9a70fdc97e632d3d36961dd331c4b7ee79' },
  { no: 281, fingerprint: '719178c98809cc89a0a3b559170adf82677ed55dea96d574b8ede035ca1e3c01' },
  { no: 282, fingerprint: '9cb1317e4fbf3c0e867be236d14ec4bb1b809ae845ff3b451e26074787022d66' },
  { no: 283, fingerprint: 'c75f14d3b5f655c6c3f74c06edb18a85ad77d0d37dd033c741b36dbe1544d5b0' },
  { no: 284, fingerprint: 'ffe270db1d3495b1c67228b3278f927a94758c8d2eaa1ad5dbfbfb18eb46bfb6' },
  { no: 285, fingerprint: '59ce438db590b282010b8df7c5d3a7f8e91fc32c7551db19f6baae7fccd09f06' },
  { no: 286, fingerprint: '509ee517d575e3fbe42f867eed2fd847c83842f089a0de7685a5d201bcda09d8' },
  { no: 287, fingerprint: '6bffb3c66a7e0ef6435f9f6f006da001de78d0b3d4c90d2b5e0ab5e44199c9b6' },
  { no: 288, fingerprint: 'a20b366910ccec76d3e639aa80e272b9ff0a8899c05ef97d50df37c9f60f414e' },
  { no: 289, fingerprint: 'a7e4998838e8be814e1225f5c5f729f634c7d2586f9edd13a3c5d898a00a6824' },
  { no: 290, fingerprint: '7f4673267018343850e8e4dd959624e5270ce1023025f17657859fb2a6a00a6b' },
  { no: 291, fingerprint: '631d68188df5bb31083610c6f1741a7019207a83eaaadb2eddfd0417933f3d6a' },
  { no: 292, fingerprint: 'dc4cbc09f0bcecfc1fce730337ceabb6f80e810fcf4094315d878290bcb1daf1' },
  { no: 293, fingerprint: 'c99c5127d3995e2f79b29dd3c39fcd9f04dba3a9c37725eb5dbf9688577ab51f' },
  { no: 294, fingerprint: 'b78268d555e02a5f06f7432fd48de7a4876ed703d47422eed340926582a4831a' },
  { no: 295, fingerprint: 'ef3f11b01accef423bb5c6aa11326025ed32952480de650a3a856ffaf58ab65a' },
  { no: 296, fingerprint: '7a60f5884f890be483351d3e9a444fa6f685993c5537f2a885206d441983c8d5' },
  { no: 297, fingerprint: '0cc1cd663e277b61ee966c941a14d3a5722e750fee4ca7d28bc60efed2fae090' },
  { no: 298, fingerprint: '28ecee8389a19308ef3d5f4c2801f82fe6b528100bfac2a0073ce2532adbd785' },
  { no: 299, fingerprint: '8541459d03697b3376c1ab23b9b7b908cc2cbce542b6cc69ca9fd51d5a3331fd' },
  { no: 300, fingerprint: '873c94493826db77e77f0c24e51b9a63fe17b3e7abbd58129972dbc5c1a97033' },
  { no: 301, fingerprint: 'f0ae4d6100ce0ff098052a6caf3c0c7a95596c024bb9fd0fe9daf5432a7c5a0d' },
  { no: 302, fingerprint: 'fcdb8178f0b311ca7bfc1cfef57f5f0b541189a500f78545b19fc28e6f2535e3' },
  { no: 303, fingerprint: 'a96ab9034705ab14fb73984049ced821d44b16d19dad4cf19026f0490aaf2d1b' },
  { no: 304, fingerprint: '78dadd81aab216b8294426f0207905f38450170f41e131a44eeffcfd77c10949' },
  { no: 305, fingerprint: 'f76af05a787498e66e9dc4b4987fce9d90d55227f0e32ffe5a727339d3fc6a7a' },
  { no: 306, fingerprint: 'ba7f6c317729d3ad24306e4388895f39c0009261685896b3d8fae606f8cbbf82' },
  { no: 307, fingerprint: 'cd68d78b05c9bd3aea0bbc098f4a804883e722c7349ce2df0c8876fc91a11b82' },
  { no: 308, fingerprint: '644690ef360192bcb77cb5cac54e1889bf9a39d54e1db50a8ee92a6800f004f2' },
  { no: 309, fingerprint: '949fdcade40ccbabe184297cbfe09ed0e1ad0d739b92018b177e2466432f138a' },
  { no: 310, fingerprint: '8b294fcf487cd0a04dabc2dc4806d2e566bee45433707bc2c5428993f09918ed' },
  { no: 311, fingerprint: '1804316fcfc73c8050b6af0516194027c47e78d1afcbbd4e5b9c13f0cd0473fc' },
  { no: 312, fingerprint: '06b40b9ee07935b3d50d0bcd5b278659354da7eba932c2d44cd70cc8b447cce5' },
  { no: 313, fingerprint: '2a05969e702f1b27faa4bbb21153403fbc7cc72014040f0a6d6cbe743df4326f' },
  { no: 314, fingerprint: '0526e4ab4a0e13231dff84df33a81228789a8378dcd7137de45fd18b487c8384' },
  { no: 315, fingerprint: '23bbadcf51caaead9f28dedeca1e4a62a0d0c4f7df0e7b5f67599ee4cf0d3e96' },
  { no: 316, fingerprint: 'f6020db8e616ad88eb26a207ecbea74ea6d3a05bbb90b12f220fef1ccccd4b69' },
  { no: 317, fingerprint: 'f1a77050a0a0aa51b6821d5a93b613a773cb51573b85ed26648bbef066aa5186' },
  { no: 318, fingerprint: '5bea20caad3c40961c56aa3db1a3487f439dcda687941810e5b18294a6b76a49' },
  { no: 319, fingerprint: '63ea7e2df60bc1cd9654c13a34a2cc3e46b758405ff9ac3d03d563be0a7f0601' },
  { no: 320, fingerprint: 'b13d5bbd32b79211336244983ba60a399fddbd68b59c844a7358fd0eadcb094e' },
  { no: 321, fingerprint: '3bd269777262b5fb592e2741efeb5d6105560a82295a12fbd57139e41f497659' },
  { no: 322, fingerprint: '080f54846087c8011a555796e6174388a6a0775ddd109f4c58ac3a6f7469b8c7' },
  { no: 323, fingerprint: 'e7b2625bb70668d025db5a339c3474fce8b3a838f3b392f5121133c257addf21' },
  { no: 324, fingerprint: '8e5492e9e3aa388c442de4b89d6a1fce8a254b74cb2f8c08aaa5c618b7e929fd' },
  { no: 325, fingerprint: '9c224351a21d242925ec04663caea3e5a8fa6b48289df1336343850cfcb5357e' },
  { no: 326, fingerprint: 'd06894cb088fa9a6197ae806ed8d1f7f92d0dcaba1a205510ab91757e108cb4b' },
  { no: 327, fingerprint: 'a1c4be8cd12b3a66adb52e58ab644bf1f87a3a2daa5831f59527c684ab065f2f' },
  { no: 328, fingerprint: '385dfb31a4d1ea964d649452af636aa4da99794d7985ecf4bafbaef3cc8d8f5b' },
  { no: 329, fingerprint: '2a37331120eed2f69fc1379b88d21550e909b5f9ad07de94ade555c673d44d4b' },
  { no: 330, fingerprint: 'b32b0ec1ed2eace8580a2d6308b4b575f9ead9fb43888e043c14def1ee00fd46' },
  { no: 331, fingerprint: '5b09197bc11727f0664c30110f5cbceb3fb67781a534c752a7b28d6deb071a47' },
  { no: 332, fingerprint: 'f8d704e474ed948db3bd18898d856fac9e09cdb00dc79b96f83f88b38e49be56' },
  { no: 333, fingerprint: '7b29b997aad75c8a381c1e4e15e6e5fd19882f99476e9b4a4376ba299f658803' },
  { no: 334, fingerprint: '6191205ce2f3cf08f3fa7c642e927821e9b99a4c01f23b4c533a1149ae1b3362' },
  { no: 335, fingerprint: 'e5de8e52ed8c5b312c36dd220bef1d2d30ee98d9fb323879808b78903505d070' },
  { no: 336, fingerprint: '1e786ed4bfe67ce9c0862d3bd00b8b7565195e7d10a06ce4520fbd21e1a461ba' },
  { no: 337, fingerprint: '6a073c50eb34d9679c14c30273c4f76ae6672d6b1cded6a01eb76ee56c2f482e' },
  { no: 338, fingerprint: 'f80a33662472946f0fe81ff49f968cf7cf5303c825f4fc15a834c1cadad4b060' },
  { no: 339, fingerprint: '3495863db9f5ce37ed26084d18d9222ef485bc9422fe213379342c3d895d7733' },
  { no: 340, fingerprint: '3d4b2b9edaed6b65cad13ef4241afd2334be080b18ef5bd437512d9061017d9c' },
  { no: 341, fingerprint: 'd39c26ec3f2a0a78530078fa43fbe2b66c40e5f6638851b59133bf1b5c8ff624' },
  { no: 342, fingerprint: '0ab59736ffc6943a146ca7af005647631d455a0de8c5c427a9ee94aea07d1121' },
  { no: 343, fingerprint: '2f6aa2687d099995acf81bb30eecb1f915a4611fcce231253a035258f8512bdf' },
  { no: 344, fingerprint: '2349142c1c0e399b6d98d2d9337d00f85acc049901ed50f515a0c61919a0bc2d' },
  { no: 345, fingerprint: 'ba1f30239a430c418af117b2e4c71e3c63c583d528f6fa042e50347f92a6c4cf' },
  { no: 346, fingerprint: '71e5dd91413c724443db838d70397bcabfdce057d997caf675053f1081b2eff5' },
  { no: 347, fingerprint: '588d932eef9bea9007de7f491e61d088218899e94cb7aabee9435cf1cabe46e5' },
  { no: 348, fingerprint: '05f9a7b099be2196bfb024a50784a6e0edd15e937b6f94e77fef0c170f197611' },
  { no: 349, fingerprint: 'ac40f9513125999193eaa055e1e6ae9ddb1bc9de62dd18de2c86c56c04a3ae15' },
  { no: 350, fingerprint: '9ba721c30c30686b10b6f46f9beab88ae5067a9a93f373a27d567514af2fc948' },
  { no: 351, fingerprint: '369171baa9a8ebfba141093fda0c66d78184a0e6de464a580c9eb899334c9662' },
  { no: 352, fingerprint: '22dbbbb4c67a5d1e83dbdbcf07ad44cdfeea57132eccc5f85601f08bc62f4386' },
  { no: 353, fingerprint: '91eb9fee8ec3387ed3bbea2a98974de46e782cfeb4a2a637d72471472ab301eb' },
  { no: 354, fingerprint: '74318ab13102d52e93c54b90c98e9c7216dfa3fb7cda2d24782ba13b62ded124' },
  { no: 355, fingerprint: '989fc7e10e75ae5bb554a16937b5a4be31c81c13ff408388a38ad4f53161cfa0' },
  { no: 356, fingerprint: 'a2694a3d0a1d74ffc3c8a08278e3087682a1302a4ae3b9f6dd5a1019bd559ef1' },
  { no: 357, fingerprint: 'ef7d838b6fb7f74f8a9945637779bf0ac4803adcf243a13d0054a7a323b7dc0b' },
  { no: 358, fingerprint: '800d990625da3d0e837b45da8a819a928f69ed0a69a6896da77ed10ffdfd2c5d' },
  { no: 359, fingerprint: '81ddf74cf2ac920fa1d592349c2a569f457d8b1b7023fba73f18550e061a6897' },
  { no: 360, fingerprint: '89101315239b1f5bfa8d621f56ea5b6d0301cf126cad31051f190e4f16ae7602' },
  { no: 361, fingerprint: '4b7ad4a2ccb1938a76832e5bb1c80291756d7ea75247d81eeab1e484bd67aee7' },
  { no: 362, fingerprint: 'ebd9dd59812f6a2ab426ade3c81519c77f67148ecd0b463be75b5c91e397337c' },
  { no: 363, fingerprint: '742f7c118f159f2876f7dbba5ed4b32c2a0220f92f5f06e0e38afd4ff0210b7e' },
  { no: 364, fingerprint: 'e283dfcbfa0bcd800976ce648ce6c79cda8c112c232411f7b8b356299cdfbc96' },
  { no: 365, fingerprint: 'a0caf3063ffc9e3ac30c31dc8e0796645bb0445f5ad921c1414627c46aea8b04' },
  { no: 366, fingerprint: 'f45da9e5affaf88b0e386aeab4808554c1b068115965fd3dedd0b826736eafe2' },
  { no: 367, fingerprint: '8210c8799ccedb1fdb0483bad82ff977f1f5b286f1dc5f21aa0303d95da2def5' },
  { no: 368, fingerprint: '04e7993fb644f67903e146b35f5dd97e1625026e4a26512b5f56ab0ae68f8a2f' },
  { no: 369, fingerprint: 'cb1a9e2b2acdca2b8e44fd54a0058445d69196be489103c9b8493c9001d0a43c' },
  { no: 370, fingerprint: 'de88a5b61cbac69e6951bfa11304964c1bd479e619fd277a8fde003e195d7b86' },
  { no: 371, fingerprint: '3de32c39b676799d23ce92f3f30daf9d0b7aa6c073f112c419c1e44bb119a66b' },
  { no: 372, fingerprint: '5832465a66c1f581d7e06a430c46e88be69333e7d2b728caa21eb98faa30188e' },
  { no: 373, fingerprint: '1f8b287a2d93684a499909caf0f499c32c8477ddfda6463ccf60955dbde87907' },
  { no: 374, fingerprint: '559f40c04940b75d1cdbd01530f65bde04d06140e3c57822282814cb7306fcc6' },
  { no: 375, fingerprint: '789356f4bdc752b15ce65a2abc699d479fca6d1049d0a617ca9d5abafccc4e81' },
  { no: 376, fingerprint: 'f6e017c1b23e3ae871682ef0f047163911daea6991830aafc15c36048af4de4c' },
  { no: 377, fingerprint: 'ef290748b15d168430c9a203fc0f6b9819d89fa51214ba4558fd64b8df50fb6e' },
  { no: 378, fingerprint: '4b8b919eadfc1214e65539703dc55f03d9c089df50b58eef929386392d24c189' },
  { no: 379, fingerprint: '7303bfd27a6aeff93b9703c0586e88eb2d2ec647466b41281edd5dc4b90932e0' },
  { no: 380, fingerprint: '1fac548264b282048315dc93c6c182bd306e44c8a09deb0a43ef161e3763338c' },
  { no: 381, fingerprint: '6bc456aec04840219a228123cd8dfef1139b7e09b928e23cd0eecafba1c18819' },
  { no: 382, fingerprint: '451438b772e9b3692d1a19d6a153596029fe3a910e8c9429dd33c7d51caa44e4' },
  { no: 383, fingerprint: 'e8a847b52c3bc2b1bffc6180a4857f705aa2abbfbbdef4bbb177fbb0f1e35467' },
  { no: 384, fingerprint: '9869a717fbe9b457d77d3c103bd69b79c6465aa4505c9e0d43f0970bc62fc617' },
  { no: 385, fingerprint: '7f8c84b24a1a8e8e9168723bf081487c7e8ea699178edf2bcf45829dbdda3e93' },
  { no: 386, fingerprint: 'bbd648e7d6f4db737934aed1c375fe612fa80add5ab208021ee245b408992b4e' },
  { no: 387, fingerprint: '9d2ce218ada3aee9d88465107f21806f45f047dd9f4dd7f05a84f0742aaaea59' },
  { no: 388, fingerprint: '92fb34323df06aa6515772ed16167945aa628def4b12b62fc4921db7b76745d4' },
  { no: 389, fingerprint: '8f014935a3e2cbf1903b8cb507217eab01063673bde5bb3fd7286bcd9667d3f6' },
  { no: 390, fingerprint: '21eb0fc40efe58e8cc3ee0fe67357edd7780b8629687bc59eec3d868cbdc4cc3' },
  { no: 391, fingerprint: '56af85b152bdf7dab6e0bf489298069850d3e51af3038070f53a2250f3a7fff9' },
  { no: 392, fingerprint: 'a2fe11fc34dc4ef7f5d55864e19d3ee6dc71f0e2df16127c279e08b75efd1e7f' },
  { no: 393, fingerprint: 'e96e3151e63ee2bba7a558b4da03478c735283c29ec126ac1b33cc86258bbda1' },
  { no: 394, fingerprint: 'e3f355e79fee6a93d4985bba8233e6b3dbcfa3b773622b84d2bda594ba2eafda' },
  { no: 395, fingerprint: 'c2f8085a90ef32f92256f535c7e1dde074af755143a62becb153672f2560552f' },
  { no: 396, fingerprint: 'df45653443ffe73fb9982053ca538751aa351e36f6ab91985f544421bffb6260' },
  { no: 397, fingerprint: 'c2f10603aa9c1252d3d6363e9334faafd435bf8caa8f76a1fb8c4562129665a8' },
  { no: 398, fingerprint: '26dc31a3ec8189913836e533f7d9b5879639757a51e498e7150fd1b90fc5c4a0' },
  { no: 399, fingerprint: '19f44982ebbcdf8e38fb4d8d6269876c93c34f9953d323ae4adfda68da2318c1' },
  { no: 400, fingerprint: '0c8760926f4b1f98b2bfe6d4d50fdc5c2cfd24d5000f3d443a561a8576c33645' },
  { no: 401, fingerprint: 'ce3880a25956aa94d2697d810fa8c9cbdc6aa2b5cbc2fd1eb63ee9e39c4530e7' },
  { no: 402, fingerprint: '7355ce35e7e585482efc3a01b939267ab38e49b26eacce618b47f438f6db76e6' },
  { no: 403, fingerprint: '72d1d517909b440e740b723a77f0efe65d1032ff53a9af8c8e258fb52d7e6f7a' },
  { no: 404, fingerprint: 'b414e705194cfbcde68eb0643029c20284b002c6087dc56bfc677f09bfe790fa' },
  { no: 405, fingerprint: 'c7c45e5fa84fff7c680c06202cf1889f6330c4de0c96c58a5395eaf4e8eec82f' },
  { no: 406, fingerprint: '28f033ce370e8bf7cddc8512b60fd48120a1e8b6090f5b408738c27440937eed' },
  { no: 407, fingerprint: '5e58136f07e05ec7f9bb67a36b16ca5b86a0f832e1b0cfc0faf8ed9e9e976705' },
  { no: 408, fingerprint: '574e2b20e9c70e7830fcf9bd146c45d9b2477cb25528a137f59fcfbbe4308cb6' },
  { no: 409, fingerprint: '4d685ddf7190ad40956d24d5483ccd4bf73e7b2c210f8ac1704417f3d83ae02c' },
  { no: 410, fingerprint: 'fcefb861b0775b0e4eb9931a752136d0e44b689d8506429bac67f48145f54557' },
  { no: 411, fingerprint: '14ce3ae61e2b637fbe42d0f24e68fbf0f36ec841637fdf08605ddb42d2847ea6' },
  { no: 412, fingerprint: '0c0618f7c54ec206bdd14c1e342de49dd814dc9f70766799141b25efe276621b' },
  { no: 413, fingerprint: 'd5a404f0d4ef38c7516fab68fcfcf84a2e731e43ff719360142b50c06a38cfe2' },
  { no: 414, fingerprint: '0d2c7c2d91c5749a906f598fff222132e7db6cd6b1299b6dd1599ff2cc5c1dce' },
  { no: 415, fingerprint: '144292e3343e7dc182970af3f44c37e01810fc82a854e8599a5ff2e7be3f0b86' },
  { no: 416, fingerprint: '7b5fcd0f4b6a0927d4d12cd32b11ad75ddddddb4cac510b57949ef80d803b2d8' },
  { no: 417, fingerprint: 'e3a638bf9c25fad51f0b36a01d6b97dce71df621acde3e68dd143ec7a756fbfb' },
  { no: 418, fingerprint: 'e15b0e112963f13ed52a70261d39900d3b9f4073f8cab8bcc43795220d393198' },
  { no: 419, fingerprint: 'bca206832b4e7268c0cda4e922bf4357525c2c1ea3390fb1c3ba60810ee79726' },
  { no: 420, fingerprint: '5a1d2230c0cf7ce140343e5b25cc982f485aaca916586db2ac5be5f1cc731bf7' },
  { no: 421, fingerprint: '3051fd3ff7bbc5d18971f1a40fd4eae399d199f7d7079693bcefeba057ef05f1' },
  { no: 422, fingerprint: '8b7c4e7886ecef44af48735f80d0babab425cc21b63e4fab8cdc2771db67d252' },
  { no: 423, fingerprint: '0f5a4863a1515b18e5a92b27b621cd6494a09a3cd879abaa3a45a0b049fba956' },
  { no: 424, fingerprint: '19d339915afdb31f061d6044173bcea42b73ec339f0283642b5e9fe29930a508' },
  { no: 425, fingerprint: '3a7f80a9e1adcaae010f1f8a08866f85c3fc9d9bdc8553aba19a9b13105a9306' },
  { no: 426, fingerprint: '85349e549eea0bb37ad7057b81132f6f7850f619f951a7ba52e15d04986c8352' },
  { no: 427, fingerprint: '83e0b4baa10ac90e4f7d3186bfe4c7ba2d46cff3df9a2cd42cfefce4e9937d3b' },
  { no: 428, fingerprint: '1f776b47f44e885c38b07a2c9eeff9072a4a00f493598361e04f9a7b86f8fe11' },
  { no: 429, fingerprint: '2053ab423a3666531376febbd9be78c79af89109a96c5a1137a3e93707a71699' },
  { no: 430, fingerprint: 'f30ff022e5cf103885ec913dc63a1697d30f14696cf9df014f73ae12b04cafe2' },
  { no: 431, fingerprint: '5c7b0e5a334985f47d76de07311cb917f4d5a441bc087079db6d3c1123082736' },
  { no: 432, fingerprint: '1bc34138ded9b9416e494e5c539c40a6b6eb93aa40f5cea8f13878482c902c9b' },
  { no: 433, fingerprint: 'eeab6dad093757b8b93956934c3e0ebb142c0a1660d2c5bb9a833c3fe1eb61b3' },
  { no: 434, fingerprint: 'e4415ad8623c932cee09c4cf6ba6294d1c0b26102c017bde61e954366acaa84a' },
  { no: 435, fingerprint: '105552a7f56ddb4b9032b3a7a22b10f88b2acbfc8f18d5937ccf634b1f06d8e6' },
  { no: 436, fingerprint: '537c344017476252980f9c8f38674c0158fcfaa89e13b77409906e9b3d266ea5' },
  { no: 437, fingerprint: '545d2a2a8388ab57e99bb11b25ac39f1269147e11074936038faaef0d5399990' },
  { no: 438, fingerprint: '30a3e6ce138c41c95ccd0e8ff3340caecd5e4df3fdc9c92c608220174feb222d' },
  { no: 439, fingerprint: 'a9acd633e208bb5b5ae5b6c388d8f8bdf81dce962628c0200c82dc177034227d' },
  { no: 440, fingerprint: '4bb5dffef24d29d424bb8f8e3de2d735def8db28e5809b6b132e1dc482b6d838' },
  { no: 441, fingerprint: 'f6155dd6908f801866a14c5a59cb9f289da213c1e0a1eb5b2b1350d3e3e46f2f' },
  { no: 442, fingerprint: '701f2c5992a001710aa73ebb292b6d27f852bad111e9c3df917b08078b6d4320' },
  { no: 443, fingerprint: 'f6d0d59151384444a52da2711514688cfc54aae7fe825b43361eec7cc43f521a' },
  { no: 444, fingerprint: '3b8880542ad0a334fe95e0ed15bfdfb2e77b7c3d2e39affebfe57b12a6a06095' },
  { no: 445, fingerprint: '6a35a4e86297ce7667b000af4d86bee744f3957c736767aed74015fa971412ad' },
  { no: 446, fingerprint: '84403b5ccf6486da848fce316f9883f6b735ea5ada8d480e00b2fd8b8c3e5196' },
  { no: 447, fingerprint: '526220c44e1179e498e3833f05c7e1b9e755d2bdc97f08706c63cf24f218393a' },
  { no: 448, fingerprint: '2ef28485140eca29ce788448c272fb27e14cc3f8309ff576ebc666dc3d2b3549' },
  { no: 449, fingerprint: '7f964d9e441aa12271df70cf3f94b162ea830c3cc784ff1665a961af98a1c3f6' },
  { no: 450, fingerprint: 'd78ec6771cd1e4e471b42a17551cb8b30c93eb4e1a303f253d4fecf96a1930f0' },
  { no: 451, fingerprint: '93dc135241aeadbd5a677888adaceda57105ec752e88dc589fbdb14562e2f625' },
  { no: 452, fingerprint: 'ee4c2a101c35968e377c047a04459d37b6e2bbd9251c3f16b6f25c4698a22cd8' },
  { no: 453, fingerprint: '0075540171d91b00580f42d154f900f623c3780e922d141560d20cca2796ecd8' },
  { no: 454, fingerprint: '9a7131ee9672648e036d435012b60dfeed6fd18f14cc278adca9f5259870ac83' },
  { no: 455, fingerprint: 'bd46936beb7a80e4429a188c710e0f96a190a30663cc14b035ec9e25ed85b7ac' },
  { no: 456, fingerprint: '65f243f6d4335e297e9bd2532da885b3117cfd6f685794a2f263e7a257fc41cf' },
  { no: 457, fingerprint: '4fcb07efb9895168ed89ed60e938a8db8e17f35e1790558d1bf090acf7023ce9' },
  { no: 458, fingerprint: '2ab862ebd2378f7fe9a2b0c80cb967f72a513cc0cde5cf350bc67c055ba57e11' },
  { no: 459, fingerprint: '2add47e8553cd7b9b2324aca7effc9026b9f9d227613e763b6bc6ee8ce87cfeb' },
  { no: 460, fingerprint: '97abdaca53ebce3c74544f38e36517ff9d34773342bfa342467bda090a3fbb15' },
  { no: 461, fingerprint: 'eb6c6b3288b0926f43d7b3ad830cfb22af803a738388e066d42ad04b4642a733' },
  { no: 462, fingerprint: '76f534bd88811593dea424a8106940835729c5edcf2b876a631f47a72d5156a2' },
  { no: 463, fingerprint: '5eae05bbe08bb4dacbf3637c30a041dd03edd96240363f43f7b2530d03738731' },
  { no: 464, fingerprint: '2dc9dde760662bea6885730338fb0d27ab01f58bc44132cacf0a8dcfc41563b6' },
  { no: 465, fingerprint: 'ab9d6cb21fd12aab9fe8137ee5bedaa5cea71ad1c6091031fe9a326b3fed2249' },
  { no: 466, fingerprint: 'd8f923334ac0adca33002ccd253e2a3b82e67b870de0435223a21400c6e91692' },
  { no: 467, fingerprint: 'd12662355dbd07c29773d2e38b202182068a646bb1f69c55c4d9109f34229c77' },
  { no: 468, fingerprint: 'd75365878c5355d7d8b1ffd9607ec85028ec34dbc7a6fb51165a360c548242e2' },
  { no: 469, fingerprint: '441265fd36ec4bce1e1709aaf3f4eb0dca55be49018c6bca318c916412e1ca26' },
  { no: 470, fingerprint: '192254377a0c113e005e430a39802429369cff273635aab3de4d1bc7b7754753' },
  { no: 471, fingerprint: '481d08f41d928b0cc05be9d87d3d7d7b1cd0024c64ef19bec8ec8d3a21c22022' },
  { no: 472, fingerprint: '408d38aa5f06991ae71d4c136d2208055b74cffe15c12c07630936dc13956cc6' },
  { no: 473, fingerprint: 'e9d01b67170db1db642b62547932765ce137bdaea4a9ad812887fedc4455e11b' },
  { no: 474, fingerprint: '1ccb36269d9376ab44b39bb9e0ce50c54e0388d37f2960b9fe85ddd4554404bc' },
  { no: 475, fingerprint: '8a3a6e05d0f0e875e6037f69d54f6dc1be84d238aed552c54028ffc9b7750d07' },
  { no: 476, fingerprint: '54eb5b3f5e2d08b084a922d896d38ad36e3f4fcd12137765bc5cee50f8d0df1c' },
  { no: 477, fingerprint: 'bf0e25a21a05676554a810d0e19a2fcd255fa02d5e25f6d57ecdc3d789869908' },
  { no: 478, fingerprint: 'ce765c1b06e50de2cd31d9d9454fda72c8b1047b192b8e2a54af0a87fc750988' },
  { no: 479, fingerprint: 'be588413d66368e21f258253da44b8e9f15d71dd5679e9268f8c09f551945f7f' },
  { no: 480, fingerprint: '289cb6cfc982db673cd580c6bee93f35a9b05f0c18f5a4d9f88eb515efcebefa' },
  { no: 481, fingerprint: '148695558b65a3e1b69b66c2ae15cf7e30c0cfd64e0182e0e9c853afa78f2f45' },
  { no: 482, fingerprint: '59a457ca428451a2d6f7256618d70e5f7f1f07f3b6e07696494cd00781ca52d4' },
  { no: 483, fingerprint: '0dfdc7385e67df9bbcd3885130ae15981ccbda5d6d285f19c5afc7742e3f08f8' },
  { no: 484, fingerprint: '222fa6f39e7ec0f4f461d251e7f018f831672ace159ed7e24172a4e9049b1c93' },
  { no: 485, fingerprint: '4325aeb094a3a33e5dfb27a27922a5f32965ab54788a7422b74089cd464500d2' },
  { no: 486, fingerprint: '3c4f496114f201dd41ecec3c9e9e3248b6e3578e672d5d65970a3d0b5c7851d3' },
  { no: 487, fingerprint: '78920f7ae0d2ffaf8fd09a1ca9a35bfe08e15b87f9820f7fbaeeb052e470dccf' },
  { no: 488, fingerprint: '4b18d8195a40e49c052ff283bbdeebd055122b413412cfa9188ff6a541338007' },
  { no: 489, fingerprint: '71f4260d3b0b7ce08966f22dbeafe6b8b7ece8809fceee7b63f5d46d980e0b42' },
  { no: 490, fingerprint: '3328e73a2145212a5ded8304b4c889af3288b52dd56fb25ea429ff130a0f5692' },
  { no: 491, fingerprint: '41282d5e3f58b394da0c0a53f7eaffa161852a117db15fac86de984bb18564aa' },
  { no: 492, fingerprint: 'caf480794a69f4b3e9270171da185d4767bf682d662f44fe3538749bc9bc4fca' },
  { no: 493, fingerprint: 'da96724398fa305c6315a1a3be45a1104a1cfe42c2250b12e9b8924eca30aea7' },
  { no: 494, fingerprint: '7389301b845048e732998ad8df47505b5f3e24f410a97fb1b903bcdd7049728a' },
  { no: 495, fingerprint: 'e81cb538a140fb7e7d25ed73a2a2f76851512aa22cd8d1647c29503bcb3d2786' },
  { no: 496, fingerprint: '834e6ac2837e7222a12bb8e00bb27f85fc645052ad756e95334645e85796b05e' },
  { no: 497, fingerprint: '2019bf5d502eacc99feb4a26dd79457411de55cc7587acc4eb4b0437d75b6f22' },
  { no: 498, fingerprint: 'b461ecd9043790790f219dbe48dc3a446b97999884738d2918b762bcf32c3a1a' },
  { no: 499, fingerprint: '4ce5d5cbfaf810f6cb7da8de4293f5906ce7708915ce214e1a756ff85c0b77fc' },
  { no: 500, fingerprint: 'd2a6a9c8a4874e259b05bbd6cf364b9c2003c23d8f8e538eaae3a229a44bdbc9' },
];

/**
 * The number the next new member code gets. The script keeps it up to date so that a number is
 * never given out twice, even after lines were deleted. Leave it alone.
 */
export const nextSimulatorCodeNumber = 501;

// =====================================================================================
//  4. THE ADVANCED CODES
// =====================================================================================

/**
 * The list of the advanced codes that work. An advanced code opens EVERY example: the ones
 * for members, and the ones on list 2 above that nobody else gets to see.
 *
 * It works like the list of member codes: one line per code, with its number and its
 * fingerprint - never the code itself. The plain codes are in the CSV file that was written
 * when they were made. There they are numbered A1, A2, A3 ... (with an A in front), so that
 * the two files cannot be mixed up. Each line below ends with that number.
 *
 * TO CANCEL ONE ADVANCED CODE: look up its number in your CSV file - say A7. Find the line of
 * THIS list that starts with "{ no: 7," and ends with "// A7", and put two slashes in front
 * of it:
 *
 *     // { no: 7, fingerprint: '...' }, // A7
 *
 * Deleting the line works too. (Mind the list: "{ no: 7," further up, in the list of member
 * codes, is member code 7 - another code, of another person.) Once the site has been
 * redeployed, a browser that had that code saved locks the examples again on its next visit.
 *
 * TO MAKE MORE ADVANCED CODES: never write lines by hand. Run the same script with --advanced:
 *
 *     node scripts/generate-simulator-codes.mjs --advanced --count 10 --out ~/Documents/more-advanced-codes.csv
 *
 * It adds the new lines at the end of this list, numbered on from the last one.
 */
export const advancedSimulatorCodes: { no: number; fingerprint: string }[] = [
  { no: 1, fingerprint: 'afb25ee40a470e258bc91029028a1eea1532bc7bf23903e80a3aab024a16b963' }, // A1
  { no: 2, fingerprint: '8af443ff08e12fa902684d1cf7451da3cb5f60e818dcf00be900c5d19b1daf0b' }, // A2
  { no: 3, fingerprint: 'e8747e909f10d6f6b053256858694478decd2084db78a3f147ee53645ad66e3e' }, // A3
  { no: 4, fingerprint: 'a7b81d0dba263c90a7a6697bb6a6c280452b3f68f43456acbfeaf053324c3d9b' }, // A4
  { no: 5, fingerprint: '62f4f4c901f100d987d46962ea2f3054ad9b9f76280797f8ea26b805dcd74dd7' }, // A5
  { no: 6, fingerprint: '5444cd6c7fe52c97f3f6f5e7f4741479abe786d515a4788a068e826f9ea818e1' }, // A6
  { no: 7, fingerprint: '440c18cd4fb6558bb5d68b379cbd4fd3a23ed0e471d2800aa7d06f93ae172a23' }, // A7
  { no: 8, fingerprint: '064e8043a170d16732fc4005a86f7a451ec0d6210043e00b16e0c39eb1a45ef9' }, // A8
  { no: 9, fingerprint: 'fbcd87a326678c4f8e19385a1fe503719e976e3dbacbe51170fd855fb9556dd1' }, // A9
  { no: 10, fingerprint: '0ae1619cafd6b57365d7bed3efd8a5cbaa3671c49a3343560ab4093a028e1542' }, // A10
  { no: 11, fingerprint: 'd34c04846c872ae6381e04670cbc55c9ecc9905890c74a679b282505c5dbba2b' }, // A11
  { no: 12, fingerprint: '35fe9cce8f92a270e7fcde126ca68523dfe28b3251fefdd221b05316642fcb4e' }, // A12
  { no: 13, fingerprint: '0b85421ae3031128cdb1a82b8882f785020c92dd1d7499824bd1dee668444013' }, // A13
  { no: 14, fingerprint: '02b6871fc767ff8d710fb0dfab907f0ee627fb08b0197d8dbf68ba3bb786e047' }, // A14
  { no: 15, fingerprint: '25eeef362e4ee2df91e0940c2ad737eb21330e6ddabc7c9a477a3d87ccc85e1a' }, // A15
  { no: 16, fingerprint: '228e3cebefa165961f5176e407460c1d88dc366bcb6aba5db7a6ecc43e9d1a73' }, // A16
  { no: 17, fingerprint: 'b75009bd10981c28fbb8711ea17f859602ff43dd4d81986087acf3ead954bd38' }, // A17
  { no: 18, fingerprint: '4140af01b6d283ca527b32ff569e7cbf71147005dd6ccda759a64e96926818d6' }, // A18
  { no: 19, fingerprint: '22d846f5ce0ed92321aaea18cf28e563a63fcdd935fad733e5812be2a52c995b' }, // A19
  { no: 20, fingerprint: 'a0dbf5504651d8f163b3aec3ab665cd4a8e9f82750f774f16f4e931f13d64c63' }, // A20
  { no: 21, fingerprint: 'b92a9cf6ae4919cc45285a52681fb4d1d9e25df7f516851bd15fd638275aad20' }, // A21
  { no: 22, fingerprint: 'ed852f9f3f15a935055092ba3088f38f909d0f5eed9d5e6f3ee0e925cbf1145c' }, // A22
  { no: 23, fingerprint: '8ff360e1a47505c265eb63642c057f003543c35dc066c1294ff7bad37033cc8b' }, // A23
  { no: 24, fingerprint: '8c6de017960827286780109bfeab8716ae2da9a26cc5ddccef4955124e6cbde0' }, // A24
  { no: 25, fingerprint: 'af1bcae9725dbe366cd436a2809b3123e21d01c6803709f56ef9af65176e4d8d' }, // A25
  { no: 26, fingerprint: '4ac01ad42bcefa88f8490b12b796c8a02395932d220ce3071abecfe8c00b0a66' }, // A26
  { no: 27, fingerprint: '3bd5012a3c100f9bcf3444ffba06ea67d1d7f4fb526f9a0601b08f5b1493f615' }, // A27
  { no: 28, fingerprint: '3498102ce2697038ae6c8a6fd197cacc4c7077c040a6756e3897cabfb7dca1c5' }, // A28
  { no: 29, fingerprint: '2bf3c017c552af31c98e99b5314dabd34e0491b3f2bd89e39472cb4598d5e3b5' }, // A29
  { no: 30, fingerprint: 'fbcb22424631b5349a8b3406d6fdcf3dd100799c98f8210fbecd4deb2b4a815c' }, // A30
  { no: 31, fingerprint: '3417815fa9f75ac26cd92137fa33b56069c284a0e183710bbdcee52bae861f69' }, // A31
  { no: 32, fingerprint: '04f6cb6fa41292f808bc76394377243711363809ff7155fc4704aa24401e5c66' }, // A32
  { no: 33, fingerprint: '4ab4d19b2be9b578692935268c728cc93ba56e9b924a069a58ef6c63eebf3371' }, // A33
  { no: 34, fingerprint: '4465506af47758b1d58d42ad37fe97b6bea65b1288caf30c96608f993690b4a5' }, // A34
  { no: 35, fingerprint: 'd0078a046811f1d760c2ffe332931ae23c78db71484ff59406ccb29d71cc0c28' }, // A35
  { no: 36, fingerprint: '7295de5b2a047cfc0589aeda332a1fa7bd59230701e83cf13bc1803072cc4084' }, // A36
  { no: 37, fingerprint: '15f813423345d03dd413c8e4edd576b29b1459521fa5130770e231aa1c6da3ae' }, // A37
  { no: 38, fingerprint: '823620dab68db7f9bb3eba144464230e4ea0ac8824b633af37e76258825b8971' }, // A38
  { no: 39, fingerprint: 'c7a9da395cbea08422537f3dd0924668c320a0ac00b60ee25d73271acd1f9b74' }, // A39
  { no: 40, fingerprint: '71d79d41dc1c9febe8e3f072f449f21643d453ec1efcfd758af2b5b48e331539' }, // A40
  { no: 41, fingerprint: 'aa2f2b43f7397acfb375f950bd0b2d588f4d8cd3a942ee208d45b745bd2f6112' }, // A41
  { no: 42, fingerprint: '51751910a34a60b3433e8dfae78ef28e5490678c4a4d51ab3a46e81d8b4bf512' }, // A42
  { no: 43, fingerprint: '99d63070a130f6c7a37411bcfa321c6f9245935534862fea48179a442dd73dab' }, // A43
  { no: 44, fingerprint: 'f9fec72e7b5701b06e00e06519a2f124831b7d6043bc530053f4beaac333cc6c' }, // A44
  { no: 45, fingerprint: 'db5ae0e9aad15788a90d4c05d700a6b41629efa92982fa09a7928392cc94f91c' }, // A45
  { no: 46, fingerprint: 'f1282a958ea770f543fb8b858ca5bbb101acd3c9def41fe305d6c72576b6508e' }, // A46
  { no: 47, fingerprint: 'eafa0ac8e00db11a6334f15f1a8626118e41dc591bc6bc39e0c5aa9ddc583e3f' }, // A47
  { no: 48, fingerprint: '9d3d0008eec8d5db436907a16b691cd720d1d42d8f9d8aa3792f935d028780e4' }, // A48
  { no: 49, fingerprint: 'c65f3ea0faa20c4330f47e46798349b615e5163d84a86195b62e6f62a4b0ac1a' }, // A49
  { no: 50, fingerprint: 'b130ddbc072fba0ffdb191903f331a10652fefd45c8b9daf0ad00f0b7ae5a787' }, // A50
];

/**
 * The number the next new advanced code gets (A1 is 1, A2 is 2 ...). The script keeps it up
 * to date so that a number is never given out twice. Leave it alone.
 */
export const nextAdvancedSimulatorCodeNumber = 51;
