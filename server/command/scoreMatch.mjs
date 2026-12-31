// A scored match = who plays, the toss, and a LOG of everything the umpire entered. The whole match is worked out again from the log every
// time (replay), which is what makes undo, redo and the correction of an earlier over simple and safe. Pure functions: no store, no clock.
//
//   match = { teams: [slugA, slugB], names: [A, B], format, cfgOver, toss: { winner: 0|1, choice: 'bat'|'bowl' } | null, log: [entry], redo: [entry] }
//   entry = { t: 'over', input } | { t: 'pp', kind, start } | { t: 'end' }       (input as in scoring.mjs scoreOver)
import { endInnings, makeConfig, matchOutcome, momSuggestions, newInnings, scoreOver, setPowerplay, superOverConfig } from '../../src/data/commandCenter/scoring.mjs';

const FORMAT_OF = { CLUB: 'club', T10: 't10', T20: 't20', TEST: 'test', ODI: 'odi', L4I: 'basic' };
/** The scoring format of a series: its format name (and the club size such as "5-5") turned into engine settings. */
export function formatOf(series) {
  const format = FORMAT_OF[String(series.format ?? '').toUpperCase()] ?? 'basic';
  const over = {};
  if (format === 'club' && /^(\d+)-(\d+)$/.test(series.club_format ?? '')) {
    const [, o, w] = /^(\d+)-(\d+)$/.exec(series.club_format);
    over.overs = Number(o);
    over.wickets = Number(w);
  }
  return { format, cfgOver: over };
}

const cfgOf = (m) => makeConfig(m.format, { ...(m.cfgOver ?? {}), homeRules: m.homeRules ?? undefined });

/** Works the match out from its log. Returns { status, cfg, main, rounds, cur, result, needsToss } or { error, at } when an entry does not fit. */
export function replay(m) {
  const cfg = cfgOf(m);
  const out = { cfg, main: [], rounds: [], cur: null, result: null, status: 'scheduled', soCfg: null };
  if (!m.toss) return { ...out, status: 'toss' };
  const bats = m.toss.choice === 'bat' ? m.toss.winner : 1 - m.toss.winner;
  out.main.push({ batting: bats, state: newInnings(cfg, { no: 1 }) });
  let cur = out.main[0];
  let phase = 'main';
  out.status = 'live';
  const soCfg = superOverConfig(cfg);
  const advance = () => {
    if (!cur.state.ended) return;
    if (phase === 'main') {
      const need = cfg.format === 'test' ? 4 : 2;
      if (out.main.length < need) {
        const n = out.main.length;
        const batting = cfg.format === 'test' ? out.main[n % 2 === 0 ? 0 : 1].batting : 1 - cur.batting;
        let target = null;
        if (cfg.format === 'test' && n === 3) {
          const own = out.main.filter((x) => x.batting === batting).reduce((s, x) => s + x.state.runs, 0);
          const opp = out.main.filter((x) => x.batting !== batting).reduce((s, x) => s + x.state.runs, 0);
          target = opp - own + 1;
        } else if (cfg.format !== 'test') target = cur.state.runs + 1;
        cur = { batting, state: { ...newInnings(cfg, { no: n + 1, target }) } };
        out.main.push(cur);
        return;
      }
      const o = matchOutcome(cfg, m.names, out.main);
      if (o.winner === 'tie' && cfg.format !== 'test') {
        phase = 'so';
        out.soCfg = soCfg;
        const first = out.main[1].batting; // the side that batted second bats first in the Super Over
        const round = [{ batting: first, state: newInnings(soCfg, { no: 1 }) }];
        out.rounds.push(round);
        cur = round[0];
      } else {
        out.result = { winner: o.winner, text: o.text, totals: o.totals, bySuperOver: false };
        out.status = 'done';
        cur = null;
      }
      return;
    }
    // Super Over
    const round = out.rounds[out.rounds.length - 1];
    if (round.length < 2) {
      const next = { batting: 1 - cur.batting, state: newInnings(soCfg, { no: 2, target: cur.state.runs + 1 }) };
      round.push(next);
      cur = next;
      return;
    }
    const a = round[0].state.runs;
    const b = round[1].state.runs;
    if (a === b) {
      const first = 1 - round[0].batting;
      const nr = [{ batting: first, state: newInnings(soCfg, { no: 1 }) }];
      out.rounds.push(nr);
      cur = nr[0];
      return;
    }
    const w = a > b ? round[0].batting : round[1].batting;
    out.result = { winner: w, text: `${m.names[w]} won in a Super Over`, totals: [out.main.filter((x) => x.batting === 0).reduce((s, x) => s + x.state.runs, 0), out.main.filter((x) => x.batting === 1).reduce((s, x) => s + x.state.runs, 0)], bySuperOver: true };
    out.status = 'done';
    cur = null;
  };
  const cfgNow = () => (phase === 'so' ? soCfg : cfg);
  for (let i = 0; i < (m.log ?? []).length; i++) {
    const e = m.log[i];
    if (!cur) return { error: 'The match is already over.', at: i };
    let r;
    if (e.t === 'over') r = scoreOver(cfgNow(), cur.state, e.input);
    else if (e.t === 'pp') r = setPowerplay(cfgNow(), cur.state, e.kind, e.start);
    else if (e.t === 'end') r = { ok: true, innings: endInnings(cfgNow(), cur.state, 'declared') };
    else r = { error: 'Unknown entry.' };
    if (!r.ok) return { error: r.error ?? 'This over does not fit (the digits need more information).', at: i, needs: r.needs };
    cur.state = r.innings;
    advance();
  }
  out.cur = cur;
  out.phase = phase;
  return out;
}

