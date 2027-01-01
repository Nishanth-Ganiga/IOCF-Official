// The Command Center API. Framework-free: `handle(req)` takes a plain request description and returns a plain response,
// so the same code runs on Vercel, on the Node server (Fly) and in the dev server, and can be tested without a network.
//
//   POST /login                         { role: 'admin' | 'board', username, password }
//   POST /logout
//   GET  /me
//   GET  /boards/:slug/dashboard        admin: any board; board account: only its own
//   GET  /admin/overview                admin only
//   GET  /admin/accounts                admin only
//   PATCH /admin/accounts/:accountId    admin only   { status?, chairmanName? }
//   PUT  /admin/boards/:slug/modules    admin only   { moduleId, enabled }
//   PUT  /admin/boards/:slug/account    admin only   { username?, password?, chairmanName? }  creates or updates the board's login
//   GET  /admin/series                 admin only   every series, any status
//   PUT/DELETE /admin/series/:id/result  admin only  { winner: <board slug> | 'draw', note? }  records / clears the series result
//   DELETE /admin/series/:id           admin only   removes a series for good
//   GET  /admin/audit                   admin only
//   GET  /boards/:slug/credits          the board's balance and history (own board; admin: any)
//   GET  /admin/credits                 admin only   every board's balance + recent adjustments
//   PUT/DELETE /admin/series-stats/:key  admin only  { csv, name? } uploads / removes the scorer statistics of a series
//   PUT  /admin/series-meta/:key        admin only   { format }  sets the format of an earlier series
//   GET  /series-meta, /series-stats, /series-stats/:key   signed-in: formats of earlier series, statistics of a series
//   GET  /public/series-stats           public: every player's totals over the uploaded series
//   GET  /public/rank-moves/:ranking    public: how far each entry of a ranking moved in the last 10 days (refreshes the ranks)
//   GET  /public/league-stats           public: statistics uploaded for a franchise league (replace its bundled CSV)
//   GET  /public/tournament-stats       public: statistics uploaded for a Major Tournament (replace its bundled CSV)
//   GET  /public/series-results         public: series with a recorded result + formats of earlier series (rankings)
//   GET  /public/series-stats/lines     public: the statistics of every series line by line, with its format
//   POST /admin/credits/entered         admin only   { seriesId | adjustmentId | all: true, entered: boolean }  marks changes as entered in the sheet
//   POST /admin/credits/adjustments     admin only   { board, amount (+/-), reason }
//   DELETE /admin/credits/adjustments/:id  admin only
//   GET  /boards/:slug/fixtures         every match of every confirmed series (the calendar)
//   GET  /boards/:slug/series           the board's announced series, invitations and the upcoming list
//   POST /boards/:slug/series           announce a series (own board; the administrator can act for any board)
//   PUT  /boards/:slug/series/:id       edit it until an opponent accepts
//   POST /boards/:slug/series/:id/decline  turn an invitation down (own board; the administrator can act for any board)
//   POST /boards/:slug/series/:id/accept  accept an invitation (own board; the administrator can act for any board)
//   GET  /boards/:slug/stadiums         the board's stadiums, its requests and any "not accepted" messages (own board; admin: any)
//   POST /boards/:slug/stadiums         ask to build a stadium (own board; the administrator can act for any board)  { name, place }  (the level and the cost are fixed by the server)
//   POST /boards/:slug/stadiums/:id/dismiss  clear a "not accepted" message (own board; the administrator can act for any board)
//   DELETE /boards/:slug/stadiums/:id   withdraw a request that is still waiting (own board; the administrator can act for any board)
//   POST /admin/mirror                  admin only   writes everything on the site to the private mirror sheet now
//   GET  /admin/backups                 admin only   the stored daily backups (newest first)
//   POST /admin/backups                 admin only   makes a backup file now
//   POST /admin/backups/ensure          admin only   makes today's backup if there is none yet (the dashboard calls it once a day)
//   GET  /admin/backups/:key?part=n     admin only   one part of a backup file to download (base64 of the gzip file)
//   GET  /admin/council-preview?start=YYYY-MM-DD&months=3   admin only   READ-ONLY: the council scores and the review as if 2.0 had started on that date
//   GET  /admin/umpire-preview?start=YYYY-MM-DD&month=YYYY-MM   admin only   READ-ONLY: umpire points, the credits each board earns from its umpires, and who meets the monthly duty
//   GET  /admin/opening-credits         admin only   READ-ONLY: what each board would start IOCF 2.0 with (available / locked), from today's balances
//   GET  /admin/charters[/:id]         admin only   the tournament charters (e.g. the Champions Trophy 2027) and one in full
//   PUT  /admin/charters/:id            admin only   fills in / updates a charter (a draft until "published")
//   GET  /public/charters/:id           public       a published charter, with the boards that qualify directly
//   GET  /cron/backup                   scheduler    the daily backup (needs CRON_SECRET: Vercel Cron sends it as a Bearer token)
//   GET  /admin/stadiums                admin only   the requests waiting, and the recent decisions
//   POST /admin/stadiums/:id/accept     admin only   adds the stadium to the board's list (the cost is deducted in the sheet by hand)
//   POST /admin/stadiums/:id/decline    admin only   { reason? }  the request leaves the queue; the board is told it was not accepted
//
// Every permission check below runs on the server for every request. The browser's own state is never trusted.
import { readFileSync } from 'node:fs';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { SERIES_CFG, STADIUMS, busyPlayers, busyProblem, activeCount, busyOn, rangeOf, declinedVisibleTo, adminView, calendarEntries, todayIst, validateResult, isLive, newSeries, toApi, validateSeries } from './series.mjs';
import { computeAllRankings } from '../../src/data/commandCenter/rankingsCompute.mjs';
import { movesOf, updateState } from '../../src/data/commandCenter/rankMoves.mjs';
import { FORMAT_CHOICES, KEY_RE, LEAGUE_IDS, TOURNAMENT_IDS, aggregate, decodeStats, parseUpload } from './seriesStats.mjs';
import { pendingOf, ledger, settleSeries, validateAdjustment } from './credits.mjs';
import { mirrorConfigured, runMirror } from '../mirror/mirror.mjs';
import { councilMap, recordSeries, runPreview, siteSeries } from './councilPreview.mjs';
import { buildUmpireRanking, hostedMatches } from './umpireRanking.mjs';
import { matchMonths } from '../../src/data/commandCenter/umpirePicks.mjs';
import { SETTING_KEY as PICKS_SETTING, picksBySeries, picksEnabled, picksKey, pickIssue, umpireList } from './umpirePicks.mjs';
import { OPENING_LIMIT, OVERDRAFT_LIMIT, openingSplit, standing } from '../../src/data/commandCenter/ledger.mjs';
import { isHiddenBoard } from '../../src/data/hiddenBoards.mjs';
import { CHARTERS, charterKey, charterOf, emptyCharter, validateCharter } from './charters.mjs';
import { PART_CHARS, createBackup, keepOf, runDailyBackup, summaryOf, verifyRow } from './backup.mjs';
import { handlePsp, pspAttention, rosterOf } from './pspRoutes.mjs';
import { handleAuction } from './auctionRoutes.mjs';
import { findUmpire, handlePublicScore, handleScore, updateUmpire } from './scoreRoutes.mjs';
import { handleScoreExtras } from './scoreExtras.mjs';
import { franchiseAttention, handleFranchise } from './franchiseRoutes.mjs';
import { directIncoming, directPendingAll } from './directRoutes.mjs';
import { publicResults, salesWaiting } from './resultsRoutes.mjs';
import { hostOf as hostLeagueOf } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { handleSeriesMatches, smKey } from './seriesMatches.mjs';
import { istDay as istDayOf, matchesOn, validDate } from './todayMatches.mjs';
import { withSquadChanges } from './squadOverlay.mjs';
import { handleTrade, tradeAdminWaiting, tradeIncoming } from './tradeRoutes.mjs';
const MLC_HOST = 'usa';
import { leadersProblem, squadEntries, squadLimits, squadProblem } from '../../src/data/commandCenter/squads.mjs';
import { MAX_PENDING, STADIUM_COST, STADIUM_LEVEL, countryOf, newRequest, noticeFor, stadiumLists, takenNames, toApi as stadiumToApi, validateRequest } from './stadiums.mjs';
import { dummyHash, hashPassword, parseCookies, signSession, verifyPassword, verifySession } from './crypto.mjs';

const read = (rel) => JSON.parse(readFileSync(new URL(rel, import.meta.url), 'utf8'));
export const BOARDS = read('../../src/data/commandCenter/boards.json');
export const MODULES = read('../../src/data/commandCenter/modules.json');

export const COOKIE = 'iocf_cc';
const SESSION_MS = 8 * 60 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_USER_FAILS = 5; // wrong passwords per IP + username in the window
const MAX_IP_FAILS = 30; // per IP in the window
const MAX_ACCOUNT_FAILS = 10; // in a row, whoever tries: the account locks
const ACCOUNT_LOCK_MS = 30 * 60 * 1000;

