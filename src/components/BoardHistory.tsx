import { useEffect, useMemo, useState } from 'react';
import type { Board } from '../data/boards';
import { formOf, headToHead, milestonesOf, rankSeries, rivalries, rivalsOf, seriesEvents, type HistoryEvent } from '../data/boardHistory.mjs';
import { FORMAT_ORDER, rankIn } from '../data/boardInsights';
import type { api } from '../data/commandApi';
import { keyOf, seriesRecords } from '../data/seriesRecords';
import { loadSiteSeries } from '../data/siteSeries';
import { store } from '../data/store';
import { navigate } from './boardKit';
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

/* ---------- form guide ---------- */

const FORM_STYLE = { W: 'bg-[#4fae8a] text-ink', D: 'bg-[#d99a2b] text-ink', L: 'bg-[#e5132b] text-white' } as const;
const FORM_WORD = { W: 'won', D: 'drawn', L: 'lost' } as const;

/** The last results of a board as little badges: green W, amber D, red L (oldest first). */
export function FormBadges({ form, className = '' }: { form: ('W' | 'D' | 'L')[]; className?: string }) {
  if (!form.length) return null;
  return (
    <span role="img" aria-label={`Last ${form.length} series: ${form.map((f) => FORM_WORD[f]).join(', ')}`} className={`inline-flex gap-1 ${className}`}>
      {form.map((f, i) => (
        <span key={i} aria-hidden className={`flex h-5 w-5 items-center justify-center rounded text-[10px] font-bold ${FORM_STYLE[f]}`}>{f}</span>
      ))}
    </span>
  );
}

/** One lookup for every board's recent form (for a list of boards): slug -> its last results. */
export function useFormMap(n = 5) {
  const events = useSeriesEvents();
  return useMemo(() => {
    const slugs = new Set(events.flatMap((e) => e.boards));
    const map = new Map<string, ('W' | 'D' | 'L')[]>();
    for (const slug of slugs) map.set(slug, formOf(events, slug, n));
    return (slug: string) => map.get(slug) ?? [];
  }, [events, n]);
}

/** "FORM  W W L W D" for one board. */
export function BoardForm({ board, className = '' }: { board: Board; className?: string }) {
  const form = useFormMap()(slugOf(board.name));
  if (!form.length) return null;
  return (
    <div className={`flex items-center gap-2 text-[11px] font-semibold tracking-[0.2em] text-smoke ${className}`}>
      FORM <FormBadges form={form} />
      <span className="font-normal tracking-normal text-mist">(last {form.length} series)</span>
    </div>
  );
}

/* ---------- top rivals ---------- */

