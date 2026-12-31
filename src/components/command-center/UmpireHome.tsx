import { api, type CcUser } from '../../data/commandApi';
import { GOLD, Note, Panel, useLoad } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
const dateText = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Date to be fixed');
const STATUS: Record<string, string> = { scheduled: 'Not started', toss: 'Not started', live: 'Being scored', done: 'Finished', walkover: 'Walkover', not_played: 'Not played', manual: 'Closed by the administrator' };

/** The umpire's page: the matches the administrator assigned. (The scoring page opens from here.) */
export default function UmpireHome({ user }: { user: CcUser; nav: Nav; parts: string[] }) {
  const { data, error } = useLoad(() => api.scoreMatches(), []);
  return (
    <div className="gutter pb-20 pt-28">
      <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>UMPIRE</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">MY MATCHES</h1>
      <p className="mt-1 text-sm text-mist">Welcome, {user.umpireName ?? user.username}. You can score only the matches the administrator has assigned to you.</p>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      <div className="mt-5">
        <Panel title={`ASSIGNED MATCHES (${data?.length ?? 0})`} accent={GOLD}>
          {!data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !data.length ? <p className="text-sm text-mist">No match has been assigned to you yet.</p> : (
            <ul className="space-y-3">
              {data.map((m) => (
                <li key={m.id} className="rounded-xl border border-white/10 bg-ink p-4">
                  <p className="text-[11px] tracking-[0.14em] text-smoke">{m.seriesName.toUpperCase()} · MATCH {m.no} · {m.format}</p>
                  <p className="mt-1 text-lg font-semibold text-bone">{m.names[0]} v {m.names[1]}</p>
                  <p className="mt-1 text-sm text-mist">{dateText(m.date)} · {STATUS[m.status] ?? m.status}{m.result ? ` · ${m.result}` : ''}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
