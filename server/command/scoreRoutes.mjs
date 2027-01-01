// IOCF 2.0 website scoring: umpire accounts and (later stages) matches, scoring and availability.
// Umpire accounts live in the command_score table (key `umpire-<username>`), not in command_accounts, so the board/admin account rules are untouched.
//   POST /api/command/login { role: 'umpire', username, password }     (handled in handler.mjs with the helpers below)
//   GET    /admin/score/umpires                      the umpire accounts
//   POST   /admin/score/umpires { username, name, board? }   create one: the temporary password is shown ONCE
//   POST   /admin/score/umpires/:username/reset      a new temporary password (the umpire is signed out)
//   PATCH  /admin/score/umpires/:username { status } active | inactive
//   GET    /score/me                                 the signed-in umpire
import { generatePassword, hashPassword } from './crypto.mjs';
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { FIELD_NAMES } from '../../src/data/commandCenter/scorerCsv.mjs';
import { smKey } from './seriesMatches.mjs';
import { cleanHomeRules, mergeTallies, overInfo, rowsOfTallies, scoreOver, statTallies } from '../../src/data/commandCenter/scoring.mjs';
import { rosterOf } from './pspRoutes.mjs';
import { activeOf, formatOf, replay, viewOf } from './scoreMatch.mjs';
import { notify } from './scoreExtras.mjs';

const EDIT_MS = 24 * 3600 * 1000; // after a match is over its umpire may still correct it for 24 hours; then only the administrator
export const matchKey = (id) => `match-${id}`;

export const umpireKey = (username) => `umpire-${String(username).trim().toLowerCase()}`;
const USERNAME = /^[a-z0-9._-]{3,40}$/;

/** The row of an umpire account turned into the shape the handler expects of a signed-in account. */
export function umpireAsAccount(row) {
  const d = row.data ?? {};
  return {
    id: `u:${d.username}`, account_id: `u:${d.username}`, role: 'umpire', username: d.username, umpire_name: d.name ?? d.username,
    board_slug: null, board_name: d.board ?? null, chairman_name: null, status: d.status ?? 'active', session_version: d.sv ?? 1,
    password_hash: d.password_hash, failed_logins: d.failed_logins ?? 0, locked_until: d.locked_until ?? null, must_change: Boolean(d.must_change), row,
  };
}
export async function findUmpire(store, username) {
  const row = await store.scoreGet(umpireKey(username)).catch((e) => { if (e?.code === 'score_missing') return null; throw e; });
  return row && row.kind === 'umpire-account' ? umpireAsAccount(row) : null;
}
/** Writes changes into an umpire account's row (the password hash, counters, status). */
export async function updateUmpire(store, account, patch, by, now) {
  const row = { ...account.row, data: { ...account.row.data, ...patch }, updated_at: now(), updated_by: by };
  await store.scorePut(row);
  return umpireAsAccount(row);
}
export const publicUmpire = (r) => ({ username: r.data.username, name: r.data.name, iocfUmpire: r.data.iocfUmpire ?? null, board: r.data.board ?? null, status: r.data.status ?? 'active', createdAt: r.data.created_at ?? null, lastLoginAt: r.data.last_login_at ?? null, mustChange: Boolean(r.data.must_change) });