export function TopRivalsCard({ board, className = '' }: { board: Board; className?: string }) {
  const events = useSeriesEvents();
  const slug = slugOf(board.name);
  const rivals = useMemo(() => rivalsOf(events, slug, 3), [events, slug]);
  return (
    <Card title="TOP RIVALS" className={className}>
      {rivals.length === 0 ? (
        <p className="text-sm text-smoke">No series against a single opponent are recorded yet.</p>
      ) : (
        <ul className="space-y-3">
          {rivals.map((r) => (
            <li key={r.slug}>
              <button type="button" onClick={() => navigate('compare', `${slug},${r.slug}`)} className="flex w-full flex-wrap items-baseline justify-between gap-x-3 border-l border-[#c9a24b]/40 pl-3 text-left text-sm text-bone transition hover:text-[#c9a24b]">
                <span className="font-semibold">{r.name}</span>
                <span className="text-xs text-mist">
                  {r.played} {r.played === 1 ? 'series' : 'series'} · won {r.won} · lost {r.lost}{r.drawn ? ` · drawn ${r.drawn}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[11px] text-smoke">The opponents this board has played most in two-board series. Tap one to compare the boards.</p>
    </Card>
  );
}

/* ---------- rank history ---------- */

/** A board's rank over time, from the saved rank history (a higher line is a better rank). */
export function RankHistoryCard({ board, className = '' }: { board: Board; className?: string }) {
  const formats = useMemo(() => FORMAT_ORDER.filter((f) => rankIn(board, f)), [board]);
  const [format, setFormat] = useState(formats[0] ?? 'Overall');
  const pts = useMemo(() => rankSeries(store.rankHistory, board.name, format, rankIn(board, format)?.rank), [board, format]);
  const W = 640;
  const H = 190;
  const pad = { l: 34, r: 16, t: 14, b: 26 };
  const ranks = pts.map((p) => p.rank);
  const lo = Math.max(1, Math.min(...ranks) - 1);
  const hi = Math.max(...ranks) + 1;
  const times = pts.map((p, i) => (p.at ? Date.parse(p.at) : i === pts.length - 1 ? Date.now() : NaN));
  const t0 = Math.min(...times.filter((t) => !Number.isNaN(t)));
  const t1 = Math.max(...times.filter((t) => !Number.isNaN(t)));
  const x = (i: number) => pad.l + (t1 > t0 ? ((times[i] - t0) / (t1 - t0)) * (W - pad.l - pad.r) : 0);
  const y = (r: number) => pad.t + ((r - lo) / Math.max(hi - lo, 1)) * (H - pad.t - pad.b);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.rank).toFixed(1)}`).join(' ');
  const ticks = Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).filter((r) => hi - lo <= 6 || r % Math.ceil((hi - lo) / 5) === 0 || r === lo || r === hi);
  const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'now');
  return (
    <Card title="RANK HISTORY" className={className}>
      <div role="group" aria-label="Format" className="mb-3 flex flex-wrap gap-2">
        {formats.map((f) => (
          <button key={f} type="button" aria-pressed={format === f} onClick={() => setFormat(f)} className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${format === f ? 'border-[#c9a24b] bg-[#c9a24b] text-ink' : 'border-white/15 text-mist hover:border-white/40 hover:text-bone'}`}>{f}</button>
        ))}
      </div>
      {pts.length < 2 ? (
        <p className="text-sm text-smoke">Not enough history yet: the chart appears once the rankings have been saved on at least two days.</p>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${board.name} ${format} rank: from ${pts[0].rank} to ${pts[pts.length - 1].rank}`} className="w-full">
            {ticks.map((r) => (
              <g key={r}>
                <line x1={pad.l} x2={W - pad.r} y1={y(r)} y2={y(r)} stroke="rgba(255,255,255,0.07)" />
                <text x={pad.l - 8} y={y(r) + 4} textAnchor="end" fontSize="11" fill="#9a99a3">#{r}</text>
              </g>
            ))}
            <path d={path} fill="none" stroke="#c9a24b" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
            {pts.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.rank)} r={i === pts.length - 1 ? 4.5 : 3} fill={i === pts.length - 1 ? '#c9a24b' : '#0b0b0f'} stroke="#c9a24b" strokeWidth="2" />)}
            <text x={pad.l} y={H - 6} fontSize="11" fill="#9a99a3">{day(pts[0].at)}</text>
            <text x={W - pad.r} y={H - 6} textAnchor="end" fontSize="11" fill="#9a99a3">now</text>
          </svg>
          <p className="mt-1 text-[11px] text-smoke">Rank #{pts[pts.length - 1].rank} now. Better ranks are higher on the chart.</p>
        </>
      )}
    </Card>
  );
}

/* ---------- rivalries (Rankings) ---------- */

export function RivalriesPage() {
  const events = useSeriesEvents();
  const r = useMemo(() => rivalries(events, { top: 8, minPlayed: 4 }), [events]);
  const open = (a: string, b: string) => {
    window.location.hash = `#/board/compare/${a},${b}`;
  };
  const list = (rows: typeof r.mostPlayed, empty: string) =>
    rows.length === 0 ? (
      <p className="text-sm text-smoke">{empty}</p>
    ) : (
      <ol className="space-y-2">
        {rows.map((x, i) => (
          <li key={`${x.a}-${x.b}`}>
            <button type="button" onClick={() => open(x.a, x.b)} className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-ink-2 px-4 py-3 text-left transition hover:border-[#c9a24b]/50">
              <span className="w-5 text-center font-display text-xl text-[#c9a24b]">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-bone">{x.aName} <span className="font-normal text-smoke">v</span> {x.bName}</span>
                <span className="text-xs text-mist">{x.played} series · {x.aName} {x.aWins} – {x.bWins} {x.bName}{x.draws ? ` · ${x.draws} drawn` : ''}</span>
              </span>
              <span aria-hidden className="text-xs text-[#c9a24b]">COMPARE →</span>
            </button>
          </li>
        ))}
      </ol>
    );
  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section aria-label="Most played rivalries">
        <h2 className="mb-3 text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]">MOST PLAYED</h2>
        {list(r.mostPlayed, 'No two boards have met in a recorded series yet.')}
      </section>
      <section aria-label="Closest rivalries">
        <h2 className="mb-3 text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]">CLOSEST (AT LEAST 4 SERIES)</h2>
        {list(r.closest, 'No pair has played 4 series against each other yet.')}
      </section>
    </div>
  );
}
