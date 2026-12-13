import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { FUNDING_LAKH } from '../../data/commandCenter/psp.mjs';
import { EASE } from '../fx';
import ReviewReplay from './ReviewReplay';
import { Count, Example, GOLD, List, Reveal, Steps, Table, card, h3, note, p, small } from './ui';

type R = { reduced: boolean };

export const COUNCILS = [
  { id: 'champions', name: 'Council of Champions', seats: 7, color: '#8b1e3f', blurb: 'The elite: seven boards, the biggest funding, a direct place in the Champions Trophy 2027 and a Champions badge.' },
  { id: 'established', name: 'Council of Established', seats: 6, color: '#1f7a4d', blurb: 'Proven boards one step from the top.' },
  { id: 'challengers', name: 'Council of Challengers', seats: 6, color: '#6b3fa0', blurb: 'Boards fighting to move up the ladder.' },
  { id: 'origins', name: 'Council of Origins', seats: 6, color: '#c9a24b', blurb: 'Where every climb can begin.' },
];
const FUNDING: Record<string, number[]> = FUNDING_LAKH;
const FUNDING_MAX = Math.max(...Object.values(FUNDING).flat());

/* ---------------- start here ---------------- */

export function Overview({ reduced }: R) {
  const stats: { to: number; label: string; format?: (v: number) => string }[] = [
    { to: 25, label: 'boards' },
    { to: 4, label: 'councils' },
    { to: 100000, label: 'credits to start with, at most' },
    { to: 120, label: 'lakh credits of funding a month', format: (v) => String(v) },
  ];
  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map((s, i) => (
          <Reveal key={s.label} delay={i * 0.08} reduced={reduced} className={card}>
            <p className="font-display text-4xl tracking-wide sm:text-5xl" style={{ color: GOLD }}><Count to={s.to} format={s.format} reduced={reduced} /></p>
            <p className="mt-1 text-xs tracking-wide text-mist">{s.label}</p>
          </Reveal>
        ))}
      </div>
      <Reveal reduced={reduced}>
        <p className={p}>
          IOCF 2.0 is a fresh start for the whole federation. <b className="text-bone">No old rank, point or result carries over.</b> Every board is placed in one of four councils, earns points from the series and tournaments it plays, and is ranked inside its council every month. The rank decides the board’s monthly funding. Every quarter, one board goes up and one goes down at each border between the councils. The whole thing runs on the website, with no spreadsheets.
        </p>
      </Reveal>
      <div>
        <p className={`${h3} mb-4`}>IOCF 2.0 IN SIX STEPS</p>
        <Steps reduced={reduced} steps={[
          { title: 'Placed', text: 'On the start day the administrator seats all 25 boards in the four councils and gives each a starting rank.' },
          { title: 'Play', text: 'Boards announce and play series, take part in tournaments, and supply umpires. Players win awards.' },
          { title: 'Scored', text: 'Every month each board earns a score from its series, tournaments, awards and activity.' },
          { title: 'Ranked and funded', text: 'The score suggests the board’s rank inside its council. The administrator publishes the ranks, and the rank sets the monthly funding.' },
          { title: 'Reviewed', text: 'Every quarter the scores of three months decide who moves up and who moves down.' },
          { title: 'Repeat', text: 'Boards that climb earn a bigger place. Boards that slip can climb back. A season is a calendar year.' },
        ]} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>WHAT IS NEW</h3>
          <div className="mt-3">
            <List items={[
              <><b className="text-bone">Four councils</b> of 7, 6, 6 and 6 boards.</>,
              <><b className="text-bone">Monthly rank and funding</b> inside each council.</>,
              <><b className="text-bone">Promotion and relegation</b> every quarter.</>,
              <><b className="text-bone">A new score</b> that rewards whitewashes, beating stronger boards and the longer formats.</>,
              <><b className="text-bone">Available and locked credits</b>, with a freeze for boards deep in debt.</>,
              <><b className="text-bone">Umpire duty</b> for every board.</>,
              <><b className="text-bone">Franchise league packages</b> and the Champions Trophy 2027.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>KEY DATES</h3>
          <dl className="mt-3 space-y-4">
            {[
              ['IOCF 2.0 starts', 'The date will be announced.'],
              ['Month 1', 'Every board gets the same salary funding: 480,000 credits.'],
              ['First promotion and relegation', 'April 2027, then every quarter (July, October, January).'],
              ['Champions Trophy 2027', 'September 2027. The seven Champions boards qualify directly.'],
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

export function HowItWorks({ reduced }: R) {
  return (
    <div className="space-y-10">
      <div>
        <p className={`${h3} mb-2`}>A MONTH</p>
        <p className={`${small} mb-4`}>From the second month, every month follows the same rhythm.</p>
        <Steps reduced={reduced} steps={[
          { tag: 'the 1st', title: 'Scores are frozen and ranks are published', text: 'The previous month’s scores are worked out and frozen. The system suggests each board’s rank inside its council; the administrator can change a rank (with a written reason), then publishes them. The monthly funding of every board is announced.' },
          { tag: 'the 2nd and 3rd', title: 'Chairmen choose players', text: 'Each chairman chooses the players who receive salaries, in the six categories, and sends the request to IOCF. The salaries are calculated automatically.' },
          { tag: 'the 4th and 5th', title: 'IOCF verifies', text: 'The administrator checks each request and approves or declines it. A declined request is corrected and sent again; the earlier version is kept.' },
          { tag: 'all month', title: 'Play', text: 'Series, tournaments and league matches are played, results are recorded, and awards are given. A series counts in the month of its last match.' },
        ]} />
        <p className={note}>A published rank never changes. If a result is corrected later, the correction is applied to the next month’s score.</p>
      </div>
      <div>
        <p className={`${h3} mb-2`}>A QUARTER</p>
        <p className={`${small} mb-4`}>Every three months the scores decide who moves between councils.</p>
        <Steps reduced={reduced} steps={[
          { tag: 'months 1 to 3', title: 'Three months of scores', text: 'For example January, February and March.' },
          { tag: 'first days of the next month', title: 'The review is prepared', text: 'The three monthly scores are added into each board’s quarter score, and the system proposes who moves.' },
          { tag: 'by the 5th', title: 'The administrator approves', text: 'Only the administrator can approve and apply the moves. Every step is logged.' },
          { tag: 'the 1st of the month after', title: 'New seats start', text: 'In the example, the review is in April and the new seats start on 1 May. April’s funding is still paid under the old councils.' },
        ]} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>A YEAR</h3>
          <p className={`${small} mt-2`}>A season is a calendar year. Nothing resets: every quarter is judged on its own. In January the site publishes a season summary with the council tables and who moved.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>THE FIRST MONTH</h3>
          <p className={`${small} mt-2`}>Month 1 is special. Every board receives the same funding (480,000 credits) whatever its starting rank, and its results already count towards the first ranks. Umpire fines do not start until month 2.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>A CHAIRMAN’S CHECKLIST FOR THE START</h3>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-mist">
          <li>Check your board’s council and starting rank.</li>
          <li>Register your umpires <b className="text-bone">before the start</b>. At least 2 must host a match every month.</li>
          <li>Plan at least <b className="text-bone">2 completed series</b> a month, and at least 3 a quarter to be able to move.</li>
          <li>Remember the limit: no third series against the same board in one quarter.</li>
          <li>Send your salary request on the 2nd or 3rd of the month.</li>
          <li>Keep an eye on your credits: below −50,000 a board is frozen.</li>
        </ol>
      </Reveal>
    </div>
  );
}

/* ---------------- councils ---------------- */

function Bars({ values, color, reduced }: { values: number[]; color: string; reduced: boolean }) {
  return (
    <ol className="space-y-1.5">
      {values.map((v, i) => (
        <li key={i} className="flex items-center gap-2 text-xs">
          <span className="w-4 text-right text-smoke">{i + 1}</span>
          <span className="relative h-5 flex-1 overflow-hidden rounded bg-white/5">
            {reduced ? (
              <span className="absolute inset-y-0 left-0 rounded" style={{ width: `${(v / FUNDING_MAX) * 100}%`, background: color }} />
            ) : (
              <motion.span className="absolute inset-y-0 left-0 rounded" style={{ background: color }} initial={{ width: 0 }} whileInView={{ width: `${(v / FUNDING_MAX) * 100}%` }} viewport={{ once: true }} transition={{ duration: 0.9, delay: i * 0.05, ease: EASE }} />
            )}
          </span>
          <span className="w-12 text-right tabular-nums text-bone">{v}</span>
        </li>
      ))}
    </ol>
  );
}

export function Councils({ reduced }: R) {
  return (
    <div className="space-y-8">
      <p className={p}>
        A board holds a <b className="text-bone">seat</b> in one council. Inside its council it has a <b className="text-bone">rank</b> every month, and the rank sets its funding. On the start day the administrator seats all 25 boards and gives each a starting rank. After that, results decide who stays, who climbs and who slips.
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
        <h3 className={h3}>THE COUNCIL OF CHAMPIONS</h3>
        <div className="mt-3">
          <List items={[
            <>The <b className="text-bone">seven Champions boards qualify directly</b> for the Champions Trophy in September 2027. The places are fixed by the last council review the administrator approved before the entry deadline. The other boards qualify some other way.</>,
            <>Champions boards are <b className="text-bone">seeded apart</b> in group draws.</>,
            <>They carry a <b className="text-bone">Champions badge</b> and a featured place on the website.</>,
            <>These advantages belong to the seat. A board that is relegated loses them, and a board that is promoted gains them.</>,
          ]} />
        </div>
      </Reveal>
    </div>
  );
}

/* ---------------- funding and salaries ---------------- */

export function Funding({ reduced }: R) {
  const cats: [string, string, string][] = [
    ['Special Contract', '1', 'The board’s top earner. Also receives the rounding balance, so the whole allocation is used.'],
    ['Elite', '2', ''],
    ['International', '4', ''],
    ['Professional', '4', ''],
    ['Developing', '8', ''],
    ['Emerging', 'the rest', ''],
  ];
  return (
    <div className="space-y-8">
      <p className={p}>
        The federation funds every board each month: <b className="text-bone">120 lakh credits in total</b> (1 lakh is 100,000). The board’s rank decides its share, and the board shares it out as <b className="text-bone">player salaries</b>.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced}>
          <p className={`${h3} mb-2`}>HOW MUCH A RANK RECEIVES (LAKH CREDITS)</p>
          <Table head={['Rank', 'Champions', 'Established', 'Challengers', 'Origins']} right={[1, 2, 3, 4]} rows={Array.from({ length: 7 }, (_, i) => [i + 1, ...(['champions', 'established', 'challengers', 'origins'] as const).map((c) => (FUNDING[c][i] ?? '–'))])} caption="Monthly funding by council and rank" />
          <p className={note}>Month 1 is different: every board receives 480,000 credits, whatever its rank.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>WHY THE TABLES MEET</h3>
          <p className={`${small} mt-2`}>The worst rank of a council earns at least as much as the best rank of the council below. So <b className="text-bone">a promotion never cuts a board’s pay and a relegation never raises it.</b></p>
          <Table head={['Move', 'Before', 'After']} right={[1, 2]} rows={[
            ['Established 1st → Champions 7th', '6', '6'],
            ['Challengers 1st → Established 6th', '3.4', '3.5'],
            ['Origins 1st → Challengers 6th', '2.2', '2.4'],
          ]} caption="Pay after a promotion" />
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>HOW A BOARD SHARES ITS FUNDING</h3>
        <p className={`${small} mt-2`}>The chairman puts players into six categories, in this order of priority:</p>
        <div className="mt-3">
          <Table head={['Category', 'Players', 'Note']} rows={cats} />
        </div>
        <div className="mt-4">
          <List items={[
            <>IOCF sets what share of the allocation each category receives (the shares always add up to 100%). The players in a category share its part <b className="text-bone">equally</b>, in multiples of 100 credits.</>,
            <>Whatever is left after rounding, or the part of a category with no players, goes to the Special Contract player, so the <b className="text-bone">whole allocation is always used</b>.</>,
            <>The chairman sends the request on the 2nd or 3rd; the administrator verifies it on the 4th or 5th. A late request is flagged but kept.</>,
            <>A player belongs to the board he is on when requests close on the 3rd. A trade or release after that takes effect next month.</>,
            <>Salaries are <b className="text-bone">recognition</b>: they appear on the player’s profile and in monthly and yearly top-earner lists. They are a separate pool from a board’s credits and cannot be spent.</>,
          ]} />
        </div>
      </Reveal>
      <Example reduced={reduced} title="splitting an allocation (illustration only)">
        <p>Suppose IOCF gave the Elite category 20% and a board’s allocation is 1,200,000 credits. The part for Elite is 240,000, and its two players receive 120,000 each. The real percentages are set by IOCF.</p>
      </Example>
    </div>
  );
}

/* ---------------- promotion and relegation ---------------- */

/** Two boards trading places at a border, in a loop. */
function Swap({ reduced }: R) {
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

export function Moves({ reduced }: R) {
  const council = (name: string, rows: [string, number][]) => ({ name, rows });
  const ex = [
    council('Champions', [['A', 310], ['B', 280], ['C', 255], ['D', 230], ['E', 205], ['F', 170], ['G', 120]]),
    council('Established', [['H', 190], ['I', 160], ['J', 140], ['K', 120], ['L', 95], ['M', 60]]),
    council('Challengers', [['N', 150], ['O', 130], ['P', 110], ['Q', 90], ['R', 70], ['S', 40]]),
    council('Origins', [['T', 120], ['U', 100], ['V', 85], ['W', 70], ['X', 50], ['Y', 20]]),
  ];
  return (
    <div className="space-y-8">
      <p className={p}>
        Every quarter, at each of the three borders (Champions↔Established, Established↔Challengers, Challengers↔Origins), <b className="text-bone">the bottom board of the upper council can swap places with the top board of the lower council.</b> The first review is in <b className="text-bone">April 2027</b>. Until then no board moves.
      </p>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>A SWAP AT ONE BORDER</h3>
        <div className="mt-4"><Swap reduced={reduced} /></div>
      </Reveal>
      <Reveal reduced={reduced}><ReviewReplay reduced={reduced} /></Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>HOW IT IS DECIDED</h3>
          <div className="mt-3">
            <List items={[
              <>A board’s <b className="text-bone">quarter score</b> is its three monthly scores added together. From the second review, 20% of the previous quarter is added too.</>,
              <>Inside each council, boards are ranked by that score. A tie goes to the head-to-head result, then to the total score.</>,
              <>The swap happens <b className="text-bone">only if the lower council’s top board scored more</b> than the upper council’s bottom board. An equal score is not enough.</>,
              <>Both boards need <b className="text-bone">at least 3 completed series</b> in the quarter. Otherwise that border does not move.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>WHAT HAPPENS NEXT</h3>
          <div className="mt-3">
            <List items={[
              <>Council sizes never change: <b className="text-bone">7, 6, 6 and 6</b>. A board moves at most once in a review.</>,
              <>A promoted board enters at the <b className="text-bone">lowest rank</b> of its new council. A relegated board enters at the <b className="text-bone">highest rank</b> of the lower council. After that its score decides.</>,
              <>The administrator approves by the 5th, and the new seats start on the <b className="text-bone">1st of the next month</b>.</>,
              <>If a board is dismantled, the best board below fills its seat. A new board waits for a free seat.</>,
            ]} />
          </div>
        </Reveal>
      </div>
      <div>
        <p className={`${h3} mb-3`}>WORKED EXAMPLE · A FULL REVIEW</p>
        <p className={`${small} mb-3`}>Quarter scores (invented numbers) with the boards at each border in bold. Every board has completed at least 3 series.</p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ex.map((c, ci) => (
            <Reveal key={c.name} reduced={reduced} delay={ci * 0.06} className={card}>
              <p className="text-[10px] font-semibold tracking-[0.22em] text-smoke">{c.name.toUpperCase()}</p>
              <ol className="mt-2 space-y-1 text-sm">
                {c.rows.map(([b, s], i) => {
                  const edge = (ci > 0 && i === 0) || (ci < 3 && i === c.rows.length - 1);
                  return <li key={b} className={`flex justify-between ${edge ? 'font-semibold text-bone' : 'text-mist'}`}><span>{i + 1}. Board {b}</span><span>{s}</span></li>;
                })}
              </ol>
            </Reveal>
          ))}
        </div>
        <Reveal reduced={reduced} className="mt-4">
          <Table head={['Border', 'Goes down', 'Goes up', 'Why']} rows={[
            ['Champions ↔ Established', 'G (120)', 'H (190)', 'H scored more than G'],
            ['Established ↔ Challengers', 'M (60)', 'N (150)', 'N scored more than M'],
            ['Challengers ↔ Origins', 'S (40)', 'T (120)', 'T scored more than S'],
          ]} caption="The three swaps of the example" />
          <p className={note}>After the review Champions is A to F plus H (at rank 7). Established is G (rank 1), I, J, K, L and N (rank 6). Challengers is M (rank 1), O, P, Q, R and T (rank 6). Origins is S (rank 1) and U to Y.</p>
        </Reveal>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <Example reduced={reduced} title="the guard">
            <p>Suppose the Champions’ bottom board scored 200 and the Established’s top board scored 150. The lower board did not score more, so <b className="text-bone">nobody moves at that border</b> that quarter.</p>
          </Example>
          <Example reduced={reduced} title="too few series">
            <p>If the board that would go up completed only 2 series in the quarter, the border is skipped, even if its score was high.</p>
          </Example>
        </div>
      </div>
    </div>
  );
}
