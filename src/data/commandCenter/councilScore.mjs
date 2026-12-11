// The IOCF 2.0 council score and the quarterly review. PURE CODE: no database, no clock, no site data. Nothing in the live site reads it yet, and
// nothing counts before a 2.0 start date is given to it, so IOCF 1.0 is unaffected. Used by the self-test now, and later by the admin screens.
//
//   monthScore    one board's score for one month: series + tournaments + awards + activity
//   quarterScore  the three months added (plus 20% of the previous quarter from the second review on)
//   proposeReview who goes up and who goes down: one swap at each border, only if the lower council's top board out-scored the upper council's
//                 bottom board (the promotion guard), and only for boards that completed at least 3 series
import { OPPONENT_FACTORS, scoreMultiSeries, scoreResultOnly, scoreSeries } from '../scoring.mjs';

/** Highest council first. A smaller index is a higher council. */
export const COUNCIL_ORDER = ['champions', 'established', 'challengers', 'origins'];

/** What a tournament finish is worth before the level multiplier; each match won adds 1 (also × the level). */
export const TOURNAMENT_STAGE_POINTS = { champions: 30, runnersUp: 20, semiFinal: 12, groupExit: 5 };
/** The level multiplier of each tournament (world cups ×1.5, continental ×1.0, smaller ×0.7). */
export const TOURNAMENT_LEVELS = {
  't20-world-cup': 1.5,
  'odi-world-cup': 1.5,
  'world-test-championship': 1.5,
  'champions-trophy': 1.5,
  'euro-cup': 1.0,
  'oceania-cup': 1.0,
  'asia-cup': 1.0,
  'associate-nations-cup': 1.0,
  'womens-global-league': 1.0,
  'origins-championship': 1.0,
  'emerging-talents-league': 0.7,
  'lone-warrior': 0.7,
};

export const RULES = {
  hostingPoints: 2, // a completed series hosted
  inactivityPenalty: -5, // fewer than 2 completed series in the month
  minMonthlySeries: 2,
  activityCap: 10, // activity is kept between −10 and +10
  awardsCap: 10, // awards are capped at 10 a month
  awardPoint: 0.5, // each Man of the Match / Best Batsman / Best Bowler
  trophyPoints: 2,
  carryOver: 0.2, // of the previous quarter, from the second review on
  minReviewSeries: 3, // completed series in the quarter to be able to move
};

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const IST_MS = 330 * 60 * 1000;
/** The India month (YYYY-MM) of an epoch-millisecond time. */
export const istMonth = (t) => new Date(t + IST_MS).toISOString().slice(0, 7);

/** How a board sees an opponent's council: 'higher', 'same' or 'lower' (an unknown council counts as the same). */
export function relationOf(mine, theirs) {
  const a = COUNCIL_ORDER.indexOf(mine);
  const b = COUNCIL_ORDER.indexOf(theirs);
  if (a < 0 || b < 0 || a === b) return 'same';
  return b < a ? 'higher' : 'lower';
}

/**
 * One board's points from one series, or null when the series does not count for it.
 *   series   { id, format, boards: [slug], host, lastMatchAt, winner: slug | null, drawn, runnerUp: slug | null,
 *              countsForNobody (forfeited / abandoned), matches: { [slug]: { won, lost, drawn } } | null }
 *   councilOf  slug -> council id ('champions' | 'established' | 'challengers' | 'origins') or undefined
 * Returns { score, outcome, lines, exact } where `exact` is false when the match results were not recorded (only the series result counts).
 */
