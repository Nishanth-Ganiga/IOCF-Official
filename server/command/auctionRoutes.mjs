// Major League Cricket 2027 – the Auction: the server side. Every rule and every permission is decided here; the browser only asks and shows.
//
//   Public  : GET /public/auction/mlc-2027 (read only, no sign-in): the franchises, approved players, signings, selections, purses, status, news
//   Manage  : /auction/mlc-2027/…  for the IOCF administrator (full control) and the USA Board's own account (the host board: this league only).
//             Any other account, board or league is refused with 403; nothing outside the auction tables is ever touched.
//
// State lives in one keyed table (command_auction, see auction.sql): rows `config`, `franchise-<id>`, `player-<id>`,
// `signing-<franchise>-<category>`, `selection-<id>`, `announcement-<id>`, each { key, kind, data, updated_at, updated_by }.
import { randomUUID } from 'node:crypto';
import { MLC, PLAYER_ROLES, PLAYER_STATUSES, SIGNINGS, STATUSES, compute, selectionProblem, signingProblem, slugOf } from '../../src/data/commandCenter/auction.mjs';

const clean = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const cleanLong = (v, max = 2000) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);

/** Who may manage the auction: the IOCF administrator, or an account of the host board (the USA Board). Nobody else. */
export const canManageAuction = (who) => Boolean(who) && (who.role === 'admin' || (who.role === 'board' && who.board_slug === MLC.host));

/** Reads the stored parts of the auction into one state object. */
export async function readState(store) {
  const rows = await store.auctionList();
  const of = (kind) => rows.filter((r) => r.kind === kind).map((r) => ({ ...r.data, _at: r.updated_at }));
  const config = rows.find((r) => r.kind === 'config')?.data ?? {};
  return {
    status: STATUSES.some((s) => s.id === config.status) ? config.status : 'not-started',
    franchises: of('franchise').sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)),
    players: of('player').sort((a, b) => a.name.localeCompare(b.name)),
    signings: of('signing'),
    selections: of('selection').sort((a, b) => (a.at ?? 0) - (b.at ?? 0)),
    announcements: of('announcement').sort((a, b) => (b.at ?? 0) - (a.at ?? 0)),
    // the 8 teams the USA Board filled in (Teams details update): name, logo, Captain and Marquee Player
    teams: of('mlc-team').sort((a, b) => a.slot - b.slot),
    directs: rows.filter((r) => r.kind === 'direct-signing' && r.data.league === 'mlc-2027' && r.data.status === 'accepted').map((r) => r.data),
  };
}

/** The player a team signed directly from another board (accepted by that board), or null. */
const directFor = (directs, slot, BOARDS) => {
  const d = (directs ?? []).find((x) => x.slot === slot);
  return d ? { name: d.playerName, board: boardName(BOARDS, d.playerBoard) } : null;
};

