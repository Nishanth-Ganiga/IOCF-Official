// IOCF 2.0 Trade Window (15–20 December 2026): the server side. Every rule and every permission is decided here.
//
//   Board : GET    /boards/:slug/trade                        the window, the board's players, its own and incoming requests
//           GET    /boards/:slug/trade/players/:board         a board's players and whether each can be asked for
//           POST   /boards/:slug/trade/sign { name, photo, thumb }              Sign New Player        → the administrator approves / rejects
//           POST   /boards/:slug/trade/from { board, player, credits }          Trade from Another Board → that board accepts / rejects
//           POST   /boards/:slug/trade/to { board, player, credits }            Trade to Another Board   → that board accepts / rejects
//           POST   /boards/:slug/trade/release { player }                       Release Player (before 19 December) → the administrator approves / rejects
//           POST   /boards/:slug/trade/:id/accept | reject { reason }           the board a trade was sent to
//           DELETE /boards/:slug/trade/:id                                       the requester withdraws a request that is still waiting
//   Admin : GET    /admin/trade                               every request of every board
//           GET    /admin/trade/:id/photo                     a new player's full picture
//           POST   /admin/trade/:id/approve | reject { reason }                 sign and release requests
//           DELETE /admin/trade/:id                                              remove a request (reset)
//
// Outside 15–20 December the boards are refused (the administrator never is). State: rows `trade-<id>` { kind: 'trade', data } in the
// command_auction table (auction.sql). Credits are recorded, not moved: the administrator enters them in the IOCF sheet.
import { randomUUID } from 'node:crypto';
import { MAX_PHOTO_CHARS, MAX_THUMB_CHARS, TRADE, creditsProblem, releaseNotice, releaseOpen, tradeNotice, tradeState } from '../../src/data/commandCenter/tradeWindow.mjs';
import { rosterOf } from './pspRoutes.mjs';

const photoKey = (id) => `tradephoto-${id}`;
const creditId = (id, side) => `trade-${id}-${side}`;

const clean = (v, max = 300) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const IMG = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
const rowKey = (id) => `trade-${id}`;

/** A request as the browser sees it (the full picture is fetched separately; the small one is included). */
export function tradeView(row, BOARDS) {
  const d = row.data;
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  return {
    id: d.id, type: d.type, status: d.status, board: d.board, boardName: nameOf(d.board),
    other: d.other ?? null, otherName: d.other ? nameOf(d.other) : null,
    playerKey: d.playerKey ?? null, playerName: d.playerName, playerBoard: d.playerBoard ?? null, playerBoardName: d.playerBoard ? nameOf(d.playerBoard) : null,
    buyer: d.buyer ?? null, buyerName: d.buyer ? nameOf(d.buyer) : null, seller: d.seller ?? null, sellerName: d.seller ? nameOf(d.seller) : null,
    credits: d.credits ?? null, thumb: d.thumb ?? null,
    createdAt: d.createdAt, createdBy: d.createdBy, decidedAt: d.decidedAt ?? null, decidedBy: d.decidedBy ?? null, reason: d.reason ?? null,
  };
}
const rowsOf = (all) => all.filter((r) => r.kind === 'trade');

/** Requests waiting for a board's answer (a badge on its dashboard). */
export async function tradeIncoming(store, slug) {
  try {
    return rowsOf(await store.auctionList()).filter((r) => (r.data.type === 'from' || r.data.type === 'to') && r.data.other === slug && r.data.status === 'pending').length;
  } catch {
    return 0;
  }
}
/** Requests waiting for the administrator (new players and releases). */
export async function tradeAdminWaiting(store) {
  try {
    return rowsOf(await store.auctionList()).filter((r) => (r.data.type === 'sign' || r.data.type === 'release') && r.data.status === 'pending').length;
  } catch {
    return 0;
  }
}

/** Why a player of `board` cannot be used in a new trade or release (or null): he is already in a request that is waiting or done. */
export function busyReason(rows, board, key, exceptId = null) {
  const hit = rows.find((r) => r.data.id !== exceptId && r.data.playerBoard === board && r.data.playerKey === key && ['pending', 'accepted', 'approved'].includes(r.data.status) && r.data.type !== 'sign');
  if (!hit) return null;
  const d = hit.data;
  return d.type === 'release' ? (d.status === 'approved' ? 'already released' : 'has a release request waiting') : d.status === 'accepted' ? 'already traded' : 'is in a trade request that is waiting';
}

