import { Accordion, List, Reveal, Table, card, h3, p, small } from './ui';

type R = { reduced: boolean };

/* ---------------- fair play and appeals ---------------- */

export function FairPlay({ reduced }: R) {
  return (
    <div className="space-y-8">
      <p className={p}>IOCF 2.0 is built so that every board can see where it stands, understand why, and challenge a decision. These are the rules that keep it fair.</p>
      <div className="grid gap-4 md:grid-cols-2">
        {[
          ['KEEPING BOARDS INFORMED', [
            'Every board gets notifications when its rank is published, a fine is applied, a series invitation or a trade offer arrives, or its board is frozen.',
            'In the middle of the month a board is warned if its umpires have not yet hosted their matches, so a fine can be avoided.',
            'Every board can see how its own score was made, series by series, and can try a result in the score calculator.',
          ]],
          ['APPEALS', [
            'A board can appeal a fine, a score, a rank or an “excused” decision within 3 days of it being published, once for each item, with a short reason.',
            'The administrator answers in writing, and the decision is kept in the board’s history.',
            'A fine is corrected with an opposite entry. A score or a rank is corrected in the next month’s score.',
          ]],
          ['BEING FAIR ABOUT UMPIRES', [
            'If the administrator did not give a board’s umpires any matches in a month, the board can be excused instead of fined.',
            'An umpire can never host a match involving his own board.',
          ]],
          ['LIMITS THAT KEEP IT HONEST', [
            'No third series against the same board in a quarter, so points cannot be farmed from one easy rival.',
            'A board must have at least 3 completed series in a quarter before it can move between councils.',
            'A swap only happens if the lower board scored more than the upper board.',
          ]],
          ['CHANGING THE RULES', [
            'Rule changes are announced 30 days before they take effect, except urgent fixes.',
            'Every action by the administrator (seating a board, publishing a rank, a fine, a credit change, a correction) is logged with who, when and why.',
          ]],
          ['SEASONS', [
            'A season is a calendar year. Nothing resets, because every quarter is judged on its own.',
            'In January the site publishes a season summary: the council tables, who moved and the top boards.',
          ]],
        ].map(([title, items], i) => (
          <Reveal key={title as string} delay={(i % 2) * 0.08} reduced={reduced} className={card}>
            <h3 className={h3}>{title as string}</h3>
            <div className="mt-3"><List items={items as string[]} /></div>
          </Reveal>
        ))}
      </div>
    </div>
  );
}

/* ---------------- questions ---------------- */

