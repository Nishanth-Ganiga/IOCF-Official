import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import { ODI_PHASES, ODI_SECTIONS, RULE_COUNT, SECTIONS, T20_SECTIONS, TEST_SECTIONS, CLUB_SECTIONS, HUNDRED_SECTIONS, hundredBatFix, hundredBowlFix, basicFix, odiCheck, powerPlay, scoreOver, testOver, type OdiPhase, type TestBall, type Rule, type Section } from '../data/rulebook';
import type { ProfileId } from '../data/portfolio';
import { useSmoothScroll } from '../hooks/smoothScroll';
import { EASE } from './fx';
import { IocfHeader } from './IocfHome';
import SiteFooter from './SiteFooter';

const GOLD = '#c9a24b';
const GREEN = '#3fae7a';
const ROUTE = '#/rules';

/** The Rules profile: a tile for the Basic IOCF Online Cricket Rules, which opens the whole rulebook. */
type Page = 'home' | 'basic' | 't20' | 'odi' | 'test' | 'hundred' | 'club';
const readPage = (): Page => (window.location.hash.startsWith(`${ROUTE}/test`) ? 'test' : window.location.hash.startsWith(`${ROUTE}/hundred`) ? 'hundred' : window.location.hash.startsWith(`${ROUTE}/club`) ? 'club' : window.location.hash.startsWith(`${ROUTE}/odi`) ? 'odi' : window.location.hash.startsWith(`${ROUTE}/t20`) ? 't20' : window.location.hash.startsWith(`${ROUTE}/basic`) ? 'basic' : 'home');
const go = (page: Page) => {
  window.location.hash = page === 'home' ? ROUTE : `${ROUTE}/${page}`;
};

export default function IocfRules({ profileId, onSwitch }: { profileId: ProfileId; onSwitch: (id: ProfileId) => void }) {
  const { scrollTo } = useSmoothScroll();
  const [page, setPage] = useState<Page>(readPage);
  useEffect(() => {
    const on = () => setPage(readPage());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    scrollTo(0, { offset: 0 });
  }, [page, scrollTo]);
  const links = [{ id: 'top', label: 'Rules' }];
  return (
    <>
      <IocfHeader profileId={profileId} onSwitch={onSwitch} go={() => (page !== 'home' ? go('home') : scrollTo(0, { offset: 0 }))} links={links} searchable={links} />
      <main className="min-h-[100svh]">{page === 'basic' ? <Basic /> : page === 't20' ? <T20 /> : page === 'odi' ? <Odi /> : page === 'test' ? <Test /> : page === 'hundred' ? <Hundred /> : page === 'club' ? <Club /> : <Home />}<SiteFooter /></main>
    </>
  );
}

/* ---------- animated pieces ---------- */

/** Digits 0-6 drifting upwards behind the heading (still when the visitor prefers reduced motion). */
function DigitRain() {
  const calm = useReducedMotion();
  const digits = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ d: (i * 5 + 3) % 7, x: (i * 37) % 100, size: 14 + ((i * 11) % 26), delay: (i % 9) * 0.7, dur: 9 + ((i * 3) % 8) })), []);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {digits.map((n, i) => (
        <motion.span
          key={i}
          className="absolute font-display"
          style={{ left: `${n.x}%`, bottom: '-10%', fontSize: n.size, color: i % 4 === 0 ? GOLD : GREEN, opacity: 0.16 }}
          animate={calm ? undefined : { y: ['0vh', '-120vh'], opacity: [0, 0.22, 0] }}
          transition={{ duration: n.dur, delay: n.delay, repeat: Infinity, ease: 'linear' }}
        >
          {n.d}
        </motion.span>
      ))}
    </div>
  );
}

function Counter({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true });
  const calm = useReducedMotion();
  const [n, setN] = useState(calm ? to : 0);
  useEffect(() => {
    if (!seen || calm) return void setN(to);
    let f = 0;
    const id = window.setInterval(() => {
      f += 1;
      setN(Math.min(to, Math.round((to * f) / 24)));
      if (f >= 24) window.clearInterval(id);
    }, 30);
    return () => window.clearInterval(id);
  }, [seen, calm, to]);
  return <span ref={ref}>{n}</span>;
}

/* ---------- the profile's home ---------- */

