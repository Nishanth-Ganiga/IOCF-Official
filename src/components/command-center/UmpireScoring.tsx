import { useState } from 'react';
import { api, type ScoreInnings, type ScoreMatchView, type ScoreOverInput, type ScoreOverInfo } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, useLoad } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
type Part = { batsman: string; batRaw: string; event: string };
const EVENTS: [string, string][] = [['', 'Plays normally'], ['T1', 'T1 · timed out (out, no ball)'], ['T2', 'T2 · bowler late (6 a ball)'], ['BA5', 'BA5 · edited message (out)'], ['BA7', 'BA7 · deleted message (out)'], ['RH', 'RH · retired hurt']];
const oversText = (balls: number, per: number) => `${Math.floor(balls / per)}.${balls % per}`;

function ruleText(i: ScoreOverInfo): string {
  const t: string[] = [];
  if (i.bowlMin) t.push(`the bowler needs at least ${i.bowlMin} zeros`);
  if (i.batExact !== null) t.push(`the batsman must send exactly ${i.batExact} zeros (one more is OUT)`);
  else {
    if (i.batMin) t.push(`the batsman needs at least ${i.batMin} zeros`);
    if (i.batMax !== null) t.push(`the batsman may send at most ${i.batMax} zeros (one more is OUT)`);
  }
  if (i.zeroCap !== null) t.push(`at most ${i.zeroCap} batting zeros an over (extra zeros go to a Review)`);
  if (i.death) t.push('Death overs: a bowling zero gives 36 runs, a batting zero is OUT on the last ball');
  return t.join('; ');
}

