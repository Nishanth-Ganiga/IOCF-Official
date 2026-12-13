import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView } from 'framer-motion';
import { captionFor, raceFrames, topOf } from '../../data/raceFrames.mjs';
import { store } from '../../data/store';
import { useMedia, useReducedMotionPref } from '../../hooks/useMedia';
import { useSeriesEvents } from '../BoardHistory';
import { Flag } from '../IocfChairmen';

const GOLD = '#c9a24b';
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dateText = (t: number) => new Date(t).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const FRAME_MS = 450;

/**
 * The Wins Race: the boards' series won (or played) building up week by week through the season, with the leaders moving past each other. It plays once
 * when it scrolls into view; with "reduce motion" it shows the final standings and the slider steps through without sliding.
 */
export function WinsRace({ compact = false, onOpenFull }: { compact?: boolean; onOpenFull?: () => void }) {
  const reduced = useReducedMotionPref();
  const wide = useMedia('(min-width: 640px)');
  const events = useSeriesEvents();
  const [measure, setMeasure] = useState<'won' | 'played'>('won');
  const race = useMemo(() => raceFrames(events, { measure }), [events, measure]);
  const total = race.frames.length;
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [table, setTable] = useState(false);
  const [caption, setCaption] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const seen = useInView(box, { once: true, margin: '-80px' });

  // where to start: the last frame (reduce motion) or the first, playing once the race is on screen
  useEffect(() => {
    if (!total) return;
    setPlaying(false);
    setI(reduced ? total - 1 : 0);
  }, [total, measure, reduced]);
  useEffect(() => {
    if (seen && total && !reduced) {
      setI(0);
      setPlaying(true);
    }
  }, [seen, total, reduced, measure]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => setI((x) => Math.min(x + 1, total - 1)), FRAME_MS / speed);
    return () => window.clearInterval(id);
  }, [playing, speed, total]);
  useEffect(() => {
    if (playing && total && i >= total - 1) setPlaying(false);
  }, [i, playing, total]);
  useEffect(() => {
    const onHide = () => {
      if (document.hidden) setPlaying(false);
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const frame = race.frames[i];
  useEffect(() => {
    const c = captionFor(race.frames[i - 1], race.frames[i], race.names);
    if (!c) return;
    setCaption(c);
    const t = window.setTimeout(() => setCaption(''), 2600);
    return () => window.clearTimeout(t);
  }, [i, race]);

  const n = compact ? 5 : wide ? 10 : 8;
  const top = useMemo(() => topOf(frame, n, race.names), [frame, n, race.names]);
  const max = Math.max(race.max, 1);
  const flagOf = (slug: string) => {
    const b = store.boards.find((x) => slugOf(x.name) === slug);
    return b ? <Flag board={b} className="text-lg" /> : null;
  };
  if (!total) return <p className="text-sm text-smoke">No dated series are recorded yet.</p>;
  const atEnd = i >= total - 1;
  const btn = 'rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-mist transition hover:border-white/40 hover:text-bone';
  return (
    <div ref={box}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.22em] text-smoke">{measure === 'won' ? 'SERIES WON' : 'SERIES PLAYED'} · {atEnd ? 'FINAL STANDINGS' : 'SO FAR'}</p>
          <p className="font-display text-4xl tracking-wide text-bone sm:text-5xl" style={{ color: GOLD }} aria-hidden>{frame ? dateText(frame.at) : ''}</p>
        </div>
        <p role="status" aria-live="polite" className="min-h-[1.5rem] text-sm font-semibold text-bone">
          <AnimatePresence mode="wait">
            {caption && (
              <motion.span key={caption} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0 }} transition={{ duration: 0.25 }} className="inline-block rounded-full border border-[#c9a24b]/50 px-3 py-1" style={{ color: GOLD }}>
                {caption}
              </motion.span>
            )}
          </AnimatePresence>
        </p>
      </div>

      {table ? (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-white/10 bg-ink-2">
          <table className="min-w-full text-sm">
            <caption className="sr-only">Standings on {frame ? dateText(frame.at) : ''}</caption>
            <thead className="text-[10px] font-semibold tracking-[0.16em] text-smoke">
              <tr className="border-b border-white/10"><th className="px-3 py-3 text-left">RANK</th><th className="px-3 py-3 text-left">BOARD</th><th className="px-3 py-3 text-right">{measure === 'won' ? 'WON' : 'PLAYED'}</th></tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-bone">
              {top.map((r, k) => (<tr key={r.slug}><td className="px-3 py-2.5">{k + 1}</td><td className="px-3 py-2.5">{r.name}</td><td className="px-3 py-2.5 text-right">{r.count}</td></tr>))}
            </tbody>
          </table>
        </div>
      ) : (
        <ol className="mt-4 space-y-2" aria-label="Standings">
          {top.map((r, k) => (
            <motion.li key={r.slug} layout={!reduced} transition={{ type: 'spring', stiffness: 380, damping: 38 }} className="flex items-center gap-3">
              <span className="w-5 text-right font-display text-lg text-smoke">{k + 1}</span>
              <span className="flex w-6 justify-center">{flagOf(r.slug)}</span>
              <span className="w-28 truncate text-sm text-bone sm:w-40">{r.name}</span>
              <span className="relative h-6 flex-1 overflow-hidden rounded bg-white/5">
                <motion.span className="absolute inset-y-0 left-0 rounded" style={{ background: k === 0 ? GOLD : '#7a6a3c' }} initial={false} animate={{ width: `${(r.count / max) * 100}%` }} transition={reduced ? { duration: 0 } : { duration: 0.4, ease: 'easeOut' }} />
              </span>
              <span className="w-8 text-right tabular-nums text-bone">{r.count}</span>
            </motion.li>
          ))}
        </ol>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" className={btn} onClick={() => (atEnd ? (setI(0), setPlaying(true)) : setPlaying((p) => !p))} aria-label={playing ? 'Pause the race' : atEnd ? 'Replay the race' : 'Play the race'}>
          {playing ? '❚❚ Pause' : atEnd ? '↺ Replay' : '▶ Play'}
        </button>
        {!compact && (
          <>
            <input type="range" min={0} max={total - 1} value={i} onChange={(e) => { setPlaying(false); setI(Number(e.target.value)); }} aria-label="Date in the season" aria-valuetext={frame ? dateText(frame.at) : ''} className="h-1 min-w-[10rem] flex-1 accent-[#c9a24b]" />
            <button type="button" className={btn} onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))} aria-label={`Speed ${speed}×, change speed`}>{speed}×</button>
            <button type="button" className={btn} aria-pressed={measure === 'played'} onClick={() => setMeasure((m) => (m === 'won' ? 'played' : 'won'))}>{measure === 'won' ? 'Show series played' : 'Show series won'}</button>
            <button type="button" className={btn} aria-pressed={table} onClick={() => setTable((t) => !t)}>{table ? 'Show bars' : 'Show as table'}</button>
          </>
        )}
        {compact && onOpenFull && <button type="button" onClick={onOpenFull} className="text-xs font-semibold tracking-[0.2em] text-[#c9a24b] hover:underline">OPEN THE FULL RACE →</button>}
      </div>
      {!compact && race.undated > 0 && <p className="mt-3 text-[11px] text-smoke">{race.undated} series without a date are not included.</p>}
    </div>
  );
}

export function RacePage() {
  return <WinsRace />;
}
