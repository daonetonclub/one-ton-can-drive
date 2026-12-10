# One Ton Can Drive: Plan

This file is the source of truth for what we are building, and the living version of the spec. It wins over the original spec PDF and the mockup, which are kept unchanged for reference. Decisions and their reasons are in `DECISIONS.md`. Every change to the plan is logged with a date in "What changed" at the bottom.

**Status (9 December 2026):** Phases 1 to 4 done. The first-donation email is built and tested, switched on for test ids only until it is turned on for everyone. The "Give money" page was dropped (decision 32). Phase 5 in progress: the real roster (459 students, 40 advisories) and 84 faculty and staff are loaded, and Ben has done his own test run. On 7 December Mr. Beck found that the roster reply was public, so the site went offline for two days and came back on 9 December with names behind a club code in the QR address (decisions 35 to 37, approved by Mr. Beck). Practice run 1 is at the club meeting on Thursday 10 December. The public board shows 0 lbs until real donations start. Live: home https://daonetonclub.github.io/one-ton-can-drive/, donate (the QR address) .../donate.html, leaderboard .../leaderboard.html, How it works .../how.html, hallway screen .../leaderboard.html?tv=1.

## 1. The Google Sheet

Private. Owned by the club Google account. Only club organizers can open it. The website never reads it directly; Apps Script does.

### Roster tab

Now holds the real Upper School list: 459 students from the registrar's export (S001 to S459 in last-name order) and 84 faculty and staff (F001 to F084), by name only, except one staff email that Ben added for the email test (decision 34). Loaded with `importRoster` and `importFaculty` from `_import_registrar_2026-11-10` and `_import_faculty` tabs, which stay in the private Sheet. The fake test rows were first moved to `_archive_test_*` tabs; on 30 November Ben removed those tabs and all practice donations himself, so the Sheet holds real people only.

One row per person who can donate.

| Column | What it holds |
|---|---|
| `id` | A code that never changes: `S001`... for students, `F001`... for faculty and staff. Students never see it. |
| `name` | First and last name, as shown on the site. |
| `grade` | Bare number: 9, 10, 11 or 12. Blank for faculty. |
| `advisory` | Advisor's last name, spelled exactly the same everywhere. For faculty: the advisory they advise (filled by `markAdvisors`, decision 44), or blank. |
| `email` | School email. Never leaves the Sheet. |
| `type` | `student` or `faculty`. |
| `first_emailed` | Date the one-time first-donation email was sent. Blank means not yet emailed. |

Until Phase 5 this tab holds a fake 20-person roster. The real roster goes into the Sheet only, never into code or GitHub.

### Donations tab

One row per donation. The site only adds rows; it never edits or deletes one. Organizers fix mistakes by hand.

| Column | What it holds |
|---|---|
| `timestamp` | When it was logged. |
| `person_id` | The Roster `id`. This is what every board counts by. |
| `name` | Copy of the name, so a human can read the row. |
| `cans` | Whole number, 1 to 50. |
| `source` | `student`, `faculty` or `pool`. |
| `note` | Why a row was changed by hand. |
| `flag` | Set automatically for 25+ cans, or three or more entries from one person within ten minutes. |
| `reviewed` | Ticked by an organizer once a flagged row has been checked. Changes no numbers. |

Flagged rows turn red with conditional formatting. This tab is the organizer view.

Each new donation is written directly under the last row that has a timestamp, and only that row gets a "reviewed" checkbox. (Checkboxes on empty rows make Google treat them as used, which pushed early test donations below row 1,000.) The Sheet's time zone is Eastern, the same as the program's.

### Config tab

Settings changed without touching code.

