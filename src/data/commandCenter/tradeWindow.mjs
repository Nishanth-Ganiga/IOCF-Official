// The IOCF 2.0 Trade Window: open 15–20 December 2026 (India time), before the new season. Plain code with no imports, shared by the
// server (which decides), the browser (which shows the dates and disables the fields) and the self-test.
//
//   Sign New Player      a board names a new player and uploads his picture (in the board's jersey)      → the administrator approves or rejects
//   Trade from a Board   a board asks another board for one of ITS players, offering credits             → that board accepts or rejects
//   Trade to a Board     a board offers one of ITS OWN players to another board, for credits             → that board accepts or rejects
//   Release Player       a board releases one of its players, before 19 December                         → the administrator approves or rejects
// The trade credits are the price: the board that gets the player pays them to the board that gives him up (1,000 to 200,000).
// Credits are not moved by the website; the administrator enters them in the IOCF sheet (as for stadiums).

export const TRADE = {
  opens: '2026-12-15',
  closes: '2026-12-20',
  releaseBefore: '2026-12-19', // a release must be requested BEFORE this day (so by the end of 18 December)
  opensLabel: '15 December 2026',
  closesLabel: '20 December 2026',
  releaseLabel: '19 December 2026',
  minCredits: 1000,
  maxCredits: 200000,
};
const IST_MS = 330 * 60 * 1000;
const day = (t) => new Date(t + IST_MS).toISOString().slice(0, 10);

/** 'before' the window, 'open', or 'closed' after it. */
export function tradeState(t) {
  const d = day(t);
  return d < TRADE.opens ? 'before' : d > TRADE.closes ? 'closed' : 'open';
}
/** Release requests are accepted only before 19 December (and, of course, inside the window). */
export const releaseOpen = (t) => tradeState(t) === 'open' && day(t) < TRADE.releaseBefore;

export const tradeNotice = (state) =>
  state === 'before' ? `The Trade Window opens on ${TRADE.opensLabel} and closes on ${TRADE.closesLabel}.` : state === 'closed' ? `The Trade Window closed on ${TRADE.closesLabel}.` : `The Trade Window is open until ${TRADE.closesLabel}.`;
export const releaseNotice = (t) => (releaseOpen(t) ? `Releases must be requested before ${TRADE.releaseLabel}.` : `Release requests closed: they had to be made before ${TRADE.releaseLabel}.`);

/** The trade credits: whole credits from 1,000 to 200,000. Returns a sentence or null. */
export function creditsProblem(n) {
  if (!Number.isInteger(n)) return 'Enter the trade credits as a whole number.';
  if (n < TRADE.minCredits || n > TRADE.maxCredits) return `The trade credits must be from ${TRADE.minCredits.toLocaleString('en-US')} to ${TRADE.maxCredits.toLocaleString('en-US')}.`;
  return null;
}

export const TYPES = [
  { id: 'sign', label: 'Sign New Player' },
  { id: 'from', label: 'Trade from Another Board' },
  { id: 'to', label: 'Trade to Another Board' },
  { id: 'release', label: 'Release Player' },
];
export const typeLabel = (id) => TYPES.find((x) => x.id === id)?.label ?? id;
export const MAX_PHOTO_CHARS = 600_000; // the picture, shrunk by the page before it is sent
export const MAX_THUMB_CHARS = 40_000;
