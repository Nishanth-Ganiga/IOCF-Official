/**
 * IOCF 2.0 – Official Basic Online Cricket Rulebook, 2027 edition. The text of the rules, as the Rules profile shows it.
 * (Codes: W warnings, B bowling, BA batting, T timing, U umpiring, EC edge case, L legal scenarios, UTR transparency.)
 */

export type Rule = {
  /** The rule's code (B3, T2 …); the basic gameplay and the walkover rules have none. */
  code?: string;
  title: string;
  points: string[];
  examples?: { label: string; lines: string[] }[];
  /** A table of "remaining balls → runs" (T2). */
  runsTable?: { balls: number; runs: number }[];
};

export type Section = { id: string; num: number; title: string; blurb: string; rules: Rule[] };

export const SECTIONS: Section[] = [
  {
    id: 'gameplay',
    num: 1,
    title: 'Basic Gameplay',
    blurb: 'Bowling and batting by numbers: how a ball is bowled, how a wicket falls and how runs are scored.',
    rules: [
      {
        title: 'Basic gameplay rules',
        points: [
          'IOCF online cricket is played through bowling and batting number submissions.',
          'The bowler submits a sequence of 6 digits to the umpire through inbox.',
          'Each bowling digit must be between 0 and 6.',
          'A bowling digit cannot be repeated more than 3 times in a single over.',
          'The umpire receives the bowling sequence before the batsman submits batting digits.',
          'The umpire asks the batsman to submit 6 batting digits in the group chat.',
          'Each batting digit must be between 0 and 6.',
          'Batting digits can be repeated as many times as the batsman wishes.',
          "The first position where the bowler's digit and the batsman's digit match, and that digit is between 1 and 6, results in a wicket. A match of 0 against 0 is NOT a wicket: it is a safe ball and play continues to the next position.",
          'The batsman is declared out at the first matching position that is a wicket under rule 9.',
          'The batsman earns runs from the unmatched batting digits before the wicket position. A 0-0 position is a safe ball and scores 0.',
          'The bowler earns a wicket when a valid matching position (digit 1 to 6) occurs.',
          'If no wicket position occurs, the batsman survives the entire sequence.',
          'The umpire records runs, wickets, overs, and bowling figures.',
          'A match consists of overs and a specified number of wickets per innings.',
          'The basic example is 20 overs and 10 wickets per innings.',
          'Different tournaments may have different overs, wickets, and special conditions.',
          'Tournament-specific rules take priority over general gameplay rules when officially announced.',
        ],
        examples: [
          { label: 'A wicket', lines: ['Bowler 2 4 5 6 3 1, batsman 1 6 5 2 4 6.', 'Position 3 is 5 against 5: the batsman is OUT and keeps 1 + 6 = 7 runs.'] },
          { label: '0 against 0 is safe', lines: ['Bowler 0 4 5 6 3 1, batsman 0 6 5 2 4 6.', 'Position 1 is 0 against 0: a safe ball, 0 runs. Position 3 is 5 against 5: OUT with 0 + 6 = 6 runs.'] },
        ],
      },
    ],
  },
  {
    id: 'warnings',
    num: 2,
    title: 'Warnings and Injury',
    blurb: 'One count of warnings for every player in a match, whether he is batting or bowling.',
    rules: [
      {
        code: 'W1',
        title: 'Warnings counted together',
        points: [
          'Warnings are counted per player, per match, as batsman and as bowler together.',
          'The violations that give a warning are B3, B4, BA3 and BA4.',
          'The first such violation by a player in a match gives an official warning.',
          'The second such violation by the same player in the same match (whether as bowler or as batsman, and whether it is the same violation or another one in the list) declares the player INJURED.',
          'An injured player is out for the entire match.',
          'An injured player cannot bowl or bat for the remainder of the match.',
          'The injury decision is final for that match.',
          'Warnings do not carry over to another match.',
          'The umpire records every warning and tells the player.',
          'EC1 (simultaneous submission) keeps its own first-offence and repeat-offence rule.',
        ],
      },
    ],
  },
  {
    id: 'bowling',
    num: 3,
    title: 'Bowling Submission Rules',
    blurb: 'What the bowler must send, and what happens when the sequence is wrong.',
    rules: [
      { code: 'B1', title: 'Less than 6 digits sent', points: ['A complete bowling sequence must contain exactly 6 digits.', 'If the bowler submits fewer than 6 digits, the submission is invalid.', 'The missing final digits are considered ZERO.'], examples: [{ label: 'Example', lines: ['Bowler sends: 24563', 'Result: 245630'] }] },
      { code: 'B2', title: 'More than 6 digits sent', points: ['Only the first 6 bowling digits are accepted.', 'Any additional digits are removed.', 'The extra digits will not be considered in the match.'], examples: [{ label: 'Example', lines: ['Bowler sends: 2456312', 'Result: 245631'] }] },
      {
        code: 'B3',
        title: 'Digit outside the allowed range',
        points: [
          'Bowling digits must be between 0 and 6.',
          'Any digit outside this range is considered ZERO.',
          'The affected bowling submission is processed according to the ZERO rule.',
          'This violation is handled under W1: the first violation by the player in the match is an official warning; the second violation (as bowler or as batsman) declares the player INJURED.',
        ],
        examples: [{ label: 'Example', lines: ['Bowler sends: 245789', 'Result: 245000'] }],
      },
      {
        code: 'B4',
        title: 'Letters, spaces or symbols used',
        points: [
          'Bowling submissions must contain numeric digits only.',
          'Letters are not allowed.',
          'Spaces and special symbols are not allowed.',
          'Any invalid character is considered ZERO.',
          'This violation is handled under W1 (warning first, INJURED on the second violation by the same player in the match).',
        ],
        examples: [{ label: 'Example', lines: ['Bowler sends: 24A563', 'Result: 240563'] }],
      },
      {
        code: 'B5',
        title: 'Digit repeated more than 3 times',
        points: ['A bowler cannot repeat the same digit more than 3 times in one over.', 'Any digit exceeding the repetition limit is considered ZERO.', 'The rule applies to the bowling sequence submitted for that over.'],
        examples: [{ label: 'Example', lines: ['Bowler sends: 444452', 'Result: 444052'] }],
      },
      {
        code: 'B6',
        title: 'Edited bowling message',
        points: [
          'Bowling submissions must not be edited after sending.',
          'Edited bowling messages are considered invalid.',
          'If the batsman was declared out based on an edited bowling sequence, the dismissal is reversed.',
          'The batsman will be given the runs earned from the affected delivery.',
          'If the batsman was not out, the edited message may be treated as having no effect on the dismissal.',
        ],
      },
      {
        code: 'B7',
        title: 'Multiple bowling sequences',
        points: [
          'A bowler must submit only one bowling sequence for the delivery.',
          'If the bowler sends multiple bowling sequences, the submission is invalid.',
          'The bowler must inform the umpire that the digits need to be changed before the umpire announces the batting submission.',
          'If the umpire has already announced the bowling digits, the first submitted sequence will be considered.',
        ],
      },
      {
        code: 'B8',
        title: 'Bowler deletes the original message',
        points: [
          'Deleting the original bowling message is considered a violation.',
          'The entire bowling sequence will be considered 000000.',
          'All 6 bowling digits will be treated as ZERO.',
          'Whatever digits the batsman submits will be considered SAFE.',
          'All 6 batting digits will count as safe deliveries.',
          'No wicket can be taken from that bowling sequence.',
          'The batsman receives the runs scored according to the submitted batting digits.',
        ],
      },
    ],
  },
  {
    id: 'batting',
    num: 4,
    title: 'Batting Submission Rules',
    blurb: 'What the batsman must send, and what happens when the sequence is wrong.',
    rules: [
      { code: 'BA1', title: 'Less than required balls', points: ['The batsman must submit 6 digits.', 'If fewer than 6 digits are submitted, the submission is invalid.', 'The remaining digits are considered ZERO.'], examples: [{ label: 'Example', lines: ['Batsman sends: 245', 'Result: 245000'] }] },
      { code: 'BA2', title: 'More than required balls', points: ['Only the first 6 batting digits are accepted.', 'Additional digits are removed.', 'The extra digits will not be considered.'], examples: [{ label: 'Example', lines: ['Batsman sends: 24563124', 'Result: 245631'] }] },
      {
        code: 'BA3',
        title: 'Digits outside the allowed range',
        points: [
          'Batting digits must be between 0 and 6.',
          'Any digit outside the allowed range is considered ZERO.',
          'The affected batting submission is processed according to the ZERO rule.',
          'This violation is handled under W1: the first violation by the player in the match is an official warning; the second violation (as batsman or as bowler) declares the player INJURED.',
        ],
        examples: [{ label: 'Example', lines: ['Batsman sends: 248631', 'Result: 240631'] }],
      },
      {
        code: 'BA4',
        title: 'Letters, symbols and spaces',
        points: [
          'Batting submissions must contain numeric digits only.',
          'Letters, symbols, and spaces are not allowed.',
          'Any invalid character is considered ZERO.',
          'This violation is handled under W1 (warning first, INJURED on the second violation by the same player in the match).',
        ],
        examples: [{ label: 'Example', lines: ['Batsman sends: 24A631', 'Result: 240631'] }],
      },
      { code: 'BA5', title: 'Edited batting message', points: ['Batting submissions must not be edited after sending.', 'Edited batting messages are invalid.', 'If the batting message is edited, the batsman will be declared out on the first ball.'] },
      {
        code: 'BA6',
        title: 'Multiple batting attempts',
        points: [
          'The batsman must submit only one batting sequence per delivery.',
          'Multiple batting attempts are not allowed.',
          'If multiple submissions are sent, the first submitted digits will be counted.',
          'Any subsequent submissions will be ignored.',
          'The batsman may be declared out on the first ball as per the violation rule.',
        ],
      },
      {
        code: 'BA7',
        title: 'Deleted batting message',
        points: [
          'Deleting the original batting message is considered a violation.',
          'The batsman will be declared OUT on the first ball of that over.',
          'The dismissal will be recorded by the umpire.',
          'The remaining batting digits will not be considered.',
          'The wicket will be recorded according to the official match scoring rules.',
        ],
      },
    ],
  },
  {
    id: 'timing',
    num: 5,
    title: 'Timing Violation Rules',
    blurb: 'Two minutes to send your digits, for the batsman and for the bowler.',
    rules: [
      {
        code: 'T1',
        title: 'Batsman exceeds the time limit',
        points: [
          'The batsman must submit batting digits within the time limit specified by the umpire or tournament.',
          'The basic example allows 2 minutes for batting submission.',
          'If the batsman fails to submit digits within the permitted time, the batsman is declared TIMED OUT.',
          'Batting digits will not be considered.',
          'All submitted balls become invalid.',
          'The wicket will be recorded as TIMED OUT.',
        ],
      },
      {
        code: 'T2',
        title: 'Bowler exceeds the time limit',
        points: [
          'The bowler must submit bowling digits within the time limit specified by the umpire or tournament.',
          "The basic time limit for the bowler is the same as the batsman's: 2 minutes.",
          'If the bowler fails to submit bowling digits before the deadline, the batsman receives automatic runs.',
          'The batsman receives 6 runs for every remaining ball.',
          'The runs are awarded according to the number of balls remaining in the delivery sequence.',
          'The automatic runs are awarded without a batting submission.',
        ],
        runsTable: [6, 5, 4, 3, 2, 1].map((balls) => ({ balls, runs: balls * 6 })),
      },
    ],
  },
  {
    id: 'umpiring',
    num: 6,
    title: 'Umpiring Violation Rules',
    blurb: 'Bowling digits stay secret until the batsman has batted.',
    rules: [
      {
        code: 'U1',
        title: 'Umpire reveals bowling numbers before batting',
        points: [
          'The umpire must keep bowling submissions confidential until the batsman has submitted batting digits.',
          'The umpire must not reveal bowling digits before the batting submission.',
          'Revealing bowling digits before the batsman bats is an umpiring violation.',
          'The affected bowling digits become invalid.',
          'The affected batting digits become invalid.',
          'The affected delivery or deliveries must be replayed.',
          'The bowler must submit fresh bowling digits.',
          'The batsman must submit fresh batting digits.',
          'Previous results from affected deliveries will not count.',
          'Match integrity must be restored through re-bowl and re-bat.',
        ],
      },
    ],
  },
  {
    id: 'edge',
    num: 7,
    title: 'Edge Case Rules',
    blurb: 'Wait for the umpire before you bat.',
    rules: [
      {
        code: 'EC1',
        title: 'Simultaneous submission',
        points: [
          'The batsman must wait until the umpire confirms receipt of bowling digits.',
          'The umpire must announce that batting may begin.',
          'The batsman must not submit batting digits before this confirmation.',
          'If the batsman submits batting digits before the bowler has submitted bowling digits, it is a violation of match sequence.',
          'The first offence results in a warning.',
          'The batting digits submitted during the violation will be disregarded.',
          'A fresh batting submission is required.',
          'No wicket penalty will be imposed for the first offence.',
          'No score penalty will be imposed for the first offence.',
          'A repeated violation results in the batsman being declared TIMED OUT.',
          'The innings or delivery will be treated according to tournament rules.',
          'The umpire records the dismissal as TIMED OUT.',
        ],
      },
    ],
  },
  {
    id: 'legal',
    num: 8,
    title: 'Legal Batting Scenarios',
    blurb: 'Two things that look odd but are perfectly legal.',
    rules: [
      {
        code: 'L1',
        title: 'Intentional zero batting',
        points: [
          'A batsman may submit all zeros.',
          '000000 is a valid batting submission.',
          'No warning will be issued.',
          'No penalty will be imposed.',
          'The submission will be accepted.',
          'The match proceeds normally.',
          'Because a 0 against a 0 is not a wicket, 000000 can never get the batsman out.',
        ],
      },
      {
        code: 'L2',
        title: 'Repeated batting numbers',
        points: ['A batsman may repeat any digit without restriction.', '666666 is a valid batting submission.', 'Repeated batting digits are permitted.', 'No warning will be issued.', 'No penalty will be imposed.', 'The match proceeds normally.'],
      },
    ],
  },
  {
    id: 'transparency',
    num: 9,
    title: 'Umpire Transparency Rules',
    blurb: 'Every bowling sequence is shown after the delivery, always.',
    rules: [
      {
        code: 'UTR1',
        title: 'Mandatory bowling reveal',
        points: [
          'The umpire must reveal bowling digits after every completed delivery.',
          'Bowling digits must always be revealed to ensure transparency.',
          'Players must be able to verify the bowling submission.',
          'No disputes should arise regarding bowling digits.',
          'Match proceedings must remain transparent.',
          'Bowling digits must be revealed during normal deliveries.',
          'Bowling digits must be revealed during all-zero batting submissions.',
          'Bowling digits must be revealed during timed-out dismissals.',
          'Bowling digits must be revealed during first-ball wickets.',
          'Bowling digits must be revealed in all other match situations.',
          'This rule applies regardless of runs scored, wickets, or special situations.',
          'No exceptions apply unless specifically stated in tournament regulations.',
        ],
      },
    ],
  },
  {
    id: 'walkover',
    num: 10,
    title: 'Walkover Rules',
    blurb: 'Be there at the start, or you have 15 minutes.',
    rules: [
      {
        title: 'Rule 1 – Reporting time',
        points: ['Both teams must report at the scheduled match start time.', 'Both teams must be present and ready to play.', 'Captains or authorized representatives must confirm player availability.', 'Failure to report at the scheduled time may result in walkover proceedings.'],
      },
      {
        title: 'Rule 2 – Grace period',
        points: [
          'A grace period of 15 minutes is provided from the official match start time.',
          'During the grace period, the absent team may still report.',
          'If the absent team reports within the grace period, the match may begin normally.',
          'No penalty will be imposed for reporting within the grace period.',
          'The umpire or tournament organizer monitors the reporting status of both teams.',
        ],
      },
      {
        title: 'Rule 3 – Walkover victory',
        points: [
          'If a team fails to report within 15 minutes of the scheduled match start, the opposing team will be awarded a WALKOVER VICTORY (WO).',
          'The absent team will be recorded as having lost the match by walkover.',
          'No match play is required once the walkover has been declared.',
          'Walkover results will be recorded according to tournament rules.',
        ],
      },
    ],
  },
  {
    id: 'umpires',
    num: 11,
    title: 'Umpire Regulations',
    blurb: 'What every IOCF umpire must do.',
    rules: [
      {
        title: 'Umpire regulations',
        points: [
          'Umpires must maintain transparency in match proceedings.',
          'Umpires must follow official match procedures.',
          'Umpires must keep bowling submissions confidential until batting submissions are completed.',
          'Umpires must reveal bowling digits after every completed delivery.',
          'Umpires must enforce batting and bowling submission rules.',
          'Umpires must monitor player submission timing.',
          'Umpires must record runs, wickets, and dismissals accurately.',
          'Umpires must issue warnings and penalties according to official rules.',
          'Umpires must ensure fair play and match integrity.',
          'Umpire decisions regarding match violations must be final and binding, subject to official tournament regulations.',
        ],
      },
    ],
  },
  {
    id: 'governance',
    num: 12,
    title: 'Tournament Governance Rules',
    blurb: 'Every tournament may change the basics, if it says so before the match.',
    rules: [
      {
        title: 'Tournament governance',
        points: [
          'Each tournament may have its own specific rules.',
          'Tournament rules may modify the number of overs.',
          'Tournament rules may modify the number of wickets per innings.',
          'Tournament rules may introduce powerplays.',
          'Tournament rules may introduce special conditions.',
          'Tournament rules may introduce other modifications to the basic game.',
          'Tournament organizers must clarify all special rules before the match begins.',
          'Tournament-specific rules override general rules wherever a specific modification is officially announced.',
        ],
      },
    ],
  },
  {
    id: 'fairplay',
    num: 13,
    title: 'Fair Play and Match Integrity',
    blurb: 'Fair play, transparency, integrity and respect.',
    rules: [
      {
        title: 'Fair play and match integrity',
        points: [
          'All players must compete honestly.',
          'Players must respect opponents, umpires, and tournament officials.',
          'Players must follow all official IOCF rules.',
          'Players must not manipulate bowling or batting submissions.',
          'Players must not edit or delete submissions to gain an advantage.',
          'Umpires must ensure transparency and fairness.',
          'All disputes must be handled through official procedures.',
          'Match integrity must be protected at all times.',
          'Official decisions must be respected.',
          'Sportsmanship and fair play are mandatory for all participants.',
        ],
      },
    ],
  },
];

