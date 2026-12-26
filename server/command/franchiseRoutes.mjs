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
import { FRANCHISE_LEAGUES, HOST_LEAGUES, REGISTRATION, hostOf, leagueOf, overlapProblem, registrationNotice, registrationProblem, registrationState, teamProblem } from '../../src/data/commandCenter/franchiseLeagues.mjs';
import { rosterOf } from './pspRoutes.mjs';
import { teamKey, teamKind, teamsOf } from './franchiseTeams.mjs';
import { directList, handleDirect } from './directRoutes.mjs';
import { handleResults } from './resultsRoutes.mjs';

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
  // Direct Signing (a host board's request for a player of another board, and that board's answer)
  const dr = await handleDirect({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn });
  if (dr) return dr;
  const rr = await handleResults({ req, who, store, BOARDS, json, fail, audit, now, moduleOn });
  if (rr) return rr;
  const [a, b, c, d, e, f] = req.path;
  const method = req.method;

  // ---- the administrator: every list of every board
  if (a === 'admin' && b === 'franchise') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    if (!c && method === 'GET') {
      const rows0 = await store.auctionList();
      const rows = rows0.filter((r) => r.kind === 'registration');
      return json(200, {
        leagues: FRANCHISE_LEAGUES.map((l) => {
          const mine = rows.filter((r) => r.data.league === l.id);
          const boards = mine
            .map((r) => ({ slug: r.data.board, name: BOARDS.find((x) => x.slug === r.data.board)?.name ?? r.data.board, ...publicRow(r) }))
            .sort((x, y) => (y.submittedAt ?? 0) - (x.submittedAt ?? 0) || x.name.localeCompare(y.name));
          const sent = boards.filter((x) => x.status === 'submitted');
          const host = hostOf(l.id)?.board ?? null; // the host board fills in the teams first
          return {
            id: l.id, name: l.name, short: l.short,
            hostBoard: host ? { slug: host, name: BOARDS.find((x) => x.slug === host)?.name ?? host } : null,
            teams: host ? teamsOf(rows0, l.id) : null,
            direct: host ? directList(rows0, BOARDS).filter((x) => x.league === l.id) : null,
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

  // ---- a host board (USA: Major League Cricket 2027, UAE: Emirates Elite League 2027): Teams details update (name, logo, Captain, Marquee Player)
  if (a === 'boards' && b && c === 'franchise' && hostOf(d) && e === 'teams') {
    const host = hostOf(d);
    if (b !== host.board) return fail(403, 'forbidden', `Only the hosting board (${host.boardName}) fills in the teams of ${leagueOf(d).name}.`);
    if (who.role !== 'admin' && who.board_slug !== b) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (who.role !== 'admin' && !(await moduleOn(b))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const roster = rosterOf(await loadDataset(), b).players;
    const names = new Map(roster.map((p) => [p.key, p.name]));
    const all = await store.auctionList();
    // Captain, Marquee Player and Direct Signing can be changed until player registration starts (28 December 2026); after that a set one is frozen (an empty one can still be filled)
    const frozen = who.role !== 'admin' && registrationState(now()) !== 'before';
    const freezeNotice = `The Captains, Marquee Players and Direct Signings could be changed until registration started on ${REGISTRATION.opensLabel}. Now a Captain or Marquee Player that is set stays; ask the IOCF administrator to change one.`;
    const view = (rows) => ({ roster: roster.map((p) => ({ key: p.key, name: p.name })), slots: host.teams, teams: teamsOf(rows, d), canEdit: true, frozen, freezeNotice: frozen ? freezeNotice : null });
    if (!f && method === 'GET') return json(200, view(all));
    const slot = Number(f);
    if (!Number.isInteger(slot) || slot < 1 || slot > host.teams) return fail(404, 'not_found', `A team number is 1 to ${host.teams}.`);
    const key = teamKey(d, slot);
    const cur = teamsOf(all, d).find((x) => x.slot === slot) ?? null;
    if (method === 'PUT') {
      const body = req.body && typeof req.body === 'object' ? req.body : {};
      // the logo: a new one, `null` to remove it, or absent to keep the current one
      const logo = body.logo === undefined ? (cur?.logo ?? null) : body.logo || null;
      const team = { name: body.name, logo, captain: body.captain || null, marquee: body.marquee || null };
      if (frozen && cur && ((cur.captain && team.captain !== cur.captain) || (cur.marquee && team.marquee !== cur.marquee))) return fail(403, 'frozen', freezeNotice);
      const regPlayers = new Map(all.filter((r) => r.kind === 'registration' && r.data.board === b).flatMap((r) => (r.data.players ?? []).map((p) => [p.key, leagueOf(r.data.league)?.name ?? r.data.league])));
      const clash = [['Captain', team.captain], ['Marquee Player', team.marquee]].find(([, k]) => k && regPlayers.has(k));
      const problem = teamProblem(team, roster, teamsOf(all, d).filter((x) => x.slot !== slot), host.boardName) ?? (clash ? `The ${clash[0]} is already in your ${regPlayers.get(clash[1])} registration list: remove him from the list first (a player can be registered for one franchise league only).` : null);
      if (problem) return fail(400, 'invalid', problem);
      const row = await store.auctionPut({ key, kind: teamKind(d), data: { slot, name: String(team.name).replace(/\s+/g, ' ').trim(), logo, captain: team.captain, captainName: team.captain ? names.get(team.captain) : null, marquee: team.marquee, marqueeName: team.marquee ? names.get(team.marquee) : null }, updated_at: now(), updated_by: who.username });
      await audit(cur ? 'mlc_team_edited' : 'mlc_team_added', who, key, req, { league: d, name: row.data.name, ...(who.role === 'admin' ? { byAdministrator: true } : {}) });
      return json(200, view([...all.filter((r) => r.key !== key), row]));
    }
    if (method === 'DELETE') {
      if (!cur) return fail(404, 'not_found', 'This team has not been filled in.');
      if (frozen && (cur.captain || cur.marquee)) return fail(403, 'frozen', freezeNotice);
      if (all.some((r) => r.kind === 'direct-signing' && r.key === `dsign-${d}-${slot}` && (r.data.status === 'pending' || r.data.status === 'accepted'))) return fail(409, 'in_use', 'This team has a Direct Signing request or signing: ask the IOCF administrator to reset it first.');
      await store.auctionDelete(key);
      await audit('mlc_team_removed', who, key, req, { league: d, name: cur.name });
      return json(200, view(all.filter((r) => r.key !== key)));
    }
    return fail(404, 'not_found', 'Not found.');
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
    // the Captains and Marquee Players of the teams this board hosts (USA: Major League Cricket 2027, UAE: Emirates Elite League 2027)
    const hostTeams = HOST_LEAGUES.filter((h) => h.board === board.slug).flatMap((h) => teamsOf(all, h.league));
    // players of this board already in the OTHER league's list (draft or sent): a player is registered for one league only
    const taken = new Map();
    for (const r of all) {
      if (r.kind !== 'registration' || r.data.board !== board.slug || r.data.league === league.id) continue;
      for (const p of r.data.players ?? []) taken.set(p.key, `in your ${leagueOf(r.data.league)?.name ?? r.data.league} list`);
    }
    // the host board's team Captains and Marquee Players are already placed in Major League Cricket 2027: not offered for the auction list, nor for the other league
    // players with a Direct Signing request waiting or accepted are placed too
    for (const r of all) if (r.kind === 'direct-signing' && r.data.playerBoard === board.slug && (r.data.status === 'pending' || r.data.status === 'accepted')) taken.set(r.data.playerKey, `${r.data.status === 'accepted' ? 'signed' : 'requested'} as a Direct Signing for ${r.data.teamName}`);
    for (const tm of hostTeams) for (const [k, role] of [[tm.captain, 'Captain'], [tm.marquee, 'Marquee Player']]) if (k) taken.set(k, `${role} of ${tm.name}`);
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
