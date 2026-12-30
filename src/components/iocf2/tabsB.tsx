import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { FORMAT_CHOICES, FORMAT_WEIGHTS, OPPONENT_CHOICES, OPPONENT_FACTORS, scoreBothSides, type Relation, type SeriesScore } from '../../data/scoring.mjs';
import { Example, GOLD, List, Reveal, SplitBar, Steps, Table, card, h3, note, p, small } from './ui';

type R = { reduced: boolean };

/* ---------------- the score ---------------- */

export function Score({ reduced }: R) {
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
        Every month each board earns points from its <b className="text-bone">series</b>, <b className="text-bone">tournaments</b>, <b className="text-bone">awards</b> and <b className="text-bone">activity</b>. For a series the points are multiplied by the <b className="text-bone">format weight</b> and by the <b className="text-bone">opponent factor</b>: beating a stronger board is worth more, and a longer format counts more.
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
        <p className="mt-3 text-[12px] text-smoke">The numbers are matches won and lost in the series. A series of three or more boards averages the opponent factor.</p>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced}>
          <p className={`${h3} mb-2`}>SERIES POINTS</p>
          <Table head={['Result', 'Points']} right={[1]} caption="Series points" rows={[
            ['Series win', '+10'], ['Series drawn (each board)', '+5'], ['Every match won', '+1'], ['Close loss (lost by one match, series of 2 or more)', '+2'],
            ['Whitewash win (won every match, series of 2 or more)', '+5'], ['Dominant win (series of 4 or more, the loser won only one)', '+2'], ['Whitewashed (lost every match, series of 2 or more)', '−3'], ['Series of three or more boards: winner / runner-up', '+10 / +5'],
          ]} />
          <p className={note}>A one-match series has no whitewash and no close-loss points. If match results are not recorded, only the series result counts.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1}>
          <p className={`${h3} mb-2`}>FORMAT WEIGHT AND OPPONENT FACTOR</p>
          <Table head={['', 'Multiplier']} right={[1]} caption="Multipliers" rows={[
            ['Test · Limited 4 Innings', '×1.5'], ['ODI', '×1.3'], ['T20 · 100 balls', '×1.0'], ['T10', '×0.8'], ['Club (4 to 9 overs)', '×0.6'],
            ['Opponent in a higher council', '×1.25'], ['Opponent in the same council', '×1.00'], ['Opponent in a lower council', '×0.80'],
          ]} />
          <p className={note}>Positive points are multiplied by the factor. Negative points are divided by it, so losing to a weaker board costs more than losing to a stronger one.</p>
        </Reveal>
      </div>
      <div>
        <p className={`${h3} mb-3`}>WORKED EXAMPLES</p>
        <Reveal reduced={reduced}>
          <Table head={['Series', 'The working', 'Points']} right={[2]} caption="Worked examples" rows={[
            ['Established board beats a Champions board 3-0 (T20)', '(10 + 3 + 5) × 1.0 × 1.25', '+22.5'],
            ['The Champions board in that series', '−3 ÷ 0.8', '−3.75'],
            ['Equals, T20, 2-1: the winner', '10 + 2', '+12'],
            ['Equals, T20, 2-1: the loser', '1 match + 2 close-loss', '+3'],
            ['Equals, ODI, 2-0: the winner', '(10 + 2 + 5) × 1.3', '+22.1'],
            ['Equals, ODI, 2-0: the loser', '−3 × 1.3', '−3.9'],
            ['T20, 1-1 draw: each board', '5 + 1', '+6'],
            ['A one-match series: the winner', '10 + 1', '+11'],
            ['T10, 4-1 win over a higher council', '(10 + 4 + 2) × 0.8 × 1.25', '+16'],
            ['Three-board series: the winner (3 matches won, one rival in a lower council)', '(10 + 3) × 0.9', '+11.7'],
          ]} />
        </Reveal>
        <div className="mt-4">
          <Example reduced={reduced} title="one board’s month">
            <p>An Established board in a month: beats a Champions board 3-0 in T20 <b className="text-bone">+22.5</b>, beats an Established board 2-1 in ODI <b className="text-bone">+15.6</b>, loses 1-2 to an Origins board in T20 <b className="text-bone">+2.4</b>, draws 1-1 with a Challengers board in T10 <b className="text-bone">+3.84</b>. It hosted two of the series <b className="text-bone">+4</b>, and its players won four match awards <b className="text-bone">+2</b>.</p>
            <p>Month score: 22.5 + 15.6 + 2.4 + 3.84 + 4 + 2 = <b style={{ color: GOLD }}>50.34</b>.</p>
          </Example>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>TOURNAMENTS</h3>
          <p className={`${small} mt-2`}>A board’s finish: champions 30 · runners-up 20 · semi-finalist 12 · group stage 5. Add 1 for every match won, then multiply by the tournament’s level.</p>
          <ul className="mt-3 space-y-1 text-sm text-mist">
            <li><b className="text-bone">×1.5:</b> T20 World Cup, ODI World Cup, World Test Championship, Champions Trophy</li>
            <li><b className="text-bone">×1.0:</b> Euro Cup, Oceania Cup, Asia Cup, Associate Nations Cup, Women’s Global League, Origins Championship</li>
            <li><b className="text-bone">×0.7:</b> Emerging Talents League, Lone Warrior</li>
          </ul>
          <p className={note}>The points count in the month of the final.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.08} className={card}>
          <h3 className={h3}>AWARDS</h3>
          <p className={`${small} mt-2`}>0.5 for every Man of the Match, Best Batsman or Best Bowler won by one of the board’s players, and 2 for a trophy. At most 10 points a month.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.16} className={card}>
          <h3 className={h3}>ACTIVITY</h3>
          <p className={`${small} mt-2`}>+2 for every completed series the board hosts. A month with fewer than 2 completed series costs 5. Activity always stays between −10 and +10.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>THE SMALL PRINT OF SCORING</h3>
        <div className="mt-3">
          <List items={[
            <>A series counts in the month its <b className="text-bone">last match</b> is played. Nothing before the start date counts.</>,
            <>A forfeited or abandoned series counts for nobody.</>,
            <><b className="text-bone">Month score</b> = series + tournaments + awards + activity. <b className="text-bone">Quarter score</b> = the three months added (and from the second review, 20% of the last quarter).</>,
            <>You cannot announce a <b className="text-bone">third series against the same board in one calendar quarter</b>. The site says: “You have already played against [Board] twice this quarter”, and tells you when you can play them again.</>,
            <>Every board can see how its own score was made, series by series.</>,
          ]} />
        </div>
      </Reveal>
    </div>
  );
}

