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

/* ------------------------------------------------------------------ IOCF ODI rules ------------------------------------------------------------------ */

/** The ODI phases of an over (1–50): what each side must do with zeros. */
export type OdiPhase = 'mandatory' | 'bowlingPP' | 'battingPP' | 'normal' | 'death';
export const ODI_PHASES: { id: OdiPhase; label: string; overs: string }[] = [
  { id: 'mandatory', label: 'Mandatory Powerplay', overs: 'Overs 1–10' },
  { id: 'bowlingPP', label: 'Bowling Powerplay over', overs: 'inside Overs 11–20' },
  { id: 'battingPP', label: 'Batting Powerplay over', overs: 'inside Overs 21–30' },
  { id: 'normal', label: 'Normal over', overs: 'Overs 31–40, and the rest of 11–30' },
  { id: 'death', label: 'Death over', overs: 'Overs 41–50' },
];

/** The Basic Rules corrections for the ODI: like basicFix, but the digit 0 is not limited to 3 repeats (the zero quotas need 4 or more). */
export function basicFixOdi(text: string): number[] {
  const six = [...text.slice(0, 6)].map((c) => (/[0-6]/.test(c) ? Number(c) : 0));
  while (six.length < 6) six.push(0);
  const seen: Record<number, number> = {};
  return six.map((d) => {
    if (d === 0) return 0;
    seen[d] = (seen[d] ?? 0) + 1;
    return seen[d] > 3 ? 0 : d;
  });
}

/** The zero correction for a quota: with fewer zeros than the quota, scan from position 6 to 1 turning non-zero digits into 0 until the quota is reached. */
export function zeroCorrect(seq: number[], quota: number): number[] {
  const out = [...seq];
  let need = quota - out.filter((d) => d === 0).length;
  for (let i = out.length - 1; i >= 0 && need > 0; i -= 1) {
    if (out[i] !== 0) {
      out[i] = 0;
      need -= 1;
    }
  }
  return out;
}

/** The quota of zeros a side must reach in a phase (0 = none). */
export const odiQuota = (phase: OdiPhase, side: 'batsman' | 'bowler') => (phase === 'mandatory' ? 4 : phase === 'bowlingPP' && side === 'batsman' ? 4 : phase === 'battingPP' && side === 'bowler' ? 2 : 0);

/** One submission in one ODI phase: the Basic corrections, then the zero correction, then the zero limits. */
export function odiCheck(phase: OdiPhase, side: 'batsman' | 'bowler', text: string) {
  const afterBasic = basicFixOdi(text);
  const quota = odiQuota(phase, side);
  const official = quota ? zeroCorrect(afterBasic, quota) : afterBasic;
  const zeros = official.filter((d) => d === 0).length;
  let verdict = 'Valid.';
  let tone: 'ok' | 'bad' | 'warn' = 'ok';
  if (phase === 'death') {
    if (zeros > 0 && side === 'batsman') [verdict, tone] = ['A zero in a Death over: the batsman is OUT on Ball 6 and the over scores 0 runs.', 'bad'];
    else if (zeros > 0) [verdict, tone] = ['A zero in a Death over: the bowler concedes 36 runs and takes 0 wickets.', 'bad'];
    else verdict = 'No zero: the over is decided by the normal matching.';
  } else if (side === 'batsman' && phase !== 'mandatory' && zeros >= 5) [verdict, tone] = [`${zeros} zeros: 5 or more zeros means the batsman is OUT.`, 'bad'];
  else if (phase === 'mandatory') verdict = `${zeros} zeros (at least 4 needed, no maximum, and 5 or more is not OUT in Overs 1–10): valid.`;
  else if (phase === 'bowlingPP' && side === 'batsman') verdict = `${zeros} zeros: exactly 4 is required (fewer is corrected up to 4, 5 or more is OUT): valid.`;
  else if (quota) verdict = `${zeros} zeros (at least ${quota} needed): valid.`;
  return { afterBasic, official, zeros, quota, verdict, tone };
}

