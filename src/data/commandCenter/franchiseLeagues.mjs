// The franchise leagues that boards register players for ("All Franchise League Updates" in a board's profile; "Franchise League Details"
// for the IOCF administrator). Plain code with no imports, shared by the server, the browser and the self-test.

export const FRANCHISE_LEAGUES = [
  { id: 'mlc-2027', name: 'Major League Cricket 2027', short: 'MLC 2027' },
  { id: 'eel-2027', name: 'Emirates Elite League 2027', short: 'EEL 2027' },
];
export const leagueOf = (id) => FRANCHISE_LEAGUES.find((l) => l.id === id) ?? null;

/** Registration for both leagues is open from 28 December to 31 December 2026 (whole days, India time). Outside it only the administrator can act. */
export const REGISTRATION = { opens: '2026-12-28', closes: '2026-12-31', opensLabel: '28 December 2026', closesLabel: '31 December 2026' };
const IST_MS = 330 * 60 * 1000;
/** 'before' the window, 'open', or 'closed' after it, at epoch-millisecond time `t`. */
export function registrationState(t) {
  const day = new Date(t + IST_MS).toISOString().slice(0, 10);
  return day < REGISTRATION.opens ? 'before' : day > REGISTRATION.closes ? 'closed' : 'open';
}
export const registrationNotice = (state) =>
  state === 'before' ? `Registration opens on ${REGISTRATION.opensLabel} and closes on ${REGISTRATION.closesLabel}.` : state === 'closed' ? `Registration closed on ${REGISTRATION.closesLabel}.` : `Registration is open until ${REGISTRATION.closesLabel}.`;

/** A registration list is { status: 'draft' | 'submitted', players: [{ key, name }] }. */
export const REG_STATUSES = [
  { id: 'draft', label: 'Draft (not sent)' },
  { id: 'submitted', label: 'Submitted' },
];

/** Checks the chosen player keys against the board's registered players. Returns a sentence about the first problem, or null. */
export function registrationProblem(keys, roster, { submitting = false } = {}) {
  const list = Array.isArray(keys) ? keys : [];
  if (new Set(list).size !== list.length) return 'A player can be in the list only once.';
  const known = new Set(roster.map((p) => p.key));
  if (list.some((k) => !known.has(k))) return "Every player must be one of your board's registered players.";
  if (submitting && !list.length) return 'Add at least one player before you send the list.';
  return null;
}
