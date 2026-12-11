// IOCF 2.0 Board Credits: the ledger rules in one place. PURE CODE: no database, no clock, nothing from the live site. Nothing reads it yet, so the
// current (IOCF 1.0) credits are untouched. Used by the self-test now, and later by the credit ledger, the opening split, stadium and package
// payments, series settlement, fines, umpire fees, trades, league prizes and the freeze.
//
// A board has two accounts: AVAILABLE (play money: series, trades, fines, adjustments) and LOCKED (only for stadiums and franchise packages,
// and only the administrator deducts it). A balance is the sum of its ledger lines; a line can only be posted once (its reference is unique).

export const OPENING_LIMIT = 100_000; // a board starts 2.0 with at most this much available
export const OVERDRAFT_LIMIT = -50_000; // at or below this a board is frozen
export const STADIUM = { cost: 30_000, normalMax: 10, approvedMax: 15 };
export const TRADE = { min: 1_000, max: 200_000 };

const whole = (n) => Number.isInteger(n);

/** The opening split of a board's 1.0 closing balance: available up to 100,000, the rest locked. A negative balance starts negative, nothing locked. */
export function openingSplit(closing) {
  if (!whole(closing)) return { ok: false, problem: 'The closing balance must be a whole number.' };
  return { ok: true, available: Math.min(closing, OPENING_LIMIT), locked: Math.max(closing - OPENING_LIMIT, 0) };
}

/* ---------- the ledger ---------- */

/**
 * A ledger line: { board, account: 'available' | 'locked', amount (signed whole credits), kind, ref, at, by, note }.
 * Returns the problem as a sentence, or null.
 */
export function lineProblem(l) {
  if (!l || typeof l !== 'object') return 'A ledger line is missing.';
  if (!l.board) return 'A ledger line needs a board.';
  if (l.account !== 'available' && l.account !== 'locked') return 'A ledger line is for the available or the locked account.';
  if (!whole(l.amount) || l.amount === 0) return 'A ledger line needs a whole amount other than zero.';
  if (!l.kind || !l.ref) return 'A ledger line needs a kind and a reference.';
  if (l.account === 'locked' && !LOCKED_KINDS.includes(l.kind)) return 'Locked credits can only be used for stadiums and franchise packages (and the opening split).';
  return null;
}
/** What may be posted to the locked account: the opening split, stadiums and franchise packages, and the refund of a stadium. Nothing else. */
export const LOCKED_KINDS = ['opening', 'stadium', 'stadium_refund', 'franchise_package'];

const lineKey = (l) => `${l.ref}|${l.board}|${l.account}`;

/** Adds lines to a ledger. A line whose reference is already there for that board and account is NOT added again (so repeating an action never pays twice). */
export function post(ledger, newLines) {
  const have = new Set(ledger.map(lineKey));
  const added = [];
  const duplicates = [];
  for (const l of newLines) {
    const problem = lineProblem(l);
    if (problem) throw new Error(problem);
    if (have.has(lineKey(l))) duplicates.push(l);
    else {
      have.add(lineKey(l));
      added.push(l);
    }
  }
  return { ledger: [...ledger, ...added], added, duplicates };
}

/** A board's balances: { available, locked }. */
export function balanceOf(ledger, board) {
  const out = { available: 0, locked: 0 };
  for (const l of ledger) if (l.board === board) out[l.account] += l.amount;
  return out;
}

/** The two opening lines of a board (the locked line only when something is locked). */
export function openingLines(board, closing, { at = 0, by = 'admin' } = {}) {
  const s = openingSplit(closing);
  if (!s.ok) throw new Error(s.problem);
  const base = { board, kind: 'opening', ref: 'opening-2.0', at, by, note: `IOCF 2.0 opening: 1.0 closing ${closing}` };
  return [
    ...(s.available !== 0 ? [{ ...base, account: 'available', amount: s.available }] : []),
    ...(s.locked > 0 ? [{ ...base, account: 'locked', amount: s.locked }] : []),
  ];
}