const boardName = (BOARDS, slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;

/** What anyone may see: approved players only; nothing about who approved or edited anything. */
function publicView(state, BOARDS) {
  const approved = state.players.filter((p) => p.status === 'approved');
  const view = compute({ ...state, players: approved });
  const player = (p) => (p ? { id: p.id, name: p.name, board: p.board, boardName: boardName(BOARDS, p.board), role: p.role ?? null, basePrice: p.basePrice ?? null } : null);
  return {
    status: state.status,
    franchises: view.franchises.map((f) => ({
      id: f.id, name: f.name, homeBoard: f.homeBoard, homeBoardName: boardName(BOARDS, f.homeBoard), color: f.color ?? null,
      signings: f.signings.map((s) => ({ category: s.category, label: s.label, credits: s.credits, player: player(s.player) })),
      selections: f.picks.filter((p) => p.player).map((p) => ({ price: p.price, player: player(p.player) })),
      squad: f.squad.map((x) => ({ player: player(x.player), how: x.how, price: x.price })),
      signedCount: f.signedCount, pickCount: f.pickCount, squadCount: f.squadCount, signedCredits: f.signedCredits, spentAtAuction: f.spentAtAuction,
      auctionPurseLeft: f.auctionPurseLeft, purseLeft: f.purseLeft, placesLeft: f.placesLeft,
    })),
    players: approved.map(player),
    announcements: state.announcements.map((a) => ({ id: a.id, title: a.title, text: a.text, at: a.at })),
    teams: (state.teams ?? []).map((t) => ({ slot: t.slot, name: t.name, logo: t.logo ?? null, captain: t.captainName ?? null, marquee: t.marqueeName ?? null, directSigning: directFor(state.directs, t.slot, BOARDS) })),
    totals: view.totals,
  };
}

/** Everything the management page needs: the public view plus the pending and rejected profiles. */
function manageView(state, BOARDS) {
  const view = publicView(state, BOARDS);
  return {
    ...view,
    players: state.players.map((p) => ({ id: p.id, name: p.name, board: p.board, boardName: boardName(BOARDS, p.board), role: p.role ?? null, basePrice: p.basePrice ?? null, notes: p.notes ?? '', status: p.status })),
    signingRows: state.signings.map((s) => ({ franchiseId: s.franchiseId, category: s.category, playerId: s.playerId })),
    selectionRows: state.selections.map((s) => ({ id: s.id, franchiseId: s.franchiseId, playerId: s.playerId, price: s.price })),
  };
}

export async function handleAuction({ req, who, store, BOARDS, json, fail, audit, now, hostModuleOn = async () => true }) {
  const [a, b, c, d, e] = req.path;
  const method = req.method;

  // ---- public, read only
  if (a === 'public' && b === 'auction' && c === MLC.id && !d && method === 'GET') {
    let state;
    try {
      state = await readState(store);
    } catch (err) {
      if (err?.code === 'auction_missing') return json(200, { ready: false });
      throw err;
    }
    return json(200, { ready: true, ...publicView(state, BOARDS) }, { 'cache-control': 'public, max-age=20, s-maxage=20' });
  }

  // Emirates Elite League 2027 (hosted by the UAE Board): its teams, as the UAE Board filled them in (read only)
  if (a === 'public' && b === 'auction' && c === 'eel-2027' && !d && method === 'GET') {
    let rows;
    try {
      rows = await store.auctionList();
    } catch (err) {
      if (err?.code === 'auction_missing') return json(200, { ready: false, teams: [], franchises: [], players: [], announcements: [], status: 'not-started', totals: { signed: 0, picked: 0, squad: 0 } });
      throw err;
    }
    const teams = rows.filter((r) => r.kind === 'team-eel-2027').map((r) => r.data).sort((x, y) => x.slot - y.slot).map((t) => ({ slot: t.slot, name: t.name, logo: t.logo ?? null, captain: t.captainName ?? null, marquee: t.marqueeName ?? null, directSigning: directFor(rows.filter((r) => r.kind === 'direct-signing' && r.data.league === 'eel-2027' && r.data.status === 'accepted').map((r) => r.data), t.slot, BOARDS) }));
    // the same shape as Major League Cricket 2027's page (its franchises, players and results are filled in as the auction goes on)
    return json(200, { ready: true, status: 'not-started', teams, franchises: [], players: [], announcements: [], totals: { signed: 0, picked: 0, squad: 0 } }, { 'cache-control': 'public, max-age=20, s-maxage=20' });
  }

  if (a !== 'auction' || b !== MLC.id) return null;

  // ---- management: signed in, and only the administrator or the host board
  if (!who) return fail(401, 'unauthorized', 'Please sign in.');
  if (!canManageAuction(who)) return fail(403, 'forbidden', `Only the IOCF administrator and the ${MLC.hostName} can manage ${MLC.name}.`);

  // the USA Board's module can be switched off by the administrator (it starts switched off): then only the administrator can manage the auction
  if (who.role !== 'admin' && !(await hostModuleOn())) return fail(403, 'module_disabled', `The ${MLC.name} auction module is not enabled for the ${MLC.hostName} yet.`);

  const t = now();
  const stamp = { updated_at: t, updated_by: who.username };
  const put = (key, kind, data) => store.auctionPut({ key, kind, data, ...stamp });
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const state = async () => readState(store);
  const done = async (status = 200, extra = {}) => json(status, { ...manageView(await state(), BOARDS), ...extra });

  if (!c && method === 'GET') return json(200, { ...manageView(await state(), BOARDS), canManage: true, actor: who.role === 'admin' ? 'IOCF Administrator' : MLC.hostName });

  // status
  if (c === 'status' && method === 'PUT') {
    if (!STATUSES.some((s) => s.id === body.status)) return fail(400, 'invalid', 'Choose the auction status from the list.');
    await put('config', 'config', { status: body.status });
    await audit('auction_status', who, MLC.id, req, { status: body.status });
    return done();
  }

  // franchises
  if (c === 'franchises') {
    const s = await state();
    if (method === 'POST' || method === 'PUT') {
      const name = clean(body.name, 60);
      if (name.length < 3) return fail(400, 'invalid', 'Enter the franchise name (at least 3 characters).');
      if (!BOARDS.some((x) => x.slug === body.homeBoard)) return fail(400, 'invalid', 'Choose the franchise\'s home board.');
      const color = /^#[0-9a-fA-F]{6}$/.test(String(body.color ?? '')) ? body.color : null;
      const cur = method === 'PUT' ? s.franchises.find((x) => x.id === d) : null;
      if (method === 'PUT' && !cur) return fail(404, 'not_found', 'Franchise not found.');
      if (s.franchises.some((x) => x.id !== cur?.id && slugOf(x.name) === slugOf(name))) return fail(409, 'duplicate', 'There is already a franchise with that name.');
      if (!cur && s.franchises.length >= MLC.franchises) return fail(409, 'full', `${MLC.name} has ${MLC.franchises} franchises already.`);
      const id = cur?.id ?? (slugOf(name) || randomUUID());
      const hadSquad = cur && (s.signings.some((x) => x.franchiseId === id) || s.selections.some((x) => x.franchiseId === id));
      if (hadSquad && cur.homeBoard !== body.homeBoard) return fail(409, 'in_use', 'The home board cannot change once the franchise has signed players: remove its signings first.');
      await put(`franchise-${id}`, 'franchise', { id, name, homeBoard: body.homeBoard, color, order: cur?.order ?? s.franchises.length + 1 });
      await audit(cur ? 'auction_franchise_edited' : 'auction_franchise_added', who, id, req, { name });
      return done(cur ? 200 : 201);
    }
    if (method === 'DELETE' && d) {
      const cur = s.franchises.find((x) => x.id === d);
      if (!cur) return fail(404, 'not_found', 'Franchise not found.');
      if (s.signings.some((x) => x.franchiseId === d) || s.selections.some((x) => x.franchiseId === d)) return fail(409, 'in_use', 'This franchise has signed or selected players: remove them first.');
      await store.auctionDelete(`franchise-${d}`);
      await audit('auction_franchise_removed', who, d, req, { name: cur.name });
      return done();
    }
  }

  // players (auction profiles; approve / reject through `status`)
  if (c === 'players') {
    const s = await state();
    if (method === 'POST' || method === 'PUT') {
      const name = clean(body.name, 80);
      if (name.length < 2) return fail(400, 'invalid', 'Enter the player\'s name.');
      if (!BOARDS.some((x) => x.slug === body.board)) return fail(400, 'invalid', 'Choose the player\'s board.');
      if (body.role && !PLAYER_ROLES.includes(body.role)) return fail(400, 'invalid', 'Choose the role from the list.');
      const status = body.status ?? 'approved';
      if (!PLAYER_STATUSES.some((x) => x.id === status)) return fail(400, 'invalid', 'Choose the profile status from the list.');
      let basePrice = null;
      if (body.basePrice !== undefined && body.basePrice !== null && body.basePrice !== '') {
        basePrice = Number(body.basePrice);
        if (!Number.isInteger(basePrice) || basePrice < 0 || basePrice > 1_000_000) return fail(400, 'invalid', 'The base price must be a whole number of credits.');
      }
      const cur = method === 'PUT' ? s.players.find((x) => x.id === d) : null;
      if (method === 'PUT' && !cur) return fail(404, 'not_found', 'Player not found.');
      if (s.players.some((x) => x.id !== cur?.id && slugOf(x.name) === slugOf(name) && x.board === body.board)) return fail(409, 'duplicate', 'This player is already registered for that board.');
      const id = cur?.id ?? `${slugOf(name)}-${body.board}`;
      const inSquad = s.signings.some((x) => x.playerId === id) || s.selections.some((x) => x.playerId === id);
      if (inSquad && (status !== 'approved' || (cur && cur.board !== body.board))) return fail(409, 'in_use', 'This player is in a franchise squad: remove him from it before changing his board or rejecting his profile.');
      await put(`player-${id}`, 'player', { id, name, board: body.board, role: body.role || null, basePrice, notes: cleanLong(body.notes, 600), status });
      await audit(cur ? 'auction_player_edited' : 'auction_player_added', who, id, req, { name, status });
      return done(cur ? 200 : 201);
    }
    if (method === 'DELETE' && d) {
      const cur = s.players.find((x) => x.id === d);
      if (!cur) return fail(404, 'not_found', 'Player not found.');
      if (s.signings.some((x) => x.playerId === d) || s.selections.some((x) => x.playerId === d)) return fail(409, 'in_use', 'This player is in a franchise squad: remove him from it first.');
      await store.auctionDelete(`player-${d}`);
      await audit('auction_player_removed', who, d, req, { name: cur.name });
      return done();
    }
  }

  // pre-auction signings: one player per category per franchise
  if (c === 'signings') {
    const s = await state();
    if (method === 'PUT') {
      const franchise = s.franchises.find((x) => x.id === body.franchiseId);
      if (!franchise) return fail(400, 'invalid', 'Choose the franchise.');
      const player = s.players.find((x) => x.id === body.playerId);
      const problem = signingProblem(body.category, player, franchise);
      if (problem) return fail(400, 'invalid', problem);
      if (s.signings.some((x) => x.playerId === player.id && !(x.franchiseId === franchise.id && x.category === body.category))) return fail(409, 'in_use', `${player.name} is already signed by a franchise.`);
      if (s.selections.some((x) => x.playerId === player.id)) return fail(409, 'in_use', `${player.name} is already an auction selection.`);
      await put(`signing-${franchise.id}-${body.category}`, 'signing', { franchiseId: franchise.id, category: body.category, playerId: player.id });
      await audit('auction_signing_set', who, franchise.id, req, { category: body.category, player: player.name });
      return done();
    }
    if (method === 'DELETE' && d && e) {
      if (!SIGNINGS.some((x) => x.id === e)) return fail(400, 'invalid', 'Unknown signing category.');
      if (!(await store.auctionDelete(`signing-${d}-${e}`))) return fail(404, 'not_found', 'That signing does not exist.');
      await audit('auction_signing_removed', who, d, req, { category: e });
      return done();
    }
  }

  // auction selections and their winning bids
  if (c === 'selections') {
    const s = await state();
    if (method === 'POST' || method === 'PUT') {
      const price = Number(body.price);
      const cur = method === 'PUT' ? s.selections.find((x) => x.id === d) : null;
      if (method === 'PUT' && !cur) return fail(404, 'not_found', 'Selection not found.');
      const problem = selectionProblem(s, body.franchiseId, body.playerId, price, cur?.id ?? null);
      if (problem) return fail(400, 'invalid', problem);
      const id = cur?.id ?? randomUUID();
      await put(`selection-${id}`, 'selection', { id, franchiseId: body.franchiseId, playerId: body.playerId, price, at: cur?.at ?? t });
      await audit(cur ? 'auction_selection_edited' : 'auction_selection_added', who, body.franchiseId, req, { player: s.players.find((x) => x.id === body.playerId)?.name, price });
      return done(cur ? 200 : 201);
    }
    if (method === 'DELETE' && d) {
      if (!(await store.auctionDelete(`selection-${d}`))) return fail(404, 'not_found', 'Selection not found.');
      await audit('auction_selection_removed', who, d, req);
      return done();
    }
  }

  // announcements
  if (c === 'announcements') {
    const s = await state();
    if (method === 'POST' || method === 'PUT') {
      const title = clean(body.title, 120);
      const text = cleanLong(body.text, 2000);
      if (title.length < 3) return fail(400, 'invalid', 'Enter the announcement title (at least 3 characters).');
      if (!text) return fail(400, 'invalid', 'Enter the announcement text.');
      const cur = method === 'PUT' ? s.announcements.find((x) => x.id === d) : null;
      if (method === 'PUT' && !cur) return fail(404, 'not_found', 'Announcement not found.');
      const id = cur?.id ?? randomUUID();
      await put(`announcement-${id}`, 'announcement', { id, title, text, at: cur?.at ?? t });
      await audit(cur ? 'auction_announcement_edited' : 'auction_announcement_added', who, id, req, { title });
      return done(cur ? 200 : 201);
    }
    if (method === 'DELETE' && d) {
      if (!(await store.auctionDelete(`announcement-${d}`))) return fail(404, 'not_found', 'Announcement not found.');
      await audit('auction_announcement_removed', who, d, req);
      return done();
    }
  }

  return fail(404, 'not_found', 'Not found.');
}
