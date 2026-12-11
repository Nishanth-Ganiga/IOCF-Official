// IOCF 2.0 umpire points: what a hosted match is worth for the umpire rankings, and how a month's matches add up. PURE CODE: nothing live reads it yet.
//
//   • Points per match follow the format, as in IOCF 1.0 (Club 20, T10 40, T20 and 100 balls 60, Limited 4 Innings 60, Test 80, ODI 100).
//     A tournament match is worth the same as a series match of that format. A franchise league match (every league runs in a package format,
//     T20 for MLC and EEL) is worth 60, and so is the Champions League.
//   • Points are NOT limited by the 10,000-credit monthly cap on fees (that cap is about money). They follow the same "at most 2 matches a day"
//     limit as fees, so one umpire cannot pile up points with many matches on a single day.
//   • Umpire points start from zero in 2.0: the 1.0 points stay in the archive.
import { UMPIRE_FEES, UMPIRE_LIMITS, umpireFee } from './ledger.mjs';

export const UMPIRE_POINTS = {
  'club-series': 20,
  'club-tournament': 20,
  't10-series': 40,
  't10-tournament': 40,
  't20-series': 60,
  't20-tournament': 60,
  '100-series': 60,
  '100-tournament': 60,
  'l4i-series': 60,
  'test-series': 80,
  'test-tournament': 80,
  'odi-series': 100,
  'odi-tournament': 100,
  'franchise-league': 60,
  'champions-league': 60,
};

/** The points of one hosted match. `matchesToday` is how many matches the umpire already hosted that day. Returns { points, reason }. */
export function matchPoints({ type, matchesToday = 0 }) {
  const pts = UMPIRE_POINTS[type];
  if (pts === undefined) return { points: 0, reason: 'Unknown match type.' };
  if (matchesToday >= UMPIRE_LIMITS.matchesPerDay) return { points: 0, reason: 'At most 2 matches a day count.' };
  return { points: pts, reason: '' };
}

const istDay = (t) => new Date(t + 330 * 60 * 1000).toISOString().slice(0, 10);

/**
 * One umpire's tally from the matches he hosted (completed matches only, any order).
 *   hosted  [{ at (epoch ms), type }]
 * Returns { matches, points, credits, byMonth: { 'YYYY-MM': { matches, points, credits } } }. `credits` is what his board earns from him (fees, with the
 * monthly cap and the daily limit); `matches` counts every hosted match, paid or not.
 */
export function tally(hosted) {
  const sorted = [...hosted].sort((a, b) => a.at - b.at);
  const perDay = {};
  const earned = {};
  const out = { matches: 0, points: 0, credits: 0, byMonth: {} };
  for (const m of sorted) {
    const day = istDay(m.at);
    const month = day.slice(0, 7);
    const today = perDay[day] ?? 0;
    const pts = matchPoints({ type: m.type, matchesToday: today });
    const fee = umpireFee({ type: m.type, earnedThisMonth: earned[month] ?? 0, matchesToday: today });
    perDay[day] = today + 1;
    earned[month] = (earned[month] ?? 0) + fee.pay;
    const row = (out.byMonth[month] ??= { matches: 0, points: 0, credits: 0 });
    row.matches++;
    row.points += pts.points;
    row.credits += fee.pay;
    out.matches++;
    out.points += pts.points;
    out.credits += fee.pay;
  }
  return out;
}

/**
 * The umpire ranking: most points first; ties go to the umpire who hosted more matches, then to the name. Equal umpires share a rank (1, 2, 2, 4).
 *   rows  [{ id, name, board, matches, points, credits }]
 */
export function rankUmpires(rows) {
  const sorted = [...rows].sort((a, b) => b.points - a.points || b.matches - a.matches || a.name.localeCompare(b.name));
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (i === 0 || r.points !== prev.points || r.matches !== prev.matches) rank = i + 1;
    return { ...r, rank };
  });
}

/** Every match type has both a fee and points (a guard against adding one without the other). */
export const missingPoints = () => Object.keys(UMPIRE_FEES).filter((k) => UMPIRE_POINTS[k] === undefined);
