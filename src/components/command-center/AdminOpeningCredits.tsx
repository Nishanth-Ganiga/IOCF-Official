import { useEffect, useState } from 'react';
import { api, type OpeningCredits } from '../../data/commandApi';
import { GOLD, Note, Panel, errText, td, th } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
const n = (v: number | null) => (v === null ? '—' : v.toLocaleString('en-US'));

/** Administrator: what each board would start IOCF 2.0 with. Read only: nothing is applied and the current credits are untouched. */
export default function AdminOpeningCredits({ nav }: { nav: Nav }) {
  const [data, setData] = useState<OpeningCredits | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.openingCredits().then(setData).catch((e) => setError(errText(e)));
  }, []);
  const rows = [...(data?.rows ?? [])].sort((a, b) => (b.closing ?? -Infinity) - (a.closing ?? -Infinity) || a.name.localeCompare(b.name));
  const t = data?.totals;

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO ADMIN DASHBOARD
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">OPENING CREDITS PREVIEW</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">
          Every board starts IOCF 2.0 with up to <b className="text-bone">{n(data?.openingLimit ?? 100000)} available credits</b>, or what it has if that is less. Anything above that is <b className="text-bone">locked</b>, to be used only for stadiums and franchise packages. Nothing is lost.
        </p>
      </header>

      <div className="mt-6 space-y-4">
        <Note tone="warn"><b>Preview only.</b> Nothing here is applied. It uses today&apos;s balances (the sheet&apos;s credits plus the changes still pending), so the real figures are taken on the 2.0 start day.</Note>
        {error && <Note tone="error">{error}</Note>}
        {data && data.unfinishedSeries > 0 && <Note tone="info">{data.unfinishedSeries} accepted series have no result yet. Record every 1.0 result before the real opening, or its credits will be missing.</Note>}
        {t && t.boardsWithPending > 0 && <Note tone="info">{t.boardsWithPending} boards have credit changes not yet entered in the sheet. They are included below, but must be entered and marked before the real opening.</Note>}
        {t && t.boardsWithoutBalance > 0 && <Note tone="warn">{t.boardsWithoutBalance} boards have no credits figure in the sheet, so they cannot be shown.</Note>}
      </div>

      {t && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['CLOSING (1.0)', n(t.closing)],
            ['AVAILABLE AT START', n(t.available)],
            ['LOCKED AT START', n(t.locked)],
            ['BOARDS WITH LOCKED CREDITS', String(t.boardsReset)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-white/10 bg-ink-2 p-4">
              <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">{label}</p>
              <p className="mt-1 font-display text-3xl tracking-wide text-bone">{value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6">
        <Panel title="BOARD BY BOARD">
          {!data ? (
            <p className="text-sm text-smoke" aria-busy="true">{error ? '' : 'Loading…'}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className={th}>BOARD</th>
                    <th className={`${th} text-right`}>IN THE SHEET</th>
                    <th className={`${th} text-right`}>PENDING</th>
                    <th className={`${th} text-right`}>CLOSING</th>
                    <th className={`${th} text-right`}>AVAILABLE</th>
                    <th className={`${th} text-right`}>LOCKED</th>
                    <th className={th}>NOTE</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.slug} className="border-b border-white/5">
                      <td className={td}>{r.name}</td>
                      <td className={`${td} text-right text-mist`}>{n(r.sheet)}</td>
                      <td className={`${td} text-right text-mist`}>{r.pending ? n(r.pending) : '—'}</td>
                      <td className={`${td} text-right`}>{n(r.closing)}</td>
                      <td className={`${td} text-right font-semibold`} style={{ color: GOLD }}>{n(r.available)}</td>
                      <td className={`${td} text-right`}>{n(r.locked)}</td>
                      <td className={`${td} text-xs text-mist`}>{r.frozen ? 'Starts frozen' : r.overdrawn ? 'Starts below zero' : r.closing !== null && r.closing < (data.openingLimit) ? 'Keeps its balance' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-3 text-[12px] leading-relaxed text-smoke">A board below zero starts with that negative balance, and at {n(data?.overdraftLimit ?? -50000)} or lower it starts frozen (no new series, trades, signings or requests until it recovers).</p>
        </Panel>
      </div>
    </div>
  );
}
