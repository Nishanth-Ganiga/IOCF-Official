import { useState } from 'react';
import { api, type CcUser } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, useLoad } from './Iocf2Ui';
import SlotDays from './SlotDays';
import UmpireScoring from './UmpireScoring';

type Nav = (...parts: string[]) => void;
const dateText = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Date to be fixed');
const STATUS: Record<string, string> = { scheduled: 'Not started', toss: 'Not started', live: 'Being scored', done: 'Finished', walkover: 'Walkover', not_played: 'Not played', manual: 'Closed by the administrator' };

/** The umpire's page: the matches the administrator assigned, a practice match to learn the scoring, and the scoring page itself. */
export default function UmpireHome({ user, nav, parts }: { user: CcUser; nav: Nav; parts: string[] }) {
  const { data, error, reload } = useLoad(() => api.scoreMatches(), [parts[0]]);
  const avail = useLoad(() => api.umpireAvailability(), [parts[0]]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  if (parts[0] === 'match' && parts[1]) return <UmpireScoring id={parts[1]} nav={nav} />;
  const practice = async () => {
    setBusy(true);
    setMsg('');
    try {
      const m = await api.practiceCreate();
      nav('match', m.id);
      return;
    } catch (e) {
      setMsg(errText(e));
    }
    setBusy(false);
  };
  const remove = async (id: string) => {
    setBusy(true);
    try {
      await api.practiceDelete(id);
      await reload();
    } catch (e) {
      setMsg(errText(e));
    }
    setBusy(false);
  };
  const real = (data ?? []).filter((m) => !m.practice);
  const prac = (data ?? []).filter((m) => m.practice);
  return (
    <div className="gutter pb-20 pt-24 sm:pt-28">
      <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>UMPIRE</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">MY MATCHES</h1>
      <p className="mt-1 text-sm text-mist">Welcome, {user.umpireName ?? user.username}. You can score only the matches the administrator has assigned to you.</p>
      {(error || msg) && <div className="mt-4"><Note tone="error">{error || msg}</Note></div>}
      <div className="mt-5 space-y-5">
        <Panel title={`ASSIGNED MATCHES (${real.length})`} accent={GOLD}>
          {!data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !real.length ? <p className="text-sm text-mist">No match has been assigned to you yet.</p> : (
            <ul className="space-y-3">
              {real.map((m) => (
                <li key={m.id} className="rounded-xl border border-white/10 bg-ink p-4">
                  <p className="text-[11px] tracking-[0.14em] text-smoke">{m.seriesName.toUpperCase()} · MATCH {m.no} · {m.format}</p>
                  <p className="mt-1 text-lg font-semibold text-bone">{m.names[0]} v {m.names[1]}</p>
                  <p className="mt-1 text-sm text-mist">{dateText(m.date)} · {STATUS[m.status] ?? m.status}{m.result ? ` · ${m.result}` : ''}</p>
                  <button type="button" onClick={() => nav('match', m.id)} className={`${btnGhost} mt-3 w-full !py-3.5 sm:w-auto`}>{m.editable ? (m.status === 'done' ? 'OPEN / CORRECT' : 'SCORE THIS MATCH') : 'VIEW'}</button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="WHEN CAN YOU SCORE?">
          <p className="mb-3 text-sm text-mist">Mark every time you are free on the days ahead (at least 3, or none if you are not available). The administrator assigns matches from what the boards and the umpires marked.</p>
          {avail.error && <Note tone="error">{avail.error}</Note>}
          {!avail.data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : (
            <details>
              <summary className="cursor-pointer rounded-lg border border-white/10 bg-ink px-4 py-3 text-sm font-semibold text-bone">MARK MY TIMES (NEXT 14 DAYS)</summary>
              <div className="mt-3"><SlotDays days={avail.data.days} slots={avail.data.slots} min={avail.data.min} allowNone save={(d, sl) => api.umpireAvailabilitySet(d, sl).then(() => undefined)} /></div>
            </details>
          )}
        </Panel>
        <Panel title="PRACTICE MATCH">
          <p className="text-sm text-mist">Learn the scoring without any risk: the site splits the players of your own board into two teams for a 5 overs, 5 wickets match. It is never shown publicly and counts for nothing.</p>
          <button type="button" disabled={busy} onClick={() => void practice()} className={`${btn} mt-3 w-full !py-3.5 sm:w-auto`} style={btnGold}>START A PRACTICE MATCH</button>
          {prac.length > 0 && (
            <ul className="mt-4 space-y-2">
              {prac.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-ink px-3 py-2 text-sm">
                  <span className="text-bone">{m.names[0]} v {m.names[1]} <span className="text-smoke">· {STATUS[m.status] ?? m.status}{m.result ? ` · ${m.result}` : ''}</span></span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => nav('match', m.id)} className={`${btnGhost} !px-3 !py-1.5`}>OPEN</button>
                    <button type="button" disabled={busy} onClick={() => void remove(m.id)} className={`${btnGhost} !px-3 !py-1.5`}>DELETE</button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
