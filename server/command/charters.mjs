// Tournament charters: the details of a tournament that has not been played yet, filled in by the IOCF administrator on the website
// (host, dates, format, teams, qualification, prizes, awards, rules). Plain code, used by the server and the self-test.
//
//   • A charter is one small row of command_auction (key `charter-<id>`, kind `charter`): no new SQL.
//   • It is a draft until the administrator ticks "Show on the website"; only then does the public page show it.
//   • The Champions Trophy 2027: the 7 boards of the Council of Champions qualify directly. The places are fixed by the LAST COUNCIL REVIEW the
//     administrator approved before the entry deadline (if the newest review is not approved by then, the one before it stands); the other
//     boards qualify some other way, described in the charter.

/** The charters that exist. Add a line here for the next tournament. */
export const CHARTERS = [{ id: 'champions-trophy-2027', name: 'Champions Trophy 2027', when: 'September 2027', directCouncil: 'champions', directPlaces: 7 }];
export const charterOf = (id) => CHARTERS.find((c) => c.id === id) ?? null;
export const charterKey = (id) => `charter-${id}`;

const line = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
/** Free text that keeps its line breaks. */
const text = (v, max) => String(v ?? '').replace(/\r/g, '').replace(/[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, max);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
export const MAX_ROWS = 30;
export const MAX_CREDITS = 1_000_000_000;

function rows(input, what) {
  if (input === undefined || input === null || input === '') return { value: [] };
  if (!Array.isArray(input) || input.length > MAX_ROWS) return { error: `${what}: send at most ${MAX_ROWS} lines.` };
  const out = [];
  for (const r of input) {
    const label = line(r?.label, 80);
    const credits = Number(r?.credits);
    if (!label && (r?.credits === '' || r?.credits === undefined || r?.credits === null)) continue; // an empty line is ignored
    if (label.length < 2) return { error: `${what}: every line needs a name (2 to 80 characters).` };
    if (!Number.isInteger(credits) || credits < 0 || credits > MAX_CREDITS) return { error: `${what}: "${label}" needs a whole number of credits (0 or more).` };
    out.push({ label, credits });
  }
  return { value: out };
}

/** Checks what the administrator sent. Returns { value } (the data to store) or { error }. */
export function validateCharter(input) {
  const i = input && typeof input === 'object' ? input : {};
  const dates = {};
  for (const [k, label] of [['startDate', 'Start date'], ['endDate', 'End date'], ['entryDeadline', 'Entry deadline']]) {
    const v = line(i[k], 10);
    if (v && !isDate(v)) return { error: `${label} must be a date (year-month-day).` };
    dates[k] = v;
  }
  if (dates.startDate && dates.endDate && dates.endDate < dates.startDate) return { error: 'The end date is before the start date.' };
  let teams = null;
  if (i.teams !== undefined && i.teams !== null && i.teams !== '') {
    teams = Number(i.teams);
    if (!Number.isInteger(teams) || teams < 2 || teams > 64) return { error: 'The number of teams must be a whole number from 2 to 64.' };
  }
  let qualifierPlaces = null;
  if (i.qualifierPlaces !== undefined && i.qualifierPlaces !== null && i.qualifierPlaces !== '') {
    qualifierPlaces = Number(i.qualifierPlaces);
    if (!Number.isInteger(qualifierPlaces) || qualifierPlaces < 0 || qualifierPlaces > 64) return { error: 'The number of qualifier places must be a whole number from 0 to 64.' };
  }
  const prizes = rows(i.prizes, 'Prizes');
  if (prizes.error) return { error: prizes.error };
  const awards = rows(i.awards, 'Awards');
  if (awards.error) return { error: awards.error };
  return {
    value: {
      published: i.published === true,
      host: line(i.host, 80),
      venues: text(i.venues, 400),
      ...dates,
      format: line(i.format, 40),
      teams,
      groups: text(i.groups, 400),
      qualifierPlaces,
      qualification: text(i.qualification, 1500),
      prizes: prizes.value,
      awards: awards.value,
      rules: text(i.rules, 4000),
      notes: text(i.notes, 2000),
    },
  };
}

/** What a charter looks like before the administrator has filled anything in. */
export const emptyCharter = () => ({ published: false, host: '', venues: '', startDate: '', endDate: '', entryDeadline: '', format: '', teams: null, groups: '', qualifierPlaces: null, qualification: '', prizes: [], awards: [], rules: '', notes: '' });
