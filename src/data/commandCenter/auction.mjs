// Major League Cricket 2027 – the Auction. The structure and the arithmetic, in plain code with no imports: the server decides with it,
// the public page and the Command Center show it, and the self-test checks it.
//
//   8 franchises · 15 players each = 120 squad places
//   3 pre-auction signings per franchise (Captain 12,000 + Direct Signing 10,000 + Marquee 5,000 = 27,000 credits)
//   12 auction selections per franchise, from a 70,500 credit auction purse
//   total recruitment purse per franchise 97,500 credits

export const MLC = {
  id: 'mlc-2027',
  name: 'Major League Cricket 2027',
  host: 'usa',
  hostName: 'USA Board',
  format: 'T20',
  franchises: 8,
  squadSize: 15,
  preAuctionSigningsEach: 3,
  auctionSelectionsEach: 12,
  recruitmentPurse: 97500,
};

/** The three pre-auction signings of a franchise. `home`: a player of the franchise's own (home) board; `other`: a player of a different board. */
export const SIGNINGS = [
  { id: 'captain', label: 'Captain', credits: 12000, eligibility: 'home', eligibilityLabel: 'Home Board Player' },
  { id: 'direct', label: 'Direct Signing', credits: 10000, eligibility: 'other', eligibilityLabel: 'Player from a Different Board' },
  { id: 'marquee', label: 'Marquee Player', credits: 5000, eligibility: 'home', eligibilityLabel: 'Home Board Player' },
];

export const STATUSES = [
  { id: 'not-started', label: 'Not started' },
  { id: 'registration', label: 'Player registration' },
  { id: 'pre-auction', label: 'Pre-auction signings' },
  { id: 'live', label: 'Auction live' },
  { id: 'completed', label: 'Auction completed' },
];
export const statusLabel = (id) => STATUSES.find((s) => s.id === id)?.label ?? 'Not started';

export const PLAYER_ROLES = ['Batter', 'Bowler', 'All-rounder', 'Wicket-keeper'];
export const PLAYER_STATUSES = [
  { id: 'approved', label: 'Approved' },
  { id: 'pending', label: 'Pending approval' },
  { id: 'rejected', label: 'Rejected' },
];

const sum = (list) => list.reduce((n, x) => n + x, 0);
/** Every figure that follows from the structure, so no page types a total by hand. */
export const TOTALS = (() => {
  const preAuctionCredits = sum(SIGNINGS.map((s) => s.credits));
  const auctionPurse = MLC.recruitmentPurse - preAuctionCredits;
  return {
    preAuctionCredits, // 27,000 per franchise
    auctionPurse, // 70,500 per franchise
    squadPlaces: MLC.franchises * MLC.squadSize, // 120
    preAuctionSignings: MLC.franchises * MLC.preAuctionSigningsEach, // 24
    auctionSelections: MLC.franchises * MLC.auctionSelectionsEach, // 96
    recruitmentBudget: MLC.franchises * MLC.recruitmentPurse, // 780,000
    totalAuctionPurse: MLC.franchises * auctionPurse, // 564,000
  };
})();

/** "97,500" */
export const credits = (n) => Number(n ?? 0).toLocaleString('en-US');

/** A person's URL-safe id from a name. */
export const slugOf = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/**
 * A pre-auction signing is allowed only for an approved player of the right board: Captain and Marquee from the franchise's home
 * board, a Direct Signing from a different board. Returns a sentence about the first problem, or null.
 */
export function signingProblem(category, player, franchise) {
  const cat = SIGNINGS.find((s) => s.id === category);
  if (!cat) return 'Choose the signing category: Captain, Direct Signing or Marquee Player.';
  if (!player) return 'Choose the player.';
  if (player.status !== 'approved') return `${player.name}'s profile is not approved yet.`;
  if (!franchise?.homeBoard) return `${franchise?.name ?? 'The franchise'} has no home board set, so the ${cat.label} cannot be checked.`;
  const home = player.board === franchise.homeBoard;
  if (cat.eligibility === 'home' && !home) return `A ${cat.label} must be a Home Board Player: ${player.name} is not from ${franchise.name}'s home board.`;
  if (cat.eligibility === 'other' && home) return `A ${cat.label} must be a player from a different board: ${player.name} is from ${franchise.name}'s home board.`;
  return null;
}

