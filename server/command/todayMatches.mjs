// "Today's Matches" for the IOCF administrator: every match scheduled on a day (India time), with its boards, stadium, format and the other
// details that help on the day. Series announced on the website (confirmed ones) and the franchise leagues' fixtures from the IOCF sheet.
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { SERIES_CFG, istDay } from './series.mjs';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "9th Dec" → { day: 9, month: 11 } (the sheet's league fixtures carry no year). */
const labelOf = (s) => {
  const m = /(\d{1,2})\w*\s+([A-Za-z]{3})/.exec(String(s ?? ''));
  return m ? { day: Number(m[1]), month: MONTHS.indexOf(m[2].toLowerCase()) } : null;
};

export const validDate = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d ?? '')) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;

/** The matches of `date` (YYYY-MM-DD): { series: [...], leagues: [...] }. `smatch` maps a series id to its saved match details. */
export function matchesOn(date, { series, smatch = new Map(), dataset = null, BOARDS }) {
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  const out = [];
  for (const s of series) {
    if (s.status !== 'accepted') continue;
    const fixtures = buildFixtures(s.series_type, [s.host, ...s.opponents], s.matches, s.final_teams);
    for (const f of fixtures) {
      if (f.final || (s.dates?.[f.no - 1] ?? null) !== date) continue;
      const saved = smatch.get(s.id)?.[f.no] ?? null;
      const squad = (slug) => (s.squads?.[slug] ?? []).length;
      out.push({
        seriesId: s.id, series: s.name, type: s.series_type, no: f.no, of: s.matches,
        home: { slug: f.teams[0], name: nameOf(f.teams[0]), squad: squad(f.teams[0]) },
        away: { slug: f.teams[1], name: nameOf(f.teams[1]), squad: squad(f.teams[1]) },
        hostBoard: nameOf(s.host), stadium: s.stadiums?.[f.no - 1] ?? null,
        format: s.club_format ? `Club · ${SERIES_CFG.clubFormats.find((c) => c.id === s.club_format)?.label ?? s.club_format}` : s.format,
        bet: s.bet, perDay: s.matches_per_day ?? 1, seriesDates: [s.dates?.[0], s.dates?.[s.dates.length - 1]].filter(Boolean),
        resultRecorded: Boolean(s.result_winner),
        umpire: saved?.umpire?.name ?? null, winner: saved?.winner?.name ?? null,
      });
    }
  }
  out.sort((a, b) => a.series.localeCompare(b.series) || a.no - b.no);

  const leagues = [];
  const [y, mo, d] = date.split('-').map(Number);
  for (const l of y === 2026 ? (dataset?.leagues ?? []) : []) { // (the sheet's league dates carry no year: they are the 2026 season's)
    for (const [i, m] of (l.matches ?? []).entries()) {
      const lab = labelOf(m.date);
      if (!lab || lab.day !== d || lab.month !== mo - 1) continue;
      leagues.push({
        league: l.name, short: l.shortName ?? null, leagueStatus: l.status, no: i + 1, of: l.matches.length, stage: m.stage ?? null,
        teams: m.teams, venue: m.venue ?? null, umpire: m.umpire ?? null, winner: m.winner ?? null, played: Boolean(m.winner),
      });
    }
  }
  return { series: out, leagues };
}

export { istDay };
