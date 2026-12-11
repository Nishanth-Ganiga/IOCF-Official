// Board history from the finished series: head-to-head between two boards, and a board's streaks and milestones. Plain code with no imports from
// the site's stores, so the pages and the self-test use the very same rules.
//
//   • The earlier series come from the IOCF records (oldest first); the series announced on the site follow them. A record that was also
//     announced on the site counts once (the site's own entry counts), as in the trophy cabinet and the rankings.
//   • A series with no winner is a draw. Scores are known only for the earlier records (the sheet's "2-1", host first).
//   • Head-to-head counts bilateral series only (two boards).
import { DISMANTLED_LABEL, isHiddenBoard } from './hiddenBoards.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const label = (b) => (!b?.name || isHiddenBoard(b.name) || (b.slug && isHiddenBoard(b.slug)) ? DISMANTLED_LABEL : b.was ? `${b.name} (then ${b.was})` : b.name);

/**
 * The finished series as plain events, oldest first.
 *   records  the earlier series, in the sheet's order: { name, month, host: {name, slug}, opponents: [{name, slug}], winner: {slug} | null, result, format }
 *   site     the series announced on the site, newest first: { key, name, host, opponents, winner (slug | null), drawn, format }
 *   nameOf   a board slug -> its name
 * Returns [{ id, name, month, format, boards: [slug], names: { slug: name }, winner: slug | null, bilateral, hostScore, otherScore, host, source }].
 */
export function seriesEvents({ records = [], site = [], nameOf = (s) => s }) {
  const seen = new Set(site.map((s) => `${norm(s.name)}|${norm(nameOf(s.host))}`));
  const out = [];
  for (const r of records) {
    if (seen.has(`${norm(r.name)}|${norm(r.host?.name)}`)) continue;
    const all = [r.host, ...(r.opponents ?? [])];
    const m = /^(\d+)-(\d+)$/.exec(String(r.result ?? '').trim());
    const bilateral = (r.opponents ?? []).length === 1;
    out.push({
      id: `rec-${norm(r.name)}-${norm(r.host?.name)}`,
      name: r.name,
      month: r.month ?? null,
      format: r.format ?? null,
      boards: all.map((b) => b?.slug).filter(Boolean),
      names: Object.fromEntries(all.filter((b) => b?.slug).map((b) => [b.slug, label(b)])),
      allNames: all.map(label),
      winner: r.winner?.slug ?? null,
      bilateral,
      hostScore: m && bilateral ? Number(m[1]) : null,
      otherScore: m && bilateral ? Number(m[2]) : null,
      host: r.host?.slug ?? null,
      source: 'record',
    });
  }
  for (const s of [...site].reverse()) {
    const all = [s.host, ...(s.opponents ?? [])];
    out.push({
      id: s.key ?? `site-${norm(s.name)}`,
      name: s.name,
      month: null,
      format: s.format ?? null,
      boards: all,
      names: Object.fromEntries(all.map((b) => [b, isHiddenBoard(b) ? DISMANTLED_LABEL : nameOf(b)])),
      allNames: all.map((b) => (isHiddenBoard(b) ? DISMANTLED_LABEL : nameOf(b))),
      winner: s.drawn ? null : s.winner ?? null,
      bilateral: (s.opponents ?? []).length === 1,
      hostScore: null,
      otherScore: null,
      host: s.host,
      source: 'site',
    });
  }
  return out;
}

/** The other board's name in a bilateral series, whichever side `slug` is on (works for a board with no slug, such as a dismantled one). */
const opponentName = (e, slug) => (e.host === slug ? e.allNames?.[1] : e.allNames?.[0]) ?? '';

/** What happened to a board in one series: 'win' | 'draw' | 'loss', or null when it did not play. */
export const outcomeFor = (e, slug) => (!e.boards.includes(slug) ? null : !e.winner ? 'draw' : e.winner === slug ? 'win' : 'loss');

/** The score of one board in a bilateral series, as "won-lost" from its own side, or null when not known. */
export function scoreFor(e, slug) {
  if (!e.bilateral || e.hostScore === null || !e.boards.includes(slug)) return null;
  return e.host === slug ? `${e.hostScore}-${e.otherScore}` : `${e.otherScore}-${e.hostScore}`;
}

/**
 * Every bilateral series two boards have played against each other.
 * Returns { played, aWins, bWins, draws, series: [{ id, name, month, format, winner: 'a' | 'b' | null, score (from a's side) | null, source }] } (newest first).
 */
export function headToHead(events, a, b) {
  const series = [];
  let aWins = 0;
  let bWins = 0;
  let draws = 0;
  for (const e of events) {
    if (!e.bilateral || !e.boards.includes(a) || !e.boards.includes(b) || a === b) continue;
    const winner = e.winner === a ? 'a' : e.winner === b ? 'b' : null;
    if (winner === 'a') aWins++;
    else if (winner === 'b') bWins++;
    else draws++;
    series.push({ id: e.id, name: e.name, month: e.month, format: e.format, winner, score: scoreFor(e, a), source: e.source });
  }
  return { played: series.length, aWins, bWins, draws, series: series.reverse() };
}

/**
 * A board's record and streaks.
 * Returns { played, won, drawn, lost, winRate (0 to 1, or null), whitewashWins, longestWinStreak, current: { type: 'win' | 'loss' | 'none', length },
 *           biggestWin: { name, score, against } | null }.
 */
