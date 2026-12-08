// The franchise leagues that boards register players for ("All Franchise League Updates" in a board's profile; "Franchise League Details"
// for the IOCF administrator). Plain code with no imports, shared by the server, the browser and the self-test.

export const FRANCHISE_LEAGUES = [
  { id: 'mlc-2027', name: 'Major League Cricket 2027', short: 'MLC 2027' },
  { id: 'eel-2027', name: 'Emirates Elite League 2027', short: 'EEL 2027' },
];
export const leagueOf = (id) => FRANCHISE_LEAGUES.find((l) => l.id === id) ?? null;

/**
 * Major League Cricket 2027 is hosted by the USA Board and Emirates Elite League 2027 by the UAE Board. A host board fills in the
 * "Teams details update": the 8 team names, their logos, and each team's Captain and Marquee Player (players of the host board). It then registers
 * its remaining players for the auction like any board (a Captain or Marquee Player is already placed, so he is not offered again).
 */
export const HOST_LEAGUES = [
  { league: 'mlc-2027', board: 'usa', boardName: 'USA', teams: 8 }, // Major League Cricket 2027: hosted by the USA Board
  { league: 'eel-2027', board: 'uae', boardName: 'UAE', teams: 8 }, // Emirates Elite League 2027: hosted by the UAE Board
];
export const hostOf = (league) => HOST_LEAGUES.find((h) => h.league === league) ?? null;
export const isHostBoard = (league, board) => hostOf(league)?.board === board;
export const MAX_LOGO_CHARS = 280_000; // a logo is kept small (the page shrinks it before sending): about 200 KB of image

/**
 * Checks one team: { name, logo (data URL or null), captain, marquee } against the USA roster and the other teams
 * (`others`: the team rows that are not this slot). Returns a sentence about the first problem, or null.
 */
export function teamProblem(team, roster, others, boardName = 'host board') {
  const name = String(team?.name ?? '').replace(/\s+/g, ' ').trim();
  if (name.length < 3 || name.length > 40) return 'Enter the team name (3 to 40 characters).';
  if (others.some((o) => String(o.name ?? '').toLowerCase().replace(/[^a-z0-9]/g, '') === name.toLowerCase().replace(/[^a-z0-9]/g, ''))) return 'Another team already has that name.';
  if (team.logo && !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(team.logo)) return 'The logo must be a PNG, JPEG or WebP image.';
  if (team.logo && team.logo.length > MAX_LOGO_CHARS) return 'The logo is too large: choose a smaller image.';
  const known = new Set(roster.map((p) => p.key));
  for (const [role, key] of [['Captain', team.captain], ['Marquee Player', team.marquee]]) {
    if (key && !known.has(key)) return `The ${role} must be one of the ${boardName} board's registered players.`;
  }
  if (team.captain && team.captain === team.marquee) return 'The Captain and the Marquee Player must be two different players.';
  const used = new Map();
  for (const o of others) for (const k of [o.captain, o.marquee]) if (k) used.set(k, o.name);
  for (const [role, key] of [['Captain', team.captain], ['Marquee Player', team.marquee]]) {
    if (key && used.has(key)) return `The ${role} is already assigned to ${used.get(key)}. A player can be in one team only.`;
  }
  return null;
}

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

/**
 * A player can be registered for one franchise league only, and a Captain or Marquee Player of a Major League Cricket 2027 team is already
 * placed: `taken` maps a player key to where he already is ("in your Emirates Elite League 2027 list", "a team Captain or Marquee Player").
 * Returns a sentence naming the first such player, or null.
 */
export function overlapProblem(keys, taken, names) {
  const hit = (Array.isArray(keys) ? keys : []).filter((k) => taken.has(k));
  if (!hit.length) return null;
  const shown = hit.slice(0, 3).map((k) => `${names.get(k) ?? k} (${taken.get(k)})`).join(', ');
  return `${shown}${hit.length > 3 ? ` and ${hit.length - 3} more` : ''} ${hit.length === 1 ? 'is' : 'are'} already placed. A player can be registered for one franchise league only, and a team Captain or Marquee Player is already in Major League Cricket 2027.`;
}

/** Checks the chosen player keys against the board's registered players. Returns a sentence about the first problem, or null. */
export function registrationProblem(keys, roster, { submitting = false } = {}) {
  const list = Array.isArray(keys) ? keys : [];
  if (new Set(list).size !== list.length) return 'A player can be in the list only once.';
  const known = new Set(roster.map((p) => p.key));
  if (list.some((k) => !known.has(k))) return "Every player must be one of your board's registered players.";
  if (submitting && !list.length) return 'Add at least one player before you send the list.';
  return null;
}
