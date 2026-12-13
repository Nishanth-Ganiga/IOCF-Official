import { useEffect, useMemo, useState } from 'react';
import { LayoutGroup, motion } from 'framer-motion';
import { COUNCIL_ORDER, proposeReview, type BorderResult } from '../../data/commandCenter/councilScore.mjs';
import { FUNDING_LAKH as FUNDING } from '../../data/commandCenter/psp.mjs';
import { EASE } from '../fx';
import { GOLD, card, h3, small } from './ui';

/**
 * "Play the review": the worked example of the quarterly review, step by step. It runs the real review rules (the same code the council score uses), so
 * the swaps it shows are the swaps the rules give. A switch makes the Champions' bottom board strong enough that the promotion guard stops that swap.
 */
type CouncilId = (typeof COUNCIL_ORDER)[number];
const NORMAL: Record<CouncilId, [string, number][]> = {
  champions: [['A', 310], ['B', 280], ['C', 255], ['D', 230], ['E', 205], ['F', 170], ['G', 120]],
  established: [['H', 190], ['I', 160], ['J', 140], ['K', 120], ['L', 95], ['M', 60]],
  challengers: [['N', 150], ['O', 130], ['P', 110], ['Q', 90], ['R', 70], ['S', 40]],
  origins: [['T', 120], ['U', 100], ['V', 85], ['W', 70], ['X', 50], ['Y', 20]],
};
const STRONG: Record<CouncilId, [string, number][]> = { ...NORMAL, champions: [['A', 310], ['B', 280], ['C', 255], ['D', 230], ['E', 220], ['F', 210], ['G', 200]] };
const LABEL: Record<CouncilId, string> = { champions: 'Champions', established: 'Established', challengers: 'Challengers', origins: 'Origins' };
const COLOR: Record<CouncilId, string> = { champions: '#8b1e3f', established: '#1f7a4d', challengers: '#6b3fa0', origins: '#c9a24b' };
const STEPS = [
  { title: 'Rank', text: 'Each council is ranked by its quarter scores. The boards at the borders are the ones that could move.' },
  { title: 'Check', text: 'At each border, the lower council’s top board must have scored more than the upper council’s bottom board, and both need at least 3 series.' },
  { title: 'Swap', text: 'Where the check is passed, the two boards swap. The promoted board enters at the lowest rank above, the relegated board at the highest rank below.' },
  { title: 'New councils', text: 'Council sizes are still 7, 6, 6 and 6, and every promoted board is paid at least what it was before.' },
] as const;

