// Trophy cabinets of a board: one for series, one for major tournaments. Plain code with no imports from the site's stores, so the page and the
// self-test use the very same rules.
//
//   • Series cabinet: every finished series the board WON is one trophy (its name is the trophy's name). The earlier series come from the IOCF
//     records; the ones announced on the site come from the Command Center. A record that was also announced on the site is counted once (the
//     site's own entry counts, as everywhere else). A drawn series gives no trophy.
//   • Major tournament cabinet: a tournament won is a trophy; runners-up and Fair Play are shown beside it as medals. This is the same reading
//     as the "Tournament titles" fact of the board page, so the two numbers always agree.
import { DISMANTLED_LABEL, isHiddenBoard } from './hiddenBoards.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const names = (s) => String(s ?? '').split(/\s*[&,/]\s*/).map((t) => t.trim()).filter(Boolean);
const label = (b) => (!b?.name || isHiddenBoard(b.name) || (b.slug && isHiddenBoard(b.slug)) ? DISMANTLED_LABEL : b.was ? `${b.name} (then ${b.was})` : b.name);

/**
 * The series trophies of one board, newest first.
 *   slug     the board's slug
 *   records  the earlier series from the IOCF records, in the sheet's order (oldest first): { name, month, host: {name, slug, was?},
 *            opponents: [{name, slug, was?}], winner: {slug} | null, result, format }
 *   site     the series announced on the site, newest first: { key, name, host, opponents, winner (slug | null), drawn, format }
 *   nameOf   a board slug -> its name
 * Returns [{ id, name, format, against, score, month, source }].
 */
export function seriesTrophies({ slug, records = [], site = [], nameOf = (s) => s }) {
  const seen = new Set(site.map((s) => `${norm(s.name)}|${norm(nameOf(s.host))}`));
  const out = [];
  for (const s of site) {
    if (s.drawn || s.winner !== slug) continue;
    out.push({
      id: s.key ?? `site-${norm(s.name)}`,
      name: s.name,
      format: s.format ?? null,
      against: [s.host, ...(s.opponents ?? [])].filter((b) => b !== slug).map((b) => (isHiddenBoard(b) ? DISMANTLED_LABEL : nameOf(b))),
      score: null,
      month: null,
      source: 'site',
    });
  }
  for (const r of [...records].reverse()) {
    if (r.winner?.slug !== slug) continue;
    if (seen.has(`${norm(r.name)}|${norm(r.host?.name)}`)) continue;
    const m = /^(\d+)-(\d+)$/.exec(String(r.result ?? '').trim());
    const hostWon = r.host?.slug === slug;
    out.push({
      id: `rec-${norm(r.name)}-${norm(r.host?.name)}`,
      name: r.name,
      format: r.format ?? null,
      against: [r.host, ...(r.opponents ?? [])].filter((b) => b?.slug !== slug).map(label),
      // the sheet gives the score host-first; a trophy shows it from the winner's side
      score: m && (r.opponents ?? []).length === 1 ? (hostWon ? `${m[1]}-${m[2]}` : `${m[2]}-${m[1]}`) : null,
      month: r.month ?? null,
      source: 'record',
    });
  }
  return out;
}

/**
 * The major tournament cabinet of one board.
 *   boardName    the board's name as the tournament list writes it
 *   tournaments  [{ name, kind, champions, runnersUp, fairPlay }] (several boards may be joined with "&", "," or "/")
 * Returns { trophies: [{ tournament, kind }], medals: [{ tournament, kind, result: 'Runners-up' | 'Fair play' }] }.
 */
export function tournamentCabinet({ boardName, tournaments = [] }) {
  const has = (v) => names(v).includes(boardName);
  const trophies = [];
  const medals = [];
  for (const t of tournaments) {
    if (has(t.champions)) trophies.push({ tournament: t.name, kind: t.kind });
    if (has(t.runnersUp)) medals.push({ tournament: t.name, kind: t.kind, result: 'Runners-up' });
    if (has(t.fairPlay)) medals.push({ tournament: t.name, kind: t.kind, result: 'Fair play' });
  }
  return { trophies, medals };
}