const ACTIONS = {
  login_success: 'Signed in',
  login_failed: 'Failed sign-in',
  login_locked: 'Sign-in blocked (too many attempts)',
  login_inactive: 'Sign-in refused (inactive account)',
  login_wrong_portal: 'Sign-in refused (wrong login type)',
  logout: 'Signed out',
  account_activated: 'Account activated',
  account_deactivated: 'Account deactivated',
  chairman_updated: 'Chairman information updated',
  modules_changed: 'Board modules changed',
  board_preview: 'Board dashboard previewed',
  account_created: 'Account created',
  credentials_reset: 'Credentials reset',
  credentials_set: 'Login set by administrator',
  series_announced: 'Series announced',
  series_edited: 'Series edited',
  series_accepted: 'Series accepted',
  series_declined: 'Series declined',
  series_deleted: 'Series deleted by administrator',
  series_final_teams: 'Final teams chosen',
  series_result_set: 'Series result recorded',
  series_result_cleared: 'Series result cleared',
  credit_adjusted: 'Board credit adjusted',
  credit_adjustment_removed: 'Credit adjustment removed',
  credit_marked_entered: 'Credit changes marked as entered in the sheet',
  series_stats_uploaded: 'Statistics uploaded',
  series_stats_removed: 'Series statistics removed',
  series_format_set: 'Series format set',
  stadium_requested: 'Stadium requested',
  stadium_withdrawn: 'Stadium request withdrawn',
  stadium_accepted: 'Stadium request accepted',
  stadium_declined: 'Stadium request declined',
  mirror_written: 'Backup sheet updated',
  backup_created: 'Backup file created',
  charter_saved: 'Tournament charter saved',
  backup_downloaded: 'Backup file downloaded',
  psp_year_added: 'Salary year added',
  psp_month_enabled: 'Salary month enabled',
  psp_month_changed: 'Salary month changed',
  psp_seat_assigned: 'Council position assigned',
  psp_seat_cleared: 'Council position cleared',
  psp_rank_set: 'Monthly rank set',
  psp_rank_cleared: 'Monthly rank cleared',
  psp_rankings_published: 'Monthly rankings published',
  umpire_picks_setting: 'Umpire picks at announcement switched',
  psp_settings_changed: 'Salary settings changed',
  psp_salary_submitted: 'Player salary submitted',
  psp_review_started: 'Salary request review started',
  psp_request_approved: 'Salary request approved and credited',
  psp_request_declined: 'Salary request declined',
  franchise_list_submitted: 'Franchise league player list sent',
  franchise_list_reopened: 'Franchise league player list reopened',
  franchise_list_deleted: 'Franchise league player list deleted',
  trade_requested: 'Trade window request sent',
  trade_accepted: 'Trade accepted',
  trade_rejected: 'Trade window request rejected',
  trade_approved: 'Trade window request approved',
  trade_cancelled: 'Trade window request withdrawn',
  trade_removed: 'Trade window request removed',
  series_match_details: 'Series match details saved',
  direct_signing_requested: 'Direct signing requested',
  direct_signing_accepted: 'Direct signing accepted',
  direct_signing_rejected: 'Direct signing rejected',
  direct_signing_cancelled: 'Direct signing request withdrawn',
  direct_signing_reset: 'Direct signing reset',
  direct_signing_changed: 'Direct signing changed (an accepted one was cancelled)',
  auction_sale_entered: 'Auction sale entered',
  auction_sale_approved: 'Auction sale approved',
  auction_sale_rejected: 'Auction sale rejected',
  auction_sale_removed: 'Auction sale removed',
  auction_date_set: 'Auction date set',
  extra_signing_entered: 'Extra direct signing entered',
  extra_signing_removed: 'Extra direct signing removed',
  auction_results_locked: 'Auction results locked or unlocked',
  auction_preauction_confirmed: 'Pre-auction signings confirmed',
  auction_package: 'Franchise package approved or withdrawn',
  auction_results_completed: 'Auction closed or reopened',
  auction_sale_price: 'Auction sale price changed',
  mlc_team_added: 'MLC 2027 team added',
  mlc_team_edited: 'MLC 2027 team edited',
  mlc_team_removed: 'MLC 2027 team removed',
  auction_status: 'Auction status changed',
  auction_franchise_added: 'Auction franchise added',
  auction_franchise_edited: 'Auction franchise edited',
  auction_franchise_removed: 'Auction franchise removed',
  auction_player_added: 'Auction player added',
  auction_player_edited: 'Auction player edited',
  auction_player_removed: 'Auction player removed',
  auction_signing_set: 'Pre-auction signing set',
  auction_signing_removed: 'Pre-auction signing removed',
  auction_selection_added: 'Auction selection added',
  auction_selection_edited: 'Auction selection edited',
  auction_selection_removed: 'Auction selection removed',
  auction_announcement_added: 'Auction announcement added',
  auction_announcement_edited: 'Auction announcement edited',
  auction_announcement_removed: 'Auction announcement removed',
};
export const actionLabel = (a) => ACTIONS[a] ?? a;

const json = (status, body, headers = {}) => ({
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  body,
});
const fail = (status, code, message, extra = {}) => json(status, { error: { code, message, ...extra } });

const publicUser = (a) => ({ accountId: a.account_id, role: a.role, username: a.username, board: a.board_slug ?? null, boardName: a.board_name ?? null, chairmanName: a.chairman_name ?? null, ...(a.role === 'umpire' ? { umpireName: a.umpire_name ?? a.username } : {}) });

const RANK_REFRESH_MS = 60 * 60 * 1000; // (was 10 minutes: every refresh reads the whole statistics table)