export const ODI_SECTIONS: Section[] = [
  {
    id: 'odi-format',
    num: 1,
    title: 'Match Format',
    blurb: '50 overs, 10 wickets and five phases from the first over to the last.',
    rules: [
      {
        code: 'ODI',
        title: 'Match format',
        points: [
          'Each team gets 50 overs to bat.',
          'Maximum 10 wickets per innings.',
          'Each over contains 6 balls/digits.',
          'Maximum 10 overs per bowler in one innings.',
          'Maximum 5 player changes per team.',
          'Maximum 2 Retired Hurt options per team.',
          'Retired Hurt replacements count within the 5-change limit.',
        ],
        examples: [{ label: 'Innings structure', lines: ['Overs 1–10: Mandatory Powerplay', 'Overs 11–20: Bowling Powerplay Window', 'Overs 21–30: Batting Powerplay Window', 'Overs 31–40: Normal Overs', 'Overs 41–50: Death Overs'] }],
      },
    ],
  },
  {
    id: 'odi-mandatory',
    num: 2,
    title: 'Mandatory Powerplay – Overs 1–10',
    blurb: 'Both sides must use at least 4 zeros, and there is no maximum.',
    rules: [
      {
        code: 'MPP',
        title: 'Mandatory Powerplay',
        points: [
          'Mandatory Powerplay is automatically active.',
          'No nomination is required.',
          'Mandatory Powerplay applies to both batsman and bowler.',
          'Every applicable 6-digit sequence must contain at least 4 zeros.',
          'Zeros can appear anywhere in the sequence.',
          'Zeros do not need to be consecutive.',
          'There is no maximum zero limit during Mandatory Powerplay.',
          'A batsman or bowler can use 4, 5, or 6 zeros.',
          'Even 000000 is valid.',
          'The general rule "5 or more zeros = batsman OUT" does not apply during Overs 1–10.',
        ],
        examples: [{ label: 'Examples', lines: ['120000 = 4 zeros = Valid', '100000 = 5 zeros = Valid', '000000 = 6 zeros = Valid', '123400 = 2 zeros = Correction required (see the Zero Correction)'] }],
      },
    ],
  },
  {
    id: 'odi-correction',
    num: 3,
    title: 'Zero Correction (All Zero Quotas)',
    blurb: 'How a sequence with too few zeros is made official: from the last position backwards.',
    rules: [
      {
        code: 'ZC',
        title: 'Zero correction',
        points: [
          'This correction applies whenever a sequence has fewer zeros than the quota required in that over.',
          'The quota is 4 for the batsman and the bowler in the Mandatory Powerplay, 4 for the batsman in a Bowling Powerplay, and 2 for the bowler in a Batting Powerplay.',
          'Count the existing zeros in the sequence.',
          'If there are already as many zeros as the quota or more, no correction is required.',
          'If there are fewer, scan from Position 6 to Position 1.',
          'Skip positions already containing 0.',
          'Convert non-zero digits into 0.',
          'Stop immediately once the quota is reached.',
          'The correction only ensures the minimum number of zeros. It does not impose a maximum zero limit.',
        ],
        examples: [
          { label: 'Example 1 (quota 4)', lines: ['Submitted: 123450. Existing zeros = 1. Required zeros = 4.', 'Position 6 is already 0: skipped.', '123450 -> 123400 (Position 5: 5 becomes 0)', '123400 -> 123000 (Position 4: 4 becomes 0)', '123000 -> 120000 (Position 3: 3 becomes 0)', 'Final sequence: 120000 (4 zeros) = Valid'] },
          { label: 'Example 2 (quota 4)', lines: ['Submitted: 123400 (2 zeros)', '123400 -> 123000 (Position 4)', '123000 -> 120000 (Position 3)', 'Final sequence: 120000 = Valid'] },
          { label: 'Example 3 (quota 4)', lines: ['Submitted: 123456 (no zeros)', 'Final sequence: 120000 (Positions 6, 5, 4 and 3 become 0)'] },
        ],
      },
    ],
  },
  {
    id: 'odi-bowling-pp',
    num: 4,
    title: 'Bowling Powerplay – Overs 11–20',
    blurb: 'Chosen by the fielding team: five continuous overs in which the batsman must use exactly 4 zeros.',
    rules: [
      {
        code: 'BPP',
        title: 'Bowling Powerplay',
        points: [
          'Bowling Powerplay is available only within Overs 11–20.',
          'It is selected by the fielding/bowling team.',
          'It must consist of exactly 5 continuous overs.',
          'It can be used only once per innings.',
          'It cannot be split.',
          'It cannot be paused.',
          'It cannot be extended.',
          'It cannot be reused.',
          'It must be completely contained within Overs 11–20.',
          'During every Bowling Powerplay over, the batsman must use exactly 4 zeros.',
          'Zeros can be placed anywhere in the sequence.',
          'Zeros do not need to be consecutive.',
          'If the batsman uses fewer than 4 zeros, the Zero Correction raises the sequence to 4 zeros.',
          'If the batsman uses 5 or more zeros, the batsman is OUT (the general zero limit applies).',
        ],
        examples: [{ label: 'Examples', lines: ['010203 = 3 zeros = Correction required: Position 6 becomes 0 -> 010200 = 4 zeros = Valid', '123456 = 0 zeros = Correction required -> 120000 = Valid', '010200 = 4 zeros = Valid', '000001 = 5 zeros = OUT'] }],
      },
    ],
  },
  {
    id: 'odi-batting-pp',
    num: 5,
    title: 'Batting Powerplay – Overs 21–30',
    blurb: 'Chosen by the batting team: five continuous overs in which the bowler must use at least 2 zeros.',
    rules: [
      {
        code: 'TPP',
        title: 'Batting Powerplay',
        points: [
          'Batting Powerplay is available only within Overs 21–30.',
          'It is selected by the batting team.',
          'It must consist of exactly 5 continuous overs.',
          'It can be used only once per innings.',
          'It cannot be split.',
          'It cannot be paused.',
          'It cannot be extended.',
          'It cannot be reused.',
          'It must be completely contained within Overs 21–30.',
          'During every Batting Powerplay over, the bowler must use at least 2 zeros.',
          'Zeros can appear anywhere in the sequence.',
          'Zeros do not need to be consecutive.',
          '2 zeros satisfy the requirement.',
          '3–6 zeros also satisfy the requirement.',
          'Fewer than 2 zeros means the Zero Correction applies.',
        ],
        examples: [{ label: 'Examples', lines: ['001234 = 2 zeros = Valid', '102030 = 3 zeros = Valid', '010203 = 3 zeros = Valid', '000000 = 6 zeros = Valid', '102345 = 1 zero = Correction required -> 102340 = Valid', '123456 = 0 zeros = Correction required -> 123400 = Valid'] }],
      },
    ],
  },
  {
    id: 'odi-normal',
    num: 6,
    title: 'Normal Overs',
    blurb: 'Overs 31 to 40, and any over outside a chosen Powerplay: normal IOCF rules.',
    rules: [
      {
        code: 'NOR',
        title: 'Normal overs',
        points: [
          'Normal Overs are Overs 31–40, and also the overs of Overs 11–20 and 21–30 that are outside the chosen Powerplay.',
          'No Powerplay applies in a Normal Over.',
          'Normal IOCF rules apply.',
          'No Powerplay-specific zero quota applies.',
          'In Normal Overs (and in the Bowling and Batting Powerplays) 0–4 zeros are allowed for the batsman, subject to the phase rules.',
          '5 or more zeros means the batsman is immediately OUT.',
          'This rule does not apply during the Mandatory Powerplay (Overs 1–10).',
          'The batsman must follow the applicable zero requirements of the innings phase.',
        ],
      },
    ],
  },
  {
    id: 'odi-participation',
    num: 7,
    title: 'Batsman Participation Rules',
    blurb: 'Every batsman must play his part of the over.',
    rules: [{ code: 'BPR', title: 'Batsman participation', points: ['Every batsman must bat a minimum of 2 balls in an over.', 'A complete maiden over by one batsman is not accepted.'] }],
  },
  {
    id: 'odi-carry',
    num: 8,
    title: 'Zero Carry-over Rule',
    blurb: 'Zeros already used in an over stay counted, even after a wicket.',
    rules: [
      {
        code: 'CO',
        title: 'Zero carry-over',
        points: [
          'Zero usage is tracked within the same over.',
          'Only the balls actually played count: zeros on balls after a wicket are not counted.',
          'When a batsman is dismissed, the incoming batsman does not receive a fresh zero allowance for that over.',
          'Zeros already used remain counted for that over.',
          'Normal limit: the incoming batsman can use only the remaining zero allowance (4 minus the zeros already used).',
          "Mandatory Powerplay: the incoming batsman must still reach the over's 4 zeros. He must use at least (4 minus the zeros already used) zeros in the balls he plays. If he uses fewer, the Zero Correction applies to his sequence, with that smaller quota.",
        ],
        examples: [
          { label: 'Example 1 (normal over)', lines: ['First batsman: 005500. Balls played: 0 0 5. He is OUT on Ball 3. Zeros used = 2.', 'Remaining allowance = 2 zeros.', 'Incoming batsman (Balls 4–6):', '005 = 2 zeros = Allowed', '000 = 3 zeros = total 5 = OUT'] },
          { label: 'Example 2 (Mandatory Powerplay)', lines: ['First batsman: 005... He is OUT on Ball 3. Zeros used = 2.', 'The incoming batsman (Balls 4–6) must use at least 2 zeros.', 'Submitted 123 (no zeros) -> corrected to 100 (Positions 6 and 5).', 'Submitted 100 (2 zeros) = Valid.', 'Submitted 000 (3 zeros) = Valid (no maximum).'] },
        ],
      },
    ],
  },
  {
    id: 'odi-death',
    num: 9,
    title: 'Death Overs – Overs 41–50',
    blurb: 'No zero at all, for the batsman or the bowler.',
    rules: [
      {
        code: 'DO',
        title: 'Death overs',
        points: [
          'Death Overs are a fixed 10-over phase.',
          'Zero is completely prohibited.',
          'The rule applies to both batsman and bowler.',
          'If the batsman uses any zero, the batsman is OUT on Ball 6.',
          "The batsman's score for that over becomes 0 runs.",
          'If the bowler uses any zero, the bowler concedes 36 runs.',
          "The bowler's wicket count for that over remains 0.",
        ],
        examples: [{ label: 'Examples', lines: ['Batsman uses 000000: Result = 0 runs and OUT on Ball 6.', 'Bowler uses a zero (for example 606666): Result = 36 runs and 0 wickets.'] }],
      },
      {
        code: 'DC',
        title: 'Death over conflict and order of decision',
        points: [
          'In a Death Over the zero rules decide the over first. If a zero penalty applies, it decides the whole over and the normal matching of the digits is not applied.',
          'If neither side used a zero, the over is decided by the normal matching rules.',
          'If only the batsman used a zero: OUT on Ball 6 and 0 runs.',
          'If only the bowler used a zero: 36 runs and 0 wickets.',
          'If both sides used a zero, a conflict occurs. Check the first zero position from Position 1 to Position 6.',
          "If the bowler's zero comes first, the result is 36 runs.",
          "If the batsman's zero comes first, the result is OUT + 0 runs.",
          'If both use zero at the same position, the bowling penalty takes priority.',
          'Zeros created by a correction count as zeros used.',
          'Invalid or garbage input cannot bypass the Death Over zero restriction.',
        ],
      },
    ],
  },
  {
    id: 'odi-order',
    num: 10,
    title: 'Order of Corrections',
    blurb: 'Basic corrections first, then the zero correction, then the zero limits.',
    rules: [
      {
        code: 'OC',
        title: 'Order of corrections',
        points: [
          'First, the Basic Rules corrections are applied to every submission (B1–B5 for the bowler, BA1–BA4 for the batsman: missing digits, extra digits, invalid digits and characters, a digit repeated too often).',
          'Then the Zero Correction of the phase is applied, where a zero quota exists.',
          'Then the zero limits are checked: 5 or more zeros = OUT for the batsman where that rule applies, and the Death Over zero rules.',
          'A zero created by a Basic Rules correction counts as a zero used.',
          'B5 exception: in ODI, the digit 0 is not limited to 3 repeats in an over, because the zero quotas need 4 or more zeros. B5 still applies to the digits 1 to 6.',
        ],
        examples: [
          { label: 'Mandatory Powerplay', lines: ['Bowler sends 1234 (missing digits).', 'After B1: 123400 (2 zeros)', 'Zero Correction (quota 4): 120000 = Official.'] },
          { label: 'Death over', lines: ['Bowler sends 12345 (missing digit).', 'After B1: 123450 (1 zero created by the correction)', 'The zero counts: the bowler concedes 36 runs and 0 wickets.'] },
        ],
      },
    ],
  },
  {
    id: 'odi-changes',
    num: 11,
    title: 'Team Changes and Retired Hurt',
    blurb: 'Five substitutions, two Retired Hurt, and a Retired Hurt batsman returns at the end.',
    rules: [
      {
        code: 'TC',
        title: 'What is a change',
        points: [
          'A change is a substitution: a player from the squad who is not in the playing team replaces a player of the playing team.',
          'The normal order of play is not a change: the next batsman coming in after a wicket, and the next bowler bowling his turn, are not changes.',
          'Maximum 5 changes per team.',
        ],
      },
      {
        code: 'RH',
        title: 'Retired Hurt',
        points: [
          'Maximum 2 Retired Hurt options per team.',
          'A Retired Hurt batsman is not out and is not a wicket.',
          'A Retired Hurt batsman may come back to bat only at the END of the batting order: after all the other batsmen of his team have batted.',
          'If the innings ends before his turn, he finishes not out.',
          'His return is not a change.',
          'A replacement brought in for a Retired Hurt batsman is a change and counts within the 5 changes.',
        ],
      },
      {
        code: 'TC6',
        title: 'Beyond 5 changes',
        points: ['A 6th or later substitute who comes in to bat: the incoming batsman is OUT.', 'A 6th or later substitute who comes in to bowl: that bowler concedes 36 runs in his over.'],
      },
    ],
  },
  {
    id: 'odi-summary',
    num: 12,
    title: 'ODI Master Rule Summary',
    blurb: 'The whole format on one page.',
    rules: [
      {
        title: 'Format and zeros by phase',
        points: [
          'Innings: 50 overs. Wickets: 10. Maximum overs per bowler: 10.',
          'Overs 1–10 (Mandatory Powerplay): batsman at least 4 zeros (4–6), no maximum, and 5 or more zeros is not OUT. Bowler at least 4 zeros (4–6), no maximum.',
          'Overs 11–20 (Bowling Powerplay window, 5 continuous overs chosen by the fielding team): batsman exactly 4 zeros (fewer: corrected to 4; 5 or more: OUT). Bowler: no quota.',
          'Overs 21–30 (Batting Powerplay window, 5 continuous overs chosen by the batting team): bowler at least 2 zeros. Batsman 0–4 zeros (5 or more: OUT).',
          'Normal overs (31–40, and overs of the windows outside the Powerplay): batsman 0–4 zeros (5 or more: OUT).',
          'Overs 41–50 (Death Overs): no zero for batsman or bowler. Batsman zero: OUT on Ball 6 and 0 runs. Bowler zero: 36 runs and 0 wickets. Both: the first zero position decides; same position = bowling penalty.',
          'Minimum batsman participation: 2 balls per over. Complete maiden over: not accepted.',
          'Zero carry-over: yes, within the over.',
          'Order of corrections: Basic corrections, then Zero Correction, then the zero limits.',
          'Team changes: 5 maximum. Retired Hurt: 2 maximum, returns at the END of the batting order.',
          '6th+ substitute batsman: OUT. 6th+ substitute bowler: 36 runs.',
        ],
      },
    ],
  },
];