| Setting | Starting value |
|---|---|
| Launch date | `launch_date`: 19 January 2027. What the site shows: the home date pill, "Starts Jan 19 · N days to go", the day count, the pace line and the hallway screen (decision 33). |
| Start date | `start_date`: when donations start being accepted. 19 January 2027. **While building, set to the day setup ran (7 November 2026) so test donations are accepted. Change to 19 January 2027 in Phase 6.** |
| End date | 4 March 2027 |
| Goal | 2,000 lb |
| Milestones | 500, 1,000, 1,500, 2,000 |
| Pounds per can | 1 (correct after the food bank weighs the first pickup) |
| Full names | `full_names`: **Off** (decisions 35 and 38), so the public boards show "Ben M.". The technology office asked to keep the last initial, because some families have special privacy requirements with the school. The name picker on the donation page shows full names, behind the club code. |
| Email after every donation | `email_every_donation`: TRUE sends a short "You just logged N cans" email after every donation after the first (decision 42). Covered people only (`first_email`). |
| First-donation email | `first_email`: TRUE (everyone), FALSE or blank (no one), or a list of ids such as `F007, S123` to test with only those people (decision 34). Now set to test ids only. |
| Bin locations | `bin_locations`: one bin per line in the cell (Ctrl+Enter / Cmd+Enter), detail after a dash. Now: STEM and Humanities Building, Learning Commons, Kirby Gym, with two boxes side by side at each. Shown on How it works. |
| Most wanted cans | `wanted_cans`: one line per item, shown on How it works as "Most wanted cans" with 🥫. Lines starting with No, Please skip, Skip, Don't or Do not get 🚫 instead. Now TABLE's list (December 2026): tuna or chicken, vegetables, beans and tomato sauce, all low or no sodium, and fruit with no added sugar, plus "No glass jars" and a "Please skip" line. |
| Club code | `access_code`: the code built into the QR address (decision 37). Without it the server gives out no names and logs no cans. Never written in any committed file. If it leaks, change the cell and print new signs. |
| Site on/off | `site_offline`: must be FALSE for the site to work. Missing or anything else means the server refuses every request (decision 36). |
| Food bank | `food_bank`: TABLE NC (decision 26). Shown on How it works. |
| Food bank link | `food_bank_url`: https://tablenc.org/. The food bank's name on How it works links here; only an https address is used. |

### Contests tab

One row per contest. Adding a contest means adding a row; no code change. The main boards (grades, advisories, top students, faculty) always show. Each contest gets its own separate board, shown only while it is running.

| Column | What it holds |
|---|---|
| `name` | What students see, e.g. "Most cans this week". |
| `start` | First day counted. |
| `end` | Last day counted. |
| `scope` | What competes: `student`, `advisory` or `grade`. |
| `filter` | Who is in it, e.g. `all` or `9,10`. |
| `description` | One line shown under the contest name. |
| `prize` | Optional. Shown in the Live contests box; blank shows "Prize: to be announced". |

Every contest board is the same `standings(scope, startDate, endDate, filter)` call. Because every donation has a timestamp, a contest can even be added after the fact.

## 2. The donation flow

