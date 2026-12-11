import { useCallback, useEffect, useState } from 'react';
import { api, type UmpirePreview, type UmpireRankRow } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGold, errText, field, td, th } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
type View = 'season' | 'month' | 'duty';

const fmt = (n: number) => n.toLocaleString('en-US');
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });

function RankTable({ rows, empty }: { rows: UmpireRankRow[]; empty: string }) {
  if (!rows.length) return <p className="py-8 text-center text-sm text-mist">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] text-left">
        <thead>
          <tr className="border-b border-white/10">
            <th className={th}>RANK</th>
            <th className={th}>UMPIRE</th>
            <th className={th}>BOARD</th>
            <th className={`${th} text-right`}>MATCHES</th>
            <th className={`${th} text-right`}>POINTS</th>
            <th className={`${th} text-right`} title="What the umpire's board earns from him">CREDITS FOR HIS BOARD</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-white/5">
              <td className={td}>{r.rank}</td>
              <td className={td}>{r.name}</td>
              <td className={`${td} text-mist`}>{r.boardName}</td>
              <td className={`${td} text-right`}>{r.matches}</td>
              <td className={`${td} text-right font-semibold`} style={{ color: GOLD }}>{fmt(r.points)}</td>
              <td className={`${td} text-right`}>{fmt(r.credits)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Administrator: the IOCF 2.0 umpire ranking PREVIEW. Read only: nothing is saved or counted. */
export default function AdminUmpirePreview({ nav }: { nav: Nav }) {
  const [start, setStart] = useState('2026-01-01');
  const [month, setMonth] = useState('');
  const [view, setView] = useState<View>('season');
  const [data, setData] = useState<UmpirePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = useCallback(async (m?: string) => {
    setBusy(true);
    setError('');
    try {
      const r = await api.umpirePreview(start, m ?? (month || undefined));
      setData(r);
      setMonth(r.monthShown);
    } catch (e) {
      setError(errText(e));
    }
    setBusy(false);
  }, [start, month]);
  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const monthChoices = data ? [...new Set([...data.months, data.monthShown])].sort() : [];
  const tab = (id: View, label: string) => (
    <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)} className={`rounded-full border px-4 py-1.5 text-xs font-semibold tracking-wide transition ${view === id ? 'border-[#c9a24b] bg-[#c9a24b] text-ink' : 'border-white/15 text-mist hover:border-white/40 hover:text-bone'}`}>{label}</button>
  );

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO ADMIN DASHBOARD
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">UMPIRE RANKING PREVIEW</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">
          What the IOCF 2.0 umpire ranking would look like from the matches recorded on the site: points by format, the credits each board earns from its umpires, and which boards have the 2 active umpires the monthly duty asks for.
        </p>
      </header>
      <div className="mt-6 space-y-4">
        <Note tone="warn"><b>Preview only.</b> Nothing here is saved or counted. It uses the series matches recorded with an umpire and a result; tournament and league matches are not included yet, and the public Umpire Rankings still show the IOCF 1.0 points.</Note>
        {error && <Note tone="error">{error}</Note>}
      </div>

      <div className="mt-6">
        <Panel title="WHAT TO LOOK AT">
          <div className="grid items-end gap-4 sm:grid-cols-[12rem_14rem_auto]">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">COUNT MATCHES FROM</span>
              <input type="date" className={field} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">MONTH</span>
              <select className={field} value={month} onChange={(e) => setMonth(e.target.value)}>
                {(monthChoices.length ? monthChoices : [month]).filter(Boolean).map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
              </select>
            </label>
            <button type="button" disabled={busy || !start} onClick={() => void run(month)} className={btn} style={btnGold}>{busy ? 'WORKING…' : 'SHOW'}</button>
          </div>
        </Panel>
      </div>

      {data && (
        <div className="mt-6 space-y-6">
          <p className="text-sm text-mist"><b className="text-bone">{data.totals.matches}</b> matches by <b className="text-bone">{data.totals.umpires}</b> umpires counted. In {monthName(data.monthShown)}, <b className="text-bone">{data.totals.boardsShort}</b> boards would be short of the 2 active umpires.</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="View">{tab('season', 'Whole period')}{tab('month', monthName(data.monthShown))}{tab('duty', 'Monthly duty by board')}</div>
          <Panel title={view === 'season' ? 'UMPIRE RANKING · WHOLE PERIOD' : view === 'month' ? `UMPIRE RANKING · ${monthName(data.monthShown).toUpperCase()}` : `MONTHLY DUTY · ${monthName(data.monthShown).toUpperCase()}`}>
            {view === 'season' && <RankTable rows={data.season} empty="No umpired match with a result is recorded in this period." />}
            {view === 'month' && <RankTable rows={data.month} empty="No umpired match with a result is recorded in this month." />}
            {view === 'duty' && (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left">
                  <thead>
                    <tr className="border-b border-white/10">
                      <th className={th}>BOARD</th>
                      <th className={`${th} text-right`}>UMPIRES REGISTERED</th>
                      <th className={`${th} text-right`}>ACTIVE THIS MONTH</th>
                      <th className={`${th} text-right`}>SHORT BY</th>
                      <th className={`${th} text-right`} title="The fine a first month of shortfall would bring">FIRST-MONTH FINE</th>
                      <th className={`${th} text-right`}>POINTS</th>
                      <th className={`${th} text-right`}>CREDITS EARNED</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...data.boards].sort((a, b) => b.shortfall - a.shortfall || a.name.localeCompare(b.name)).map((b) => (
                      <tr key={b.slug} className="border-b border-white/5">
                        <td className={td}>{b.name}</td>
                        <td className={`${td} text-right`}>{b.registered}</td>
                        <td className={`${td} text-right`}>{b.active}</td>
                        <td className={`${td} text-right ${b.shortfall ? 'font-semibold text-[#e5132b]' : 'text-mist'}`}>{b.shortfall || '—'}</td>
                        <td className={`${td} text-right`}>{b.fineIfFirstMonth ? fmt(b.fineIfFirstMonth) : '—'}</td>
                        <td className={`${td} text-right`}>{fmt(b.points)}</td>
                        <td className={`${td} text-right`}>{fmt(b.credits)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 text-[12px] leading-relaxed text-smoke">An active umpire hosted at least one completed match in the month. A board needs 2. The fine shown is what the first month of a shortfall would cost (5,000 per missing umpire); it is a preview, and the first month of IOCF 2.0 has no fines.</p>
              </div>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
