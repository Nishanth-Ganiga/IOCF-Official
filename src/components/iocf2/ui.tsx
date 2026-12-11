import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useInView } from 'framer-motion';
import { EASE } from '../fx';

/** Shared pieces of the public "IOCF 2.0 is coming" explainer. Plain text only; with "reduce motion" everything is static. */
export const GOLD = '#c9a24b';
export const card = 'rounded-2xl border border-white/10 bg-ink-2 p-5';
export const h3 = 'text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]';
export const p = 'text-[15px] leading-relaxed text-bone/80';
export const small = 'text-sm leading-relaxed text-mist';
export const note = 'mt-2 text-[12px] leading-relaxed text-smoke';

/* ---------- typing ---------- */

export function useTypedOnce(text: string, reduced: boolean) {
  const [n, setN] = useState(reduced ? text.length : 0);
  useEffect(() => {
    if (reduced) {
      setN(text.length);
      return;
    }
    setN(0);
    let i = 0;
    const id = window.setInterval(() => {
      i++;
      setN(i);
      if (i >= text.length) window.clearInterval(id);
    }, 70);
    return () => window.clearInterval(id);
  }, [text, reduced]);
  return text.slice(0, n);
}

export function useTypedLoop(phrases: string[], reduced: boolean) {
  const [text, setText] = useState(reduced ? phrases[0] : '');
  useEffect(() => {
    if (reduced) {
      setText(phrases[0]);
      return;
    }
    let i = 0;
    let n = 0;
    let deleting = false;
    let t = 0;
    const tick = () => {
      const full = phrases[i];
      if (!deleting) {
        n++;
        setText(full.slice(0, n));
        if (n === full.length) {
          deleting = true;
          t = window.setTimeout(tick, 1800);
          return;
        }
        t = window.setTimeout(tick, 55);
      } else {
        n--;
        setText(full.slice(0, n));
        if (n === 0) {
          deleting = false;
          i = (i + 1) % phrases.length;
          t = window.setTimeout(tick, 350);
          return;
        }
        t = window.setTimeout(tick, 26);
      }
    };
    t = window.setTimeout(tick, 600);
    return () => window.clearTimeout(t);
  }, [phrases, reduced]);
  return text;
}

export const Caret = () => <span aria-hidden className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.12em] animate-pulse" style={{ background: GOLD }} />;

/* ---------- motion ---------- */

