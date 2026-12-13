import { useMemo, useState } from 'react';
import { latestResults } from '../../data/raceFrames.mjs';
import type { ProfileId } from '../../data/portfolio';
import { useReducedMotionPref } from '../../hooks/useMedia';
import { useSeriesEvents } from '../BoardHistory';

/** A slim strip of the latest finished series, scrolling slowly. Hover, focus or the pause button stops it; with "reduce motion" it is a still strip you can swipe. */
export default function ResultsTicker({ onSwitch }: { onSwitch: (id: ProfileId) => void }) {
  const reduced = useReducedMotionPref();
  const events = useSeriesEvents();
  const items = useMemo(() => latestResults(events, 12), [events]);
  const [held, setHeld] = useState(false); // paused by hover or focus
  const [paused, setPaused] = useState(false); // paused with the button
  if (items.length < 3) return null;
  const open = (a: string | null, b: string | null) => {
    if (!a) return;
    window.location.hash = b ? `#/board/compare/${a},${b}` : `#/board/${a}`;
    onSwitch('board');
  };
  const list = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center gap-8 pr-8" aria-hidden={hidden || undefined}>
      {items.map((t) => (
        <li key={`${hidden ? 'c' : 'a'}-${t.id}`}>
          <button type="button" tabIndex={hidden ? -1 : 0} onClick={() => open(t.a, t.b)} className="whitespace-nowrap text-sm text-bone transition hover:text-[#c9a24b]">
            {t.text}
            {t.detail && <span className="ml-2 text-[11px] text-smoke">{t.detail}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section aria-label="Latest results" className="gutter pb-4">
      <div className="flex items-center gap-3 rounded-full border border-white/10 bg-ink-2 py-2 pl-4 pr-2">
        <span className="shrink-0 text-[10px] font-semibold tracking-[0.24em] text-[#c9a24b]">LATEST</span>
        <div className={`min-w-0 flex-1 ${reduced ? 'overflow-x-auto' : 'overflow-hidden'}`} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          {reduced ? (
            list(false)
          ) : (
            <div className="iocf-marquee flex w-max" style={{ animationDuration: `${items.length * 7}s`, animationPlayState: held || paused ? 'paused' : 'running' }}>
              {list(false)}
              {list(true)}
            </div>
          )}
        </div>
        {!reduced && (
          <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Resume the scrolling results' : 'Pause the scrolling results'} className="shrink-0 rounded-full border border-white/15 px-2.5 py-1 text-[10px] text-mist transition hover:border-white/40 hover:text-bone">
            {paused ? '▶' : '❚❚'}
          </button>
        )}
      </div>
    </section>
  );
}