export default function ReviewReplay({ reduced, initialStep = 0, initialStrong = false }: { reduced: boolean; initialStep?: number; initialStrong?: boolean }) {
  const [step, setStep] = useState(initialStep);
  const [playing, setPlaying] = useState(false);
  const [strong, setStrong] = useState(initialStrong);
  const src = strong ? STRONG : NORMAL;
  const score = useMemo(() => Object.fromEntries(COUNCIL_ORDER.flatMap((c) => src[c].map(([b, s]) => [b, s]))) as Record<string, number>, [src]);
  const review = useMemo(() => proposeReview({ councils: Object.fromEntries(COUNCIL_ORDER.map((c) => [c, src[c].map(([slug, sc]) => ({ slug, score: sc, series: 6 }))])) as never }), [src]);
  const before = useMemo(() => Object.fromEntries(COUNCIL_ORDER.map((c) => [c, src[c].map(([b]) => b)])) as Record<CouncilId, string[]>, [src]);
  const shown = step >= 2 ? (review.after as Record<CouncilId, string[]>) : before;
  const movedTo = new Map(review.moved.map((m: { slug: string; to: string }) => [m.slug, m.to as CouncilId]));
  const movedFrom = new Map(review.moved.map((m: { slug: string; from: string }) => [m.slug, m.from as CouncilId]));

  useEffect(() => {
    if (!playing) return;
    if (step >= STEPS.length - 1) {
      setPlaying(false);
      return;
    }
    const t = window.setTimeout(() => setStep((s) => s + 1), 2600);
    return () => window.clearTimeout(t);
  }, [playing, step]);

  const pay = review.moved.map((m: { slug: string; from: string; to: string }) => {
    const oldRank = before[m.from as CouncilId].indexOf(m.slug) + 1;
    const newRank = (review.after as Record<CouncilId, string[]>)[m.to as CouncilId].indexOf(m.slug) + 1;
    return { slug: m.slug, up: COUNCIL_ORDER.indexOf(m.to as CouncilId) < COUNCIL_ORDER.indexOf(m.from as CouncilId), from: (FUNDING as Record<string, number[]>)[m.from][oldRank - 1], to: (FUNDING as Record<string, number[]>)[m.to][newRank - 1], toCouncil: m.to as CouncilId };
  });
  const btn = 'rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-mist transition hover:border-white/40 hover:text-bone disabled:opacity-30';
  const edgeOf = (c: CouncilId, i: number, len: number) => step < 2 && ((c !== 'champions' && i === 0) || (c !== 'origins' && i === len - 1));
  return (
    <div className={card}>
      <h3 className={h3}>PLAY THE REVIEW</h3>
      <p className={`${small} mt-2`}>Watch one quarterly review, step by step, with the example scores.</p>
      <ol className="mt-4 flex flex-wrap gap-2" aria-label="Steps">
        {STEPS.map((s, i) => (
          <li key={s.title}>
            <button type="button" aria-current={step === i ? 'step' : undefined} onClick={() => { setPlaying(false); setStep(i); }} className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${step === i ? 'border-[#c9a24b] bg-[#c9a24b] text-ink' : i < step ? 'border-[#c9a24b]/50 text-[#c9a24b]' : 'border-white/15 text-mist'}`}>{i + 1}. {s.title}</button>
          </li>
        ))}
      </ol>
      <p role="status" aria-live="polite" className="mt-3 min-h-[3rem] text-sm leading-relaxed text-bone">{STEPS[step].text}</p>

      <LayoutGroup>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {COUNCIL_ORDER.map((c) => (
            <div key={c} className="rounded-xl border border-white/10 p-3" style={{ borderTop: `3px solid ${COLOR[c]}` }}>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">{LABEL[c].toUpperCase()} · {shown[c].length}</p>
              <ol className="mt-2 space-y-1">
                {shown[c].map((b, i) => {
                  const moved = step >= 2 && movedTo.has(b) && movedTo.get(b) === c;
                  const up = moved && COUNCIL_ORDER.indexOf(movedFrom.get(b) as CouncilId) > COUNCIL_ORDER.indexOf(c);
                  return (
                    <motion.li key={b} layout={!reduced} layoutId={`board-${b}`} transition={{ duration: reduced ? 0 : 0.9, ease: EASE }} className={`flex items-center justify-between rounded-md px-2 py-1 text-sm ${moved ? 'font-semibold text-ink' : edgeOf(c, i, shown[c].length) ? 'bg-white/10 text-bone ring-1 ring-[#c9a24b]/60' : 'text-mist'}`} style={moved ? { background: up ? '#4fae8a' : '#e5132b' } : undefined}>
                      <span>{i + 1}. Board {b}{moved ? (up ? ' ▲' : ' ▼') : ''}</span>
                      <span className="tabular-nums">{score[b]}</span>
                    </motion.li>
                  );
                })}
              </ol>
            </div>
          ))}
        </div>
      </LayoutGroup>

      {step >= 1 && (
        <ul className="mt-4 grid gap-2 sm:grid-cols-3" aria-label="The three borders">
          {review.borders.map((b: BorderResult) => (
            b.up && b.down ? (
            <li key={b.border} className="rounded-xl border p-3 text-xs" style={{ borderColor: b.status === 'swap' ? '#4fae8a88' : '#d99a2b88', background: b.status === 'swap' ? '#4fae8a14' : '#d99a2b14' }}>
              <p className="font-semibold text-bone">{b.border.split('-').map((c) => LABEL[c as CouncilId]).join(' ↔ ')}</p>
              <p className="mt-1 text-mist">
                {b.status === 'swap' ? <>✓ Board {b.up} ({score[b.up]}) scored more than Board {b.down} ({score[b.down]}): <b className="text-bone">swap</b></> : <>✗ <b className="text-bone">No move.</b> Board {b.up} ({score[b.up]}) did not score more than Board {b.down} ({score[b.down]}).</>}
              </p>
            </li>
            ) : null
          ))}
        </ul>
      )}

      {step >= 3 && pay.length > 0 && (
        <p className="mt-4 text-xs leading-relaxed text-mist">
          Pay (lakh credits a month):{' '}
          {pay.map((m: { slug: string; up: boolean; from: number; to: number }) => (
            <span key={m.slug} className="mr-3 inline-block whitespace-nowrap"><b className="text-bone">Board {m.slug}</b> {m.from} → {m.to}{m.up ? ' (up)' : ' (down)'}</span>
          ))}
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button type="button" className={btn} onClick={() => { if (step >= STEPS.length - 1) setStep(0); setPlaying((p) => !p); }} aria-label={playing ? 'Pause the replay' : 'Play the review'}>{playing ? '❚❚ Pause' : step >= STEPS.length - 1 ? '↺ Replay' : '▶ Play'}</button>
        <button type="button" className={btn} disabled={step === 0} onClick={() => { setPlaying(false); setStep((s) => Math.max(0, s - 1)); }}>← Back</button>
        <button type="button" className={btn} disabled={step >= STEPS.length - 1} onClick={() => { setPlaying(false); setStep((s) => Math.min(STEPS.length - 1, s + 1)); }}>Next →</button>
        <button type="button" className={btn} aria-pressed={strong} onClick={() => { setPlaying(false); setStep(0); setStrong((v) => !v); }}>{strong ? 'Back to the normal example' : 'Try the guard: make the Champions’ bottom board stronger'}</button>
        <span className="ml-auto text-[11px]" style={{ color: GOLD }}>Step {step + 1} of {STEPS.length}</span>
      </div>
    </div>
  );
}