export function Count({ to, format = (v: number) => v.toLocaleString('en-US'), reduced }: { to: number; format?: (v: number) => string; reduced: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: '-40px' });
  const [v, setV] = useState(reduced ? to : 0);
  useEffect(() => {
    if (!seen) return;
    if (reduced) {
      setV(to);
      return;
    }
    const c = animate(0, to, { duration: 1.5, ease: 'easeOut', onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [seen, to, reduced]);
  return <span ref={ref}>{format(v)}</span>;
}

export function Reveal({ children, delay = 0, reduced, className = '' }: { children: ReactNode; delay?: number; reduced: boolean; className?: string }) {
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/* ---------- building blocks ---------- */

export function Table({ head, rows, right = [], caption }: { head: string[]; rows: (string | number | ReactNode)[][]; right?: number[]; caption?: string }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-ink-2">
      <table className="min-w-full text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead className="text-[10px] font-semibold tracking-[0.16em] text-smoke">
          <tr className="border-b border-white/10">
            {head.map((h, i) => (
              <th key={`${h}-${i}`} scope="col" className={`px-3 py-3 ${right.includes(i) ? 'text-right' : 'text-left'}`}>{h.toUpperCase()}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5 text-bone">
          {rows.map((r, k) => (
            <tr key={k}>
              {r.map((c, i) => (
                <td key={i} className={`px-3 py-2.5 ${right.includes(i) ? 'text-right' : ''}`}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="space-y-2.5">
    {items.map((x, i) => (
      <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-bone/80">
        <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: GOLD }} />
        <span>{x}</span>
      </li>
    ))}
  </ul>
);

/** A numbered flow: each step appears in turn as it scrolls into view. */
export function Steps({ steps, reduced }: { steps: { title: string; tag?: string; text: ReactNode }[]; reduced: boolean }) {
  return (
    <ol className="relative space-y-5 border-l border-white/10 pl-7">
      {steps.map((s, i) => (
        <li key={s.title} className="relative">
          <span aria-hidden className="absolute -left-[2.35rem] flex h-7 w-7 items-center justify-center rounded-full border text-xs font-bold" style={{ borderColor: GOLD, color: GOLD, background: '#0b0b0f' }}>{i + 1}</span>
          <Reveal reduced={reduced} delay={Math.min(i, 4) * 0.05}>
            <p className="flex flex-wrap items-baseline gap-x-3 font-semibold text-bone">
              {s.title}
              {s.tag && <span className="rounded-full border border-[#c9a24b]/50 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.16em]" style={{ color: GOLD }}>{s.tag.toUpperCase()}</span>}
            </p>
            <div className="mt-1 text-sm leading-relaxed text-mist">{s.text}</div>
          </Reveal>
        </li>
      ))}
    </ol>
  );
}

/** A worked example. */
export function Example({ title, children, reduced }: { title: string; children: ReactNode; reduced: boolean }) {
  return (
    <Reveal reduced={reduced}>
      <div className="rounded-2xl border border-white/10 border-l-[3px] bg-ink-2 p-5" style={{ borderLeftColor: GOLD }}>
        <p className={h3}>WORKED EXAMPLE · {title.toUpperCase()}</p>
        <div className="mt-2 space-y-2 text-sm leading-relaxed text-mist">{children}</div>
      </div>
    </Reveal>
  );
}

/** Question-and-answer list: one answer open at a time. */
export function Accordion({ items, reduced }: { items: { q: string; a: ReactNode }[]; reduced: boolean }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <ul className="space-y-2">
      {items.map((it, i) => {
        const on = open === i;
        return (
          <li key={it.q} className="overflow-hidden rounded-2xl border border-white/10 bg-ink-2">
            <h4>
              <button type="button" aria-expanded={on} aria-controls={`faq-${i}`} onClick={() => setOpen(on ? null : i)} className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-[15px] font-semibold text-bone">
                {it.q}
                <span aria-hidden className="shrink-0 text-lg transition" style={{ color: GOLD, transform: on ? 'rotate(45deg)' : 'none' }}>+</span>
              </button>
            </h4>
            <AnimatePresence initial={false}>
              {on && (
                <motion.div id={`faq-${i}`} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? undefined : { height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }} className="overflow-hidden">
                  <div className="px-5 pb-5 text-sm leading-relaxed text-mist">{it.a}</div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ul>
  );
}

/** A bar split into two parts that grows when it scrolls into view (for example available and locked credits). */
export function SplitBar({ a, b, labelA, labelB, colorA = GOLD, colorB = '#5b6b8c', reduced }: { a: number; b: number; labelA: string; labelB: string; colorA?: string; colorB?: string; reduced: boolean }) {
  const total = Math.max(a + b, 1);
  const pa = (Math.max(a, 0) / total) * 100;
  const pb = (Math.max(b, 0) / total) * 100;
  const seg = (pct: number, color: string, delay: number) =>
    reduced ? <span className="h-full" style={{ width: `${pct}%`, background: color }} /> : <motion.span className="h-full" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay, ease: EASE }} />;
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-white/5" role="img" aria-label={`${labelA}, ${labelB}`}>
        {seg(pa, colorA, 0)}
        {seg(pb, colorB, 0.25)}
      </div>
      <div className="mt-1.5 flex justify-between gap-3 text-[11px] text-mist">
        <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: colorA }} />{labelA}</span>
        <span><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: colorB }} />{labelB}</span>
      </div>
    </div>
  );
}