export function seriesPointsFor(series, slug, councilOf) {
  if (!series.boards.includes(slug) || series.countsForNobody) return null;
  const others = series.boards.filter((b) => b !== slug);
  if (series.boards.length === 2) {
    const relation = relationOf(councilOf(slug), councilOf(others[0]));
    const outcome = series.drawn || !series.winner ? 'draw' : series.winner === slug ? 'win' : 'loss';
    const m = series.matches?.[slug];
    if (m) {
      const detailed = scoreSeries({ format: series.format, won: m.won, lost: m.lost, drawn: m.drawn ?? 0, relation });
      // the match results must agree with the series result; if they do not, only the series result is trusted
      if (detailed.ok && detailed.outcome === outcome) return { score: detailed.score, outcome, lines: detailed.lines, exact: true };
    }
    const r = scoreResultOnly({ format: series.format, outcome, relation });
    return r.ok ? { score: r.score, outcome, lines: r.lines, exact: false } : null;
  }
  const role = series.winner === slug ? 'winner' : series.runnerUp === slug ? 'runnerUp' : 'other';
  const factors = others.map((o) => OPPONENT_FACTORS[relationOf(councilOf(slug), councilOf(o))]);
  const won = series.matches?.[slug]?.won;
  const r = scoreMultiSeries({ format: series.format, role, matchesWon: won ?? null, factors });
  return r.ok ? { score: r.score, outcome: r.outcome, lines: r.lines, exact: won !== undefined } : null;
}

/** What one tournament entry earns: { stage, matchesWon, id } → points (the level of that tournament applies). */
export function tournamentPoints({ id, stage, matchesWon = 0 }) {
  const base = TOURNAMENT_STAGE_POINTS[stage];
  const level = TOURNAMENT_LEVELS[id];
  if (base === undefined || level === undefined) return 0;
  return round2((base + Math.max(0, matchesWon)) * level);
}

/**
 * One board's score for one India month.
 *   slug, month ('YYYY-MM'), start (epoch ms of the 2.0 start; before it nothing counts; null means 2.0 has not started)
 *   series        every finished series (any board; the ones this board played in that month are used)
 *   councilOf     slug -> council id
 *   tournaments   this board's entries { id, stage, matchesWon, month } (already entered by the admin)
 *   awards        { individual (Man of the Match, Best Batsman, Best Bowler won by its players), trophies } in that month
 * Returns { total, series, tournaments, awards, activity, seriesCount, hosted, lines }.
 */
export function monthScore({ slug, month, start, series = [], councilOf, tournaments = [], awards = {} }) {
  const empty = { total: 0, series: 0, tournaments: 0, awards: 0, activity: 0, seriesCount: 0, hosted: 0, lines: [] };
  if (start === null || start === undefined) return empty;
  const lines = [];
  let seriesTotal = 0;
  let seriesCount = 0;
  let hosted = 0;
  for (const s of series) {
    if (s.lastMatchAt < start || istMonth(s.lastMatchAt) !== month) continue;
    const p = seriesPointsFor(s, slug, councilOf);
    if (!p) continue;
    seriesCount++;
    seriesTotal += p.score;
    if (s.host === slug) hosted++;
    lines.push({ kind: 'series', id: s.id, score: p.score, outcome: p.outcome, exact: p.exact });
  }
  const tour = round2(tournaments.filter((t) => t.month === month).reduce((n, t) => n + tournamentPoints(t), 0));
  const awardPts = Math.min(RULES.awardsCap, (awards.individual ?? 0) * RULES.awardPoint + (awards.trophies ?? 0) * RULES.trophyPoints);
  const activityRaw = hosted * RULES.hostingPoints + (seriesCount < RULES.minMonthlySeries ? RULES.inactivityPenalty : 0);
  const activity = Math.max(-RULES.activityCap, Math.min(RULES.activityCap, activityRaw));
  return { total: round2(seriesTotal + tour + awardPts + activity), series: round2(seriesTotal), tournaments: tour, awards: round2(awardPts), activity, seriesCount, hosted, lines };
}

/**
 * The quarter's score: the three monthly scores added, plus 20% of the previous quarter's score (none at the first review).
 *   months    [{ total, seriesCount }]
 */