/* ---------- paying a stadium or a franchise package ---------- */

/**
 * Locked credits first, then available credits for any remainder. Refused if available credits cannot cover the remainder (it never takes
 * available credits below zero).
 * Returns { ok: true, fromLocked, fromAvailable } or { ok: false, problem }.
 */
export function chargeLockedFirst({ locked, available, cost }) {
  if (!whole(cost) || cost <= 0) return { ok: false, problem: 'The cost must be a whole number of credits.' };
  const fromLocked = Math.min(Math.max(locked, 0), cost);
  const fromAvailable = cost - fromLocked;
  if (fromAvailable > 0 && available - fromAvailable < 0) {
    return { ok: false, problem: `Not enough credits: ${cost.toLocaleString('en-US')} is needed, and ${fromLocked.toLocaleString('en-US')} of it comes from locked credits, but only ${Math.max(available, 0).toLocaleString('en-US')} available credits are left for the other ${fromAvailable.toLocaleString('en-US')}.` };
  }
  return { ok: true, fromLocked, fromAvailable };
}

/** The ledger lines of a charge (negative amounts), one per account used. kind: 'stadium' | 'franchise_package'. */
export function chargeLines({ board, kind, ref, split, at = 0, by = 'admin', note = '' }) {
  return [
    ...(split.fromLocked > 0 ? [{ board, account: 'locked', amount: -split.fromLocked, kind, ref, at, by, note }] : []),
    ...(split.fromAvailable > 0 ? [{ board, account: 'available', amount: -split.fromAvailable, kind, ref, at, by, note }] : []),
  ];
}

/** The lines that undo a stadium charge (same split back). */
export const refundLines = (lines, { ref, at = 0, by = 'admin' }) => lines.map((l) => ({ ...l, amount: -l.amount, kind: 'stadium_refund', ref, at, by, note: `Refund of ${l.ref}` }));

/** The stadium limit: with `count` stadiums (built plus pending), the next one is 'normal' (1 to 10), 'approval' (11 to 15: explicit admin approval) or 'refused' (16+). */
export function stadiumStatus(count) {
  const next = count + 1;
  return next <= STADIUM.normalMax ? 'normal' : next <= STADIUM.approvedMax ? 'approval' : 'refused';
}

/* ---------- overdraft, freeze, series and trades ---------- */

/** { overdrawn, frozen }: below zero, and at or below the overdraft limit (no new series, trades, signings or requests). */
export const standing = (available) => ({ overdrawn: available < 0, frozen: available <= OVERDRAFT_LIMIT });

/** The most a board can lose in one series: the host loses the bet, an away board twice the bet (a home win doubles it). */
export const maxLoss = ({ bet, host }, slug) => (host === slug ? bet : bet * 2);

/** May a board join a series? Not frozen, and available credits minus the most it could lose on its unfinished series must stay above the limit. */
export function canJoinSeries({ available, exposure }) {
  if (standing(available).frozen) return { ok: false, problem: 'Your board is frozen: it is at or below the overdraft limit.' };
  if (available - exposure <= OVERDRAFT_LIMIT) return { ok: false, problem: 'You do not have enough credits to cover this series on top of your other unfinished series.' };
  return { ok: true };
}

/** A trade: within the trade range, and never taking the buyer's available credits below zero. */
export function canPayTrade({ available, price }) {
  if (!whole(price) || price < TRADE.min || price > TRADE.max) return { ok: false, problem: `A trade is between ${TRADE.min.toLocaleString('en-US')} and ${TRADE.max.toLocaleString('en-US')} credits.` };
  if (standing(available).frozen) return { ok: false, problem: 'Your board is frozen: it cannot trade.' };
  if (available - price < 0) return { ok: false, problem: 'The buyer does not have enough available credits.' };
  return { ok: true };
}

/**
 * The money of a finished series: the loser pays the winner the bet, doubled when the host wins; with several boards every loser pays the winner.
 * A drawn or unfinished series moves nothing. Returns [{ board, amount }] (the winner positive, the others negative).
 */
