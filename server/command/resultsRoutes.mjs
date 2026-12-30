// Auction Results (Major League Cricket 2027 and Emirates Elite League 2027): the host board enters who each team bought at the auction and for how
// many credits; the IOCF administrator approves every sale. The credits of the pre-auction signings (Captain, Direct Signing, Marquee Player) and of
// every approved sale go to the board of the PLAYER, as IOCF 2.0 credits (they are listed here for the 2.0 ledger and never touch the 1.0 credits).
//
//   Host board : GET    /boards/:host/franchise/:league/results                         its teams, their squads and purses, the players still to be sold
//                POST   /boards/:host/franchise/:league/results/:slot { board, player, price }   enter a sale (it waits for the administrator)
//                DELETE /boards/:host/franchise/:league/results/:board/:player          withdraw a sale that is still waiting
//                POST   /boards/:host/franchise/:league/results/unsold { board, player }  mark a registered player unsold (he can still be sold later)
//                DELETE /boards/:host/franchise/:league/results/unsold/:board/:player    take the unsold mark off
//   Admin      : GET    /admin/franchise/:league/results                                every sale, the 2.0 credits earned by each board
//                POST   /admin/franchise/:league/results/:board/:player/approve | reject { reason }
//                DELETE /admin/franchise/:league/results/:board/:player                  remove any sale (approved too)
//                POST   /admin/franchise/:league/results/lock { locked }                 the host can no longer enter or withdraw sales
//                PUT    /admin/franchise/:league/results/:board/:player/price { price }  change the price of a sale (approved ones too)
//                POST   /admin/franchise/:league/results/preauction { confirmed }        confirm the Captain and Marquee Player credits (a Direct Signing pays on acceptance)
//                POST   /admin/franchise/:league/results/package { approved }            approve the league's package: 100,000 is charged to the host board's locked-in credits (an IOCF 2.0 charge, no sheet)
//                POST   /admin/franchise/:league/results/complete { complete, force }    close the auction (every team needs its 3 pre-auction signings and 12 auction players)
//   Any board  : GET    /boards/:slug/franchise/earned                                   the 2.0 credits its players earned in the franchise leagues
//   Public     : GET    /public/auction/:league/results                                  the approved results only (see publicResults)
//
// State: rows `sale-<league>-<board>-<player>` { kind: 'auction-sale' } and `results-<league>` { kind: 'results-config' } in command_auction.
import { PRE_AUCTION_TOTAL, extraCategories, extraSpent, RESULT_RULES, earnedCredits, extraProblem, extraWindow, saleProblem, teamFigures } from '../../src/data/commandCenter/auctionResults.mjs';
import { FRANCHISE_LEAGUES, hostOf, leagueOf, registrationState } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { teamsOf } from './franchiseTeams.mjs';

export const extraKey = (league, board, player) => `xsign-${league}-${board}-${player}`;
export const saleKey = (league, board, player) => `sale-${league}-${board}-${player}`;
const configKey = (league) => `results-${league}`;
const clean = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const live = (s) => s.status === 'pending' || s.status === 'approved';

