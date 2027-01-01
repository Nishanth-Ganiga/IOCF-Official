// IOCF 2.0 website scoring, the parts around the scoring itself: in-site notifications, availability slots for boards and umpires, the boards' own view of
// their matches (with a "report a problem" button), and the administrator's helpers (what needs attention, the correction log, the digit record as CSV,
// umpire statistics). Rows live in command_score (kinds: notification, availability, dispute).
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { viewOf } from './scoreMatch.mjs';

export const SLOTS = ['20:00', '20:30', '21:00', '21:30', '22:00', '22:30']; // IST
export const MIN_SLOTS = 3;
const IST_MS = 330 * 60 * 1000;
export const istDay = (t) => new Date(t + IST_MS).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const DISPUTE_MS = 24 * 3600 * 1000;

/** Sends an in-site notification. `to` entries: 'admin', 'board:<slug>', 'umpire:<username>'. Never throws (a missing table just means no notifications). */
export async function notify(store, now, to, title, text, link = null) {
  try {
    for (const one of [...new Set([to].flat().filter(Boolean))]) {
      const t = now();
      await store.scorePut({ key: `note-${t}-${Math.random().toString(36).slice(2, 8)}`, kind: 'notification', data: { to: one, title, text, link, at: t, read: false }, updated_at: t, updated_by: 'system' });
    }
  } catch (err) {
    if (err?.code !== 'score_missing') console.error('[command-center] notify:', err instanceof Error ? err.message : err);
  }
}
const whoKey = (who) => (who.role === 'admin' ? 'admin' : who.role === 'board' ? `board:${who.board_slug}` : `umpire:${who.username}`);

const tableOr = async (store, kind) => {
  try {
    return await store.scoreList({ kind });
  } catch (err) {
    if (err?.code === 'score_missing') return [];
    throw err;
  }
};

/** The scheduled matches (not finals) of accepted series on each date: [{ date, seriesId, seriesName, no, teams: [slug, slug], names }]. */
async function fixtureList(store, BOARDS) {
  const nameOf = (slug) => BOARDS.find((b) => b.slug === slug)?.name ?? slug;
  const out = [];
  for (const s of await store.seriesList()) {
    if (s.status !== 'accepted') continue;
    for (const f of buildFixtures(s.series_type, [s.host, ...s.opponents], s.matches, s.final_teams)) {
      const date = f.final ? null : s.dates?.[f.no - 1];
      if (date && f.teams) out.push({ date, seriesId: s.id, seriesName: s.name, no: f.no, teams: f.teams, names: f.teams.map(nameOf), resulted: Boolean(s.result_winner) });
    }
  }
  return out;
}
const cleanSlots = (v) => [...new Set((Array.isArray(v) ? v : []).map(String))].filter((x) => SLOTS.includes(x)).sort();
const availKey = (date, who, id) => `avail-${date}-${who}-${id}`;

