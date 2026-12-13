// The umpires a host board chooses when it announces a series (IOCF 2.0). Stored in the same keyed table as the other site data
// (no new table or column): 'setting:umpire-picks' is the on/off switch, 'umpire-picks:<seriesId>' the picks of one series.
// While the switch is off (IOCF 1.0) nothing here runs and series are announced exactly as before.
import { UMPIRE_PICK_MESSAGE, matchMonths, umpirePickProblems } from '../../src/data/commandCenter/umpirePicks.mjs';
import { isHiddenBoard } from '../../src/data/hiddenBoards.mjs';
import { isLive } from './series.mjs';

export const SETTING_KEY = 'setting:umpire-picks';
export const picksKey = (seriesId) => `umpire-picks:${seriesId}`;

export async function picksEnabled(store) {
  const rows = await store.auctionList().catch(() => []);
  return rows.find((r) => r.key === SETTING_KEY)?.data?.on === true;
}

/** The picks of every series: { seriesId → [umpire ids] }. */
export function picksBySeries(rows) {
  return Object.fromEntries(rows.filter((r) => r.kind === 'umpire-picks').map((r) => [r.data.seriesId, r.data.picks]));
}

/** The registered umpires of boards that are still in IOCF: [{ id, name, board }]. */
export const umpireList = (dataset) => (dataset.umpires ?? []).filter((u) => u.id && !isHiddenBoard(u.boardId)).map((u) => ({ id: String(u.id), name: u.name, board: u.boardId }));

/**
 * Checks the picks sent with a series. `fields` are the validated series fields (opponents, matches, dates). Returns null if fine, else the sentence to show.
 * `exceptId` is the series being edited (its own old picks do not count).
 */
export function pickIssue({ picks, host, fields, all, rows, umpires, t, exceptId = null }) {
  const bySeries = picksBySeries(rows);
  const used = [];
  for (const s of all) {
    if (s.host !== host || s.id === exceptId || !isLive(s, t)) continue;
    const months = matchMonths(s.dates, s.matches);
    (bySeries[s.id] ?? []).forEach((id, k) => id && used.push({ id: String(id), month: months[k] }));
  }
  const list = umpirePickProblems({ picks: Array.isArray(picks) ? picks.map((p) => (p ? String(p) : null)) : [], dates: fields.dates, matches: fields.matches, playing: [host, ...fields.opponents], used, umpires });
  if (!list.length) return null;
  return list.some((x) => !x.missing) ? UMPIRE_PICK_MESSAGE : 'Choose an umpire for every match.';
}
