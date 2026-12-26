// Direct Signing (Major League Cricket 2027 and Emirates Elite League 2027): each team of a host league may sign ONE player from any other
// board. The host board picks the team, the board the player belongs to, and the player; that request goes to the player's board, which
// must accept it before the signing is approved. The IOCF administrator sees every request and its outcome.
//
//   Host board : GET    /boards/:host/franchise/:league/direct                     its saved teams, each with its signing / request
//                GET    /boards/:host/franchise/:league/direct/players/:board      that board's players and whether each can be asked
//                POST   /boards/:host/franchise/:league/direct/:slot { board, player }   ask a board for a player (one per team)
//                DELETE /boards/:host/franchise/:league/direct/:slot               withdraw a request that is still waiting
//   Any board  : GET    /boards/:slug/franchise/requests                            the requests for ITS players
//                POST   /boards/:slug/franchise/requests/:league/:slot/accept
//                POST   /boards/:slug/franchise/requests/:league/:slot/reject { reason }
//   Admin      : DELETE /admin/franchise/:league/direct/:slot                       reset a team's signing (any state)
//
// State: rows `dsign-<league>-<slot>` { kind: 'direct-signing', data } in the command_auction table (auction.sql), one per team.
import { FRANCHISE_LEAGUES, REGISTRATION, hostOf, leagueOf, registrationState } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { rosterOf } from './pspRoutes.mjs';
import { teamsOf } from './franchiseTeams.mjs';

export const dkey = (league, slot) => `dsign-${league}-${slot}`;
const live = (d) => d.status === 'pending' || d.status === 'accepted';
const clean = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

/** Every direct-signing row as the browser sees it. */
export function directList(rows, BOARDS) {
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  return rows
    .filter((r) => r.kind === 'direct-signing')
    .map((r) => {
      const d = r.data;
      return {
        league: d.league, leagueName: leagueOf(d.league)?.name ?? d.league, slot: d.slot, teamName: d.teamName,
        hostBoard: d.hostBoard, hostBoardName: nameOf(d.hostBoard), playerBoard: d.playerBoard, playerBoardName: nameOf(d.playerBoard),
        playerKey: d.playerKey, playerName: d.playerName, status: d.status,
        requestedAt: d.requestedAt, requestedBy: d.requestedBy, decidedAt: d.decidedAt ?? null, decidedBy: d.decidedBy ?? null, reason: d.reason ?? null,
        history: d.history ?? [],
      };
    })
    .sort((a, b) => (b.requestedAt ?? 0) - (a.requestedAt ?? 0));
}

/** Requests waiting for a board's answer (a badge on its dashboard). */
export async function directIncoming(store, slug) {
  try {
    return (await store.auctionList()).filter((r) => r.kind === 'direct-signing' && r.data.playerBoard === slug && r.data.status === 'pending').length;
  } catch {
    return 0;
  }
}
export async function directPendingAll(store) {
  try {
    return (await store.auctionList()).filter((r) => r.kind === 'direct-signing' && r.data.status === 'pending').length;
  } catch {
    return 0;
  }
}

/** Why a player cannot be asked for a Direct Signing (or null): already a team's Captain / Marquee, in a board's registration list, or in another request. */
export function unavailableReason(rows, board, key, exceptKey = null) {
  for (const h of FRANCHISE_LEAGUES.filter((l) => hostOf(l.id))) {
    for (const t of teamsOf(rows, h.id)) if (board === hostOf(h.id).board && (t.captain === key || t.marquee === key)) return `a Captain or Marquee Player of ${t.name}`;
  }
  const reg = rows.find((r) => r.kind === 'registration' && r.data.board === board && (r.data.players ?? []).some((p) => p.key === key));
  if (reg) return `already in the ${leagueOf(reg.data.league)?.name ?? reg.data.league} registration list`;
  const other = rows.find((r) => r.kind === 'direct-signing' && r.key !== exceptKey && live(r.data) && r.data.playerBoard === board && r.data.playerKey === key);
  if (other) return `already ${other.data.status === 'accepted' ? 'signed' : 'requested'} for ${other.data.teamName}`;
  return null;
}

