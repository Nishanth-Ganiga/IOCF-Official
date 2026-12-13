// Dates of the earlier IOCF series. The sheet gives a month banner and the dates as text ("6th - 10th Jan"), with no year: the earlier records are the
// 2026 season. Shared by the server (the council score preview) and the site (this month in IOCF), so both read a series' end the same way.
export const RECORD_YEAR = 2026;
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** 0 to 11 for a month name or its first three letters, -1 if it is not one. */
export function monthIndex(name) {
  const t = String(name ?? '').trim().toLowerCase();
  return MONTH_NAMES.findIndex((m) => m === t || (t.length >= 3 && m.startsWith(t.slice(0, 3))));
}

/** The last day of a series written as "6th - 10th Jan" or "30th Jan - 2nd Feb" (the banner month is used when the text has no month), as epoch ms (11:30 India time), or null. */
export function recordEnd(dates, bannerMonth) {
  const banner = monthIndex(bannerMonth);
  const all = [...String(dates ?? '').matchAll(/(\d{1,2})(?:st|nd|rd|th)?\s*([A-Za-z]{3,9})?/g)];
  const last = all[all.length - 1];
  const day = last ? Number(last[1]) : 15;
  let m = last?.[2] ? monthIndex(last[2]) : -1;
  if (m < 0) m = banner;
  if (m < 0) return null;
  return Date.UTC(RECORD_YEAR, m, day >= 1 && day <= 31 ? day : 15, 6, 0);
}
