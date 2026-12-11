import { useEffect, useMemo, useState } from 'react';
import type { Board } from '../data/boards';
import { headToHead, milestonesOf, seriesEvents, type HistoryEvent } from '../data/boardHistory.mjs';
import type { api } from '../data/commandApi';
import { keyOf, seriesRecords } from '../data/seriesRecords';
import { loadSiteSeries } from '../data/siteSeries';
import { store } from '../data/store';
import { Card, Fact } from './IocfPlayers';

type SiteResults = Awaited<ReturnType<typeof api.seriesResults>>;
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const boardNameOf = (s: string) => store.boards.find((b) => slugOf(b.name) === s)?.name ?? s;

/** Every finished series (the earlier records, then the ones announced on the site), oldest first. */
export function useSeriesEvents(): HistoryEvent[] {
  const [site, setSite] = useState<SiteResults>({ series: [], meta: {} });
  useEffect(() => {
    let live = true;
    void loadSiteSeries().then((r) => live && setSite(r));
    return () => {
      live = false;
    };
  }, []);
  return useMemo(
    () =>
      seriesEvents({
        // a format given on the site to an earlier series wins over the sheet's
        records: seriesRecords().completed.map((r) => ({ ...r, format: site.meta[keyOf(r)] ?? r.format })),
        site: [...site.series].reverse(),
        nameOf: boardNameOf,
      }),
    [site],
  );
}

/** A board's record, streaks and milestones, from its finished series. */
export function StreaksCard({ board, className = '' }: { board: Board; className?: string }) {
  const events = useSeriesEvents();
  const m = useMemo(() => milestonesOf(events, slugOf(board.name)), [events, board.name]);
  const streak = m.current.type === 'none' ? '—' : `${m.current.type === 'win' ? 'Won' : 'Lost'} ${m.current.length} in a row`;
  return (
    <Card title="STREAKS & MILESTONES" className={className}>
      {m.played === 0 ? (
        <p className="text-sm text-smoke">No finished series on record yet.</p>
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Fact label="Series played" value={String(m.played)} />
            <Fact label="Won · drawn · lost" value={`${m.won} · ${m.drawn} · ${m.lost}`} />
            <Fact label="Win rate" value={m.winRate === null ? '—' : `${Math.round(m.winRate * 100)}%`} />
            <Fact label="Current run" value={streak} />
            <Fact label="Longest winning run" value={m.longestWinStreak ? `${m.longestWinStreak} series` : '—'} />
            <Fact label="Whitewash wins" value={String(m.whitewashWins)} />
            {m.biggestWin && <Fact label="Biggest win" value={`${m.biggestWin.score} vs ${m.biggestWin.against} · ${m.biggestWin.name}`} />}
          </dl>
          <p className="mt-4 text-[11px] text-smoke">From the finished series on record. A series with no winner counts as a drawn one. Whitewashes and the biggest win use the earlier records, where the score is known.</p>
        </>
      )}
    </Card>
  );
}

/** The series two boards have played against each other. */
export function SeriesHeadToHead({ a, b }: { a: Board; b: Board }) {
  const events = useSeriesEvents();
  const sa = slugOf(a.name);
  const sb = slugOf(b.name);
  const h = useMemo(() => headToHead(events, sa, sb), [events, sa, sb]);
  return (
    <section aria-label="Series head to head" className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5">
      <h2 className="mb-3 text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]">SERIES HEAD TO HEAD</h2>
      {h.played === 0 ? (
        <p className="text-sm text-smoke">{a.name} and {b.name} have not played a series against each other yet.</p>
      ) : (
        <>
          <p className="text-sm text-bone">
            <span className="font-semibold">{a.name}</span> {h.aWins} – {h.bWins} <span className="font-semibold">{b.name}</span>
            <span className="text-mist"> · {h.draws} drawn · {h.played} {h.played === 1 ? 'series' : 'series'} played</span>
          </p>
          <ul className="mt-3 space-y-1.5 text-[13px]">
            {h.series.slice(0, 12).map((s) => (
              <li key={s.id} className="flex flex-wrap justify-between gap-x-3 border-l border-[#c9a24b]/40 pl-3 text-bone">
                <span>
                  {s.name}
                  <span className="text-mist"> · {s.winner === 'a' ? `${a.name} won` : s.winner === 'b' ? `${b.name} won` : 'drawn'}{s.score ? ` ${s.score}` : ''}</span>
                </span>
                <span className="text-xs text-mist">{[s.format, s.month].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
          {h.series.length > 12 && <p className="mt-2 text-[11px] text-smoke">The latest 12 of {h.series.length} series are shown.</p>}
        </>
      )}
      <p className="mt-3 text-[11px] text-smoke">Bilateral series only. The score is shown from {a.name}&apos;s side where it is known.</p>
    </section>
  );
}
