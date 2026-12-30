// Auction Results for the franchise leagues (Major League Cricket 2027, Emirates Elite League 2027: the same format). Plain code with no imports,
// shared by the server, the browser and the self-test.
//
//   8 teams · 15 to 18 players each (the team's wish): Captain, Direct Signing and Marquee Player before the auction, then 12 to 15 players bought at the auction.
//   Each team has an auction purse of 70,500 credits (97,500 recruitment purse - 27,000 for the three pre-auction signings), so 564,000 for the 8 teams.
//   The lowest price of a player at the auction is 100 credits.
//   Every sale is entered by the host board (or the administrator) and counts only when the administrator approves it.
//   The credits of every signing and sale go to the board of the PLAYER, as IOCF 2.0 credits (not IOCF 1.0).

export const RESULT_RULES = {
  squadSize: 15, // the smallest squad
  squadMax: 18, // the largest squad (a team may buy up to 3 extra players)
  auctionPicks: 12, // the fewest auction players (a team is complete with these)
  auctionMax: 15, // the most auction players
  auctionPurse: 70500,
  basePrice: 100,
  preAuction: { captain: 12000, direct: 10000, marquee: 5000 },
  // taken from the host board's IOCF 1.0 credits when the administrator approves the league's package (those credits are the ones that become locked-in credits in 2.0)
  packageDeduction: 100000,
};
// Major League Cricket 2027 only: once player registration is completed each team may sign TWO more players directly from the registered players
// (any board). Each signing pays the player's board 5,000 (IOCF 2.0 credits). They are extra to the 12 auction players, count in the squad (at most 18),
// need no board's answer, and the 5,000 is DEDUCTED from the team's auction purse (70,500).
export const EXTRA_SIGNING = { league: 'mlc-2027', perTeam: 2, credits: 5000 };
/**
 * Whether the extra direct signings are open at time `t`: from the day after player registration closes (1 Jan 2027, India time) until the day before
 * the auction date the administrator sets (without a date they stay open). Returns { open, state: 'before' | 'open' | 'ended', notice }.
 */
export function extraWindow(regState, auctionDate, t) {
  if (regState !== 'closed') return { open: false, state: 'before', notice: 'Extra direct signings open when player registration is completed (1 January 2027, India time).' };
  const day = new Date(t + 330 * 60 * 1000).toISOString().slice(0, 10);
  if (auctionDate && day >= auctionDate) return { open: false, state: 'ended', notice: `Extra direct signings ended before the auction date (${auctionDate}). Only the IOCF administrator can change them now.` };
  return { open: true, state: 'open', notice: auctionDate ? `Open until the day before the auction (${auctionDate}).` : null };
}
export const PRE_AUCTION_TOTAL = RESULT_RULES.preAuction.captain + RESULT_RULES.preAuction.direct + RESULT_RULES.preAuction.marquee; // 27,000
export const SALE_STATUSES = ['pending', 'approved', 'rejected'];

const sum = (list) => list.reduce((n, x) => n + x, 0);

/**
 * Why a sale cannot be entered (or null).
 *   team    : { slot, name }
 *   sales   : every sale of the league that is pending or approved: [{ slot, playerKey, playerBoard, price, status }]
 *   player  : { key, board }   the player being sold
 *   price   : whole credits
 *   placed  : Set of "board/key" of players already placed (Captain, Marquee, Direct Signing)
 *   pool    : Set of "board/key" of the players registered for this league (lists the boards sent)
 */