/* ---------------- credits ---------------- */

export function Credits({ reduced }: R) {
  const ex: [string, number, number][] = [
    ['A board with 250,000 credits', 100000, 150000],
    ['A board with 103,000 credits', 100000, 3000],
    ['A board with exactly 100,000', 100000, 0],
    ['A board with 62,000 credits', 62000, 0],
  ];
  const fmt = (n: number) => n.toLocaleString('en-US');
  return (
    <div className="space-y-8">
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>AVAILABLE CREDITS</h3>
          <p className={`${small} mt-2`}>Every board starts IOCF 2.0 with <b className="text-bone">up to 100,000 available credits</b>, or what it has if that is less. Available credits are the board’s playing money: series bets, trades, fines and awards.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>LOCKED CREDITS</h3>
          <p className={`${small} mt-2`}>If a board had more than 100,000 in IOCF 1.0, the extra is <b className="text-bone">locked, not lost</b>. Locked credits can only pay for <b className="text-bone">stadiums</b> and <b className="text-bone">franchise league packages</b>, and only the administrator spends them.</p>
        </Reveal>
      </div>
      <div>
        <p className={`${h3} mb-3`}>THE OPENING SPLIT</p>
        <div className="grid gap-4 md:grid-cols-2">
          {ex.map(([label, a, b], i) => (
            <Reveal key={label} delay={i * 0.06} reduced={reduced} className={card}>
              <p className="mb-3 text-sm font-semibold text-bone">{label}</p>
              <SplitBar a={a} b={b} labelA={`${fmt(a)} available`} labelB={b ? `${fmt(b)} locked` : 'nothing locked'} reduced={reduced} />
            </Reveal>
          ))}
        </div>
        <p className={note}>A board that finishes IOCF 1.0 below zero starts 2.0 with that negative amount, and nothing is locked.</p>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>PAYING FOR A STADIUM OR A PACKAGE</h3>
        <div className="mt-3">
          <List items={[
            <><b className="text-bone">Locked credits are used first</b>, then available credits for any rest. The request is refused if the available credits cannot cover the rest.</>,
            <>A stadium costs <b className="text-bone">30,000 credits</b> and is always Level 3. A board can have <b className="text-bone">10</b>. The 11th to 15th need the administrator’s explicit approval. A 16th is never allowed.</>,
            <>A package deduction is taken when the administrator approves it, and it cannot be changed or cancelled afterwards.</>,
          ]} />
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <Example reduced={reduced} title="locked first"><p>A board with 3,000 locked and 100,000 available builds a stadium: <b className="text-bone">3,000 from locked and 27,000 from available</b>. It is left with 0 locked and 73,000 available.</p></Example>
          <Example reduced={reduced} title="all locked"><p>A board with 22,000,000 locked pays the whole 30,000 from locked credits. Its available credits do not change.</p></Example>
          <Example reduced={reduced} title="refused"><p>A board with 20,000 locked and 5,000 available needs 10,000 more after the locked credits, but has only 5,000. The request is refused.</p></Example>
        </div>
      </Reveal>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>SERIES BETS</h3>
          <p className={`${small} mt-2 mb-3`}>The loser pays the winner the bet, and <b className="text-bone">a home win doubles it</b>. A draw changes nothing. With several boards, every loser pays the winner.</p>
          <Table head={['Bet 5,000', 'Winner', 'Loser']} right={[1, 2]} caption="Series bet example" rows={[['The host wins', '+10,000', '−10,000'], ['The away board wins', '+5,000', '−5,000'], ['Drawn', '0', '0']]} />
          <p className={note}>So a host can lose the bet, and an away board twice the bet.</p>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>TRADES</h3>
          <p className={`${small} mt-2`}>A trade is between 1,000 and 200,000 credits, and never more than the buyer has available. A frozen board cannot trade.</p>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>BELOW ZERO: THE FREEZE</h3>
        <p className={`${small} mt-2`}>A board can go below zero and keep playing, so it can win its way back. But there is a limit.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {[
            ['Above 0', 'Normal. Everything is allowed.', '#4fae8a'],
            ['0 down to −49,999', 'In debt, but free to play.', '#d99a2b'],
            ['−50,000 or lower', 'Frozen: no new series, trades, signings or requests. The board can finish its accepted series, and is freed as soon as it is above −50,000.', '#e5132b'],
          ].map(([t, d, c]) => (
            <div key={t} className="rounded-xl border p-3" style={{ borderColor: `${c}88`, background: `${c}14` }}>
              <p className="text-sm font-semibold text-bone">{t}</p>
              <p className="mt-1 text-xs leading-relaxed text-mist">{d}</p>
            </div>
          ))}
        </div>
        <p className={note}>To join a series, a board needs enough credits to cover the most it could lose on its unfinished series. Every credit change is recorded automatically with its reason.</p>
      </Reveal>
    </div>
  );
}

