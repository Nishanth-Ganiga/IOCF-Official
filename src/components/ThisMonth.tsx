import { useMemo, type ReactNode } from 'react';
import { latestMonth, monthHighlights } from '../data/boardHistory.mjs';
import { movement } from '../data/boardInsights';
import type { ProfileId } from '../data/portfolio';
import { store } from '../data/store';
import { useSeriesEvents } from './BoardHistory';

const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** "This month in IOCF": written automatically from the finished series of the latest busy month, and from the rankings that moved. */
export default function ThisMonth({ onSwitch }: { onSwitch: (id: ProfileId) => void }) {
  const events = useSeriesEvents();
  const month = useMemo(() => latestMonth(events, 5), [events]);
  const hl = useMemo(() => (month ? monthHighlights(events, month) : null), [events, month]);
  const risers = useMemo(
    () =>
      (store.boards ?? [])
        .map((b) => ({ name: b.name, by: movement(b) ?? 0 }))
        .filter((x) => x.by > 0)
        .sort((a, b) => b.by - a.by || a.name.localeCompare(b.name))
        .slice(0, 3),
    [],
  );
  if (!hl || hl.series === 0 || !month) return null;
  const label = new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const open = (name: string) => {
    window.location.hash = `#/board/${slugOf(name)}`;
    onSwitch('board');
  };
  const link = (name: string) => (
    <button key={name} type="button" onClick={() => open(name)} className="font-semibold text-bone underline-offset-2 transition hover:text-[#c9a24b] hover:underline">{name}</button>
  );
  const join = (names: string[]): ReactNode[] => names.flatMap((n, i) => [i ? (i === names.length - 1 ? ' and ' : ', ') : '', link(n)]);
  const tile = (title: string, body: ReactNode) => (
    <li className="rounded-2xl border border-white/10 bg-ink-2 p-5">
      <p className="text-[10px] font-semibold tracking-[0.22em] text-smoke">{title}</p>
      <div className="mt-2 text-sm leading-relaxed text-mist">{body}</div>
    </li>
  );
  return (
    <section aria-label="This month in IOCF" className="gutter pb-6">
      <h2 className="mb-1 text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]">THIS MONTH IN IOCF · {label.toUpperCase()}</h2>
      <p className="mb-4 text-xs text-smoke">Worked out automatically from the finished series and the rankings.</p>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tile('SERIES PLAYED', <><span className="font-display text-4xl tracking-wide text-bone">{hl.series}</span> series by <b className="text-bone">{hl.boards}</b> boards</>)}
        {hl.mostWon && tile('MOST SERIES WON', <>{join(hl.mostWon.boards.map((b) => b.name))}: <b className="text-bone">{hl.mostWon.value}</b> {hl.mostWon.value === 1 ? 'series' : 'series'}</>)}
        {hl.biggestWin && tile('BIGGEST WIN', <>{link(hl.biggestWin.winner)} beat {hl.biggestWin.loser || 'their opponent'} <b className="text-bone">{hl.biggestWin.score}</b> in the {hl.biggestWin.name}</>)}
        {hl.mostPlayed && tile('BUSIEST BOARD', <>{join(hl.mostPlayed.boards.map((b) => b.name))}: <b className="text-bone">{hl.mostPlayed.value}</b> series</>)}
        {tile('UNBEATEN', hl.unbeaten.length ? <>{join(hl.unbeaten.slice(0, 4).map((u) => u.name))}: won every series they played (3 or more)</> : <>No board with 3 or more series won them all.</>)}
        {risers.length > 0 && tile('RISING IN THE RANKINGS', <>{risers.map((r, i) => <span key={r.name}>{i ? ', ' : ''}{link(r.name)} <span className="text-[#4fae8a]">▲{r.by}</span></span>)}</>)}
      </ul>
    </section>
  );
}