/* ------------------------------------------------------------------ IOCF Test rules ------------------------------------------------------------------ */

/** Test batting digits: cut at 6, pad with 0, anything that is not 0-6 counts as 0 (BA1-BA4); repeats are allowed. */
export function testBatFix(text: string): number[] {
  const six = [...text.slice(0, 6)].map((c) => (/[0-6]/.test(c) ? Number(c) : 0));
  while (six.length < 6) six.push(0);
  return six;
}

export type TestBall = {
  n: number;
  bowl: number;
  bat: number;
  /** run: scored · zero: a free zero · excessSafe / excessOut: an excess zero and the result of its review · wicket: a matching non-zero digit · cancelled: never played */
  state: 'run' | 'zero' | 'excessSafe' | 'excessOut' | 'wicket' | 'cancelled';
  runs: number;
  /** the number of the zero in the over (1 to 6) */
  zeroNo?: number;
  /** the digits of the review, bowler first */
  review?: [number, number];
};

/**
 * One Test over. `used` zeros were already used earlier in the over (before a wicket). A zero up to the third is free; from the fourth it is an
 * excess zero and the umpire runs a review for it, in ball order: bowler and batsman each send 0 or 1 (`reviews[k]` for the k-th excess zero),
 * the same digit is OUT, different digits is SAFE with a dot ball. An OUT, like a wicket, cancels the runs and reviews of the later balls.
 */
