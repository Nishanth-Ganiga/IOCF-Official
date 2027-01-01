import { useState } from 'react';
import { normalizeBatting, normalizeBowling } from '../../data/commandCenter/scoring.mjs';
import { resultCardPng } from './resultCard';
import { api, type ScoreInnings, type ScoreMatchView, type ScoreOverInput, type ScoreOverInfo } from '../../data/commandApi';
import { GOLD, Note, Panel, btn as baseBtn, btnGhost as baseGhost, btnGold, errText, field as baseField, useLoad } from './Iocf2Ui';

// phone first: 16px text (no zoom on focus), tall touch targets, full-width buttons
const field = `${baseField} !text-base !py-3`;
const btn = `${baseBtn} w-full !py-3.5 !text-sm sm:w-auto`;
const btnGhost = `${baseGhost} w-full !py-3.5 !text-sm sm:w-auto`;

type Nav = (...parts: string[]) => void;
type Part = { batsman: string; batRaw: string; event: string };
const EVENTS: [string, string][] = [['', 'Plays normally'], ['T1', 'T1 · timed out (out, no ball)'], ['T2', 'T2 · bowler late (6 a ball)'], ['BA5', 'BA5 · edited message (out)'], ['BA7', 'BA7 · deleted message (out)'], ['RH', 'RH · retired hurt']];
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th', '9th', '10th'];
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

const sr = (runs: number, balls: number) => (balls ? ((runs / balls) * 100).toFixed(1) : '0.0');
const eco = (runs: number, balls: number, per: number) => (balls ? ((runs / balls) * per).toFixed(2) : '0.00');
const th = 'px-2 py-1.5 text-right text-[10px] font-semibold tracking-[0.1em] text-smoke';

/** Overs as chips: a wicket shows W and, in red beside it, the ball it fell on (5th). */
export function Balls({ balls, size = 'md' }: { balls: { runs: number; out: boolean }[]; size?: 'sm' | 'md' }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {balls.map((b, k) => (
        <span key={k} className="inline-flex items-center gap-1">
          <span className={`inline-flex ${size === 'sm' ? 'h-6 min-w-6 text-xs' : 'h-8 min-w-8 text-sm'} items-center justify-center rounded-md border px-1.5 font-semibold ${b.out ? 'border-[#d9534f] bg-[#d9534f]/15 text-[#d9534f]' : 'border-white/20 text-bone'}`}>{b.out ? 'W' : b.runs}</span>
          {b.out && <span className="text-[11px] font-bold text-[#d9534f]">{ORD[k] ?? `${k + 1}th`}</span>}
        </span>
      ))}
    </span>
  );
}

