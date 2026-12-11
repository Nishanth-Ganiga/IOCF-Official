import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, animate, motion, useInView } from 'framer-motion';
import { useReducedMotionPref } from '../hooks/useMedia';
import { FUNDING_LAKH } from '../data/commandCenter/psp.mjs';
import { FORMAT_CHOICES, FORMAT_WEIGHTS, OPPONENT_CHOICES, OPPONENT_FACTORS, scoreBothSides, type Relation, type SeriesScore } from '../data/scoring.mjs';
import { EASE } from './fx';

/**
 * "IOCF 2.0 is coming": the public explainer on the home page. Everything here is plain text from the IOCF 2.0 rules (nothing is read from the
 * live data, and nothing about a board's balance or score is shown). The animation respects "reduce motion": then it is all static.
 */
const GOLD = '#c9a24b';
const TAGLINES = ['Every board starts from zero.', 'Four councils. One climb.', 'Win series. Earn your seat.', 'Promotion. Relegation. Every quarter.'];

/* ---------- small animated pieces ---------- */

function useTypedOnce(text: string, reduced: boolean) {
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

function useTypedLoop(phrases: string[], reduced: boolean) {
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

const Caret = () => <span aria-hidden className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[0.12em] animate-pulse" style={{ background: GOLD }} />;

function Count({ to, format = (v: number) => v.toLocaleString('en-US'), reduced }: { to: number; format?: (v: number) => string; reduced: boolean }) {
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

function Reveal({ children, delay = 0, reduced, className = '' }: { children: ReactNode; delay?: number; reduced: boolean; className?: string }) {
  if (reduced) return <div className={className}>{children}</div>;
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, margin: '-40px' }} transition={{ duration: 0.6, delay, ease: EASE }}>
      {children}
    </motion.div>
  );
}

const card = 'rounded-2xl border border-white/10 bg-ink-2 p-5';
const h3 = 'text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]';
const p = 'text-[15px] leading-relaxed text-bone/80';

function Table({ head, rows, right = [] }: { head: string[]; rows: (string | number)[][]; right?: number[] }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-ink-2">
      <table className="min-w-full text-sm">
        <thead className="text-[10px] font-semibold tracking-[0.16em] text-smoke">
          <tr className="border-b border-white/10">
            {head.map((h, i) => (
              <th key={h} scope="col" className={`px-3 py-3 ${right.includes(i) ? 'text-right' : 'text-left'}`}>{h.toUpperCase()}</th>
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

const List = ({ items }: { items: ReactNode[] }) => (
  <ul className="space-y-2.5">
    {items.map((x, i) => (
      <li key={i} className="flex gap-3 text-[15px] leading-relaxed text-bone/80">
        <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: GOLD }} />
        <span>{x}</span>
      </li>
    ))}
  </ul>
);

/* ---------- the content ---------- */

const COUNCILS = [
  { id: 'champions', name: 'Council of Champions', seats: 7, color: '#8b1e3f', blurb: 'The elite. Seven boards, the biggest funding, and a direct place in the Champions Trophy 2027.' },
  { id: 'established', name: 'Council of Established', seats: 6, color: '#1f7a4d', blurb: 'Proven boards one step from the top.' },
  { id: 'challengers', name: 'Council of Challengers', seats: 6, color: '#6b3fa0', blurb: 'Boards fighting to move up the ladder.' },
  { id: 'origins', name: 'Council of Origins', seats: 6, color: '#c9a24b', blurb: 'Where every climb can begin.' },
];
/** The monthly funding of each rank, in lakh credits (1 lakh = 100,000): the same table the salary program uses, so the two can never differ. */
const FUNDING: Record<string, number[]> = FUNDING_LAKH;
const FUNDING_MAX = Math.max(...Object.values(FUNDING).flat());
const FEES: (string | number)[][] = [
  ['Club series', '300'], ['Club tournament', '600'], ['T10 series', '600'], ['T10 tournament', '1,200'], ['T20 series', '1,000'], ['T20 tournament', '2,000'],
  ['100-ball series', '1,000'], ['100-ball tournament', '2,000'], ['L4I series', '1,200'], ['Test series', '1,500'], ['Test tournament', '3,000'],
  ['ODI series', '1,800'], ['ODI tournament', '3,000'], ['Franchise league match', '1,000'], ['Champions League', '1,000'],
];
const PACKAGES: (string | number)[][] = [
  [1, '25 lakh', '20', 'ODI 12 · T20 15 · 100 15', '3', '500,000'],
  [2, '20 lakh', '20', 'Test (max 8, two groups) · ODI 10 · T20 12 · 100 12 (one format)', '3', '500,000'],
  [3, '18 lakh', '15', 'ODI 8 · T20 10 · 100 10', '3', '300,000'],
  [4, '15 lakh', '15', 'T20 8 · 100 8', '3', '300,000'],
  [5, '12 lakh', '15', 'T20 8 · 100 8 · T10 12', '3', '100,000'],
  [6, '10 lakh', '15', 'T20 6 · 100 6 · T10 10 · Club 12', '2', '100,000'],
  [7, '5 lakh', '15', 'T10 8 · Club 10', '2', '50,000'],
  [8, '3 lakh', '15', 'T10 4 · Club 6', '1', '50,000'],
  [9, '1 lakh', '15', 'Club 4', '1', '10,000'],
  [10, '50,000', '15', 'Club 4', '0', '10,000'],
];
const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'councils', label: 'Councils' },
  { id: 'moves', label: 'Promotion & relegation' },
  { id: 'score', label: 'The score' },
  { id: 'credits', label: 'Credits' },
  { id: 'umpires', label: 'Umpires' },
  { id: 'leagues', label: 'Leagues & packages' },
  { id: 'rules', label: 'Fair play' },
] as const;
type TabId = (typeof TABS)[number]['id'];

