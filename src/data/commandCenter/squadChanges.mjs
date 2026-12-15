// Trade Window outcomes applied to the boards' squads. The IOCF sheet holds each board's player list; until the administrator edits the
// sheet, the site shows the squads with the Trade Window changes on top:
//   • a release the administrator approved removes the player from his board's squad
//   • a new player the administrator approved is added to his board's squad
//   • an accepted trade moves the player from the board that gave him up to the board that got him
// The changes are worked out from the stored Trade Window requests, in the order they were decided, so nothing is stored twice. Each change is
// idempotent: once the sheet already shows it (the player is already off, or already on, that board's list), it does nothing.
// Plain code, shared by the server (rosters, rankings, the public data) and the self-test.
import { playerKey } from './psp.mjs';

/** The squad changes of the stored Trade Window rows ({ kind: 'trade', data }), oldest decision first. */
export function squadEvents(rows) {
  const out = [];
  for (const r of rows ?? []) {
    if (r.kind !== 'trade') continue;
    const d = r.data;
    const at = d.decidedAt ?? d.createdAt ?? 0;
    if (d.type === 'release' && d.status === 'approved') out.push({ at, op: 'remove', board: d.board, name: d.playerName, key: d.playerKey ?? playerKey(d.playerName) });
    else if (d.type === 'sign' && d.status === 'approved') out.push({ at, op: 'add', board: d.board, name: d.playerName, key: playerKey(d.playerName) });
    else if ((d.type === 'from' || d.type === 'to') && d.status === 'accepted') out.push({ at, op: 'move', from: d.seller, to: d.buyer, name: d.playerName, key: d.playerKey ?? playerKey(d.playerName) });
  }
  return out.sort((a, b) => a.at - b.at);
}

const nextId = (players, board) => {
  const n = players.filter((p) => p.boardId === board).reduce((m, p) => Math.max(m, Number(/-(\d+)$/.exec(p.id)?.[1] ?? 0)), 0);
  return `${board}-${String(n + 1).padStart(2, '0')}`;
};

/** The dataset with the changes applied (a copy: the dataset itself is not touched). */
export function applySquadChanges(dataset, events) {
  if (!events?.length) return dataset;
  let players = (dataset.players ?? []).map((p) => ({ ...p }));
  const has = (board, key) => players.some((p) => p.boardId === board && playerKey(p.name) === key);
  for (const e of events) {
    if (e.op === 'remove') {
      players = players.filter((p) => !(p.boardId === e.board && playerKey(p.name) === e.key));
    } else if (e.op === 'add') {
      if (!has(e.board, e.key)) players.push({ id: nextId(players, e.board), boardId: e.board, name: e.name });
    } else if (e.op === 'move') {
      const src = players.find((p) => p.boardId === e.from && playerKey(p.name) === e.key);
      if (src) players = players.filter((p) => p !== src);
      if (!has(e.to, e.key)) players.push({ ...(src ?? { name: e.name }), id: nextId(players, e.to), boardId: e.to });
    }
  }
  return { ...dataset, players };
}
