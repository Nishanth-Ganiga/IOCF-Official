// "All Franchise League Updates": boards register their players for a franchise league (Major League Cricket 2027, Emirates Elite League
// 2027) and send the list to the IOCF administrator, who sees every board's list under "Franchise League Details".
//
//   Board  : GET/PUT /boards/:slug/franchise/:league/registration         read / save the draft list
//            POST    /boards/:slug/franchise/:league/registration/submit  send the list (it is then locked until the administrator reopens it)
//   Admin  : GET  /admin/franchise                                         every league, every board's list
//            POST /admin/franchise/:league/:board/reopen                   unlock a board's list for changes
//            DELETE /admin/franchise/:league/:board                        delete a board's list (the board then sends it again)
//   Registration is open 28–31 December 2026 (India time); outside it the boards' fields are disabled and the server refuses them, the administrator is never blocked.
//
// A board's own account (or the administrator for any board) only; the server decides, the browser only shows. State is kept in the
// command_auction table (auction.sql) as rows `registration-<league>-<board>` { key, kind: 'registration', data, updated_at, updated_by }.
import { FRANCHISE_LEAGUES, leagueOf, overlapProblem, registrationNotice, registrationProblem, registrationState } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { rosterOf } from './pspRoutes.mjs';

const keyOf = (league, board) => `registration-${league}-${board}`;
const publicRow = (r) => (r ? { status: r.data.status, players: r.data.players ?? [], submittedAt: r.data.submittedAt ?? null, submittedBy: r.data.submittedBy ?? null, updatedAt: r.updated_at ?? null, reopenedAt: r.data.reopenedAt ?? null } : null);

/** How many boards have sent a list (a badge on the administrator's dashboard). */
export async function franchiseAttention(store) {
  try {
    return (await store.auctionList()).filter((r) => r.kind === 'registration' && r.data?.status === 'submitted').length;
  } catch {
    return 0;
  }
}

export async function handleFranchise({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn }) {
  const [a, b, c, d, e, f] = req.path;
  const method = req.method;

  // ---- the administrator: every list of every board
  if (a === 'admin' && b === 'franchise') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    if (!c && method === 'GET') {
      const rows = (await store.auctionList()).filter((r) => r.kind === 'registration');
      return json(200, {
        leagues: FRANCHISE_LEAGUES.map((l) => {
          const mine = rows.filter((r) => r.data.league === l.id);
          const boards = mine
            .map((r) => ({ slug: r.data.board, name: BOARDS.find((x) => x.slug === r.data.board)?.name ?? r.data.board, ...publicRow(r) }))
            .sort((x, y) => (y.submittedAt ?? 0) - (x.submittedAt ?? 0) || x.name.localeCompare(y.name));
          const sent = boards.filter((x) => x.status === 'submitted');
          return {
            id: l.id, name: l.name, short: l.short,
            boards,
            submittedBoards: sent.length,
            totalPlayers: sent.reduce((n, x) => n + x.players.length, 0),
            notSent: BOARDS.filter((x) => !sent.some((s) => s.slug === x.slug)).map((x) => ({ slug: x.slug, name: x.name, draft: boards.find((y) => y.slug === x.slug)?.status === 'draft' })),
          };
        }),
        totalBoards: BOARDS.length,
      });
    }
    if (c && d && !e && method === 'DELETE') {
      if (!leagueOf(c)) return fail(404, 'not_found', 'League not found.');
      if (!(await store.auctionDelete(keyOf(c, d)))) return fail(404, 'not_found', 'This board has no list for this league.');
      await audit('franchise_list_deleted', who, `${c}/${d}`, req);
      return json(200, { ok: true });
    }
    if (c && d && e === 'reopen' && method === 'POST') {
      if (!leagueOf(c)) return fail(404, 'not_found', 'League not found.');
      const row = (await store.auctionList()).find((r) => r.key === keyOf(c, d));
      if (!row || row.data.status !== 'submitted') return fail(409, 'not_submitted', 'This board has not sent a list.');
      await store.auctionPut({ ...row, data: { ...row.data, status: 'draft', reopenedAt: now() }, updated_at: now(), updated_by: who.username });
      await audit('franchise_list_reopened', who, `${c}/${d}`, req);
      return json(200, { ok: true });
    }
    return null;
  }

  // ---- a board: its own registration list
  if (a === 'boards' && b && c === 'franchise' && d && e === 'registration') {
    const board = BOARDS.find((x) => x.slug === b);
    if (!board) return fail(404, 'not_found', 'Board not found.');
    if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
    const league = leagueOf(d);
    if (!league) return fail(404, 'not_found', 'League not found.');
    if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const roster = rosterOf(await loadDataset(), board.slug).players;
    const key = keyOf(league.id, board.slug);
    const all = await store.auctionList();
    const cur = all.find((r) => r.key === key) ?? null;
    // players of this board already in the OTHER league's list (draft or sent): a player is registered for one league only
    const taken = new Map();
    for (const r of all) {
      if (r.kind !== 'registration' || r.data.board !== board.slug || r.data.league === league.id) continue;
      for (const p of r.data.players ?? []) taken.set(p.key, leagueOf(r.data.league)?.name ?? r.data.league);
    }
    const locked = cur?.data.status === 'submitted';
    // registration is open from 28 to 31 December 2026: outside it only the administrator can add, save or send (the page shows it disabled)
    const state = registrationState(now());
    const canEdit = who.role === 'admin' || state === 'open';
    const closedFor = () => fail(403, 'registration_closed', registrationNotice(state));
    const view = (row) => ({ league: { id: league.id, name: league.name }, board: board.slug, roster: roster.map((p) => ({ key: p.key, name: p.name })), registration: publicRow(row), unavailable: [...taken].map(([k, l]) => ({ key: k, league: l })), window: { state, notice: registrationNotice(state) }, canEdit });

    if (!f && method === 'GET') return json(200, view(cur));

    const keys = Array.isArray(req.body?.players) ? req.body.players.map(String) : [];
    const names = new Map(roster.map((p) => [p.key, p.name]));
    const players = keys.map((k) => ({ key: k, name: names.get(k) }));
    const save = (data) => store.auctionPut({ key, kind: 'registration', data: { league: league.id, board: board.slug, ...data }, updated_at: now(), updated_by: who.username });

    if (!f && method === 'PUT') {
      if (!canEdit) return closedFor();
      if (locked) return fail(409, 'locked', 'The list has been sent. Ask the IOCF administrator to reopen it if it must change.');
      const problem = registrationProblem(keys, roster) ?? overlapProblem(keys, taken, names);
      if (problem) return fail(400, 'invalid', problem);
      const row = await save({ status: 'draft', players, reopenedAt: cur?.data.reopenedAt ?? null });
      return json(200, view(row));
    }
    if (f === 'submit' && method === 'POST') {
      if (!canEdit) return closedFor();
      if (locked) return fail(409, 'locked', 'The list has already been sent.');
      const problem = registrationProblem(keys, roster, { submitting: true }) ?? overlapProblem(keys, taken, names);
      if (problem) return fail(400, 'invalid', problem);
      const row = await save({ status: 'submitted', players, submittedAt: now(), submittedBy: who.username });
      await audit('franchise_list_submitted', who, `${league.id}/${board.slug}`, req, { league: league.short ?? league.name, players: players.length, ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
      return json(200, view(row));
    }
    return fail(404, 'not_found', 'Not found.');
  }
  return null;
}