/** One over, scored by the rules: a match of 1–6 is a wicket, 0 against 0 is a safe ball. */
export function scoreOver(bowl: number[], bat: number[]) {
  const out = bat.findIndex((d, i) => d === bowl[i] && d !== 0);
  const scored = out === -1 ? bat : bat.slice(0, out);
  return { outOn: out === -1 ? null : out + 1, runs: scored.reduce((n, d) => n + d, 0) };
}

export const RULE_COUNT = SECTIONS.reduce((n, s) => n + s.rules.length, 0);

/* ------------------------------------------------------------------ IOCF T20 rules ------------------------------------------------------------------ */

/** The Basic Rules corrections (B1–B5) applied to a bowler's submission, in order: cut at 6 / pad with 0, invalid characters to 0, the 4th use of a digit to 0. */
export function basicFix(text: string): number[] {
  const six = [...text.slice(0, 6)].map((c) => (/[0-6]/.test(c) ? Number(c) : 0));
  while (six.length < 6) six.push(0);
  const seen: Record<number, number> = {};
  return six.map((d) => {
    seen[d] = (seen[d] ?? 0) + 1;
    return seen[d] > 3 ? 0 : d;
  });
}

/** Power Play: the official sequence has at least 2 zeros. With fewer, the last non-zero digits become 0; with 2 or more nothing changes. */
export function powerPlay(seq: number[]): number[] {
  const out = [...seq];
  let need = 2 - out.filter((d) => d === 0).length;
  for (let i = out.length - 1; i >= 0 && need > 0; i -= 1) {
    if (out[i] !== 0) {
      out[i] = 0;
      need -= 1;
    }
  }
  return out;
}