/** The full scorecard of an innings: batting (runs, balls, 4s, 6s, strike rate), bowling (overs, maidens, runs, wickets, economy), fall of wickets, every over. */
export function Card({ inn, per, squad, baseIdx = 0, onEditOver }: { inn: ScoreInnings; per: number; squad: string[]; baseIdx?: number; onEditOver?: (index: number) => void }) {
  const didNot = squad.filter((n) => !inn.batters.some((b) => b.name === n));
  const extraLess = inn.batters.reduce((n, b) => n + b.runs, 0);
  return (
    <div className="rounded-xl border border-white/10 bg-ink p-3 sm:p-4">
      <p className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-semibold text-bone">{inn.superOver ? 'Super Over · ' : ''}{inn.batting}</span>
        <span className="text-xl font-semibold" style={{ color: GOLD }}>{inn.runs}/{inn.wickets} <span className="text-sm text-mist">({oversText(inn.balls, per)} ov)</span></span>
      </p>
      <p className="text-xs text-smoke">{inn.target !== null ? `Target ${inn.target} · ` : ''}{inn.endReason ? `Innings ${inn.endReason}` : 'In progress'}{extraLess !== inn.runs ? ` · penalty runs ${inn.runs - extraLess}` : ''}</p>
      <p className="mt-3 text-[10px] font-semibold tracking-[0.18em] text-smoke">BATTING</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead><tr className="border-b border-white/10"><th className={`${th} !text-left`}>BATTER</th><th className={th}>R</th><th className={th}>B</th><th className={th}>4s</th><th className={th}>6s</th><th className={th}>SR</th></tr></thead>
          <tbody>
            {inn.batters.map((b) => (
              <tr key={b.name} className="border-b border-white/5">
                <td className="px-2 py-1.5 text-bone">{b.name}{b.out ? '' : '*'}<span className="block text-[10px] text-smoke">{b.out ? `${b.how ?? 'out'}${b.bowler ? ` · b ${b.bowler}` : ''}` : 'not out'}</span></td>
                <td className="px-2 py-1.5 text-right font-semibold text-bone">{b.runs}</td><td className="px-2 py-1.5 text-right text-mist">{b.balls}</td><td className="px-2 py-1.5 text-right text-mist">{b.fours}</td><td className="px-2 py-1.5 text-right text-mist">{b.sixes}</td><td className="px-2 py-1.5 text-right text-mist">{sr(b.runs, b.balls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {didNot.length > 0 && <p className="mt-1 text-[11px] text-smoke">Did not bat: {didNot.join(', ')}</p>}
      <p className="mt-3 text-[10px] font-semibold tracking-[0.18em] text-smoke">BOWLING</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-left text-xs">
          <thead><tr className="border-b border-white/10"><th className={`${th} !text-left`}>BOWLER</th><th className={th}>O</th><th className={th}>M</th><th className={th}>R</th><th className={th}>W</th><th className={th}>ECON</th></tr></thead>
          <tbody>
            {inn.bowlers.map((w) => (
              <tr key={w.name} className="border-b border-white/5">
                <td className="px-2 py-1.5 text-bone">{w.name}</td><td className="px-2 py-1.5 text-right text-mist">{oversText(w.balls, per)}</td><td className="px-2 py-1.5 text-right text-mist">{w.maidens}</td><td className="px-2 py-1.5 text-right text-mist">{w.runs}</td><td className="px-2 py-1.5 text-right font-semibold text-bone">{w.wickets}</td><td className="px-2 py-1.5 text-right text-mist">{eco(w.runs, w.balls, per)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {inn.fall.length > 0 && <p className="mt-3 text-[11px] leading-relaxed text-smoke"><b className="text-mist">Fall of wickets:</b> {inn.fall.map((f) => `${f.runs}-${f.wicket} (${f.batsman}, ${f.over} ov)`).join(' · ')}</p>}
      {inn.overs.length > 0 && (
        <div className="mt-3 space-y-1.5">
          <p className="text-[10px] font-semibold tracking-[0.18em] text-smoke">OVER BY OVER</p>
          {inn.overs.map((o) => (
            <p key={o.no} className="flex flex-wrap items-center gap-2 text-[11px] text-smoke"><span className="w-14 shrink-0">Over {o.no}</span><Balls balls={o.balls} size="sm" /><span>= {o.runs}{o.rule ? ' · Power Play' : ''} · {o.bowler}</span>{onEditOver && <button type="button" onClick={() => onEditOver(baseIdx + (o.no - 1))} className="rounded border border-white/20 px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-mist hover:border-[#c9a24b] hover:text-[#c9a24b]">EDIT</button>}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/** What the digits typed so far will do, ball by ball (a preview: the server decides). */
function Preview({ bowlRaw, batRaw, n, bowlMin, batMin }: { bowlRaw: string; batRaw: string; n: number; bowlMin: number; batMin: number }) {
  if (!bowlRaw.trim() || !batRaw.trim()) return null;
  const bw = normalizeBowling(bowlRaw, n, { minZeros: Math.min(bowlMin, n) });
  const bt = normalizeBatting(batRaw, n, { minZeros: Math.min(batMin, n) });
  const rows: { b: number; t: number; out: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    const out = bw.digits[i] === bt.digits[i] && bt.digits[i] !== 0;
    rows.push({ b: bw.digits[i], t: bt.digits[i], out });
    if (out) break;
  }
  const runs = rows.reduce((x, r) => x + (r.out ? 0 : r.t), 0);
  const notes = [...bw.notes, ...bt.notes].map((x) => x.code);
  return (
    <div className="mt-3 rounded-lg border border-white/10 bg-ink p-3 text-xs text-smoke">
      <p className="text-[10px] font-semibold tracking-[0.18em]">PREVIEW (CHECK BEFORE SAVING)</p>
      <p className="mt-2 flex flex-wrap items-center gap-2">
        {rows.map((r, k) => (
          <span key={k} className={`rounded-md border px-2 py-1 font-mono ${r.out ? 'border-[#d9534f] bg-[#d9534f]/15 text-[#d9534f]' : 'border-white/15 text-bone'}`}>{r.b}v{r.t} {r.out ? `OUT ${ORD[k] ?? `${k + 1}th`}` : `= ${r.t}`}</span>
        ))}
      </p>
      <p className="mt-2">{runs} run{runs === 1 ? '' : 's'}{rows.some((r) => r.out) ? ' then a wicket' : ''}{notes.length ? ` · corrections: ${[...new Set(notes)].join(', ')}` : ''}</p>
    </div>
  );
}

function OverForm({ m, onDone, id }: { m: ScoreMatchView; id: string; onDone: (m: ScoreMatchView, saved?: string) => void }) {
  const info = m.info!;
  const pend = m.pending;
  const [bowler, setBowler] = useState('');
  const [bowlRaw, setBowlRaw] = useState('');
  const [bowlEvent, setBowlEvent] = useState('');
  const [part, setPart] = useState<Part>({ batsman: !pend && info.atCrease ? info.atCrease : '', batRaw: '', event: '' });
  const [kbd, setKbd] = useState<'numeric' | 'text'>('numeric');
  const [newBowler, setNewBowler] = useState('');
  const [newBowlRaw, setNewBowlRaw] = useState('');
  const [reviews, setReviews] = useState<Record<string, [number, number]>>({});
  const [review, setReview] = useState<number[] | null>(null);
  const [notes, setNotes] = useState<{ code: string; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const per = m.cfg.ballsPerOver;
  const limit = m.cfg.maxOversPerBowler ? m.cfg.maxOversPerBowler * per : null;
  const free = info.battingSquad.filter((n) => !info.out.includes(n) && !info.injured.includes(n) && !(pend?.parts ?? []).includes(n));

  const save = async () => {
    setBusy(true);
    setErr('');
    const mine = { batsman: part.batsman, batRaw: part.batRaw, ...(part.event ? { event: part.event } : {}), ...(review ? { reviews } : {}), ...(pend ? { bowlRaw: newBowlRaw, ...(newBowler && newBowler !== pend.bowler ? { bowler: newBowler } : {}) } : {}) };
    const body: ScoreOverInput = pend
      ? { ...pend.input, rev: m.rev, parts: [...pend.input.parts, mine] }
      : { rev: m.rev, bowler, bowlRaw, ...(bowlEvent ? { bowlEvent: bowlEvent as 'B6' | 'B8' } : {}), parts: [mine] };
    try {
      const r = await api.scoreOver(id, body);
      setNotes(r.notes ?? []);
      if (r.needs === 'review') {
        setReview(r.positions ?? []);
        setBusy(false);
        return;
      }
      setReview(null);
      setReviews({});
      setPart({ batsman: '', batRaw: '', event: '' }); // (the next over opens with the batsman at the crease already chosen)
      setNewBowlRaw('');
      setNewBowler('');
      if (!r.needs) {
        setBowlRaw('');
        setBowlEvent('');
      }
      onDone(r.match, r.needs ? undefined : 'over');
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  };
  const cancel = async () => {
    setBusy(true);
    try {
      onDone(await api.scoreCancel(id));
      setBowlRaw('');
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  };
  const ready = (pend ? newBowlRaw.trim() !== '' || ['T1', 'T2'].includes(part.event) : bowler) && part.batsman;

  return (
    <Panel title={`OVER ${info.overNo}${pend ? ` · ${pend.bowler} bowling` : ''}`} accent={GOLD}>
      {info.powerplay && <Note tone="warn"><b>{info.label.toUpperCase()}</b> — {ruleText(info) || 'special zero rules apply'}. The site corrects the digits by itself.</Note>}
      {!info.powerplay && info.zeroCap !== null && <p className="mb-2 text-xs text-smoke">Test: {ruleText(info)}.</p>}
      {info.death && <Note tone="warn">{ruleText(info)}</Note>}
      {pend && (
        <div className="mt-3 rounded-lg border border-[#d9534f]/40 bg-[#d9534f]/5 p-3">
          <p className="text-[11px] tracking-[0.14em] text-smoke">SAVED SO FAR IN THIS OVER</p>
          <p className="mt-2 flex flex-wrap items-center gap-1.5"><Balls balls={pend.balls} /><span className="ml-2 text-sm text-mist">{pend.balls.filter((b) => b.out).length ? 'Wicket!' : ''} {pend.remaining} ball{pend.remaining === 1 ? '' : 's'} left</span></p>
          <p className="mt-2 text-lg font-semibold" style={{ color: GOLD }}>Score now: {pend.score.runs}/{pend.score.wickets} <span className="text-sm font-normal text-mist">({oversText(pend.score.balls, per)} ov)</span></p>
          <p className="mt-1 text-xs text-smoke">{pend.parts.join(' → ')}. The bowler sends new digits and the next batsman sends his digits, for the last {pend.remaining} ball{pend.remaining === 1 ? '' : 's'} only.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-smoke">Bowler (change only if someone else bowls the rest)
              <select className={`${field} mt-1`} value={newBowler || pend.bowler} onChange={(e) => setNewBowler(e.target.value)}>
                {info.bowlingSquad.map((n) => <option key={n} value={n} disabled={info.injured.includes(n)}>{n}</option>)}
              </select>
            </label>
            <label className="text-xs text-smoke">Bowler's NEW digits for the {pend.remaining} ball{pend.remaining === 1 ? '' : 's'} left
              <input className={`${field} mt-1 font-mono tracking-[0.3em]`} inputMode={kbd} pattern={kbd === 'numeric' ? '[0-9]*' : undefined} autoComplete="off" autoCorrect="off" enterKeyHint="done" value={newBowlRaw} maxLength={pend.remaining} onChange={(e) => setNewBowlRaw(e.target.value.slice(0, pend.remaining))} placeholder={`${pend.remaining} digit${pend.remaining === 1 ? '' : 's'}`} />
            </label>
          </div>
        </div>
      )}
      {!pend && (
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
            <input className={`${field} mt-1 font-mono tracking-[0.3em]`} inputMode={kbd} pattern={kbd === 'numeric' ? '[0-9]*' : undefined} autoComplete="off" autoCorrect="off" enterKeyHint="done" value={bowlRaw} maxLength={per} onChange={(e) => setBowlRaw(e.target.value.slice(0, per))} placeholder={'e.g. ' + '123456'.slice(0, per)} disabled={bowlEvent === 'B8'} />
          </label>
          <label className="text-xs text-smoke sm:col-span-2">Bowling message problem
            <select className={`${field} mt-1`} value={bowlEvent} onChange={(e) => setBowlEvent(e.target.value)}>
              <option value="">None</option>
              <option value="B6">B6 · edited message (void: batsman gets the runs)</option>
              <option value="B8">B8 · deleted message (counted as 000000)</option>
            </select>
          </label>
        </div>
      )}
      <div className="mt-4 rounded-lg border border-white/10 p-3">
        <p className="text-[11px] tracking-[0.14em] text-smoke">{pend ? 'NEXT BATSMAN' : 'BATSMAN'} ({m.current?.batting})</p>
        <div className="mt-2 grid gap-3 sm:grid-cols-3">
          <select className={field} value={part.batsman} onChange={(e) => setPart({ ...part, batsman: e.target.value })}>
            <option value="">Choose…</option>
            {free.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <input className={`${field} font-mono tracking-[0.3em]`} inputMode={kbd} pattern={kbd === 'numeric' ? '[0-9]*' : undefined} autoComplete="off" autoCorrect="off" enterKeyHint="done" value={part.batRaw} maxLength={pend ? pend.remaining : per} onChange={(e) => setPart({ ...part, batRaw: e.target.value.slice(0, pend ? pend.remaining : per) })} placeholder={pend ? `digits for ${pend.remaining} ball${pend.remaining === 1 ? '' : 's'}` : 'batting digits'} disabled={['T1', 'T2', 'BA5', 'BA7', 'RH'].includes(part.event)} />
          <select className={field} value={part.event} onChange={(e) => setPart({ ...part, event: e.target.value })}>
            {EVENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
      </div>
      {!['T1', 'T2', 'BA5', 'BA7', 'RH'].includes(part.event) && bowlEvent !== 'B6' && bowlEvent !== 'B8' && (
        <Preview bowlRaw={pend ? newBowlRaw : bowlRaw} batRaw={part.batRaw} n={pend ? pend.remaining : per} bowlMin={pend ? 0 : info.bowlMin} batMin={info.batMin} />
      )}
      {review && (
        <div className="mt-3">
          <Note tone="info">Some balls need a Review (an extra zero). Enter the digit (0 or 1) the bowler and the batsman sent for each, then save again.</Note>
          {review.map((pos) => (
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
      <div className="sticky bottom-0 z-[5] -mx-2 mt-4 flex flex-col gap-2 border-t border-white/10 bg-ink-2/95 px-2 py-3 backdrop-blur sm:static sm:mx-0 sm:flex-row sm:border-0 sm:bg-transparent sm:p-0 sm:pt-0">
        <button type="button" disabled={busy || !ready} onClick={() => void save()} className={btn} style={btnGold}>SAVE</button>
        {pend && <button type="button" disabled={busy} onClick={() => void cancel()} className={btnGhost}>CANCEL THIS OVER</button>}
        <button type="button" onClick={() => setKbd(kbd === 'numeric' ? 'text' : 'numeric')} className={btnGhost}>KEYBOARD: {kbd === 'numeric' ? '123' : 'ABC'} (TAP TO CHANGE)</button>
      </div>
    </Panel>
  );
}

/** Correct an earlier over: change the bowler or any digits, and the whole match is worked out again (refused if a later over no longer fits). */
function EditOver({ id, index, original, m, onDone, onClose }: { id: string; index: number; original: ScoreOverInput; m: ScoreMatchView; onDone: (m: ScoreMatchView) => void; onClose: () => void }) {
  const [v, setV] = useState<ScoreOverInput>(() => JSON.parse(JSON.stringify(original)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const names = Object.values(m.squads).flat().map((p) => p.name);
  const setPart = (i: number, p: Partial<ScoreOverInput['parts'][number]>) => setV((x) => ({ ...x, parts: x.parts.map((q, k) => (k === i ? { ...q, ...p } : q)) }));
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      onDone(await api.scoreEditOver(id, index, v));
      onClose();
    } catch (e) {
      setErr(errText(e));
    }
    setBusy(false);
  };
  return (
    <Panel title={`EDIT OVER ${index + 1} (as entered)`} accent="#d9534f">
      <Note tone="warn">Changing an earlier over recalculates everything after it. If a later over no longer fits, the change is refused and nothing is lost.</Note>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="text-xs text-smoke">Bowler<select className={`${field} mt-1`} value={v.bowler} onChange={(e) => setV({ ...v, bowler: e.target.value })}>{names.map((n) => <option key={n}>{n}</option>)}</select></label>
        <label className="text-xs text-smoke">Bowling digits<input className={`${field} mt-1 font-mono tracking-[0.3em]`} value={v.bowlRaw} maxLength={6} onChange={(e) => setV({ ...v, bowlRaw: e.target.value })} /></label>
      </div>
      {v.parts.map((p, i) => (
        <div key={i} className="mt-3 rounded-lg border border-white/10 p-3">
          <p className="text-[11px] tracking-[0.14em] text-smoke">{i === 0 ? 'BATSMAN' : 'NEXT BATSMAN'}</p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <select className={field} value={p.batsman} onChange={(e) => setPart(i, { batsman: e.target.value })}>{names.map((n) => <option key={n}>{n}</option>)}</select>
            <input className={`${field} font-mono tracking-[0.3em]`} value={p.batRaw} maxLength={6} onChange={(e) => setPart(i, { batRaw: e.target.value })} placeholder="batting digits" />
            {i > 0 && <input className={`${field} font-mono tracking-[0.3em]`} value={p.bowlRaw ?? ''} maxLength={6} onChange={(e) => setPart(i, { bowlRaw: e.target.value })} placeholder="bowler's new digits" />}
          </div>
        </div>
      ))}
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button type="button" disabled={busy} onClick={() => void save()} className={btn} style={btnGold}>SAVE THE CORRECTION</button>
        <button type="button" onClick={onClose} className={btnGhost}>CLOSE</button>
      </div>
    </Panel>
  );
}

/** The final summary of a finished match, as text the umpire can copy and send. */
export function summaryText(m: ScoreMatchView, per: number): string {
  const inns = m.innings;
  const lines = [`${m.names[0]} v ${m.names[1]}${m.practice ? ' (practice)' : ''} · ${m.formatLabel}`];
  for (const i of inns) lines.push(`${i.batting}: ${i.runs}/${i.wickets} (${oversText(i.balls, per)} ov)`);
  for (const r of m.superOvers) lines.push(`Super Over: ${r.map((i) => `${i.batting} ${i.runs}/${i.wickets}`).join(', ')}`);
  if (m.result) lines.push(`Result: ${m.result.text}`);
  const bats = inns.flatMap((i) => i.batters.map((b) => ({ ...b, team: i.batting })));
  const bowls = inns.flatMap((i) => i.bowlers.map((w) => ({ ...w, team: i.bowling })));
  const topBat = [...bats].sort((x, y) => y.runs - x.runs || x.balls - y.balls)[0];
  const topBowl = [...bowls].sort((x, y) => y.wickets - x.wickets || x.runs - y.runs)[0];
  if (topBat) lines.push(`Top scorer: ${topBat.name} (${topBat.team}) ${topBat.runs} (${topBat.balls}), ${topBat.fours} fours, ${topBat.sixes} sixes`);
  if (topBowl) lines.push(`Best bowler: ${topBowl.name} (${topBowl.team}) ${topBowl.wickets}/${topBowl.runs} in ${oversText(topBowl.balls, per)} overs`);
  lines.push(`Fours: ${bats.reduce((n, b) => n + b.fours, 0)} · Sixes: ${bats.reduce((n, b) => n + b.sixes, 0)}`);
  if (m.mom) lines.push(`Man of the Match: ${m.mom}`);
  return lines.join('\n');
}
function SummaryPanel({ m, per }: { m: ScoreMatchView; per: number }) {
  const [copied, setCopied] = useState(false);
  const text = summaryText(m, per);
  return (
    <Panel title="FINAL SUMMARY" accent={GOLD}>
      <pre className="select-all whitespace-pre-wrap rounded-lg border border-white/10 bg-ink p-3 font-mono text-xs leading-relaxed text-bone">{text}</pre>
      <button type="button" className={`${btn} mt-3`} style={btnGold} onClick={() => void navigator.clipboard.writeText(text).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 2500); })}>{copied ? 'COPIED' : 'COPY SUMMARY'}</button>
      <button type="button" className={`${btnGhost} mt-2 sm:ml-3`} onClick={() => void resultCardPng(m).then((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `${m.id}-result.png`; a.click(); })}>DOWNLOAD RESULT CARD (IMAGE)</button>
    </Panel>
  );
}

/** A line about the over just saved: the balls, the runs and any wicket. */
function lastBalls(m: ScoreMatchView) {
  const inns = [...m.innings, ...m.superOvers.flat()].filter((i) => i.overs.length);
  const i = inns[inns.length - 1];
  return i?.overs[i.overs.length - 1]?.balls ?? [];
}
function lastOver(m: ScoreMatchView): string {
  const inns = [...m.innings, ...m.superOvers.flat()].filter((i) => i.overs.length);
  const i = inns[inns.length - 1];
  const o = i?.overs[i.overs.length - 1];
  if (!i || !o) return '';
  return `Over ${o.no} saved (${o.bowler}) — ${o.runs} run${o.runs === 1 ? '' : 's'}${o.wickets ? `, ${o.wickets} wicket${o.wickets === 1 ? '' : 's'}` : ''}. ${i.batting} ${i.runs}/${i.wickets}.`;
}

/** The umpire's scoring page for one match: toss, then over by over; the site works out every ball. */
export default function UmpireScoring({ id, nav, back }: { id: string; nav: Nav; back?: string }) {
  const { data, error, setData, reload } = useLoad(() => api.scoreMatch(id), [id]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const [saved, setSaved] = useState('');
  const [savedBalls, setSavedBalls] = useState<{ runs: number; out: boolean }[]>([]);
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
  const baseOf = (k: number) => all.slice(0, k).reduce((n, i) => n + i.overs.length, 0);
  const live = all.length ? all[all.length - 1] : null;
  const squadOf = (i: ScoreInnings) => (m ? (m.squads[m.teams[m.names.indexOf(i.batting)]] ?? []).map((p) => p.name) : []);
  return (
    <div className="gutter pb-28 pt-24 sm:pt-28">
      <button type="button" onClick={() => (back ? nav(back) : nav())} className="py-2 text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">{back ? '← MATCHES' : '← MY MATCHES'}</button>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {!m && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading the match…</p>}
      {m && (
        <>
          <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>{m.practice ? 'PRACTICE MATCH · COUNTS FOR NOTHING' : `${(m.seriesName ?? '').toUpperCase()} · MATCH ${m.no}`} · {m.formatLabel.toUpperCase()}</p>
          <h1 className="mt-1 font-display text-3xl tracking-wide text-bone sm:text-4xl">{m.names[0]} v {m.names[1]}</h1>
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
            {saved && <Note tone="ok"><span className="block">{saved}</span><span className="mt-2 block"><Balls balls={savedBalls} /></span></Note>}
            {editing !== null && m.digitLog?.[editing] && <EditOver key={editing} id={id} index={editing} original={m.digitLog[editing]} m={m} onDone={setData} onClose={() => setEditing(null)} />}
            {live && (
              <div className="rounded-2xl border border-[#c9a24b]/60 bg-ink-2 p-4 text-center">
                <p className="text-[11px] tracking-[0.2em] text-smoke">{live.superOver ? 'SUPER OVER · ' : ''}{live.batting.toUpperCase()} BATTING</p>
                <p className="mt-1 font-display text-5xl tracking-wide" style={{ color: GOLD }}>{live.runs}/{live.wickets}</p>
                <p className="text-sm text-mist">{oversText(live.balls, per)} / {live.superOver ? 1 : m.cfg.overs} overs{live.target !== null ? ` · target ${live.target} · need ${Math.max(0, live.target - live.runs)} from ${Math.max(0, (live.superOver ? per : m.cfg.overs * per) - live.balls)} balls` : ''}</p>
              </div>
            )}
            {all.length > 0 && (
              <Panel title="SCORECARD">
                <div className="space-y-3">
                  {all.map((i, k) => (
                    <details key={k} open={k === all.length - 1} className="group">
                      <summary className="cursor-pointer list-none rounded-lg border border-white/10 bg-ink px-4 py-3 text-sm font-semibold text-bone">{i.superOver ? 'Super Over · ' : ''}{i.batting} {i.runs}/{i.wickets} <span className="text-mist">({oversText(i.balls, per)} ov)</span></summary>
                      <div className="mt-2"><Card inn={i} per={per} squad={squadOf(i)} baseIdx={baseOf(k)} onEditOver={m.editable && m.digitLog ? (ix) => { setEditing(ix); window.scrollTo({ top: 0, behavior: 'smooth' }); } : undefined} /></div>
                    </details>
                  ))}
                </div>
              </Panel>
            )}
            {m.editable && m.current && m.info && <OverForm key={`${m.current.inningsNo}-${m.current.superOver}-${m.info.overNo}-${m.pending?.parts.length ?? 0}`} m={m} id={id} onDone={(nm, what) => { setData(nm); setSaved(what ? lastOver(nm) : ''); setSavedBalls(what ? lastBalls(nm) : []); }} />}
            {m.editable && m.toss && (
              <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:gap-3">
                <button type="button" disabled={busy || !m.canUndo} onClick={() => void act(() => api.scoreUndo(id))} className={btnGhost}>↶ UNDO</button>
                <button type="button" disabled={busy || !m.canRedo} onClick={() => void act(() => api.scoreRedo(id))} className={btnGhost}>↷ REDO</button>
                <button type="button" onClick={() => void reload()} className={btnGhost}>REFRESH</button>
                {m.current && !m.pending && <button type="button" disabled={busy} onClick={() => { if (window.confirm(`Declare the innings of ${m.current?.batting}? It ends at once.`)) void act(() => api.scoreEnd(id)); }} className={`${btnGhost} col-span-3 sm:col-span-1`}>DECLARE INNINGS</button>}
              </div>
            )}
            {m.status === 'done' && <SummaryPanel m={m} per={per} />}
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
