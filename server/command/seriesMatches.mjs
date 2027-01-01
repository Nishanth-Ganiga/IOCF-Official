// Match details of an announced series, entered by the IOCF administrator on the website (they used to be typed into the sheet's
// "Series Squads & Matches Details" page): for every match the Winner, Umpire, Man of the Match, Best Batsman and Best Bowler.
//
//   GET /admin/series/:id/matches   the matches, what is saved, and the dropdown choices (umpires; the players of the boards in each match)
//   PUT /admin/series/:id/matches   { matches: [{ no, winner, umpire, mom, bat, bowl }] } — saved for the whole series at once
//                                   (`winner` is one of the two teams of the match, or 'draw' for a drawn / no-result match)
//
// The choices are checked here: an umpire must be an IOCF umpire; Man of the Match, Best Batsman and Best Bowler must be players of the
// boards playing that match (the squad that board announced for the series if it announced one, otherwise its registered players). The
// final of a tri/quadrilateral series has no fixed teams yet, so any board of the series will do. State: row `smatch-<series id>` in
// command_auction (kind 'series-match'), no new SQL.
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { rosterOf } from './pspRoutes.mjs';

export const smKey = (id) => `smatch-${id}`;
const pk = (board, key) => `${board}|${key}`;

/** The players that can be chosen for one board in this series: its announced squad, or else its registered players. */
function choicesFor(series, dataset, slug) {
  const squad = series.squads?.[slug] ?? [];
  const roster = rosterOf(dataset, slug).players;
  if (squad.length) {
    const names = new Map(roster.map((p) => [p.key, p.name]));
    return { source: 'squad', players: squad.map((p) => ({ key: p.key, name: names.get(p.key) ?? p.name })) };
  }
  return { source: 'roster', players: roster.map((p) => ({ key: p.key, name: p.name })) };
}

export async function handleSeriesMatches({ req, series, store, BOARDS, loadDataset, json, fail, audit, now, who }) {
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  const dataset = await loadDataset();
  const slugs = [series.host, ...series.opponents];
  const fixtures = buildFixtures(series.series_type, slugs, series.matches, series.final_teams).map((f) => ({ no: f.no, final: f.final, teams: f.teams, date: f.final ? null : (series.dates?.[f.no - 1] ?? null) }));
  const umpires = (dataset.umpires ?? []).map((u) => ({ name: u.name, board: u.boardId, boardName: nameOf(u.boardId) })).sort((a, b) => a.name.localeCompare(b.name));
  const byBoard = Object.fromEntries(slugs.map((s) => [s, choicesFor(series, dataset, s)]));
  const row = (await store.auctionList()).find((r) => r.key === smKey(series.id)) ?? null;
  const saved = row?.data.matches ?? {};

  if (req.method === 'GET') {
    return json(200, {
      series: { id: series.id, name: series.name, type: series.series_type, boards: slugs.map((s) => ({ slug: s, name: nameOf(s), source: byBoard[s].source })) },
      fixtures: fixtures.map((f) => ({ no: f.no, final: f.final, date: f.date, teams: f.teams ? f.teams.map((s) => ({ slug: s, name: nameOf(s) })) : null })),
      umpires,
      players: Object.fromEntries(slugs.map((s) => [s, byBoard[s].players])),
      details: saved,
    });
  }

  // PUT: validate every row, then save the whole series
  const list = Array.isArray(req.body?.matches) ? req.body.matches : null;
  if (!list) return fail(400, 'invalid', 'Send the details of the matches.');
  const out = {};
  for (const m of list) {
    const f = fixtures.find((x) => x.no === Number(m?.no));
    if (!f) return fail(400, 'invalid', `Match ${m?.no} is not part of this series.`);
    const boards = f.teams ?? slugs; // the final has no fixed teams yet
    const entry = {};
    if (m.winner) {
      if (m.winner === 'draw') entry.winner = { draw: true, name: 'Drawn / no result' };
      else if (boards.includes(m.winner)) entry.winner = { board: m.winner, name: nameOf(m.winner) };
      else return fail(400, 'invalid', `Match ${f.no}: the winner must be ${f.teams ? f.teams.map(nameOf).join(' or ') : 'a board of this series'}, or drawn.`);
    }
    if (m.umpire) {
      const u = umpires.find((x) => x.name === m.umpire);
      if (!u) return fail(400, 'invalid', `Match ${f.no}: ${m.umpire} is not an IOCF umpire.`);
      entry.umpire = { name: u.name, board: u.board };
    }
    for (const [field, label] of [['mom', 'Man of the Match'], ['bat', 'Best Batsman'], ['bowl', 'Best Bowler']]) {
      if (!m[field]) continue;
      const [b, key] = String(m[field]).split('|');
      const p = boards.includes(b) ? byBoard[b].players.find((x) => x.key === key) : null;
      if (!p) return fail(400, 'invalid', `Match ${f.no}: the ${label} must be a player of ${f.teams ? f.teams.map(nameOf).join(' or ') : 'a board in this series'}.`);
      entry[field] = { key: p.key, name: p.name, board: b };
    }
    if (Object.keys(entry).length) out[f.no] = entry;
  }
  const t = now();
  await store.auctionPut({ key: smKey(series.id), kind: 'series-match', data: { seriesId: series.id, matches: out }, updated_at: t, updated_by: who.username });
  await audit('series_match_details', who, series.id, req, { name: series.name, matches: Object.keys(out).length });
  return json(200, { details: out });
}