function Card({ inn, per }: { inn: ScoreInnings; per: number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-ink p-4">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-bone">{inn.superOver ? 'Super Over · ' : ''}{inn.batting}</span>
        <span className="text-xl font-semibold" style={{ color: GOLD }}>{inn.runs}/{inn.wickets} <span className="text-sm text-mist">({oversText(inn.balls, per)} ov)</span></span>
      </p>
      {inn.target !== null && <p className="text-xs text-smoke">Target {inn.target}</p>}
      <table className="mt-2 w-full text-left text-xs text-mist">
        <tbody>
          {inn.batters.map((b) => (
            <tr key={b.name}><td className="py-0.5 text-bone">{b.name}{b.out ? '' : '*'}</td><td>{b.out ? (b.how ?? 'out') : 'not out'}</td><td className="text-right">{b.runs} ({b.balls})</td></tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-smoke">{inn.bowlers.map((w) => `${w.name} ${oversText(w.balls, per)}-${w.maidens}-${w.runs}-${w.wickets}`).join(' · ')}</p>
      {inn.overs.length > 0 && (
        <p className="mt-2 text-[11px] leading-relaxed text-smoke">
          {inn.overs.map((o) => <span key={o.no} className="mr-3 inline-block">Ov {o.no}: {o.balls.map((b) => (b.out ? 'W' : b.runs)).join(' ')}{o.rule ? ' ⚑' : ''}</span>)}
        </p>
      )}
    </div>
  );
}

function OverForm({ m, onDone, id }: { m: ScoreMatchView; id: string; onDone: (m: ScoreMatchView) => void }) {
  const info = m.info!;
  const [bowler, setBowler] = useState('');
  const [bowlRaw, setBowlRaw] = useState('');
  const [bowlEvent, setBowlEvent] = useState('');
  const [parts, setParts] = useState<Part[]>([{ batsman: '', batRaw: '', event: '' }]);
  const [reviews, setReviews] = useState<Record<string, [number, number]>>({});
  const [need, setNeed] = useState<{ needs: string; remaining: number | null; positions: number[] | null } | null>(null);
  const [notes, setNotes] = useState<{ code: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const per = m.cfg.ballsPerOver;
  const limit = m.cfg.maxOversPerBowler ? m.cfg.maxOversPerBowler * per : null;
  const free = info.battingSquad.filter((n) => !info.out.includes(n) && !info.injured.includes(n));
  const upd = (i: number, p: Partial<Part>) => setParts((l) => l.map((x, k) => (k === i ? { ...x, ...p } : x)));

  const submit = async () => {
    setBusy(true);
    setErr('');
    const body: ScoreOverInput = { bowler, bowlRaw, parts: parts.map((p, k) => ({ batsman: p.batsman, batRaw: p.batRaw, ...(p.event ? { event: p.event } : {}), ...(k === parts.length - 1 && Object.keys(reviews).length ? { reviews } : {}) })) };
    if (bowlEvent) body.bowlEvent = bowlEvent as 'B6' | 'B8';
    try {
      const r = await api.scoreOver(id, body);
      if ('match' in r) {
        onDone(r.match);
        setBowlRaw('');
        setBowlEvent('');
        setParts([{ batsman: '', batRaw: '', event: '' }]);
        setReviews({});
        setNeed(null);
        setNotes([]);
      } else {
        setNeed(r);
        setNotes(r.notes ?? []);
        if (r.needs === 'batsman') setParts((l) => [...l, { batsman: '', batRaw: '', event: '' }]);
      }
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  };
  const ready = bowler && parts.every((p) => p.batsman);

  return (
    <Panel title={`OVER ${info.overNo}`} accent={GOLD}>
      {info.powerplay && <Note tone="warn"><b>{info.label.toUpperCase()}</b> — {ruleText(info) || 'special zero rules apply'}. The site corrects the digits by itself.</Note>}
      {!info.powerplay && info.zeroCap !== null && <p className="mb-2 text-xs text-smoke">Test: {ruleText(info)}.</p>}
      {info.death && <Note tone="warn">{ruleText(info)}</Note>}
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-smoke">Bowler ({m.current?.bowling})
          <select className={`${field} mt-1`} value={bowler} onChange={(e) => setBowler(e.target.value)}>
            <option value="">Choose…</option>
            {info.bowlingSquad.map((n) => {
              const used = info.bowlerBalls[n] ?? 0;
              const no = info.injured.includes(n) || (limit !== null && used + per > limit) || n === info.lastBowler;
              return <option key={n} value={n} disabled={no}>{n}{used ? ` (${oversText(used, per)} ov)` : ''}{n === info.lastBowler ? ' · bowled the last over' : ''}</option>;
            })}
          </select>
        </label>
        <label className="text-xs text-smoke">Bowling message (the digits received)
          <input className={`${field} mt-1 font-mono tracking-[0.3em]`} inputMode="numeric" value={bowlRaw} onChange={(e) => setBowlRaw(e.target.value)} placeholder="e.g. 123456" disabled={bowlEvent === 'B8'} />
        </label>
        <label className="text-xs text-smoke sm:col-span-2">Bowling message problem
          <select className={`${field} mt-1`} value={bowlEvent} onChange={(e) => setBowlEvent(e.target.value)}>
            <option value="">None</option>
            <option value="B6">B6 · edited message (void: batsman gets the runs)</option>
            <option value="B8">B8 · deleted message (counted as 000000)</option>
          </select>
        </label>
      </div>
      <div className="mt-4 space-y-3">
        {parts.map((p, i) => (
          <div key={i} className="rounded-lg border border-white/10 p-3">
            <p className="text-[11px] tracking-[0.14em] text-smoke">{i === 0 ? 'BATSMAN' : `NEXT BATSMAN (after the wicket)`}</p>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <select className={field} value={p.batsman} onChange={(e) => upd(i, { batsman: e.target.value })}>
                <option value="">Choose…</option>
                {free.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <input className={`${field} font-mono tracking-[0.3em]`} inputMode="numeric" value={p.batRaw} onChange={(e) => upd(i, { batRaw: e.target.value })} placeholder="batting digits" disabled={['T1', 'T2', 'BA5', 'BA7', 'RH'].includes(p.event)} />
              <select className={field} value={p.event} onChange={(e) => upd(i, { event: e.target.value })}>
                {EVENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
        ))}
      </div>
      {need && (
        <div className="mt-3">
          <Note tone="info">
            {need.needs === 'batsman' ? `A wicket fell with ${need.remaining} ball${need.remaining === 1 ? '' : 's'} of the over left. Choose the next batsman and enter his digits for those balls only.` : 'Some balls need a Review (an extra zero). Enter the digits (0 or 1) the bowler and the batsman sent for each.'}
          </Note>
          {need.needs === 'review' && (need.positions ?? []).map((pos) => (
            <p key={pos} className="mt-2 flex items-center gap-2 text-xs text-smoke">Ball {pos + 1}: bowler
              <select className={`${field} !w-auto`} value={reviews[String(pos)]?.[0] ?? 0} onChange={(e) => setReviews((r) => ({ ...r, [String(pos)]: [Number(e.target.value), r[String(pos)]?.[1] ?? 0] }))}><option value={0}>0</option><option value={1}>1</option></select>
              batsman
              <select className={`${field} !w-auto`} value={reviews[String(pos)]?.[1] ?? 0} onChange={(e) => setReviews((r) => ({ ...r, [String(pos)]: [r[String(pos)]?.[0] ?? 0, Number(e.target.value)] }))}><option value={0}>0</option><option value={1}>1</option></select>
            </p>
          ))}
        </div>
      )}
      {notes.length > 0 && <ul className="mt-2 list-disc pl-5 text-xs text-mist">{notes.map((n, i) => <li key={i}>{n.code}: {n.text}</li>)}</ul>}
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-4 flex flex-wrap gap-3">
        <button type="button" disabled={busy || !ready} onClick={() => void submit()} className={btn} style={btnGold}>{need ? 'SCORE THE OVER' : 'SCORE THE OVER'}</button>
        {parts.length > 1 && <button type="button" onClick={() => { setParts((l) => l.slice(0, -1)); setNeed(null); }} className={btnGhost}>REMOVE LAST BATSMAN</button>}
        {parts.length === 1 && <button type="button" onClick={() => setParts((l) => [...l, { batsman: '', batRaw: '', event: '' }])} className={btnGhost}>+ A WICKET FELL (ADD NEXT BATSMAN)</button>}
      </div>
    </Panel>
  );
}

/** The umpire's scoring page for one match: toss, then over by over; the site works out every ball. */
export default function UmpireScoring({ id, nav }: { id: string; nav: Nav }) {
  const { data, error, setData, reload } = useLoad(() => api.scoreMatch(id), [id]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [tossWinner, setTossWinner] = useState(0);
  const [tossChoice, setTossChoice] = useState<'bat' | 'bowl'>('bat');
  const act = async (f: () => Promise<ScoreMatchView>) => {
    setBusy(true);
    setMsg('');
    try {
      setData(await f());
    } catch (e) {
      setMsg(errText(e));
    }
    setBusy(false);
  };
  const m = data;
  const per = m?.cfg.ballsPerOver ?? 6;
  const all = m ? [...m.innings, ...m.superOvers.flat()] : [];
  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← MY MATCHES</button>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {!m && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading the match…</p>}
      {m && (
        <>
          <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>{m.practice ? 'PRACTICE MATCH · COUNTS FOR NOTHING' : `${(m.seriesName ?? '').toUpperCase()} · MATCH ${m.no}`} · {m.formatLabel.toUpperCase()}</p>
          <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">{m.names[0]} v {m.names[1]}</h1>
          <p className="mt-1 text-sm text-mist">{m.cfg.overs} overs, {m.cfg.wickets} wickets{m.toss ? ` · ${m.names[m.toss.winner]} won the toss and chose to ${m.toss.choice}` : ''}</p>
          {m.result && <div className="mt-3"><Note tone="ok"><b>{m.result.text}</b>{m.result.reason ? ` — ${m.result.reason}` : ''}</Note></div>}
          {!m.editable && <div className="mt-3"><Note tone="warn">This match can no longer be changed by you. Ask the administrator for a correction.</Note></div>}
          {msg && <div className="mt-3"><Note tone="error">{msg}</Note></div>}
          <div className="mt-5 space-y-5">
            {!m.toss && m.editable && (
              <Panel title="TOSS" accent={GOLD}>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs text-smoke">Who won the toss?
                    <select className={`${field} mt-1`} value={tossWinner} onChange={(e) => setTossWinner(Number(e.target.value))}>{m.names.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
                  </label>
                  <label className="text-xs text-smoke">What did they choose?
                    <select className={`${field} mt-1`} value={tossChoice} onChange={(e) => setTossChoice(e.target.value as 'bat' | 'bowl')}><option value="bat">Bat first</option><option value="bowl">Bowl first</option></select>
                  </label>
                </div>
                <button type="button" disabled={busy} onClick={() => void act(() => api.scoreToss(id, tossWinner, tossChoice))} className={`${btn} mt-4`} style={btnGold}>SAVE THE TOSS</button>
              </Panel>
            )}
            {all.length > 0 && <Panel title="SCORECARD">{<div className="grid gap-3 lg:grid-cols-2">{all.map((i, k) => <Card key={k} inn={i} per={per} />)}</div>}</Panel>}
            {m.editable && m.current && m.info && <OverForm key={`${m.current.inningsNo}-${m.current.superOver}-${m.info.overNo}`} m={m} id={id} onDone={setData} />}
            {m.editable && m.toss && (
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy || !m.canUndo} onClick={() => void act(() => api.scoreUndo(id))} className={btnGhost}>↶ UNDO LAST OVER</button>
                <button type="button" disabled={busy || !m.canRedo} onClick={() => void act(() => api.scoreRedo(id))} className={btnGhost}>↷ REDO</button>
                <button type="button" onClick={() => void reload()} className={btnGhost}>REFRESH</button>
              </div>
            )}
            {m.status === 'done' && (
              <Panel title="MAN OF THE MATCH" accent={GOLD}>
                <p className="text-sm text-mist">Suggested by the site (runs, wickets, fours, sixes, maidens and the win): pick one, or choose another player.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {m.momSuggestions.map((s) => (
                    <button key={s.name} type="button" disabled={busy || !m.editable} onClick={() => void act(() => api.scoreMom(id, s.name))} className={`rounded-lg border px-4 py-2 text-sm ${m.mom === s.name ? 'border-[#c9a24b] text-[#c9a24b]' : 'border-white/20 text-bone'}`}>{s.name} <span className="text-[11px] text-smoke">{s.team} · {s.points} pts</span></button>
                  ))}
                </div>
                <label className="mt-3 block text-xs text-smoke">Someone else
                  <select className={`${field} mt-1`} value={m.mom ?? ''} disabled={busy || !m.editable} onChange={(e) => e.target.value && void act(() => api.scoreMom(id, e.target.value))}>
                    <option value="">Choose a player…</option>
                    {Object.values(m.squads).flat().map((p) => <option key={p.key} value={p.name}>{p.name}</option>)}
                  </select>
                </label>
                {m.mom && <p className="mt-3 text-sm text-bone">Man of the Match: <b style={{ color: GOLD }}>{m.mom}</b></p>}
              </Panel>
            )}
          </div>
        </>
      )}
    </div>
  );
}