/** Everything about one league's results, worked out from the rows of command_auction. */
export function resultsState(rows, league, BOARDS) {
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  const host = hostOf(league);
  const teams = teamsOf(rows, league);
  const cfg = rows.find((r) => r.key === configKey(league))?.data ?? {};
  const sales = rows.filter((r) => r.kind === 'auction-sale' && r.data.league === league).map((r) => ({ ...r.data, _key: r.key }));
  const directs = rows.filter((r) => r.kind === 'direct-signing' && r.data.league === league && r.data.status === 'accepted').map((r) => r.data);
  const extras = rows.filter((r) => r.kind === 'extra-signing' && r.data.league === league).map((r) => r.data);
  const unsold = new Set(rows.filter((r) => r.kind === 'auction-unsold' && r.data.league === league).map((r) => `${r.data.playerBoard}/${r.data.playerKey}`));
  const pool = [];
  for (const r of rows) {
    if (r.kind !== 'registration' || r.data.league !== league || r.data.status !== 'submitted') continue;
    for (const p of r.data.players ?? []) pool.push({ key: p.key, name: p.name, board: r.data.board, boardName: nameOf(r.data.board), unsold: unsold.has(`${r.data.board}/${p.key}`) });
  }
  // players already placed before the auction: a team's Captain and Marquee Player (host board), Direct Signings (waiting or accepted)
  const placed = new Set();
  for (const t of teams) for (const k of [t.captain, t.marquee]) if (k) placed.add(`${host.board}/${k}`);
  for (const r of rows) if (r.kind === 'direct-signing' && r.data.league === league && (r.data.status === 'pending' || r.data.status === 'accepted')) placed.add(`${r.data.playerBoard}/${r.data.playerKey}`);
  for (const x of extras) placed.add(`${x.playerBoard}/${x.playerKey}`);
  const poolIds = new Set(pool.map((p) => `${p.board}/${p.key}`));
  // the host board's own players register like any board, but the Captain and the Marquee Player are already placed
  const teamView = teams.map((t) => {
    const mine = sales.filter((s) => s.slot === t.slot && live(s));
    const approved = mine.filter((s) => s.status === 'approved');
    const direct = directs.find((d) => d.slot === t.slot) ?? null;
    const pre = [
      t.captain ? { category: 'captain', label: 'Captain', player: t.captainName, board: host.board, boardName: nameOf(host.board), credits: RESULT_RULES.preAuction.captain } : null,
      direct ? { category: 'direct', label: 'Direct Signing', player: direct.playerName, board: direct.playerBoard, boardName: nameOf(direct.playerBoard), credits: RESULT_RULES.preAuction.direct } : null,
      t.marquee ? { category: 'marquee', label: 'Marquee Player', player: t.marqueeName, board: host.board, boardName: nameOf(host.board), credits: RESULT_RULES.preAuction.marquee } : null,
    ].filter(Boolean);
    // everything a team still needs: the 3 pre-auction signings (all of the 97,500 purse is spent: no signing is left unused) and its 12 auction players
    const missing = [];
    if (!t.captain) missing.push('Captain');
    if (!direct) missing.push('Direct Signing');
    if (!t.marquee) missing.push('Marquee Player');
    if (approved.length < RESULT_RULES.auctionPicks) missing.push(`${RESULT_RULES.auctionPicks - approved.length} auction player${RESULT_RULES.auctionPicks - approved.length === 1 ? '' : 's'}`);
    return { slot: t.slot, name: t.name, logo: t.logo, pre, extras: extras.filter((x) => x.slot === t.slot), sales: mine, approved, figures: teamFigures(mine, extraSpent(extras.filter((x) => x.slot === t.slot))), approvedFigures: teamFigures(approved, extraSpent(extras.filter((x) => x.slot === t.slot))), missing, complete: missing.length === 0 };
  });
  // the IOCF 2.0 credits: the pre-auction signings once the administrator confirmed them, and every approved sale
  // (a Direct Signing pays the player's board as soon as that board accepts; the Captain and the Marquee Player when the administrator confirms them)
  const base = { league, leagueName: leagueOf(league)?.name ?? league };
  const lines = [];
  const waiting = [];
  for (const t of teamView) {
    for (const p of t.pre) {
      const line = { ...base, board: p.board, boardName: p.boardName, amount: p.credits, what: p.label, team: t.name, player: p.player };
      if (p.category === 'direct' || cfg.preConfirmedAt) lines.push(line);
      else waiting.push({ ...line, why: 'waiting for the administrator to confirm' });
    }
    for (const x of t.extras) lines.push({ ...base, board: x.playerBoard, boardName: nameOf(x.playerBoard), amount: x.credits, what: x.label ?? 'Extra Direct Signing', team: t.name, player: x.playerName });
    for (const s of t.approved) lines.push({ ...base, board: s.playerBoard, boardName: nameOf(s.playerBoard), amount: s.price, what: 'Auction', team: t.name, player: s.playerName });
    for (const s of t.sales.filter((x) => x.status === 'pending')) waiting.push({ ...base, board: s.playerBoard, boardName: nameOf(s.playerBoard), amount: s.price, what: 'Auction', team: t.name, player: s.playerName, why: 'waiting for approval' });
  }
  // charges to a board's 2.0 credits: the league package, taken from the host board's locked-in credits
  const charges = cfg.packageApprovedAt ? [{ ...base, board: host.board, boardName: nameOf(host.board), amount: -RESULT_RULES.packageDeduction, what: 'League package', from: 'locked-in credits' }] : [];
  return { extras, charges, waiting, unsold, complete: Boolean(cfg.completedAt), host, teams, teamView, sales, pool, placed, poolIds, cfg, earned: earnedCredits(lines).map((e) => ({ ...e, boardName: nameOf(e.board) })), nameOf };
}