export async function handleDirect({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn }) {
  const [a, b, c, d, e, f, g] = req.path;
  const method = req.method;
  const nameOf = (slug) => BOARDS.find((x) => x.slug === slug)?.name ?? slug;

  // ---- the administrator resets a team's signing
  if (a === 'admin' && b === 'franchise' && c && d === 'direct' && e && method === 'DELETE') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    if (!hostOf(c)) return fail(404, 'not_found', 'League not found.');
    const row = (await store.auctionList()).find((r) => r.key === dkey(c, e));
    if (!row) return fail(404, 'not_found', 'This team has no direct signing request.');
    await store.auctionDelete(row.key);
    await audit('direct_signing_reset', who, row.key, req, { team: row.data.teamName, player: row.data.playerName, status: row.data.status });
    return json(200, { ok: true });
  }

  if (a !== 'boards' || !b || c !== 'franchise') return null;
  const board = BOARDS.find((x) => x.slug === b);
  if (!board) return fail(404, 'not_found', 'Board not found.');
  const own = who.role === 'admin' || who.board_slug === board.slug;

  // ---- any board: the requests for its own players
  if (d === 'requests') {
    if (!own) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const rows = await store.auctionList();
    if (!e && method === 'GET') {
      const mine = directList(rows, BOARDS).filter((x) => x.playerBoard === board.slug);
      return json(200, { requests: mine, pending: mine.filter((x) => x.status === 'pending').length });
    }
    if (e && f && (g === 'accept' || g === 'reject') && method === 'POST') {
      const row = rows.find((r) => r.key === dkey(e, f));
      if (!row || row.data.playerBoard !== board.slug) return fail(404, 'not_found', 'Request not found.');
      if (row.data.status !== 'pending') return fail(409, 'decided', `This request was already ${row.data.status === 'accepted' ? 'accepted' : row.data.status === 'rejected' ? 'rejected' : 'withdrawn'}.`);
      const t = now();
      const reason = g === 'reject' ? clean(req.body?.reason, 300) || null : null;
      await store.auctionPut({ ...row, data: { ...row.data, status: g === 'accept' ? 'accepted' : 'rejected', decidedAt: t, decidedBy: who.username, reason }, updated_at: t, updated_by: who.username });
      await audit(g === 'accept' ? 'direct_signing_accepted' : 'direct_signing_rejected', who, row.key, req, { team: row.data.teamName, player: row.data.playerName, from: nameOf(row.data.hostBoard), ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
      return json(200, { ok: true });
    }
    return fail(404, 'not_found', 'Not found.');
  }

  // ---- the host board of a league
  const league = hostOf(d);
  if (!league || e !== 'direct') return null;
  if (board.slug !== league.board) return fail(403, 'forbidden', `Only the hosting board (${league.boardName}) signs players for the teams of ${leagueOf(d).name}.`);
  if (!own) return fail(403, 'forbidden', 'You do not have access to this board.');
  if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
  const rows = await store.auctionList();
  const teams = teamsOf(rows, d);
  const sign = directList(rows, BOARDS).filter((x) => x.league === d);
  const others = BOARDS.filter((x) => x.slug !== league.board).map((x) => ({ slug: x.slug, name: x.name })).sort((x, y) => x.name.localeCompare(y.name));
  // a signing (waiting or accepted) can be withdrawn and changed until player registration starts; after that it is frozen (a team with none can still ask)
  const frozen = who.role !== 'admin' && registrationState(now()) !== 'before';
  const freezeNotice = `A Direct Signing could be changed until registration started on ${REGISTRATION.opensLabel}. Now it stays; ask the IOCF administrator to reset it.`;
  const view = () => ({ league: { id: d, name: leagueOf(d).name }, frozen, freezeNotice: frozen ? freezeNotice : null, teams: teams.map((t) => ({ slot: t.slot, name: t.name, logo: t.logo, signing: sign.find((x) => x.slot === t.slot) ?? null })), boards: others });

  if (!f && method === 'GET') return json(200, view());

  if (f === 'players' && g && method === 'GET') {
    if (g === league.board || !BOARDS.some((x) => x.slug === g)) return fail(400, 'invalid', 'Choose another board.');
    const roster = rosterOf(await loadDataset(), g).players;
    return json(200, { board: g, players: roster.map((p) => ({ key: p.key, name: p.name, reason: unavailableReason(rows, g, p.key) })) });
  }

  const slot = Number(f);
  if (!Number.isInteger(slot) || slot < 1 || slot > league.teams) return fail(404, 'not_found', `A team number is 1 to ${league.teams}.`);
  const key = dkey(d, slot);
  const team = teams.find((t) => t.slot === slot);
  const cur = rows.find((r) => r.key === key) ?? null;

  if (method === 'POST') {
    if (!team) return fail(409, 'no_team', 'Fill in this team in Teams details update first.');
    const pb = String(req.body?.board ?? '');
    const pk = String(req.body?.player ?? '');
    if (pb === league.board || !BOARDS.some((x) => x.slug === pb)) return fail(400, 'invalid', 'Choose the board the player belongs to: any board except your own.');
    const player = rosterOf(await loadDataset(), pb).players.find((p) => p.key === pk);
    if (!player) return fail(400, 'invalid', `Choose one of ${nameOf(pb)}'s registered players.`);
    if (cur && live(cur.data)) return fail(409, 'exists', cur.data.status === 'accepted' ? `${team.name} has already signed ${cur.data.playerName}.` : `${team.name} already has a request waiting for ${nameOf(cur.data.playerBoard)}: withdraw it first.`);
    const why = unavailableReason(rows, pb, pk, key);
    if (why) return fail(400, 'unavailable', `${player.name} cannot be asked: ${why}.`);
    const t = now();
    const history = [...(cur?.data.history ?? []), ...(cur ? [{ board: cur.data.playerBoard, boardName: nameOf(cur.data.playerBoard), player: cur.data.playerName, status: cur.data.status, at: cur.data.decidedAt ?? cur.data.requestedAt, reason: cur.data.reason ?? null }] : [])];
    await store.auctionPut({ key, kind: 'direct-signing', data: { league: d, slot, teamName: team.name, hostBoard: league.board, playerBoard: pb, playerKey: pk, playerName: player.name, status: 'pending', requestedAt: t, requestedBy: who.username, decidedAt: null, decidedBy: null, reason: null, history }, updated_at: t, updated_by: who.username });
    await audit('direct_signing_requested', who, key, req, { team: team.name, player: player.name, to: nameOf(pb), ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
    return json(201, { ok: true });
  }
  if (method === 'DELETE') {
    if (!cur || !live(cur.data)) return fail(409, 'nothing', 'This team has no signing or request to change.');
    if (frozen) return fail(403, 'frozen', freezeNotice);
    const t = now();
    const was = cur.data.status;
    await store.auctionPut({ ...cur, data: { ...cur.data, status: 'cancelled', decidedAt: t, decidedBy: who.username, cancelledFrom: was }, updated_at: t, updated_by: who.username });
    await audit(was === 'accepted' ? 'direct_signing_changed' : 'direct_signing_cancelled', who, key, req, { team: cur.data.teamName, player: cur.data.playerName, was });
    return json(200, { ok: true });
  }
  return fail(404, 'not_found', 'Not found.');
}