export function quarterScore(months, previous = null) {
  const sum = months.reduce((n, m) => n + m.total, 0);
  const series = months.reduce((n, m) => n + m.seriesCount, 0);
  return { score: round2(sum + (previous === null || previous === undefined ? 0 : previous * RULES.carryOver)), series };
}

/** A council's boards best first: by score, then by head-to-head (`h2h(a, b)` > 0 when a beat b more often), then by name. */
export function rankCouncil(boards, h2h) {
  return [...boards].sort((a, b) => b.score - a.score || (h2h ? h2h(b.slug, a.slug) - h2h(a.slug, b.slug) : 0) || a.slug.localeCompare(b.slug));
}

const BORDERS = [
  ['champions', 'established'],
  ['established', 'challengers'],
  ['challengers', 'origins'],
];

/**
 * The quarterly review: who goes up and who goes down.
 *   councils  { champions: [{ slug, score, series }], established: [...], challengers: [...], origins: [...] }
 *   h2h       optional (a, b) => number, for ties
 * At each border the bottom board of the upper council swaps with the top board of the lower council, but only when
 *   • both completed at least 3 series in the quarter (else the border is "skipped"), and
 *   • the lower council's top board scored MORE than the upper council's bottom board (else the border is "kept": the promotion guard).
 * All borders are worked out from the same scores, so a board moves at most once and the council sizes never change.
 * A promoted board enters the upper council at its lowest rank; a relegated board enters the lower council at its highest.
 * Returns { borders: [{ border, status: 'swap' | 'kept' | 'skipped', up, down, reason }], after: { council: [slug, best rank first] }, moved: [{ slug, from, to }] }.
 */
export function proposeReview({ councils, h2h, minSeries = RULES.minReviewSeries }) {
  const ranked = Object.fromEntries(COUNCIL_ORDER.map((c) => [c, rankCouncil(councils[c] ?? [], h2h)]));
  const borders = [];
  const arrivals = Object.fromEntries(COUNCIL_ORDER.map((c) => [c, { top: [], bottom: [] }]));
  const leaving = new Set();
  const moved = [];
  for (const [upper, lower] of BORDERS) {
    const down = ranked[upper][ranked[upper].length - 1];
    const up = ranked[lower][0];
    const border = `${upper}-${lower}`;
    if (!down || !up) {
      borders.push({ border, status: 'skipped', up: up?.slug ?? null, down: down?.slug ?? null, reason: 'A council has no boards to swap.' });
    } else if (leaving.has(down.slug) || leaving.has(up.slug)) {
      borders.push({ border, status: 'skipped', up: up.slug, down: down.slug, reason: 'A board moves at most once in a review.' });
    } else if (down.series < minSeries || up.series < minSeries) {
      const few = [down.series < minSeries ? down.slug : null, up.series < minSeries ? up.slug : null].filter(Boolean).join(' and ');
      borders.push({ border, status: 'skipped', up: up.slug, down: down.slug, reason: `${few} completed fewer than ${minSeries} series.` });
    } else if (!(up.score > down.score)) {
      borders.push({ border, status: 'kept', up: up.slug, down: down.slug, reason: `${up.slug} (${up.score}) did not score more than ${down.slug} (${down.score}).` });
    } else {
      borders.push({ border, status: 'swap', up: up.slug, down: down.slug, reason: '' });
      leaving.add(up.slug);
      leaving.add(down.slug);
      arrivals[upper].bottom.push(up.slug); // promoted: lowest rank of the upper council
      arrivals[lower].top.push(down.slug); // relegated: highest rank of the lower council
      moved.push({ slug: up.slug, from: lower, to: upper }, { slug: down.slug, from: upper, to: lower });
    }
  }
  const after = Object.fromEntries(COUNCIL_ORDER.map((c) => [c, [...arrivals[c].top, ...ranked[c].map((b) => b.slug).filter((s) => !leaving.has(s)), ...arrivals[c].bottom]]));
  return { borders, after, moved };
}