const saleOut = (s, nameOf) => ({ playerKey: s.playerKey, playerBoard: s.playerBoard, playerBoardName: nameOf(s.playerBoard), playerName: s.playerName, price: s.price, status: s.status, reason: s.reason ?? null, enteredBy: s.enteredBy, enteredAt: s.enteredAt, decidedBy: s.decidedBy ?? null, decidedAt: s.decidedAt ?? null });

/** What anyone may see: approved sales and the pre-auction signings, no names of who entered or approved anything. */
export function publicResults(rows, league, BOARDS) {
  const st = resultsState(rows, league, BOARDS);
  const approved = st.sales.filter((x) => x.status === 'approved').sort((x, y) => (y.decidedAt ?? 0) - (x.decidedAt ?? 0));
  const out = (x) => ({ player: x.playerName, boardName: st.nameOf(x.playerBoard), team: x.teamName, price: x.price, at: x.decidedAt ?? x.enteredAt });
  const top = approved.reduce((m, x) => (!m || x.price > m.price ? x : m), null);
  return {
    league, confirmed: Boolean(st.cfg.preConfirmedAt), complete: st.complete,
    rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
    teams: st.teamView.map((t) => ({
      slot: t.slot, name: t.name, logo: t.logo, complete: t.complete,
      squad: [...t.pre.map((p) => ({ how: p.label, player: p.player, boardName: p.boardName, price: p.credits })), ...t.extras.map((x) => ({ how: x.label ?? 'Extra Direct Signing', player: x.playerName, boardName: st.nameOf(x.playerBoard), price: x.credits })), ...t.approved.map((s) => ({ how: 'Auction', player: s.playerName, boardName: st.nameOf(s.playerBoard), price: s.price }))],
      picks: t.approvedFigures.picks, spent: t.approvedFigures.spent, left: t.approvedFigures.left,
    })),
    recent: approved.slice(0, 8).map(out),
    top: top ? out(top) : null,
    unsold: st.pool.filter((p) => p.unsold && !st.sales.some((x) => live(x) && x.playerBoard === p.board && x.playerKey === p.key)).map((p) => ({ player: p.name, boardName: p.boardName })),
    earned: st.earned.map((e) => ({ board: e.board, boardName: e.boardName, amount: e.amount, count: e.lines.length })),
  };
}

/** Sales waiting for the administrator (a badge on the dashboard). */
export async function salesWaiting(store) {
  try {
    return (await store.auctionList()).filter((r) => r.kind === 'auction-sale' && r.data.status === 'pending').length;
  } catch {
    return 0;
  }
}