/* ---------------- umpires ---------------- */

const FEES: (string | number)[][] = [
  ['Club series', '300'], ['Club tournament', '600'], ['T10 series', '600'], ['T10 tournament', '1,200'], ['T20 series', '1,000'], ['T20 tournament', '2,000'],
  ['100-ball series', '1,000'], ['100-ball tournament', '2,000'], ['L4I series', '1,200'], ['Test series', '1,500'], ['Test tournament', '3,000'],
  ['ODI series', '1,800'], ['ODI tournament', '3,000'], ['Franchise league match', '1,000'], ['Champions League', '1,000'],
];

const POINTS: (string | number)[][] = [
  ['Club series or tournament', '20'], ['T10 series or tournament', '40'], ['T20 or 100-ball series or tournament', '60'], ['Limited 4 Innings series', '60'],
  ['Test series or tournament', '80'], ['ODI series or tournament', '100'], ['Franchise league match · Champions League', '60'],
];

export function Umpires({ reduced }: R) {
  return (
    <div className="space-y-8">
      <p className={p}>
        Every match needs an umpire, so every board has a duty to supply them. A board may register <b className="text-bone">as many umpires as it likes</b>. Each month <b className="text-bone">at least 2 of them must each host at least one completed match.</b> These are the board’s <b className="text-bone">active umpires</b>.
      </p>
      <Steps reduced={reduced} steps={[
        { title: 'Register umpires', text: 'Before the start, every board registers its umpires. A board can only retire an umpire if it still keeps at least 2.' },
        { title: 'The host board picks, the administrator records', text: 'When a board announces a series it chooses an umpire for every match, a different one each time, and never an umpire of a board in the series. The same host board can use the same umpire only once a calendar month. The administrator still records who actually hosted each match.' },
        { title: 'The fee goes to the board', text: 'When the match is completed, the fee is credited to the umpire’s board. The umpire’s page shows what he earned for his board.' },
        { title: 'The month is checked', text: 'On the 1st, boards that did not have 2 active umpires in the month just ended are fined. The first month has no fines.' },
      ]} />
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>POINTS AND THE UMPIRE RANKING</h3>
          <p className={`${small} mt-2 mb-3`}>Every match an umpire hosts earns him points by format, and <b className="text-bone">the umpire ranking is ordered by points</b>. Everyone starts at zero.</p>
          <Table head={['Match', 'Points']} right={[1]} rows={POINTS} caption="Umpire points per match" />
          <p className={note}>There is no monthly limit on points; only the rule that at most 2 matches a day count. Umpires with equal points are ordered by the number of matches hosted. The ranking can be seen for the whole season and by month.</p>
        </Reveal>
        <Example reduced={reduced} title="an umpire’s month">
          <p>An umpire hosts four T20 series matches and one Test match. He earns 4 × 60 + 80 = <b className="text-bone">320 points</b>, and his board earns 4 × 1,000 + 1,500 = <b className="text-bone">5,500 credits</b>.</p>
          <p>If he hosts 14 T20 matches on different days in the month, he earns 840 points and his board earns 14,000 credits. There is no monthly limit.</p>
        </Example>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced}>
          <p className={`${h3} mb-2`}>FEE PER MATCH (CREDITS)</p>
          <Table head={['Match type', 'Fee']} right={[1]} rows={FEES} caption="Umpire fees" />
          <p className={note}>There is no monthly limit on what an umpire’s board earns from him. At most 2 matches a day are paid; a third match on the same day is still hosted and still counts towards the monthly duty, but earns no fee and no points.</p>
        </Reveal>
        <div className="space-y-4">
          <Reveal reduced={reduced} delay={0.1} className={card}>
            <h3 className={h3}>IF A BOARD FALLS SHORT</h3>
            <div className="mt-3">
              <List items={[
                <>A fine <b className="text-bone">per missing umpire</b>: 5,000 the first month, 10,000 the second, 15,000 from the third month in a row. One good month resets it.</>,
                <>Three months in a row, and the board cannot announce new series until it has 2 active umpires.</>,
                <>An umpire who does not turn up earns no fee, and the board pays 10,000 plus twice the match fee. Three no-shows in a quarter suspends the umpire.</>,
              ]} />
            </div>
          </Reveal>
          <Example reduced={reduced} title="a board with no active umpires">
            <p>Missing both umpires, a board pays <b className="text-bone">10,000</b> in the first month, <b className="text-bone">20,000</b> in the second and <b className="text-bone">30,000</b> from the third month on. A board with one active umpire is one short and pays half of that.</p>
          </Example>
        </div>
      </div>
    </div>
  );
}