export async function handleTrade({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn }) {
  const [a, b, c, d, e] = req.path;
  const method = req.method;
  const nameOf = (slug) => BOARDS.find((x) => x.slug === slug)?.name ?? slug;
  const t = now();
  const state = tradeState(t);

  // ---------------------------------------------------------------- the administrator
  if (a === 'admin' && b === 'trade') {
    if (who.role !== 'admin') return fail(403, 'forbidden', 'Administrator access is required.');
    const all = await store.auctionList();
    if (!c && method === 'GET') {
      const list = rowsOf(all).map((r) => tradeView(r, BOARDS)).sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
      return json(200, {
        window: { state, notice: tradeNotice(state), release: releaseNotice(t) },
        requests: list,
        counts: {
          signWaiting: list.filter((x) => x.type === 'sign' && x.status === 'pending').length,
          releaseWaiting: list.filter((x) => x.type === 'release' && x.status === 'pending').length,
          tradesWaiting: list.filter((x) => (x.type === 'from' || x.type === 'to') && x.status === 'pending').length,
          tradesDone: list.filter((x) => (x.type === 'from' || x.type === 'to') && x.status === 'accepted').length,
        },
      });
    }
    const row = c ? rowsOf(all).find((r) => r.data.id === c) : null;
    if (c && !row) return fail(404, 'not_found', 'Request not found.');
    if (c && d === 'photo' && method === 'GET') {
      if (row.data.type !== 'sign') return fail(404, 'not_found', 'This request has no picture.');
      // the full picture is kept in its own row (so the lists of requests stay small); an older request may still hold it inline
      const p = await store.auctionGet(photoKey(row.data.id)).catch(() => null);
      return json(200, { photo: p?.data?.photo ?? row.data.photo ?? null });
    }
    if (c && (d === 'approve' || d === 'reject') && method === 'POST') {
      if (row.data.type !== 'sign' && row.data.type !== 'release') return fail(400, 'invalid', 'A trade is accepted or rejected by the board it was sent to.');
      if (row.data.status !== 'pending') return fail(409, 'decided', 'This request has already been decided.');
      const reason = d === 'reject' ? clean(req.body?.reason, 300) || null : null;
      await store.auctionPut({ ...row, data: { ...row.data, status: d === 'approve' ? 'approved' : 'rejected', decidedAt: t, decidedBy: who.username, reason }, updated_at: t, updated_by: who.username });
      await audit(d === 'approve' ? 'trade_approved' : 'trade_rejected', who, row.data.id, req, { type: row.data.type, board: nameOf(row.data.board), player: row.data.playerName });
      return json(200, { ok: true });
    }
    if (c && !d && method === 'DELETE') {
      // an accepted trade moved credits: take them back (an adjustment not yet entered in the sheet is deleted; one already entered is reversed)
      if (row.data.status === 'accepted') {
        for (const side of ['buy', 'sell']) {
          const adj = (await store.creditsList().catch(() => [])).find((x) => x.id === creditId(row.data.id, side));
          if (!adj) continue;
          if (!adj.applied_at) await store.creditsDelete(adj.id);
          else await store.creditsInsert({ id: creditId(row.data.id, `${side}-reversal`), board: adj.board, amount: -adj.amount, reason: `Reversal: ${adj.reason}`.slice(0, 120), created_by: who.username, created_at: t });
        }
      }
      await store.auctionDelete(photoKey(row.data.id)).catch(() => undefined);
      await store.auctionDelete(row.key);
      await audit('trade_removed', who, row.data.id, req, { type: row.data.type, board: nameOf(row.data.board), player: row.data.playerName, status: row.data.status });
      return json(200, { ok: true });
    }
    return null;
  }

  // ---------------------------------------------------------------- a board
  if (a !== 'boards' || !b || c !== 'trade') return null;
  const board = BOARDS.find((x) => x.slug === b);
  if (!board) return fail(404, 'not_found', 'Board not found.');
  if (who.role !== 'admin' && who.board_slug !== board.slug) return fail(403, 'forbidden', 'You do not have access to this board.');
  if (who.role !== 'admin' && !(await moduleOn(board.slug))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
  const admin = who.role === 'admin';
  const canEdit = admin || state === 'open';
  const closed = () => fail(403, 'trade_closed', tradeNotice(state));
  const all = await store.auctionList();
  const rows = rowsOf(all);
  const dataset = async () => rosterOf(await loadDataset(), board.slug).players;

  if (!d && method === 'GET') {
    const mine = rows.filter((r) => r.data.board === board.slug || ((r.data.type === 'from' || r.data.type === 'to') && r.data.other === board.slug)).map((r) => tradeView(r, BOARDS)).sort((x, y) => (y.createdAt ?? 0) - (x.createdAt ?? 0));
    return json(200, {
      window: { state, notice: tradeNotice(state), release: { open: admin || releaseOpen(t), notice: releaseNotice(t) } },
      canEdit,
      roster: (await dataset()).map((p) => ({ key: p.key, name: p.name, reason: busyReason(rows, board.slug, p.key) })),
      boards: BOARDS.filter((x) => x.slug !== board.slug).map((x) => ({ slug: x.slug, name: x.name })).sort((x, y) => x.name.localeCompare(y.name)),
      // players released by any board (approved by the administrator): every board sees them, so it can sign them
      released: rows
        .filter((r) => r.data.type === 'release' && r.data.status === 'approved')
        .map((r) => ({ id: r.data.id, playerName: r.data.playerName, board: r.data.board, boardName: nameOf(r.data.board), releasedAt: r.data.decidedAt }))
        .sort((x, y) => (y.releasedAt ?? 0) - (x.releasedAt ?? 0)),
      requests: mine,
      incoming: mine.filter((x) => (x.type === 'from' || x.type === 'to') && x.other === board.slug && x.status === 'pending').length,
      limits: { min: TRADE.minCredits, max: TRADE.maxCredits },
    });
  }

  if (d === 'players' && e && method === 'GET') {
    if (e === board.slug || !BOARDS.some((x) => x.slug === e)) return fail(400, 'invalid', 'Choose another board.');
    const roster = rosterOf(await loadDataset(), e).players;
    return json(200, { board: e, players: roster.map((p) => ({ key: p.key, name: p.name, reason: busyReason(rows, e, p.key) })) });
  }

  const save = async (data) => {
    const id = randomUUID();
    await store.auctionPut({ key: rowKey(id), kind: 'trade', data: { id, board: board.slug, status: 'pending', createdAt: t, createdBy: who.username, ...data }, updated_at: t, updated_by: who.username });
    return id;
  };
  const byAdmin = admin ? { byAdministrator: true } : {};

  if (method === 'POST' && d === 'sign' && !e) {
    if (!canEdit) return closed();
    const name = clean(req.body?.name, 60);
    if (name.length < 2) return fail(400, 'invalid', 'Enter the new player\'s name.');
    const photo = String(req.body?.photo ?? '');
    const thumb = String(req.body?.thumb ?? '');
    if (!IMG.test(photo)) return fail(400, 'invalid', 'Upload the player\'s picture in your board jersey (a PNG, JPEG or WebP image).');
    if (photo.length > MAX_PHOTO_CHARS) return fail(400, 'invalid', 'The picture is too large: choose a smaller image.');
    if (!IMG.test(thumb) || thumb.length > MAX_THUMB_CHARS) return fail(400, 'invalid', 'The picture could not be prepared. Please choose it again.');
    if (rows.some((r) => r.data.type === 'sign' && r.data.board === board.slug && norm(r.data.playerName) === norm(name) && ['pending', 'approved'].includes(r.data.status))) return fail(409, 'duplicate', `${name} has already been sent for approval.`);
    const id = await save({ type: 'sign', playerName: name, thumb });
    await store.auctionPut({ key: photoKey(id), kind: 'trade-photo', data: { id, photo }, updated_at: t, updated_by: who.username });
    await audit('trade_requested', who, id, req, { type: 'sign', player: name, board: board.name, ...byAdmin });
    return json(201, { ok: true });
  }

  if (method === 'POST' && (d === 'from' || d === 'to') && !e) {
    if (!canEdit) return closed();
    const other = String(req.body?.board ?? '');
    const key = String(req.body?.player ?? '');
    const credits = Number(req.body?.credits);
    if (other === board.slug || !BOARDS.some((x) => x.slug === other)) return fail(400, 'invalid', 'Choose another board.');
    const playerBoard = d === 'from' ? other : board.slug;
    const player = rosterOf(await loadDataset(), playerBoard).players.find((p) => p.key === key);
    if (!player) return fail(400, 'invalid', `Choose one of ${nameOf(playerBoard)}'s registered players.`);
    const cp = creditsProblem(credits);
    if (cp) return fail(400, 'invalid', cp);
    const why = busyReason(rows, playerBoard, key);
    if (why) return fail(400, 'unavailable', `${player.name} cannot be used: he ${why}.`);
    const id = await save({ type: d, other, playerKey: key, playerName: player.name, playerBoard, buyer: d === 'from' ? board.slug : other, seller: d === 'from' ? other : board.slug, credits });
    await audit('trade_requested', who, id, req, { type: d, from: board.name, to: nameOf(other), player: player.name, credits, ...byAdmin });
    return json(201, { ok: true });
  }

  if (method === 'POST' && d === 'release' && !e) {
    if (!canEdit) return closed();
    if (!admin && !releaseOpen(t)) return fail(403, 'release_closed', releaseNotice(t));
    const key = String(req.body?.player ?? '');
    const player = (await dataset()).find((p) => p.key === key);
    if (!player) return fail(400, 'invalid', 'Choose one of your registered players.');
    const why = busyReason(rows, board.slug, key);
    if (why) return fail(400, 'unavailable', `${player.name} cannot be released: he ${why}.`);
    const id = await save({ type: 'release', playerKey: key, playerName: player.name, playerBoard: board.slug });
    await audit('trade_requested', who, id, req, { type: 'release', player: player.name, board: board.name, ...byAdmin });
    return json(201, { ok: true });
  }

  // answering / withdrawing a request
  if (d && (e === 'accept' || e === 'reject') && method === 'POST') {
    const row = rows.find((r) => r.data.id === d);
    if (!row || (row.data.type !== 'from' && row.data.type !== 'to') || row.data.other !== board.slug) return fail(404, 'not_found', 'Request not found.');
    if (!canEdit) return closed();
    if (row.data.status !== 'pending') return fail(409, 'decided', 'This request has already been answered.');
    const reason = e === 'reject' ? clean(req.body?.reason, 300) || null : null;
    await store.auctionPut({ ...row, data: { ...row.data, status: e === 'accept' ? 'accepted' : 'rejected', decidedAt: t, decidedBy: who.username, reason }, updated_at: t, updated_by: who.username });
    // an accepted trade moves the trade credits: the buying board is charged, the selling board is paid (pending adjustments until the administrator enters them in the sheet)
    if (e === 'accept') {
      const have = new Set((await store.creditsList().catch(() => [])).map((x) => x.id));
      const text = `Trade Window: ${row.data.playerName} from ${nameOf(row.data.seller)} to ${nameOf(row.data.buyer)}`;
      for (const [side, boardSlug, amount, how] of [['buy', row.data.buyer, -row.data.credits, 'bought'], ['sell', row.data.seller, row.data.credits, 'sold']]) {
        if (!have.has(creditId(row.data.id, side))) await store.creditsInsert({ id: creditId(row.data.id, side), board: boardSlug, amount, reason: `${how === 'bought' ? 'Bought' : 'Sold'}: ${text}`.slice(0, 120), created_by: who.username, created_at: t });
      }
    }
    await audit(e === 'accept' ? 'trade_accepted' : 'trade_rejected', who, row.data.id, req, { player: row.data.playerName, from: nameOf(row.data.board), to: board.name, credits: row.data.credits, ...byAdmin });
    return json(200, { ok: true });
  }
  if (d && !e && method === 'DELETE') {
    const row = rows.find((r) => r.data.id === d && r.data.board === board.slug);
    if (!row) return fail(404, 'not_found', 'Request not found.');
    if (row.data.status !== 'pending') return fail(409, 'decided', 'Only a request that is still waiting can be withdrawn.');
    await store.auctionPut({ ...row, data: { ...row.data, status: 'cancelled', decidedAt: t, decidedBy: who.username }, updated_at: t, updated_by: who.username });
    await audit('trade_cancelled', who, row.data.id, req, { type: row.data.type, player: row.data.playerName });
    return json(200, { ok: true });
  }
  return fail(404, 'not_found', 'Not found.');
}