export function settlementMoves({ bet, host, winner, boards }) {
  if (!winner || winner === 'draw' || !boards.includes(winner)) return [];
  const stake = bet * (winner === host ? 2 : 1);
  const losers = boards.filter((b) => b !== winner);
  return [{ board: winner, amount: stake * losers.length }, ...losers.map((b) => ({ board: b, amount: -stake }))];
}

/* ---------- umpires ---------- */

/** The fee of one match, by match type. */
export const UMPIRE_FEES = {
  'club-series': 300, 'club-tournament': 600, 't10-series': 600, 't10-tournament': 1_200, 't20-series': 1_000, 't20-tournament': 2_000,
  'l4i-series': 1_200, 'test-series': 1_500, 'test-tournament': 3_000, 'odi-series': 1_800, 'odi-tournament': 3_000,
  '100-series': 1_000, '100-tournament': 2_000, 'franchise-league': 1_000, 'champions-league': 1_000,
};
export const UMPIRE_LIMITS = { monthly: 10_000, matchesPerDay: 2 };
export const SHORTFALL_LADDER = [5_000, 10_000, 15_000]; // per missing umpire: 1st, 2nd, 3rd and later consecutive month
export const NO_SHOW = { board: 10_000, feeMultiple: 2 };

/**
 * What an umpire earns (for his board) for one match: the fee, but at most 10,000 a month and at most 2 matches a day.
 * Returns { pay, reason }.
 */
export function umpireFee({ type, earnedThisMonth = 0, matchesToday = 0 }) {
  const fee = UMPIRE_FEES[type];
  if (fee === undefined) return { pay: 0, reason: 'Unknown match type.' };
  if (matchesToday >= UMPIRE_LIMITS.matchesPerDay) return { pay: 0, reason: 'At most 2 matches a day are paid.' };
  const room = Math.max(0, UMPIRE_LIMITS.monthly - earnedThisMonth);
  return { pay: Math.min(fee, room), reason: room < fee ? 'The monthly limit of 10,000 is reached.' : '' };
}

/** The fine for umpires missing in a month: per missing umpire 5,000, then 10,000, then 15,000 for the 1st, 2nd, 3rd and later consecutive month. */
export function shortfallFine({ missing, consecutiveMonths }) {
  if (!whole(missing) || missing <= 0 || !whole(consecutiveMonths) || consecutiveMonths < 1) return 0;
  return missing * SHORTFALL_LADDER[Math.min(consecutiveMonths, SHORTFALL_LADDER.length) - 1];
}
/** An umpire who does not turn up: the match fee is not paid, and the board pays 10,000 plus twice the fee. */
export const noShowPenalty = (fee) => NO_SHOW.board + NO_SHOW.feeMultiple * fee;

/* ---------- franchise league money ---------- */

/**
 * The league award fund divided over the published fixture, exactly: each match gets the fund ÷ matches rounded down to 100, and the remainder is
 * given as +100 to the last matches. Returns the amount of each match in order (the sum is always the fund).
 */
export function divideAwardFund(fund, matches) {
  if (!whole(fund) || fund <= 0 || fund % 100 !== 0 || !whole(matches) || matches < 1) return null;
  const base = Math.floor(fund / matches / 100) * 100;
  const extra = (fund - base * matches) / 100; // how many matches get +100 (always fewer than the number of matches)
  return Array.from({ length: matches }, (_, i) => base + (i >= matches - extra ? 100 : 0));
}
/** One match's amount split 50% Man of the Match, 25% Best Batsman, 25% Best Bowler. */
export const splitMatchAward = (amount) => ({ mom: amount / 2, bat: amount / 4, bowl: amount / 4 });

/** A team prize divided over the squad in whole credits; the captain gets any remainder. Returns { each, captain }. */
export function teamPrizeShares(total, squadSize) {
  if (!whole(total) || total < 0 || !whole(squadSize) || squadSize < 1) return null;
  const each = Math.floor(total / squadSize);
  return { each, captain: each + (total - each * squadSize) };
}