function Home() {
  return (
    <>
      <section id="top" className="relative overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(55%_60%_at_20%_40%,rgba(63,174,122,0.28),transparent_70%)]" />
        <DigitRain />
        <div className="gutter relative z-[2] pb-10 pt-28">
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: EASE }} className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>
            INTERNATIONAL ONLINE CRICKET FEDERATION
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 26, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 }} className="mt-3 font-display text-[clamp(2.6rem,8vw,6rem)] leading-[0.9] tracking-wide text-bone">
            RULES
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.8 }} className="mt-4 max-w-2xl text-[15px] leading-relaxed text-mist">
            The official rulebook of IOCF online cricket: how a ball is bowled and batted with numbers, what the umpire must do, and what happens when a rule is broken.
          </motion.p>
        </div>
      </section>
      <section aria-label="Rulebooks" className="gutter pb-20">
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('basic')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-6 -top-8 font-display text-[9rem] leading-none text-white/[0.04] transition duration-500 group-hover:rotate-6 group-hover:text-[#c9a24b]/10">6</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>2027 EDITION</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">BASIC IOCF ONLINE CRICKET RULES</span>
              <span className="text-sm leading-relaxed text-mist">Gameplay, bowling and batting submissions, warnings, timing, umpiring, walkovers and fair play. {RULE_COUNT} rule groups in {SECTIONS.length} sections, with a live over simulator.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE RULEBOOK →</span>
            </motion.button>
          </motion.li>
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('t20')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-8 font-display text-[8rem] leading-none text-white/[0.04] transition duration-500 group-hover:-rotate-6 group-hover:text-[#c9a24b]/10">T20</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>20 OVERS · POWER PLAY</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">IOCF T20 RULES</span>
              <span className="text-sm leading-relaxed text-mist">The T20 format: 20 overs, 10 wickets, the 6-over Power Play with its two zeros, the order of corrections and the 4-over limit per bowler. Try the Power Play correction live.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE T20 RULES →</span>
            </motion.button>
          </motion.li>
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('odi')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-8 font-display text-[8rem] leading-none text-white/[0.04] transition duration-500 group-hover:rotate-6 group-hover:text-[#c9a24b]/10">ODI</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>50 OVERS · FIVE PHASES</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">IOCF ODI RULES</span>
              <span className="text-sm leading-relaxed text-mist">The 50-over format: the Mandatory, Bowling and Batting Powerplays, normal and Death overs, the zero correction, carry-over, team changes and Retired Hurt. Check a sequence live.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE ODI RULES →</span>
            </motion.button>
          </motion.li>
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('test')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-8 font-display text-[8rem] leading-none text-white/[0.04] transition duration-500 group-hover:rotate-6 group-hover:text-[#c9a24b]/10">TEST</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>3 DAYS · REVIEWS</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">IOCF TEST RULES</span>
              <span className="text-sm leading-relaxed text-mist">The Test format: 3 days of 40 overs, the three free zeros in every over, the excess-zero review, the follow-on and the match points. Try an over and its reviews live.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE TEST RULES →</span>
            </motion.button>
          </motion.li>
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.95, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('hundred')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-8 font-display text-[8rem] leading-none text-white/[0.04] transition duration-500 group-hover:rotate-6 group-hover:text-[#c9a24b]/10">100</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>100 BALLS · 5 A OVER</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">IOCF 100 BALL RULES</span>
              <span className="text-sm leading-relaxed text-mist">The 100-ball format: 100 balls in 20 overs of 5, 10 wickets, 4 overs a bowler and the Basic rules read with 5 digits an over. Play a 5-ball over live.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE 100 BALL RULES →</span>
            </motion.button>
          </motion.li>
          <motion.li initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1, duration: 0.7, ease: EASE }}>
            <motion.button type="button" onClick={() => go('club')} whileHover={{ y: -6, scale: 1.015 }} whileTap={{ scale: 0.98 }} className="group relative flex h-full w-full flex-col items-start gap-3 overflow-hidden rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition-colors hover:border-[#c9a24b]/70">
              <span aria-hidden className="pointer-events-none absolute -right-4 -top-8 font-display text-[8rem] leading-none text-white/[0.04] transition duration-500 group-hover:rotate-6 group-hover:text-[#c9a24b]/10">T10</span>
              <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>HOME TEAM'S RULES</span>
              <span className="font-display text-2xl leading-tight tracking-wide text-bone">IOCF T10 AND CLUB RULES</span>
              <span className="text-sm leading-relaxed text-mist">T10 and club matches: the home team provides the rules and the Basic IOCF rules cover the rest. See how the two layers fit together.</span>
              <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN THE T10 AND CLUB RULES →</span>
            </motion.button>
          </motion.li>
        </ul>
      </section>
    </>
  );
}

/* ---------- the rulebook ---------- */

type Cell = 'idle' | 'scan' | 'safe' | 'out' | 'ran';
const CELL_STYLE: Record<Cell, { bg: string; border: string; color: string }> = {
  idle: { bg: 'rgba(255,255,255,0.04)', border: 'rgba(255,255,255,0.14)', color: '#e8e6e1' },
  scan: { bg: 'rgba(201,162,75,0.28)', border: GOLD, color: '#fff' },
  ran: { bg: 'rgba(63,174,122,0.18)', border: GREEN, color: '#e8e6e1' },
  safe: { bg: 'rgba(143,180,255,0.22)', border: '#8fb4ff', color: '#e8e6e1' },
  out: { bg: 'rgba(217,83,79,0.45)', border: '#d9534f', color: '#fff' },
};

/** Try an over: the digits are compared place by place, one at a time, exactly as the rules say. */
function Simulator() {
  const calm = useReducedMotion();
  const [bowl, setBowl] = useState('245631');
  const [bat, setBat] = useState('165246');
  const [step, setStep] = useState(-1); // -1 = not played, 0-5 = comparing that place, 6 = done
  const timer = useRef<number>();
  const clean = (t: string) => t.replace(/[^0-6]/g, '').slice(0, 6);
  const ok = bowl.length === 6 && bat.length === 6;
  const b = [...bowl].map(Number);
  const a = [...bat].map(Number);
  const result = ok ? scoreOver(b, a) : null;
  const stopAt = result?.outOn ?? 6; // the place the over ends at

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const play = () => {
    if (!ok) return;
    window.clearTimeout(timer.current);
    if (calm) return setStep(6);
    let s = 0;
    setStep(0);
    const tick = () => {
      s += 1;
      if (s >= stopAt) return setStep(6);
      setStep(s);
      timer.current = window.setTimeout(tick, 650);
    };
    timer.current = window.setTimeout(tick, 650);
  };
  const random = () => {
    const rnd = () => Array.from({ length: 6 }, () => Math.floor(Math.random() * 7)).join('');
    setBowl(rnd());
    setBat(rnd());
    setStep(-1);
  };
  const cellState = (i: number): Cell => {
    if (step === -1 || !result) return 'idle';
    const reached = step === 6 ? i < stopAt : i <= step;
    if (!reached) return 'idle';
    const match = b[i] === a[i];
    if (match && b[i] !== 0) return step === 6 || i < step ? 'out' : 'scan';
    if (match) return 'safe';
    return step === 6 || i < step ? 'ran' : 'scan';
  };
  const input = 'w-40 rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-center font-display text-2xl tracking-[0.4em] text-bone outline-none focus:border-[#c9a24b]';

  return (
    <section aria-label="Try an over" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>TRY AN OVER</h2>
      <p className="mt-1 text-sm text-mist">Type the bowler's six digits and the batsman's six digits (0 to 6), then press Play. The first place where they match on a 1 to 6 is a wicket; 0 against 0 is a safe ball.</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BOWLER<input inputMode="numeric" value={bowl} onChange={(e) => { setBowl(clean(e.target.value)); setStep(-1); }} aria-label="Bowler's six digits" className={`${input} mt-1.5 block`} /></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BATSMAN<input inputMode="numeric" value={bat} onChange={(e) => { setBat(clean(e.target.value)); setStep(-1); }} aria-label="Batsman's six digits" className={`${input} mt-1.5 block`} /></label>
        <motion.button type="button" whileTap={{ scale: 0.95 }} disabled={!ok} onClick={play} className="rounded-lg px-6 py-3 text-xs font-bold tracking-[0.2em] text-ink disabled:opacity-40" style={{ background: GOLD }}>PLAY THE OVER</motion.button>
        <button type="button" onClick={random} className="rounded-lg border border-white/25 px-5 py-3 text-xs font-bold tracking-[0.2em] text-bone transition hover:border-white/60">RANDOM</button>
      </div>
      {!ok && <p className="mt-2 text-xs text-[#e9b44c]">Each line needs exactly six digits from 0 to 6.</p>}

      <div className="mt-5 grid grid-cols-6 gap-2 sm:gap-3" role="img" aria-label="The six places of the over">
        {Array.from({ length: 6 }, (_, i) => {
          const st = CELL_STYLE[cellState(i)];
          return (
            <motion.div key={i} animate={{ backgroundColor: st.bg, borderColor: st.border, scale: cellState(i) === 'out' ? [1, 1.18, 1] : 1 }} transition={{ duration: 0.4 }} className="rounded-xl border p-2 text-center sm:p-3" style={{ color: st.color }}>
              <p className="text-[9px] font-semibold tracking-[0.14em] text-smoke">BALL {i + 1}</p>
              <p className="mt-1 font-display text-2xl sm:text-3xl">{ok ? b[i] : '·'}</p>
              <p className="text-[9px] text-smoke">bowl</p>
              <p className="mt-1 font-display text-2xl sm:text-3xl" style={{ color: GOLD }}>{ok ? a[i] : '·'}</p>
              <p className="text-[9px] text-smoke">bat</p>
            </motion.div>
          );
        })}
      </div>
      <div aria-live="polite" className="mt-4 min-h-[3.2rem]">
        <AnimatePresence mode="wait">
          {step === 6 && result && (
            <motion.p key="done" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="font-display text-2xl tracking-wide" style={{ color: result.outOn ? '#ff7b72' : GREEN }}>
              {result.outOn ? `OUT on ball ${result.outOn} — ${result.runs} run${result.runs === 1 ? '' : 's'} kept` : `NOT OUT — ${result.runs} runs`}
            </motion.p>
          )}
          {step >= 0 && step < 6 && <motion.p key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-mist">Comparing ball {step + 1}…</motion.p>}
        </AnimatePresence>
      </div>
    </section>
  );
}

/** W1 as two steps: the first violation is a warning, the second makes the player injured. */
function Ladder() {
  const steps = [
    { n: '1st', t: 'Official warning', c: '#e9b44c', d: 'B3, B4, BA3 or BA4' },
    { n: '2nd', t: 'INJURED', c: '#d9534f', d: 'out of the whole match, as batsman and bowler' },
  ];
  return (
    <div className="mt-4 flex flex-wrap items-stretch gap-3">
      {steps.map((s, i) => (
        <motion.div key={s.n} initial={{ opacity: 0, x: -24 }} whileInView={{ opacity: 1, x: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.25, duration: 0.5, ease: EASE }} className="flex items-center gap-3">
          <div className="rounded-xl border px-4 py-3" style={{ borderColor: s.c, background: `${s.c}1a` }}>
            <p className="text-[10px] font-semibold tracking-[0.2em]" style={{ color: s.c }}>{s.n} VIOLATION</p>
            <p className="font-display text-xl text-bone">{s.t}</p>
            <p className="text-[11px] text-smoke">{s.d}</p>
          </div>
          {i === 0 && <motion.span animate={{ x: [0, 6, 0] }} transition={{ repeat: Infinity, duration: 1.4 }} className="text-2xl text-smoke" aria-hidden>→</motion.span>}
        </motion.div>
      ))}
    </div>
  );
}

function RunsTable({ rows }: { rows: { balls: number; runs: number }[] }) {
  return (
    <div className="mt-4 space-y-2" role="table" aria-label="Runs awarded when the bowler is late">
      {rows.map((r, i) => (
        <div key={r.balls} role="row" className="flex items-center gap-3 text-sm">
          <span className="w-20 shrink-0 text-mist">{r.balls} ball{r.balls === 1 ? '' : 's'}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
            <motion.div initial={{ width: 0 }} whileInView={{ width: `${(r.runs / 36) * 100}%` }} viewport={{ once: true }} transition={{ delay: i * 0.08, duration: 0.8, ease: EASE }} className="h-full rounded-full" style={{ background: `linear-gradient(90deg, ${GREEN}, ${GOLD})` }} />
          </div>
          <span className="w-20 shrink-0 text-right font-display text-lg text-bone">{r.runs} runs</span>
        </div>
      ))}
    </div>
  );
}

const TONE: Record<string, string> = { W: '#e9b44c', B: '#8fb4ff', T: '#ff9f6e', U: '#c79bff', E: '#f08fb4', L: '#6fcf8e' };
const toneOf = (code?: string) => (code ? (code.startsWith('BA') ? '#7bd3e0' : code.startsWith('T20') ? GOLD : code.startsWith('PP') ? '#ff9f6e' : code.startsWith('MO') ? '#6fcf8e' : TONE[code[0]] ?? GOLD) : GOLD);

function RuleCard({ rule, open, toggle, index }: { rule: Rule; open: boolean; toggle: () => void; index: number }) {
  const c = toneOf(rule.code);
  return (
    <motion.li initial={{ opacity: 0, y: 22 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.5, ease: EASE, delay: Math.min(index, 4) * 0.05 }} className="overflow-hidden rounded-xl border bg-black/30" style={{ borderColor: open ? `${c}99` : 'rgba(255,255,255,0.1)' }}>
      <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.03]">
        {rule.code && <span className="shrink-0 rounded-md border px-2 py-0.5 font-display text-sm tracking-wider" style={{ borderColor: c, color: c, background: `${c}18` }}>{rule.code}</span>}
        <span className="flex-1 text-sm font-semibold text-bone sm:text-base">{rule.title}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.3 }} className="text-mist" aria-hidden>▾</motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.35, ease: EASE }} className="overflow-hidden">
            <div className="border-t border-white/10 px-4 pb-4 pt-3">
              {rule.code === 'W1' && <Ladder />}
              <ol className="mt-3 space-y-1.5">
                {rule.points.map((p, i) => (
                  <motion.li key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className="flex gap-3 text-sm leading-relaxed text-bone/90">
                    <span className="mt-0.5 w-5 shrink-0 text-right font-display text-sm" style={{ color: c }}>{i + 1}.</span>
                    <span>{p}</span>
                  </motion.li>
                ))}
              </ol>
              {rule.runsTable && <RunsTable rows={rule.runsTable} />}
              {rule.examples?.map((e) => (
                <motion.div key={e.label} initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.15 }} className="mt-3 rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-3 py-2.5">
                  <p className="text-[10px] font-semibold tracking-[0.2em]" style={{ color: c }}>{e.label.toUpperCase()}</p>
                  {e.lines.map((l) => <p key={l} className="font-mono text-[13px] text-mist">{l}</p>)}
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}