/** `allowSquadOverlap` switches off the "one squad at a time" rule: for tests of other series rules only, never set in production. */
export function createHandler({ store, env = process.env, now = () => Date.now(), rankInput, mirrorFetch = fetch, allowSquadOverlap = false }) {
  const secret = env.COMMAND_CENTER_SESSION_SECRET || randomBytes(32).toString('hex'); // a per-process secret still works for dev/tests
  const production = Boolean(env.COMMAND_CENTER_SESSION_SECRET);

  const cookie = (value, maxAgeSec, secure) => `${COOKIE}=${value}; Path=/api/command; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSec}${secure ? '; Secure' : ''}`;
  const isHttps = (req) => (req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() === 'https';

  const audit = (action, actor, target, req, detail) =>
    store.addAudit({ action, actor: actor?.username ?? actor ?? null, actor_role: actor?.role ?? null, target: target ?? null, ip: req.ip ?? null, detail: detail ?? null }).catch(() => undefined);

  /** The signed-in account for this request, or null. The account is read from the database every time, so a
   *  deactivation, a reset or a role change takes effect on the very next request. */
  async function authenticate(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE];
    const s = verifySession(token, secret, now());
    if (!s) return null;
    if (s.role === 'umpire') {
      const u = await findUmpire(store, String(s.aid).replace(/^u:/, '')).catch(() => null);
      return u && u.status === 'active' && u.session_version === s.sv ? u : null;
    }
    const account = await store.findById(s.aid);
    if (!account || account.status !== 'active' || account.session_version !== s.sv || account.role !== s.role) return null;
    return account;
  }

  // ---- rank movement: every ranking is re-worked out at most every 10 minutes (when someone asks), and the new ranks are compared with the old
  let refreshing = null;
  const baseRankInput = rankInput ?? (async () => (await import('./rankInput.mjs')).loadRankingInput({ store }));
  // the squads as the sheet has them, with the Trade Window's releases, new players and trades on top
  const loadRankInput = async () => {
    const input = await baseRankInput();
    return { ...input, dataset: await withSquadChanges(input.dataset, store) };
  };
  function refreshRankings() {
    refreshing ??= (async () => {
      try {
        const t = now();
        const meta = await store.rankGet('_meta');
        if (meta && t - meta.state.at < RANK_REFRESH_MS) return;
        await store.rankPutMany([{ key: '_meta', state: { at: t, entries: {} }, updated_at: t }]); // claim this refresh
        let ranks;
        try {
          ranks = computeAllRankings(await loadRankInput());
        } catch (e) {
          // the sheet could not be read: try again in a minute rather than hammering it
          await store.rankPutMany([{ key: '_meta', state: { at: t - RANK_REFRESH_MS + 60_000, entries: {} }, updated_at: t }]);
          throw e;
        }
        const old = new Map((await store.rankList()).map((r) => [r.key, r.state]));
        const rows = [];
        for (const [id, list] of Object.entries(ranks)) {
          const { state, changed } = updateState(old.get(id), list, t);
          if (changed) rows.push({ key: id, state, updated_at: t });
        }
        await store.rankPutMany(rows);
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /** A module with a `boards` list (the MLC 2027 auction: the USA Board) exists for those boards only. */
  const forBoard = (m, slug) => !m.boards || m.boards.includes(slug);
  const enabledModules = async (slug) => {
    const overrides = await store.moduleOverrides(slug);
    return MODULES.filter((m) => m.status === 'active' && forBoard(m, slug) && (overrides.find((o) => o.module_id === m.id)?.enabled ?? m.defaultEnabled !== false)).map((m) => m.id);
  };

  // the IOCF sheet's dataset (boards, players, umpires) for the salary program, kept for a minute
  let datasetCache = null;
  const loadDataset = async () => {
    if (datasetCache && now() - datasetCache.at < 60_000) return datasetCache.dataset;
    const dataset = (await loadRankInput()).dataset;
    datasetCache = { at: now(), dataset };
    return dataset;
  };

  /** Every stadium list the series rules use: the old sheet's stadiums plus every accepted request. */
  const stadiumsNow = async () => {
    try {
      return stadiumLists(await store.stadiumList());
    } catch (err) {
      if (err?.code === 'stadiums_missing') return STADIUMS; // the table is not set up yet: the old list alone
      throw err;
    }
  };

  /** Chooses the two boards that play the final of a trilateral / quadrilateral series: the host board or the administrator, until the final is set up for scoring. */
  async function setFinalTeams(cur, body) {
    if (cur.series_type === 'bilateral') return fail(400, 'invalid', 'A bilateral series has no separate final.');
    if (cur.status !== 'accepted') return fail(409, 'not_confirmed', 'The finalists can be chosen once the series has been accepted.');
    const all = [cur.host, ...cur.opponents];
    const teams = Array.isArray(body?.teams) ? body.teams.map(String) : [];
    if (teams.length !== 2 || teams[0] === teams[1] || teams.some((x) => !all.includes(x))) return fail(400, 'invalid', 'Choose two different boards of this series for the final.');
    const set = await store.scoreGet(`match-${cur.id}-${cur.matches}`).catch(() => null);
    if (set) return fail(409, 'set_up', 'The final has already been set up for scoring, so its teams can no longer be changed.');
    const t = now();
    let row;
    try {
      row = await store.seriesUpdate(cur.id, { final_teams: teams, updated_at: t });
    } catch (err) {
      return fail(503, 'final_missing', 'The final teams need one line added in Supabase (server/command/series.sql, the final_teams line). Ask the administrator.');
    }
    return { row, t, teams };
  }

  // ---- login ----
  async function login(req) {
    const { role, username, password } = req.body ?? {};
    if (!['admin', 'board', 'umpire'].includes(role) || typeof username !== 'string' || typeof password !== 'string' || !username.trim() || !password || password.length > 200) {
      return fail(400, 'bad_request', 'Enter your username and password.');
    }
    const name = username.trim().toLowerCase().slice(0, 80);
    const t = now();
    const userKey = `login:${req.ip}:${name}`;
    const ipKey = `login-ip:${req.ip}`;
    const [u, ip] = await Promise.all([store.getRate(userKey, t), store.getRate(ipKey, t)]);
    if (u.count >= MAX_USER_FAILS || ip.count >= MAX_IP_FAILS) {
      const retry = Math.max(1, Math.ceil((Math.max(u.count >= MAX_USER_FAILS ? u.reset_at : 0, ip.count >= MAX_IP_FAILS ? ip.reset_at : 0) - t) / 1000));
      await audit('login_locked', name, null, req);
      return fail(429, 'rate_limited', 'Too many attempts. Please wait before trying again.', { retryAfter: retry });
    }

    // logins typed into the Supabase table are picked up (hashed, readable copy wiped) before the check
    await store.absorb?.().catch(() => undefined);

    const account = role === 'umpire' ? await findUmpire(store, name) : await store.findByUsername(name);
    const bump = (acc, patch) => (acc.role === 'umpire' ? updateUmpire(store, acc, patch, 'system', now) : store.update(acc.id, patch));
    if (account?.locked_until && new Date(account.locked_until).getTime() > t) {
      await audit('login_locked', name, account.account_id, req);
      return fail(429, 'account_locked', 'This account is temporarily locked after repeated failed attempts. Try again later.', { retryAfter: Math.ceil((new Date(account.locked_until).getTime() - t) / 1000) });
    }
    // the hash is checked even for an unknown username, so both cases take the same time
    const ok = await verifyPassword(password, account?.password_hash ?? (await dummyHash()));

    if (!account || !ok) {
      await Promise.all([store.bumpRate(userKey, WINDOW_MS, t), store.bumpRate(ipKey, WINDOW_MS, t)]);
      if (account) {
        const fails = (account.failed_logins ?? 0) + 1;
        await bump(account, { failed_logins: fails, locked_until: fails >= MAX_ACCOUNT_FAILS ? new Date(t + ACCOUNT_LOCK_MS).toISOString() : account.locked_until ?? null });
      }
      await audit('login_failed', name, account?.account_id ?? null, req);
      return fail(401, 'invalid_credentials', 'Incorrect username or password.');
    }
    // the password is right from here on
    if (account.status !== 'active') {
      await audit('login_inactive', name, account.account_id, req);
      return fail(403, 'inactive', 'This account is inactive. Please contact the IOCF administrator.');
    }
    if (account.role !== role) {
      await audit('login_wrong_portal', name, account.account_id, req);
      return fail(403, 'wrong_portal', account.role === 'admin' ? 'This account is not authorized for Board Login. Use Admin Login.' : 'This account is not authorized for Admin Login. Use Board Login.');
    }

    await Promise.all([store.clearRate(userKey), bump(account, account.role === 'umpire' ? { failed_logins: 0, locked_until: null, last_login_at: t } : { failed_logins: 0, locked_until: null, last_login_at: new Date(t).toISOString() })]);
    await audit('login_success', account, account.account_id, req);
    const token = signSession({ aid: account.id, role: account.role, sv: account.session_version, iat: t, exp: t + SESSION_MS }, secret);
    return json(200, { user: publicUser(account) }, { 'set-cookie': cookie(token, SESSION_MS / 1000, production || isHttps(req)) });
  }

  // ---- routes ----
  return async function handle(req) {
    try {
      const [a, b, c, d, e] = req.path;
      const method = req.method;

      if (method !== 'GET' && method !== 'HEAD') {
        // state-changing requests must come from this site's own scripts (custom header + same origin), never from another site
        const origin = req.headers.origin;
        if (req.headers['x-iocf-request'] !== '1') return fail(403, 'forbidden', 'Request not allowed.');
        if (origin && req.headers.host && new URL(origin).host !== req.headers.host) return fail(403, 'forbidden', 'Request not allowed.');
      }

      if (!store) return fail(503, 'not_configured', 'The Command Center backend is not configured yet.');
      // with a real database a shared session secret is required: a per-process one would log people out between server instances
      if (env.SUPABASE_URL && String(env.COMMAND_CENTER_SESSION_SECRET ?? '').length < 32) return fail(503, 'not_configured', 'The Command Center is not fully configured yet (session secret).');

      // a deployment can have sign-in switched off (COMMAND_CENTER_SIGNIN=off): staff sign in at the other address
      if (env.COMMAND_CENTER_SIGNIN === 'off' && a === 'login') return fail(404, 'not_found', 'Not found.');
      if (a === 'login' && method === 'POST' && !b) return await login(req);

      if (a === 'logout' && method === 'POST' && !b) {
        const who = await authenticate(req);
        if (who) await audit('logout', who, who.account_id, req);
        return json(200, { ok: true }, { 'set-cookie': cookie('', 0, production || isHttps(req)) });
      }

      // public: the matches scored on the website, never with the digits (server/command/scoreRoutes.mjs)
      if (a === 'public' && b === 'score') {
        const out = await handlePublicScore({ req, store, json, fail });
        if (out) return out;
      }

      // public: the totals of every player over the uploaded series (the Players profile shows them)
      if (a === 'public' && b === 'series-stats' && !c && method === 'GET') {
        const entries = (await store.statsList()).filter((e) => e.kind !== 'tournament' && e.kind !== 'league');
        const players = aggregate(entries, BOARDS);
        return json(200, { series: entries.length, players }, { 'cache-control': 'public, max-age=60, s-maxage=60' });
      }

      // public: how far each entry of a ranking has moved in the last 10 days
      if (a === 'public' && b === 'rank-moves' && c && !d && method === 'GET') {
        if (!/^[A-Za-z0-9._-]{1,120}$/.test(c)) return fail(400, 'invalid', 'Invalid ranking.');
        await refreshRankings().catch((e) => console.error('[command-center] rankings refresh:', e instanceof Error ? e.message : e));
        const row = await store.rankGet(c);
        return json(200, { moves: movesOf(row?.state, now()), updatedAt: row?.updated_at ?? null }, { 'cache-control': 'public, max-age=60, s-maxage=60' });
      }

      // public: the player statistics the administrator uploaded for a Major Tournament; they replace the bundled CSV of that tournament
      if (a === 'public' && b === 'tournament-stats' && !c && method === 'GET') {
        const entries = (await store.statsList()).filter((e) => e.kind === 'tournament');
        return json(200, { tournaments: Object.fromEntries(entries.map((e) => [e.key.slice(5), { title: e.title, tour: e.tour, fields: e.fields, rows: e.rows, uploadedAt: e.uploaded_at }])) }, { 'cache-control': 'public, max-age=30, s-maxage=30' });
      }

      // public: the approved Auction Results of a franchise league (MLC 2027, EEL 2027): teams, squads with prices, purses, the 2.0 credits boards earned
      if (a === 'public' && b === 'auction' && c && d === 'results' && !e && method === 'GET' && hostLeagueOf(c)) {
        let rows = [];
        try {
          rows = await store.auctionList();
        } catch (err) {
          if (err?.code !== 'auction_missing') throw err;
        }
        return json(200, publicResults(rows, c, BOARDS), { 'cache-control': 'public, max-age=20, s-maxage=20' });
      }

      // public: Major League Cricket 2027 – the auction (read only; the management routes below need a sign-in and the right account)
      if (a === 'public' && b === 'auction') {
        const out = await handleAuction({ req, who: null, store, BOARDS, json, fail, audit, now });
        if (out) return out;
      }

      // public: the player statistics the administrator uploaded for a franchise league (e.g. the Champions League, updated daily); they replace the bundled CSV
      if (a === 'public' && b === 'league-stats' && !c && method === 'GET') {
        const entries = (await store.statsList()).filter((e) => e.kind === 'league');
        return json(200, { leagues: Object.fromEntries(entries.map((e) => [e.key.slice(7), { title: e.title, tour: e.tour, fields: e.fields, rows: e.rows, uploadedAt: e.uploaded_at }])) }, { 'cache-control': 'public, max-age=30, s-maxage=30' });
      }

      // public: the series announced on the site that have a recorded result, and the formats given to earlier series (the Rankings profile)
      if (a === 'public' && b === 'series-results' && !c && method === 'GET') {
        const [series, meta] = await Promise.all([store.seriesList().catch(() => []), store.metaList().catch(() => [])]);
        return json(
          200,
          {
            series: series
              .filter((x) => x.status === 'accepted' && x.result_winner)
              .map((x) => ({ key: `site-${x.id}`, name: x.name, host: x.host, opponents: x.opponents, winner: x.result_winner === 'draw' ? null : x.result_winner, drawn: x.result_winner === 'draw', at: (() => { const d = (x.dates ?? []).filter(Boolean).sort().pop(); return d ? Date.parse(`${d}T06:00:00Z`) : x.result_at ?? null; })(), format: x.club_format ? `Club · ${SERIES_CFG.clubFormats.find((f) => f.id === x.club_format)?.label ?? x.club_format}` : x.format })),
            meta: Object.fromEntries(meta.map((m) => [m.key, m.format])),
          },
          { 'cache-control': 'public, max-age=60, s-maxage=60' },
        );
      }

      // public: the uploaded statistics of every series, line by line, with each series' format (player profiles split them by format)
      if (a === 'public' && b === 'series-stats' && c === 'lines' && method === 'GET') {
        const entries = (await store.statsList()).filter((e) => e.kind !== 'tournament' && e.kind !== 'league');
        const [meta, series] = await Promise.all([store.metaList().catch(() => []), store.seriesList().catch(() => [])]);
        const overrides = Object.fromEntries(meta.map((m) => [m.key, m.format]));
        const formatOf = (key) => {
          if (key.startsWith('site-')) {
            const s = series.find((x) => x.id === key.slice(5));
            return s ? (s.club_format ? `Club · ${SERIES_CFG.clubFormats.find((f) => f.id === s.club_format)?.label ?? s.club_format}` : s.format) : null;
          }
          return overrides[key] ?? null; // an earlier series without an override: the browser uses the format in the sheet
        };
        return json(200, { series: entries.map((e) => ({ key: e.key, name: e.name, kind: e.kind, format: formatOf(e.key), fields: e.fields, rows: e.rows })) }, { 'cache-control': 'public, max-age=60, s-maxage=60' });
      }

      // public: a published tournament charter, and the boards that qualify directly (the council's current seats)
      if (a === 'public' && b === 'charters' && c && !d && method === 'GET') {
        const meta = charterOf(c);
        const row = meta ? await store.auctionGet(charterKey(c)).catch(() => null) : null;
        if (!meta || !row?.data?.published) return fail(404, 'not_found', 'This charter has not been published yet.');
        const seats = await store.pspList('seats').catch(() => []);
        const directBoards = seats.filter((x) => x.council === meta.directCouncil).sort((x, y) => x.seat - y.seat).map((x) => BOARDS.find((bd) => bd.slug === x.board)?.name).filter(Boolean);
        return json(200, { id: meta.id, name: meta.name, when: meta.when, directPlaces: meta.directPlaces, directBoards, ...row.data, updatedAt: row.updated_at }, { 'cache-control': 'public, max-age=60, s-maxage=60' });
      }

      // the scheduled daily backup (Vercel Cron calls this with "Authorization: Bearer <CRON_SECRET>"); no cookie, only the secret
      if (a === 'cron' && b === 'backup' && !c && (method === 'GET' || method === 'POST')) {
        if (!env.CRON_SECRET) return fail(503, 'not_configured', 'Scheduled backups need CRON_SECRET in the server settings.');
        const given = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
        const h = (x) => createHash('sha256').update(String(x)).digest();
        if (!timingSafeEqual(h(given), h(env.CRON_SECRET))) return fail(401, 'unauthorized', 'Not allowed.');
        const r = await runDailyBackup({ store, now: now(), env });
        if (r.created) await audit('backup_created', 'scheduler', r.key, req, { sizeBytes: r.sizeBytes, complete: r.complete });
        return json(200, r);
      }

      // everything below needs a signed-in account
      const who = await authenticate(req);
      if (!who) return fail(401, 'unauthenticated', 'Please sign in.');

      if (a === 'me' && method === 'GET' && !b) return json(200, { user: publicUser(who) });

      // IOCF 2.0 website scoring: umpire accounts, matches, scoring (server/command/scoreRoutes.mjs)
      if (a === 'score' || a === 'notifications' || (a === 'admin' && b === 'score') || (a === 'boards' && b && c === 'score')) {
        const more = await handleScoreExtras({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn: async (slug) => (await enabledModules(slug)).includes('match-centre') });
        if (more) return more;
        const out = await handleScore({ req, who, store, BOARDS, loadDataset, json, fail, audit, now });
        if (out) return out;
      }
      // an umpire account reaches the scoring routes only: every other route belongs to boards and the administrator
      if (who.role === 'umpire') return fail(403, 'forbidden', 'Umpire accounts can only use the scoring pages.');

      // formats given to earlier series, and which series have statistics (any signed-in board may read these)
      if (a === 'series-meta' && !b && method === 'GET') {
        return json(200, { meta: Object.fromEntries((await store.metaList()).map((m) => [m.key, m.format])), choices: FORMAT_CHOICES });
      }
      if (a === 'series-stats' && !b && method === 'GET') {
        const list = await store.statsList({ summary: true });
        return json(200, { stats: list.filter((x) => x.kind !== 'tournament' && x.kind !== 'league').map((x) => ({ key: x.key, kind: x.kind, name: x.name, title: x.title, players: x.players, uploadedAt: x.uploaded_at })) });
      }
      if (a === 'series-stats' && b && !c && method === 'GET') {
        const entry = await store.statsGet(b);
        if (!entry) return fail(404, 'not_found', 'No statistics have been uploaded for this series.');
        return json(200, { key: entry.key, name: entry.name, title: entry.title, uploadedAt: entry.uploaded_at, players: decodeStats(entry, BOARDS) });
      }

      // IOCF 2.0 Trade Window (15–20 December 2026): new players, trades between boards, releases (server/command/tradeRoutes.mjs)
      if ((a === 'admin' && b === 'trade') || (a === 'boards' && b && c === 'trade')) {
        const out = await handleTrade({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn: async (slug) => (await enabledModules(slug)).includes('trade-window') });
        if (out) {
          if (req.method !== 'GET') datasetCache = null; // a decision changes the squads: read them afresh
          return out;
        }
      }

      // Major League Cricket 2027 auction management: the IOCF administrator and the USA Board only (server/command/auctionRoutes.mjs)
      if (a === 'auction') {
        const out = await handleAuction({ req, who, store, BOARDS, json, fail, audit, now, hostModuleOn: async () => (await enabledModules(MLC_HOST)).includes('mlc-auction') });
        if (out) return out;
      }

      // All Franchise League Updates: boards send their player list for MLC 2027 / EEL 2027; the administrator sees them (server/command/franchiseRoutes.mjs)
      if ((a === 'admin' && b === 'franchise') || (a === 'boards' && b && c === 'franchise')) {
        const out = await handleFranchise({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn: async (slug) => (await enabledModules(slug)).includes('franchise-updates') });
        if (out) return out;
      }

      // IOCF 2.0: the Player Salary Program (server/command/pspRoutes.mjs)
      if ((a === 'admin' && b === 'psp') || (a === 'boards' && b && c === 'psp')) {
        const out = await handlePsp({ req, who, store, BOARDS, loadDataset, json, fail, audit, now });
        if (out) return out;
      }

      if (a === 'boards' && b && c === 'dashboard' && method === 'GET') {
        const board = BOARDS.find((x) => x.slug === b);
        if (!board) return fail(404, 'not_found', 'Board not found.');
        if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
        const account = (await store.list()).find((x) => x.board_slug === board.slug);
        if (who.role === 'admin') await audit('board_preview', who, board.slug, req);
        return json(200, {
          board: board.slug,
          preview: who.role === 'admin',
          chairmanName: account?.chairman_name ?? null,
          modules: await enabledModules(board.slug),
          // IOCF 2.0: salary months waiting for this board's submission (a badge on the module)
          salaryActions: await pspAttention(store, { board: board.slug }),
          // Direct Signing requests waiting for this board's answer (a badge on All Franchise League Updates)
          franchiseRequests: await directIncoming(store, board.slug),
          // Trade Window requests waiting for this board's answer
          tradeRequests: await tradeIncoming(store, board.slug),
          // series invitations waiting for this board (shown as a badge); 0 if the series table is not set up yet
          invitations: await (async () => {
            try {
              const t = now();
              return (await store.seriesList()).filter((x) => isLive(x, t) && x.status === 'pending' && x.opponents.includes(board.slug) && !x.accepted.includes(board.slug)).length;
            } catch {
              return 0;
            }
          })(),
        });
      }

      if (a === 'boards' && b && c === 'fixtures' && !d && method === 'GET') {
        const board = BOARDS.find((x) => x.slug === b);
        if (!board) return fail(404, 'not_found', 'Board not found.');
        if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
        const t = now();
        const matches = (await store.seriesList()).filter((x) => x.status === 'accepted').flatMap((x) => calendarEntries(x, BOARDS));
        return json(200, { today: todayIst(t), matches });
      }

      if (a === 'boards' && b && c === 'credits' && !d && method === 'GET') {
        const board = BOARDS.find((x) => x.slug === b);
        if (!board) return fail(404, 'not_found', 'Board not found.');
        if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
        const lines = ledger(await store.seriesList(), await store.creditsList(), BOARDS).filter((l) => l.board === board.slug);
        return json(200, { pending: lines.filter((l) => !l.applied).reduce((n, l) => n + l.delta, 0), entries: lines.map(({ kind, at, delta, text, series, id, applied }) => ({ kind, at, delta, text, series: series ?? null, id: who.role === 'admin' ? (id ?? null) : null, entered: applied })) });
      }

      if (a === 'boards' && b && c === 'stadiums') {
        const board = BOARDS.find((x) => x.slug === b);
        if (!board) return fail(404, 'not_found', 'Board not found.');
        // the board's own chairman, or the master administrator acting for the board (so the administrator can test everything a board can do)
        const own = who.role === 'admin' || (who.role === 'board' && who.board_slug === board.slug);
        if (!own && who.role !== 'admin') return fail(403, 'forbidden', 'You do not have access to this board.');
        const t = now();
        const mustOwn = () => (own ? null : fail(403, 'forbidden', 'Only the board chairman or the administrator can do this.'));

        if (!d && method === 'GET') {
          const rows = await store.stadiumList();
          const mine = rows.filter((x) => x.board === board.slug);
          const lists = stadiumLists(rows);
          const venueOf = new Map(mine.filter((x) => x.status === 'accepted').map((x) => [x.name, x.venue]));
          return json(200, {
            level: STADIUM_LEVEL,
            cost: STADIUM_COST,
            country: countryOf(board),
            canAct: own,
            maxPending: MAX_PENDING,
            stadiums: (lists[board.slug] ?? []).map((name) => ({ name, venue: venueOf.get(name) ?? null, level: venueOf.has(name) ? STADIUM_LEVEL : null })),
            pending: mine.filter((x) => x.status === 'pending').sort((p, q) => q.requested_at - p.requested_at).map((x) => stadiumToApi(x, BOARDS)),
            notices: mine.filter((x) => noticeFor(x, board.slug, t)).sort((p, q) => (q.decided_at ?? 0) - (p.decided_at ?? 0)).map((x) => stadiumToApi(x, BOARDS)),
          });
        }

        if (!d && method === 'POST') {
          const no = mustOwn();
          if (no) return no;
          const rows = await store.stadiumList();
          if (rows.filter((x) => x.board === board.slug && x.status === 'pending').length >= MAX_PENDING) return fail(409, 'too_many', `You already have ${MAX_PENDING} requests waiting for the administrator. Wait for a decision before sending another.`);
          const v = validateRequest(req.body, board, BOARDS, takenNames(rows));
          if (v.error) return fail(400, 'invalid', v.error);
          const row = await store.stadiumPut(newRequest(v.value, board, who, randomUUID(), t));
          await audit('stadium_requested', who, row.key, req, { board: board.slug, name: row.name, venue: row.venue, ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
          return json(201, { request: stadiumToApi(row, BOARDS) });
        }

        if (d && e === 'dismiss' && method === 'POST') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.stadiumGet(d);
          if (!cur || cur.board !== board.slug || cur.status !== 'declined') return fail(404, 'not_found', 'Request not found.');
          await store.stadiumPut({ ...cur, acknowledged_at: t });
          return json(200, { ok: true });
        }

        if (d && !e && method === 'DELETE') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.stadiumGet(d);
          if (!cur || cur.board !== board.slug) return fail(404, 'not_found', 'Request not found.');
          if (cur.status !== 'pending') return fail(409, 'decided', 'The administrator has already decided on this request.');
          await store.stadiumPut({ ...cur, status: 'withdrawn', decided_by: who.username, decided_at: t });
          await audit('stadium_withdrawn', who, cur.key, req, { name: cur.name });
          return json(200, { ok: true });
        }
        return fail(404, 'not_found', 'Not found.');
      }

      if (a === 'boards' && b && c === 'series') {
        const board = BOARDS.find((x) => x.slug === b);
        if (!board) return fail(404, 'not_found', 'Board not found.');
        // the board's own chairman, or the master administrator acting for the board (so the administrator can test everything a board can do)
        const own = who.role === 'admin' || (who.role === 'board' && who.board_slug === board.slug);
        if (!own && who.role !== 'admin') return fail(403, 'forbidden', 'You do not have access to this board.');
        const t = now();
        const mustOwn = () => (own ? null : fail(403, 'forbidden', 'Only the board chairman or the administrator can do this.'));
        const limitMsg = (name, you) => `${you ? 'Your board is' : `${name} is`} already in ${SERIES_CFG.maxSeriesPerBoard} series on those dates. A board can play at most ${SERIES_CFG.maxSeriesPerBoard} series at a time; a new series can start the day after one of them ends.`;

        /** A sentence if a squad (the list of { key, name }) names a player who is already in the squad of another series that is still on, else null. */
        const squadBusy = (list, all, dates, exceptId) => {
          if (allowSquadOverlap) return null;
          const names = new Map(list.map((p) => [p.key, p.name]));
          return busyProblem(list.map((p) => p.key), busyPlayers(all, board.slug, t, rangeOf(dates), exceptId), (k) => names.get(k) ?? k);
        };

        if (!d && method === 'GET') {
          const all = await store.seriesList();
          const live = all.filter((x) => isLive(x, t));
          // the match details the administrator entered (winner, umpire, Man of the Match, Best Batsman, Best Bowler) of the confirmed series shown below
          const saved = new Map((await store.auctionList().catch(() => [])).filter((r) => r.kind === 'series-match').map((r) => [r.data.seriesId, r.data.matches]));
          const matchDetails = Object.fromEntries(all.filter((x) => x.status === 'accepted' && saved.has(x.id)).map((x) => [x.id, saved.get(x.id)]));
          const picksOn = await picksEnabled(store);
          const pickRows = picksOn ? await store.auctionList().catch(() => []) : [];
          const pickMap = picksBySeries(pickRows);
          const withPicks = (x) => (picksOn ? { ...toApi(x, BOARDS, t), umpirePicks: pickMap[x.id] ?? [] } : toApi(x, BOARDS, t));
          // the host board's picks in its other live series (by match month), so the form can show the one-message rule before sending
          const pickUsed = picksOn ? all.filter((x) => x.host === board.slug && isLive(x, t)).flatMap((x) => (pickMap[x.id] ?? []).map((id, k) => (id ? { id: String(id), month: matchMonths(x.dates, x.matches)[k], seriesId: x.id } : null)).filter(Boolean)) : [];
          return json(200, {
            ...(picksOn ? { umpirePicks: { umpires: umpireList(await loadDataset()), used: pickUsed } } : {}),
            matchDetails,
            limit: SERIES_CFG.maxSeriesPerBoard,
            active: activeCount(all, board.slug, t),
            canAct: own,
            stadiums: (await stadiumsNow())[board.slug] ?? [],
            allStadiums: await stadiumsNow(),
            // the board's registered players, for the squad announcement
            roster: rosterOf(await loadDataset(), board.slug).players.map((p) => ({ key: p.key, name: p.name })),
            // players already in the squad of another series that is still on (they are not offered again)
            busy: [...busyPlayers(all, board.slug, t)].map(([key, v]) => ({ key, seriesId: v.id, seriesName: v.name, from: v.from, to: v.to })),
            announced: all.filter((x) => x.host === board.slug && (isLive(x, t) || declinedVisibleTo(x, board.slug, t))).map(withPicks),
            invitations: live.filter((x) => x.status === 'pending' && x.opponents.includes(board.slug) && !x.accepted.includes(board.slug)).map((x) => toApi(x, BOARDS, t)),
            completed: live.filter((x) => x.status === 'accepted' && x.result_winner).sort((p, q) => (q.result_at ?? 0) - (p.result_at ?? 0)).map((x) => toApi(x, BOARDS, t)),
            upcoming: live.filter((x) => x.status === 'accepted' && !x.result_winner).sort((p, q) => (q.accepted_at ?? 0) - (p.accepted_at ?? 0)).map((x) => toApi(x, BOARDS, t)),
          });
        }

        if (!d && method === 'POST') {
          const no = mustOwn();
          if (no) return no;
          const v = validateSeries(req.body, board.slug, BOARDS, t, null, await stadiumsNow(), rosterOf(await loadDataset(), board.slug).players);
          if (v.error) return fail(400, 'invalid', v.error);
          const all = await store.seriesList();
          // a board can be in 2 series at a time: a new one is refused only if 2 others are on at the same time (it may start the day after one ends)
          const range = rangeOf(v.value.dates);
          if (busyOn(all, board.slug, t, range) >= SERIES_CFG.maxSeriesPerBoard) return fail(409, 'series_limit', limitMsg(board.name, true));
          const full = v.value.opponents.map((o) => BOARDS.find((x) => x.slug === o)).find((o) => busyOn(all, o.slug, t, range) >= SERIES_CFG.maxSeriesPerBoard);
          if (full) return fail(409, 'series_limit', limitMsg(full.name, false));
          const busyIssue = squadBusy(v.value.squads?.[board.slug] ?? [], all, v.value.dates);
          if (busyIssue) return fail(400, 'invalid', `Squad announcement: ${busyIssue}`);
          const picksOn = await picksEnabled(store);
          if (picksOn) {
            const issue = pickIssue({ picks: req.body?.umpirePicks, host: board.slug, fields: v.value, all, rows: await store.auctionList().catch(() => []), umpires: umpireList(await loadDataset()), t });
            if (issue) return fail(400, 'umpire_pick', issue);
          }
          const row = await store.seriesInsert(newSeries(v.value, board.slug, t));
          if (picksOn) await store.auctionPut({ key: picksKey(row.id), kind: 'umpire-picks', data: { seriesId: row.id, host: board.slug, picks: req.body.umpirePicks.map(String) }, updated_at: t, updated_by: who.username });
          await audit('series_announced', who, row.id, req, { name: row.name, ...(who.role === 'admin' ? { forBoard: board.slug } : {}) });
          return json(201, { series: toApi(row, BOARDS, t) });
        }

        if (d && !e && method === 'PUT') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.seriesGet(d);
          if (!cur || cur.host !== board.slug) return fail(404, 'not_found', 'Series not found.');
          if (cur.status === 'declined') return fail(409, 'declined', 'This series was declined and can no longer be edited. Announce it again instead.');
          if (cur.status !== 'pending' || cur.accepted.length > 0) return fail(409, 'locked', 'This series has been accepted and can no longer be edited.');
          if (t > cur.deadline_at) return fail(409, 'expired', 'The deadline for this series has passed.');
          const v = validateSeries(req.body, board.slug, BOARDS, t, cur.club_format, await stadiumsNow(), rosterOf(await loadDataset(), board.slug).players);
          if (v.error) return fail(400, 'invalid', v.error);
          const all = await store.seriesList();
          const range = rangeOf(v.value.dates);
          if (busyOn(all, board.slug, t, range, cur.id) >= SERIES_CFG.maxSeriesPerBoard) return fail(409, 'series_limit', limitMsg(board.name, true));
          const full = v.value.opponents.map((o) => BOARDS.find((x) => x.slug === o)).find((o) => busyOn(all, o.slug, t, range, cur.id) >= SERIES_CFG.maxSeriesPerBoard);
          if (full) return fail(409, 'series_limit', limitMsg(full.name, false));
          const busyIssue = squadBusy(v.value.squads?.[board.slug] ?? [], all, v.value.dates, cur.id);
          if (busyIssue) return fail(400, 'invalid', `Squad announcement: ${busyIssue}`);
          const picksOn = await picksEnabled(store);
          if (picksOn) {
            const issue = pickIssue({ picks: req.body?.umpirePicks, host: board.slug, fields: v.value, all, rows: await store.auctionList().catch(() => []), umpires: umpireList(await loadDataset()), t, exceptId: cur.id });
            if (issue) return fail(400, 'umpire_pick', issue);
          }
          // (a series that was set to two matches a day and is changed back to one: the column is reset; the column is otherwise only written when used)
          const row = await store.seriesUpdate(cur.id, { ...v.value, ...((cur.matches_per_day ?? 1) === 2 && !v.value.matches_per_day ? { matches_per_day: 1 } : {}), updated_at: t });
          if (picksOn) await store.auctionPut({ key: picksKey(cur.id), kind: 'umpire-picks', data: { seriesId: cur.id, host: board.slug, picks: req.body.umpirePicks.map(String) }, updated_at: t, updated_by: who.username });
          await audit('series_edited', who, cur.id, req, { name: row.name });
          return json(200, { series: toApi(row, BOARDS, t) });
        }

        if (d && e === 'final' && method === 'PUT') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.seriesGet(d);
          if (!cur || cur.host !== board.slug) return fail(403, 'forbidden', 'Only the host board of the series chooses the finalists.');
          const out = await setFinalTeams(cur, req.body);
          if (out.status) return out;
          await audit('series_final_teams', who, cur.id, req, { teams: out.teams });
          return json(200, { series: toApi(out.row, BOARDS, out.t) });
        }

        if (d && e === 'accept' && method === 'POST') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.seriesGet(d);
          if (!cur || !cur.opponents.includes(board.slug)) return fail(404, 'not_found', 'Series not found.');
          if (cur.accepted.includes(board.slug)) return fail(409, 'already', 'You have already accepted this series.');
          if (cur.status === 'declined') return fail(409, 'declined', 'This series was declined.');
          if (!isLive(cur, t) || cur.status !== 'pending') return fail(409, 'expired', 'The deadline for this series has passed, so it was declined.');
          const all = await store.seriesList();
          // accepting is checked against the dates of THIS series: a board with 2 series can accept one that starts the day after one of them ends
          if (busyOn(all, board.slug, t, rangeOf(cur.dates), cur.id) >= SERIES_CFG.maxSeriesPerBoard) return fail(409, 'series_limit', limitMsg(board.name, true));
          // the accepting board announces its squad too: the size depends on the series' format
          const roster = rosterOf(await loadDataset(), board.slug).players;
          const keys = Array.isArray(req.body?.squad) ? req.body.squad.map(String) : [];
          const squadIssue = squadProblem(keys, roster, squadLimits(cur.format, cur.club_format));
          if (squadIssue) return fail(400, 'squad', `Squad announcement: ${squadIssue}`);
          const captain = req.body?.captain ? String(req.body.captain) : null;
          const vice = req.body?.viceCaptain ? String(req.body.viceCaptain) : null;
          const leadIssue = leadersProblem(keys, captain, vice);
          if (leadIssue) return fail(400, 'squad', `Squad announcement: ${leadIssue}`);
          const names = new Map(roster.map((p) => [p.key, p.name]));
          const busyIssue = squadBusy(keys.map((key) => ({ key, name: names.get(key) })), all, cur.dates, cur.id);
          if (busyIssue) return fail(400, 'squad', `Squad announcement: ${busyIssue}`);
          const squads = { ...(cur.squads ?? {}), [board.slug]: squadEntries(keys, names, captain, vice) };
          const accepted = [...cur.accepted, board.slug];
          const done = cur.opponents.every((o) => accepted.includes(o));
          const row = await store.seriesUpdate(cur.id, { accepted, squads, status: done ? 'accepted' : 'pending', accepted_at: done ? t : null, updated_at: t });
          await audit('series_accepted', who, cur.id, req, { name: row.name });
          return json(200, { series: toApi(row, BOARDS, t) });
        }
        if (d && e === 'decline' && method === 'POST') {
          const no = mustOwn();
          if (no) return no;
          const cur = await store.seriesGet(d);
          if (!cur || !cur.opponents.includes(board.slug)) return fail(404, 'not_found', 'Series not found.');
          if (cur.accepted.includes(board.slug)) return fail(409, 'already', 'You have already accepted this series, so you can no longer decline it.');
          if (cur.status === 'declined') return fail(409, 'declined', 'This series was already declined.');
          if (!isLive(cur, t) || cur.status !== 'pending') return fail(409, 'expired', 'The deadline for this series has passed, so it was declined.');
          const row = await store.seriesUpdate(cur.id, { status: 'declined', declined_by: board.slug, declined_at: t, updated_at: t });
          await audit('series_declined', who, cur.id, req, { name: row.name });
          return json(200, { ok: true });
        }
        return fail(404, 'not_found', 'Not found.');
      }

      if (a === 'admin') {
        if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');

        // Today's Matches: every match scheduled on a day (default today, India time), with its boards, stadium, format and details
        if (b === 'today' && !d && method === 'GET') {
          if (c && !validDate(c)) return fail(400, 'invalid', 'Choose a valid date.');
          const date = c ?? istDayOf(now());
          const rows = await store.auctionList().catch(() => []);
          const smatch = new Map(rows.filter((r) => r.kind === 'series-match').map((r) => [r.data.seriesId, r.data.matches]));
          const dataset = await loadDataset().catch(() => null);
          const found = matchesOn(date, { series: await store.seriesList(), smatch, dataset, BOARDS });
          return json(200, { date, today: istDayOf(now()), ...found });
        }

        if (b === 'overview' && method === 'GET') {
          const accounts = await store.list();
          const boardAccounts = accounts.filter((x) => x.role === 'board');
          const recent = await store.listAudit(8);
          return json(200, {
            totalBoards: BOARDS.length,
            totalAccounts: accounts.length,
            activeBoardAccounts: boardAccounts.filter((x) => x.status === 'active').length,
            inactiveBoardAccounts: boardAccounts.filter((x) => x.status !== 'active').length,
            boardsWithoutAccount: BOARDS.length - boardAccounts.length,
            availableModules: MODULES.filter((m) => m.status === 'active' && !m.boards).length, // (the modules every board has; the MLC auction is the USA Board's alone)
            mirrorConfigured: mirrorConfigured(env),
            backup: await (async () => {
              const rows = (await store.backupsList({ summary: true }).catch(() => null));
              if (!rows) return { setUp: false, lastAt: null, complete: null };
              const last = rows.sort((x, y) => Number(y.created_at) - Number(x.created_at))[0];
              return { setUp: true, lastAt: last ? Number(last.created_at) : null, complete: last ? Boolean(last.complete) : null };
            })(),
            pendingSalaryRequests: await pspAttention(store),
            franchiseListsSent: await franchiseAttention(store),
            directSigningsWaiting: await directPendingAll(store),
            auctionSalesWaiting: await salesWaiting(store),
            tradeWaiting: await tradeAdminWaiting(store),
            matchesToday: await (async () => {
              try {
                const found = matchesOn(istDayOf(now()), { series: await store.seriesList(), dataset: await loadDataset().catch(() => null), BOARDS });
                return found.series.length + found.leagues.length;
              } catch {
                return 0;
              }
            })(),
            pendingStadiumRequests: await store.stadiumList().then((rows) => rows.filter((x) => x.status === 'pending').length, () => 0),
            recentActivity: recent.map((r) => ({ at: r.at, action: r.action, label: actionLabel(r.action), actor: r.actor, target: r.target })),
          });
        }

        if (b === 'series' && !c && method === 'GET') {
          const t = now();
          return json(200, { series: (await store.seriesList()).sort((p, q) => q.created_at - p.created_at).map((x) => adminView(x, BOARDS, t)) });
        }

        if (b === 'credits' && !c && method === 'GET') {
          const seriesList = await store.seriesList();
          const lines = ledger(seriesList, await store.creditsList(), BOARDS);
          const nameOf = (slug) => BOARDS.find((x) => x.slug === slug)?.name ?? slug;
          return json(200, {
            boards: BOARDS.map((bd) => ({ slug: bd.slug, name: bd.name, pending: pendingOf(lines, bd.slug) })),
            // finished series, newest first, with their money moves and whether they are in the sheet yet
            settlements: seriesList
              .filter((x) => settleSeries(x, BOARDS).length)
              .sort((p, q) => (q.result_at ?? 0) - (p.result_at ?? 0))
              .slice(0, 60)
              .map((x) => ({ seriesId: x.id, name: x.name, at: x.result_at, entered: Boolean(x.credits_applied_at), moves: settleSeries(x, BOARDS).map((m) => ({ board: m.board, boardName: nameOf(m.board), delta: m.delta })) })),
            recentAdjustments: lines.filter((l) => l.kind === 'adjustment').slice(0, 15).map((l) => ({ id: l.id, at: l.at, board: l.board, boardName: nameOf(l.board), amount: l.delta, reason: l.text, by: l.by, entered: l.applied })),
          });
        }

        if (b === 'credits' && c === 'entered' && !d && method === 'POST') {
          const i = req.body && typeof req.body === 'object' ? req.body : {};
          const entered = i.entered !== false;
          const t = now();
          const stamp = entered ? t : null;
          let count = 0;
          if (i.all === true) {
            for (const x of await store.seriesList()) if (settleSeries(x, BOARDS).length && Boolean(x.credits_applied_at) !== entered) (await store.seriesUpdate(x.id, { credits_applied_at: stamp, updated_at: t }), count++);
            for (const x of await store.creditsList()) if (Boolean(x.applied_at) !== entered) (await store.creditsUpdate(x.id, { applied_at: stamp }), count++);
          } else if (typeof i.seriesId === 'string') {
            const x = await store.seriesGet(i.seriesId);
            if (!x || !settleSeries(x, BOARDS).length) return fail(404, 'not_found', 'That series has no credit settlement.');
            await store.seriesUpdate(x.id, { credits_applied_at: stamp, updated_at: t });
            count = 1;
          } else if (typeof i.adjustmentId === 'string') {
            if (!(await store.creditsList()).some((x) => x.id === i.adjustmentId)) return fail(404, 'not_found', 'Adjustment not found.');
            await store.creditsUpdate(i.adjustmentId, { applied_at: stamp });
            count = 1;
          } else return fail(400, 'invalid', 'Say which change to mark.');
          await audit('credit_marked_entered', who, null, req, { entered, count });
          return json(200, { updated: count });
        }

        if (b === 'credits' && c === 'adjustments' && !d && method === 'POST') {
          const v = validateAdjustment(req.body, BOARDS);
          if (v.error) return fail(400, 'invalid', v.error);
          const row = await store.creditsInsert({ id: randomUUID(), ...v.value, created_by: who.username, created_at: now() });
          await audit('credit_adjusted', who, v.value.board, req, { amount: v.value.amount, reason: v.value.reason });
          return json(201, { id: row.id });
        }

        if (b === 'credits' && c === 'adjustments' && d && method === 'DELETE') {
          const found = (await store.creditsList()).find((x) => x.id === d);
          if (!found) return fail(404, 'not_found', 'Adjustment not found.');
          await store.creditsDelete(d);
          await audit('credit_adjustment_removed', who, found.board, req, { amount: found.amount, reason: found.reason });
          return json(200, { ok: true });
        }

        if (b === 'series-stats' && c && method === 'PUT') {
          if (!KEY_RE.test(c)) return fail(400, 'invalid', 'Invalid series.');
          const i = req.body && typeof req.body === 'object' ? req.body : {};
          let name;
          if (c.startsWith('tour-')) {
            if (!TOURNAMENT_IDS.includes(c.slice(5))) return fail(400, 'invalid', 'Unknown tournament.');
            name = String(i.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || c.slice(5);
          } else if (c.startsWith('league-')) {
            if (!LEAGUE_IDS.includes(c.slice(7))) return fail(400, 'invalid', 'Unknown franchise league.');
            name = String(i.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) || c.slice(7);
          } else if (c.startsWith('site-')) {
            const s = await store.seriesGet(c.slice(5));
            if (!s) return fail(404, 'not_found', 'Series not found.');
            if (s.status !== 'accepted') return fail(409, 'not_confirmed', 'Statistics can only be added to a series that has been accepted.');
            name = s.name;
          } else {
            name = String(i.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
            if (!name) return fail(400, 'invalid', 'The series name is missing.');
          }
          const v = parseUpload(i.csv, BOARDS, { franchise: c.startsWith('league-') });
          if (v.error) return fail(400, 'invalid', v.error);
          await store.statsPut({ key: c, kind: c.startsWith('tour-') ? 'tournament' : c.startsWith('league-') ? 'league' : c.startsWith('site-') ? 'site' : 'record', name, title: v.value.title, tour: v.value.tour, players: v.value.players, fields: v.value.fields, rows: v.value.rows, uploaded_at: now(), uploaded_by: who.username });
          await audit('series_stats_uploaded', who, c, req, { name, players: v.value.players });
          return json(200, { ok: true, players: v.value.players, warnings: v.value.warnings });
        }

        if (b === 'series-stats' && c && method === 'DELETE') {
          if (!(await store.statsDelete(c))) return fail(404, 'not_found', 'No statistics have been uploaded for this series.');
          await audit('series_stats_removed', who, c, req);
          return json(200, { ok: true });
        }

        if (b === 'series-meta' && c && method === 'PUT') {
          if (!/^rec-[a-z0-9-]{3,220}$/.test(c)) return fail(400, 'invalid', 'Invalid series.');
          const format = req.body && typeof req.body === 'object' ? req.body.format : undefined;
          if (format === null || format === '') {
            await store.metaDelete(c);
          } else {
            if (!FORMAT_CHOICES.includes(format)) return fail(400, 'invalid', 'Choose a format from the list.');
            await store.metaPut({ key: c, format, updated_at: now(), updated_by: who.username });
          }
          await audit('series_format_set', who, c, req, { format: format || null });
          return json(200, { ok: true });
        }

        // match details of a series (umpire, Man of the Match, Best Batsman, Best Bowler), entered here instead of in the sheet
        if (b === 'series' && c && d === 'matches' && (method === 'GET' || method === 'PUT')) {
          const cur = await store.seriesGet(c);
          if (!cur) return fail(404, 'not_found', 'Series not found.');
          if (cur.status !== 'accepted') return fail(409, 'not_confirmed', 'Match details can be added once the series has been accepted.');
          return handleSeriesMatches({ req, series: cur, store, BOARDS, loadDataset, json, fail, audit, now, who });
        }

        if (b === 'series' && c && d === 'final' && method === 'PUT') {
          const cur = await store.seriesGet(c);
          if (!cur) return fail(404, 'not_found', 'Series not found.');
          const out = await setFinalTeams(cur, req.body);
          if (out.status) return out;
          await audit('series_final_teams', who, cur.id, req, { teams: out.teams, byAdministrator: true });
          return json(200, { series: adminView(out.row, BOARDS, out.t) });
        }

        if (b === 'series' && c && d === 'result' && (method === 'PUT' || method === 'DELETE')) {
          const cur = await store.seriesGet(c);
          if (!cur) return fail(404, 'not_found', 'Series not found.');
          if (method === 'DELETE') {
            const row = await store.seriesUpdate(cur.id, { result_winner: null, result_note: null, result_at: null, updated_at: now() });
            await audit('series_result_cleared', who, cur.id, req, { name: cur.name });
            return json(200, { series: adminView(row, BOARDS, now()) });
          }
          if (cur.status !== 'accepted') return fail(409, 'not_confirmed', 'A result can only be recorded for a series that has been accepted.');
          const v = validateResult(req.body, cur);
          if (v.error) return fail(400, 'invalid', v.error);
          const t = now();
          const row = await store.seriesUpdate(cur.id, { result_winner: v.value.winner, result_note: v.value.note, result_at: t, updated_at: t });
          await audit('series_result_set', who, cur.id, req, { name: cur.name, winner: v.value.winner });
          return json(200, { series: adminView(row, BOARDS, t) });
        }

        if (b === 'series' && c && !d && method === 'DELETE') {
          const cur = await store.seriesGet(c);
          if (!cur) return fail(404, 'not_found', 'Series not found.');
          await store.seriesDelete(cur.id);
          await store.auctionDelete(smKey(cur.id)).catch(() => undefined); // its match details go with it
          await audit('series_deleted', who, cur.id, req, { name: cur.name, host: cur.host });
          return json(200, { ok: true });
        }

        if (b === 'accounts' && !c && method === 'GET') {
          const accounts = await store.list();
          const overrides = await store.moduleOverrides();
          const admin = accounts.find((x) => x.role === 'admin');
          return json(200, {
            admin: admin ? { accountId: admin.account_id, username: admin.username, status: admin.status, lastLoginAt: admin.last_login_at } : null,
            boards: BOARDS.map((bd) => {
              const acc = accounts.find((x) => x.board_slug === bd.slug);
              return {
                slug: bd.slug,
                name: bd.name,
                accountId: acc?.account_id ?? null,
                username: acc?.username ?? null,
                status: acc ? acc.status : 'none',
                chairmanName: acc?.chairman_name ?? null,
                lastLoginAt: acc?.last_login_at ?? null,
                modules: MODULES.filter((m) => m.status === 'active' && forBoard(m, bd.slug)).map((m) => ({ id: m.id, enabled: overrides.find((o) => o.board_slug === bd.slug && o.module_id === m.id)?.enabled ?? m.defaultEnabled !== false })),
              };
            }),
          });
        }

        if (b === 'accounts' && c && method === 'PATCH') {
          const target = (await store.list()).find((x) => x.account_id === c);
          if (!target) return fail(404, 'not_found', 'Account not found.');
          const { status, chairmanName } = req.body ?? {};
          const patch = {};
          if (status !== undefined) {
            if (!['active', 'inactive'].includes(status)) return fail(400, 'bad_request', 'Status must be active or inactive.');
            if (target.role === 'admin' && status !== 'active') return fail(400, 'bad_request', 'The administrator account cannot be deactivated.');
            patch.status = status;
            // a deactivated account loses its open sessions at once
            if (status !== target.status && status === 'inactive') patch.session_version = target.session_version + 1;
          }
          if (chairmanName !== undefined) {
            if (typeof chairmanName !== 'string' || chairmanName.length > 120) return fail(400, 'bad_request', 'Chairman name must be text of up to 120 characters.');
            patch.chairman_name = chairmanName.trim() || null;
          }
          if (!Object.keys(patch).length) return fail(400, 'bad_request', 'Nothing to update.');
          const row = await store.update(target.id, patch);
          if (patch.status && patch.status !== target.status) await audit(patch.status === 'active' ? 'account_activated' : 'account_deactivated', who, target.account_id, req);
          if ('chairman_name' in patch) await audit('chairman_updated', who, target.account_id, req);
          return json(200, { ok: true, status: row.status, chairmanName: row.chairman_name ?? null });
        }

        if (b === 'boards' && c && req.path[3] === 'modules' && method === 'PUT') {
          const board = BOARDS.find((x) => x.slug === c);
          if (!board) return fail(404, 'not_found', 'Board not found.');
          const { moduleId, enabled } = req.body ?? {};
          const mod = MODULES.find((m) => m.id === moduleId);
          if (!mod || typeof enabled !== 'boolean') return fail(400, 'bad_request', 'Choose a module and whether it is enabled.');
          if (mod.status !== 'active') return fail(400, 'bad_request', 'This module is not available yet.');
          if (!forBoard(mod, board.slug)) return fail(400, 'bad_request', 'This module is not available for this board.');
          await store.setModuleOverride(board.slug, mod.id, enabled);
          await audit('modules_changed', who, board.slug, req, { moduleId: mod.id, enabled });
          return json(200, { ok: true, modules: await enabledModules(board.slug) });
        }

        // sets (or first creates) a board's login. The password is hashed here and never returned or logged.
        if (b === 'boards' && c && req.path[3] === 'account' && method === 'PUT') {
          const board = BOARDS.find((x) => x.slug === c);
          if (!board) return fail(404, 'not_found', 'Board not found.');
          const { username, password, chairmanName } = req.body ?? {};
          const existing = (await store.list()).find((x) => x.board_slug === board.slug);
          const name = typeof username === 'string' ? username.trim().toLowerCase() : existing?.username;
          if (!name || !/^[a-z0-9._-]{3,60}$/.test(name)) return fail(400, 'bad_request', 'A username uses 3–60 letters, digits, dots, dashes or underscores.');
          if (password !== undefined && (typeof password !== 'string' || password.length < 6 || password.length > 100)) return fail(400, 'bad_request', 'A password needs 6–100 characters.');
          if (!existing && !password) return fail(400, 'bad_request', 'Choose a password for the new login.');
          if (chairmanName !== undefined && (typeof chairmanName !== 'string' || chairmanName.length > 120)) return fail(400, 'bad_request', 'Chairman name must be text of up to 120 characters.');
          const clash = await store.findByUsername(name);
          if (clash && clash.board_slug !== board.slug) return fail(409, 'username_taken', 'That username is already used by another account.');

          if (!existing) {
            // the id follows the board's place in the list; where that id is already another account's (boards were removed or added since), the next free one
            const taken = new Set((await store.list()).map((x) => x.account_id));
            let n = BOARDS.indexOf(board) + 1;
            while (taken.has(`IOCF-BRD-${String(n).padStart(3, '0')}`)) n += 1;
            const made = await store.create({
              account_id: `IOCF-BRD-${String(n).padStart(3, '0')}`,
              role: 'board',
              board_slug: board.slug,
              board_name: board.name,
              username: name,
              password_hash: await hashPassword(password),
              status: 'active',
              chairman_name: typeof chairmanName === 'string' ? chairmanName.trim() || null : null,
            });
            await audit('account_created', who, made.account_id, req);
            return json(200, { ok: true, accountId: made.account_id, username: made.username, status: made.status, created: true });
          }
          const patch = {};
          if (name !== existing.username) patch.username = name;
          if (password) patch.password_hash = await hashPassword(password);
          if (chairmanName !== undefined) patch.chairman_name = chairmanName.trim() || null;
          if (!Object.keys(patch).length) return fail(400, 'bad_request', 'Nothing to change.');
          if (patch.username || patch.password_hash) Object.assign(patch, { session_version: existing.session_version + 1, failed_logins: 0, locked_until: null }); // signs the chairman out everywhere
          const row = await store.update(existing.id, patch);
          if (patch.username || patch.password_hash) await audit('credentials_set', who, existing.account_id, req, { username: Boolean(patch.username), password: Boolean(patch.password_hash) });
          if ('chairman_name' in patch) await audit('chairman_updated', who, existing.account_id, req);
          return json(200, { ok: true, accountId: row.account_id, username: row.username, status: row.status, created: false });
        }

        // the switch for "umpires chosen at announcement" (off until IOCF 2.0 starts)
        if (b === 'umpire-picks' && !c && (method === 'GET' || method === 'PUT')) {
          if (method === 'PUT') {
            const on = req.body?.on === true;
            const t = now();
            await store.auctionPut({ key: PICKS_SETTING, kind: 'setting', data: { on }, updated_at: t, updated_by: who.username });
            await audit('umpire_picks_setting', who, 'umpire-picks', req, { on });
            return json(200, { on });
          }
          return json(200, { on: await picksEnabled(store) });
        }

        // umpire ranking preview: umpire points, the credits each board earns from its umpires, and the monthly duty (2 active umpires), from the real match
        // details recorded on the site. Read-only: nothing is written or counted.
        if (b === 'umpire-preview' && !c && method === 'GET') {
          const q = req.query ?? {};
          const startText = String(q.start ?? '2026-01-01');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(startText) || Number.isNaN(Date.parse(`${startText}T00:00:00Z`))) return fail(400, 'invalid', 'Choose a valid start date.');
          const thisMonth = new Date(now() + 330 * 60 * 1000).toISOString().slice(0, 7);
          const month = String(q.month ?? thisMonth);
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return fail(400, 'invalid', 'Choose a valid month.');
          const dataset = await loadDataset();
          const [siteRows, auctionRows] = await Promise.all([store.seriesList(), store.auctionList().catch(() => [])]);
          const matchDetails = Object.fromEntries(auctionRows.filter((r) => r.kind === 'series-match').map((r) => [r.data.seriesId, r.data.matches]));
          const boards = BOARDS.filter((bd) => !isHiddenBoard(bd.slug)).map((bd) => ({ slug: bd.slug, name: bd.name }));
          const out = buildUmpireRanking({ hosted: hostedMatches({ series: siteRows, matchDetails }), umpires: dataset.umpires ?? [], boards, start: Date.parse(`${startText}T00:00:00Z`) - 330 * 60 * 1000, month });
          return json(200, { preview: true, note: 'Preview only: nothing here is saved or counted. It uses the series matches recorded on the site (with an umpire and a result); tournament and league matches are not included yet.', start: startText, monthShown: month, ...out });
        }

        // opening credits preview: what each board would start IOCF 2.0 with, from today's balances (the sheet's credits plus the changes still pending).
        // Read-only: nothing is written, and the current credits are untouched.
        if (b === 'opening-credits' && !c && method === 'GET') {
          const dataset = await loadDataset();
          const [seriesList, adjustments] = await Promise.all([store.seriesList(), store.creditsList()]);
          const lines = ledger(seriesList, adjustments, BOARDS);
          const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const sheetOf = (name) => {
            const raw = (dataset.boards ?? []).find((bd) => norm(bd.name) === norm(name))?.facts?.find((f) => /available credits/i.test(f.label))?.value;
            const n = raw ? Number(String(raw).replace(/[^\d-]/g, '')) : NaN;
            return Number.isFinite(n) ? n : null;
          };
          const rows = BOARDS.filter((bd) => !isHiddenBoard(bd.slug)).map((bd) => {
            const sheet = sheetOf(bd.name);
            const pending = pendingOf(lines, bd.slug);
            const closing = sheet === null ? null : sheet + pending;
            const split = closing === null ? null : openingSplit(closing);
            return { slug: bd.slug, name: bd.name, sheet, pending, closing, available: split?.ok ? split.available : null, locked: split?.ok ? split.locked : null, frozen: split?.ok ? standing(split.available).frozen : false, overdrawn: split?.ok ? split.available < 0 : false };
          });
          const known = rows.filter((r) => r.closing !== null);
          const totals = {
            closing: known.reduce((n, r) => n + r.closing, 0),
            available: known.reduce((n, r) => n + r.available, 0),
            locked: known.reduce((n, r) => n + r.locked, 0),
            boardsReset: known.filter((r) => r.locked > 0).length,
            boardsBelowLimit: known.filter((r) => r.closing < OPENING_LIMIT).length,
            boardsFrozen: known.filter((r) => r.frozen).length,
            boardsWithPending: rows.filter((r) => r.pending !== 0).length,
            boardsWithoutBalance: rows.filter((r) => r.closing === null).length,
          };
          const unfinishedSeries = seriesList.filter((x) => x.status === 'accepted' && !x.result_winner).length;
          return json(200, { preview: true, note: 'Preview only: nothing here is saved or applied, and the current credits are untouched.', openingLimit: OPENING_LIMIT, overdraftLimit: OVERDRAFT_LIMIT, rows, totals, unfinishedSeries });
        }

        // council score preview: what the 2.0 scores and the quarterly review WOULD be if 2.0 had started on a date. Read-only: nothing is written or counted.
        if (b === 'council-preview' && !c && method === 'GET') {
          const q = req.query ?? {};
          const startText = String(q.start ?? '2026-01-01');
          if (!/^\d{4}-\d{2}-\d{2}$/.test(startText) || Number.isNaN(Date.parse(`${startText}T00:00:00Z`))) return fail(400, 'invalid', 'Choose a valid start date.');
          const monthsCount = q.months === undefined ? 3 : Number(q.months);
          if (!Number.isInteger(monthsCount) || monthsCount < 1 || monthsCount > 12) return fail(400, 'invalid', 'Months must be a whole number from 1 to 12.');
          const start = Date.parse(`${startText}T00:00:00Z`) - 330 * 60 * 1000; // midnight India time
          const dataset = await loadDataset();
          const [siteRows, metaRows, auctionRows, seats] = await Promise.all([store.seriesList(), store.metaList().catch(() => []), store.auctionList().catch(() => []), store.pspList('seats').catch(() => [])]);
          const formatMeta = Object.fromEntries(metaRows.map((m) => [m.key, m.format]));
          const matchDetails = Object.fromEntries(auctionRows.filter((r) => r.kind === 'series-match').map((r) => [r.data.seriesId, r.data.matches]));
          const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
          const councils = councilMap({ seats, sheetCouncils: dataset.info?.councils ?? [], slugOfName: (n) => BOARDS.find((bd) => norm(bd.name) === norm(n))?.slug });
          const rec = recordSeries(dataset.seriesRecords?.completed ?? [], formatMeta);
          const site = siteSeries(siteRows, matchDetails);
          const boards = BOARDS.filter((bd) => !isHiddenBoard(bd.slug)).map((bd) => ({ slug: bd.slug, name: bd.name }));
          const out = runPreview({ series: [...rec.series, ...site.series], boards, councilOf: (sl) => councils.map[sl], start, monthsCount });
          return json(200, { preview: true, note: 'Preview only: nothing here is saved, ranked or counted. Series and activity only; tournaments and awards are not included yet.', start: startText, councilSource: councils.source, skipped: { noDate: rec.skipped.noDate + site.skipped.noDate, unknownFormat: rec.skipped.unknownFormat + site.skipped.unknownFormat }, ...out });
        }

        // tournament charters: the details of a tournament still to be played, filled in by the administrator
        if (b === 'charters') {
          if (!c && method === 'GET') {
            const rows = await store.auctionList();
            return json(200, { charters: CHARTERS.map((m) => { const r = rows.find((x) => x.key === charterKey(m.id)); return { ...m, published: Boolean(r?.data?.published), filled: Boolean(r), updatedAt: r?.updated_at ?? null }; }) });
          }
          const meta = c ? charterOf(c) : null;
          if (!meta) return fail(404, 'not_found', 'That charter does not exist.');
          if (!d && method === 'GET') {
            const r = await store.auctionGet(charterKey(meta.id));
            return json(200, { charter: meta, data: { ...emptyCharter(), ...(r?.data ?? {}) }, updatedAt: r?.updated_at ?? null, updatedBy: r?.updated_by ?? null });
          }
          if (!d && method === 'PUT') {
            const v = validateCharter(req.body);
            if (v.error) return fail(400, 'invalid', v.error);
            const t = now();
            await store.auctionPut({ key: charterKey(meta.id), kind: 'charter', data: v.value, updated_at: t, updated_by: who.username });
            await audit('charter_saved', who, meta.id, req, { published: v.value.published });
            return json(200, { ok: true, data: v.value, updatedAt: t });
          }
          return fail(404, 'not_found', 'Not found.');
        }

        // daily backups: the list, one made now, and a file to download in parts
        if (b === 'backups') {
          if (!c && method === 'GET') {
            const rows = (await store.backupsList({ summary: true })).sort((x, y) => Number(y.created_at) - Number(x.created_at));
            return json(200, { keep: keepOf(env), backups: rows.map(summaryOf), latestDailyAt: rows.find((r) => r.kind === 'daily')?.created_at ?? null });
          }
          if (!c && method === 'POST') {
            const r = await createBackup({ store, now: now(), kind: 'manual', by: who.username, env });
            await audit('backup_created', who, r.key, req, { sizeBytes: r.sizeBytes, complete: r.complete });
            return json(201, { backup: r });
          }
          // the dashboard asks for this once a day: it makes the day's backup if there is none yet (no secret and no schedule needed)
          if (c === 'ensure' && !d && method === 'POST') {
            const r = await runDailyBackup({ store, now: now(), env });
            if (r.created) await audit('backup_created', who, r.key, req, { sizeBytes: r.sizeBytes, complete: r.complete, automatic: true });
            return json(200, r);
          }
          if (c && !d && method === 'GET') {
            const row = await store.backupsGet(c);
            if (!row) return fail(404, 'not_found', 'That backup does not exist.');
            const ok = verifyRow(row);
            if (!ok.ok) return fail(500, 'backup_damaged', ok.problem);
            const parts = Math.max(1, Math.ceil(row.data.length / PART_CHARS));
            const part = Number(req.query?.part ?? 0);
            if (!Number.isInteger(part) || part < 0 || part >= parts) return fail(400, 'invalid', 'That part does not exist.');
            if (part === 0) await audit('backup_downloaded', who, c, req);
            const stamp = new Date(Number(row.created_at) + 330 * 60 * 1000).toISOString().slice(0, 16).replace(/[-:T]/g, '').replace(/^(\d{8})/, '$1-');
            return json(200, { name: `iocf-backup-${stamp}-${row.kind}.json.gz`, sha256: row.sha256, sizeBytes: Number(row.size_bytes), part, parts, data: row.data.slice(part * PART_CHARS, (part + 1) * PART_CHARS) });
          }
          return fail(404, 'not_found', 'Not found.');
        }

        if (b === 'mirror' && !c && method === 'POST') {
          if (!mirrorConfigured(env)) return fail(503, 'mirror_not_configured', 'The private mirror sheet is not set up yet: add GOOGLE_SERVICE_ACCOUNT_JSON and MIRROR_SHEET_ID to the server\'s settings (see the README).');
          const input = await loadRankInput();
          const r = await runMirror({ env, fetchImpl: mirrorFetch, dataset: input.dataset, rankHistory: input.dataset?.rankHistory ?? [], leagueStats: input.leagueStats, store, boards: BOARDS, baseStadiums: STADIUMS });
          await audit('mirror_written', who, null, req, { tabs: r.tabs, rows: r.rows });
          return json(200, { ok: true, tabs: r.tabs, rows: r.rows, warnings: r.warnings });
        }

        if (b === 'stadiums' && !c && method === 'GET') {
          const rows = await store.stadiumList();
          return json(200, {
            level: STADIUM_LEVEL,
            cost: STADIUM_COST,
            pending: rows.filter((x) => x.status === 'pending').sort((p, q) => p.requested_at - q.requested_at).map((x) => stadiumToApi(x, BOARDS)),
            recent: rows.filter((x) => x.status === 'accepted' || x.status === 'declined').sort((p, q) => (q.decided_at ?? 0) - (p.decided_at ?? 0)).slice(0, 30).map((x) => stadiumToApi(x, BOARDS)),
          });
        }

        if (b === 'stadiums' && c && d === 'accept' && method === 'POST') {
          const cur = await store.stadiumGet(c);
          if (!cur) return fail(404, 'not_found', 'Request not found.');
          if (cur.status !== 'pending') return fail(409, 'decided', cur.status === 'withdrawn' ? 'The board has withdrawn this request.' : 'This request has already been decided.');
          const t = now();
          const others = (await store.stadiumList()).filter((x) => x.key !== cur.key);
          if (takenNames(others).has(cur.name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, ''))) return fail(409, 'name_taken', 'A stadium with this name already exists now. Decline the request, or ask the board to choose another name.');
          // the cost is NOT taken here: the administrator deducts it from the board's credits in the sheet by hand
          const row = await store.stadiumPut({ ...cur, status: 'accepted', level: STADIUM_LEVEL, cost: STADIUM_COST, decided_by: who.username, decided_at: t });
          await audit('stadium_accepted', who, cur.key, req, { board: cur.board, name: cur.name, cost: STADIUM_COST });
          return json(200, { request: stadiumToApi(row, BOARDS) });
        }

        if (b === 'stadiums' && c && d === 'decline' && method === 'POST') {
          const cur = await store.stadiumGet(c);
          if (!cur) return fail(404, 'not_found', 'Request not found.');
          if (cur.status !== 'pending') return fail(409, 'decided', cur.status === 'withdrawn' ? 'The board has withdrawn this request.' : 'This request has already been decided.');
          const reason = String(req.body?.reason ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
          const row = await store.stadiumPut({ ...cur, status: 'declined', decided_by: who.username, decided_at: now(), decline_reason: reason || null });
          await audit('stadium_declined', who, cur.key, req, { board: cur.board, name: cur.name });
          return json(200, { request: stadiumToApi(row, BOARDS) });
        }

        if (b === 'audit' && method === 'GET') {
          return json(200, { entries: (await store.listAudit(50)).map((r) => ({ at: r.at, action: r.action, label: actionLabel(r.action), actor: r.actor, target: r.target })) });
        }
      }

      return fail(404, 'not_found', 'Not found.');
    } catch (err) {
      if (err?.code === 'not_configured') return fail(503, 'not_configured', 'The Command Center database has no logins yet. Import the logins file into Supabase first.');
      if (err?.code === 'series_outdated') return fail(503, 'series_outdated', 'Series Announcement needs a database update: run the latest series SQL in Supabase.');
      if (err?.code === 'stats_missing') return fail(503, 'stats_missing', 'Series statistics are not set up yet: the statistics tables have not been created in Supabase.');
      if (err?.code === 'credits_outdated') return fail(503, 'credits_outdated', 'Board Credits needs a database update: run the latest credits SQL in Supabase.');
      if (err?.code === 'credits_missing') return fail(503, 'credits_missing', 'Board Credits is not set up yet: the credits table has not been created in Supabase.');
      if (err?.code === 'auction_missing') return fail(503, 'auction_missing', 'The auction is not set up yet: its table has not been created in Supabase (run auction.sql).');
      if (err?.code === 'backups_missing') return fail(503, 'backups_missing', 'Daily backups are not set up yet: the backups table has not been created in Supabase (run backups.sql).');
      if (err?.code === 'backup_unreadable') return fail(500, 'backup_unreadable', err.message);
      if (err?.code === 'psp_missing') return fail(503, 'psp_missing', 'IOCF 2.0 is not set up yet: the salary program tables have not been created in Supabase (run psp.sql).');
      if (err?.code === 'mirror_no_access') return fail(502, 'mirror_no_access', err.message);
      if (err?.code === 'mirror_not_configured') return fail(503, 'mirror_not_configured', err.message);
      if (err?.code === 'stadiums_missing') return fail(503, 'stadiums_missing', 'Build a Stadium is not set up yet: the stadium table has not been created in Supabase (run stadiums.sql).');
      if (err?.code === 'series_missing') return fail(503, 'series_missing', 'Series Announcement is not set up yet: the series table has not been created in Supabase.');
      if (err?.code === 'unsupported') return fail(501, 'unsupported', err.message);
      console.error('[command-center]', err instanceof Error ? err.message : err);
      return fail(500, 'server_error', 'Something went wrong. Please try again.');
    }
  };
}

export { hashPassword };