export async function handleResults({ req, who, store, BOARDS, json, fail, audit, now, moduleOn }) {
  const [a, b, c, d, e, f, g, h] = req.path;
  const method = req.method;

  // ---- any board: the 2.0 credits its players earned in the franchise leagues
  if (a === 'boards' && b && c === 'franchise' && d === 'earned' && !e && method === 'GET') {
    const board = BOARDS.find((x) => x.slug === b);
    if (!board) return fail(404, 'not_found', 'Board not found.');
    if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const rows = await store.auctionList();
    const counted = [];
    const waiting = [];
    const charges = [];
    for (const l of FRANCHISE_LEAGUES.filter((x) => hostOf(x.id))) {
      const st = resultsState(rows, l.id, BOARDS);
      counted.push(...(st.earned.find((x) => x.board === board.slug)?.lines ?? []));
      waiting.push(...st.waiting.filter((x) => x.board === board.slug));
      charges.push(...st.charges.filter((x) => x.board === board.slug));
    }
    return json(200, { lines: counted, waiting, charges, total: counted.reduce((n, x) => n + x.amount, 0), waitingTotal: waiting.reduce((n, x) => n + x.amount, 0), chargesTotal: charges.reduce((n, x) => n + x.amount, 0) });
  }

  // ---- the administrator
  if (a === 'admin' && b === 'franchise' && c && d === 'results') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    const league = hostOf(c);
    if (!league) return fail(404, 'not_found', 'League not found.');
    const rows = await store.auctionList();
    const st = resultsState(rows, c, BOARDS);
    if (!e && method === 'GET') {
      return json(200, {
        league: { id: c, name: leagueOf(c).name }, locked: Boolean(st.cfg.locked), complete: st.complete, preConfirmed: Boolean(st.cfg.preConfirmedAt), rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
        unsold: st.pool.filter((p) => p.unsold).length,
        auctionDate: st.cfg.auctionDate ?? null,
        charges: st.charges,
        package: { approved: Boolean(st.cfg.packageApprovedAt), at: st.cfg.packageApprovedAt ?? null, board: st.host.board, boardName: st.nameOf(st.host.board), amount: RESULT_RULES.packageDeduction },
        teams: st.teamView.map((t) => ({ slot: t.slot, name: t.name, pre: t.pre, figures: t.figures, complete: t.complete, missing: t.missing })),
        extras: st.extras.map((x) => ({ slot: x.slot, teamName: x.teamName, playerKey: x.playerKey, playerBoard: x.playerBoard, playerBoardName: st.nameOf(x.playerBoard), playerName: x.playerName, category: x.category ?? 'extra', label: x.label ?? 'Extra Direct Signing', credits: x.credits, enteredBy: x.enteredBy, enteredAt: x.enteredAt })),
        sales: st.sales.map((s) => ({ ...saleOut(s, st.nameOf), slot: s.slot, teamName: s.teamName })).sort((x, y) => (y.enteredAt ?? 0) - (x.enteredAt ?? 0)),
        earned: st.earned.map((x) => ({ board: x.board, boardName: x.boardName, amount: x.amount, lines: x.lines })),
      });
    }
    const t = now();
    if (e === 'auctiondate' && !f && method === 'POST') {
      // the auction date: the extra direct signings end the day before it (empty = no end)
      const date = req.body?.date ? String(req.body.date) : null;
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail(400, 'invalid', 'Enter the auction date as YYYY-MM-DD.');
      await store.auctionPut({ key: configKey(c), kind: 'results-config', data: { ...st.cfg, auctionDate: date }, updated_at: t, updated_by: who.username });
      await audit('auction_date_set', who, c, req, { date });
      return json(200, { ok: true, date });
    }
    if (e === 'lock' && !f && method === 'POST') {
      const locked = Boolean(req.body?.locked);
      await store.auctionPut({ key: configKey(c), kind: 'results-config', data: { ...st.cfg, locked }, updated_at: t, updated_by: who.username });
      await audit('auction_results_locked', who, c, req, { locked });
      return json(200, { ok: true, locked });
    }
    if (e === 'preauction' && !f && method === 'POST') {
      const confirmed = Boolean(req.body?.confirmed);
      await store.auctionPut({ key: configKey(c), kind: 'results-config', data: { ...st.cfg, preConfirmedAt: confirmed ? t : null, preConfirmedBy: confirmed ? who.username : null }, updated_at: t, updated_by: who.username });
      await audit('auction_preauction_confirmed', who, c, req, { confirmed });
      return json(200, { ok: true, confirmed });
    }
    if (e === 'package' && !f && method === 'POST') {
      // the 100,000 is charged to the host board's LOCKED-IN credits (the part of its IOCF 1.0 closing balance above 100,000, locked at the start of 2.0): an
      // IOCF 2.0 charge kept here for the 2.0 ledger (locked credits are charged first). It never touches the 1.0 credits or the sheet.
      const approved = Boolean(req.body?.approved);
      if (approved && st.cfg.packageApprovedAt) return fail(409, 'exists', 'The package is already approved.');
      if (!approved && !st.cfg.packageApprovedAt) return fail(409, 'not_approved', 'The package is not approved.');
      await store.auctionPut({ key: configKey(c), kind: 'results-config', data: { ...st.cfg, packageApprovedAt: approved ? t : null, packageApprovedBy: approved ? who.username : null }, updated_at: t, updated_by: who.username });
      await audit('auction_package', who, c, req, { approved, board: st.host.board, amount: RESULT_RULES.packageDeduction });
      return json(200, { ok: true, approved });
    }
    if (e === 'complete' && !f && method === 'POST') {
      const complete = Boolean(req.body?.complete);
      const open = st.teamView.filter((x) => !x.complete);
      if (complete && open.length && !req.body?.force) return fail(409, 'incomplete', `Not every team is complete: ${open.map((x) => `${x.name} needs ${x.missing.join(', ')}`).join('; ')}.`);
      await store.auctionPut({ key: configKey(c), kind: 'results-config', data: { ...st.cfg, completedAt: complete ? t : null, completedBy: complete ? who.username : null }, updated_at: t, updated_by: who.username });
      await audit('auction_results_completed', who, c, req, { complete, forced: Boolean(complete && open.length) });
      return json(200, { ok: true, complete });
    }
    if (e === 'extra' && f && g && !h && method === 'DELETE') {
      const row = rows.find((r) => r.key === extraKey(c, f, g));
      if (!row) return fail(404, 'not_found', 'Extra signing not found.');
      await store.auctionDelete(row.key);
      await audit('extra_signing_removed', who, row.key, req, { league: c, team: row.data.teamName, player: row.data.playerName });
      return json(200, { ok: true });
    }
    if (e && f && g === 'price' && method === 'PUT') {
      const row = rows.find((r) => r.key === saleKey(c, e, f));
      if (!row) return fail(404, 'not_found', 'Sale not found.');
      if (row.data.status === 'rejected') return fail(409, 'decided', 'A rejected sale has no price to change.');
      const price = Number(req.body?.price);
      const team = st.teams.find((x) => x.slot === row.data.slot);
      const others = st.sales.filter((x) => x._key !== row.key && live(x)).map((x) => ({ slot: x.slot, playerKey: x.playerKey, playerBoard: x.playerBoard, price: x.price, status: x.status }));
      const problem = saleProblem({ team, sales: others, player: { key: f, board: e }, price, placed: st.placed, pool: st.poolIds, extraSpent: extraSpent(st.extras.filter((x) => x.slot === row.data.slot)) });
      if (problem) return fail(400, 'invalid', problem);
      await store.auctionPut({ ...row, data: { ...row.data, price, history: [...(row.data.history ?? []), { team: row.data.teamName, price: row.data.price, status: row.data.status, reason: 'price changed', at: t }] }, updated_at: t, updated_by: who.username });
      await audit('auction_sale_price', who, row.key, req, { league: c, team: row.data.teamName, player: row.data.playerName, from: row.data.price, to: price });
      return json(200, { ok: true });
    }
    if (e && f && (g === 'approve' || g === 'reject') && method === 'POST') {
      const row = rows.find((r) => r.key === saleKey(c, e, f));
      if (!row) return fail(404, 'not_found', 'Sale not found.');
      if (row.data.status !== 'pending') return fail(409, 'decided', `This sale was already ${row.data.status}.`);
      const reason = g === 'reject' ? clean(req.body?.reason, 300) || null : null;
      if (g === 'approve') {
        // approving must not break the purse (another approval may have used it)
        const others = st.sales.filter((s) => s._key !== row.key && s.slot === row.data.slot && live(s));
        const spent = others.reduce((n, s) => n + s.price, 0) + row.data.price + extraSpent(st.extras.filter((x) => x.slot === row.data.slot));
        if (spent > RESULT_RULES.auctionPurse) return fail(409, 'purse', `${row.data.teamName} would spend more than its ${RESULT_RULES.auctionPurse.toLocaleString('en-US')} credit auction purse.`);
      }
      await store.auctionPut({ ...row, data: { ...row.data, status: g === 'approve' ? 'approved' : 'rejected', decidedAt: t, decidedBy: who.username, reason }, updated_at: t, updated_by: who.username });
      await audit(g === 'approve' ? 'auction_sale_approved' : 'auction_sale_rejected', who, row.key, req, { league: c, team: row.data.teamName, player: row.data.playerName, price: row.data.price });
      return json(200, { ok: true });
    }
    if (e && f && !g && method === 'DELETE') {
      const row = rows.find((r) => r.key === saleKey(c, e, f));
      if (!row) return fail(404, 'not_found', 'Sale not found.');
      await store.auctionDelete(row.key);
      await audit('auction_sale_removed', who, row.key, req, { league: c, team: row.data.teamName, player: row.data.playerName, price: row.data.price, status: row.data.status });
      return json(200, { ok: true });
    }
    return fail(404, 'not_found', 'Not found.');
  }

  // ---- the host board of a league
  // who has registered for this league: the host board (and the administrator) read every sent list, read only
  if (a === 'boards' && b && c === 'franchise' && hostOf(d) && e === 'registered' && !f && method === 'GET') {
    const hb = hostOf(d);
    if (b !== hb.board) return fail(403, 'forbidden', `Only the hosting board (${hb.boardName}) sees who registered for ${leagueOf(d).name}.`);
    if (who.role !== 'admin' && who.board_slug !== b) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (who.role !== 'admin' && !(await moduleOn(b))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const regs = (await store.auctionList()).filter((r) => r.kind === 'registration' && r.data.league === d);
    const boards = BOARDS.map((bd) => {
      const r = regs.find((x) => x.data.board === bd.slug)?.data;
      const sent = r?.status === 'submitted';
      return { slug: bd.slug, name: bd.name, status: sent ? 'sent' : r ? 'draft' : 'none', submittedAt: sent ? r.submittedAt ?? null : null, players: sent ? (r.players ?? []).map((p) => ({ key: p.key, name: p.name })).sort((x, y) => x.name.localeCompare(y.name)) : [] };
    }).sort((x, y) => (y.players.length - x.players.length) || x.name.localeCompare(y.name));
    return json(200, { league: { id: d, name: leagueOf(d).name }, boards, boardsSent: boards.filter((x) => x.status === 'sent').length, boardsTotal: boards.length, players: boards.reduce((n, x) => n + x.players.length, 0) });
  }
  if (a !== 'boards' || !b || c !== 'franchise' || !hostOf(d) || e !== 'results') return null;
  const board = BOARDS.find((x) => x.slug === b);
  if (!board) return fail(404, 'not_found', 'Board not found.');
  const league = hostOf(d);
  if (board.slug !== league.board) return fail(403, 'forbidden', `Only the hosting board (${league.boardName}) enters the results of ${leagueOf(d).name}.`);
  if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
  if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
  const rows = await store.auctionList();
  const st = resultsState(rows, d, BOARDS);
  const locked = Boolean(st.cfg.locked) || st.complete;
  const view = () => {
    const sold = new Set(st.sales.filter(live).map((s) => `${s.playerBoard}/${s.playerKey}`));
    return {
      league: { id: d, name: leagueOf(d).name }, locked, complete: st.complete, preConfirmed: Boolean(st.cfg.preConfirmedAt), rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
      teams: st.teamView.map((t) => ({ slot: t.slot, name: t.name, logo: t.logo, pre: t.pre, figures: t.figures, complete: t.complete, missing: t.missing, sales: t.sales.map((s) => saleOut(s, st.nameOf)), extras: t.extras.map((x) => ({ playerKey: x.playerKey, playerBoard: x.playerBoard, playerBoardName: st.nameOf(x.playerBoard), playerName: x.playerName, category: x.category ?? 'extra', label: x.label ?? 'Extra Direct Signing', credits: x.credits })) })),
      rejected: st.sales.filter((s) => s.status === 'rejected').map((s) => ({ ...saleOut(s, st.nameOf), slot: s.slot, teamName: s.teamName })),
      players: st.pool.filter((p) => !sold.has(`${p.board}/${p.key}`) && !st.placed.has(`${p.board}/${p.key}`)).map((p) => ({ key: p.key, name: p.name, board: p.board, boardName: p.boardName, unsold: p.unsold })).sort((x, y) => x.name.localeCompare(y.name)),
      registered: st.pool.length,
      extra: extraCategories(d).length ? (() => { const w = extraWindow(registrationState(now()), st.cfg.auctionDate, now()); return { categories: extraCategories(d), hostBoard: st.host.board, open: w.open || who.role === 'admin', notice: w.notice }; })() : null,
    };
  };
  if (!f && method === 'GET') return json(200, view());

  const t = now();
  // Major League Cricket 2027: two more direct signings per team once registration is completed (5,000 credits each to the player's board)
  if (f === 'extra' && g && !h && method === 'POST') {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The results are locked.');
    const cats = extraCategories(d);
    if (!cats.length) return fail(400, 'invalid', 'This league has no signings before the auction.');
    const win = extraWindow(registrationState(t), st.cfg.auctionDate, t);
    if (who.role !== 'admin' && !win.open) return fail(403, 'not_open', win.notice);
    const team = st.teams.find((x) => x.slot === Number(g));
    if (!team) return fail(404, 'not_found', 'Choose one of the teams you filled in.');
    const pb = String(req.body?.board ?? '');
    const pk = String(req.body?.player ?? '');
    const player = st.pool.find((p) => p.board === pb && p.key === pk);
    const mineSold = st.sales.filter((s) => s.slot === team.slot && live(s)).length;
    const takenSales = new Set(st.sales.filter(live).map((s) => `${s.playerBoard}/${s.playerKey}`));
    const problem = extraProblem({ league: d, team, category: String(req.body?.category ?? (cats.length === 1 ? cats[0].id : '')), hostBoard: st.host.board, extras: st.extras.filter((x) => x.slot === team.slot).map((x) => ({ category: x.category ?? 'extra', credits: x.credits })), sold: mineSold, spent: st.sales.filter((s) => s.slot === team.slot && live(s)).reduce((n, s) => n + s.price, 0), player: player ? { key: pk, board: pb } : undefined, placed: st.placed, pool: st.poolIds, taken: takenSales });
    if (problem) return fail(400, 'invalid', problem);
    const problemCat = cats.find((c) => c.id === (req.body?.category ?? (cats.length === 1 ? cats[0].id : '')));
    const key = extraKey(d, pb, pk);
    await store.auctionPut({ key, kind: 'extra-signing', data: { league: d, slot: team.slot, teamName: team.name, playerBoard: pb, playerKey: pk, playerName: player.name, category: problemCat.id, label: problemCat.label, credits: problemCat.credits, enteredAt: t, enteredBy: who.username }, updated_at: t, updated_by: who.username });
    await audit('extra_signing_entered', who, key, req, { league: d, team: team.name, player: player.name, category: problemCat.id, credits: problemCat.credits });
    return json(201, { ok: true });
  }
  if (f === 'extra' && g && h && method === 'DELETE') {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The results are locked.');
    if (who.role !== 'admin' && extraWindow(registrationState(t), st.cfg.auctionDate, t).state === 'ended') return fail(403, 'not_open', extraWindow(registrationState(t), st.cfg.auctionDate, t).notice);
    const row = rows.find((r) => r.key === extraKey(d, g, h));
    if (!row) return fail(404, 'not_found', 'Extra signing not found.');
    await store.auctionDelete(row.key);
    await audit('extra_signing_removed', who, row.key, req, { league: d, team: row.data.teamName, player: row.data.playerName });
    return json(200, { ok: true });
  }
  if (f === 'unsold' && !g && method === 'POST') {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The results are locked.');
    const pb = String(req.body?.board ?? '');
    const pk = String(req.body?.player ?? '');
    const p = st.pool.find((x) => x.board === pb && x.key === pk);
    if (!p) return fail(400, 'invalid', 'Choose a registered player of this league.');
    if (st.placed.has(`${pb}/${pk}`) || st.sales.some((x) => live(x) && x.playerBoard === pb && x.playerKey === pk)) return fail(409, 'sold', `${p.name} is already placed in a team.`);
    await store.auctionPut({ key: `unsold-${d}-${pb}-${pk}`, kind: 'auction-unsold', data: { league: d, playerBoard: pb, playerKey: pk, playerName: p.name, markedBy: who.username, markedAt: t }, updated_at: t, updated_by: who.username });
    return json(201, { ok: true });
  }
  if (f === 'unsold' && g && h && method === 'DELETE') {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The results are locked.');
    await store.auctionDelete(`unsold-${d}-${g}-${h}`);
    return json(200, { ok: true });
  }
  if (method === 'POST' && f && !g) {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The IOCF administrator has locked the results.');
    const slot = Number(f);
    const team = st.teams.find((x) => x.slot === slot);
    if (!team) return fail(404, 'not_found', 'Choose one of the teams you filled in.');
    const pb = String(req.body?.board ?? '');
    const pk = String(req.body?.player ?? '');
    const player = st.pool.find((p) => p.board === pb && p.key === pk);
    const price = Number(req.body?.price);
    const live2 = st.sales.filter(live).map((s) => ({ slot: s.slot, playerKey: s.playerKey, playerBoard: s.playerBoard, price: s.price, status: s.status }));
    const problem = saleProblem({ team, sales: live2, player: player ? { key: pk, board: pb } : undefined, price, placed: st.placed, pool: st.poolIds, extraSpent: extraSpent(st.extras.filter((x) => x.slot === slot)) });
    if (problem) return fail(400, 'invalid', problem);
    const nExtra = st.extras.filter((x) => x.slot === slot).length;
    if (nExtra && live2.filter((s) => s.slot === slot).length + nExtra >= RESULT_RULES.auctionMax) return fail(400, 'invalid', `${team.name} has ${nExtra} extra direct signing${nExtra === 1 ? '' : 's'}, so it can buy ${RESULT_RULES.auctionMax - nExtra} auction players at most (a squad of ${RESULT_RULES.squadMax}).`);
    const key = saleKey(d, pb, pk);
    const old = rows.find((r) => r.key === key);
    const history = [...(old?.data.history ?? []), ...(old ? [{ team: old.data.teamName, price: old.data.price, status: old.data.status, reason: old.data.reason ?? null, at: old.data.decidedAt ?? old.data.enteredAt }] : [])];
    await store.auctionPut({ key, kind: 'auction-sale', data: { league: d, slot, teamName: team.name, playerBoard: pb, playerKey: pk, playerName: player.name, price, status: 'pending', enteredAt: t, enteredBy: who.username, history }, updated_at: t, updated_by: who.username });
    await audit('auction_sale_entered', who, key, req, { league: d, team: team.name, player: player.name, price, ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
    return json(201, { ok: true });
  }
  if (method === 'DELETE' && f && g) {
    if (locked && who.role !== 'admin') return fail(403, 'locked', 'The IOCF administrator has locked the results.');
    const row = rows.find((r) => r.key === saleKey(d, f, g));
    if (!row) return fail(404, 'not_found', 'Sale not found.');
    if (row.data.status !== 'pending') return fail(409, 'decided', 'Only a sale that is still waiting can be withdrawn. Ask the administrator to remove a decided one.');
    await store.auctionDelete(row.key);
    await audit('auction_sale_removed', who, row.key, req, { league: d, team: row.data.teamName, player: row.data.playerName, price: row.data.price, status: 'withdrawn' });
    return json(200, { ok: true });
  }
  return fail(404, 'not_found', 'Not found.');
}