export function Questions({ reduced }: R) {
  return (
    <div className="space-y-4">
      <p className={small}>Tap a question to open its answer.</p>
      <Accordion reduced={reduced} items={[
        { q: 'When does IOCF 2.0 start?', a: <>The start date will be announced. The first promotion and relegation review is in April 2027.</> },
        { q: 'Do my IOCF 1.0 results and ranks count?', a: <>No. IOCF 2.0 starts everyone from zero, so no old rank, point or result carries over.</> },
        { q: 'What happens to the credits my board earned in IOCF 1.0?', a: <>Up to 100,000 of them are your available credits, or everything you have if that is less. Anything above 100,000 is locked, not lost: it can only be used for stadiums and franchise league packages.</> },
        { q: 'How does my board get promoted?', a: <>Finish the quarter as the top board of your council with a score higher than the bottom board of the council above, and with at least 3 completed series. Then the two boards swap places.</> },
        { q: 'Can a board be relegated in its first quarter?', a: <>Yes. There is no special protection: if a board finishes last in its council and the board below it scored more, it goes down.</> },
        { q: 'How many series should my board play?', a: <>At least 2 a month, or the month costs 5 points. At least 3 in a quarter to be able to move. There is no maximum, but you cannot play the same board more than twice in a quarter.</> },
        { q: 'Is it better to play weaker boards?', a: <>Not especially. Beating a board in a lower council is worth 0.8 times the points. Beating a board in a higher council is worth 1.25 times.</> },
        { q: 'What if the match results of a series are not recorded?', a: <>Then only the series result counts: 10 for a win, 5 for a draw, 0 for a loss, still multiplied by the format weight and the opponent factor.</> },
        { q: 'What happens if my credits go below zero?', a: <>You can keep playing down to −50,000. At −50,000 or lower the board is frozen: no new series, trades, signings or requests until it is back above −50,000. It can still finish its accepted series.</> },
        { q: 'Who pays the umpires?', a: <>IOCF pays. The fee for each match is credited to the umpire’s board.</> },
        { q: 'Is there a limit on what an umpire can earn?', a: <>The umpire’s board earns at most 10,000 credits a month from him, and he is paid for at most 2 matches a day. He can host more matches than that: they still count towards the board’s monthly duty, but earn no fee. A T20 match pays 1,000, so about ten matches reach the limit.</> },
        { q: 'How do umpire points work?', a: <>Every match an umpire hosts earns points by format: Club 20, T10 40, T20 and 100 balls 60, Test 80, ODI 100 (tournaments the same, franchise league matches 60). At most 2 matches a day count. The umpire ranking is ordered by points, then by matches hosted. Everyone starts from zero in IOCF 2.0.</> },
        { q: 'How is prize money divided?', a: <>A team prize (Champions, Runners-up, Fair Play) is shared equally by the squad of 15, with the captain taking any remainder, and each share goes to that player’s board. An individual prize goes whole to the winner’s board.</> },
        { q: 'Can a franchise league package be changed once chosen?', a: <>No. Once the administrator approves it, it cannot be changed or cancelled.</> },
        { q: 'What happens if a board is dismantled?', a: <>Its seat becomes vacant. The best board in the council below fills it, and so on down. A new board waits for a free seat.</> },
        { q: 'What if I think a fine or a score is wrong?', a: <>Appeal within 3 days, once for each item, with a short reason. The administrator answers in writing.</> },
        { q: 'Which boards qualify directly for the Champions Trophy 2027?', a: <>The seven boards of the Council of Champions, as set by the last council review the administrator approved before the entry deadline.</> },
      ]} />
    </div>
  );
}

/* ---------------- glossary ---------------- */

export function Glossary({ reduced }: R) {
  const terms: [string, string][] = [
    ['Council', 'One of four groups of boards: Champions (7), Established (6), Challengers (6) and Origins (6).'],
    ['Seat', 'The council a board belongs to. Only the administrator changes it.'],
    ['Rank', 'A board’s position inside its council each month. It decides the board’s funding.'],
    ['Monthly score', 'A board’s points for one month: series, tournaments, awards and activity.'],
    ['Quarter score', 'Three monthly scores added together (plus 20% of the previous quarter from the second review).'],
    ['Review', 'The quarterly check that decides who moves between councils.'],
    ['Border', 'The line between two councils, where one board goes up and one goes down.'],
    ['Format weight', 'How much a format counts: Test 1.5, ODI 1.3, T20 and 100 balls 1.0, T10 0.8, Club 0.6.'],
    ['Opponent factor', '1.25 for an opponent in a higher council, 1.00 in the same council, 0.80 in a lower council.'],
    ['Whitewash', 'Winning every match of a series of two or more matches (+5), or losing every match (−3).'],
    ['Close loss', 'Losing a series of two or more matches by a single match (+2 for the loser).'],
    ['Dominant win', 'Winning a series of four or more matches while the loser wins only one (+2).'],
    ['Available credits', 'A board’s playing money, used for series bets, trades, fines and awards.'],
    ['Locked credits', 'Credits above 100,000 at the start, usable only for stadiums and franchise league packages.'],
    ['Frozen', 'A board at or below −50,000 credits: it cannot start new series, trades, signings or requests.'],
    ['Active umpire', 'An umpire who hosted at least one completed match in a month. Every board needs 2.'],
    ['Package', 'The set of rules, size and cost of a franchise league (ten packages exist).'],
    ['Award fund', 'The host board’s deduction, shared out exactly over the league’s matches as Man of the Match, Best Batsman and Best Bowler credits.'],
    ['Season', 'A calendar year.'],
  ];
  return (
    <Reveal reduced={reduced}>
      <Table head={['Term', 'What it means']} rows={terms.map(([t, d]) => [<b key={t} className="text-bone">{t}</b>, d])} caption="Glossary" />
    </Reveal>
  );
}