export async function handleScore({ req, who, store, BOARDS, loadDataset, json, fail, audit, now }) {
  const [a, b, c, d, e] = req.path;
  const method = req.method;
  const admin = who.role === 'admin';

  if (a === 'score' && b === 'me' && !c && method === 'GET') {
    if (who.role !== 'umpire') return fail(403, 'forbidden', 'This page is for umpires.');
    return json(200, { umpire: { username: who.username, name: who.umpire_name, board: who.board_name ?? null } });
  }

  // the IOCF umpires of every board, to pick from when an account is created
  if (a === 'admin' && b === 'score' && c === 'umpire-options' && !d && method === 'GET') {
    if (!admin) return fail(403, 'forbidden', 'Administrator access is required.');
    const taken = new Set();
    try {
      for (const r of await store.scoreList({ kind: 'umpire-account' })) if (r.data.iocfUmpire) taken.add(r.data.iocfUmpire);
    } catch (err) {
      if (err?.code !== 'score_missing') throw err;
    }
    const list = ((await loadDataset()).umpires ?? []).map((u) => ({ name: u.name, board: u.boardId, boardName: BOARDS.find((x) => x.slug === u.boardId)?.name ?? u.boardId, hasAccount: taken.has(u.name) }));
    return json(200, { umpires: list.sort((x, y) => x.name.localeCompare(y.name)) });
  }

  if (a === 'admin' && b === 'score' && c === 'umpires') {
    if (!admin) return fail(403, 'forbidden', 'Administrator access is required.');
    const table = async () => {
      try {
        return (await store.scoreList({ kind: 'umpire-account' }));
      } catch (err) {
        if (err?.code === 'score_missing') return null;
        throw err;
      }
    };
    if (!d && method === 'GET') {
      const rows = await table();
      if (rows === null) return fail(503, 'score_missing', 'The scoring table does not exist yet. Run server/command/scoring.sql in Supabase.');
      return json(200, { umpires: rows.map(publicUmpire).sort((x, y) => x.name.localeCompare(y.name)) });
    }
    if (!d && method === 'POST') {
      const username = String(req.body?.username ?? '').trim().toLowerCase();
      const name = String(req.body?.name ?? '').trim().slice(0, 80);
      const board = req.body?.board ? String(req.body.board) : null;
      const iocf = req.body?.iocfUmpire ? String(req.body.iocfUmpire) : null;
      if (iocf && !((await loadDataset()).umpires ?? []).some((u) => u.name === iocf)) return fail(400, 'invalid', 'This is not an IOCF umpire name.');
      if (!USERNAME.test(username)) return fail(400, 'invalid', 'The username must be 3-40 letters, numbers, dots, dashes or underscores.');
      if (!name) return fail(400, 'invalid', 'Enter the umpire’s name.');
      if (board && !BOARDS.some((x) => x.slug === board)) return fail(400, 'invalid', 'Unknown board.');
      if (await findUmpire(store, username)) return fail(409, 'exists', 'This username is already used.');
      const password = generatePassword(14);
      const row = { key: umpireKey(username), kind: 'umpire-account', data: { username, name, board, iocfUmpire: iocf, status: 'active', sv: 1, password_hash: await hashPassword(password), must_change: true, created_at: now() }, updated_at: now(), updated_by: who.username };
      await store.scorePut(row);
      await audit('umpire_account_created', who, username, req, { name, board });
      return json(201, { umpire: publicUmpire(row), password });
    }
    if (d && !e && method === 'PATCH') {
      const acc = await findUmpire(store, d);
      if (!acc) return fail(404, 'not_found', 'Umpire not found.');
      const status = req.body?.status;
      if (!['active', 'inactive'].includes(status)) return fail(400, 'invalid', 'Status must be active or inactive.');
      const next = await updateUmpire(store, acc, { status, sv: (acc.session_version ?? 1) + 1 }, who.username, now);
      await audit('umpire_account_status', who, d, req, { status });
      return json(200, { umpire: publicUmpire(next.row) });
    }
    if (d && e === 'reset' && method === 'POST') {
      const acc = await findUmpire(store, d);
      if (!acc) return fail(404, 'not_found', 'Umpire not found.');
      const password = generatePassword(14);
      const next = await updateUmpire(store, acc, { password_hash: await hashPassword(password), must_change: true, sv: (acc.session_version ?? 1) + 1, failed_logins: 0, locked_until: null }, who.username, now);
      await audit('umpire_password_reset', who, d, req);
      return json(200, { umpire: publicUmpire(next.row), password });
    }
  }

  // ---------------------------------------------------------------- matches
  const nameOf = (slug) => BOARDS.find((x) => x.slug === slug)?.name ?? slug;
  const readMatch = async (id) => {
    const row = await store.scoreGet(matchKey(id)).catch((e) => { if (e?.code === 'score_missing') return null; throw e; });
    return row && row.kind === 'score-match' ? row.data : null;
  };
  const saveMatch = (m) => { m.rev = (m.rev ?? 0) + 1; m.updatedAt = now(); return store.scorePut({ key: matchKey(m.id), kind: 'score-match', data: m, updated_at: now(), updated_by: who.username }); };
  const allMatches = async () => {
    try {
      return (await store.scoreList({ kind: 'score-match' })).map((r) => r.data);
    } catch (err) {
      if (err?.code === 'score_missing') return [];
      throw err;
    }
  };
  const FINISHED = ['done', 'walkover', 'not_played', 'manual'];
  /** May this person change the match right now? The administrator always; its assigned umpire while it is on and for 24 hours after it ends. */
  const canScore = (m) => {
    if (admin) return true;
    if (who.role !== 'umpire' || m.umpire !== who.username) return false;
    if (['walkover', 'not_played', 'manual'].includes(m.status)) return false;
    return m.status !== 'done' || now() - (m.finishedAt ?? 0) <= EDIT_MS;
  };
  const canSee = (m) => admin || (who.role === 'umpire' && m.umpire === who.username);
  const summary = (m) => {
    const v = viewOf(m);
    return { id: m.id, seriesId: m.seriesId, seriesName: m.seriesName, no: m.no, names: m.names, teams: m.teams, format: m.formatLabel, date: m.date, umpire: m.umpire, practice: Boolean(m.practice), status: v.status, result: v.result?.text ?? m.manualResult?.text ?? null, editable: canScore(m) };
  };
  const refresh = (m) => {
    const r = replay(m);
    if (r.error) return r;
    if (!FINISHED.includes(m.status) || m.status === 'done') {
      const was = m.status;
      m.status = r.status;
      if (r.status === 'done' && was !== 'done') m.finishedAt = now();
      if (r.status !== 'done') m.finishedAt = null;
    }
    return r;
  };
  const squadNames = (m, idx) => (m.squads?.[m.teams[idx]] ?? []).map((p) => p.name);
  const clean = (v, n = 60) => String(v ?? '').trim().slice(0, n);
  /** Only the fields the scoring engine reads, from what the browser sent. */
  const cleanOver = (m, act, input) => {
    const batNames = new Set(squadNames(m, act.batting));
    const bowlNames = new Set(squadNames(m, act.bowling));
    const bowler = clean(input?.bowler);
    if (!bowlNames.has(bowler)) return { error: `${bowler || 'The bowler'} is not in the ${m.names[act.bowling]} squad.` };
    const parts = [];
    for (const p of Array.isArray(input?.parts) ? input.parts.slice(0, 12) : []) {
      const batsman = clean(p?.batsman);
      if (!batNames.has(batsman)) return { error: `${batsman || 'The batsman'} is not in the ${m.names[act.batting]} squad.` };
      const part = { batsman, batRaw: clean(p?.batRaw, 40) };
      if (['T1', 'T2', 'BA5', 'BA7', 'RH'].includes(p?.event)) part.event = p.event;
      if (p?.bowler && clean(p.bowler) !== bowler) {
        if (!bowlNames.has(clean(p.bowler))) return { error: `${clean(p.bowler)} is not in the ${m.names[act.bowling]} squad.` };
        part.bowler = clean(p.bowler);
      }
      if (p?.bowlRaw !== undefined) part.bowlRaw = clean(p.bowlRaw, 40); // the bowler's new digits for the balls that are left
      if (p?.reviews && typeof p.reviews === 'object') part.reviews = Object.fromEntries(Object.entries(p.reviews).slice(0, 12).map(([k, v]) => [String(k), [Number(v?.[0]) === 1 ? 1 : 0, Number(v?.[1]) === 1 ? 1 : 0]]));
      parts.push(part);
    }
    const out = { bowler, bowlRaw: clean(input?.bowlRaw, 40), parts };
    if (['B6', 'B8'].includes(input?.bowlEvent)) out.bowlEvent = input.bowlEvent;
    return { input: out };
  };

  /** After a match changes: the series statistics, the match details the umpire ranking reads, and the series result are worked out again from every finished match. */
  const AUTO_NOTE = 'Worked out from the matches scored on the website.';
  const settle = async (seriesId) => {
    try {
      if (!seriesId) return; // a practice match belongs to no series
      const series = await store.seriesGet(seriesId);
      if (!series) return;
      const ms = (await allMatches()).filter((x) => x.seriesId === seriesId);
      const winnerOf = (x) => (x.status === 'done' ? replay(x).result?.winner : ['walkover', 'manual'].includes(x.status) ? x.manualResult?.winner : null);
      const closed = ms.filter((x) => ['done', 'walkover', 'manual'].includes(x.status));
      // 1. player statistics (a CSV the administrator uploaded for this series is never overwritten)
      const done = ms.filter((x) => x.status === 'done');
      const key = `site-${seriesId}`;
      const existing = await store.statsGet(key).catch(() => null);
      if (!existing || existing.uploaded_by === 'website-scoring') {
        if (done.length) {
          const rows = rowsOfTallies(mergeTallies(done.map((x) => { const r = replay(x); return statTallies(x.names, r.main, { pom: x.mom }); })));
          await store.statsPut({ key, kind: 'site', name: series.name, title: series.name, tour: '', players: rows.length, fields: FIELD_NAMES, rows, uploaded_at: now(), uploaded_by: 'website-scoring' });
        } else if (existing) await store.statsDelete(key);
      }
      // 2. the match details (winner, umpire, Man of the Match) that the umpire ranking and the series pages read
      const row = await store.auctionGet(smKey(seriesId)).catch(() => null);
      const details = { ...(row?.data?.matches ?? {}) };
      for (const x of ms) {
        const w = winnerOf(x);
        if (!closed.includes(x)) { if (details[x.no]?.auto) delete details[x.no]; continue; }
        const acc = await findUmpire(store, x.umpire);
        const entry = { auto: true, ...(typeof w === 'number' ? { winner: { board: x.teams[w], name: x.names[w] } } : {}) };
        const iocf = acc?.row?.data?.iocfUmpire;
        if (iocf) entry.umpire = { name: iocf, board: ((await loadDataset()).umpires ?? []).find((u) => u.name === iocf)?.boardId ?? null };
        if (x.mom) for (const slug of x.teams) { const p = (x.squads?.[slug] ?? []).find((q) => q.name === x.mom); if (p) entry.mom = { key: p.key, name: p.name, board: slug }; }
        if (!details[x.no] || details[x.no].auto) details[x.no] = entry;
      }
      await store.auctionPut({ key: smKey(seriesId), kind: 'series-match', data: { seriesId, matches: details }, updated_at: now(), updated_by: 'website-scoring' });
      // 3. the series result: all matches played (bilateral: the majority) or the final (tri/quadrilateral)
      let result = null;
      const wins = {};
      for (const x of closed) { const w = winnerOf(x); if (typeof w === 'number') wins[x.teams[w]] = (wins[x.teams[w]] ?? 0) + 1; }
      if (series.series_type === 'bilateral') {
        if (closed.length >= series.matches) {
          const [t1, t2] = [series.host, series.opponents[0]];
          result = (wins[t1] ?? 0) === (wins[t2] ?? 0) ? 'draw' : (wins[t1] ?? 0) > (wins[t2] ?? 0) ? t1 : t2;
        }
      } else {
        const fin = ms.find((x) => x.no === series.matches);
        const w = fin && closed.includes(fin) ? winnerOf(fin) : null;
        if (typeof w === 'number') result = fin.teams[w];
      }
      if (series.result_winner && series.result_note !== AUTO_NOTE) return; // a result the administrator recorded by hand stays
      if (result && result !== series.result_winner) await store.seriesUpdate(seriesId, { result_winner: result, result_note: AUTO_NOTE, result_at: now(), updated_at: now() });
      else if (!result && series.result_winner) await store.seriesUpdate(seriesId, { result_winner: null, result_note: null, result_at: null, updated_at: now() });
    } catch (err) {
      console.error('[command-center] scoring settle:', err instanceof Error ? err.message : err);
    }
  };
  const mine = (m) => (admin ? true : who.role === 'umpire' && m.umpire === who.username);

  // a practice match: the umpire's own board players split into two teams, 5 overs 5 wickets; only for practising the scoring, it counts for nothing
  if (a === 'score' && b === 'practice' && !c && method === 'POST') {
    if (who.role !== 'umpire') return fail(403, 'forbidden', 'Practice matches are for umpires.');
    const slug = who.board_name;
    if (!slug || !BOARDS.some((x) => x.slug === slug)) return fail(400, 'no_board', 'Your account has no home board, so there are no players to practise with. Ask the administrator to set it.');
    const pool = rosterOf(await loadDataset(), slug).players.map((p) => ({ key: p.key, name: p.name }));
    if (pool.length < 10) return fail(400, 'few_players', 'Your board has fewer than 10 players on the site.');
    const mixed = [...pool].sort(() => Math.random() - 0.5).slice(0, Math.min(pool.length, 12) - (Math.min(pool.length, 12) % 2));
    const half = mixed.length / 2;
    const names = [`${nameOf(slug)} Red`, `${nameOf(slug)} Blue`];
    const id = `practice-${who.username}-${now()}`;
    const m = { id, practice: true, seriesId: null, seriesName: 'Practice match', no: 1, teams: ['practice-red', 'practice-blue'], names, squads: { 'practice-red': mixed.slice(0, half), 'practice-blue': mixed.slice(half) }, format: 'club', cfgOver: { overs: 5, wickets: 5 }, formatLabel: 'Practice 5/5', homeRules: [], umpire: who.username, date: new Date(now() + 330 * 60000).toISOString().slice(0, 10), toss: null, log: [], redo: [], status: 'scheduled', createdAt: now() };
    await saveMatch(m);
    return json(201, { match: summary(m) });
  }
  if (a === 'score' && b === 'matches' && c && !d && method === 'DELETE') {
    const m = await readMatch(c);
    if (!m || !m.practice || !canSee(m)) return fail(404, 'not_found', 'Practice match not found.');
    await store.scoreDelete(matchKey(m.id));
    return json(200, { ok: true });
  }

  if (a === 'score' && b === 'matches' && !c && method === 'GET') {
    if (!admin && who.role !== 'umpire') return fail(403, 'forbidden', 'This page is for umpires.');
    const list = (await allMatches()).filter(mine).map(summary).sort((x, y) => String(x.date ?? '').localeCompare(String(y.date ?? '')));
    return json(200, { matches: list });
  }
  if (a === 'score' && b === 'matches' && c && (admin || who.role === 'umpire')) {
    const m = await readMatch(c);
    if (!m) return fail(404, 'not_found', 'Match not found.');
    if (!canSee(m)) return fail(403, 'forbidden', 'This match is not assigned to you.');
    const respond = (extra = {}) => json(200, { match: { ...viewOf(m, { digits: true }), rev: m.rev ?? 0, editable: canScore(m), squads: m.squads, info: nextInfo(m), pending: pendingOf(m) }, ...extra });
    const pendingOf = (mm) => {
      if (!mm.pending) return null;
      const r = replay(mm);
      const act = r.error ? null : activeOf(mm, r);
      if (!act) return null;
      const t = scoreOver(act.cfg, act.state, mm.pending);
      return t.needs === 'batsman' ? { input: mm.pending, bowler: mm.pending.bowler, bowlRaw: mm.pending.bowlRaw, parts: mm.pending.parts.map((p) => p.batsman), score: { runs: act.state.runs + t.balls.reduce((n, x) => n + x.runs, 0), wickets: act.state.wickets + t.balls.filter((x) => x.out).length, balls: act.state.balls + t.balls.filter((x) => !x.noBall).length }, balls: t.balls.map((x) => ({ runs: x.runs, out: Boolean(x.out), batsman: x.batsman })), remaining: t.remaining, notes: t.notes ?? [] } : null;
    };
    const nextInfo = (mm) => {
      const r = replay(mm);
      const act = r.error ? null : activeOf(mm, r);
      return act ? { ...overInfo(act.cfg, act.state.overs.length + 1, act.state), battingSquad: squadNames(mm, act.batting), bowlingSquad: squadNames(mm, act.bowling), out: Object.values(act.state.batters).filter((x) => x.out).map((x) => x.name), injured: act.state.injured, bowlerBalls: Object.fromEntries(Object.values(act.state.bowlers).map((x) => [x.name, x.balls])), lastBowler: act.state.overs.at(-1)?.bowler ?? null, atCrease: (() => { const b = act.state.overs.at(-1)?.balls.filter((x) => x.kind !== 'retired').at(-1); return b && !b.out && !act.state.batters[b.batsman]?.out ? b.batsman : null; })() } : null;
    };
    if (!d && method === 'GET') return respond();
    if (method !== 'POST' && method !== 'PUT') return null;
    if (!canScore(m)) return fail(403, 'forbidden', 'Only the administrator can change this match now.');
    if (['walkover', 'not_played', 'manual'].includes(m.status)) return fail(409, 'closed', 'This match has been closed by the administrator.');
    const write = async (action, detail) => {
      m.pending = null; // a half-entered over is dropped by anything but the next step of that over
      const wasDone = m.status === 'done';
      const r = refresh(m);
      if (r.error) return fail(400, 'invalid', r.error);
      m.updatedBy = who.username;
      await saveMatch(m);
      await settle(m.seriesId);
      if (!wasDone && m.status === 'done' && !m.practice) await notify(store, now, ['admin', `umpire:${m.umpire}`, ...m.teams.map((t) => `board:${t}`)], 'Match finished', `${m.names[0]} v ${m.names[1]} (${m.seriesName}, match ${m.no}): ${viewOf(m).result?.text ?? 'finished'}.`, `match/${m.id}`);
      await audit(action, who, m.id, req, detail);
      return respond();
    };
    if (d === 'toss' && method === 'POST') {
      const winner = Number(req.body?.winner);
      const choice = req.body?.choice;
      if (![0, 1].includes(winner) || !['bat', 'bowl'].includes(choice)) return fail(400, 'invalid', 'Choose who won the toss and what they chose.');
      if (m.toss && !admin) return fail(409, 'toss_done', 'The toss is already entered. Only the administrator can change it.');
      if ((m.log ?? []).length && !admin) return fail(409, 'toss_done', 'Scoring has started.');
      const before = m.toss;
      m.toss = { winner, choice };
      const r = replay(m);
      if (r.error) { m.toss = before; return fail(400, 'invalid', 'This toss does not fit the overs already entered.'); }
      return write('score_toss', { winner, choice });
    }
    const ro = replay(m);
    if (ro.error) return fail(409, 'invalid', ro.error);
    const act = activeOf(m, ro);
    if (d === 'over' && method === 'POST') {
      if (req.body?.rev !== undefined && Number(req.body.rev) !== (m.rev ?? 0)) return fail(409, 'stale', 'This match was changed on another device. Refresh the page and check it before you continue.');
      if (!m.toss) return fail(409, 'toss', 'Enter the toss first.');
      if (!act) return fail(409, 'over', 'The match is over.');
      const ci = cleanOver(m, act, req.body);
      if (ci.error) return fail(400, 'invalid', ci.error);
      const trial = scoreOver(act.cfg, act.state, ci.input);
      if (trial.error) return fail(400, 'invalid', trial.error);
      if (trial.needs) {
        // a wicket mid-over: what happened so far is kept (and shown), and the next batsman is asked for; a Review is asked for on the same form
        const extra = { needs: trial.needs, remaining: trial.remaining ?? null, positions: trial.positions ?? null, notes: trial.notes ?? [] };
        if (trial.needs === 'batsman') {
          m.pending = ci.input;
          await saveMatch(m);
        }
        return respond(extra);
      }
      m.log = [...(m.log ?? []), { t: 'over', input: ci.input }];
      m.redo = [];
      const out = await write('score_over', { over: trial.over.no });
      return out;
    }
    if (d === 'powerplay' && method === 'POST') {
      if (!act) return fail(409, 'over', 'The match is over.');
      m.log = [...(m.log ?? []), { t: 'pp', kind: req.body?.kind, start: Number(req.body?.start) }];
      const r = replay(m);
      if (r.error) { m.log.pop(); return fail(400, 'invalid', r.error); }
      m.redo = [];
      return write('score_powerplay', { kind: req.body?.kind, start: req.body?.start });
    }
    if (d === 'end' && method === 'POST') {
      if (!act) return fail(409, 'over', 'The match is over.');
      if (m.pending) return fail(409, 'pending', 'Finish or cancel the over in progress first.');
      m.log = [...(m.log ?? []), { t: 'end' }];
      m.redo = [];
      return write('score_declared', {});
    }
    if (d === 'cancel' && method === 'POST') {
      m.pending = null;
      await saveMatch(m);
      return respond();
    }
    if (d === 'undo' && method === 'POST' && m.pending) {
      m.pending = null; // undo of a half-entered over: only that over is dropped
      await saveMatch(m);
      return respond();
    }
    if (d === 'undo' && method === 'POST') {
      if (!(m.log ?? []).length) return fail(409, 'empty', 'Nothing to undo.');
      m.redo = [...(m.redo ?? []), m.log.pop()];
      m.status = 'live';
      return write('score_undo', {});
    }
    if (d === 'redo' && method === 'POST') {
      if (!(m.redo ?? []).length) return fail(409, 'empty', 'Nothing to redo.');
      m.log = [...(m.log ?? []), m.redo.pop()];
      const r = replay(m);
      if (r.error) { m.redo.push(m.log.pop()); return fail(400, 'invalid', r.error); }
      return write('score_redo', {});
    }
    if (d === 'over' && e !== undefined && method === 'PUT') {
      // correct an earlier over: it replaces that entry, and the whole match is worked out again; refused if a later over no longer fits
      const at = Number(e);
      const overs = (m.log ?? []).map((x, k) => [x, k]).filter(([x]) => x.t === 'over');
      const target = overs[at];
      if (!target) return fail(404, 'not_found', 'There is no such over.');
      const probe = { ...m, log: m.log.slice(0, target[1]) };
      const rr = replay(probe);
      const ai = rr.error ? null : activeOf(probe, rr);
      if (!ai) return fail(400, 'invalid', 'This over cannot be edited.');
      const ci = cleanOver(m, ai, req.body);
      if (ci.error) return fail(400, 'invalid', ci.error);
      const backup = m.log;
      m.log = m.log.map((x, k) => (k === target[1] ? { t: 'over', input: ci.input } : x));
      const r = replay(m);
      if (r.error) { m.log = backup; return fail(400, 'invalid', `This change does not fit: ${r.error}`); }
      m.redo = [];
      return write('score_over_edited', { over: at + 1 });
    }
    if (d === 'mom' && method === 'POST') {
      if (ro.status !== 'done') return fail(409, 'over', 'The match is not over yet.');
      const name = clean(req.body?.player);
      const all = [...squadNames(m, 0), ...squadNames(m, 1)];
      if (!all.includes(name)) return fail(400, 'invalid', 'Choose a player of the match.');
      m.mom = name;
      return write('score_mom', { name });
    }
    return null;
  }

  // ---------------------------------------------------------------- administrator: set up and close matches
  if (a === 'admin' && b === 'score' && c === 'matches') {
    if (!admin) return fail(403, 'forbidden', 'Administrator access is required.');
    if (!d && method === 'GET') return json(200, { matches: (await allMatches()).filter((x) => !x.practice).map(summary) });
    if (!d && method === 'POST') {
      const seriesId = String(req.body?.seriesId ?? '');
      const no = Number(req.body?.no);
      const series = await store.seriesGet(seriesId);
      if (!series || series.status !== 'accepted') return fail(400, 'invalid', 'Choose a series that has been accepted.');
      const fx = buildFixtures(series.series_type, [series.host, ...series.opponents], series.matches, series.final_teams).find((f) => f.no === no);
      if (!fx) return fail(400, 'invalid', 'This series has no such match.');
      const slugs = [series.host, ...series.opponents];
      const teams = fx.teams ?? (Array.isArray(req.body?.teams) ? req.body.teams.map(String) : []);
      if (teams.length !== 2 || teams[0] === teams[1] || teams.some((t) => !slugs.includes(t))) return fail(400, 'invalid', 'Choose the two boards that play this match.');
      const id = `${seriesId}-${no}`;
      if (await readMatch(id)) return fail(409, 'exists', 'This match is already set up.');
      const ump = await findUmpire(store, String(req.body?.umpire ?? ''));
      if (!ump || ump.status !== 'active') return fail(400, 'invalid', 'Choose an umpire with an active account.');
      if (ump.board_name && teams.includes(ump.board_name)) return fail(400, 'conflict', 'An international match cannot be scored by an umpire of a board that plays it.');
      const dataset = await loadDataset();
      const squads = {};
      for (const slug of teams) {
        const sq = series.squads?.[slug] ?? [];
        const roster = rosterOf(dataset, slug).players;
        const names = new Map(roster.map((p) => [p.key, p.name]));
        squads[slug] = (sq.length ? sq : roster).map((p) => ({ key: p.key, name: names.get(p.key) ?? p.name }));
        if (!squads[slug].length) return fail(400, 'invalid', `${nameOf(slug)} has no players on the site.`);
      }
      const f = formatOf(series);
      const m = { id, seriesId, seriesName: series.name, no, teams, names: teams.map(nameOf), squads, format: f.format, cfgOver: f.cfgOver, formatLabel: series.club_format ? `Club ${series.club_format.replace('-', '/')}` : series.format, homeRules: f.format === 'club' ? cleanHomeRules(req.body?.homeRules, f.cfgOver.overs ?? 8) : null, umpire: ump.username, date: series.dates?.[no - 1] ?? null, toss: null, log: [], redo: [], status: 'scheduled', createdAt: now() };
      await saveMatch(m);
      await audit('score_match_created', who, id, req, { umpire: ump.username });
      await notify(store, now, [`umpire:${ump.username}`, ...teams.map((t) => `board:${t}`)], 'Match set up', `${m.names[0]} v ${m.names[1]} (${m.seriesName}, match ${no})${m.date ? ` on ${m.date}` : ''}. Umpire: ${ump.account_name ?? ump.username}.`, `match/${id}`);
      return json(201, { match: summary(m) });
    }
    if (d && !e && method === 'PATCH') {
      const m = await readMatch(d);
      if (!m) return fail(404, 'not_found', 'Match not found.');
      if (req.body?.umpire !== undefined) {
        const ump = await findUmpire(store, String(req.body.umpire));
        if (!ump || ump.status !== 'active') return fail(400, 'invalid', 'Choose an umpire with an active account.');
        if (ump.board_name && m.teams.includes(ump.board_name)) return fail(400, 'conflict', 'An international match cannot be scored by an umpire of a board that plays it.');
        if (ump.username !== m.umpire) await notify(store, now, [`umpire:${ump.username}`, ...m.teams.map((t) => `board:${t}`)], 'Umpire assigned', `${ump.row.data.name} will score ${m.names[0]} v ${m.names[1]} (${m.seriesName}, match ${m.no}).`, `match/${m.id}`);
        m.umpire = ump.username;
      }
      if (req.body?.homeRules !== undefined && m.format === 'club' && !(m.log ?? []).length) m.homeRules = cleanHomeRules(req.body.homeRules, m.cfgOver?.overs ?? 8);
      await saveMatch(m);
      await audit('score_match_changed', who, d, req, { umpire: m.umpire });
      return json(200, { match: summary(m) });
    }
    if (d && e && method === 'POST') {
      const m = await readMatch(d);
      if (!m) return fail(404, 'not_found', 'Match not found.');
      const reason = clean(req.body?.reason, 200);
      if (e === 'walkover') {
        const w = m.teams.indexOf(String(req.body?.winner));
        if (w < 0) return fail(400, 'invalid', 'Choose the team that wins the walkover.');
        m.status = 'walkover';
        m.manualResult = { winner: w, winnerName: m.names[w], text: `${m.names[w]} won by walkover`, reason, kind: 'walkover' };
      } else if (e === 'notplayed') {
        m.status = 'not_played';
        m.manualResult = { winner: null, text: 'Not played (rescheduled)', reason, kind: 'not_played' };
      } else if (e === 'result') {
        const w = m.teams.indexOf(String(req.body?.winner));
        if (w < 0 || !reason) return fail(400, 'invalid', 'Choose the winner and give the reason.');
        m.status = 'manual';
        m.manualResult = { winner: w, winnerName: m.names[w], text: clean(req.body?.text, 120) || `${m.names[w]} won`, reason, kind: 'manual' };
      } else if (e === 'reopen') {
        if (!FINISHED.includes(m.status)) return fail(409, 'invalid', 'This match is not closed.');
        m.manualResult = null;
        m.status = 'scheduled';
        refresh(m);
      } else return null;
      m.finishedAt ??= now();
      await saveMatch(m);
      await settle(m.seriesId);
      await audit(`score_match_${e}`, who, d, req, { reason });
      return json(200, { match: summary(m) });
    }
  }

  return null;
}

