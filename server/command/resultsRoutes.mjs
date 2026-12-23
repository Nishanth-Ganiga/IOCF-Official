// Auction Results (Major League Cricket 2027 and Emirates Elite League 2027): the host board enters who each team bought at the auction and for how
// many credits; the IOCF administrator approves every sale. The credits of the pre-auction signings (Captain, Direct Signing, Marquee Player) and of
// every approved sale go to the board of the PLAYER, as IOCF 2.0 credits (they are listed here for the 2.0 ledger and never touch the 1.0 credits).
//
//   Host board : GET    /boards/:host/franchise/:league/results                         its teams, their squads and purses, the players still to be sold
//                POST   /boards/:host/franchise/:league/results/:slot { board, player, price }   enter a sale (it waits for the administrator)
//                DELETE /boards/:host/franchise/:league/results/:board/:player          withdraw a sale that is still waiting
//   Admin      : GET    /admin/franchise/:league/results                                every sale, the 2.0 credits earned by each board
//                POST   /admin/franchise/:league/results/:board/:player/approve | reject { reason }
//                DELETE /admin/franchise/:league/results/:board/:player                  remove any sale (approved too)
//                POST   /admin/franchise/:league/results/lock { locked }                 the host can no longer enter or withdraw sales
//                POST   /admin/franchise/:league/results/preauction { confirmed }        confirm the Captain / Marquee / Direct Signing credits
//   Public     : GET    /public/auction/:league/results                                  the approved results only (see publicResults)
//
// State: rows `sale-<league>-<board>-<player>` { kind: 'auction-sale' } and `results-<league>` { kind: 'results-config' } in command_auction.
import { PRE_AUCTION_TOTAL, RESULT_RULES, earnedCredits, saleProblem, teamFigures } from '../../src/data/commandCenter/auctionResults.mjs';
import { hostOf, leagueOf } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { teamsOf } from './franchiseTeams.mjs';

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
  const pool = [];
  for (const r of rows) {
    if (r.kind !== 'registration' || r.data.league !== league || r.data.status !== 'submitted') continue;
    for (const p of r.data.players ?? []) pool.push({ key: p.key, name: p.name, board: r.data.board, boardName: nameOf(r.data.board) });
  }
  // players already placed before the auction: a team's Captain and Marquee Player (host board), Direct Signings (waiting or accepted)
  const placed = new Set();
  for (const t of teams) for (const k of [t.captain, t.marquee]) if (k) placed.add(`${host.board}/${k}`);
  for (const r of rows) if (r.kind === 'direct-signing' && r.data.league === league && (r.data.status === 'pending' || r.data.status === 'accepted')) placed.add(`${r.data.playerBoard}/${r.data.playerKey}`);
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
    return { slot: t.slot, name: t.name, logo: t.logo, pre, sales: mine, approved, figures: teamFigures(mine), approvedFigures: teamFigures(approved) };
  });
  // the IOCF 2.0 credits: the pre-auction signings once the administrator confirmed them, and every approved sale
  const lines = [];
  if (cfg.preConfirmedAt) for (const t of teamView) for (const p of t.pre) lines.push({ board: p.board, boardName: p.boardName, amount: p.credits, what: p.label, team: t.name, player: p.player });
  for (const t of teamView) for (const s of t.approved) lines.push({ board: s.playerBoard, boardName: nameOf(s.playerBoard), amount: s.price, what: 'Auction', team: t.name, player: s.playerName });
  return { host, teams, teamView, sales, pool, placed, poolIds, cfg, earned: earnedCredits(lines).map((e) => ({ ...e, boardName: nameOf(e.board) })), nameOf };
}

const saleOut = (s, nameOf) => ({ playerKey: s.playerKey, playerBoard: s.playerBoard, playerBoardName: nameOf(s.playerBoard), playerName: s.playerName, price: s.price, status: s.status, reason: s.reason ?? null, enteredBy: s.enteredBy, enteredAt: s.enteredAt, decidedBy: s.decidedBy ?? null, decidedAt: s.decidedAt ?? null });

