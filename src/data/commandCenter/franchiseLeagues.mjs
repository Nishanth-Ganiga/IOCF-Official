// The franchise leagues that boards register players for ("All Franchise League Updates" in a board's profile; "Franchise League Details"
// for the IOCF administrator). Plain code with no imports, shared by the server, the browser and the self-test.

export const FRANCHISE_LEAGUES = [
  { id: 'mlc-2027', name: 'Major League Cricket 2027', short: 'MLC 2027' },
  { id: 'eel-2027', name: 'Emirates Elite League 2027', short: 'EEL 2027' },
];
export const leagueOf = (id) => FRANCHISE_LEAGUES.find((l) => l.id === id) ?? null;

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
