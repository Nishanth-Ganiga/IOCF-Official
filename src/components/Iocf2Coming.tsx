import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useReducedMotionPref } from '../hooks/useMedia';
import { EASE } from './fx';
import { Caret, GOLD, useTypedLoop, useTypedOnce } from './iocf2/ui';
import { Councils, Funding, HowItWorks, Moves, Overview } from './iocf2/tabsA';
import { Credits, Leagues, Score, Trophy, Umpires } from './iocf2/tabsB';
import { FairPlay, Glossary, Questions } from './iocf2/tabsC';

/**
 * "IOCF 2.0 is coming": the public explainer on the home page. Everything here is plain text from the IOCF 2.0 rules (nothing is read from the
 * live data, and nothing about a board's balance or score is shown). The animation respects "reduce motion": then it is all static.
 * The content lives in ./iocf2 (shared pieces in ui.tsx, the tabs in tabsA, tabsB and tabsC).
 */
const TAGLINES = ['Every board starts from zero.', 'Four councils. One climb.', 'Win series. Earn your seat.', 'Promotion. Relegation. Every quarter.'];

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'how', label: 'How it works' },
  { id: 'councils', label: 'Councils' },
  { id: 'funding', label: 'Funding & salaries' },
  { id: 'moves', label: 'Promotion & relegation' },
  { id: 'score', label: 'The score' },
  { id: 'credits', label: 'Credits' },
  { id: 'umpires', label: 'Umpires' },
  { id: 'leagues', label: 'Leagues & packages' },
  { id: 'trophy', label: 'Champions Trophy' },
  { id: 'fair', label: 'Fair play & appeals' },
  { id: 'faq', label: 'Questions' },
  { id: 'glossary', label: 'Glossary' },
] as const;
export type TabId = (typeof TABS)[number]['id'];

export default function Iocf2Coming({ initialTab = 'overview' }: { initialTab?: TabId }) {
  const reduced = useReducedMotionPref();
  const [tab, setTab] = useState<TabId>(initialTab);
  const headline = useTypedOnce('IOCF 2.0 IS COMING', reduced);
  const tagline = useTypedLoop(TAGLINES, reduced);
  const body: Record<TabId, ReactNode> = {
    overview: <Overview reduced={reduced} />,
    how: <HowItWorks reduced={reduced} />,
    councils: <Councils reduced={reduced} />,
    funding: <Funding reduced={reduced} />,
    moves: <Moves reduced={reduced} />,
    score: <Score reduced={reduced} />,
    credits: <Credits reduced={reduced} />,
    umpires: <Umpires reduced={reduced} />,
    leagues: <Leagues reduced={reduced} />,
    trophy: <Trophy reduced={reduced} />,
    fair: <FairPlay reduced={reduced} />,
    faq: <Questions reduced={reduced} />,
    glossary: <Glossary reduced={reduced} />,
  };
  const index = TABS.findIndex((t) => t.id === tab);
  const go = (i: number) => {
    setTab(TABS[i].id);
    document.getElementById('iocf2-tabs')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  };
  return (
    <section id="iocf2" aria-labelledby="iocf2-title" className="gutter relative overflow-hidden border-t border-white/5 py-16 sm:py-24">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_20%_0%,rgba(201,162,75,0.14),transparent_70%)]" />
      <div className="relative">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>THE NEXT SEASON OF THE FEDERATION</p>
        <h2 id="iocf2-title" className="mt-2 font-display text-[clamp(2.6rem,8vw,6.5rem)] leading-[0.9] tracking-wide text-bone">
          <span className="sr-only">IOCF 2.0 is coming</span>
          <span aria-hidden>{headline}{!reduced && headline.length < 18 && <Caret />}</span>
        </h2>
        <p className="mt-4 min-h-[2rem] font-display text-2xl tracking-wide sm:text-3xl" style={{ color: GOLD }} aria-live="off">
          <span aria-hidden>{tagline}{!reduced && <Caret />}</span>
          <span className="sr-only">{TAGLINES.join(' ')}</span>
        </p>
        <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-mist">
          Everything about IOCF 2.0 is explained here: how the councils work, how boards move up and down, how the score is worked out, credits, umpires, the franchise leagues and the Champions Trophy. The start date will be announced.
        </p>
        <span className="mt-5 inline-block rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.2em]" style={{ borderColor: GOLD, color: GOLD }}>START DATE: TO BE ANNOUNCED</span>

        <div id="iocf2-tabs" role="tablist" aria-label="IOCF 2.0" className="mt-8 flex gap-2 overflow-x-auto pb-2">
          {TABS.map((t, i) => (
            <button key={t.id} type="button" role="tab" id={`iocf2-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="iocf2-panel" onClick={() => go(i)}
              className={`shrink-0 rounded-full border px-4 py-2 text-xs font-semibold tracking-wide transition ${tab === t.id ? 'border-[#c9a24b] bg-[#c9a24b] text-ink' : 'border-white/15 text-mist hover:border-white/40 hover:text-bone'}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div id="iocf2-panel" role="tabpanel" aria-labelledby={`iocf2-tab-${tab}`} className="mt-6">
          <AnimatePresence mode="wait">
            <motion.div key={tab} initial={reduced ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? undefined : { opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: EASE }}>
              {body[tab]}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="mt-8 flex items-center justify-between gap-4">
          <button type="button" disabled={index === 0} onClick={() => go(index - 1)} className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold tracking-wide text-mist transition hover:border-white/40 hover:text-bone disabled:opacity-30">
            ← {index > 0 ? TABS[index - 1].label : 'Previous'}
          </button>
          <button type="button" disabled={index === TABS.length - 1} onClick={() => go(index + 1)} className="rounded-full border border-[#c9a24b]/60 px-4 py-2 text-xs font-semibold tracking-wide transition hover:bg-[#c9a24b] hover:text-ink disabled:opacity-30" style={{ color: GOLD }}>
            {index < TABS.length - 1 ? TABS[index + 1].label : 'Next'} →
          </button>
        </div>

        <p className="mt-8 max-w-3xl text-[12px] leading-relaxed text-smoke">
          These are the rules planned for IOCF 2.0. If anything is refined before the start, IOCF will announce it 30 days before it takes effect.
        </p>
      </div>
    </section>
  );
}