/**
 * Works out the whole auction from its stored parts:
 *   state = { status, franchises: [{ id, name, homeBoard, ... }], players: [{ id, name, board, status, ... }],
 *             signings: [{ franchiseId, category, playerId }], selections: [{ id, franchiseId, playerId, price }] }
 * Returns the franchises with their squads and purse figures (each squad lists the pre-auction signings first).
 */
export function compute(state) {
  const players = new Map((state.players ?? []).map((p) => [p.id, p]));
  const franchises = (state.franchises ?? []).map((f) => {
    const signings = SIGNINGS.map((s) => {
      const row = (state.signings ?? []).find((x) => x.franchiseId === f.id && x.category === s.id);
      return { category: s.id, label: s.label, credits: s.credits, player: row ? (players.get(row.playerId) ?? null) : null };
    });
    const picks = (state.selections ?? []).filter((x) => x.franchiseId === f.id).map((x) => ({ id: x.id, price: x.price, player: players.get(x.playerId) ?? null }));
    const signedCredits = sum(signings.filter((s) => s.player).map((s) => s.credits));
    const spentAtAuction = sum(picks.map((p) => p.price));
    const squad = [
      ...signings.filter((s) => s.player).map((s) => ({ player: s.player, how: s.label, price: s.credits })),
      ...picks.filter((p) => p.player).map((p) => ({ player: p.player, how: 'Auction', price: p.price })),
    ];
    return {
      ...f,
      signings,
      picks,
      squad,
      signedCount: signings.filter((s) => s.player).length,
      pickCount: picks.length,
      squadCount: squad.length,
      signedCredits,
      spentAtAuction,
      auctionPurseLeft: TOTALS.auctionPurse - spentAtAuction,
      // everything not yet spent of the 97,500: unsigned pre-auction credits stay available, as the franchise's total recruitment purse
      purseLeft: MLC.recruitmentPurse - signedCredits - spentAtAuction,
      placesLeft: MLC.squadSize - squad.length,
    };
  });
  return {
    status: state.status ?? 'not-started',
    franchises,
    totals: { signed: sum(franchises.map((f) => f.signedCount)), picked: sum(franchises.map((f) => f.pickCount)), squad: sum(franchises.map((f) => f.squadCount)) },
  };
}

/** Why a player cannot be given to a franchise as an auction selection (or null). `price` is the winning bid. */
export function selectionProblem(state, franchiseId, playerId, price, exceptId = null) {
  const f = (state.franchises ?? []).find((x) => x.id === franchiseId);
  if (!f) return 'Choose the franchise.';
  const player = (state.players ?? []).find((x) => x.id === playerId);
  if (!player) return 'Choose the player.';
  if (player.status !== 'approved') return `${player.name}'s profile is not approved yet.`;
  if (!Number.isInteger(price) || price < 0) return 'Enter the winning bid in whole credits.';
  const taken = [...(state.signings ?? []).filter((x) => x.playerId === playerId).map(() => 'a pre-auction signing'), ...(state.selections ?? []).filter((x) => x.playerId === playerId && x.id !== exceptId).map(() => 'an auction selection')];
  if (taken.length) return `${player.name} is already in a franchise squad (${taken[0]}).`;
  const mine = (state.selections ?? []).filter((x) => x.franchiseId === franchiseId && x.id !== exceptId);
  if (mine.length >= MLC.auctionSelectionsEach) return `${f.name} already has its ${MLC.auctionSelectionsEach} auction selections.`;
  const left = TOTALS.auctionPurse - sum(mine.map((x) => x.price));
  if (price > left) return `${f.name} has only ${credits(left)} credits left in its auction purse.`;
  return null;
}
