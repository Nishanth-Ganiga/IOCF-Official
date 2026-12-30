# IOCF — International Online Cricket Federation

The official app of the **International Online Cricket Federation**: boards, chairmen, players, umpires, franchise leagues and major tournaments, all driven by one Google Sheet. It runs as a website and as an Android / iOS app.

**Live site: https://iocf-official.vercel.app/**

Open it to explore everything in the app: the federation overview, all 26 boards and their chairpersons, players and umpires, the franchise leagues with full player statistics, and the major tournaments with their results, awards and player statistics. It is updated from the IOCF Google Sheet, so it always shows the latest data.

## Profiles

After the opening sequence, visitors choose who is watching. Each profile is its own section of the app.

| Profile | What it holds |
| --- | --- |
| **IOCF Main** | The federation overview, recent results, tournaments, Hall of Fame, councils and the IOCF Instagram link |
| **Chairman** | The 26 board chairpersons: profiles, contributions, councils, sponsors and a side-by-side compare |
| **Board** | Every board: rankings, credits, sponsors, councils, leadership, squads, compare, and a link to each board's Instagram page |
| **Player** | The player directory and individual player profiles |
| **Umpire** | Umpires and their match assignments |
| **Franchise Leagues** | League → Season → Team → Player, with results, awards, standings and full player statistics |
| **Major Tournaments** | T20 World Cup, Euro Cup, Oceania Cup, Asia Cup, Associate Nations Cup, ODI World Cup, World Test Championship, Emerging Talents League, Women's Global League, IOCF Origins Championship and IOCF Lone Warrior — each with a 2026 edition: every table from its sheet, plus Board → Player statistics |
| **Unlimited Fun** | Six games made from the live data, each in its own tile: Digit Cricket (batting, bowling and a Super Over with a streak), Guess the Player (clues from the real statistics; fewer clues, more points), Daily IOCF Quiz (five questions, the same for everyone each day, changing at midnight IST), Head-to-Head Duel (two boards or two players side by side), Higher or Lower (with a streak) and share cards. Best scores are kept only on the visitor's own device |
| **Rankings** | Thirteen tiles, each with its own page: board rankings (Overall and every format, with movement), board credits, series rankings, batting, bowling, fielding and match-award rankings (board cricket and franchise leagues separately, by format), umpires, franchise league tables, Major Tournament titles, Hall of Fame, councils and **Records** (most series won, best win rate, longest winning runs, whitewash wins and the biggest wins, from every finished series). Worked out from the live data each time, so they stay current |
| **Command Center** | Locked. 27 real accounts (1 Master Administrator, 26 board chairmen), signed in on the server. Admin Login opens the administrator dashboard; Board Login opens that chairman's own themed board dashboard |

Global search and favourites work across profiles.

## Run it locally

Requires **Node.js 18+**.