export function milestonesOf(events, slug) {
  const mine = events.filter((e) => e.boards.includes(slug));
  let won = 0;
  let drawn = 0;
  let lost = 0;
  let whitewashWins = 0;
  let longest = 0;
  let run = 0;
  let biggest = null;
  for (const e of mine) {
    const o = outcomeFor(e, slug);
    if (o === 'win') {
      won++;
      run++;
      longest = Math.max(longest, run);
      if (e.bilateral && e.hostScore !== null) {
        const mineScore = e.host === slug ? e.hostScore : e.otherScore;
        const theirs = e.host === slug ? e.otherScore : e.hostScore;
        if (theirs === 0 && mineScore >= 2) whitewashWins++;
        const margin = mineScore - theirs;
        // the larger margin wins; on equal margins the side that conceded fewer matches (a 3-0 sweep beats a 4-1)
        if (!biggest || margin > biggest.margin || (margin === biggest.margin && theirs < biggest.theirs)) {
          biggest = { margin, theirs, name: e.name, score: `${mineScore}-${theirs}`, against: opponentName(e, slug) };
        }
      }
    } else {
      run = 0;
      if (o === 'draw') drawn++;
      else lost++;
    }
  }
  let current = { type: 'none', length: 0 };
  for (let i = mine.length - 1; i >= 0; i--) {
    const o = outcomeFor(mine[i], slug);
    if (o === 'draw') break;
    if (current.type === 'none') current = { type: o, length: 1 };
    else if (current.type === o) current.length++;
    else break;
  }
  return {
    played: mine.length,
    won,
    drawn,
    lost,
    winRate: mine.length ? won / mine.length : null,
    whitewashWins,
    longestWinStreak: longest,
    current,
    biggestWin: biggest ? { name: biggest.name, score: biggest.score, against: biggest.against } : null,
  };
}

/** Competition ranks (1, 2, 2, 4) from a list already ordered best first. */
function ranked(list, value) {
  let rank = 0;
  return list.map((x, i) => {
    if (i === 0 || value(x) !== value(list[i - 1])) rank = i + 1;
    return { rank, ...x };
  });
}

/**
 * The federation's records from the finished series: the boards at the top of each list, and the biggest wins.
 * A dismantled board never appears. `minPlayed` keeps a board with a handful of series off the win-rate list.
 * Returns { mostSeriesWon, mostSeriesPlayed, bestWinRate, longestWinRun, longestCurrentRun, mostWhitewashes, biggestWins, totalSeries }.
 */
export function recordsOf(events, { minPlayed = 10, top = 5, showWins = 10 } = {}) {
  const names = {};
  for (const e of events) for (const [slug, name] of Object.entries(e.names)) if (!isHiddenBoard(slug)) names[slug] = name;
  const rows = Object.keys(names).map((slug) => ({ slug, name: names[slug], ...milestonesOf(events, slug) }));
  const list = (items, value, sort) => ranked([...items].sort(sort), value).filter((x) => x.rank <= top).map((x) => ({ rank: x.rank, slug: x.slug, name: x.name, value: value(x), played: x.played }));
  const byName = (a, b) => a.name.localeCompare(b.name);
  const mostSeriesWon = list(rows.filter((r) => r.won > 0), (r) => r.won, (a, b) => b.won - a.won || byName(a, b));
  const mostSeriesPlayed = list(rows.filter((r) => r.played > 0), (r) => r.played, (a, b) => b.played - a.played || byName(a, b));
  const bestWinRate = list(rows.filter((r) => r.played >= minPlayed), (r) => Math.round(r.winRate * 1000) / 10, (a, b) => b.winRate - a.winRate || b.played - a.played || byName(a, b));
  const longestWinRun = list(rows.filter((r) => r.longestWinStreak > 0), (r) => r.longestWinStreak, (a, b) => b.longestWinStreak - a.longestWinStreak || byName(a, b));
  const longestCurrentRun = list(rows.filter((r) => r.current.type === 'win' && r.current.length > 0), (r) => r.current.length, (a, b) => b.current.length - a.current.length || byName(a, b));
  const mostWhitewashes = list(rows.filter((r) => r.whitewashWins > 0), (r) => r.whitewashWins, (a, b) => b.whitewashWins - a.whitewashWins || byName(a, b));

  const wins = [];
  for (const e of events) {
    if (!e.bilateral || e.hostScore === null || !e.winner || e.boards.some((b) => isHiddenBoard(b))) continue;
    const winnerIsHost = e.host === e.winner;
    const won = winnerIsHost ? e.hostScore : e.otherScore;
    const lost = winnerIsHost ? e.otherScore : e.hostScore;
    if (won <= lost) continue;
    wins.push({ name: e.name, month: e.month, format: e.format, score: `${won}-${lost}`, margin: won - lost, lost, winner: e.names[e.winner] ?? e.winner, loser: opponentName(e, e.winner) });
  }
  wins.sort((a, b) => b.margin - a.margin || a.lost - b.lost || a.name.localeCompare(b.name));
  const tied = ranked(wins, (w) => `${w.margin}/${w.lost}`).filter((w) => w.rank <= top);
  // many series can share one result (dozens ended 3-0): only the first `showWins` are listed, and the rest are counted
  const biggestWins = tied.slice(0, showWins).map(({ rank, name, month, format, score, winner, loser }) => ({ rank, name, month, format, score, winner, loser }));
  return { mostSeriesWon, mostSeriesPlayed, bestWinRate, longestWinRun, longestCurrentRun, mostWhitewashes, biggestWins, biggestWinsMore: tied.length - biggestWins.length, totalSeries: events.length };
}