export function testOver(bowlText: string, batText: string, used: number, reviews: [number, number][]) {
  const bowl = basicFix(bowlText);
  const bat = testBatFix(batText);
  const balls: TestBall[] = [];
  let zeros = Math.max(0, Math.min(3, used)); // a zero already used: only zeros on balls actually faced count
  let excess = 0;
  let runs = 0;
  let outOn: number | null = null;
  bat.forEach((d, i) => {
    const base = { n: i + 1, bowl: bowl[i], bat: d };
    if (outOn !== null) return balls.push({ ...base, state: 'cancelled', runs: 0 });
    if (d === 0) {
      zeros += 1;
      if (zeros <= 3) return balls.push({ ...base, state: 'zero', runs: 0, zeroNo: zeros });
      const review = reviews[excess] ?? [0, 1];
      excess += 1;
      if (review[0] === review[1]) {
        outOn = i + 1;
        return balls.push({ ...base, state: 'excessOut', runs: 0, zeroNo: zeros, review });
      }
      return balls.push({ ...base, state: 'excessSafe', runs: 0, zeroNo: zeros, review });
    }
    if (d === bowl[i]) {
      outOn = i + 1;
      return balls.push({ ...base, state: 'wicket', runs: 0 });
    }
    runs += d;
    return balls.push({ ...base, state: 'run', runs: d });
  });
  return { bowl, bat, balls, outOn, runs, excess, zerosAfter: zeros };
}

