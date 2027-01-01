import { useEffect, useState } from 'react';
import { api, type SeriesMatchesView } from '../../data/commandApi';
import { errText } from './Iocf2Ui';
import { FinalTeams } from './SeriesDetailsView';

const sel = 'mt-1 w-full rounded-lg border border-white/15 bg-ink px-2.5 py-2 text-sm text-bone outline-none focus:border-[#c9a24b]';
const lab = 'block text-[10px] font-semibold tracking-[0.16em] text-smoke';
type Row = { winner: string; umpire: string; mom: string; bat: string; bowl: string };
const day = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : '');

/**
 * Administrator: for every match of a series, the Umpire, Man of the Match, Best Batsman and Best Bowler (they used to be typed in the sheet).
 * The umpire list is every IOCF umpire; the three player lists only offer players of the boards playing that match.
 */
export default function SeriesMatchDetails({ id }: { id: string }) {
  const [view, setView] = useState<SeriesMatchesView | null>(null);
  const [rows, setRows] = useState<Record<number, Row>>({});
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    api.seriesMatches(id).then((v) => {
      setView(v);
      setRows(Object.fromEntries(v.fixtures.map((f) => {
        const d = v.details[String(f.no)] ?? {};
        const p = (x?: { board: string; key: string }) => (x ? `${x.board}|${x.key}` : '');
        return [f.no, { winner: d.winner ? (d.winner.draw ? 'draw' : (d.winner.board ?? '')) : '', umpire: d.umpire?.name ?? '', mom: p(d.mom), bat: p(d.bat), bowl: p(d.bowl) }];
      })));
    }, (e) => setError(errText(e)));
  }, [id, tick]);

  if (error) return <p role="alert" className="mt-3 text-sm text-crimson-2">{error}</p>;
  if (!view) return <p className="mt-3 text-sm text-smoke" aria-busy="true">Loading the matches…</p>;
  const set = (no: number, k: keyof Row, v: string) => setRows({ ...rows, [no]: { ...rows[no], [k]: v } });
  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.saveSeriesMatches(id, view.fixtures.map((f) => ({ no: f.no, ...rows[f.no] })));
      setMsg({ ok: true, text: 'Match details saved.' });
    } catch (e) {
      setMsg({ ok: false, text: errText(e) });
    }
    setBusy(false);
  };
  const options = (f: SeriesMatchesView['fixtures'][number]) => (f.teams ?? view.series.boards).map((b) => (
    <optgroup key={b.slug} label={`${b.name}${view.series.boards.find((x) => x.slug === b.slug)?.source === 'squad' ? ' (squad)' : ''}`}>
      {(view.players[b.slug] ?? []).map((p) => <option key={`${b.slug}|${p.key}`} value={`${b.slug}|${p.key}`}>{p.name}</option>)}
    </optgroup>
  ));

  return (
    <div className="mt-3 space-y-3">
      <p className="text-xs text-smoke">Choose who won, the umpire and the three awards for each match, before or after it is played. The player lists show only the players of the boards in that match (the announced squad where there is one).</p>
      {view.fixtures.map((f) => (
        <div key={f.no} className="rounded-lg border border-white/10 bg-black/30 p-3">
          <p className="text-sm text-bone">
            <b>Match {f.no}</b>{f.final ? ' · Final' : ''} <span className="text-mist">{f.teams ? f.teams.map((t) => t.name).join(' vs ') : 'teams decided after the league matches'}{f.date ? ` · ${day(f.date)}` : ''}</span>
          </p>
          {f.final && <FinalTeams boards={view.series.boards} current={f.teams ? f.teams.map((t) => t.slug) : null} save={(teams) => api.adminSeriesFinalSet(id, teams).then(() => setTick((n) => n + 1))} hl="#c9a24b" />}
          <div className="mt-2 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className={lab}>WHO WON
              <select value={rows[f.no]?.winner ?? ''} onChange={(e) => set(f.no, 'winner', e.target.value)} className={sel}>
                <option value="">—</option>
                {(f.teams ?? view.series.boards).map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
                <option value="draw">Drawn / no result</option>
              </select>
            </label>
            <label className={lab}>UMPIRE
              <select value={rows[f.no]?.umpire ?? ''} onChange={(e) => set(f.no, 'umpire', e.target.value)} className={sel}>
                <option value="">—</option>
                {view.umpires.map((u) => <option key={u.name} value={u.name}>{u.name} ({u.boardName})</option>)}
              </select>
            </label>
            {([['mom', 'MAN OF THE MATCH'], ['bat', 'BEST BATSMAN'], ['bowl', 'BEST BOWLER']] as const).map(([k, title]) => (
              <label key={k} className={lab}>{title}
                <select value={rows[f.no]?.[k] ?? ''} onChange={(e) => set(f.no, k, e.target.value)} className={sel}>
                  <option value="">—</option>
                  {options(f)}
                </select>
              </label>
            ))}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={() => void save()} className="rounded-lg bg-[#c9a24b] px-5 py-2.5 text-xs font-bold tracking-[0.2em] text-ink transition hover:brightness-110 disabled:opacity-50">{busy ? 'SAVING…' : 'SAVE MATCH DETAILS'}</button>
        {msg && <span role="status" className={`text-xs ${msg.ok ? 'text-[#6fcf8e]' : 'text-crimson-2'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}