```bash
npm install
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

```bash
npm run build      # type-check and build into dist/
npm run preview    # serve the production build
npm run start      # build, then serve with automatic sheet re-sync (see below)
```

## Live data from Google Sheets

Boards, players, umpires, franchise leagues, tournaments and the Main-page text all come from one Google Sheet.

**Set up**
1. In the sheet: Share → General access → *Anyone with the link* → *Viewer*.
2. Put the sheet link in `iocf.config.json` (`"sheetUrl"`), or set `IOCF_SHEET_URL`.

**Commands**
- `npm run sync` — download the sheet and write `public/iocf-data.json` (used by `npm run dev`) and `src/data/snapshot.json` (the bundled offline fallback). The output lists any Major Tournament without a matching tab.
- `npm run sync -- --file "IOCF ALL BOARDS .xlsx"` — sync from a local Excel copy instead.
- `npm run start` — build and serve. The server re-syncs on start-up and every `syncIntervalMinutes` (default 30). `GET /api/status` shows the last sync and any error.

**On the deployed site** the page asks `/api/iocf-data` first (it reads the sheet and is cached for a few minutes), then `/iocf-data.json`, then the bundled snapshot. If a sync fails, the previous good data stays live.

**Keep the sheet layout.** The importer finds things by their labels: the board tabs, `Chairman:`, `Players`, the `Umpire | Details` table, `All TEAMS` / `All Match Updates` / `AWARDS` in the league tabs, `Tournament Name`, `Board Rankings`, `IOCF Cards`, `All Time Records`, `IOCF 2.0`. Adding rows (players, matches, leagues) is fine; renaming those labels or tabs needs an importer update.

**Series statistics.** When a series is finished the administrator uploads the scorer's player-statistics CSV (the same export used for the tournaments) from the Announced Series tile — while recording the result, or later; earlier series from the IOCF records have the same upload under *IOCF records*, where their format can also be set. A whole folder of exports can be matched to the earlier series and uploaded at once with `npm run cc -- series-stats [--dry-run]` (it reports anything it cannot match with certainty instead of guessing). Every player is then counted (exact name + board) in Series History, the Player Stats page and the player's profile.

**Earlier series** (before the Command Center) are read from the `Series Matches` tab: the `Completed Series` table (grouped under month rows) and the `Upcoming Series` table, found by their headings and column names (`Series Name`, `Hosting Board`, `Opponents`, `Dates`, `Winners`, `Runners`, `Series Result`, `Bet Amount`, `Format`). They appear in the Command Center under Series History and Upcoming Series, marked as IOCF records. New series are announced on the site only.

**Major Tournament tabs** are found by name (`T20 World Cup 2026`, `IOCF EURO CUP`, `IOCF OCEANIA CUP`, `IOCF ASIA CUP`, `IOCF Associate Nations Cup`, `IOCF ODI WORLD CUP`, `WTC Matches`, `Emerging Talent League`, `Womens Global League`, `IOCF Lone Warrior`, `IOCF Origins Championship`), or by a close match such as "Asia Cup 2026". Each tab is shown as the tables it contains, so no importer change is needed when rows or tables are added. The list is in `scripts/sync/tournaments.mjs`.

## Command Center (locked profile)

A locked profile with real server-side sign-in (one administrator, 26 board chairmen). Logins live in a private Supabase table; the site never holds a password. The maintainer's tooling is in `scripts/command-center/` (`npm run cc`); no credentials are ever stored in this repository.

**Build a Stadium.** A board chairman opens *Build a Stadium*, gives a stadium name and a place in the home country, and sends the request. The level (always 3) and the cost (30,000 credits) are fixed by the server: the form shows them but they cannot be changed, and anything the browser sends for them is ignored. The administrator sees the requests under *Stadium Requests*: **Accept** adds the stadium to the board's list, so it can be chosen for a series (the system does not touch credits: the administrator deducts the 30,000 in the sheet by hand); **Decline** removes the request from the queue and shows the board a "not accepted" message. Every request and decision is a row in the `command_stadiums` table in Supabase (`server/command/stadiums.sql`, also part of `schema.sql`; run it once in the SQL Editor). The old stadium sheet (`All Assests/All Stadiums`, built by `npm run stadiums`) is only the list from before this feature; new stadiums come from this process, not from a CSV.

## The private mirror sheet

A second Google Sheet that holds **everything on the website**, laid out like the IOCF workbook:
- an **Overview** tab (what the sheet is, the colour legend, a list of every tab with its size);
- **one tab per board** (Afghanistan, Australia, … Zimbabwe), each in that board's own colours (taken from its flag colours: dark banner, coloured section bars, light table headers, pale alternating rows) with the board's chairman, CEO and credits, its rankings and achievements, its players with their awards, its umpires with their assignments, its stadiums and stadium requests, its series (the IOCF records and the ones announced on the site), its franchise-league squad entries and its credit changes;
- then the **all-board tabs** in the workbook's purple, one row per record, for searching and filtering: boards, players and their achievements, umpires, franchise leagues and squads, tournament tables, series records, stadiums, credits, board accounts, the uploaded player statistics and the activity log. It is rewritten from the website's data, so it always matches the site; it is a backup and a place to look at the data, not an input (edit the IOCF sheet or the Command Center, not the mirror). Passwords and password hashes are never written.

It stays private: share it with **yourself and the robot account only** (never "anyone with the link").

One-time setup:
1. Google Cloud Console → create a project → **APIs & Services → Enable APIs → Google Sheets API**.
2. **IAM & Admin → Service Accounts → Create** (any name, e.g. `iocf-mirror`; no roles needed) → open it → **Keys → Add key → JSON**. A key file downloads. Keep it secret; it is git-ignored (`*service-account*.json`).
3. Open the mirror sheet → **Share** → add the service account's e-mail (`…@….iam.gserviceaccount.com`) as **Editor**. Share it with nobody else.
4. Give the tool the key and the sheet:
   - on your computer: add these two lines to `~/.iocf-command-center/env` (then `npm run mirror`):
     `GOOGLE_SERVICE_ACCOUNT_JSON=<the whole key file on one line, or its base64>` and `MIRROR_SHEET_ID=<the sheet's link or id>`
   - for the live site's **Backup Sheet** button (Vercel) and the Fly server: add the same two as environment variables
   - for the automatic job (`docs/mirror-workflow.yml`, every hour and after every push; to switch it on, copy it to `.github/workflows/mirror.yml` using GitHub's website — a push from the command line needs a token with the `workflow` scope): add `GOOGLE_SERVICE_ACCOUNT_JSON`, `MIRROR_SHEET_ID`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` as repository secrets (Settings → Secrets and variables → Actions)

Updating it:
- automatically every hour (the GitHub job), and a minute after any change when the site runs on the Fly server;
- on demand: **Command Center → Backup Sheet → Update now**;
- from a terminal: `npm run mirror` (`-- --dry-run` shows what would be written without a Google key; `-- --csv <folder>` also saves every tab as a CSV).

**All Franchise League Updates (boards) and Franchise League Details (IOCF admin).** Every board's profile has the module *All Franchise League Updates* with *Major League Cricket 2027* and *Emirates Elite League 2027*; inside each, *Registration*: the board adds its registered players one by one, can save a draft, and sends the list. It goes straight to the administrator's *Franchise League Details* (dashboard tile, one tab per league): boards that sent a list, who sent it and when, every player, boards still to send, and a *Reopen* button (a sent list is locked for the board until the administrator reopens it). Server: `server/command/franchiseRoutes.mjs` (a board only its own list, the administrator any); stored in the `command_auction` table (run `auction.sql` once). **Major League Cricket 2027 is hosted by the USA Board and Emirates Elite League 2027 by the UAE Board (both work exactly the same, each for its own league only; each has 8 team slots, set in `franchiseLeagues.mjs`)**: inside its league the host board has two tiles, *Teams details update* and *Registration*. After the teams are filled in, the USA Board registers its remaining players for the auction (a team's Captain or Marquee Player is already placed, so he is not offered, and the server refuses him; a player already in a registration list cannot be made a Captain or Marquee). The first tile is *Teams details update* (8 team slots: name, logo, and each team's Captain and Marquee Player, both players of the USA Board, one team per player). The administrator can fill it in too. The teams show on the public Major League Cricket 2027 page and in the administrator's Franchise League Details. Logos are shrunk to 256 px in the browser and stored in the `command_auction` table. Registration (the other boards, and the USA Board for Emirates Elite League 2027) is open **28–31 December 2026** (India time): before and after, the boards' fields are disabled and the server refuses them, while the administrator is never blocked. The administrator can also **delete** a board's list (the board then adds and sends it again). The module can be switched off per board like any other.

**A board's squad.** A board's players are the list in its own tab (column A), plus its chairman and CEO, plus players moved to it (`scripts/sync/transfers.mjs`). A name that only appears in the tab's award, hall-of-fame or record lists is not added as a player for the boards in `SQUAD_ONLY_BOARDS` (England so far); for the other boards the sync report lists such names under `namesOnlyInAwardLists` so they can be checked and the board added.

**Removed players.** A player taken off his board's squad in the IOCF sheet still has statistics from his earlier series; so that he no longer shows on the website (Rankings, the player lists built from the statistics, Unlimited Fun) he is listed in `src/data/commandCenter/removedPlayers.mjs` (name + board). Delete his line to bring him back. A spelling variant of a current player does not belong there: give it an alias in `playerAliases.json` instead.

**Today's Matches (administrator).** A dashboard tile (with today's count) opens every match scheduled on the day, India time: series matches (home and away boards, the series' host board, stadium, format, bet, series dates, matches a day, squads announced, umpire, winner, result recorded) and the franchise leagues' fixtures from the sheet (teams, stadium and country, stage, umpire, winner). *Previous day / Next day* browse other days. Server: `server/command/todayMatches.mjs` (`GET /admin/today[/YYYY-MM-DD]`).

**Auction Results (MLC 2027 and EEL 2027).** In *All Franchise League Updates* the host board (USA for MLC, UAE for EEL) has an **Auction Results** tile: for each team it enters the players bought at the auction and the price (lowest price 100 credits, auction purse 70,500 per team, 12 auction places; the server keeps 100 credits for every place still to fill). Every sale waits for the IOCF administrator, who approves, rejects or removes it under *Franchise League Details*, can lock the results, and confirms the pre-auction signings (Captain 12,000, Direct Signing 10,000, Marquee Player 5,000). Credits go to the **player's own board** and are listed as **IOCF 2.0 credits** (per board, with their lines): they are never added to the 1.0 credits. The public MLC / EEL pages show the approved results (squads with prices, purses left, credits earned). Also built on top: **unsold** marks, a **close the auction** check (every team needs its 3 pre-auction signings, so the whole 97,500 purse is used, and 12 auction players; the administrator can force it), a **quick mode** and *undo the last sale* for the host, the administrator can **change a price**, **download the 2.0 credits as CSV**, every board sees an **IOCF 2.0 credits from the franchise leagues** panel, a **Direct Signing pays the player's board on acceptance** (Captain and Marquee Player when the administrator confirms), and the public pages refresh every 20 seconds with a *SOLD!* banner, the most expensive player, latest sales with a downloadable card, and the unsold list. A player's page shows the franchise team that signed him. The administrator also approves each league's **package**: the 100,000 is charged to the host board's **locked-in credits** (the part of its IOCF 1.0 closing balance that is locked at the start of 2.0) as an IOCF 2.0 charge kept for the 2.0 ledger: nothing is added to the 1.0 credits or the sheet. Code: `server/command/resultsRoutes.mjs`, `src/data/commandCenter/auctionResults.mjs`, `src/components/command-center/AuctionResults.tsx`.

**Rules profile.** A public profile named *Rules*, with one tile, *Basic IOCF Online Cricket Rules* (`#/rules/basic`): the whole IOCF 2.0 (2027) rulebook from `src/data/rulebook.ts` (13 sections: gameplay, warnings W1, bowling B1–B8, batting BA1–BA7, timing T1–T2, U1, EC1, L1–L2, UTR1, walkover, umpires, governance, fair play), animated (drifting digits, counters, expanding rules, a runs-table that fills in, a warning → injured ladder), searchable by word or code, and with a *Try an over* simulator that scores an over by the rules (a match on 1–6 is a wicket; 0 against 0 is a safe ball). The "How to play" mini-game uses the same rule. To change a rule, edit `rulebook.ts`. A second tile, *IOCF T20 Rules* (`#/rules/t20`), holds the T20-only rules (20 overs, 10 wickets, the 6-over Power Play with at least 2 zeros, the order of corrections, 4 overs per bowler) with an animated 20-over strip and a *Try the Power Play correction* tool (Basic corrections B1–B5 first, then the Power Play step). A third tile, *IOCF ODI Rules* (`#/rules/odi`), holds the ODI rulebook (50 overs, 10 overs per bowler, the Mandatory / Bowling / Batting Powerplays, normal and Death overs, the zero correction, carry-over, order of corrections, team changes and Retired Hurt) with an animated 50-over phase timeline (choose where each Powerplay starts) and a *Check a sequence* tool (Basic corrections, then the zero correction, then the zero limits). A fourth tile, *IOCF Test Rules* (`#/rules/test`), holds the Test rulebook (3 days of 40 overs, the 3 free zeros per over, automatic excess-zero reviews with 0/1 digits, follow-on, declarations, suspensions, match points) with an animated three-day strip and a *Try an over* tool that plays an over ball by ball (free zeros, excess zeros, reviews; `testOver` in `rulebook.ts`). A fifth tile, *IOCF 100 Ball Rules* (`#/rules/hundred`), holds the 100-ball format (100 balls in 20 overs of 5, 10 wickets, 4 overs per bowler, Powerplay set by the home team, the Basic rules read with 5 digits an over, `hundredBowlFix` / `hundredBatFix`) with an animated 100-ball strip and a *Try a 5-ball over* tool. A sixth tile, *IOCF T10 and Club Rules* (`#/rules/club`), says the home team provides the rules for T10 and club matches and the Basic rules cover the rest, with an animated two-layer picture.

**View series details (every board).** Each series card (waiting for acceptance, announced by you, upcoming for every board, and the completed ones announced on the site) has a **View series details** button: every match with its teams, date and stadium and, once the administrator has entered them, the winner, umpire, Man of the Match, Best Batsman and Best Bowler; and the squad every board has announced, player by player in alphabetical order with the captain and vice-captain marked.

**Umpires chosen at announcement (IOCF 2.0, off until the administrator switches it on).** *Series* → *Umpires at announcement* switch. While it is ON the host board must choose an umpire for every match: a different umpire for each match, never an umpire of a board playing in the series, and the same host board can use the same umpire only once (`UMPIRE_PICKS.perMonth = 1`) in a calendar month (counted by match month across its other live series; the final takes the last date). Whatever is wrong, the board sees only *"This umpire can't host any matches in this series."*. The administrator still records the umpire who actually hosted, as before. While it is OFF (IOCF 1.0) nothing changes. The rule is plain code in `src/data/commandCenter/umpirePicks.mjs` (shared by the server and the form); stored in `command_auction` (`setting:umpire-picks`, `umpire-picks:<series id>`, no new SQL). Server: `server/command/umpirePicks.mjs`.

**Series match details (administrator).** On *Series* → an accepted or completed series → *Match details*, the administrator chooses for every match the **Umpire** (every IOCF umpire), **Man of the Match**, **Best Batsman** and **Best Bowler** (only players of the boards playing that match: the announced squad where there is one, otherwise the registered players; the final of a tri/quadrilateral series offers every board of the series), before or after the match. They replace typing them into the sheet's "Series Squads & Matches Details" page. Server: `server/command/seriesMatches.mjs`; stored in `command_auction` (`smatch-<series id>`, no new SQL).

**Trade Window (IOCF 2.0, every board).** Open **15–20 December 2026** (India time); outside it the boards' options are disabled and the server refuses them (the administrator never is). Four options: *Sign New Player* (name + picture in the board jersey → the administrator approves or rejects), *Trade from Another Board* (choose the board, then its player, then 1,000–200,000 trade credits → that board accepts or rejects), *Trade to Another Board* (the same with one of your own players) and *Release Player* (→ the administrator approves or rejects; a release must be requested **before 19 December**). **The outcomes are applied automatically:** an approved release takes the player off his board's squad, an approved new player joins his board's squad, and an accepted trade moves the player to the buying board's squad. The squads are the sheet's lists with these changes on top (`src/data/commandCenter/squadChanges.mjs`; in the Command Center rosters, the rankings and the public data), and each change does nothing once the sheet itself already shows it. An accepted trade also charges the buying board and pays the selling board the trade credits, as two pending credit adjustments (ids `trade-<id>-buy` / `-sell`) in Board Credits: the administrator enters them in the IOCF sheet and marks them as entered. Removing an accepted trade puts the squads back and takes the credits back (a reversal if they were already entered). The new players' full pictures are stored in their own rows (`tradephoto-<id>`) so the lists stay small. Every board sees a *Released players* list (player, releasing board, date) as soon as the administrator approves a release, so any board can sign him with *Sign New Player*. The administrator's *Trade Window* page shows every request, with new players' pictures, both boards, the credits and outcomes. Server: `server/command/tradeRoutes.mjs`; dates and limits in `src/data/commandCenter/tradeWindow.mjs`; stored in `command_auction` (no new SQL).

**Direct Signing (both leagues).** Each team of a host league (USA: Major League Cricket 2027, UAE: Emirates Elite League 2027) can sign **one player from any other board**. The host board opens *Direct Signing* (a third tile in its league), where every team that has been filled in under *Teams details update* is listed: it picks the board the player belongs to, then the player, and the request goes to that board. The board sees it in its own *All Franchise League Updates* (with a badge on the module) and **Accepts or Rejects** it (a reason can be given); the signing is approved only when it accepts. A rejected or withdrawn request can be replaced by another player. The IOCF administrator sees every request and outcome in *Franchise League Details* (and a "signings waiting" badge), and can **reset** a team's signing. A player already in a registration list, a team's Captain/Marquee, or another request cannot be asked, and a player with a request or signing is not offered in his board's registration list. Accepted signings show on the public league page. **Emirates Elite League 2027: Wildcard Player and Rookie.** Same window, rules and screen as the MLC extra signings (open from 1 Jan 2027, end the day before the auction date the administrator sets for EEL, paid from the team's 70,500 auction purse, credits straight to the player's board as IOCF 2.0, no approval, squad at most 18). Each team signs **one Wildcard Player** (6,500 credits, a registered player of **another board than UAE**) and **one Rookie** (1,000 credits, a **UAE** player only). Rules in `EXTRA_SIGNINGS` (`auctionResults.mjs`). **Extra direct signings (MLC 2027).** Once player registration is completed (from 1 Jan 2027, India time) each MLC team can sign **two more players** straight from the registered players of any board: in *Auction Results* the host board gets an *Extra direct signings* panel per team (pick the player, SIGN; REMOVE to undo while the results are open). Each signing earns the player's board **5,000 IOCF 2.0 credits** at once, needs no board answer or administrator approval, is **paid from the team's 70,500 auction purse** (the team must keep 100 for each auction place still needed to reach 12, otherwise the signing is refused; sales and approvals count it too), shows in the team's public squad, and counts in the squad (a team's auction players + extras can be at most 15, so the squad is at most 18). The signings open on 1 Jan 2027 and **end the day before the auction date**, which the administrator sets in *Auction Results* (MLC: *Auction date*; without a date they stay open). After that only the administrator can sign or remove. Credits go straight to the boards' IOCF 2.0 credits, with no approval. Rules in `auctionResults.mjs` (`extraWindow` (`EXTRA_SIGNING`, `extraProblem`); stored as `xsign-<league>-<board>-<player>` rows (kind `extra-signing`). **Squad size 15 to 18.** A franchise squad is 15 to 18 players, the team's wish: the 3 pre-auction signings plus 12 to 15 auction players. A team is complete with 12 (the auction cannot be closed before), may buy up to 15, and the purse reserve of 100 per place applies only to the places needed to reach 12. The auction purse (70,500) is unchanged. Rules in `src/data/commandCenter/auctionResults.mjs` (`squadMax`, `auctionMax`). **Registered players (host board).** The host board has a fourth tile, *Registered players*: every board's sent list for its league (a draft is not shown), how many boards have sent, a search and a CSV download; read only. Route `GET /boards/:host/franchise/:league/registered` (host board and administrator only). **Changes until registration starts (28 Dec 2026, India time):** the host board can change a team's Captain and Marquee Player and cancel even an *accepted* Direct Signing (the player is free again, his board no longer earns the 10,000, the team can ask another player). From 28 Dec a Captain, Marquee Player or signing that is set is frozen for the host (an empty one can still be filled; name and logo stay editable); the administrator can always change them. Server: `server/command/directRoutes.mjs`; stored in `command_auction` (no new SQL).

**Auction profile (Major League Cricket 2027).** The public page (Auction profile → Major League Cricket 2027) is read only and needs no sign-in: league overview, squad structure, the pre-auction signing table, purses (all worked out from `src/data/commandCenter/auction.mjs`), auction rules, status and announcements, the 8 franchises with their squads and purses, pre-auction signings, auction results and the registered players. It was managed inside the Command Center (the *MLC 2027 Auction* field on the admin and USA dashboards); that field has been **removed for now** (the management page, `MlcAuctionManager.tsx`, and the server routes are kept, so it can be put back). It was managed with the existing logins: the **IOCF administrator** (Admin dashboard → MLC 2027 Auction) has full control and the **USA Board's own account** (its dashboard → MLC 2027 Auction module) can manage this league and nothing else. The server (`server/command/auctionRoutes.mjs`) enforces it: any other account or board gets 403. Rules: Captain 12,000 and Marquee 5,000 must be home-board players, a Direct Signing 10,000 a player of a different board, a player can be in one squad only, only approved profiles can be signed, auction bids come out of the 70,500 auction purse. Run `server/command/auction.sql` once in Supabase.

**Franchise league statistics (Champions League).** Signed in as the administrator, the Champions League page (and its season page) shows an *Update the statistics* box: upload the scorer's CSV as often as you like (daily while it is on) and it replaces the previous file for that league everywhere: its stats pages, player profiles and the Franchise League scope of the rankings, never major tournaments or series (stored as `league-<id>` in `command_series_stats`, no new SQL). The other franchise leagues have the same box.

**Squad Announcement (series).** When a board announces a series it also names its squad, one player at a time from its registered players; the **Send** button stays disabled until the squad is the right size. The board that accepts a series names its own squad too, and **Accept** stays disabled until it is complete (the server checks both). Sizes: Club 4 and 5 overs 7–8 players, Club 6, 7 and 8 overs 9–10, T10 11–12, T20 and 100 13–15, ODI 15–18, Test and L4I 15–20 (`src/data/commandCenter/squads.mjs`). The squads are kept on the series (`command_series.squads`; run the latest `series.sql` once) and shown on the series card. Each squad can also name a **captain** and a **vice-captain** (optional, two different squad players; the C / VC buttons beside each player), shown as (C) / (VC) on the card. A player already in the squad of another series that is on at the same time (live, no result yet, last match date not passed, and its dates overlap) is not offered and is refused by the server; a series on other days, or one that has ended, does not block him.

## IOCF 2.0 – Official Player Salary Program (PSP 2027)

A section of the Command Center (admin: **IOCF 2.0**; board: the **IOCF 2.0** module). Starting month: January 2027.

- **Admin** (Overview · Players Salary · Council & Board Assignment · Monthly Rankings · Salary Requests · Salary Records · Salary Settings): enables salary months (nothing can be submitted until the month is enabled), seats boards in the four councils by hand (never automatic), ranks each council's boards for a month and publishes the rankings (the board's allocation is the official funding of that council and rank), sets the salary distribution, reviews each board's request and approves or declines it, and sees every verified salary record.
- **Board chairman** (Players Salary · Monthly Salary History · Player Salary Records): sees the council, rank and allocation, chooses players in the six categories, sees the automatically calculated salaries, and submits to IOCF. A declined request is corrected and resubmitted (a new version; the old one is kept).
- **Money**: whole credits only. Council funding is the official table (1.20 crore a month, 14.40 crore a year) and cannot be edited by a board. IOCF has not set salaries per category, so there are none in the code: the administrator enters the **share of the allocation each category gets (it must total 100%)** in Salary Settings; players of a category share its part equally in multiples of 100; the rounding balance (and the part of a category with no players) goes to the Special Contract player so the whole allocation is used. Boards cannot submit until this is configured.
- **Approval** credits virtual salaries: one transaction and one verified record per player, each inserted once under a fixed reference (`PSP-202701-<board>-<player>`), so repeating the approval never credits twice, and approved records are never changed. Board Credits (the sheet) are not touched.
- **Data**: seven tables, `server/command/psp.sql` (also in `schema.sql`). Run it once in the Supabase SQL Editor. The rules are in `src/data/commandCenter/psp.mjs` (shared by server and browser), the server in `server/command/pspRoutes.mjs`.

## Daily backups

Free Supabase projects have no managed backups, so the site makes its own: once a day it saves **one compressed file (`.json.gz`) with every table the Command Center keeps** (accounts without passwords or hashes, series, credit adjustments, series statistics, stadiums, trades and the auction, the salary program, module switches, the latest 1,000 audit entries). The administrator downloads it from **Admin dashboard → Daily Backups**; the last 14 files are kept (set `BACKUP_KEEP`, 3 to 60).

One-time setup:
1. Run `server/command/backups.sql` once in the Supabase SQL Editor (it is also part of `schema.sql`).
2. **Nothing else is needed for a daily file:** the first time the administrator opens the dashboard each day, the site makes that day's backup by itself (`POST /api/command/admin/backups/ensure`; if nobody opens the dashboard that day, there is no file for it).
3. *Optional, so it runs even when nobody opens the dashboard.* **Vercel:** add an environment variable `CRON_SECRET` (any long random text). `vercel.json` already schedules `/api/command/cron/backup` every day at 17:30 UTC (11 pm India time); Vercel sends the secret as a Bearer token and the endpoint refuses anything else. On Vercel's free (Hobby) plan a daily job may run up to an hour late.
4. **Fly / `npm run start`:** nothing to set. The server checks every hour and makes the day's file after 10 pm India time (or when the last one is over 30 hours old, so a missed night is caught up).

How it behaves:
- One file per India day (`daily-YYYY-MM-DD`); the cron and the server can both run, only the first makes it. **Create backup now** adds a `manual-…` file.
- Every file is read back and checked against its SHA-256 right after it is written; a download is checked again in the browser before it is saved. A damaged stored file is refused, never handed out.
- A table that cannot be read makes the backup **Incomplete** (shown in red on the page and on the dashboard tile). A table that is not set up in your project (for example the salary program before `psp.sql` is run) is skipped without making it incomplete.
- The newest complete backup is never removed by the clean-up, even when newer ones are incomplete.
- The files live in the same database, so they protect against mistakes, not against losing the project: **download one regularly (weekly at least) and keep it on your own drive.**
- Logins are rebuilt from the encrypted register (`npm run cc -- backup`) plus the accounts in the file; keep that backup too.
- There is no restore button. Restoring is a deliberate step done from a downloaded file; test it on a spare free Supabase project before relying on it.

## Tournament charters (Champions Trophy 2027)

A charter holds the details of a tournament that has not been played yet. The administrator fills it in at **Admin dashboard → Tournament Charters** (today one charter: the **Champions Trophy 2027, September 2027**): host, venues, dates, entry deadline, format, number of teams, groups, how the other boards qualify, prizes and awards (in credits), rules and notes. It is saved as one small row of `command_auction` (key `charter-<id>`, no new SQL) and stays a **draft** until the administrator ticks *Show on the website*; then it appears as a "Coming up" card at the top of the Major Tournaments page (`GET /api/command/public/charters/<id>`, cached for a minute).

The rule that comes with it: **the 7 boards of the Council of Champions qualify directly** (the council as set by the last review the administrator approved before the entry deadline; if the newest review is not approved by then, the one before it stands) and Champions boards are **seeded apart** in the group draw. The public card also shows the boards seated in the Council of Champions today (the final list is the last approved review's). To add a charter for another tournament, add a line to `CHARTERS` in `server/command/charters.mjs`.

## Board history and the IOCF 2.0 score calculator

- **Streaks & milestones** (every board page) and **Series head to head** (the Compare page, when two boards are chosen) are worked out from the finished series: the earlier IOCF records first, then the series announced on the site (`src/data/boardHistory.mjs`). A series with no winner counts as drawn; whitewashes and the biggest win use the earlier records, where the score is known. The rules are in one file, so both pages agree, and the self-test checks them.
- **Score Calculator** (a board's Command Center → IOCF 2.0 → *Score Calculator*): enter the format, the opponent's council and the matches won, lost and drawn, and see the points each board would earn, step by step. The rules are `src/data/scoring.mjs` (format weights, the opponent factor 1.25 / 1.00 / 0.80, the win, draw, close-loss, whitewash and dominant-win points); the self-test reproduces every worked example of the IOCF 2.0 specification. The council score and the quarterly review will use the same file.

## IOCF 2.0 council score engine (not connected yet)

`src/data/commandCenter/councilScore.mjs` holds the IOCF 2.0 council rules as plain, tested code: a board's **monthly score** (series, tournaments, awards, activity), the **quarter score** (three months, plus 20% of the previous quarter from the second review), and the **quarterly review** (one swap at each border, with the promotion guard, the 3-series minimum and the entry ranks). The series points come from `src/data/scoring.mjs`. **Nothing in the site, the server or the database uses it yet, and nothing counts before a 2.0 start date is given to it, so IOCF 1.0 is unaffected.** The self-test reproduces the specification's worked examples (India's 50.34 month, the tri-series, the review table, the guard case). 
**Council Score Preview** (Admin dashboard → Council Score Preview, `GET /api/command/admin/council-preview?start=YYYY-MM-DD&months=3`): a **read-only** run of the engine on the real series, as if 2.0 had started on a date you choose. It shows each board's monthly scores, quarter score, how many of its opponents were in a higher, the same or a lower council (a sign of choosing easy opponents), and the review that would follow, with the promotion guard. It writes nothing and counts for nothing. The adapters (`server/command/councilPreview.mjs`) read the earlier IOCF records (the 2026 season, with the end date taken from each series' dates) and the series announced on the site (using the admin's match details only when every match has a winner). Councils come from the salary program's seats when boards are seated, otherwise from the sheet's council list (about half the boards), and a board with no council counts as "same". Tournaments and awards are not in the preview yet.

## IOCF 2.0 credit ledger rules and the Opening Credits preview (not connected yet)

`src/data/commandCenter/ledger.mjs` holds the IOCF 2.0 Board Credits rules as plain, tested code: the **opening split** (up to 100,000 available, the rest locked; a negative balance starts negative), the **ledger** (a line can only be posted once; locked credits accept only the opening, stadiums, franchise packages and a stadium refund), **paying a stadium or package** (locked first, then available, refused if available cannot cover the rest), the **stadium limit** (10, then 11 to 15 with explicit approval, then refused), the **overdraft and freeze** (−50,000), **joining a series and trades**, **series settlement** (checked in the self-test against the current 1.0 rule), **umpire fees, limits and fines**, and the exact division of the **league award fund** and of **team prizes**. **Nothing in the site uses it yet, so the current credits are untouched.**

**Opening Credits Preview** (Admin dashboard → Opening Credits Preview, `GET /api/command/admin/opening-credits`): read only. For every board it shows the sheet's credits, the changes still pending, the closing balance, and what it would start 2.0 with (available and locked), plus a warning if series have no result yet or credit changes are not yet entered in the sheet. Nothing is applied.

## "IOCF 2.0 is coming" (home page)

`src/components/Iocf2Coming.tsx` is the public explainer on the IOCF Main page: a typed headline, animated counters and bars, step-by-step flows, worked examples with real numbers, a live score calculator (it uses `src/data/scoring.mjs`), a question-and-answer list and a glossary, in **thirteen tabs**: Overview, How it works (a month, a quarter, a year, a chairman's checklist), Councils, Funding & salaries, Promotion & relegation (with a full worked review), The score, Credits, Umpires, Leagues & packages, Champions Trophy, Fair play & appeals, Questions and Glossary. The content is in `src/components/iocf2/` (`ui.tsx` shared pieces, `tabsA.tsx`, `tabsB.tsx`, `tabsC.tsx`). It is plain text written into those files: **nothing is read from live data and no board's balance or score is shown.** The funding bars read the same table as the salary program (`psp.mjs`). When a rule changes, change the text there too (the package list and the umpire fee table are constants in `tabsB.tsx`). With "reduce motion" switched on, it shows as static text. Its start date reads "to be announced" until you edit it.

## IOCF 2.0 umpire points (not connected yet)

`src/data/commandCenter/umpirePoints.mjs` holds what a hosted match is worth for the umpire ranking (Club 20, T10 40, T20 and 100 balls 60, Limited 4 Innings 60, Test 80, ODI 100; tournaments the same as series; franchise league and Champions League matches 60, as in IOCF 1.0), how a month's matches add up (`tally`: points, the board's credits and matches, with at most 2 matches a day counting; there is no monthly limit), and the ranking order (`rankUmpires`: points, then matches hosted, then name). Umpire points start from zero in 2.0. Nothing live uses it yet; the Umpires tab of the "IOCF 2.0 is coming" section shows the table.

**Umpire Ranking Preview** (Admin dashboard → Umpire Ranking Preview, `GET /api/command/admin/umpire-preview?start=YYYY-MM-DD&month=YYYY-MM`): read only. From the series matches recorded on the site (with an umpire and a result, in an accepted series; `server/command/umpireRanking.mjs`) it shows the umpire ranking for the whole period and for a month (points, matches, and the credits his board earns from him), and, for each board, how many umpires it has registered, how many were active in the month, how many it is short of the 2 required, and what a first month of shortfall would cost. Series still in the IOCF records and tournament and league matches are not on the site yet, so they are not included. The public Umpire Rankings still show the IOCF 1.0 points from the sheet.

## What visitors see on the profiles (computed from the finished series and the rankings)

All of these are read from data the site already has; none changes a number or a rule.
- **Form guide** (every board page, the Boards list cards, the chairman page): the last 5 series as W / D / L badges (`formOf` in `src/data/boardHistory.mjs`).
- **Top rivals** (board page): the three opponents played most in two-board series, with the record and a link to compare (`rivalsOf`). **Rivalries** (a Rankings tile): the most played and the closest rivalries (`rivalries`, closest needs at least 4 series).
- **Rank history** (board page): a line chart of the board's rank over time, per format, from the rank history saved at each sync (`rankSeries`; it needs at least two saved days).
- **This month in IOCF** (home page): series played, the boards with the most series won, the biggest win, the busiest board, boards unbeaten (3 or more series) and the boards rising in the rankings, for the latest month with at least 5 finished series (`latestMonth`, `monthHighlights`). A series' month is the month it **ended**: `src/data/seriesDates.mjs` reads the end date from the sheet's dates text (so "25th - 1st Dec" under the November banner is a December series), and the server adds an `at` date to each series in `/public/series-results`.
- **Team of the League / Team of the Tournament** (the league page and the tournament's player statistics): an eleven picked by a fixed rule (5 batters by runs, 4 bowlers by wickets, the best all-rounder, the player with most dismissals; `src/data/teamOfStats.mjs`), shown with the rule.

## Animated features

- **Wins Race** (a Rankings tile, and a small version on the home page): the season replayed week by week as an animated bar race of series won (or played), from the dated series (`raceFrames`, `topOf`, `captionFor` in `src/data/raceFrames.mjs`; `src/components/animated/WinsRace.tsx`). It plays once when it scrolls into view, has play/pause, replay, a date slider, speed, a "series played" switch and a table view, and announces changes of the leader. With "reduce motion" it shows the final standings and the slider steps without sliding. It pauses when the browser tab is hidden.
- **Results ticker** (home page): a slim, slowly scrolling strip of the latest 12 finished series (`latestResults`; `src/components/animated/ResultsTicker.tsx`), each linking to the two boards' head to head. Hover, keyboard focus or its pause button stops it; with "reduce motion" it is a still strip you can swipe. The CSS is `.iocf-marquee` in `src/index.css`.
- **Play the review** (the Promotion & relegation tab of the "IOCF 2.0 is coming" section): the worked quarterly review as four steps (rank, check, swap, new councils) with boards sliding between the councils. It runs the real review code (`proposeReview`), and a switch strengthens the Champions' bottom board to show the promotion guard stopping a swap.
- The **Rivalries** tile of Rankings (the most played and the closest rivalries) is wired up in the same change.

## Player statistics (CSV exports)

Per-player statistics come from STUMPS scorer exports kept in `All Assests/`:

| Folder | Command | Writes | Used by |
| --- | --- | --- | --- |
| `All  Season 1 Franchise League Stats/` | `npm run league-stats` | `src/data/leagueStats.json` | Franchise Leagues → team → player |
| `All 2026 Major Tournaments Stats/` (empty: the administrator uploads these CSVs in the Command Center) | `npm run tournament-stats` | `src/data/tournamentStats.json` | Major Tournaments → 2026 → Player Statistics |

Run the command again after replacing or adding a CSV. Related settings:
- `SQUAD_ALIASES` in `src/data/leagueStats.ts` — pairs a scorer's spelling of a name with the squad sheet's, where the automatic matching cannot.
- `TEAM_FIXES` in `src/data/tournamentStats.ts` — maps a team name in an export to the right board.
- `ONLY_RUNS_OR_WICKETS` in `scripts/build-tournament-stats.mjs` — tournaments where only players with runs or wickets are kept (Lone Warrior).

## Other things you can edit

| To change… | Edit |
| --- | --- |
| Chairman portraits | Put the photos in `Image Assests/Chairman Pictures/`, then `npm run chairmen` (writes `public/chairmen/<board>.webp`) |
| Board Instagram accounts | `src/data/social.ts` |
| The IOCF Instagram button on the Main page | `INSTAGRAM_URL` in `src/components/IocfHome.tsx` |
| A player the sheet's roster misses | `extraPlayers` in `src/data/players.ts` (steps aside once the sheet lists them) |
| Player photos | `src/data/photos.ts` |
| The list of profiles, their names and colours | `viewerProfiles` in `src/data/portfolio.ts` |
| Major Tournament descriptions | `ABOUT` in `src/components/IocfTournaments.tsx` |
| The IOCF logo | Replace `IOCF logo.png` (transparent PNG), then `npm run images` (rebuilds the WebP logos and the share image in `public/assets/`) |

## Project layout

```
src/
  App.tsx                    opening → profile choice → the chosen profile
  data/
    store.ts                 loads the live dataset (API → json → bundled snapshot)
    boards.ts, players.ts    boards and players (+ small manual additions)
    leagues.ts, leagueStats.ts, franchise.ts      franchise leagues and their statistics
    tournaments.ts, tournamentStats.ts            major tournaments and their statistics
    social.ts, photos.ts, chairmanContent.ts      Instagram links, photos, chairman text
    commandCenter/           the 26 board themes, the module list, colour helpers
    commandApi.ts            client for the Command Center API
  components/
    IocfHome / IocfChairmen / IocfBoards / IocfPlayers /
    IocfUmpires / IocfLeagues / IocfTournaments / IocfCommandCenter   one file per profile
    command-center/          board dashboard, administrator dashboard, landscapes, mascots
    GlobalSearch, MyIocf, SiteFooter, ProfileSelector, OpeningSequence
scripts/
  sync/                      turns the sheet into the dataset (boards, leagues, tournaments, …)
  build-*.mjs                images, chairman portraits, league and tournament statistics
api/iocf-data.mjs            Vercel function: the sheet as JSON
api/command-center.mjs       Vercel function: the Command Center API (logic in server/command/)
server/serve.mjs             Fly.io / Docker server with scheduled re-sync
android/, ios/               Capacitor projects
```

**Stack:** React 18, TypeScript, Vite 6, Tailwind CSS 4, Framer Motion 11, Lenis, ExcelJS, Capacitor 8.

## Keeping Supabase egress low (free plan)

The free plan allows 5 GB of data leaving Supabase a month. To stay under it:
- **Only changed rows are downloaded.** Each server keeps the last copy of the statistics, series, auction, rank and series-details tables in memory and reads only a small key + time-stamp list from Supabase; rows are downloaded again only when their time-stamp changed (`KeyedRest.listChanged`, `SeriesRest.seriesList` in `server/command/store.mjs`).
- **Rankings are re-worked out at most once an hour** (`RANK_REFRESH_MS`, was 10 minutes), because each refresh reads the whole statistics table.
- **Public statistics stay cached only 30-60 seconds**, so an uploaded statistics file shows on the Players profile within a minute (reading is cheap anyway: only changed rows are downloaded).
- Data that must stay in Supabase: accounts, series, auction/trade/franchise rows, backups. Everything else (squads, credits, results) is already in the Google Sheet.

## Deploying

- **Vercel:** static site plus the `api/iocf-data` function (`vercel.json`).
- **Fly.io / Docker:** `Dockerfile` and `fly.toml` run `server/serve.mjs`, which serves the build and re-syncs the sheet on a timer.
- **Android / iOS:** `npm run cap:sync` builds and copies the site into the native projects; `npm run cap:android` / `npm run cap:ios` open them. In the native apps the data address is the deployed site's, set in `src/data/store.ts` (`SITE`).

## Accessibility

- `prefers-reduced-motion` is respected: smooth scrolling, the custom cursor, tilt and other effects turn off.
- Hover effects only run on devices with a precise pointer; touch devices get tap interactions.
- Overlays and the profile picker close with Esc; the opening sequence can be skipped with Enter or Esc.

### Keeping the sign-in off the public website (optional)

Browsers' phishing checks can flag a public site that contains a username and password form. To avoid that, run two deployments of this repository: the public site built **without** the Command Center, and a separate staff site with it.

- **Public project:** set `VITE_COMMAND_CENTER` = `off` and `COMMAND_CENTER_SIGNIN` = `off` (Vercel → Settings → Environment Variables), then redeploy. The Command Center profile, its login page and the login endpoint do not exist there.
- **Staff project** (a second Vercel project from the same repository, e.g. `iocf-staff`): leave both unset, and give it the same `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `COMMAND_CENTER_SESSION_SECRET`. Chairmen and administrators sign in there.

With nothing set, everything works as before (one site, Command Center included).

### Rank movement

Every ranking in the Rankings profile has a **Move** column (▲ up, ▼ down, NEW). The server re-works out all rankings from the live data at most every 10 minutes (when someone opens a ranking), compares them with the last ranks it stored (table `command_rank_state`, created by `server/command/rank.sql`), and records when each entry's rank last changed. A move shows for **10 days** and then disappears. The first run only stores a baseline, so nothing shows as moved until something changes. Moves are tracked for the top 100 of each ranking.