/** What anyone may see: approved sales and the pre-auction signings, no names of who entered or approved anything. */
export function publicResults(rows, league, BOARDS) {
  const st = resultsState(rows, league, BOARDS);
  return {
    league, confirmed: Boolean(st.cfg.preConfirmedAt),
    rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
    teams: st.teamView.map((t) => ({
      slot: t.slot, name: t.name, logo: t.logo,
      squad: [...t.pre.map((p) => ({ how: p.label, player: p.player, boardName: p.boardName, price: p.credits })), ...t.approved.map((s) => ({ how: 'Auction', player: s.playerName, boardName: st.nameOf(s.playerBoard), price: s.price }))],
      picks: t.approvedFigures.picks, spent: t.approvedFigures.spent, left: t.approvedFigures.left,
    })),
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
  const [a, b, c, d, e, f, g] = req.path;
  const method = req.method;

  // ---- the administrator
  if (a === 'admin' && b === 'franchise' && c && d === 'results') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    const league = hostOf(c);
    if (!league) return fail(404, 'not_found', 'League not found.');
    const rows = await store.auctionList();
    const st = resultsState(rows, c, BOARDS);
    if (!e && method === 'GET') {
      return json(200, {
        league: { id: c, name: leagueOf(c).name }, locked: Boolean(st.cfg.locked), preConfirmed: Boolean(st.cfg.preConfirmedAt), rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
        teams: st.teamView.map((t) => ({ slot: t.slot, name: t.name, pre: t.pre, figures: t.figures })),
        sales: st.sales.map((s) => ({ ...saleOut(s, st.nameOf), slot: s.slot, teamName: s.teamName })).sort((x, y) => (y.enteredAt ?? 0) - (x.enteredAt ?? 0)),
        earned: st.earned.map((x) => ({ board: x.board, boardName: x.boardName, amount: x.amount, lines: x.lines })),
      });
    }
    const t = now();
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
    if (e && f && (g === 'approve' || g === 'reject') && method === 'POST') {
      const row = rows.find((r) => r.key === saleKey(c, e, f));
      if (!row) return fail(404, 'not_found', 'Sale not found.');
      if (row.data.status !== 'pending') return fail(409, 'decided', `This sale was already ${row.data.status}.`);
      const reason = g === 'reject' ? clean(req.body?.reason, 300) || null : null;
      if (g === 'approve') {
        // approving must not break the purse (another approval may have used it)
        const others = st.sales.filter((s) => s._key !== row.key && s.slot === row.data.slot && live(s));
        const spent = others.reduce((n, s) => n + s.price, 0) + row.data.price;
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
  if (a !== 'boards' || !b || c !== 'franchise' || !hostOf(d) || e !== 'results') return null;
  const board = BOARDS.find((x) => x.slug === b);
  if (!board) return fail(404, 'not_found', 'Board not found.');
  const league = hostOf(d);
  if (board.slug !== league.board) return fail(403, 'forbidden', `Only the hosting board (${league.boardName}) enters the results of ${leagueOf(d).name}.`);
  if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
  if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
  const rows = await store.auctionList();
  const st = resultsState(rows, d, BOARDS);
  const locked = Boolean(st.cfg.locked);
  const view = () => {
    const sold = new Set(st.sales.filter(live).map((s) => `${s.playerBoard}/${s.playerKey}`));
    return {
      league: { id: d, name: leagueOf(d).name }, locked, preConfirmed: Boolean(st.cfg.preConfirmedAt), rules: { ...RESULT_RULES, preAuctionTotal: PRE_AUCTION_TOTAL },
      teams: st.teamView.map((t) => ({ slot: t.slot, name: t.name, logo: t.logo, pre: t.pre, figures: t.figures, sales: t.sales.map((s) => saleOut(s, st.nameOf)) })),
      rejected: st.sales.filter((s) => s.status === 'rejected').map((s) => ({ ...saleOut(s, st.nameOf), slot: s.slot, teamName: s.teamName })),
      players: st.pool.filter((p) => !sold.has(`${p.board}/${p.key}`) && !st.placed.has(`${p.board}/${p.key}`)).map((p) => ({ key: p.key, name: p.name, board: p.board, boardName: p.boardName })).sort((x, y) => x.name.localeCompare(y.name)),
      registered: st.pool.length,
    };
  };
  if (!f && method === 'GET') return json(200, view());

  const t = now();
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
    const problem = saleProblem({ team, sales: live2, player: player ? { key: pk, board: pb } : undefined, price, placed: st.placed, pool: st.poolIds });
    if (problem) return fail(400, 'invalid', problem);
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