/* ---------- T20 widgets ---------- */

const BOWLER_COLORS = ['#8fb4ff', '#6fcf8e', '#e9b44c', '#f08fb4', '#c79bff'];

/** The 20 overs of an innings: the first 6 glow as the Power Play, and five bowlers share the rest at 4 overs each. */
function OversStrip() {
  return (
    <section aria-label="The 20 overs" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>AN INNINGS, OVER BY OVER</h2>
      <p className="mt-1 text-sm text-mist">20 overs: the first 6 are the Power Play. With a limit of 4 overs a bowler, a team needs at least 5 bowlers.</p>
      <div className="mt-4 grid grid-cols-10 gap-1.5 sm:gap-2">
        {Array.from({ length: 20 }, (_, i) => {
          const pp = i < 6;
          const bowler = i % 5; // five bowlers, 4 overs each, in turn
          return (
            <motion.div key={i} initial={{ opacity: 0, y: 16, scale: 0.8 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.04, duration: 0.4, ease: EASE }} whileHover={{ y: -4 }} className="relative rounded-lg border px-1 py-2 text-center" style={{ borderColor: pp ? GOLD : 'rgba(255,255,255,0.14)', background: pp ? 'rgba(201,162,75,0.18)' : 'rgba(255,255,255,0.03)' }} title={`Over ${i + 1}${pp ? ' · Power Play' : ''} · Bowler ${bowler + 1}`}>
              {pp && <motion.span aria-hidden className="absolute inset-0 rounded-lg" style={{ boxShadow: `0 0 14px ${GOLD}` }} animate={{ opacity: [0.2, 0.8, 0.2] }} transition={{ repeat: Infinity, duration: 2.4, delay: i * 0.2 }} />}
              <p className="relative font-display text-lg text-bone sm:text-xl">{i + 1}</p>
              <span className="relative mx-auto mt-1 block h-1.5 w-6 rounded-full" style={{ background: BOWLER_COLORS[bowler] }} />
            </motion.div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mist">
        <span className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded border" style={{ borderColor: GOLD, background: 'rgba(201,162,75,0.3)' }} /> Power Play (overs 1 to 6)</span>
        {BOWLER_COLORS.map((c, i) => <span key={c} className="flex items-center gap-1.5"><i className="inline-block h-1.5 w-5 rounded-full" style={{ background: c }} /> Bowler {i + 1} · 4 overs</span>)}
      </div>
    </section>
  );
}

/** Type what the bowler sent and an over number: the Basic corrections come first, then the Power Play correction, shown step by step. */
function PowerPlayDemo() {
  const calm = useReducedMotion();
  const [text, setText] = useState('245631');
  const [over, setOver] = useState(3);
  const [shownStep, setShownStep] = useState(3);
  const timer = useRef<number>();
  const sent = [...text.slice(0, 12)];
  const basic = basicFix(text);
  const isPP = over <= 6;
  const official = isPP ? powerPlay(basic) : basic;
  const changedBasic = basic.map((d, i) => (sent[i] !== String(d) ? i : -1)).filter((i) => i >= 0);
  const changedPP = official.map((d, i) => (d !== basic[i] ? i : -1)).filter((i) => i >= 0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = () => {
    window.clearTimeout(timer.current);
    if (calm) return setShownStep(3);
    setShownStep(0);
    timer.current = window.setTimeout(() => {
      setShownStep(1);
      timer.current = window.setTimeout(() => {
        setShownStep(2);
        timer.current = window.setTimeout(() => setShownStep(3), 900);
      }, 900);
    }, 700);
  };
  const row = (label: string, cells: string[], hot: number[], colour: string, visible: boolean) => (
    <div className="flex items-center gap-3">
      <p className="w-28 shrink-0 text-[10px] font-semibold tracking-[0.16em] text-smoke sm:w-40">{label}</p>
      <div className="flex gap-1.5">
        {cells.map((c, i) => (
          <motion.span key={i} animate={{ opacity: visible ? 1 : 0.1, rotateX: visible && hot.includes(i) ? [90, 0] : 0, backgroundColor: hot.includes(i) && visible ? `${colour}55` : 'rgba(255,255,255,0.05)', borderColor: hot.includes(i) && visible ? colour : 'rgba(255,255,255,0.15)' }} transition={{ duration: 0.45 }} className="flex h-10 w-9 items-center justify-center rounded-lg border font-display text-xl text-bone sm:h-12 sm:w-11 sm:text-2xl">{c}</motion.span>
        ))}
      </div>
    </div>
  );
  return (
    <section aria-label="Power Play correction" className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>TRY THE POWER PLAY CORRECTION</h2>
      <p className="mt-1 text-sm text-mist">Type what the bowler sent (even a wrong one) and pick the over. The Basic corrections (B1 to B5) come first, then in overs 1 to 6 the sequence is made to have at least 2 zeros.</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BOWLER SENT<input value={text} onChange={(e) => { setText(e.target.value.slice(0, 12)); setShownStep(3); }} aria-label="What the bowler sent" className="mt-1.5 block w-48 rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-center font-display text-2xl tracking-[0.3em] text-bone outline-none focus:border-[#c9a24b]" /></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">OVER NUMBER<input type="number" min={1} max={20} value={over} onChange={(e) => { setOver(Math.min(20, Math.max(1, Number(e.target.value) || 1))); setShownStep(3); }} aria-label="Over number" className="mt-1.5 block w-24 rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-center font-display text-2xl text-bone outline-none focus:border-[#c9a24b]" /></label>
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={run} className="rounded-lg px-6 py-3 text-xs font-bold tracking-[0.2em] text-ink" style={{ background: GOLD }}>SHOW THE STEPS</motion.button>
        <div className="flex gap-2">
          {['245631', '123456', '245630', '444452', '000456'].map((x) => <button key={x} type="button" onClick={() => { setText(x); setShownStep(3); }} className="rounded-md border border-white/20 px-2 py-1 font-mono text-xs text-mist transition hover:border-white/60 hover:text-bone">{x}</button>)}
        </div>
      </div>
      <p className="mt-3 inline-block rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.16em]" style={{ borderColor: isPP ? GOLD : 'rgba(255,255,255,0.2)', color: isPP ? GOLD : '#a8a8b3' }}>{isPP ? `OVER ${over} · POWER PLAY` : `OVER ${over} · NORMAL OVER (NO POWER PLAY RULE)`}</p>
      <div className="mt-4 space-y-3">
        {row('1 · SUBMITTED', [...text.padEnd(6, ' ').slice(0, 6)].map((c) => (c === ' ' ? '·' : c)), [], GOLD, true)}
        {row('2 · AFTER B1 – B5', basic.map(String), changedBasic, '#8fb4ff', shownStep >= 1)}
        {row('3 · OFFICIAL', official.map(String), changedPP, '#ff9f6e', shownStep >= 2)}
      </div>
      <p aria-live="polite" className="mt-4 min-h-[1.5rem] text-sm text-mist">
        {shownStep >= 3 && (isPP ? (changedPP.length ? <>Power Play: the sequence had {basic.filter((d) => d === 0).length} zero{basic.filter((d) => d === 0).length === 1 ? '' : 's'}, so {changedPP.length} digit{changedPP.length === 1 ? '' : 's'} became 0 → <b className="text-bone">{official.join(' ')}</b></> : <>Power Play: the sequence already has at least 2 zeros, so nothing changes → <b className="text-bone">{official.join(' ')}</b></>) : <>Normal over: only the Basic corrections apply → <b className="text-bone">{official.join(' ')}</b></>)}
      </p>
    </section>
  );
}

const PHASE_COLOR: Record<OdiPhase, string> = { mandatory: GOLD, bowlingPP: '#8fb4ff', battingPP: GREEN, normal: '#9a9aa6', death: '#d9534f' };
const phaseOf = (over: number, bowlStart: number, batStart: number): OdiPhase =>
  over <= 10 ? 'mandatory' : over >= 41 ? 'death' : over >= bowlStart && over < bowlStart + 5 ? 'bowlingPP' : over >= batStart && over < batStart + 5 ? 'battingPP' : 'normal';

/** The 50 overs in their phases; the two Powerplays are chosen (each is 5 continuous overs inside its window) and light up. */
function OdiTimeline() {
  const [bowlStart, setBowlStart] = useState(13);
  const [batStart, setBatStart] = useState(23);
  const legend: [OdiPhase, string][] = [['mandatory', 'Mandatory Powerplay (1–10)'], ['bowlingPP', 'Bowling Powerplay (5 of 11–20)'], ['battingPP', 'Batting Powerplay (5 of 21–30)'], ['normal', 'Normal overs'], ['death', 'Death overs (41–50)']];
  const sel = 'rounded-lg border border-white/15 bg-ink px-2.5 py-1.5 text-sm text-bone outline-none focus:border-[#c9a24b]';
  return (
    <section aria-label="The 50 overs" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>AN INNINGS, OVER BY OVER</h2>
      <p className="mt-1 text-sm text-mist">Choose where each Powerplay starts: the fielding team picks 5 continuous overs inside Overs 11–20, the batting team 5 inside Overs 21–30.</p>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-mist">
        <label className="flex items-center gap-2">Bowling Powerplay starts at over <select value={bowlStart} onChange={(e) => setBowlStart(Number(e.target.value))} className={sel} aria-label="Bowling Powerplay start">{[11, 12, 13, 14, 15, 16].map((n) => <option key={n} value={n}>{n} (overs {n}–{n + 4})</option>)}</select></label>
        <label className="flex items-center gap-2">Batting Powerplay starts at over <select value={batStart} onChange={(e) => setBatStart(Number(e.target.value))} className={sel} aria-label="Batting Powerplay start">{[21, 22, 23, 24, 25, 26].map((n) => <option key={n} value={n}>{n} (overs {n}–{n + 4})</option>)}</select></label>
      </div>
      <div className="mt-4 grid grid-cols-10 gap-1.5 sm:gap-2">
        {Array.from({ length: 50 }, (_, i) => {
          const over = i + 1;
          const ph = phaseOf(over, bowlStart, batStart);
          return (
            <motion.div key={over} layout initial={{ opacity: 0, y: 14, scale: 0.8 }} whileInView={{ opacity: 1, y: 0, scale: 1 }} viewport={{ once: true }} transition={{ delay: i * 0.015, duration: 0.35, ease: EASE }} animate={{ backgroundColor: `${PHASE_COLOR[ph]}${ph === 'normal' ? '22' : '44'}`, borderColor: PHASE_COLOR[ph] }} className="rounded-lg border py-1.5 text-center" title={`Over ${over} · ${ODI_PHASES.find((p) => p.id === ph)!.label}`}>
              <p className="font-display text-base text-bone sm:text-lg">{over}</p>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-mist">
        {legend.map(([id, l]) => <span key={id} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded border" style={{ borderColor: PHASE_COLOR[id], background: `${PHASE_COLOR[id]}55` }} /> {l}</span>)}
      </div>
    </section>
  );
}

/** Type what a side sent in an ODI over: the Basic corrections, the phase's zero correction, then the zero limits. */
function OdiCheckDemo() {
  const calm = useReducedMotion();
  const [phase, setPhase] = useState<OdiPhase>('mandatory');
  const [side, setSide] = useState<'batsman' | 'bowler'>('batsman');
  const [text, setText] = useState('123456');
  const [step, setStep] = useState(3);
  const timer = useRef<number>();
  const r = odiCheck(phase, side, text);
  const sent = [...text.padEnd(6, ' ').slice(0, 6)].map((c) => (c === ' ' ? '·' : c));
  const hotBasic = r.afterBasic.map((d, i) => (sent[i] !== String(d) ? i : -1)).filter((i) => i >= 0);
  const hotZero = r.official.map((d, i) => (d !== r.afterBasic[i] ? i : -1)).filter((i) => i >= 0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const run = () => {
    window.clearTimeout(timer.current);
    if (calm) return setStep(3);
    setStep(0);
    const next = (n: number) => { timer.current = window.setTimeout(() => { setStep(n); if (n < 3) next(n + 1); }, 800); };
    next(1);
  };
  const row = (label: string, cells: string[], hot: number[], colour: string, visible: boolean) => (
    <div className="flex items-center gap-3">
      <p className="w-32 shrink-0 text-[10px] font-semibold tracking-[0.16em] text-smoke sm:w-44">{label}</p>
      <div className="flex gap-1.5">
        {cells.map((c, i) => (
          <motion.span key={i} animate={{ opacity: visible ? 1 : 0.1, rotateX: visible && hot.includes(i) ? [90, 0] : 0, backgroundColor: hot.includes(i) && visible ? `${colour}55` : 'rgba(255,255,255,0.05)', borderColor: hot.includes(i) && visible ? colour : 'rgba(255,255,255,0.15)' }} transition={{ duration: 0.45 }} className="flex h-10 w-9 items-center justify-center rounded-lg border font-display text-xl text-bone sm:h-12 sm:w-11 sm:text-2xl">{c}</motion.span>
        ))}
      </div>
    </div>
  );
  const sel = 'rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-sm text-bone outline-none focus:border-[#c9a24b]';
  return (
    <section aria-label="Check a sequence" className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>CHECK A SEQUENCE</h2>
      <p className="mt-1 text-sm text-mist">Pick the phase and the side, type what was sent (even a wrong one). The Basic corrections come first, then the phase's zero correction, then the zero limits.</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">PHASE<select value={phase} onChange={(e) => { setPhase(e.target.value as OdiPhase); setStep(3); }} className={`${sel} mt-1.5 block`} aria-label="Phase of the innings">{ODI_PHASES.map((p) => <option key={p.id} value={p.id}>{p.label} · {p.overs}</option>)}</select></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">SIDE<select value={side} onChange={(e) => { setSide(e.target.value as 'batsman' | 'bowler'); setStep(3); }} className={`${sel} mt-1.5 block`} aria-label="Batsman or bowler"><option value="batsman">Batsman</option><option value="bowler">Bowler</option></select></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">SENT<input value={text} onChange={(e) => { setText(e.target.value.slice(0, 12)); setStep(3); }} aria-label="What was sent" className="mt-1.5 block w-44 rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-center font-display text-2xl tracking-[0.3em] text-bone outline-none focus:border-[#c9a24b]" /></label>
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={run} className="rounded-lg px-6 py-3 text-xs font-bold tracking-[0.2em] text-ink" style={{ background: GOLD }}>SHOW THE STEPS</motion.button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {['123456', '123450', '000001', '000000', '1234', '010203'].map((x) => <button key={x} type="button" onClick={() => { setText(x); setStep(3); }} className="rounded-md border border-white/20 px-2 py-1 font-mono text-xs text-mist transition hover:border-white/60 hover:text-bone">{x}</button>)}
      </div>
      <div className="mt-4 space-y-3">
        {row('1 · SENT', sent, [], GOLD, true)}
        {row('2 · AFTER BASIC RULES', r.afterBasic.map(String), hotBasic, '#8fb4ff', step >= 1)}
        {row(r.quota ? `3 · ZERO CORRECTION (${r.quota})` : '3 · NO ZERO QUOTA', r.official.map(String), hotZero, '#ff9f6e', step >= 2)}
      </div>
      <motion.p key={`${phase}${side}${text}${step >= 3}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: step >= 3 ? 1 : 0, y: 0 }} aria-live="polite" className="mt-4 min-h-[1.5rem] font-display text-xl tracking-wide" style={{ color: r.tone === 'bad' ? '#ff7b72' : GREEN }}>
        {step >= 3 ? `${r.official.join(' ')} — ${r.verdict}` : ''}
      </motion.p>
    </section>
  );
}

type BookProps = { sections: Section[]; eyebrow: string; title: string; tagline: string; extras: React.ReactNode; stats: [number, string][] };

/** Three days of 40 overs: the days fill up one after the other. */
function TestDays() {
  return (
    <section aria-label="The three days" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>A TEST MATCH, DAY BY DAY</h2>
      <p className="mt-1 text-sm text-mist">3 days of 40 overs, shared by both teams: 120 overs for four innings. Out of overs with no result is a draw.</p>
      <div className="mt-4 space-y-3">
        {[1, 2, 3].map((d) => (
          <div key={d} className="flex items-center gap-3">
            <p className="w-14 shrink-0 font-display text-lg text-bone">DAY {d}</p>
            <div className="grid flex-1 grid-cols-[repeat(40,minmax(0,1fr))] gap-px overflow-hidden rounded">
              {Array.from({ length: 40 }, (_, i) => (
                <motion.span key={i} initial={{ opacity: 0, scaleY: 0.2 }} whileInView={{ opacity: 1, scaleY: 1 }} viewport={{ once: true }} transition={{ delay: (d - 1) * 0.5 + i * 0.012, duration: 0.3 }} className="h-5 origin-bottom" style={{ background: d === 3 ? 'rgba(201,162,75,0.55)' : 'rgba(63,174,122,0.5)' }} />
              ))}
            </div>
            <p className="w-12 shrink-0 text-right text-xs text-smoke">40 ov</p>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-mist">Overs lost to a suspension are added to day 3.</p>
    </section>
  );
}

const TEST_STATE: Record<TestBall['state'], { cell: Cell; label: string }> = {
  run: { cell: 'ran', label: 'RUNS' },
  zero: { cell: 'safe', label: 'FREE ZERO' },
  excessSafe: { cell: 'scan', label: 'REVIEW: SAFE' },
  excessOut: { cell: 'out', label: 'REVIEW: OUT' },
  wicket: { cell: 'out', label: 'WICKET' },
  cancelled: { cell: 'idle', label: 'NOT PLAYED' },
};

/** Type an over: the three free zeros, the excess zeros and their reviews are worked out ball by ball. */
function TestOverDemo() {
  const calm = useReducedMotion();
  const [bowl, setBowl] = useState('123456');
  const [bat, setBat] = useState('000000');
  const [used, setUsed] = useState(0);
  const [reviews, setReviews] = useState<[number, number][]>([[0, 1], [0, 1], [0, 1]]);
  const [shown, setShown] = useState(7);
  const timer = useRef<number>();
  const r = testOver(bowl, bat, used, reviews);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const play = () => {
    window.clearTimeout(timer.current);
    if (calm) return setShown(7);
    setShown(0);
    const next = (n: number) => { timer.current = window.setTimeout(() => { setShown(n); if (n < 7) next(n + 1); }, 650); };
    next(1);
  };
  const setDigit = (k: number, who: 0 | 1, v: number) => setReviews((all) => all.map((p, i) => (i === k ? (who === 0 ? [v, p[1]] : [p[0], v]) : p)) as [number, number][]);
  const draw = () => { setReviews([0, 1, 2].map(() => [Math.round(Math.random()), Math.round(Math.random())]) as [number, number][]); setShown(7); };
  const excessBalls = r.balls.filter((b) => b.review);
  const sel = 'rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-sm text-bone outline-none focus:border-[#c9a24b]';
  const inp = 'mt-1.5 block w-40 rounded-lg border border-white/15 bg-ink px-3 py-2.5 font-mono text-lg tracking-[0.3em] text-bone outline-none focus:border-[#c9a24b]';
  const verdict = r.outOn ? `OUT on ball ${r.outOn}${r.balls[r.outOn - 1].state === 'wicket' ? '' : ' (review)'} · ${r.runs} run${r.runs === 1 ? '' : 's'}` : `NOT OUT · ${r.runs} run${r.runs === 1 ? '' : 's'}`;
  return (
    <section aria-label="Try an over" className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>TRY AN OVER</h2>
      <p className="mt-1 text-sm text-mist">Type the bowling and the batting digits. The first three zeros of the over are free; every zero after that is an excess zero and gets a review, worked out at the end of the over in ball order.</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BOWLING<input value={bowl} onChange={(e) => { setBowl(e.target.value.slice(0, 12)); setShown(7); }} aria-label="Bowling digits" className={inp} inputMode="numeric" /></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BATTING<input value={bat} onChange={(e) => { setBat(e.target.value.slice(0, 12)); setShown(7); }} aria-label="Batting digits" className={inp} inputMode="numeric" /></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">ZEROS ALREADY USED THIS OVER<select value={used} onChange={(e) => { setUsed(Number(e.target.value)); setShown(7); }} className={`${sel} mt-1.5 block`} aria-label="Zeros already used in this over">{[0, 1, 2, 3].map((n) => <option key={n} value={n}>{n}{n ? ' (before a wicket)' : ''}</option>)}</select></label>
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={play} className="rounded-lg px-6 py-3 text-xs font-bold tracking-[0.2em] text-ink" style={{ background: GOLD }}>PLAY THE OVER</motion.button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {[['123456', '000000'], ['123456', '000123'], ['123456', '100000'], ['123456', '123456'], ['111222', '654321']].map(([b, a]) => <button key={b + a} type="button" onClick={() => { setBowl(b); setBat(a); setShown(7); }} className="rounded-md border border-white/20 px-2 py-1 font-mono text-xs text-mist transition hover:border-[#c9a24b] hover:text-bone">{b} / {a}</button>)}
      </div>
      <div className="mt-5 overflow-x-auto">
        <div className="grid min-w-[420px] grid-cols-[5.5rem_repeat(6,minmax(0,1fr))] gap-1.5 text-center">
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BALL</p>
          {r.balls.map((b) => <p key={b.n} className="text-[11px] font-semibold tracking-[0.12em] text-smoke">{b.n}</p>)}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BOWLER</p>
          {r.balls.map((b) => <p key={b.n} className="rounded-md border border-white/10 bg-white/[0.04] py-2 font-display text-xl text-mist">{b.bowl}</p>)}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BATSMAN</p>
          {r.balls.map((b) => {
            const seen = shown >= b.n;
            const st = CELL_STYLE[seen ? TEST_STATE[b.state].cell : 'idle'];
            return <motion.p key={b.n} animate={{ opacity: seen ? (b.state === 'cancelled' ? 0.35 : 1) : 0.25, scale: seen && shown === b.n ? [1.25, 1] : 1, backgroundColor: st.bg, borderColor: st.border }} transition={{ duration: 0.35 }} className="rounded-md border py-2 font-display text-xl" style={{ color: st.color }}>{b.bat}</motion.p>;
          })}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">RESULT</p>
          {r.balls.map((b) => <motion.p key={b.n} animate={{ opacity: shown >= b.n ? 1 : 0 }} className="px-0.5 text-[9px] font-semibold leading-tight tracking-[0.06em]" style={{ color: b.state === 'excessOut' || b.state === 'wicket' ? '#ff8a85' : b.state === 'cancelled' ? '#777' : b.state === 'run' ? GREEN : b.state === 'excessSafe' ? GOLD : '#8fb4ff' }}>{TEST_STATE[b.state].label}{b.zeroNo ? <><br />zero {b.zeroNo}</> : null}{b.state === 'run' ? <><br />+{b.runs}</> : null}</motion.p>)}
        </div>
      </div>
      {excessBalls.length > 0 && (
        <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-ink p-3">
          <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">REVIEWS, IN BALL ORDER · BOWLER AND BATSMAN EACH SEND 0 OR 1</p>
          {excessBalls.map((b, k) => (
            <div key={b.n} className="flex flex-wrap items-center gap-3 text-sm text-mist">
              <span className="w-28 text-bone">Ball {b.n} · zero {b.zeroNo}</span>
              {(['Bowler', 'Batsman'] as const).map((who, w) => (
                <span key={who} className="flex items-center gap-1.5">{who}
                  {[0, 1].map((v) => <button key={v} type="button" aria-pressed={reviews[k][w] === v} onClick={() => { setDigit(k, w as 0 | 1, v); setShown(7); }} className="h-7 w-7 rounded-md border font-mono text-xs transition" style={reviews[k][w] === v ? { background: GOLD, borderColor: GOLD, color: '#0b0b0f' } : { borderColor: 'rgba(255,255,255,0.2)' }}>{v}</button>)}
                </span>
              ))}
              <span className="font-semibold" style={{ color: b.state === 'excessOut' ? '#ff8a85' : GOLD }}>{b.state === 'excessOut' ? 'same digit: OUT' : 'different digits: SAFE, dot ball'}</span>
            </div>
          ))}
          <button type="button" onClick={draw} className="rounded-md border border-white/20 px-3 py-1.5 text-xs font-semibold tracking-[0.14em] text-mist transition hover:border-[#c9a24b] hover:text-bone">DRAW THE DIGITS AT RANDOM</button>
        </div>
      )}
      <motion.p key={`${bowl}${bat}${used}${JSON.stringify(reviews)}${shown >= 7}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: shown >= 7 ? 1 : 0, y: 0 }} aria-live="polite" className="mt-4 min-h-[1.5rem] font-display text-xl tracking-wide" style={{ color: r.outOn ? '#ff8a85' : GREEN }}>
        {shown >= 7 ? `${verdict}${r.excess ? ` · ${r.excess} excess zero${r.excess === 1 ? '' : 's'}` : ''}` : ''}
      </motion.p>
    </section>
  );
}

function Test() {
  return <Rulebook sections={TEST_SECTIONS} eyebrow="IOCF 2.0 · 2027 · TEST FORMAT" title="IOCF TEST RULES" tagline="3 DAYS • 40 OVERS A DAY • 3 FREE ZEROS AN OVER" extras={<><TestDays /><TestOverDemo /></>} stats={[[3, 'Days'], [40, 'Overs a day'], [3, 'Free zeros an over']]} />;
}

/** The 100-ball innings: 20 overs of 5 balls, filling in over by over with the bowler's colour. */
function HundredStrip() {
  return (
    <section aria-label="The 100 balls" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>AN INNINGS, BALL BY BALL</h2>
      <p className="mt-1 text-sm text-mist">20 overs of 5 balls make 100 balls. With a limit of 4 overs a bowler, a team needs at least 5 bowlers.</p>
      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-5 md:grid-cols-10">
        {Array.from({ length: 20 }, (_, o) => (
          <motion.div key={o} initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: o * 0.04, duration: 0.4, ease: EASE }} whileHover={{ y: -3 }} className="rounded-lg border border-white/14 bg-white/[0.03] px-1.5 py-2">
            <p className="text-center font-display text-sm text-bone">{o + 1}</p>
            <div className="mt-1 flex justify-center gap-[3px]">
              {Array.from({ length: 5 }, (_, b) => (
                <motion.i key={b} initial={{ scale: 0 }} whileInView={{ scale: 1 }} viewport={{ once: true }} transition={{ delay: o * 0.05 + b * 0.03, type: 'spring', stiffness: 300, damping: 14 }} className="block h-1.5 w-1.5 rounded-full" style={{ background: BOWLER_COLORS[o % 5] }} />
              ))}
            </div>
          </motion.div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-mist">
        {BOWLER_COLORS.map((c, i) => <span key={c} className="flex items-center gap-1.5"><i className="inline-block h-1.5 w-5 rounded-full" style={{ background: c }} /> Bowler {i + 1} · 4 overs</span>)}
      </div>
    </section>
  );
}

/** A 5-ball over: the corrections with 5 digits, then the balls scored one after the other. */
function HundredOverDemo() {
  const calm = useReducedMotion();
  const [bowl, setBowl] = useState('44442');
  const [bat, setBat] = useState('61345');
  const [shown, setShown] = useState(6);
  const timer = useRef<number>();
  const b = hundredBowlFix(bowl);
  const a = hundredBatFix(bat);
  const res = scoreOver(b, a);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const play = () => {
    window.clearTimeout(timer.current);
    if (calm) return setShown(6);
    setShown(0);
    const next = (n: number) => { timer.current = window.setTimeout(() => { setShown(n); if (n < 6) next(n + 1); }, 650); };
    next(1);
  };
  const sentB = [...bowl.padEnd(5, ' ').slice(0, 5)].map((c) => (c === ' ' ? '·' : c));
  const inp = 'mt-1.5 block w-40 rounded-lg border border-white/15 bg-ink px-3 py-2.5 font-mono text-lg tracking-[0.3em] text-bone outline-none focus:border-[#c9a24b]';
  return (
    <section aria-label="Try a 5-ball over" className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>TRY A 5-BALL OVER</h2>
      <p className="mt-1 text-sm text-mist">Type 5 bowling and 5 batting digits (even wrong ones). Missing digits become 0, extra ones are cut, and a digit used more than 3 times has the extra ones counted as 0.</p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BOWLING<input value={bowl} onChange={(e) => { setBowl(e.target.value.slice(0, 10)); setShown(6); }} aria-label="Bowling digits" className={inp} inputMode="numeric" /></label>
        <label className="block text-[10px] font-semibold tracking-[0.18em] text-smoke">BATTING<input value={bat} onChange={(e) => { setBat(e.target.value.slice(0, 10)); setShown(6); }} aria-label="Batting digits" className={inp} inputMode="numeric" /></label>
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={play} className="rounded-lg px-6 py-3 text-xs font-bold tracking-[0.2em] text-ink" style={{ background: GOLD }}>PLAY THE OVER</motion.button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {[['44442', '61345'], ['12345', '12345'], ['12340', '00000'], ['123', '45']].map(([x, y]) => <button key={x + y} type="button" onClick={() => { setBowl(x); setBat(y); setShown(6); }} className="rounded-md border border-white/20 px-2 py-1 font-mono text-xs text-mist transition hover:border-[#c9a24b] hover:text-bone">{x} / {y}</button>)}
      </div>
      <div className="mt-5 overflow-x-auto">
        <div className="grid min-w-[360px] grid-cols-[6.5rem_repeat(5,minmax(0,1fr))] gap-1.5 text-center">
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BALL</p>
          {[1, 2, 3, 4, 5].map((n) => <p key={n} className="text-[11px] font-semibold tracking-[0.12em] text-smoke">{n}</p>)}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BOWLER SENT</p>
          {sentB.map((c, i) => <p key={i} className="rounded-md border border-white/10 bg-white/[0.03] py-2 font-display text-xl text-smoke">{c}</p>)}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BOWLER COUNTS</p>
          {b.map((d, i) => <p key={i} className="rounded-md border py-2 font-display text-xl text-mist" style={{ borderColor: sentB[i] !== String(d) ? '#ff9f6e' : 'rgba(255,255,255,0.1)', background: sentB[i] !== String(d) ? 'rgba(255,159,110,0.18)' : 'rgba(255,255,255,0.04)' }}>{d}</p>)}
          <p className="self-center text-left text-[10px] font-semibold tracking-[0.16em] text-smoke">BATSMAN</p>
          {a.map((d, i) => {
            const seen = shown >= i + 1;
            const out = res.outOn === i + 1;
            const after = res.outOn !== null && i + 1 > res.outOn;
            const st = CELL_STYLE[!seen ? 'idle' : out ? 'out' : after ? 'idle' : 'ran'];
            return <motion.p key={i} animate={{ opacity: seen ? (after ? 0.35 : 1) : 0.25, scale: seen && shown === i + 1 ? [1.25, 1] : 1, backgroundColor: st.bg, borderColor: st.border }} transition={{ duration: 0.35 }} className="rounded-md border py-2 font-display text-xl" style={{ color: st.color }}>{d}</motion.p>;
          })}
        </div>
      </div>
      <motion.p key={`${bowl}${bat}${shown >= 6}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: shown >= 6 ? 1 : 0, y: 0 }} aria-live="polite" className="mt-4 min-h-[1.5rem] font-display text-xl tracking-wide" style={{ color: res.outOn ? '#ff8a85' : GREEN }}>
        {shown >= 6 ? (res.outOn ? `OUT on ball ${res.outOn} · ${res.runs} run${res.runs === 1 ? '' : 's'}` : `NOT OUT · ${res.runs} run${res.runs === 1 ? '' : 's'}`) : ''}
      </motion.p>
    </section>
  );
}

function Hundred() {
  return <Rulebook sections={HUNDRED_SECTIONS} eyebrow="IOCF 2.0 · 2027 · 100-BALL FORMAT" title="IOCF 100 BALL RULES" tagline="100 BALLS • 5 BALLS AN OVER • 10 WICKETS" extras={<><HundredStrip /><HundredOverDemo /></>} stats={[[100, 'Balls'], [5, 'Balls an over'], [4, 'Overs per bowler']]} />;
}

/** Two layers: the Basic rules underneath, and the home team's own rules on top. */
function ClubLayers() {
  const [host, setHost] = useState(true);
  return (
    <section aria-label="How the rules fit" className="rounded-2xl border border-white/10 bg-ink-2 p-5 sm:p-6">
      <h2 className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>HOW THE RULES FIT TOGETHER</h2>
      <p className="mt-1 text-sm text-mist">The Basic rules are always the base. The home team’s rules sit on top; where they say nothing, the Basic rule shows through.</p>
      <div className="relative mx-auto mt-6 max-w-xl [perspective:900px]">
        <motion.div initial={false} animate={{ y: host ? 70 : 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 18 }} className="relative z-[1] rounded-xl border p-4" style={{ borderColor: GREEN, background: 'rgba(63,174,122,0.16)' }}>
          <p className="text-[10px] font-semibold tracking-[0.2em]" style={{ color: GREEN }}>BASIC IOCF RULES · ALWAYS THE BASE</p>
          <p className="mt-1 text-sm text-bone">Digits and corrections · warnings · timing · umpires · walkover · fair play</p>
        </motion.div>
        <AnimatePresence>
          {host && (
            <motion.div key="host" initial={{ y: -90, opacity: 0, rotateX: 50 }} animate={{ y: -50, opacity: 1, rotateX: 0 }} exit={{ y: -90, opacity: 0, rotateX: 50 }} transition={{ type: 'spring', stiffness: 150, damping: 16 }} className="absolute inset-x-3 top-0 z-[2] rounded-xl border p-4 shadow-xl" style={{ borderColor: GOLD, background: 'rgba(40,34,18,0.96)' }}>
              <p className="text-[10px] font-semibold tracking-[0.2em]" style={{ color: GOLD }}>THE HOME TEAM’S RULES · T10 / CLUB</p>
              <p className="mt-1 text-sm text-bone">Set by the home team for its match</p>
            </motion.div>
          )}
        </AnimatePresence>
        <div className="h-[84px]" aria-hidden />
      </div>
      <div className="mt-2 flex justify-center">
        <motion.button type="button" whileTap={{ scale: 0.95 }} onClick={() => setHost((h) => !h)} aria-pressed={host} className="rounded-lg px-5 py-2.5 text-xs font-bold tracking-[0.2em] text-ink" style={{ background: GOLD }}>{host ? 'REMOVE THE HOME RULES' : 'ADD THE HOME TEAM’S RULES'}</motion.button>
      </div>
      <p className="mt-3 text-center text-xs text-mist" aria-live="polite">{host ? 'The match follows the home team’s rules, and the Basic rules for everything else.' : 'With no home rules, the match is played by the Basic rules alone.'}</p>
    </section>
  );
}

function Club() {
  return <Rulebook sections={CLUB_SECTIONS} eyebrow="IOCF 2.0 · 2027 · T10 AND CLUB" title="IOCF T10 AND CLUB RULES" tagline="HOME TEAM'S RULES • BASIC RULES FOR THE REST" extras={<ClubLayers />} stats={[[1, 'Home team decides'], [SECTIONS.length, 'Basic sections'], [6, 'Digits an over (default)']]} />;
}

function Basic() {
  return <Rulebook sections={SECTIONS} eyebrow="IOCF 2.0 · 2027 EDITION" title="BASIC IOCF ONLINE CRICKET RULES" tagline="FAIR PLAY • TRANSPARENCY • INTEGRITY • RESPECT" extras={<Simulator />} stats={[[SECTIONS.length, 'Sections'], [RULE_COUNT, 'Rule groups'], [6, 'Digits per over']]} />;
}

function Odi() {
  return <Rulebook sections={ODI_SECTIONS} eyebrow="IOCF 2.0 · 2027 · ODI FORMAT" title="IOCF ODI RULES" tagline="50 OVERS • 10 WICKETS • FIVE PHASES" extras={<><OdiTimeline /><OdiCheckDemo /></>} stats={[[50, 'Overs'], [5, 'Phases'], [10, 'Overs per bowler']]} />;
}

function T20() {
  return <Rulebook sections={T20_SECTIONS} eyebrow="IOCF 2.0 · T20 FORMAT" title="IOCF T20 RULES" tagline="20 OVERS • 10 WICKETS • 6-OVER POWER PLAY" extras={<><OversStrip /><PowerPlayDemo /></>} stats={[[20, 'Overs'], [6, 'Power Play overs'], [4, 'Overs per bowler']]} />;
}

function Rulebook({ sections, eyebrow, title, tagline, extras, stats }: BookProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [active, setActive] = useState(sections[0].id);
  const { scrollTo } = useSmoothScroll();
  const q = query.trim().toLowerCase();
  const ruleKey = (s: Section, i: number) => `${s.id}-${i}`;

  const shown = useMemo(
    () => sections.map((s) => ({ s, rules: s.rules.map((r, i) => ({ r, i })).filter(({ r }) => !q || [r.code, r.title, ...r.points, ...(r.examples ?? []).flatMap((e) => e.lines)].join(' ').toLowerCase().includes(q)) })).filter((x) => x.rules.length),
    [q, sections],
  );
  // the section being read lights up in the quick menu
  useEffect(() => {
    const obs = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && setActive(e.target.id.replace('rules-', ''))), { rootMargin: '-35% 0px -55% 0px' });
    sections.forEach((s) => { const el = document.getElementById(`rules-${s.id}`); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [shown.length]);

  const toggle = (k: string) => setOpen((o) => { const n = new Set(o); n.has(k) ? n.delete(k) : n.add(k); return n; });
  const allKeys = sections.flatMap((s) => s.rules.map((_, i) => ruleKey(s, i)));
  const jump = (id: string) => { const el = document.getElementById(`rules-${id}`); if (el) scrollTo(el.getBoundingClientRect().top + window.scrollY - 150, { offset: 0 }); };

  return (
    <>
      <section className="relative overflow-hidden">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(55%_60%_at_20%_40%,rgba(63,174,122,0.28),transparent_70%)]" />
        <DigitRain />
        <div className="gutter relative z-[2] pb-8 pt-28">
          <button type="button" onClick={() => go('home')} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← RULES</button>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>{eyebrow}</motion.p>
          <h1 className="mt-2 font-display text-[clamp(2.1rem,6vw,4.4rem)] leading-[0.95] tracking-wide text-bone" aria-label={title}>
            {title.split(' ').map((w, i) => (
              <motion.span key={i} initial={{ opacity: 0, y: 28, filter: 'blur(6px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }} transition={{ delay: 0.1 + i * 0.12, duration: 0.7, ease: EASE }} className="mr-[0.3em] inline-block">{w}</motion.span>
            ))}
          </h1>
          <p className="mt-3 text-sm tracking-[0.2em] text-mist">{tagline}</p>
          <dl className="mt-6 grid max-w-xl grid-cols-3 gap-4">
            {stats.map(([n, l]) => (
              <div key={l as string}><dd className="font-display text-4xl" style={{ color: GOLD }}><Counter to={n as number} /></dd><dt className="text-[11px] tracking-[0.14em] text-smoke">{(l as string).toUpperCase()}</dt></div>
            ))}
          </dl>
        </div>
      </section>

      <div className="gutter pb-20">
        {extras}

        <div className="sticky top-16 z-40 -mx-1 mt-8 rounded-xl border border-white/10 bg-ink/90 px-3 py-3 backdrop-blur-md md:top-[72px]">
          <div className="flex flex-wrap items-center gap-3">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a rule, a code (B3) or a word" aria-label="Search the rules" className="w-full rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-bone outline-none focus:border-[#c9a24b] sm:w-72" />
            <button type="button" onClick={() => setOpen(new Set(allKeys))} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">EXPAND ALL</button>
            <button type="button" onClick={() => setOpen(new Set())} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">COLLAPSE ALL</button>
          </div>
          <nav aria-label="Sections" className="mt-2 flex gap-2 overflow-x-auto pb-1">
            {sections.map((s) => (
              <button key={s.id} type="button" onClick={() => jump(s.id)} className="relative shrink-0 rounded-full border px-3 py-1 text-[11px] font-semibold tracking-[0.1em] transition" style={active === s.id ? { borderColor: GOLD, color: '#0b0b0f', background: GOLD } : { borderColor: 'rgba(255,255,255,0.15)', color: '#c9c8d0' }}>
                {s.num}. {s.title.toUpperCase()}
              </button>
            ))}
          </nav>
        </div>

        {!shown.length && <p className="mt-8 rounded-2xl border border-white/10 bg-ink-2 p-6 text-center text-sm text-mist">No rule matches “{query}”.</p>}
        <div className="mt-8 space-y-10">
          {shown.map(({ s, rules }) => (
            <motion.section key={s.id} id={`rules-${s.id}`} initial={{ opacity: 0 }} whileInView={{ opacity: 1 }} viewport={{ once: true, margin: '-60px' }} className="scroll-mt-40">
              <div className="flex items-end gap-4">
                <motion.span initial={{ scale: 0.4, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true }} transition={{ type: 'spring', stiffness: 220, damping: 14 }} className="font-display text-6xl leading-none" style={{ color: GOLD }}>{String(s.num).padStart(2, '0')}</motion.span>
                <div>
                  <h2 className="font-display text-2xl tracking-wide text-bone sm:text-3xl">{s.title.toUpperCase()}</h2>
                  <p className="text-sm text-mist">{s.blurb}</p>
                </div>
              </div>
              <motion.div initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 0.8, ease: EASE }} style={{ originX: 0, background: `linear-gradient(90deg, ${GOLD}, transparent)` }} className="mt-3 h-px" />
              <ul className="mt-4 space-y-3">
                {rules.map(({ r, i }, idx) => <RuleCard key={ruleKey(s, i)} rule={r} index={idx} open={Boolean(q) || open.has(ruleKey(s, i))} toggle={() => toggle(ruleKey(s, i))} />)}
              </ul>
            </motion.section>
          ))}
        </div>
      </div>
    </>
  );
}
