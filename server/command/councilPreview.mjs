// IOCF 2.0 council score PREVIEW: feeds the (pure) council score engine with the real series and shows what the scores and the quarterly review
// WOULD be if 2.0 had started on a chosen date. It is read-only: it writes nothing, changes no rank, seat or credit, and nothing counts for real.
// Its numbers are a check on the rules (the weights, the guard, how much opponents are chosen), not a result.
//
//   • Series come from two places: the earlier IOCF records (sheet) and the series announced on the site (with their match details).
//   • Councils come from the salary program's seats when boards are seated, otherwise from the sheet's council list; a board with no council
//     is treated as "same council" (opponent factor 1.00).
//   • In this first version tournaments and awards are not included: the preview shows series and activity.
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { istMonth, monthScore, proposeReview, quarterScore, relationOf, COUNCIL_ORDER } from '../../src/data/commandCenter/councilScore.mjs';
import { isHiddenBoard } from '../../src/data/hiddenBoards.mjs';
import { recordKey } from './seriesStats.mjs';

/** The earlier IOCF records are the 2026 season (the sheet gives a month banner but no year). */
export const RECORD_YEAR = 2026;
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const monthIndex = (name) => {
  const t = String(name ?? '').trim().toLowerCase();
  const i = MONTH_NAMES.findIndex((m) => m === t || (t.length >= 3 && m.startsWith(t.slice(0, 3))));
  return i;
};

/** The engine's format id from a format as written in the sheet or on the site; a blank format is the 100-ball format; null if unknown. */
export function formatId(raw, clubFormat = null) {
  if (clubFormat) return 'CLUB';
  const t = String(raw ?? '').trim().toLowerCase();
  if (!t) return '100';
  if (/limited 4|l4i/.test(t)) return 'L4I';
  if (/test/.test(t)) return 'TEST';
  if (/odi/.test(t)) return 'ODI';
  if (/t20/.test(t)) return 'T20';
  if (/t10/.test(t)) return 'T10';
  if (/100/.test(t)) return '100';
  if (/over|club/.test(t)) return 'CLUB';
  return null;
}

/** The last day of a series written as "6th - 10th Jan" or "30th Jan - 2nd Feb" (the banner month is used when the text has no month). */
export function recordEnd(dates, bannerMonth) {
  const banner = monthIndex(bannerMonth);
  const all = [...String(dates ?? '').matchAll(/(\d{1,2})(?:st|nd|rd|th)?\s*([A-Za-z]{3,9})?/g)];
  const last = all[all.length - 1];
  const day = last ? Number(last[1]) : 15;
  let m = last?.[2] ? monthIndex(last[2]) : -1;
  if (m < 0) m = banner;
  if (m < 0) return null;
  return Date.UTC(RECORD_YEAR, m, day >= 1 && day <= 31 ? day : 15, 6, 0); // 11:30 India time
}

/** Series from the earlier IOCF records. `formatMeta`: formats given on the site to earlier series (key → format). */
export function recordSeries(records, formatMeta = {}) {
  const out = [];
  const skipped = { noDate: 0, unknownFormat: 0 };
  records.forEach((r, i) => {
    const entries = [r.host, ...(r.opponents ?? [])].map((b, k) => ({ b, id: b?.slug && !isHiddenBoard(b.slug) && !isHiddenBoard(b.name) ? b.slug : `~unscored-${i}-${k}` }));
    const lastMatchAt = recordEnd(r.dates, r.month);
    if (lastMatchAt === null) return void skipped.noDate++;
    const format = formatId(formatMeta[recordKey(r.name, r.keyHost ?? r.host?.name)] ?? r.format);
    if (!format) return void skipped.unknownFormat++;
    const winnerEntry = r.winner ? entries.find((e) => e.b?.name === r.winner.name) : null;
    const runnerEntry = r.runnerUp ? entries.find((e) => e.b?.name === r.runnerUp.name) : null;
    const bilateral = entries.length === 2;
    const m = bilateral ? /^(\d+)-(\d+)$/.exec(String(r.result ?? '').trim()) : null;
    out.push({
      id: recordKey(r.name, r.keyHost ?? r.host?.name),
      source: 'record',
      format,
      boards: entries.map((e) => e.id),
      host: entries[0].id,
      lastMatchAt,
      winner: winnerEntry?.id ?? null,
      drawn: bilateral && !winnerEntry,
      runnerUp: runnerEntry?.id ?? null,
      // the sheet gives the score host-first
      matches: m ? { [entries[0].id]: { won: Number(m[1]), lost: Number(m[2]) }, [entries[1].id]: { won: Number(m[2]), lost: Number(m[1]) } } : null,
    });
  });
  return { series: out, skipped };
}

/**
 * Series announced on the site that have a result.
 *   rows         command_series rows
 *   matchDetails { seriesId → { [matchNo]: { winner: { board } | { draw: true } } } } (the admin's match details)
 * The match results are used only when every match of the series has one; otherwise only the series result counts.
 * For a series of three or more boards the runner-up is taken to be the other board with the most matches won (the final's loser is not recorded).
 */