export const T20_SECTIONS: Section[] = [
  {
    id: 't20-format',
    num: 1,
    title: 'T20 Match Format',
    blurb: '20 overs, 10 wickets, and a Power Play at the start of every innings.',
    rules: [
      {
        code: 'T20',
        title: 'T20 match format',
        points: [
          'Each innings consists of 20 overs.',
          'Each team has a maximum of 10 wickets.',
          'The first 6 overs of each innings are the Power Play overs.',
          'Overs 7 to 20 are normal overs, with no Power Play rule.',
          'Every delivery follows the IOCF digital batting and bowling submission system and the delivery order of the Basic Rules.',
        ],
      },
    ],
  },
  {
    id: 't20-powerplay',
    num: 2,
    title: 'Power Play Rule',
    blurb: 'In the first 6 overs the official bowling sequence has at least 2 zeros.',
    rules: [
      {
        code: 'PP1',
        title: 'Power Play: at least 2 zeros',
        points: [
          'The first 6 overs of an innings are Power Play overs.',
          'During the first 6 overs, the official bowling sequence must contain at least 2 zeros.',
          'If the sequence has fewer than 2 zeros, it is corrected automatically. The correction only turns digits into zeros.',
          'If the bowler submits 2 or more zeros, no correction is made: extra zeros stay exactly as the bowler sent them.',
          'The corrected sequence becomes the official bowling sequence.',
          'The correction must be applied before the batsman bats.',
        ],
        examples: [
          { label: 'A · Exactly 2 zeros', lines: ['Submitted: 6 6 2 2 0 0', 'Official:  6 6 2 2 0 0', 'No correction required.'] },
          { label: 'B · Only 1 zero', lines: ['Submitted: 6 6 2 2 5 0', 'Official:  6 6 2 2 0 0', 'The last non-zero digit becomes 0.'] },
          { label: 'C · No zeros', lines: ['Submitted: 1 2 3 4 5 6', 'Official:  1 2 3 4 0 0', 'The last two non-zero digits become 0.'] },
          { label: 'D · Another example', lines: ['Submitted: 2 4 5 6 3 1', 'Official:  2 4 5 6 0 0', 'The last two non-zero digits become 0.'] },
          { label: 'E · More than 2 zeros stay', lines: ['Submitted: 0 0 0 4 5 6', 'Official:  0 0 0 4 5 6', 'No correction is made.'] },
        ],
      },
      {
        code: 'PP2',
        title: 'Order of corrections',
        points: [
          'First, the Basic Rules corrections are applied to the submission (B1 to B5: missing digits, extra digits, invalid digits and characters, a digit used more than 3 times).',
          'Then the Power Play correction is applied to the resulting 6-digit sequence.',
          'A zero created by a Basic Rules correction counts as one of the zeros of the Power Play rule.',
        ],
        examples: [
          { label: 'F · B1 first, then Power Play', lines: ['Submitted: 2 4 5 6 3', 'After B1:  2 4 5 6 3 0   (1 zero)', 'Official:  2 4 5 6 0 0   (the last non-zero digit becomes 0)'] },
          { label: 'G · B5 first, then Power Play', lines: ['Submitted: 4 4 4 4 5 2', 'After B5:  4 4 4 0 5 2   (the 4th occurrence of 4 becomes 0)', 'Official:  4 4 4 0 5 0   (the last non-zero digit becomes 0)'] },
        ],
      },
    ],
  },
  {
    id: 't20-timing',
    num: 3,
    title: 'Timing (T20 Addition)',
    blurb: 'The umpire can add time, but only when something truly exceptional happens.',
    rules: [{ code: 'T3', title: 'Umpire authority on timing', points: ['Umpires may grant additional time only in exceptional circumstances.', 'All other timing rules, T1 and T2, are in the Basic Rules.'] }],
  },
  {
    id: 't20-overs',
    num: 4,
    title: 'Maximum Overs per Bowler',
    blurb: 'Four overs each, so every team needs at least five bowlers.',
    rules: [
      {
        code: 'MO1',
        title: 'Maximum overs per bowler',
        points: ['Each bowler may bowl at most 4 overs in an innings.', 'A team therefore needs at least 5 bowlers to complete its 20 overs.', 'Overs bowled count toward the limit even if an over is not completed.'],
      },
    ],
  },
  {
    id: 't20-principles',
    num: 5,
    title: 'T20 Principles',
    blurb: 'What every T20 bowler must remember.',
    rules: [
      {
        title: 'For bowlers',
        points: [
          'During the Power Play, the official bowling sequence must contain at least 2 zeros.',
          'Each bowler may bowl at most 4 overs in an innings.',
          'All other bowling rules are the Basic Rules (6 digits, 0 to 6, no digit more than 3 times).',
        ],
      },
    ],
  },
];
