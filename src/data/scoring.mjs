// IOCF 2.0 series scoring: the points a board earns from one finished series. Plain code with no imports, shared by the score calculator,
// the council score (later) and the self-test, so every screen gives the same number.
//
//   score = (positive points × format weight × F) + (negative points × format weight ÷ F)
//
//   positive: series win 10 · draw 5 each · every match won +1 · close loss +2 (lost by one match, series of 2 or more matches)
//             · whitewash win +5 (won every match, series of 2 or more) · dominant win +2 (series of 4 or more, the loser took one)
//   negative: being whitewashed −3
//   F (from the board's own side): opponent in a higher council 1.25 · same council 1.00 · lower council 0.80
//   A one-match series has no whitewash and no close-loss points. A forfeited or abandoned series is not scored at all.

/** Format weights; "100" is the 100-ball format. */
export const FORMAT_WEIGHTS = { TEST: 1.5, L4I: 1.5, ODI: 1.3, T20: 1.0, '100': 1.0, T10: 0.8, CLUB: 0.6 };
export const FORMAT_CHOICES = [
  { id: 'TEST', label: 'Test' },
  { id: 'L4I', label: 'Limited 4 Innings' },
  { id: 'ODI', label: 'ODI' },
  { id: 'T20', label: 'T20' },
  { id: '100', label: '100 balls' },
  { id: 'T10', label: 'T10' },
  { id: 'CLUB', label: 'Club (4 to 9 overs)' },
];
/** The opponent factor, from the board's own side. */
export const OPPONENT_FACTORS = { higher: 1.25, same: 1.0, lower: 0.8 };
export const OPPONENT_CHOICES = [
  { id: 'higher', label: 'A board in a higher council' },
  { id: 'same', label: 'A board in the same council' },
  { id: 'lower', label: 'A board in a lower council' },
];
/** The other side of the same series: if I face a higher council, my opponent faces a lower one. */
export const flipRelation = (relation) => (relation === 'higher' ? 'lower' : relation === 'lower' ? 'higher' : 'same');

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const whole = (n) => Number.isInteger(n) && n >= 0 && n <= 99;

/**
 * The points one board earns from a finished bilateral series.
 *   format    'TEST' | 'L4I' | 'ODI' | 'T20' | '100' | 'T10' | 'CLUB'
 *   won/lost  the matches this board won and lost
 *   drawn     matches that ended level (default 0)
 *   relation  the opponent's council compared with this board's: 'higher' | 'same' | 'lower'
 * Returns { ok: true, outcome: 'win' | 'draw' | 'loss', score, positive, negative, weight, factor, lines } or { ok: false, problem }.
 * `lines` explains every step in plain words.
 */
export function scoreSeries({ format, won, lost, drawn = 0, relation }) {
  const weight = FORMAT_WEIGHTS[String(format ?? '').toUpperCase()];
  const factor = OPPONENT_FACTORS[relation];
  if (weight === undefined) return { ok: false, problem: 'Choose the format.' };
  if (factor === undefined) return { ok: false, problem: "Choose the opponent's council." };
  if (!whole(won) || !whole(lost) || !whole(drawn)) return { ok: false, problem: 'Enter the matches won, lost and drawn as whole numbers.' };
  const matches = won + lost + drawn;
  if (matches < 1) return { ok: false, problem: 'A series has at least one match.' };

  const lines = [];
  let positive = 0;
  let negative = 0;
  const add = (points, why) => {
    positive += points;
    lines.push({ points, why });
  };
  const outcome = won > lost ? 'win' : won === lost ? 'draw' : 'loss';
  if (outcome === 'win') add(10, 'Series win');
  if (outcome === 'draw') add(5, 'Series drawn');
  if (won > 0) add(won, `${won} ${won === 1 ? 'match' : 'matches'} won (+1 each)`);
  if (outcome === 'win' && matches >= 2 && lost === 0 && drawn === 0) add(5, 'Whitewash win (won every match)');
  if (outcome === 'win' && matches >= 4 && lost === 1 && drawn === 0) add(2, 'Dominant win (lost only one match)');
  if (outcome === 'loss' && matches >= 2 && lost - won === 1) add(2, 'Close loss (lost by one match)');
  if (outcome === 'loss' && matches >= 2 && won === 0 && drawn === 0) {
    negative = -3;
    lines.push({ points: -3, why: 'Whitewashed (lost every match)' });
  }

  const score = round2(positive * weight * factor + (negative * weight) / factor);
  return { ok: true, outcome, score, positive, negative, weight, factor, matches, lines };
}

/** Both boards of one series at once: the first from the board's own side, the second from the opponent's. */
export function scoreBothSides({ format, won, lost, drawn = 0, relation }) {
  return { you: scoreSeries({ format, won, lost, drawn, relation }), opponent: scoreSeries({ format, won: lost, lost: won, drawn, relation: flipRelation(relation) }) };
}

/**
 * A series whose match results are not recorded: only the series result counts, (10 for a win, 5 for a draw, 0 for a loss) × weight × F.
 *   outcome  'win' | 'draw' | 'loss'
 */
export function scoreResultOnly({ format, outcome, relation }) {
  const weight = FORMAT_WEIGHTS[String(format ?? '').toUpperCase()];
  const factor = OPPONENT_FACTORS[relation];
  const base = { win: 10, draw: 5, loss: 0 }[outcome];
  if (weight === undefined) return { ok: false, problem: 'Choose the format.' };
  if (factor === undefined) return { ok: false, problem: "Choose the opponent's council." };
  if (base === undefined) return { ok: false, problem: 'The series result is missing.' };
  return { ok: true, outcome, score: round2(base * weight * factor), positive: base, negative: 0, weight, factor, matches: null, lines: base ? [{ points: base, why: outcome === 'win' ? 'Series win' : 'Series drawn' }] : [] };
}

/**
 * One board's points from a series of three or more boards: the series winner 10, the runner-up 5, +1 for every match won, all × the format
 * weight × the average of the opponent factors toward the other boards. No negative points.
 *   role         'winner' | 'runnerUp' | 'other'
 *   matchesWon   matches this board won, or null when the match results are not recorded
 *   factors      the opponent factor toward each other board (numbers)
 */
export function scoreMultiSeries({ format, role, matchesWon = null, factors }) {
  const weight = FORMAT_WEIGHTS[String(format ?? '').toUpperCase()];
  const base = { winner: 10, runnerUp: 5, other: 0 }[role];
  if (weight === undefined) return { ok: false, problem: 'Choose the format.' };
  if (base === undefined) return { ok: false, problem: 'The board\'s place in the series is missing.' };
  if (!Array.isArray(factors) || !factors.length || factors.some((f) => !(f > 0))) return { ok: false, problem: 'The opponents\' councils are missing.' };
  const factor = factors.reduce((a, b) => a + b, 0) / factors.length;
  const won = matchesWon === null ? 0 : matchesWon;
  const positive = base + won;
  const lines = [];
  if (base) lines.push({ points: base, why: role === 'winner' ? 'Series winner' : 'Series runner-up' });
  if (won) lines.push({ points: won, why: `${won} ${won === 1 ? 'match' : 'matches'} won (+1 each)` });
  return { ok: true, outcome: role === 'winner' ? 'win' : 'loss', score: round2(positive * weight * factor), positive, negative: 0, weight, factor: round2(factor), matches: null, lines };
}