export function siteSeries(rows, matchDetails = {}) {
  const out = [];
  const skipped = { noDate: 0, unknownFormat: 0 };
  for (const row of rows) {
    if (row.status !== 'accepted' || !row.result_winner) continue;
    const real = [row.host, ...(row.opponents ?? [])];
    const boards = real.map((b, k) => (!isHiddenBoard(b) ? b : `~unscored-${row.id}-${k}`));
    const lastDate = (row.dates ?? []).filter(Boolean).sort().pop();
    const lastMatchAt = lastDate ? Date.parse(`${lastDate}T06:00:00Z`) : row.result_at ?? null;
    if (!lastMatchAt) {
      skipped.noDate++;
      continue;
    }
    const format = formatId(row.format, row.club_format);
    if (!format) {
      skipped.unknownFormat++;
      continue;
    }
    const drawn = row.result_winner === 'draw';
    const winner = drawn ? null : boards[real.indexOf(row.result_winner)] ?? row.result_winner;
    const details = matchDetails[row.id] ?? {};
    const results = Object.values(details).map((d) => d?.winner).filter(Boolean);
    const complete = results.length === row.matches && results.length > 0;
    let matches = null;
    let runnerUp = null;
    if (complete) {
      const wins = Object.fromEntries(boards.map((b) => [b, 0]));
      let level = 0;
      for (const w of results) {
        if (w.draw) level++;
        else if (w.board in wins || real.includes(w.board)) wins[boards[real.indexOf(w.board)] ?? w.board]++;
      }
      if (boards.length === 2) {
        matches = Object.fromEntries(boards.map((b, k) => [b, { won: wins[b], lost: wins[boards[1 - k]], drawn: level }]));
      } else {
        matches = Object.fromEntries(boards.map((b) => [b, { won: wins[b], lost: 0 }]));
        runnerUp = boards.filter((b) => b !== winner).sort((a, b) => wins[b] - wins[a])[0] ?? null;
      }
    }
    out.push({ id: `site-${row.id}`, source: 'site', format, boards, host: boards[0], lastMatchAt, winner, drawn, runnerUp, matches });
  }
  return { series: out, skipped };
}

const COUNCIL_NAME = /champions|established|challengers|origins/i;
/** board slug → council id. From the salary program's seats when there are any, otherwise from the sheet's council list. */
export function councilMap({ seats = [], sheetCouncils = [], slugOfName = (n) => n }) {
  const map = {};
  if (seats.length) {
    for (const s of seats) if (COUNCIL_ORDER.includes(s.council)) map[s.board] = s.council;
    return { map, source: 'seats' };
  }
  for (const c of sheetCouncils) {
    const id = String(c.name ?? '').match(COUNCIL_NAME)?.[0]?.toLowerCase();
    if (!id) continue;
    for (const member of c.members ?? []) {
      const slug = slugOfName(member);
      if (slug) map[slug] = id;
    }
  }
  return { map, source: Object.keys(map).length ? 'sheet' : 'none' };
}

/** `monthsCount` India months starting with the month of `start`. */
export function monthsFrom(start, monthsCount) {
  const out = [];
  const d = new Date(start + 330 * 60 * 1000);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth();
  for (let i = 0; i < monthsCount; i++) {
    out.push(`${y}-${String(m + 1).padStart(2, '0')}`);
    if (++m === 12) {
      m = 0;
      y++;
    }
  }
  return out;
}

/**
 * The preview: every board's monthly scores, its quarter score (the first three months), its opponent mix, and the review that would follow.
 *   series   from recordSeries() and siteSeries()
 *   boards   [{ slug, name }]
 *   councilOf  slug → council id (or undefined)
 */
export function runPreview({ series, boards, councilOf, start, monthsCount = 3 }) {
  const months = monthsFrom(start, monthsCount);
  const inWindow = series.filter((s) => s.lastMatchAt >= start && months.includes(istMonth(s.lastMatchAt)) && !s.countsForNobody);
  const rows = boards.map((b) => {
    const perMonth = {};
    for (const month of months) perMonth[month] = monthScore({ slug: b.slug, month, start, series: inWindow, councilOf });
    const quarter = quarterScore(months.slice(0, 3).map((m) => perMonth[m]));
    const mix = { higher: 0, same: 0, lower: 0 };
    for (const s of inWindow) {
      if (!s.boards.includes(b.slug)) continue;
      for (const o of s.boards.filter((x) => x !== b.slug)) mix[relationOf(councilOf(b.slug), councilOf(o))]++;
    }
    return { slug: b.slug, name: b.name, council: councilOf(b.slug) ?? null, months: perMonth, quarter, mix };
  });
  const byCouncil = Object.fromEntries(COUNCIL_ORDER.map((c) => [c, rows.filter((r) => r.council === c).map((r) => ({ slug: r.slug, score: r.quarter.score, series: r.quarter.series }))]));
  // head to head for ties: bilateral series won
  const h2h = (a, b) => inWindow.filter((s) => s.boards.length === 2 && s.boards.includes(a) && s.boards.includes(b) && s.winner === a).length;
  const review = proposeReview({ councils: byCouncil, h2h });
  const nameOf = Object.fromEntries(boards.map((b) => [b.slug, b.name]));
  return {
    months,
    rows,
    review: { ...review, borders: review.borders.map((x) => ({ ...x, upName: nameOf[x.up] ?? null, downName: nameOf[x.down] ?? null })) },
    counted: {
      series: inWindow.length,
      withMatchScores: inWindow.filter((s) => s.matches).length,
      resultOnly: inWindow.filter((s) => !s.matches).length,
      boardsWithoutCouncil: rows.filter((r) => !r.council).length,
    },
  };
}
