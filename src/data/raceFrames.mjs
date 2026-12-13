// The data behind the animated features: the Wins Race (cumulative series won, or played, week by week) and the results ticker (the latest finished
// series as short sentences). Plain code with no site imports, so the pages and the self-test use the very same rules.
import { isHiddenBoard } from './hiddenBoards.mjs';

const DAY = 86_400_000;

/**
 * Cumulative counts per board at the end of every `stepDays` days, from the first dated series to the last.
 *   events   from seriesEvents() (only series with a date, `at`, are used)
 *   measure  'won' (series won) or 'played' (series played)
 * Returns { frames: [{ at, counts: { slug: n } }], names: { slug: name }, undated: number, max } (max = the largest count in the last frame).
 */
export function raceFrames(events, { measure = 'won', stepDays = 7 } = {}) {
  const dated = events.filter((e) => e.at);
  const undated = events.length - dated.length;
  if (!dated.length) return { frames: [], names: {}, undated, max: 0 };
  const names = {};
  const counted = dated
    .map((e) => {
      for (const s of e.boards) if (!isHiddenBoard(s)) names[s] = e.names[s] ?? s;
      const slugs = (measure === 'played' ? e.boards : e.winner ? [e.winner] : []).filter((s) => !isHiddenBoard(s));
      return { at: e.at, slugs };
    })
    .sort((a, b) => a.at - b.at);
  const start = counted[0].at;
  const end = counted[counted.length - 1].at;
  const times = [];
  for (let t = start; t < end; t += stepDays * DAY) times.push(t);
  times.push(end);
  const counts = {};
  const frames = [];
  let i = 0;
  for (const t of times) {
    while (i < counted.length && counted[i].at <= t) {
      for (const s of counted[i].slugs) counts[s] = (counts[s] ?? 0) + 1;
      i++;
    }
    frames.push({ at: t, counts: { ...counts } });
  }
  return { frames, names, undated, max: Math.max(0, ...Object.values(frames[frames.length - 1].counts)) };
}

/** The boards with the highest counts in a frame, best first (ties by name): [{ slug, name, count }]. */
export function topOf(frame, n, names) {
  return Object.entries(frame?.counts ?? {})
    .map(([slug, count]) => ({ slug, name: names[slug] ?? slug, count }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, n);
}

/** A short caption when the top places change between two frames, else null: "X takes the lead", "X moves into 2nd", "X moves into 3rd". */
export function captionFor(prev, cur, names) {
  if (!prev || !cur) return null;
  const p = topOf(prev, 3, names).map((x) => x.slug);
  const c = topOf(cur, 3, names);
  if (!c.length) return null;
  if (p[0] !== undefined && c[0].slug !== p[0]) return `${c[0].name} takes the lead`;
  if (p[0] === undefined) return `${c[0].name} is first on the board`;
  if (c[1] && c[1].slug !== p[1] && p.includes(c[1].slug)) return `${c[1].name} moves into 2nd`;
  if (c[2] && c[2].slug !== p[2] && p.includes(c[2].slug)) return `${c[2].name} moves into 3rd`;
  return null;
}

/**
 * The latest finished series as short sentences for the ticker, newest first (only series with a date).
 * Returns [{ id, text, detail, a, b }] where a and b are the board slugs (for a link to their head to head; b is null for a series of three or more boards).
 */
export function latestResults(events, n = 12) {
  return events
    .filter((e) => e.at)
    .sort((x, y) => y.at - x.at)
    .slice(0, n)
    .map((e) => {
      const detail = [e.format, e.name].filter(Boolean).join(' · ');
      if (!e.bilateral) {
        const w = e.winner ? e.names[e.winner] ?? e.winner : null;
        return { id: e.id, text: w ? `${w} won the ${e.name}` : `${e.name} (no winner recorded)`, detail: e.format ?? '', a: e.winner ?? e.boards[0] ?? null, b: null };
      }
      const [first, second] = e.allNames ?? [];
      const known = e.hostScore !== null;
      if (!e.winner) {
        return { id: e.id, text: known ? `${first} ${e.hostScore}–${e.otherScore} ${second} (drawn)` : `${first} drew with ${second}`, detail, a: e.boards[0] ?? null, b: e.boards[1] ?? null };
      }
      const hostWon = e.host === e.winner;
      const winnerName = hostWon ? first : second;
      const loserName = hostWon ? second : first;
      const w = hostWon ? e.hostScore : e.otherScore;
      const l = hostWon ? e.otherScore : e.hostScore;
      return { id: e.id, text: known ? `${winnerName} ${w}–${l} ${loserName}` : `${winnerName} beat ${loserName}`, detail, a: e.winner, b: e.boards.find((b) => b !== e.winner) ?? null };
    });
}