export function saleProblem({ team, sales, player, price, placed, pool, extras = 0 }) {
  if (!team) return 'Choose the team.';
  if (!player) return 'Choose the player.';
  const id = `${player.board}/${player.key}`;
  if (!pool.has(id)) return 'This player is not in the registered players of this league.';
  if (placed.has(id)) return 'This player is already a Captain, Marquee Player or Direct Signing of a team.';
  const taken = sales.find((s) => `${s.playerBoard}/${s.playerKey}` === id);
  if (taken) return `This player is already sold${taken.status === 'pending' ? ' (waiting for the administrator)' : ''}.`;
  if (!Number.isInteger(price) || price < RESULT_RULES.basePrice) return `The lowest price is ${RESULT_RULES.basePrice} credits (whole credits).`;
  const mine = sales.filter((s) => s.slot === team.slot);
  if (mine.length >= RESULT_RULES.auctionMax) return `${team.name} already has the most auction players allowed (${RESULT_RULES.auctionMax}, a squad of ${RESULT_RULES.squadMax}).`;
  const left = RESULT_RULES.auctionPurse - sum(mine.map((s) => s.price)) - extras * EXTRA_SIGNING.credits; // extra direct signings are paid from the same purse
  // the team must keep the lowest price for each of the places it still has to fill to reach the smallest squad (the extra places are optional)
  const keep = Math.max(0, RESULT_RULES.auctionPicks - mine.length - 1) * RESULT_RULES.basePrice;
  const most = left - keep;
  if (price > most) return `${team.name} can pay at most ${most.toLocaleString('en-US')} credits for this player (${left.toLocaleString('en-US')} left, keeping ${RESULT_RULES.basePrice} for each place still to fill).`;
  return null;
}

/**
 * Why an extra direct signing cannot be entered (or null).
 *   extras : the team's extra signings so far; sold : the team's live auction sales (pending or approved); placed/pool as for saleProblem.
 */
export function extraProblem({ league, team, extras, sold, spent = 0, player, placed, pool, taken }) {
  if (league !== EXTRA_SIGNING.league) return 'Extra direct signings are only for Major League Cricket 2027.';
  if (!team) return 'Choose the team.';
  if (!player) return 'Choose a registered player.';
  const id = `${player.board}/${player.key}`;
  if (!pool.has(id)) return 'This player is not in the registered players of this league.';
  if (placed.has(id)) return 'This player is already signed or sold to a team.';
  if (taken.has(id)) return 'This player is already sold (or waiting for the administrator).';
  if (extras >= EXTRA_SIGNING.perTeam) return `${team.name} already has its ${EXTRA_SIGNING.perTeam} extra direct signings.`;
  if (sold + extras >= RESULT_RULES.auctionMax) return `${team.name} would have more than ${RESULT_RULES.squadMax} players.`;
  // the 5,000 comes out of the auction purse: the team must still keep the lowest price for each place it has to fill to reach 12 auction players
  const left = RESULT_RULES.auctionPurse - spent - extras * EXTRA_SIGNING.credits;
  const keep = Math.max(0, RESULT_RULES.auctionPicks - sold) * RESULT_RULES.basePrice;
  if (left - EXTRA_SIGNING.credits < keep) return `${team.name} cannot afford it: ${left.toLocaleString('en-US')} credits left in its auction purse, ${EXTRA_SIGNING.credits.toLocaleString('en-US')} for the signing and ${RESULT_RULES.basePrice} to keep for each of the ${Math.max(0, RESULT_RULES.auctionPicks - sold)} auction places still to fill.`;
  return null;
}

/** The figures of one team from its sales (pending ones are counted as spent, so the host cannot overspend while waiting). */
export function teamFigures(sales, extras = 0) {
  const spent = sum(sales.map((s) => s.price)) + extras * EXTRA_SIGNING.credits;
  return { picks: sales.length, spent, left: RESULT_RULES.auctionPurse - spent, placesLeft: Math.max(0, RESULT_RULES.auctionPicks - sales.length), canBuy: RESULT_RULES.auctionMax - sales.length };
}

/**
 * The IOCF 2.0 credits earned by boards: [{ board, amount, lines: [{ what, team, player, amount }] }]. `lines` come from the pre-auction
 * signings (once the administrator confirmed them) and the approved sales.
 */
export function earnedCredits(lines) {
  const by = new Map();
  for (const l of lines) {
    const b = by.get(l.board) ?? { board: l.board, amount: 0, lines: [] };
    b.amount += l.amount;
    b.lines.push(l);
    by.set(l.board, b);
  }
  return [...by.values()].sort((x, y) => y.amount - x.amount);
}
