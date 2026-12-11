// IOCF 2.0 umpire ranking PREVIEW: the umpire points, the credits each board earns from its umpires, and which boards would meet the monthly duty
// (at least 2 active umpires), worked out from the REAL match details recorded on the site (the umpire and the winner of each series match).
// Read-only: it writes nothing, and nothing counts. The public Umpire Rankings still show the IOCF 1.0 points from the sheet while 1.0 runs.
//
//   • A match counts when it has an umpire and a recorded result, in a series announced on the site (series still in the IOCF records, and
//     tournament and league matches, are not on the site yet, so they are not included).
//   • Points and credits come from umpirePoints.mjs / ledger.mjs (points by format, at most 2 matches a day, 10,000 credits a month).
import { shortfallFine } from '../../src/data/commandCenter/ledger.mjs';
import { rankUmpires, tally } from '../../src/data/commandCenter/umpirePoints.mjs';
import { isHiddenBoard } from '../../src/data/hiddenBoards.mjs';
import { formatId } from './councilPreview.mjs';

const TYPE = { TEST: 'test-series', L4I: 'l4i-series', ODI: 'odi-series', T20: 't20-series', 100: '100-series', T10: 't10-series', CLUB: 'club-series' };
const MIN_ACTIVE = 2;
const istMonth = (t) => new Date(t + 330 * 60 * 1000).toISOString().slice(0, 7);

/**
 * The completed, umpired matches of the series announced on the site.
 *   series        command_series rows
 *   matchDetails  { seriesId → { [matchNo]: { winner, umpire: { name, board } } } }
 * Returns [{ umpire, board, at, type, series, no }].
 */
export function hostedMatches({ series, matchDetails = {} }) {
  const out = [];
  for (const row of series) {
    if (row.status !== 'accepted') continue;
    const type = TYPE[formatId(row.format, row.club_format)];
    if (!type) continue;
    const dates = (row.dates ?? []).filter(Boolean);
    for (const [no, d] of Object.entries(matchDetails[row.id] ?? {})) {
      if (!d?.umpire?.name || !d?.winner || isHiddenBoard(d.umpire.board)) continue;
      const date = dates[Number(no) - 1] ?? dates[dates.length - 1] ?? null; // the final has no date of its own: the last one
      const at = date ? Date.parse(`${date}T06:00:00Z`) : row.result_at ?? null;
      if (at) out.push({ umpire: d.umpire.name, board: d.umpire.board, at, type, series: row.id, no: Number(no) });
    }
  }
  return out;
}

/**
 * The preview.
 *   hosted    from hostedMatches()
 *   umpires   the registered umpires: [{ id, boardId, name }]
 *   boards    [{ slug, name }]
 *   start     epoch ms: earlier matches are ignored
 *   month     'YYYY-MM' for the month view and the duty check
 * Returns { months, season: ranked rows, month: ranked rows, boards: [{ slug, name, registered, active, shortfall, fineIfFirstMonth, credits, points }], totals }.
 */
export function buildUmpireRanking({ hosted, umpires, boards, start, month }) {
  const mine = hosted.filter((h) => h.at >= start);
  const key = (board, name) => `${board}|${name}`;
  const byUmpire = new Map();
  for (const h of mine) {
    const k = key(h.board, h.umpire);
    if (!byUmpire.has(k)) byUmpire.set(k, { name: h.umpire, board: h.board, hosted: [] });
    byUmpire.get(k).hosted.push({ at: h.at, type: h.type });
  }
  const info = [...byUmpire.values()].map((u) => ({ ...u, t: tally(u.hosted) }));
  const nameOf = Object.fromEntries(boards.map((b) => [b.slug, b.name]));
  const row = (u, scope) => ({ id: key(u.board, u.name), name: u.name, board: u.board, boardName: nameOf[u.board] ?? u.board, ...scope });
  const season = rankUmpires(info.map((u) => row(u, { matches: u.t.matches, points: u.t.points, credits: u.t.credits })));
  const inMonth = rankUmpires(info.filter((u) => u.t.byMonth[month]).map((u) => row(u, u.t.byMonth[month])));
  const boardRows = boards.map((b) => {
    const mineB = info.filter((u) => u.board === b.slug);
    const active = mineB.filter((u) => (u.t.byMonth[month]?.matches ?? 0) >= 1).length;
    const shortfall = Math.max(0, MIN_ACTIVE - active);
    return {
      slug: b.slug,
      name: b.name,
      registered: umpires.filter((u) => u.boardId === b.slug).length,
      active,
      shortfall,
      fineIfFirstMonth: shortfallFine({ missing: shortfall, consecutiveMonths: 1 }),
      points: mineB.reduce((n, u) => n + (u.t.byMonth[month]?.points ?? 0), 0),
      credits: mineB.reduce((n, u) => n + (u.t.byMonth[month]?.credits ?? 0), 0),
    };
  });
  const months = [...new Set(mine.map((h) => istMonth(h.at)))].sort();
  return {
    months,
    season,
    month: inMonth,
    boards: boardRows,
    totals: { matches: mine.length, umpires: info.length, boardsShort: boardRows.filter((b) => b.shortfall > 0).length },
  };
}