/* ---------------- leagues ---------------- */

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

export function Leagues({ reduced }: R) {
  return (
    <div className="space-y-8">
      <p className={p}>
        A franchise league runs under a <b className="text-bone">package</b>. Each package fixes the number of days, the formats and minimum teams, the contests the organiser must run, and the credits the host board pays. <b className="text-bone">Every team needs its own Level 3 home ground.</b>
      </p>
      <Reveal reduced={reduced}>
        <Table head={['Package', 'Value', 'Days', 'Formats and minimum teams', 'Contests', 'Board pays']} right={[4, 5]} rows={PACKAGES} caption="The ten franchise league packages" />
        <p className={note}>Contests come from a Fantasy League, a Prediction Contest or a creative idea approved by IOCF, and they must be different. Only the host boards of MLC 2027 and EEL 2027 choose a package, and it cannot be changed or cancelled once approved.</p>
      </Reveal>
      <div>
        <p className={`${h3} mb-4`}>HOW A LEAGUE IS BUILT</p>
        <Steps reduced={reduced} steps={[
          { title: 'The package is approved', text: 'The host board chooses its package and the administrator approves it. The board’s deduction is taken then (locked credits first).' },
          { title: 'The teams are set up', text: 'The host fills in each team: name, logo, Captain, Marquee Player and a Level 3 home ground of its own.' },
          { title: 'Signings, then the auction', text: 'Each franchise signs three players before the auction, then buys 12 more within its purse. The host board’s administrator records every signing and sale.' },
          { title: 'The fixture is published', text: 'After the auction the host publishes every match with its exact date, covering exactly the number of days in the package.' },
          { title: 'The league is played', text: 'The administrator starts the league only when everything above is complete. The three contests are held during the league.' },
          { title: 'Prizes are paid', text: 'Once the results are recorded, the prizes are credited to the winners’ boards.' },
        ]} />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>MLC 2027 · EMIRATES ELITE LEAGUE 2027</h3>
          <div className="mt-3">
            <List items={[
              <>Hosted by the <b className="text-bone">USA</b> and the <b className="text-bone">UAE</b>. Both run Package 5, in T20, over 15 days.</>,
              <>8 franchises with a squad of 15 to 18 each (the team’s wish): 120 to 144 players.</>,
              <>Each franchise signs a <b className="text-bone">Captain (12,000)</b> and a <b className="text-bone">Marquee Player (5,000)</b> from the host board and a <b className="text-bone">Direct Signing (10,000)</b> from another board. Then it buys 12 more at the auction with a purse of 70,500, within a total of 97,500.</>,
              <>Credits for every signing and sale go to the <b className="text-bone">player’s board</b>.</>,
              <>The package is worth 12 lakh in total: 780,000 for signings and the auction, 300,000 for awards and 120,000 for the three contests.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>PRIZES (CREDITS)</h3>
          <div className="mt-3">
            <Table head={['Prize', 'Credits']} right={[1]} caption="Prizes" rows={[
              ['Champions (shared by the squad)', '130,000'], ['Runners-up (shared by the squad)', '80,000'], ['Fair Play (shared by the squad)', '30,000'],
              ['Each contest: winner · runner-up · third', '20,000 · 12,000 · 8,000'], ['Player of the Tournament', '20,000'], ['Best Batsman · Best Bowler', '15,000 each'], ['Emerging Player · Most Sixes', '5,000 each'],
            ]} />
          </div>
          <p className={note}>Every prize goes to the winner’s board, with the winning player’s name on the entry.</p>
        </Reveal>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Example reduced={reduced} title="a team prize">
          <p>The Champions prize of 130,000 is shared equally by <b className="text-bone">all the players in the team</b>, and the captain gets any remainder. For a squad of 15 that is <b className="text-bone">8,666 each, and 8,676 for the captain</b>; for 18 players it is 7,222 each, and 7,226 for the captain. Each player’s share goes to his own board.</p>
        </Example>
        <Example reduced={reduced} title="the match award fund">
          <p>The host board’s 100,000 is shared out exactly over the fixture. With 40 matches that is 2,500 a match; with 30 matches it is 3,300 for the first 20 and 3,400 for the last 10. Each match splits 50% to Man of the Match and 25% each to Best Batsman and Best Bowler, credited to the winners’ boards. A match with no result moves its share to the final.</p>
        </Example>
      </div>
    </div>
  );
}

/* ---------------- champions trophy ---------------- */

export function Trophy({ reduced }: R) {
  return (
    <div className="space-y-8">
      <p className={p}>
        The <b className="text-bone">Champions Trophy 2027</b> is played in <b className="text-bone">September 2027</b>. It is the first tournament where a council seat brings a direct reward.
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        <Reveal reduced={reduced} className={card}>
          <h3 className={h3}>WHO QUALIFIES</h3>
          <div className="mt-3">
            <List items={[
              <>The <b className="text-bone">seven boards of the Council of Champions qualify directly</b>.</>,
              <>The places are fixed by the <b className="text-bone">last council review the administrator approved before the entry deadline</b>. If the newest review is not approved by then, the one before it stands. So a board’s seat at that review is what counts.</>,
              <>The other boards qualify some other way, which will be published with the tournament’s details.</>,
              <>If a Champions board cannot take part, its place goes to the best board from the qualifier.</>,
            ]} />
          </div>
        </Reveal>
        <Reveal reduced={reduced} delay={0.1} className={card}>
          <h3 className={h3}>IN THE TOURNAMENT</h3>
          <div className="mt-3">
            <List items={[
              <>Champions boards are <b className="text-bone">seeded apart</b> in the group draw.</>,
              <>A direct place does not give any points: a board earns its tournament points like everyone else, from the group stage on.</>,
              <>The tournament counts at the highest level (×1.5) in the council score.</>,
            ]} />
          </div>
        </Reveal>
      </div>
      <Reveal reduced={reduced} className={card}>
        <h3 className={h3}>STILL TO COME</h3>
        <p className={`${small} mt-2`}>The format, number of teams, host, dates, prizes and the way the other boards qualify will be published here and on the Major Tournaments page as soon as IOCF confirms them.</p>
      </Reveal>
    </div>
  );
}