export async function handleScoreExtras({ req, who, store, BOARDS, loadDataset, json, fail, audit, now, moduleOn }) {
  const [a, b, c, d, e, f] = req.path;
  const method = req.method;
  const admin = who.role === 'admin';
  const today = istDay(now());
  const nameOf = (slug) => BOARDS.find((x) => x.slug === slug)?.name ?? slug;
  const matchRows = async () => (await tableOr(store, 'score-match')).map((r) => ({ ...r.data, _at: r.updated_at }));

  // ---- notifications (every signed-in account: its own)
  if (a === 'notifications' && !b && method === 'GET') {
    const me = whoKey(who);
    const list = (await tableOr(store, 'notification')).filter((r) => r.data.to === me).sort((x, y) => y.data.at - x.data.at).slice(0, 40);
    return json(200, { notifications: list.map((r) => ({ id: r.key, title: r.data.title, text: r.data.text, link: r.data.link ?? null, at: r.data.at, read: Boolean(r.data.read) })), unread: list.filter((r) => !r.data.read).length });
  }
  if (a === 'notifications' && b === 'read' && !c && method === 'POST') {
    const me = whoKey(who);
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : null;
    for (const r of await tableOr(store, 'notification')) {
      if (r.data.to !== me || r.data.read) continue;
      if (req.body?.all || ids?.includes(r.key)) await store.scorePut({ ...r, data: { ...r.data, read: true }, updated_at: now(), updated_by: who.username });
    }
    return json(200, { ok: true });
  }

  // ---- availability: a board marks the times it can play on a match day, an umpire the times he can score (at least 3 of the 6 slots)
  const putAvail = async (date, kind, id, slots) => {
    const key = availKey(date, kind, id);
    await store.scorePut({ key, kind: 'availability', data: { date, who: kind, id, slots, at: now() }, updated_at: now(), updated_by: who.username });
  };
  if (a === 'score' && b === 'availability' && !c) {
    if (who.role !== 'umpire') return fail(403, 'forbidden', 'This page is for umpires.');
    if (method === 'GET') {
      const mine = (await tableOr(store, 'availability')).filter((r) => r.data.who === 'umpire' && r.data.id === who.username);
      const days = Array.from({ length: 14 }, (_, k) => addDays(today, k + 1));
      return json(200, { slots: SLOTS, min: MIN_SLOTS, days: days.map((date) => ({ date, slots: mine.find((r) => r.data.date === date)?.data.slots ?? [] })) });
    }
    if (method === 'PUT') {
      const date = String(req.body?.date ?? '');
      const slots = cleanSlots(req.body?.slots);
      if (!(date > today && date <= addDays(today, 14))) return fail(400, 'invalid', 'Choose a day from tomorrow to two weeks ahead.');
      if (slots.length < MIN_SLOTS && slots.length !== 0) return fail(400, 'invalid', `Mark at least ${MIN_SLOTS} times you are free, or none to say you are not available.`);
      await putAvail(date, 'umpire', who.username, slots);
      return json(200, { ok: true });
    }
  }
  if (a === 'boards' && b && c === 'score' && d === 'availability' && !e) {
    if (!admin && !(who.role === 'board' && who.board_slug === b)) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (!admin && !(await moduleOn(b))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const mine = (await fixtureList(store, BOARDS)).filter((x) => x.teams.includes(b) && !x.resulted && x.date >= today && x.date <= addDays(today, 60));
    const rows = (await tableOr(store, 'availability')).filter((r) => r.data.who === 'board' && r.data.id === b);
    if (method === 'GET') {
      const dates = [...new Set(mine.map((x) => x.date))].sort();
      return json(200, { slots: SLOTS, min: MIN_SLOTS, today, days: dates.map((date) => ({ date, open: date > today, matches: mine.filter((x) => x.date === date).map((x) => ({ seriesName: x.seriesName, no: x.no, opponent: nameOf(x.teams.find((t) => t !== b)) })), slots: rows.find((r) => r.data.date === date)?.data.slots ?? [] })) });
    }
    if (method === 'PUT') {
      const date = String(req.body?.date ?? '');
      const slots = cleanSlots(req.body?.slots);
      if (!mine.some((x) => x.date === date)) return fail(400, 'invalid', 'Your board has no match on that day.');
      if (!(date > today)) return fail(400, 'closed', 'Availability had to be marked before the match day. Contact the administrator.');
      if (slots.length < MIN_SLOTS) return fail(400, 'invalid', `Mark at least ${MIN_SLOTS} times when your board can play.`);
      await putAvail(date, 'board', b, slots);
      await audit('score_board_availability', who, b, req, { date, slots });
      return json(200, { ok: true });
    }
  }
  if (a === 'admin' && b === 'score' && c === 'availability' && d && !e && method === 'GET') {
    if (!admin) return fail(403, 'forbidden', 'Administrator access is required.');
    const date = String(d);
    const avail = (await tableOr(store, 'availability')).filter((r) => r.data.date === date);
    const umps = (await tableOr(store, 'umpire-account')).filter((r) => (r.data.status ?? 'active') === 'active');
    const on = (await fixtureList(store, BOARDS)).filter((x) => x.date === date);
    const made = new Map((await matchRows()).map((m) => [m.id, m]));
    return json(200, {
      date,
      slots: SLOTS,
      matches: on.map((x) => {
        const boardSlots = Object.fromEntries(x.teams.map((t) => [t, avail.find((r) => r.data.who === 'board' && r.data.id === t)?.data.slots ?? null]));
        const common = SLOTS.filter((sl) => x.teams.every((t) => boardSlots[t]?.includes(sl)));
        return { id: `${x.seriesId}-${x.no}`, seriesName: x.seriesName, no: x.no, teams: x.teams, names: x.names, boardSlots, common, umpire: made.get(`${x.seriesId}-${x.no}`)?.umpire ?? null, setUp: made.has(`${x.seriesId}-${x.no}`) };
      }),
      umpires: umps.map((r) => ({ username: r.data.username, name: r.data.name, board: r.data.board ?? null, slots: avail.find((q) => q.data.who === 'umpire' && q.data.id === r.data.username)?.data.slots ?? null })),
    });
  }

  // ---- a board's own view of its matches (live, read only, never the digits) and the "report a problem" button
  if (a === 'boards' && b && c === 'score' && d === 'matches') {
    if (!admin && !(who.role === 'board' && who.board_slug === b)) return fail(403, 'forbidden', 'You do not have access to this board.');
    if (!admin && !(await moduleOn(b))) return fail(403, 'module_disabled', 'This module is not enabled for your board.');
    const all = (await matchRows()).filter((m) => !m.practice && m.teams.includes(b));
    if (!e && method === 'GET') {
      const disputes = await tableOr(store, 'dispute');
      return json(200, { matches: all.map((m) => { const v = viewOf(m); return { id: m.id, seriesName: m.seriesName, no: m.no, names: m.names, format: m.formatLabel, date: m.date, status: v.status, result: v.result?.text ?? null, score: (v.innings ?? []).map((i) => `${i.batting} ${i.runs}/${i.wickets}`), finishedAt: m.finishedAt ?? null, canReport: v.status === 'done' && now() - (m.finishedAt ?? 0) <= DISPUTE_MS, reported: disputes.some((r) => r.data.matchId === m.id && r.data.board === b) }; }).sort((x, y) => String(y.date ?? '').localeCompare(String(x.date ?? ''))) });
    }
    const m = e ? all.find((x) => x.id === e) : null;
    if (e && !f && method === 'GET') {
      if (!m) return fail(404, 'not_found', 'Match not found.');
      return json(200, { match: viewOf(m) });
    }
    if (e && f === 'dispute' && method === 'POST') {
      if (!m) return fail(404, 'not_found', 'Match not found.');
      if (viewOf(m).status !== 'done') return fail(409, 'not_finished', 'Only a finished match can be reported.');
      if (now() - (m.finishedAt ?? 0) > DISPUTE_MS) return fail(409, 'late', 'A result can be reported within 24 hours of the end of the match.');
      const reason = String(req.body?.reason ?? '').trim().slice(0, 500);
      if (reason.length < 5) return fail(400, 'invalid', 'Say what is wrong (a few words at least).');
      const key = `dispute-${m.id}-${b}`;
      await store.scorePut({ key, kind: 'dispute', data: { matchId: m.id, board: b, boardName: nameOf(b), reason, at: now(), status: 'open', by: who.username }, updated_at: now(), updated_by: who.username });
      await audit('score_result_reported', who, m.id, req, { board: b });
      await notify(store, now, 'admin', 'Result reported', `${nameOf(b)} reported a problem with ${m.names[0]} v ${m.names[1]} (${m.seriesName}, match ${m.no}): ${reason}`, `match/${m.id}`);
      return json(201, { ok: true });
    }
  }

  // ---- administrator helpers
  if (a === 'admin' && b === 'score') {
    if (!admin) return fail(403, 'forbidden', 'Administrator access is required.');
    if (c === 'health' && !d && method === 'GET') {
      const ms = (await matchRows()).filter((m) => !m.practice);
      const ids = new Set(ms.map((m) => m.id));
      const notStarted = ms.filter((m) => m.status === 'scheduled' && m.date && m.date <= today).map((m) => ({ id: m.id, seriesName: m.seriesName, no: m.no, names: m.names, date: m.date, umpire: m.umpire, overdue: m.date < today }));
      const stalled = ms.filter((m) => m.status === 'live' && now() - (m._at ?? 0) > 3 * 3600000).map((m) => ({ id: m.id, seriesName: m.seriesName, no: m.no, names: m.names, umpire: m.umpire, lastChange: m._at }));
      const notSetUp = (await fixtureList(store, BOARDS)).filter((x) => x.date <= addDays(today, 1) && !x.resulted && !ids.has(`${x.seriesId}-${x.no}`)).map((x) => ({ seriesId: x.seriesId, seriesName: x.seriesName, no: x.no, names: x.names, date: x.date }));
      const disputes = (await tableOr(store, 'dispute')).filter((r) => r.data.status === 'open').map((r) => ({ key: r.key, ...r.data }));
      return json(200, { notStarted, stalled, notSetUp, disputes });
    }
    if (c === 'disputes' && d && e === 'resolve' && method === 'POST') {
      const row = await store.scoreGet(d).catch(() => null);
      if (!row || row.kind !== 'dispute') return fail(404, 'not_found', 'Report not found.');
      await store.scorePut({ ...row, data: { ...row.data, status: 'resolved', note: String(req.body?.note ?? '').slice(0, 300), resolvedAt: now() }, updated_at: now(), updated_by: who.username });
      await audit('score_report_resolved', who, row.data.matchId, req, {});
      return json(200, { ok: true });
    }
    if (c === 'matches' && d && e === 'log' && method === 'GET') {
      const log = (await store.listAudit(2000)).filter((x) => x.target === d && String(x.action).startsWith('score_')).map((x) => ({ at: x.at, action: x.action, by: x.actor, detail: x.detail ?? null }));
      return json(200, { log });
    }
    if (c === 'matches' && d && e === 'digits' && method === 'GET') {
      const row = await store.scoreGet(`match-${d}`).catch(() => null);
      if (!row) return fail(404, 'not_found', 'Match not found.');
      const m = row.data;
      const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
      const lines = [['over', 'bowler', 'bowling_digits', 'part', 'batsman', 'batting_digits', 'bowler_new_digits', 'event', 'reviews'].join(',')];
      let n = 0;
      for (const en of m.log ?? []) {
        if (en.t !== 'over') continue;
        n++;
        (en.input.parts ?? []).forEach((p, i) => lines.push([n, q(en.input.bowler), q(en.input.bowlRaw), i + 1, q(p.batsman), q(p.batRaw), q(p.bowlRaw ?? ''), q(p.event ?? en.input.bowlEvent ?? ''), q(p.reviews ? JSON.stringify(p.reviews) : '')].join(',')));
      }
      return json(200, { filename: `${m.id}-digits.csv`, csv: lines.join('\n') });
    }
    if (c === 'umpire-stats' && !d && method === 'GET') {
      const ms = (await matchRows()).filter((m) => !m.practice);
      const audits = (await store.listAudit(2000)).filter((x) => String(x.action).startsWith('score_over') || x.action === 'score_undo');
      const accounts = await tableOr(store, 'umpire-account');
      return json(200, {
        umpires: accounts.map((r) => {
          const mine = ms.filter((m) => m.umpire === r.data.username);
          const fin = mine.filter((m) => m.finishedAt);
          const corrections = audits.filter((x) => x.actor === r.data.username && (x.action === 'score_over_edited' || x.action === 'score_undo')).length;
          return { username: r.data.username, name: r.data.name, assigned: mine.length, finished: fin.length, corrections, lastActive: mine.reduce((n, m) => Math.max(n, m._at ?? 0), 0) || null };
        }),
      });
    }
  }
  return null;
}