export const TEST_SECTIONS: Section[] = [
  {
    id: 'test-format',
    num: 1,
    title: 'Match Format',
    blurb: 'Three days, 40 overs a day, two innings for each team.',
    rules: [
      {
        code: 'TM',
        title: 'Test match format',
        points: [
          'Each Test match is played over 3 days.',
          'Each day has a scheduled allocation of 40 overs, shared by both teams: 120 overs in the match.',
          'Each team bats in two innings, so a Test has four innings in total.',
          'Each innings has a maximum of 10 wickets.',
          'Maximum 15 overs per bowler in one innings.',
          'Overs not used because an innings ended early carry on into the next innings that day.',
          'An over still running when a day ends is completed first.',
          'If the 120 overs are used up before a result, the match is a draw.',
        ],
      },
      {
        code: 'FO',
        title: 'Follow-on',
        points: [
          'The team that batted first may ask the other team to bat again at once only if its first-innings lead is 100 runs or more.',
          'With a lead of 99 runs or less the follow-on is not permitted.',
          'The decision is made by the captain of the leading team before the second innings starts, within a few minutes.',
          'If no decision is made in time, the teams bat in the normal order.',
        ],
      },
      {
        code: 'DC',
        title: 'Declarations',
        points: [
          'The batting captain may declare an innings closed only between overs, before the umpire asks for the bowling digits of the next over.',
          'A declared innings is complete, and the overs it did not use stay in the match.',
        ],
      },
    ],
  },
  {
    id: 'test-zeros',
    num: 2,
    title: 'Three Zeros Per Over',
    blurb: 'The batting team has three free zeros in every over, shared by all the batsmen who face it.',
    rules: [
      {
        code: 'Z',
        title: 'Zero allocation',
        points: [
          'The batting team may use a maximum of 3 zeros per over without a review.',
          'The allowance belongs to the whole over, not to one batsman.',
          'The count does not reset when a wicket falls: the incoming batsman may use only the zeros that are left.',
          'Only zeros on balls actually faced count. Zeros a dismissed batsman sent for balls never played are not counted.',
          'Zeros made by a correction or a penalty (BA1 padding, BA3, BA4) count like any other zero.',
          'In Test, a 000000 over is not legal: Test overrides L1, and it is three excess zeros.',
          'The allowance starts again with the next over.',
        ],
        examples: [{ label: 'Zeros in one over', lines: ['1st, 2nd and 3rd zero: free', '4th zero: excess zero, a Review', '5th zero: excess zero, another Review', '6th zero: excess zero, another Review'] }],
      },
      {
        code: 'ZW',
        title: 'Zero and wicket',
        points: [
          'A zero against a zero is never a wicket: the batsman is NOT OUT.',
          'A wicket is the first position where the bowler and the batsman send the same non-zero digit.',
          'A zero against 1 to 6, or 1 to 6 against a zero, is NOT OUT.',
        ],
        examples: [{ label: 'Key principle', lines: ['0 against 0: NOT OUT', '1 to 6 against the same digit: OUT', 'A matching zero is not a wicket; only a matching non-zero digit is.'] }],
      },
    ],
  },
  {
    id: 'test-review',
    num: 3,
    title: 'Excess Zeros and Reviews',
    blurb: 'Every zero after the third gives the bowling team a review, run by the umpire at the end of the over.',
    rules: [
      {
        code: 'RV',
        title: 'When a review happens',
        points: [
          'The 4th zero in an over is an excess zero, and so is every zero after it: each one is a separate review, with no limit of one per over.',
          'A review happens only if the batsman is still NOT OUT when that excess zero is played.',
          'If the batsman is dismissed before an excess zero, the dismissal stands and there is no review.',
          'Reviews are automatic: the umpire runs them at the end of the over, in ball order. The bowling team may waive a review.',
          'A review that comes out OUT is a wicket on the excess-zero ball: the runs and reviews of the later balls are cancelled, and the new batsman faces the rest of the over using the zeros that are left.',
        ],
      },
      {
        code: 'RP',
        title: 'Review procedure',
        points: [
          'The bowler privately sends the umpire 0 or 1.',
          'The umpire then asks the batsman to send 0 or 1 publicly.',
          'The same digit (0 + 0 or 1 + 1) is OUT, recorded on the original excess-zero ball.',
          'Different digits (0 + 1 or 1 + 0) is SAFE: the ball is a dot ball (0 runs) and play goes on.',
          'Only 0 and 1 are valid. A bowler’s missing, late or invalid digit means the review is lost and the batsman is SAFE.',
          'A batsman’s missing, late or invalid digit means the batsman is OUT.',
          'The umpire’s decision on a review is final.',
        ],
        examples: [{ label: 'Review results', lines: ['Bowler 0 + Batsman 0: OUT', 'Bowler 1 + Batsman 1: OUT', 'Bowler 0 + Batsman 1: SAFE, dot ball', 'Bowler 1 + Batsman 0: SAFE, dot ball'] }],
      },
    ],
  },
  {
    id: 'test-play',
    num: 4,
    title: 'Time, Suspensions and Results',
    blurb: 'When a match stops, how it ends and what the teams are paid in points.',
    rules: [
      {
        code: 'SU',
        title: 'Suspensions',
        points: [
          'If play stops because the umpire or a connection fails, it resumes at the same ball.',
          'If play cannot resume within the time the umpire sets, the match is rescheduled.',
          'Overs lost to a suspension are added to the third day.',
        ],
      },
      {
        code: 'PT',
        title: 'Match points',
        points: [
          'Match win: 12 points. Draw: 6 points each.',
          'Tie: 6 points each. Abandoned match: 3 points each, or a replay.',
          'Walkover: 12 points to the other team and 0 to the team that did not report, with no bonus points.',
          'Bonus +1: winning by an innings.',
          'Bonus +1: scoring 350 or more runs in an innings (even if the match is lost or drawn).',
          'Bonus +1: winning by 100 or more runs on the match total, with the opponents all out in both innings.',
          'The most a winning team can score is 15 points.',
        ],
        examples: [{ label: 'Best result', lines: ['Win 12 + innings victory 1 + 350 runs 1 + 100-run margin 1 = 15'] }],
      },
    ],
  },
];