/** The innings the umpire is scoring now: batting and bowling team names, the config of this phase. */
export function activeOf(m, r) {
  if (!r.cur) return null;
  const cfg = r.phase === 'so' ? r.soCfg : r.cfg;
  return { cfg, batting: r.cur.batting, bowling: 1 - r.cur.batting, state: r.cur.state, no: r.cur.state.no, superOver: r.phase === 'so' };
}

const publicBall = (b) => ({ runs: b.runs, out: Boolean(b.out), batsman: b.batsman, bowler: b.bowler, kind: b.kind });
/** An innings for people who may NOT see the digits: scores, figures, how each over went; never the digits sent. */
export function publicInnings(i, names) {
  const st = i.state;
  return {
    no: st.no, batting: names[i.batting], bowling: names[1 - i.batting], runs: st.runs, wickets: st.wickets, balls: st.balls, ended: st.ended, endReason: st.endReason, target: st.target, superOver: st.superOver,
    batters: st.order.map((n) => { const b = st.batters[n]; return { name: n, runs: b.runs, balls: b.balls, fours: b.fours, sixes: b.sixes, out: b.out, how: b.how, bowler: b.bowler }; }),
    bowlers: Object.values(st.bowlers).map((b) => ({ name: b.name, balls: b.balls, runs: b.runs, wickets: b.wickets, maidens: b.maidens })),
    fall: st.fall,
    overs: st.overs.map((o) => ({ no: o.no, bowler: o.bowler, runs: o.runs, wickets: o.wickets, rule: o.rule || null, balls: o.balls.map(publicBall) })),
  };
}

/** The view of a match: `digits` adds the raw digit record (administrator / the scoring umpire only). */
export function viewOf(m, { digits = false } = {}) {
  const r = replay(m);
  const base = { id: m.id, seriesId: m.seriesId, no: m.no, teams: m.teams, names: m.names, format: m.format, formatLabel: m.formatLabel ?? m.format, status: m.status ?? 'scheduled', umpire: m.umpire ?? null, toss: m.toss ?? null, date: m.date ?? null, homeRules: m.homeRules ?? null };
  if (r.error) return { ...base, error: r.error };
  const all = [...r.main, ...r.rounds.flat()];
  const statusNow = m.status && !['scheduled', 'toss', 'live', 'done'].includes(m.status) ? m.status : r.status;
  const act = activeOf(m, r);
  return {
    ...base,
    status: statusNow,
    cfg: { overs: r.cfg.overs, wickets: r.cfg.wickets, ballsPerOver: r.cfg.ballsPerOver, maxOversPerBowler: r.cfg.maxOversPerBowler, label: r.cfg.label },
    innings: r.main.map((i) => publicInnings(i, m.names)),
    superOvers: r.rounds.map((round) => round.map((i) => publicInnings(i, m.names))),
    result: m.manualResult ?? (r.result ? { ...r.result, winnerName: r.result.winner === 'tie' ? null : m.names[r.result.winner] } : null),
    current: act ? { batting: m.names[act.batting], bowling: m.names[act.bowling], inningsNo: act.no, superOver: act.superOver, overNo: act.state.overs.length + 1, ballsPerOver: act.cfg.ballsPerOver } : null,
    mom: m.mom ?? null,
    momSuggestions: r.status === 'done' ? momSuggestions(m.names, r.main, r.result?.winner ?? null) : [],
    canUndo: (m.log ?? []).length > 0,
    canRedo: (m.redo ?? []).length > 0,
    ...(digits ? { digitLog: (m.log ?? []).filter((e) => e.t === 'over').map((e) => e.input), allInnings: all.length } : {}),
  };
}
