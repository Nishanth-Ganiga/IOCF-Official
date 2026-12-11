import { useState } from 'react';
import { api, type CouncilPreview } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGold, errText, field, td, th } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;

const COUNCIL: Record<string, string> = { champions: 'Champions', established: 'Established', challengers: 'Challengers', origins: 'Origins' };
const SOURCE: Record<string, string> = {
  seats: 'the council seats set in IOCF 2.0',
  sheet: "the sheet's older council list (only some boards are in it)",
  none: 'none: no board has a council yet, so every opponent counts as the same council',
};
const monthName = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'short', year: 'numeric' });
const STATUS = { swap: 'Swap', kept: 'No move (guard)', skipped: 'Skipped' } as const;

/** Administrator: the IOCF 2.0 council score PREVIEW. Read only: it shows what the scores and the review would be; nothing is saved, ranked or counted. */
export default function AdminCouncilPreview({ nav }: { nav: Nav }) {
  const [start, setStart] = useState('2026-01-01');
  const [months, setMonths] = useState(3);
  const [data, setData] = useState<CouncilPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setError('');
    try {
      setData(await api.councilPreview(start, months));
    } catch (e) {
      setError(errText(e));
    }
    setBusy(false);
  };
  const rows = [...(data?.rows ?? [])].sort((a, b) => b.quarter.score - a.quarter.score || a.name.localeCompare(b.name));
  const nameOf = (slug: string) => data?.rows.find((r) => r.slug === slug)?.name ?? slug;

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO ADMIN DASHBOARD
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">COUNCIL SCORE PREVIEW</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">
          See what the IOCF 2.0 scores and the quarterly review would be if 2.0 had started on a date you choose, using the real series. It is a check on the rules (the weights, the promotion guard, how far boards choose easy opponents), not a result.
        </p>
      </header>

      <div className="mt-6">
        <Note tone="warn"><b>Preview only.</b> Nothing here is saved, ranked, paid or counted, and IOCF 1.0 is not affected. This first version scores series and activity; tournaments and awards are not included yet.</Note>
      </div>

      <div className="mt-6">
        <Panel title="WHAT TO TRY">
          <div className="grid items-end gap-4 sm:grid-cols-[12rem_10rem_auto]">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">AS IF 2.0 STARTED ON</span>
              <input type="date" className={field} value={start} onChange={(e) => setStart(e.target.value)} />
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">MONTHS TO SHOW</span>
              <select className={field} value={months} onChange={(e) => setMonths(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <button type="button" disabled={busy || !start} onClick={() => void run()} className={btn} style={btnGold}>{busy ? 'WORKING…' : 'RUN PREVIEW'}</button>
          </div>
          <p className="mt-3 text-[12px] text-smoke">The earlier IOCF records are the 2026 season. The quarter score and the review use the first three months.</p>
        </Panel>
      </div>

      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}

      {data && (
        <div className="mt-6 space-y-6">
          <Panel title="WHAT WAS USED">
            <ul className="space-y-1 text-sm leading-relaxed text-mist">
              <li><b className="text-bone">{data.counted.series}</b> series in {data.months.map(monthName).join(', ')} counted: {data.counted.withMatchScores} with match scores, {data.counted.resultOnly} on the series result only.</li>
              <li>Councils from <b className="text-bone">{SOURCE[data.councilSource]}</b>. {data.counted.boardsWithoutCouncil > 0 && <>{data.counted.boardsWithoutCouncil} boards have no council here, so their opponents count as the same council and they are left out of the review.</>}</li>
              {(data.skipped.noDate > 0 || data.skipped.unknownFormat > 0) && <li>Left out: {data.skipped.noDate} series with no usable date and {data.skipped.unknownFormat} with an unknown format.</li>}
            </ul>
          </Panel>

          <Panel title="THE REVIEW THAT WOULD FOLLOW">
            <ul className="space-y-2 text-sm">
              {data.review.borders.map((b) => (
                <li key={b.border} className="flex flex-wrap justify-between gap-x-4 border-l border-[#c9a24b]/40 pl-3 text-bone">
                  <span>
                    {b.border.split('-').map((c) => COUNCIL[c]).join(' ↔ ')}: {b.status === 'swap' ? <><b>{b.upName ?? b.up}</b> up, <b>{b.downName ?? b.down}</b> down</> : <span className="text-mist">{b.reason}</span>}
                  </span>
                  <span className="text-xs text-mist">{STATUS[b.status]}</span>
                </li>
              ))}
            </ul>
            {data.review.moved.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {Object.entries(data.review.after).map(([c, list]) => (
                  <div key={c}>
                    <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">{COUNCIL[c].toUpperCase()} AFTER</p>
                    <ol className="mt-1 list-decimal pl-5 text-sm text-bone">{list.map((s) => <li key={s}>{nameOf(s)}</li>)}</ol>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <Panel title="SCORES">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className={th}>BOARD</th>
                    <th className={th}>COUNCIL</th>
                    {data.months.map((m) => <th key={m} className={`${th} text-right`}>{monthName(m).toUpperCase()}</th>)}
                    <th className={`${th} text-right`}>QUARTER</th>
                    <th className={`${th} text-right`}>SERIES</th>
                    <th className={`${th} text-right`} title="Opponents that were in a higher, the same, or a lower council">OPPONENTS ↑ = ↓</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.slug} className="border-b border-white/5">
                      <td className={td}>{r.name}</td>
                      <td className={`${td} text-mist`}>{r.council ? COUNCIL[r.council] : '—'}</td>
                      {data.months.map((m) => <td key={m} className={`${td} text-right`}>{r.months[m].total.toFixed(1)}</td>)}
                      <td className={`${td} text-right font-semibold`} style={{ color: GOLD }}>{r.quarter.score.toFixed(1)}</td>
                      <td className={`${td} text-right`}>{r.quarter.series}</td>
                      <td className={`${td} text-right text-mist`}>{r.mix.higher} · {r.mix.same} · {r.mix.lower}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-[12px] leading-relaxed text-smoke">
              A board with fewer than 2 series in a month loses 5 points; hosting a series adds 2 (activity is capped at ±10). “Opponents ↑ = ↓” counts the boards faced from a higher council, the same one, and a lower one: a board that mostly meets lower councils may be choosing easy opponents.
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