/* ------------------------------------------------------------------ IOCF 100-ball and T10 / Club rules ------------------------------------------------------------------ */

/** 100 format, bowling: the Basic corrections with 5 digits an over (B1/B2 pad or cut at 5, B3/B4 to 0, B5 the 4th use of a digit to 0). */
export function hundredBowlFix(text: string): number[] {
  const five = [...text.slice(0, 5)].map((c) => (/[0-6]/.test(c) ? Number(c) : 0));
  while (five.length < 5) five.push(0);
  const seen: Record<number, number> = {};
  return five.map((d) => {
    seen[d] = (seen[d] ?? 0) + 1;
    return seen[d] > 3 ? 0 : d;
  });
}

/** 100 format, batting: pad or cut at 5, anything that is not 0-6 counts as 0; repeats are allowed. */
export function hundredBatFix(text: string): number[] {
  const five = [...text.slice(0, 5)].map((c) => (/[0-6]/.test(c) ? Number(c) : 0));
  while (five.length < 5) five.push(0);
  return five;
}

export const HUNDRED_SECTIONS: Section[] = [
  {
    id: 'hundred-format',
    num: 1,
    title: 'Match Format',
    blurb: '100 balls an innings, in 20 overs of 5 balls.',
    rules: [
      {
        code: '100',
        title: '100-ball format',
        points: [
          'Each team bats for 100 balls.',
          'Each over has 5 balls (5 digits): 20 overs of 5 balls in an innings.',
          'Maximum 10 wickets per innings.',
          'Maximum 4 overs per bowler in one innings, so a team needs at least 5 bowlers.',
          'Any Powerplay is decided by the home team.',
          'All the other Basic IOCF rules are followed.',
        ],
        examples: [{ label: 'An innings', lines: ['20 overs × 5 balls = 100 balls', '5 bowlers × 4 overs = 20 overs'] }],
      },
    ],
  },
  {
    id: 'hundred-digits',
    num: 2,
    title: 'Five Digits an Over',
    blurb: 'The Basic gameplay and corrections, read with 5 digits instead of 6.',
    rules: [
      {
        code: 'H1',
        title: 'Bowling and batting digits',
        points: [
          'The bowler privately sends 5 digits (0 to 6) to the umpire; then the batsman sends 5 digits (0 to 6) in the group chat.',
          'B1 / BA1: fewer than 5 digits: the missing ones count as 0. B2 / BA2: more than 5: only the first 5 count.',
          'B3, B4, BA3, BA4: a digit outside 0 to 6, a letter, a space or a symbol counts as 0, with the Basic warnings (W1).',
          'B5: a digit may not be used more than 3 times in an over (as in the Basic rules); the extra ones count as 0.',
          'The first position where the bowler’s and the batsman’s digit are the same and are 1 to 6 is a wicket. 0 against 0 is a safe ball.',
          'Runs are the unmatched batting digits before the wicket; with no match the batsman survives all 5 balls.',
        ],
        examples: [
          { label: 'B5 with 5 digits', lines: ['Sent 44442 → 44402 (the 4th 4 counts as 0)'] },
          { label: 'An over', lines: ['Bowler 12345, batsman 61345: ball 3 matches on 3: OUT, runs 6 + 1 = 7'] },
        ],
      },
      {
        code: 'H2',
        title: 'Everything else',
        points: [
          'Timing (T1, T2), the umpire’s duties (U1, UTR1), EC1, L1 and L2, warnings and the walkover work as in the Basic rules.',
          'Where the Basic rules count balls in an over, an over has 5 balls here: for T2, a bowler who misses the deadline gives 6 runs for each of the remaining balls (5 balls = 30 runs).',
        ],
      },
    ],
  },
];

export const CLUB_SECTIONS: Section[] = [
  {
    id: 'club-rules',
    num: 1,
    title: 'T10 and Club Format',
    blurb: 'The home team provides the rules; the Basic IOCF rules fill in the rest.',
    rules: [
      {
        code: 'HOME',
        title: 'The home team sets the rules',
        points: [
          'For a T10 match the home team provides the rules of the match.',
          'The same applies to the club format.',
          'Whatever the home team does not set is played by the Basic IOCF rules.',
          'As in the Basic rules, the umpire’s decisions are final.',
        ],
      },
      {
        code: 'BASIC',
        title: 'The Basic rules always apply',
        points: [
          'Digits, corrections and warnings: B1 to B8, BA1 to BA7 and W1.',
          'Timing: T1 and T2. The umpire’s duties: U1 and UTR1.',
          'Edge cases and legal scenarios (EC1, L1, L2) and the walkover rule.',
          'Fair play, transparency, integrity and respect.',
        ],
      },
    ],
  },
];