/* ---------- the tabs ---------- */

function Overview({ reduced }: { reduced: boolean }) {
  const stats: { to: number; label: string; format?: (v: number) => string }[] = [
    { to: 25, label: 'boards' },
    { to: 4, label: 'councils' },
    { to: 100000, label: 'credits to start with' },
    { to: 120, label: 'lakh credits of funding a month', format: (v) => String(v) },
  ];
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.08} reduced={reduced} className={card}>
            <p className="font-display text-4xl tracking-wide text-bone sm:text-5xl" style={{ color: GOLD }}><Count to={s.to} format={s.format} reduced={reduced} /></p>
            <p className="mt-1 text-xs tracking-wide text-mist">{s.label}</p>
          </Reveal>
        ))}
      </div>
      <Reveal reduced={reduced}>
        <p className={p}>
          IOCF 2.0 is a fresh start. <b className="text-bone">No old rank, point or result carries over.</b> Every board is placed in one of four councils, earns points from its series and tournaments, and is ranked inside its council every month. The rank decides the monthly funding. Every quarter, one board goes up and one goes down at each border between the councils.
        </p>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>WHAT CHANGES</h3>
          <div className="mt-3">
            <List items={[
              <><b className="text-bone">Four councils</b> of 7, 6, 6 and 6 boards.</>,
              <><b className="text-bone">Monthly rank and funding</b> inside each council.</>,
              <><b className="text-bone">Promotion and relegation</b> every quarter.</>,
              <><b className="text-bone">A new score</b> that rewards whitewashes, beating stronger boards and playing the longer formats.</>,
              <><b className="text-bone">Available and locked credits</b>, with a freeze for boards deep in debt.</>,
              <><b className="text-bone">Umpire duty:</b> every board must keep umpires working.</>,
              <><b className="text-bone">Franchise league packages</b> and the Champions Trophy 2027.</>,
              <>Everything runs on the website. <b className="text-bone">No more spreadsheets.</b></>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>KEY DATES</h3>
          <dl className="mt-3 space-y-4">
            {[
              ['IOCF 2.0 starts', 'The date will be announced.'],
              ['First promotion and relegation', 'April 2027, then every quarter (July, October, January).'],
              ['Champions Trophy 2027', 'September 2027. The seven Champions boards qualify directly.'],
              ['Month 1', 'Every board gets the same salary funding: 480,000 credits.'],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-[10px] font-semibold tracking-[0.22em] text-smoke">{k.toUpperCase()}</dt>
                <dd className="mt-1 text-sm text-bone">{v}</dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </div>
  );
}

function Bars({ values, color, reduced }: { values: number[]; color: string; reduced: boolean }) {
  const max = FUNDING_MAX;
  return (
    <ol className="space-y-1.5">
      {values.map((v, i) => (
        <li key={i} className="flex items-center gap-2 text-xs">
          <span className="w-4 text-right text-smoke">{i + 1}</span>
          <span className="relative h-5 flex-1 overflow-hidden rounded bg-white/5">
            {reduced ? (
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${(v / max) * 100}%`, background: color }} />
            ) : (
              <motion.span className="absolute inset-y-0 left-0 rounded" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${(v / max) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: i * 0.05, ease: EASE }} />
            )}
          </span>
          <span className="w-12 text-right tabular-nums text-bone">{v}</span>
        </li>
      ))}
    </ol>
  );
}

function Councils({ reduced }: { reduced: boolean }) {
  return (
    <div className="space-y-8">
      <p className={p}>
        A board holds a <b className="text-bone">seat</b> in one council. On the start day the administrator seats all 25 boards and gives each a starting rank. After that, results decide. Inside its council a board has a <b className="text-bone">rank</b> every month, and the rank sets its funding.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {COUNCILS.map((c, i) => (
          <Reveal key={c.id} delay={i * 0.08} reduced={reduced} className={card}>
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-display text-2xl tracking-wide text-bone">{c.name.toUpperCase()}</h3>
              <span className="shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-ink" style={{ background: c.color }}>{c.seats} BOARDS</span>
            </div>
            <p className="mt-1 text-sm text-mist">{c.blurb}</p>
            <p className="mb-2 mt-4 text-[10px] font-semibold tracking-[0.22em] text-smoke">MONTHLY FUNDING BY RANK (LAKH CREDITS)</p>
            <Bars values={FUNDING[c.id]} color={c.color} reduced={reduced} />
          </Reveal>
        ))}
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>HOW FUNDING WORKS</h3>
        <div className="mt-3">
          <List items={[
            <>The total is <b className="text-bone">120 lakh credits a month</b> (1 lakh is 100,000).</>,
            <><b className="text-bone">Month 1:</b> every board gets the same, 480,000 credits, whatever its council or starting rank.</>,
            <><b className="text-bone">From month 2</b> the funding follows the board&apos;s rank in its council, as in the bars above.</>,
            <>The tables meet at the borders, so <b className="text-bone">a promotion never cuts a board&apos;s pay and a relegation never raises it.</b></>,
            <>Funding pays player salaries through the monthly salary program. It is separate from a board&apos;s credits.</>,
          ]} />
        </div>
      </Reveal>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>THE COUNCIL OF CHAMPIONS</h3>
        <div className="mt-3">
          <List items={[
            <>The <b className="text-bone">seven Champions boards qualify directly</b> for the Champions Trophy in September 2027. The places are fixed by the last council review before the entry deadline. The other boards qualify some other way.</>,
            <>Champions boards are <b className="text-bone">seeded apart</b> in group draws.</>,
            <>They carry a <b className="text-bone">Champions badge</b>. A place in the council is earned, so a board that is relegated loses these advantages.</>,
          ]} />
        </div>
      </Reveal>
    </div>
  );
}

/** Two boards trading places at a border, in a loop. */
function Swap({ reduced }: { reduced: boolean }) {
  const [swapped, setSwapped] = useState(false);
  useEffect(() => {
    if (reduced) return;
    const id = window.setInterval(() => setSwapped((s) => !s), 2600);
    return () => window.clearInterval(id);
  }, [reduced]);
  const down = <motion.span layout={!reduced} layoutId="down-board" transition={{ duration: 0.9, ease: EASE }} className="block rounded-lg border border-[#e5132b]/60 bg-[#e5132b]/10 px-3 py-2 text-center text-xs font-semibold text-bone">Bottom of the upper council ▼</motion.span>;
  const up = <motion.span layout={!reduced} layoutId="up-board" transition={{ duration: 0.9, ease: EASE }} className="block rounded-lg border border-[#4fae8a]/60 bg-[#4fae8a]/10 px-3 py-2 text-center text-xs font-semibold text-bone">Top of the lower council ▲</motion.span>;
  const slot = (title: string, child: ReactNode) => (
    <div className="rounded-xl border border-white/10 p-3">
      <p className="mb-2 text-center text-[10px] font-semibold tracking-[0.2em] text-smoke">{title}</p>
      <div className="min-h-[2.75rem]">{child}</div>
    </div>
  );
  return (
    <div aria-hidden className="grid gap-3 sm:grid-cols-2">
      {slot('UPPER COUNCIL', swapped ? up : down)}
      {slot('LOWER COUNCIL', swapped ? down : up)}
    </div>
  );
}

function Moves({ reduced }: { reduced: boolean }) {
  return (
    <div className="space-y-8">
      <p className={p}>
        Every quarter, at each of the three borders (Champions↔Established, Established↔Challengers, Challengers↔Origins), <b className="text-bone">the bottom board of the upper council can swap places with the top board of the lower council.</b> The first review is in <b className="text-bone">April 2027</b>. Before it, no board moves.
      </p>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>A SWAP AT ONE BORDER</h3>
        <div className="mt-4"><Swap reduced={reduced} /></div>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>HOW IT IS DECIDED</h3>
          <div className="mt-3">
            <List items={[
              <>A board&apos;s <b className="text-bone">quarter score</b> is its three monthly scores added together. From the second review, 20% of the last quarter is added too.</>,
              <>Inside each council boards are ranked by that score. A tie goes to the head-to-head result, then the total score.</>,
              <>The swap happens <b className="text-bone">only if the lower council&apos;s top board scored more</b> than the upper council&apos;s bottom board. An equal score is not enough.</>,
              <>Both boards need <b className="text-bone">at least 3 completed series</b> in the quarter. Otherwise that border does not move.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>WHAT HAPPENS NEXT</h3>
          <div className="mt-3">
            <List items={[
              <>Council sizes never change: <b className="text-bone">7, 6, 6 and 6</b>. A board moves at most once in a review.</>,
              <>A promoted board enters at the <b className="text-bone">lowest rank</b> of its new council. A relegated board enters at the <b className="text-bone">highest rank</b> of the lower council. After that, its score decides.</>,
              <>The proposal is made in the first days of the month, the administrator approves it by the 5th, and the new seats start on the <b className="text-bone">1st of the next month</b>.</>,
              <>If a board is dismantled, the best board below fills its seat. A new board waits for a free seat.</>,
            ]} />
          </div>
        </Reveal>
      </div>
    </div>
  );
}

function Score({ reduced }: { reduced: boolean }) {
  const [format, setFormat] = useState('T20');
  const [relation, setRelation] = useState<Relation>('same');
  const [won, setWon] = useState('3');
  const [lost, setLost] = useState('0');
  const out = useMemo(() => scoreBothSides({ format, won: Number(won || 0), lost: Number(lost || 0), relation }), [format, relation, won, lost]);
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/[^0-9]/g, '').slice(0, 2));
  const field = 'w-full rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-sm text-bone outline-none focus:border-[#c9a24b]';
  const side = (title: string, s: SeriesScore) => (
    <div className="rounded-xl border border-white/10 p-4">
      <p className="text-[10px] font-semibold tracking-[0.22em] text-smoke">{title}</p>
      {s.ok ? (
        <>
          <motion.p key={s.score} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }} className="mt-1 font-display text-4xl tracking-wide" style={{ color: s.score < 0 ? '#e5132b' : GOLD }}>
            {s.score > 0 ? '+' : ''}{s.score}
          </motion.p>
          <ul className="mt-2 space-y-1 text-xs text-mist">{s.lines.map((l) => <li key={l.why} className="flex justify-between gap-2"><span>{l.why}</span><span>{l.points > 0 ? '+' : ''}{l.points}</span></li>)}</ul>
        </>
      ) : (
        <p className="mt-2 text-xs text-mist">{s.problem}</p>
      )}
    </div>
  );
  return (
    <div className="space-y-8">
      <p className={p}>
        Each month a board earns points from its series, tournaments, awards and activity. For a series: <b className="text-bone">points × the format weight × the opponent factor</b>. Beating a stronger board is worth more, and a longer format counts more.
      </p>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>TRY IT</h3>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block"><span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">FORMAT</span>
            <select className={field} value={format} onChange={(e) => setFormat(e.target.value)}>{FORMAT_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label} (×{FORMAT_WEIGHTS[f.id]})</option>)}</select></label>
          <label className="block lg:col-span-2"><span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">YOUR OPPONENT IS</span>
            <select className={field} value={relation} onChange={(e) => setRelation(e.target.value as Relation)}>{OPPONENT_CHOICES.map((o) => <option key={o.id} value={o.id}>{o.label} (×{OPPONENT_FACTORS[o.id]})</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">YOU WON</span><input className={field} inputMode="numeric" value={won} onChange={digits(setWon)} /></label>
          <label className="block"><span className="mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke">YOU LOST</span><input className={field} inputMode="numeric" value={lost} onChange={digits(setLost)} /></label>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">{side('YOU', out.you)}{side('YOUR OPPONENT', out.opponent)}</div>
        <p className="mt-3 text-[12px] text-smoke">matches won and lost in the series. A series of three or more boards averages the opponent factor.</p>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced}>
          <p className={`${h3} mb-2`}>SERIES POINTS</p>
          <Table head={['Result', 'Points']} right={[1]} rows={[
            ['Series win', '+10'], ['Series drawn (each)', '+5'], ['Each match won', '+1'], ['Close loss (lost by one match, 2+ matches)', '+2'],
            ['Whitewash win (won every match, 2+ matches)', '+5'], ['Dominant win (4+ matches, the loser took one)', '+2'], ['Whitewashed', '−3'], ['Tri or four-board series: winner / runner-up', '+10 / +5'],
          ]} />
        </Reveal>
        <Reveal reduced={reduced} delay={0.1}>
          <p className={`${h3} mb-2`}>FORMAT WEIGHT AND OPPONENT FACTOR</p>
          <Table head={['', 'Multiplier']} right={[1]} rows={[
            ['Test · Limited 4 Innings', '×1.5'], ['ODI', '×1.3'], ['T20 · 100 balls', '×1.0'], ['T10', '×0.8'], ['Club (4 to 9 overs)', '×0.6'],
            ['Opponent in a higher council', '×1.25'], ['Opponent in the same council', '×1.00'], ['Opponent in a lower council', '×0.80'],
          ]} />
        </Reveal>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>TOURNAMENTS</h3>
          <p className="mt-2 text-sm leading-relaxed text-mist">Champions 30 · runners-up 20 · semi-finalist 12 · group stage exit 5, plus 1 for every match won, multiplied by the tournament&apos;s level: world cups and the Champions Trophy ×1.5, the continental cups ×1.0, the Emerging Talents League and Lone Warrior ×0.7.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.08} className={card}>
          <h3 className={h3}>AWARDS</h3>
          <p className="mt-2 text-sm leading-relaxed text-mist">0.5 for every Man of the Match, Best Batsman or Best Bowler won by the board&apos;s players, and 2 for a trophy. At most 10 a month.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.16} className={card}>
          <h3 className={h3}>ACTIVITY</h3>
          <p className="mt-2 text-sm leading-relaxed text-mist">+2 for each completed series a board hosts. A month with fewer than 2 completed series costs 5. Activity stays between −10 and +10.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>ONE LIMIT ON OPPONENTS</h3>
        <p className="mt-2 text-sm leading-relaxed text-mist">A board cannot announce a third series against the same board in one calendar quarter. The site tells it when it can play them again.</p>
      </Reveal>
    </div>
  );
}

function Credits({ reduced }: { reduced: boolean }) {
  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>AVAILABLE CREDITS</h3>
          <p className="mt-2 text-sm leading-relaxed text-mist">Every board starts IOCF 2.0 with <b className="text-bone">up to 100,000 available credits</b>, or what it has if that is less. Available credits are the board&apos;s playing money: series bets, trades, fines and awards.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>LOCKED CREDITS</h3>
          <p className="mt-2 text-sm leading-relaxed text-mist">If a board had more than 100,000 in IOCF 1.0, the extra is <b className="text-bone">locked, not lost</b>. Locked credits can only pay for <b className="text-bone">stadiums</b> and <b className="text-bone">franchise league packages</b>, and only the administrator spends them.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>THE RULES OF CREDITS</h3>
        <div className="mt-3">
          <List items={[
            <><b className="text-bone">Paying a stadium or package:</b> locked credits first, then available credits for any rest. If the available credits cannot cover it, the request is refused.</>,
            <><b className="text-bone">Stadiums</b> cost 30,000 credits and are always Level 3. A board can have 10. The 11th to 15th need the administrator&apos;s explicit approval. A 16th is never allowed.</>,
            <><b className="text-bone">Series bets:</b> the loser pays the winner the bet, and a home win doubles it. A draw changes nothing.</>,
            <><b className="text-bone">Trades:</b> between 1,000 and 200,000 credits, and never more than the buyer has available.</>,
            <><b className="text-bone">Below zero is allowed</b> down to −50,000, so a board can win its way back. At or below −50,000 a board is <b className="text-bone">frozen</b>: no new series, trades, signings or requests, though it can finish its accepted series. It recovers as soon as it is above −50,000.</>,
            <>Joining a series needs enough credits to cover the most the board could lose on its unfinished series.</>,
            <>Every change is recorded automatically. Nothing is entered by hand.</>,
          ]} />
        </div>
      </Reveal>
    </div>
  );
}

function Umpires({ reduced }: { reduced: boolean }) {
  return (
    <div className="space-y-8">
      <p className={p}>
        Matches need umpires, so every board has a duty to supply them. A board may register <b className="text-bone">as many umpires as it likes</b>. Each month <b className="text-bone">at least 2 of them must each host at least one completed match.</b> They are the board&apos;s active umpires.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced}>
          <p className={`${h3} mb-2`}>FEE PER MATCH (CREDITS)</p>
          <Table head={['Match type', 'Fee']} right={[1]} rows={FEES} />
          <p className="mt-2 text-[12px] text-smoke">The fee is paid to the umpire&apos;s board, never more than 10,000 a month per umpire and for at most 2 matches a day.</p>
        </Reveal>
        <div className="space-y-4">
          <Reveal reduced={reduced} delay={0.1} className={card}>
            <h3 className={h3}>IF A BOARD FALLS SHORT</h3>
            <div className="mt-3">
              <List items={[
                <>A fine <b className="text-bone">per missing umpire</b>: 5,000 the first month, 10,000 the second, 15,000 from the third month in a row. One good month resets it.</>,
                <>Three months in a row and the board cannot announce new series until it has 2 active umpires.</>,
                <>An umpire who does not turn up: no fee, and the board pays 10,000 plus twice the match fee. Three no-shows in a quarter suspends the umpire.</>,
                <>The first month has no fines, so boards can get ready.</>,
              ]} />
            </div>
          </Reveal>
          <Reveal reduced={reduced} delay={0.15} className={card}>
            <h3 className={h3}>FAIR PLAY</h3>
            <p className="mt-2 text-sm leading-relaxed text-mist">An umpire never hosts a match involving his own board. A board can only retire an umpire if it keeps at least 2.</p>
          </Reveal>
        </div>
      </div>
    </div>
  );
}

function Leagues({ reduced }: { reduced: boolean }) {
  return (
    <div className="space-y-8">
      <p className={p}>
        A franchise league runs under a <b className="text-bone">package</b>. Each package fixes the number of days, the formats and minimum teams, the contests the organiser must run, and the credits the host board pays. Every team needs its own Level 3 home ground.
      </p>
      <Reveal reduced={reduced}>
        <Table head={['Package', 'Value', 'Days', 'Formats and minimum teams', 'Contests', 'Board pays']} right={[4, 5]} rows={PACKAGES} />
        <p className="mt-2 text-[12px] text-smoke">Contests are chosen from a Fantasy League, a Prediction Contest or a creative idea approved by IOCF, and they must be different. A package cannot be changed or cancelled once approved.</p>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>MAJOR LEAGUE CRICKET 2027 · EMIRATES ELITE LEAGUE 2027</h3>
          <div className="mt-3">
            <List items={[
              <>Hosted by the <b className="text-bone">USA</b> and the <b className="text-bone">UAE</b>. Both run Package 5, in T20.</>,
              <>8 franchises with a squad of 15 each: 120 players.</>,
              <>Each franchise signs a <b className="text-bone">Captain (12,000)</b> and a <b className="text-bone">Marquee Player (5,000)</b> from the host board and a <b className="text-bone">Direct Signing (10,000)</b> from another board, then buys 12 more at the auction with a purse of 70,500.</>,
              <>Credits for every signing and sale go to the <b className="text-bone">player&apos;s board</b>.</>,
              <>The league is 15 days, with three different contests.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>PRIZES (CREDITS)</h3>
          <div className="mt-3">
            <Table head={['Prize', 'Credits']} right={[1]} rows={[
              ['Champions (shared by the squad)', '130,000'], ['Runners-up (shared by the squad)', '80,000'], ['Fair Play (shared by the squad)', '30,000'],
              ['Each contest: winner · runner-up · third', '20,000 · 12,000 · 8,000'], ['Player of the Tournament', '20,000'], ['Best Batsman · Best Bowler', '15,000 each'], ['Emerging Player · Most Sixes', '5,000 each'],
            ]} />
          </div>
          <p className="mt-2 text-[12px] text-smoke">A team prize is divided equally over the squad of 15 (the captain gets any remainder). Every prize goes to the winner&apos;s board. The 100,000 the host board pays is shared out exactly, match by match, as Man of the Match, Best Batsman and Best Bowler credits.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>CHAMPIONS TROPHY 2027 · SEPTEMBER 2027</h3>
        <p className="mt-2 text-sm leading-relaxed text-mist">The seven boards of the Council of Champions qualify directly. The format, teams, host, prizes and the way the other boards qualify will be published here as soon as they are confirmed.</p>
      </Reveal>
    </div>
  );
}

function Rules({ reduced }: { reduced: boolean }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {[
        ['KEEPING BOARDS INFORMED', ['Every board gets notifications: ranks published, fines, umpire warnings in the middle of the month, series invitations, trade offers and a freeze.', 'The administrator can excuse a board whose umpires were not given any matches.']],
        ['APPEALS', ['A board can appeal a fine, a score, a rank or an excused decision within 3 days, once per item, with a short reason.', "The administrator answers in writing and the decision is kept in the board’s history. A fine is corrected with an opposite entry; a score or rank is corrected the next month."]],
        ['SEASONS', ['A season is a calendar year. Nothing resets: every quarter is judged on its own.', 'In January the site publishes a season summary: the council tables, who moved and the top boards.']],
        ['CHANGING THE RULES', ['Rule changes are announced 30 days before they take effect, except urgent fixes.', 'Every action by the administrator is logged with who, when and why.']],
      ].map(([title, items], i) => (
        <Reveal key={title as string} delay={i * 0.08} reduced={reduced} className={card}>
          <h3 className={h3}>{title as string}</h3>
          <div className="mt-3"><List items={items as string[]} /></div>
        </Reveal>
      ))}
    </div>
  );
}

/* ---------- the section ---------- */

export default function Iocf2Coming({ initialTab = 'overview' }: { initialTab?: TabId }) {
  const reduced = useReducedMotionPref();
  const [tab, setTab] = useState<TabId>(initialTab);
  const headline = useTypedOnce('IOCF 2.0 IS COMING', reduced);
  const tagline = useTypedLoop(TAGLINES, reduced);
  const body: Record<TabId, ReactNode> = {
    overview: <Overview reduced={reduced} />,
    councils: <Councils reduced={reduced} />,
    moves: <Moves reduced={reduced} />,
    score: <Score reduced={reduced} />,
    credits: <Credits reduced={reduced} />,
    umpires: <Umpires reduced={reduced} />,
    leagues: <Leagues reduced={reduced} />,
    rules: <Rules reduced={reduced} />,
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
          Everything about IOCF 2.0 is here: the councils, how boards move up and down, how the score works, credits, umpires and the franchise leagues. The start date will be announced.
        </p>
        <span className="mt-5 inline-block rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.2em]" style={{ borderColor: GOLD, color: GOLD }}>START DATE: TO BE ANNOUNCED</span>

        <div role="tablist" aria-label="IOCF 2.0" className="mt-8 flex gap-2 overflow-x-auto pb-2">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" id={`iocf2-tab-${t.id}`} aria-selected={tab === t.id} aria-controls="iocf2-panel" onClick={() => setTab(t.id)}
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

        <p className="mt-8 max-w-3xl text-[12px] leading-relaxed text-smoke">
          These are the rules planned for IOCF 2.0. If anything is refined before the start, IOCF will announce it 30 days before it takes effect.
        </p>
      </div>
    </section>
  );
}