One QR code for the whole school, on every bin. It opens the donation page with the club code built into the address (`donate.html#c=CODE`, decision 37). The page removes the code from the address bar, so nobody types anything and the code isn't shared by accident. Logging cans needs a fresh scan every visit (decision 41): the phone remembers who you are, so a scan goes straight to "how many cans", but reloading, the home page's button or an email link show the scan message instead. The phone keeps the code only for Find me. Without the code (a typed address, or the home page's button on a new phone), the page says "Scan the QR code on a One Ton bin." No login.

### Screens

1. **Grade.** Four big buttons (9, 10, 11, 12). A smaller "Faculty and staff" link.
2. **Advisory.** The advisories in that grade.
3. **Name.** The people in that advisory, with a search box, in full names. Only that one advisory's names are loaded, and only with the club code; no reply ever lists the whole school. Names come from the roster only; no typing a new name. Staff not on the list see "Not on the list? Tell the One Ton Club."
4. **Cans.** Number box, + and − buttons, quick values 1, 5, 10, 15, 20. Note: "50 cans max per entry. Brought more? Log it in two entries." Honesty line above the button: "Please count only what you actually brought." The box does not rewrite itself while typing; it tidies up when the student leaves it.
5. **Done.** "You're in." with a confetti burst in the site's colours (about 2.5 seconds, from both bottom corners and the middle; skipped when the phone is set to reduce motion). Rank before and after, how many people they passed, where their advisory now stands. A quiet "Something wrong with this entry?" link that opens a panel with the club's email address, Copy, Open in Outlook and Open email app (a bare email link did nothing with Outlook on the web).

While a save is under way, the button shows a spinner and "Counting your cans…", so people can tell the tap worked. Letters in the cans box get "Please enter a whole number of cans."

### Repeat donors

After the first donation the phone remembers grade, advisory and name (browser storage only). Next time the student lands straight on screen 4 with their name shown. That screen says "Use your own phone. It remembers you next time." and has a small "Not you? Change name" link that goes back to screen 1.

### Messages on the cans screen

| Situation | What happens |
|---|---|
| Empty box | Blocked: "How many cans?" Never logged as 1. |
| 20 to 50 | Confirm first: "20 cans, nice. Just checking, is that right?" with "Yes" and "Let me fix it". (Number matches what they typed.) |
| 25 to 50 | Same confirm; the row is also silently flagged. |
| Over 50 | Refused: "50 is the most you can log at once. Log 50 now and the rest as a second entry." |

### Talking to the server

Every request is a plain web address (GET, details in the query) through `ONE_TON.call` in `docs/config.js`. A POST body can be dropped when the browser is signed into Google, which showed up as "Unknown action" after a save. A garbled reply to a save shows "That didn't save" and the retry reuses the one-time code, so it can't make a second row. Style and script files are loaded with a `?v=` version number, bumped on every site change, so browsers never mix old and new files.

### Before and after the drive

Dates come from the Config tab. What people read uses `launch_date`; accepting donations uses `start_date`. Before the start date the donation form is replaced by "The drive starts January 19. See you then!" After the end date it is replaced by "The drive is over. Thank you! We collected [total] lb." The leaderboard stays visible either way. To extend the drive, change the end date cell in Config before the drive ends; the form, the pace line and the closing message all follow it.

### If saving fails

If the connection drops, the student sees "That didn't save. Your cans were not counted yet. Try again." The submit button is disabled while saving, so a double tap never makes two donations.

### First-donation email

Built 7 December 2026 (decision 34). Controlled by the Config `first_email` switch, checked on the server against `first_emailed`, never a browser cookie. It goes once per person, ever, after their first donation, from daonetonclub@gmail.com, subject "One Ton Can Drive: your first donation". It says only: "You've logged [cans] cans under the name [name]", in the site's colours and fonts, with a "See the leaderboard" link and "Wasn't you? Email the One Ton Club" (opens a prefilled email with the subject "That wasn't me"). No confirm button; nothing in it changes the Sheet. The done screen says "We also sent a short note to your school email." only when an email actually went. If sending fails, `first_emailed` is cleared so the next donation tries again. Emails can take a couple of minutes to arrive. The club Gmail stars and labels "That wasn't me" emails, and an organizer fixes that row by hand (cans to 0 plus a note, never a deleted row). Editor-only helpers: `allowEmail` (gives the script permission to send) and `whyNoEmail` (explains why someone would or wouldn't get it). Tested by Ben on himself (one email, none the second time) and by Mr. Beck, whose copy went to junk; he has since allow-listed the address. Turning it on for everyone is still to decide: a regular Gmail account can send about 100 emails a day, and anyone past the limit gets theirs on their next donation.

## 3. The leaderboard

Public and read-only. Works on a phone and a laptop. Every number is computed from the Donations tab; no total is ever stored. Standings are cached for 5 minutes.

- **Tracker** at the top of every view: progress toward the goal in pounds, milestone marks from Config with a ★ once reached, "N% to the ton · next milestone X lb", and the bar keeps going past the goal instead of stopping at 100%. When the page opens, the bar grows from empty and reached stars pop in; the 2-minute refreshes just move it. No animation when the phone is set to reduce motion. The same tracker code (`docs/tracker.js`) draws the home page, leaderboard and hallway screen.
- **Pace line:** "[X] lb a day from here reaches [goal] by [end date]. Yesterday the school brought in [Y]." Turns amber when yesterday fell short. Follows the Config end date.
- **"Everyone brings five":** "There are [student count] of us. If everyone brings 5, we hit the ton." Computed from roster size and goal, never typed in. Counts students plus faculty and staff, since both count toward the ton (Ben, 10 December): "There are 549 of us. If everyone brings 4".
- **Disclosure line** under the tracker: how much of the total came from faculty (and from the money pool, if any pool rows ever count).
- **Advisors (decision 44):** an advisor's cans count on the faculty board, their advisory and that advisory's grade, and once in the ton. They never change "N of M have donated" and never appear on the student boards.
- **Big donations (decision 43):** 25 cans or more count nowhere until an organizer ticks `reviewed` in the Donations tab (up to 5 minutes to show after ticking). The donor is told "They'll count on the leaderboard once the club checks them."
- **Only donors:** the reply lists only people who have logged cans (decision 35). Nobody with nothing logged appears on any public board.
- **Boards:** Grades, Advisories (with "7 of 12 have donated"), Top students (top 10), Faculty (separate; faculty never count on student, advisory or grade boards). If people are tied for 10th, everyone tied is shown, so the list can run past 10. Tapping a grade opens its advisories; tapping an advisory opens its students. The back link remembers the route.
- **Contest boards:** one per running contest, from the Contests tab.
- **Ranking:** ties share a place (standard competition ranking: 1, 2, 2, 4). Places 1 to 3 show as 🥇 🥈 🥉 everywhere, #4 onwards as numbers, and anyone with nothing logged shows "–" instead of a place (decision 29). Tapping a person in the drill-down, Top students, Faculty or a student contest board opens their Find me card, with "← Back" to that board (decision 30). "Move up" messages count to the next distinct total: "2 more cans puts you at #35, past 14 people."
- **Find me:** its own tab, with a white "Find yourself" card and a pill-shaped search box. On a phone that has scanned a bin (it has the club code), search finds any student or staff member, including those who haven't donated. On any other phone it finds only people who have logged cans. Shows rank in advisory, grade and school, full donation history, and what it would take to move up. Someone with nothing logged sees "Not on the board yet" and how many cans gets them on.
- **Live contests box** (from the mockup): running contests with their prize and top 3, then "Coming up & finished" chips. With none: "No contests announced yet." A contest whose end date is before its start date is skipped as a typo.
- A spinner shows while the page waits on the server.
- **Names:** first name + last initial unless the Config full-names switch is on. The switch applies everywhere, including Find me.

## 4. Extras

Built after the main donation page and leaderboard, in this order. Each is optional; if time runs out in December, stop where we are.

1. **Find me** (see section 3).
2. **Faculty path and faculty board.** The small "Faculty and staff" link on the grade screen, then pick your name from the faculty list. Faculty donations count toward the ton but only on the faculty board.
3. **First-donation email.** Only if the technology office approves (see section 2).
4. **Hallway screen** at `?tv=1` (decisions 21 and 22), laid out like the v36 mockup's TV screen without the logo. Across the top: "The One Ton Can Drive" with the date stamp under it ("Standings as of Feb 14, day 27 of 45"), and the dark green "lbs donated" box on the right. Then the tracker across the full width. Then three columns, Top students, Advisories and Grades: the top 5 students, the top 5 advisories and every grade with something logged (ties included, at most 8 rows per list, then "+ N more tied at #5"). Each row is a white card with a medal or a round place number, the name, a grey line under it (students: grade and advisory; advisories: grade and number of students; grades: number of students) and the pounds; first place has a gold border. Names follow the privacy switch. It never claims to update live, and doesn't refresh itself. Screenshot sent to the Learning Commons, expected weekly. Not linked anywhere; bookmark it.
5. ~~**"Give money" page.**~~ Dropped (decision 32): the school doesn't hand donated money to the club, so the site takes no money. Prizes come from donated gift cards; How it works says: "Want to help with prizes? We welcome gift card donations. Give them to Profe Soletro, or email the One Ton Club at daonetonclub@gmail.com."
6. **How it works page** (`docs/how.html`, added 11 November 2026). The mockup's four steps (canned food only, decision 28), "where it goes" with the food bank, "Most wanted cans" (`wanted_cans`, "All cans are welcome. These help TABLE NC the most."), and "where the bins are" from Config. The phone remembers the last bins and list seen, so they show at once instead of jumping after a few seconds. Linked from every page's header and the home page.
7. **Home page** (`docs/index.html`). The title, the date pill, and a white One Ton Tracker card (total, bar with ★ milestones and percent; before launch, "Starts Jan 19 · N days to go"), which opens the leaderboard when tapped. It uses the reply the page already loads, and remembers the last numbers and dates seen so they show at once. Then cards for Log my cans, Leaderboard and "New here? How the drive works", and a Faculty chip.

Not in version one: the `?admin=1` organizer page (the Sheet does this job), a participation leaderboard section, a share card, a recent-donations ticker, a weekly email to advisors, organizer bulk entry, typed-in names.

## 5. Phases

Each phase needs its tests passing, and Ben checking it on his phone, before the next one starts. The detailed "how" of each phase is planned at its start.

### Phase 1: back end
**Done 7 November 2026.**
- **Built:** the private Sheet (Roster with 20 fake people, Donations, Config, Contests) in the club Drive; clasp 3.4.1 connected to the club account; Apps Script functions getRoster, submitDonation, getLeaderboard and one `standings(scope, startDate, endDate, filter)`; the web app at one fixed address. Code is in `apps-script/`, tests in `tests/`.
- **How a donation is saved:** checks first (cans 1 to 50, person on the roster, inside the drive dates). Then only the write to the Donations tab is locked. "Before" and "after" ranks both come from one server call: "after" is the log as it stands, "before" is that log without this donation.
- **Tests passing:** 17 math tests (`npm test`): ties, "past 14 people", top 10 with ties, contests, cans limits, drive dates, flags. 4 live tests (`npm run test:live`): roster has no emails; 51 refused; unknown person refused; 20 donations at the same moment make exactly 20 rows (passed three times).
- **Not yet tested live:** refusal outside the drive dates (covered by the math tests). Do it in Phase 2.
- **Checked by Ben:** a donation sent from his phone through a web address appeared in the Donations tab.

### Phase 2: donation page
**Done 7 November 2026.**
- **Built:** the page in `docs/` (plain HTML, CSS and JavaScript), hosted on GitHub Pages from the `main` branch, `/docs` folder. Grade, advisory, name, cans and done screens; remembered person with "Not you? Change name"; the cans box; the "just checking" step at 20; the over-50 message; the failed-save message; closed messages before and after the drive. Mockup colours and fonts, no school logo.
- **Saving twice is impossible:** each save carries a one-time code. The server remembers codes for 10 minutes, so a retry after a dropped connection returns the first answer instead of logging the cans again.
- **Tests passing:** 13 browser tests in headless Chrome against a pretend server (`npm test`, with the 17 math tests): empty blocked, typing never rewritten, + and − and quick buttons, 51 refused, 20 asks to confirm with Yes and Let me fix it, a double tap sends one save, a failed save keeps the number and retries with the same code, the done screen, remember me and "Not you?", closed before and after the drive, no email address on the page. 5 live tests (`npm run test:live`), including "the same code twice makes one row".
- **Checked by Ben:** donated as a fake student on his phone, closed the tab, reopened the address and landed on the cans screen with that name. The Sheet had exactly one row for it.
- **Still not tested live:** refusal outside the drive dates (needs the Config start date moved for a minute).

### Phase 3: leaderboard
**Done 7 November 2026.**
- **Built:** `docs/leaderboard.html`. The tracker in pounds with Config milestone marks, and the bar keeps going past the goal. The pace line turns amber when yesterday fell short, and shows no "yesterday" on the first day. "There are N of us. If everyone brings X, we hit the ton." "Includes X lb from faculty and staff." Tabs for Grades, Advisories, Top students (top 10 plus everyone tied) and Faculty, plus one tab per running contest. Drill-down from grade to advisories to students, with the back link returning the same way. Refreshes every 2 minutes. Linked from the donation page header and its done screen.
- **Server:** the leaderboard math moved into one pure function, `buildLeaderboard` (`apps-script/Standings.js`), so every board can be tested offline. `getLeaderboard` reads the Sheet, calls it and caches for 5 minutes. The reply now includes every student's total for drill-down. Names go through the switch, and there are never emails.
- **Tests passing:** 11 known-answer tests for every board (`tests/leaderboard.test.js`), including a tie at #10, contests only inside their dates, the name switch both ways and pounds per can. 9 browser tests for the page (`tests/leaderboard-page.test.js`), including past-the-goal, amber, drill-down and back, contest tabs, no email or full name, and no sideways scrolling at phone width. 50 offline tests in all, plus 5 live.
- **Checked by Ben:** every board on his phone and a laptop matched the numbers read from the Sheet.
- **Not checked live yet:** a contest tab (the Contests tab is empty). Optional: add one row to see it.

### Phase 4: extras
In the order in section 4. Each extra was built, tested and checked by Ben before the next.
- **Find me: done 8 November 2026.** A Find me tab on the leaderboard searches every student and staff member, including people with nothing donated. The person card shows ranks in advisory, grade and school (staff: the faculty board), pounds so far, donation history, and "N more cans puts you at #X, past Y people." It opens on the person this browser remembers. Server: `personReport` in `apps-script/Standings.js` behind a new `person` action; the leaderboard reply adds the full staff list. Tests: 7 known-answer, 4 browser, 1 live (no emails). Ben checked a donor (Riley) and someone with nothing (Nova Nobody, added to the fake roster by Ben).
- **Faculty path: done 8 November 2026.** A "Faculty and staff" link under the grade buttons opens the staff list with search. The done screen says "on the faculty board" and shows no advisory. Staff are remembered like students. Tests: 2 browser. Ben logged cans as Pat T., saw #3 to #1 on the faculty board, and Find me opened on Pat.
- **First-donation email: built 7 December 2026** (section 2, decision 34). Ben got exactly one email and none on his second donation; both links work. Mr. Beck tested it too (it landed in junk; he allow-listed the address). Not yet on for everyone.
- **Hallway screen: done 8 November 2026.** Tests: 4 browser (boards, date stamp and day count, no full names, nothing claims to update live, fits 1920x1080 even with a 20-way tie, starts and final messages). Ben checked it on a laptop.
- **"Give money" page: dropped** 30 November 2026 (decision 32).
- **Finishing touches: done 30 November 2026.** Home mini tracker, confetti on "You're in.", the growing tracker bar, and the hallway screen in the mockup's layout. Ben was sent a recorded demo (made-up names) and checked it on his phone.

### Phase 5: real data and rehearsal (by about December 12)
**In progress.**
- **Done:** fake test data archived (`archiveTestData`); real roster imported (`importRoster`: 459 students, 40 advisories, the two advisors who share a last name shown with an initial, e.g. "Smith A." and "Smith B.", decision 25); faculty and staff imported by name only (`importFaculty`, 84, decision 27); QR code and printable sign (`tools/make-qr.js`; the first sign, without a code, was never printed and is in `_to_delete/`; since 9 December the sign carries the club code and is saved only in `reference/signs/`, never on GitHub); How it works page; the "Unknown action" fix, checked by Ben signed into Google in Chrome; Ben's own test run of every case (`TEST-SCENARIOS.md`) and the fixes from it; practice donations and archive tabs removed by Ben (30 November).
- **Gate:** decision 23's written-approval gate was replaced by decision 24 (in-person approval from the faculty advisor).
- **Privacy fix (7 to 9 December):** Mr. Beck showed that the `roster` reply gave anyone online every student's full name, grade and advisory (never emails). Same day: full names off, the roster reply stopped, and the leaderboard and Find me limited to donors (decision 35). A staff member then asked for the site to come down, so it went offline (decision 36). It came back on 9 December after Mr. Beck approved the club-code version (decision 37). Ben checked it on his phone: scanned, logged a can, got the email, and Find me found a non-donor on his phone.
- **Tests:** 124 offline tests (`npm test`). The live tests that log donations now need `FAKE_ROSTER=1` and must not be run against the real roster; the read-only live checks stay. Repository scans for every real student name and email, and every faculty name, found none.
- **Still to do:** practice run 1 with club members plus a few non-members (`PRACTICE-RUN.md`); fix what it finds; teach one other member to fix a row; practice run 2 with no new problems.

### Phase 6: freeze (mid December)
- Set Config `start_date` to 2027-01-19 (pre-launch and practice donations then stop counting by themselves), then archive those rows; check `end_date`; decide on `first_email` for everyone; fill in contests; print signs with the club code (one per box: 3 spots, 2 boxes each) and posters; agree the screenshot routine with the Learning Commons; everyone knows their January job. Bug fixes only after this, no new features. See `CHECKLIST.md`.

## Still waiting on

- Turning the first-donation email on for everyone (Ben and the club decide; about 100 emails a day).
- Learning Commons: the weekly slide (asked 6 December).
- TABLE: their final list and anything about the bins.
- The club: contests and prizes, and who approves prizes; who empties the bins and where full boxes wait.
- Settled: Profe Soletro takes gift cards and is named on How it works; businesses asking for a tax ID or form are forwarded to the school's business office; bins are STEM and Humanities, Learning Commons and Kirby Gym.

## What changed

Newest first. Every change to this plan gets a dated line here, saying what changed and why.

- **10 December 2026, from the club meeting (decisions 42 to 44).** The club tested the site; it worked and emails arrived in inboxes, not junk. Changes they asked for: an email after every donation (Config `email_every_donation`; skipped quietly at Gmail's daily limit), big donations (25+) wait for `reviewed`, and advisors' cans count for their advisory and its grade (`markAdvisors` marked all 40 advisors). Club plans, not on the site: prizes from local businesses (gift cards), the Parents Association and the school store, maybe a prom ticket; a push the week before launch, a whole-school morning meeting announcement, graphics and flyers after winter break; whole-school contests first, more individual ones later (Contests tab).

- **10 December 2026 (evening).** The done screen says "You're already on the leaderboard" and "Your place". "There are N of us" now counts faculty and staff too.
- **10 December 2026 (later).** Logging cans needs a scan at a bin every visit, so people can't log from home (decision 41). Before this, a phone that had scanned once could log again from anywhere.

- **10 December 2026.** Cases are allowed in the bins. The cans screen and the sign now say "Cases are fine. Every can is a pound: a case of 12 is 12 lbs." instead of "Take cans out of the case first" (Ben's choice; each can is still one can, and one pound at the current `pounds_per_can`). The first-donation email is approved for launch (decision 40).

- **9 December 2026 (evening).** Full names stay off on public boards (decision 38). Faculty emails added to the Roster from the school directory with `importFacultyEmails` (fills blanks by name only); two staff missing from the first faculty import were added by hand and a placeholder entry removed.

- **2 to 9 December 2026, food list, first-donation email and privacy fix (decisions 34 to 37).**
  - How it works: bins from facilities planning, and a "Most wanted cans" box from TABLE's list (new Config row `wanted_cans`); "don't bring" lines show 🚫. It no longer jumps after a few seconds.
  - First-donation email built (section 2): the Config switch can name test ids (decision 34); nicer layout in the site's colours with two links and no buttons, as Ben asked.
  - Mr. Beck found the whole roster was public through the `roster` reply. Full names off, no public reply lists everyone, boards and Find me show donors only (decision 35). Site offline 7 to 9 December (decision 36). Names now load one advisory at a time behind a club code in the QR address, so students still scan and pick grade, advisory and name with nothing to type (decision 37, approved by Mr. Beck). Find me finds non-donors only on a phone that scanned a bin. New Config rows `access_code` and `site_offline`.
  - Corrected: the first QR sign was never printed (the plan said it was). It is in `_to_delete/`; the new sign with the code lives only in `reference/signs/`.

- **28 November to 1 December 2026, finishing touches and decisions 29 to 33.**
  - Medals 🥇 🥈 🥉 for places 1 to 3, and "–" instead of a place for zero totals (decision 29; before this, everyone at zero showed 🥇). Tapping a person opens their Find me card (decision 30).
  - No Instagram (decision 31). No money: prizes come from gift cards, the "Give money" page is dropped, and How it works has a gift card line (decision 32).
  - New Config rows `launch_date` (decision 33: what people read, while `start_date` keeps accepting practice donations until Phase 6) and `food_bank_url` (the food bank's name on How it works links to it).
  - From Ben's test run: a spinner while saving and loading; letters in the cans box get a clear message; the email links open a panel with Copy and Open in Outlook (a bare email link did nothing with Outlook on the web); Find me says "Not on the board yet" for someone with nothing logged.
  - Look: home page with a One Ton Tracker card that remembers the last numbers; white "I teach here", "New here" and Find me cards; Faculty chip; a can icon in the browser tab; the contests box uses the mockup's wording when empty and skips contests that end before they start.
  - The tracker bar grows from empty when a page opens and reached stars pop in; confetti on "You're in." (both skipped with reduced motion). The first confetti (1.5 seconds) was easy to miss, so it is now bigger and about 2.5 seconds.
  - The hallway screen was first restyled with the site's cards, which Ben didn't like, then rebuilt in the v36 mockup's TV layout (no logo), keeping pounds, medals, the date stamp and the decision 21 and 22 contents.
  - Ben removed the `_archive_test_*` tabs and all practice donations from the Sheet (his choice; earlier plan said archive, never delete). The public board is at 0 lbs.

- **27 November 2026.**
  - Faculty and staff loaded by name only (decision 27); the "I teach here" button shows again. Food bank set to TABLE NC (decision 26).
  - How it works says canned food only (decision 28), "the sign on every bin", and that contests count by the day cans are logged.
  - Done screen wording: "It's already on the leaderboard" for one can, and "lbs" for advisory totals.
- **14 November 2026, "Unknown action" fix.** Ben, signed into Google in Chrome, logged 2 cans: the row saved, but the page showed "Unknown action". Every request now goes as a GET address, and a garbled save reply means "try again" with the same one-time code.
- **11 November 2026.** QR code and printable sign. How it works page with bins and the food bank (new Config row `food_bank`). The header link shortens to "How" on phones.
- **10 November 2026, Phase 5 started.** Test data archived; real roster imported. Full names approved in person (decision 24, replacing the written-approval gate of decision 23). Advisory names get an initial only when two advisors share a last name (decision 25). The "I teach here" button hides while no staff are loaded. Live tests that log donations need `FAKE_ROSTER=1`. An example name in a code comment and test was a real student's (Ben's own); it was replaced with a fake one (it remains in older Git history).
- **8 to 10 November 2026, redesign and contests box.** The site was restyled to match the v36 mockup (no logo, since it isn't approved). A new home page sits at the main address, and the donation screens moved to `donate.html` (the QR address). Style and script files got version numbers after a stale cached style file made a page show unstyled. The leaderboard gained the mockup's "Live contests" box with prizes and "Coming up & finished" chips (Contests tab `prize` column, contest statuses and winners); the total card says "lbs donated".

- **8 November 2026, full names switched on (decision 23).** Ben chose to show full first and last names now. Only fake people are in the Sheet, so no real names are shown yet. Phase 5 starts with a gate: written administrator approval for full names, or the switch goes back off before real students are added. The spec requires administrator approval for names on a public page.

- **8 November 2026, Phase 4 (first three extras) finished.**
  - **Hallway screen changed** from one big number (decision 5) to the big number plus short boards for grades, top 5 advisories and top 5 students (decision 21). Ben asked for names, advisories and grades on it. Each list shows at most 8 rows, then "+ N more tied", so a big tie on launch day can't push it off the screen (decision 22).
  - **Fake roster is now 21 people:** Ben added S017 Nova Nobody (grade 9, Maple) to test Find me with someone who has donated nothing.
  - Find me's move-up line counts to the next distinct total, as everywhere else. A remembered person only reopens in the same browser that donated (browser storage is per browser).
  - GitHub Pages lets browsers keep a page for up to 10 minutes, so right after an update a reload may still show the old version. Ctrl+Shift+R (Cmd+Shift+R on a Mac) gets the new one.
  - The first-donation email and the "Give money" page were not built in this round. Both are waiting on answers from the school.

- **7 November 2026, Phase 3 finished.**
  - Two Config cells were wrong since setup and were repaired with a one-time `fixConfigCells`. **Milestones:** Sheets read "500,1000,1500,2000" as one big number, so setup now writes it as plain text ("500, 1000, 1500, 2000"). **End date:** it was written while the Sheet was on Pacific time and became March 3 when the Sheet moved to Eastern. It's back to 4 March 2027. The leaderboard found both.
  - The disclosure line shows faculty pounds only. Pool rows never count toward the total (spec), so "includes" would be wrong for them.
  - The pace line counts only donations inside the drive dates, and on the first day leaves out "yesterday" (and the amber colour), since there is no yesterday yet.
  - Inside a drill-down, grades, advisories and students are ranked within that list (ties still share a place).
  - Student and faculty contest boards show the top 10 plus ties. Advisory and grade contests show every row.

- **7 November 2026, Phase 2 finished.**
  - One-time save codes added (not in the original plan): the plan said a double tap must never make two donations. Disabling the button covers taps, but not a retry after the connection drops mid-save. The server now remembers each save's code for 10 minutes. No new Sheet column.
  - The "Faculty and staff" link is hidden until the faculty path is built in Phase 4, and "See the leaderboard" until Phase 3. Until then, faculty names are left out of the student name lists.
  - The done screen has a "Log more cans" button that goes back to the cans screen.
  - "Something wrong with this entry?" and "Not on the list?" open an email to daonetonclub@gmail.com.
  - The cans screen also says "Take cans out of the case first: every can counts as one." (from the spec's counting rule).
  - No Durham Academy logo, since the spec says it isn't approved. Colours and fonts only.
  - Advisory standings on the done screen are shown in pounds (decision 7); a student's own rank is by cans logged.

- **7 November 2026, Phase 1 finished.**
  - Saving a donation: the plan said read, write, read all inside the lock. With 20 people at once, the 2-second turns made later people wait too long, and 5 to 14 of 20 were told "try again". Now only the write is locked, and "before" is worked out from the log without the new donation. 20 at once now all save. Approved by Ben and Oren (decision 20).
  - Writing rows: Google's "add to the bottom" (appendRow) was replaced by writing under the last timestamped row, and checkboxes go only on donation rows. The first setup had put checkboxes on 1,000 empty rows, which pushed donations below row 1,000. A one-time `tidyDonations` repair moved all rows up; none were lost.
  - Config start date is set to the setup day while building, so tests can donate. It goes back to 19 January 2027 in Phase 6.
  - The review flag (25+ cans or rapid entries) is checked just before the lock, not inside it. It's a soft check, so this is fine.
  - The roster list follows the full-names switch too, so with it off even the name picker shows "Ben M.".
  - clasp: version 2.4.2's sign-in no longer works with Google, so the project uses clasp 3.4.1.
  - The Sheet's time zone is set to Eastern, to match the program.
  - Phase 5 now starts by moving test rows into an archive tab instead of deleting them.
- **2 November 2026, plan written.** Sections 1 to 5 from the spec, the mockup and decisions 1 to 19.

