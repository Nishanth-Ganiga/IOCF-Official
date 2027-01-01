import { useState } from 'react';
import { api, type AdminAvail, type HomeRule, type ScoreMatchSummary, type Series } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, useLoad } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
const STATUS: Record<string, string> = { scheduled: 'Not started', toss: 'Not started', live: 'Being scored', done: 'Finished', walkover: 'Walkover', not_played: 'Not played', manual: 'Closed by the administrator' };
const dateText = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : 'Date to be fixed');
const blankRule = (): HomeRule => ({ from: 1, to: 1, bowlMin: 0, batMin: 0, batMax: null });

function Row({ m, umpires, busy, onClose, onUmpire, nav }: { m: ScoreMatchSummary; umpires: { username: string; name: string }[]; busy: boolean; onClose: (action: 'walkover' | 'notplayed' | 'result' | 'reopen', b?: { winner?: string; reason?: string; text?: string }) => void; onUmpire: (u: string) => void; nav: Nav }) {
  const [open, setOpen] = useState(false);
  const [umpire, setUmpire] = useState(m.umpire ?? '');
  const [winner, setWinner] = useState(m.teams[0]);
  const [reason, setReason] = useState('');
  const [text, setText] = useState('');
  const closed = ['walkover', 'not_played', 'manual'].includes(m.status);
  const [log, setLog] = useState<{ at: string; action: string; by: string }[] | null>(null);
  const download = async () => {
    const r = await api.adminMatchDigits(m.id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.csv], { type: 'text/csv' }));
    a.download = r.filename;
    a.click();
  };
  return (
    <li className="rounded-xl border border-white/10 bg-ink p-4">
      <p className="text-[11px] tracking-[0.14em] text-smoke">{m.seriesName.toUpperCase()} · MATCH {m.no} · {m.format}</p>
      <p className="mt-1 text-lg font-semibold text-bone">{m.names[0]} v {m.names[1]}</p>
      <p className="mt-1 text-sm text-mist">{dateText(m.date)} · {STATUS[m.status] ?? m.status}{m.result ? ` · ${m.result}` : ''} · umpire {m.umpire ?? '—'}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => nav('match', m.id)} className={`${btnGhost} !w-auto`}>OPEN / SCORE</button>
        <button type="button" onClick={() => setOpen(!open)} className={`${btnGhost} !w-auto`}>{open ? 'HIDE OPTIONS' : 'UMPIRE & CLOSE OPTIONS'}</button>
        <button type="button" onClick={() => void api.adminMatchLog(m.id).then(setLog)} className={`${btnGhost} !w-auto`}>CHANGE LOG</button>
        <button type="button" onClick={() => void download()} className={`${btnGhost} !w-auto`}>DIGITS (CSV)</button>
      </div>
      {log && (
        <ul className="mt-3 space-y-1 border-t border-white/10 pt-3 text-xs text-mist">
          {!log.length ? <li>No entry yet.</li> : log.map((x, i) => <li key={i}>{new Date(x.at).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {x.action.replace('score_', '').replace(/_/g, ' ')} · {x.by}</li>)}
        </ul>
      )}
      {open && (
        <div className="mt-3 space-y-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[12rem] flex-1 text-xs text-smoke">Assigned umpire
              <select className={`${field} mt-1`} value={umpire} onChange={(e) => setUmpire(e.target.value)}>{umpires.map((u) => <option key={u.username} value={u.username}>{u.name} ({u.username})</option>)}</select>
            </label>
            <button type="button" disabled={busy || umpire === m.umpire} onClick={() => onUmpire(umpire)} className={`${btn} !w-auto`} style={btnGold}>CHANGE UMPIRE</button>
          </div>
          {closed ? (
            <button type="button" disabled={busy} onClick={() => onClose('reopen')} className={`${btnGhost} !w-auto`}>REOPEN THIS MATCH</button>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-smoke">Winner (walkover / cut-short result)
                <select className={`${field} mt-1`} value={winner} onChange={(e) => setWinner(e.target.value)}>{m.teams.map((t, i) => <option key={t} value={t}>{m.names[i]}</option>)}</select>
              </label>
              <label className="text-xs text-smoke">Reason (required for a cut-short result)
                <input className={`${field} mt-1`} value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
              <label className="text-xs text-smoke sm:col-span-2">Result text for a cut-short match (for example "England won by 12 runs (short innings)")
                <input className={`${field} mt-1`} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="button" disabled={busy} onClick={() => onClose('walkover', { winner, reason })} className={`${btnGhost} !w-auto`}>DECLARE WALKOVER</button>
                <button type="button" disabled={busy || !reason.trim()} onClick={() => onClose('result', { winner, reason, text })} className={`${btnGhost} !w-auto`}>SET CUT-SHORT RESULT</button>
                <button type="button" disabled={busy} onClick={() => onClose('notplayed', { reason })} className={`${btnGhost} !w-auto`}>NOT PLAYED (RESCHEDULE)</button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

/** Administrator: set up the matches that are scored on the website, assign umpires, open a match to score it, and close it. */
export default function AdminMatches({ nav }: { nav: Nav }) {
  const matches = useLoad(() => api.adminScoreMatches(), []);
  const series = useLoad(() => api.adminSeries(), []);
  const umps = useLoad(() => api.umpireAccounts(), []);
  const [seriesId, setSeriesId] = useState('');
  const [no, setNo] = useState(1);
  const [umpire, setUmpire] = useState('');
  const [teamA, setTeamA] = useState('');
  const [teamB, setTeamB] = useState('');
  const [rules, setRules] = useState<HomeRule[]>([]);
  const health = useLoad(() => api.adminScoreHealth(), []);
  const [availDate, setAvailDate] = useState('');
  const [avail, setAvail] = useState<AdminAvail | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const loadAvail = async (d: string) => {
    setAvailDate(d);
    setAvail(null);
    if (!d) return;
    try { setAvail(await api.adminAvailability(d)); } catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
  };

  const usable = (series.data ?? []).filter((s) => s.status === 'accepted' || s.status === 'completed');
  const chosen: Series | undefined = usable.find((s) => s.id === seriesId);
  const fx = chosen?.fixtures.find((f) => f.no === no);
  const boards = chosen ? [chosen.host, ...chosen.opponents] : [];
  const active = (umps.data ?? []).filter((u) => u.status === 'active');
  const taken = new Set((matches.data ?? []).map((m) => m.id));
  const club = Boolean(chosen?.clubFormat);

  const run = async (f: () => Promise<unknown>, okText: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      await matches.reload();
      setMsg({ tone: 'ok', text: okText });
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
    setBusy(false);
  };
  const create = () => run(() => api.adminMatchCreate({ seriesId, no, umpire, ...(fx?.final ? { teams: [teamA, teamB] } : {}), ...(club ? { homeRules: rules } : {}) }), 'Match set up.');
  const updRule = (i: number, p: Partial<HomeRule>) => setRules((l) => l.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const num = (v: string) => Math.max(0, Math.min(99, Number(v) || 0));

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← BACK TO ADMIN DASHBOARD</button>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>ADMINISTRATOR</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">SCORED MATCHES</h1>
      <p className="mt-1 max-w-2xl text-sm text-mist">Matches of accepted series that are scored on the website. The assigned umpire (or you) scores them; the result, statistics and series result follow automatically.</p>
      {matches.error && <div className="mt-4"><Note tone="error">{matches.error}</Note></div>}
      {msg && <div className="mt-4"><Note tone={msg.tone}>{msg.text}</Note></div>}
      <div className="mt-5 space-y-5">
        {health.data && (health.data.notStarted.length + health.data.stalled.length + health.data.notSetUp.length + health.data.disputes.length > 0) && (
          <Panel title="NEEDS ATTENTION" accent="#d9534f">
            <ul className="space-y-2 text-sm">
              {health.data.disputes.map((d) => (
                <li key={d.key} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d9534f]/40 p-3"><span className="text-bone">Report from {d.boardName}: “{d.reason}” <button type="button" className="ml-2 font-semibold text-[#c9a24b]" onClick={() => nav('match', d.matchId)}>OPEN MATCH</button></span><button type="button" className={`${btnGhost} !w-auto !px-3 !py-1.5`} onClick={() => void api.adminDisputeResolve(d.key, 'checked').then(() => health.reload())}>MARK CHECKED</button></li>
              ))}
              {health.data.notStarted.map((m) => <li key={m.id} className="text-mist">Not started{m.overdue ? ' (overdue)' : ' today'}: {m.names[0]} v {m.names[1]} ({m.seriesName}, match {m.no}), umpire {m.umpire} <button type="button" className="ml-2 font-semibold text-[#c9a24b]" onClick={() => nav('match', m.id)}>OPEN</button></li>)}
              {health.data.stalled.map((m) => <li key={m.id} className="text-mist">No change for over 3 hours: {m.names[0]} v {m.names[1]}, umpire {m.umpire} <button type="button" className="ml-2 font-semibold text-[#c9a24b]" onClick={() => nav('match', m.id)}>OPEN</button></li>)}
              {health.data.notSetUp.map((m) => <li key={`${m.seriesId}-${m.no}`} className="text-mist">No umpire yet for {m.names[0]} v {m.names[1]} on {dateText(m.date)} ({m.seriesName}, match {m.no})</li>)}
            </ul>
          </Panel>
        )}
        <Panel title="AVAILABILITY BY DAY">
          <p className="text-sm text-mist">See the times both boards marked for a match day, the times they share, and the umpires who marked themselves free.</p>
          <input type="date" className={`${field} mt-3 !w-auto`} value={availDate} onChange={(e) => void loadAvail(e.target.value)} />
          {availDate && !avail && <p className="mt-3 text-sm text-smoke" aria-busy="true">Loading…</p>}
          {avail && !avail.matches.length && <p className="mt-3 text-sm text-mist">No scheduled match on this day.</p>}
          {avail?.matches.map((m) => (
            <div key={m.id} className="mt-3 rounded-lg border border-white/10 bg-ink p-3 text-sm">
              <p className="font-semibold text-bone">{m.names[0]} v {m.names[1]} <span className="text-xs font-normal text-smoke">({m.seriesName}, match {m.no}{m.setUp ? ` · umpire ${m.umpire}` : ' · not set up yet'})</span></p>
              {m.teams.map((t, i) => <p key={t} className="text-xs text-mist">{m.names[i]}: {m.boardSlots[t]?.join(', ') ?? 'has not marked yet'}</p>)}
              <p className="mt-1 text-xs" style={{ color: m.common.length ? '#2f9e6b' : '#d9534f' }}>Shared times: {m.common.length ? m.common.join(', ') : 'none'}</p>
              {m.common.length > 0 && <p className="mt-1 text-xs text-mist">Umpires free at a shared time: {avail.umpires.filter((u) => u.slots?.some((x) => m.common.includes(x))).map((u) => u.name).join(', ') || 'none marked'}</p>}
            </div>
          ))}
        </Panel>
        <Panel title="SET UP A MATCH" accent={GOLD}>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-smoke">Series
              <select className={`${field} mt-1`} value={seriesId} onChange={(e) => { setSeriesId(e.target.value); setNo(1); setRules([]); }}>
                <option value="">Choose a series…</option>
                {usable.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.host.name} v {s.opponents.map((o) => o.name).join(', ')})</option>)}
              </select>
            </label>
            <label className="text-xs text-smoke">Match
              <select className={`${field} mt-1`} value={no} onChange={(e) => setNo(Number(e.target.value))} disabled={!chosen}>
                {(chosen?.fixtures ?? []).map((f) => <option key={f.no} value={f.no} disabled={taken.has(`${seriesId}-${f.no}`)}>Match {f.no}{f.final ? ' (final)' : f.teams ? ` · ${f.teams.join(' v ')}` : ''}{f.date ? ` · ${dateText(f.date)}` : ''}{taken.has(`${seriesId}-${f.no}`) ? ' · already set up' : ''}</option>)}
              </select>
            </label>
            {fx?.final && (
              <>
                <label className="text-xs text-smoke">Final: first team
                  <select className={`${field} mt-1`} value={teamA} onChange={(e) => setTeamA(e.target.value)}><option value="">Choose…</option>{boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>
                </label>
                <label className="text-xs text-smoke">Final: second team
                  <select className={`${field} mt-1`} value={teamB} onChange={(e) => setTeamB(e.target.value)}><option value="">Choose…</option>{boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>
                </label>
              </>
            )}
            <label className="text-xs text-smoke sm:col-span-2">Umpire (an international match cannot use an umpire of a board that plays)
              <select className={`${field} mt-1`} value={umpire} onChange={(e) => setUmpire(e.target.value)}>
                <option value="">Choose an umpire account…</option>
                {active.map((u) => <option key={u.username} value={u.username}>{u.name} ({u.username}){u.board ? ` · ${u.board}` : ''}</option>)}
              </select>
            </label>
          </div>
          {club && (
            <div className="mt-4 rounded-lg border border-white/10 p-3">
              <p className="text-[11px] tracking-[0.14em] text-smoke">HOME BOARD POWER PLAY RULES (club) — the umpire sees “Power Play” on those overs and the site corrects the digits</p>
              {rules.map((r, i) => (
                <div key={i} className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-6">
                  <label className="text-[11px] text-smoke">From over<input className={`${field} mt-1`} inputMode="numeric" value={r.from} onChange={(e) => updRule(i, { from: num(e.target.value) })} /></label>
                  <label className="text-[11px] text-smoke">To over<input className={`${field} mt-1`} inputMode="numeric" value={r.to} onChange={(e) => updRule(i, { to: num(e.target.value) })} /></label>
                  <label className="text-[11px] text-smoke">Bowler min zeros<input className={`${field} mt-1`} inputMode="numeric" value={r.bowlMin} onChange={(e) => updRule(i, { bowlMin: num(e.target.value) })} /></label>
                  <label className="text-[11px] text-smoke">Batsman min zeros<input className={`${field} mt-1`} inputMode="numeric" value={r.batMin} onChange={(e) => updRule(i, { batMin: num(e.target.value) })} /></label>
                  <label className="text-[11px] text-smoke">Batsman max zeros (blank: none)<input className={`${field} mt-1`} inputMode="numeric" value={r.batMax ?? ''} onChange={(e) => updRule(i, { batMax: e.target.value === '' ? null : num(e.target.value) })} /></label>
                  <button type="button" onClick={() => setRules((l) => l.filter((_, k) => k !== i))} className={`${btnGhost} !w-auto self-end`}>REMOVE</button>
                </div>
              ))}
              <button type="button" onClick={() => setRules((l) => [...l, blankRule()])} className={`${btnGhost} mt-3 !w-auto`}>+ ADD A POWER PLAY RULE</button>
            </div>
          )}
          <button type="button" disabled={busy || !seriesId || !umpire || (fx?.final === true && (!teamA || !teamB))} onClick={() => void create()} className={`${btn} mt-4 !w-auto`} style={btnGold}>SET UP THE MATCH</button>
        </Panel>
        <Panel title={`MATCHES (${matches.data?.length ?? 0})`}>
          {!matches.data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !matches.data.length ? <p className="text-sm text-mist">No match has been set up yet.</p> : (
            <ul className="space-y-3">
              {matches.data.map((m) => (
                <Row key={m.id} m={m} umpires={active} busy={busy} nav={nav}
                  onUmpire={(u) => void run(() => api.adminMatchChange(m.id, { umpire: u }), 'Umpire changed.')}
                  onClose={(a, b) => void run(() => api.adminMatchClose(m.id, a, b), a === 'reopen' ? 'Match reopened.' : 'Match closed.')} />
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
