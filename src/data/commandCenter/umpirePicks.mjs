// IOCF 2.0: the umpires a host board chooses when it announces a series. PURE CODE, used by the server (which decides), by the series form (to show the
// message straight away) and by the self-test. It is switched on by the administrator (Series → "Umpire picks at announcement"), so IOCF 1.0 announces
// series exactly as before until then.
//
//   • The host board chooses one umpire for every match of the series, a DIFFERENT umpire for each match.
//   • An umpire of a board that is playing in the series cannot be chosen (an umpire never hosts a match of his own board).
//   • The same host board can use the same umpire only ONCE in a calendar month (UMPIRE_PICKS.perMonth).
//   • Whatever is wrong, the board sees one message: "This umpire can't host any matches in this series."
//   • Who actually hosts each match is still recorded by the administrator afterwards, as it always was.
export const UMPIRE_PICKS = { perMonth: 1 };
export const UMPIRE_PICK_MESSAGE = "This umpire can't host any matches in this series.";

/** The calendar month (YYYY-MM) of each match of a series: its own date; a match with no date of its own (the final) takes the last date. */
export function matchMonths(dates, matches) {
  const real = (dates ?? []).filter(Boolean);
  const fallback = real[real.length - 1] ?? '';
  return Array.from({ length: matches }, (_, k) => String((dates ?? [])[k] || fallback).slice(0, 7) || null);
}

/**
 * Checks the umpires chosen for the matches of a series. Returns the problems, one per match that has one (empty = fine):
 * [{ match (1, 2, …), id (the umpire or null), message, missing (no umpire chosen yet) }].
 *   picks     the chosen umpire ids, one per match (null or '' where none is chosen yet)
 *   dates     the scheduled match dates (YYYY-MM-DD); the final has none
 *   matches   the number of matches
 *   playing   the slugs of the boards playing in the series
 *   used      the host board's picks in its OTHER announced series: [{ id, month (YYYY-MM) }]
 *   umpires   every IOCF umpire: [{ id, board }]
 */
export function umpirePickProblems({ picks, dates, matches, playing, used = [], umpires, perMonth = UMPIRE_PICKS.perMonth }) {
  const byId = new Map(umpires.map((u) => [u.id, u]));
  const months = matchMonths(dates, matches);
  const out = [];
  for (let k = 0; k < matches; k++) {
    const id = picks?.[k] ? String(picks[k]) : null;
    if (!id) {
      out.push({ match: k + 1, id: null, message: 'Choose an umpire for this match.', missing: true });
      continue;
    }
    const u = byId.get(id);
    const repeat = picks.slice(0, k).some((p) => String(p) === id);
    const month = months[k];
    const times = used.filter((x) => x.id === id && x.month === month).length;
    if (!u || playing.includes(u.board) || repeat || times >= perMonth) out.push({ match: k + 1, id, message: UMPIRE_PICK_MESSAGE, missing: false });
  }
  return out;
}