/** Public pages: the matches being scored and the scorecards (never the digits). */
export async function handlePublicScore({ req, store, json, fail }) {
  const [a, b, c, d] = req.path;
  if (!(a === 'public' && b === 'score' && c === 'matches' && !d && req.method === 'GET') && !(a === 'public' && b === 'score' && c === 'match' && d && req.method === 'GET')) return null;
  const read = async () => {
    try {
      return (await store.scoreList({ kind: 'score-match' })).filter((r) => !r.data.practice).map((r) => r.data);
    } catch (err) {
      if (err?.code === 'score_missing') return [];
      throw err;
    }
  };
  if (c === 'match') {
    const m = (await read()).find((x) => x.id === d);
    if (!m) return fail(404, 'not_found', 'Match not found.');
    const v = viewOf(m);
    return json(200, { match: v }, { 'cache-control': 'public, max-age=10, s-maxage=10' });
  }
  const list = (await read()).map((m) => { const v = viewOf(m); return { id: m.id, seriesName: m.seriesName, no: m.no, names: m.names, format: m.formatLabel, date: m.date, status: v.status, result: v.result?.text ?? null, score: (v.innings ?? []).map((i) => `${i.runs}/${i.wickets}`) }; });
  return json(200, { matches: list }, { 'cache-control': 'public, max-age=10, s-maxage=10' });
}
