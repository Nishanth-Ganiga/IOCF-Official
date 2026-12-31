// The IOCF scoring engine (IOCF 2.0): an umpire types what the players SENT, and this works out every ball. Plain code with no imports, shared by
// the server (it is the only place that decides runs and wickets) and the browser (live preview while the umpire types), tested by the self-test.
//
// How an IOCF ball is decided (Basic rulebook): the bowler sends 6 digits (0-6), the batsman sends 6 digits (0-6). Ball k is a WICKET if the two
// digits at position k are equal and not 0 (0-0 is safe); otherwise the batsman scores his digit (0 = dot). The first matching position ends that
// batsman's turn: the rest of the over is played by the next batsman, who sends only the digits still needed (6 - balls already played), against the
// bowler's remaining digits.
//
//   OVER = { bowler, bowlRaw, bowlEvent?, parts: [ { batsman, batRaw, event?, bowler?, bowlRaw?, reviews? } ] }
//     bowlRaw / batRaw   exactly as received (bad digits, spaces, letters, too few / too many digits are corrected by the rulebook codes)
//     bowlEvent          'B6' edited bowling message / 'B8' deleted: the bowling digits are void, the batsman gets his runs
//     part.event         'T1' timed out | 'T2' bowler late (6 runs a remaining ball) | 'BA5' edited / 'BA7' deleted batting message (out on the first ball)
//                        | 'RH' retired hurt (not out)
//     part.bowlRaw / bowler  after a wicket the bowler sends new digits for the balls left (bowler = a replacement, if there is one)
//     part.reviews       Test: { <ball position>: [bowlerDigit 0|1, batsmanDigit 0|1] } for each excess-zero ball
//   scoreOver(cfg, innings, over) -> { ok, innings, over, notes } | { error } | { needs: 'batsman', remaining } | { needs: 'review', positions }
//
// FORMATS are presets of CONFIG: { format, overs, wickets, ballsPerOver, maxOversPerBowler, innings, ... }. Zero rules per format are in `overRules`.

export const FORMATS = {
  basic: { label: 'Basic', overs: 20, wickets: 10, ballsPerOver: 6, maxOversPerBowler: null, inningsEach: 1 },
  t20: { label: 'T20', overs: 20, wickets: 10, ballsPerOver: 6, maxOversPerBowler: 4, inningsEach: 1 },
  t10: { label: 'T10', overs: 10, wickets: 10, ballsPerOver: 6, maxOversPerBowler: 2, inningsEach: 1 },
  club: { label: 'Club', overs: 6, wickets: 6, ballsPerOver: 6, maxOversPerBowler: 2, noConsecutive: true, inningsEach: 1 },
  hundred: { label: '100 Ball', overs: 20, wickets: 10, ballsPerOver: 5, maxOversPerBowler: 4, inningsEach: 1 },
  odi: { label: 'ODI', overs: 50, wickets: 10, ballsPerOver: 6, maxOversPerBowler: 10, inningsEach: 1 },
  test: { label: 'Test', overs: 120, wickets: 10, ballsPerOver: 6, maxOversPerBowler: 15, inningsEach: 2 },
};
export const EVENTS = {
  T1: 'Timed out (the batsman is out, no ball is bowled)',
  T2: 'Bowler late (the batsman gets 6 runs for every remaining ball)',
  BA5: 'Edited batting message (out on the first ball)',
  BA7: 'Deleted batting message (out on the first ball)',
  RH: 'Retired hurt (not out)',
};
export const BOWL_EVENTS = { B6: 'Edited bowling message (void)', B8: 'Deleted bowling message (000000)' };

/** The full configuration of a match from a format preset and the overrides the administrator gave. */
export function makeConfig(format = 'basic', over = {}) {
  const base = FORMATS[format] ?? FORMATS.basic;
  const cfg = { format: FORMATS[format] ? format : 'basic', ...base, ...Object.fromEntries(Object.entries(over).filter(([, v]) => v !== undefined && v !== null && v !== '')) };
  for (const k of ['overs', 'wickets', 'ballsPerOver']) cfg[k] = Math.max(1, Math.floor(Number(cfg[k]) || base[k]));
  if (cfg.format === 'club') {
    // club series are 5/5, 6/6, 7/7 or 8/8: wickets equal overs unless the administrator says otherwise
    if (over.wickets === undefined || over.wickets === null || over.wickets === '') cfg.wickets = cfg.overs;
    cfg.homeRules = cleanHomeRules(over.homeRules, cfg.overs);
  }
  cfg.maxBalls = cfg.overs * cfg.ballsPerOver;
  cfg.maxBowlerBalls = cfg.maxOversPerBowler ? Math.floor(Number(cfg.maxOversPerBowler)) * cfg.ballsPerOver : null;
  return cfg;
}

/** The home board's Power Play rules of a club series: [{ from, to, bowlMin, batMin, batMax }] (overs 1-based, zeros per over). Invalid rows are dropped. */
export function cleanHomeRules(rules, overs = 8) {
  const out = [];
  for (const r of Array.isArray(rules) ? rules : []) {
    const from = Math.floor(Number(r?.from));
    const to = Math.floor(Number(r?.to));
    if (!(from >= 1) || !(to >= from) || to > overs) continue;
    const num = (v) => (v === undefined || v === null || v === '' ? null : Math.max(0, Math.min(6, Math.floor(Number(v)) || 0)));
    const row = { from, to, bowlMin: num(r.bowlMin) ?? 0, batMin: num(r.batMin) ?? 0, batMax: num(r.batMax) };
    if (row.bowlMin || row.batMin || row.batMax !== null) out.push(row);
  }
  return out;
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const nameKey = (s) => String(s ?? '').trim();

// ---------------------------------------------------------------- corrections of the messages

/** Turns non-zero digits into 0 from the last position backwards until the sequence has `need` zeros (the Power Play / quota correction). */
export function fixZeros(digits, need) {
  const d = [...digits];
  for (let i = d.length - 1; i >= 0 && d.filter((x) => x === 0).length < need; i--) if (d[i] !== 0) d[i] = 0;
  return d;
}

function readDigits(raw, n) {
  const chars = [...String(raw ?? '').trim()];
  const notes = [];
  const kept = chars.slice(0, n);
  if (chars.length > n) notes.push({ code: 'B2', text: `More than ${n} digits: only the first ${n} count.` });
  let bad3 = 0;
  let bad4 = 0;
  const digits = kept.map((ch) => {
    if (/^[0-6]$/.test(ch)) return Number(ch);
    if (/^[7-9]$/.test(ch)) bad3++;
    else bad4++;
    return 0;
  });
  if (kept.length < n) {
    notes.push({ code: 'B1', text: `Fewer than ${n} digits: the missing ones count as 0.` });
    while (digits.length < n) digits.push(0);
  }
  return { digits, notes, bad3, bad4, chars: kept };
}

/** The bowler's sequence for `n` balls after B1-B5 and the zero quota. `viol` says whether a B3/B4 message violation was found. */
export function normalizeBowling(raw, n = 6, { minZeros = 0 } = {}) {
  const r = readDigits(raw, n);
  const notes = r.notes.map((x) => ({ ...x }));
  if (r.bad3) notes.push({ code: 'B3', text: 'A digit outside 0-6 counts as 0.' });
  if (r.bad4) notes.push({ code: 'B4', text: 'A letter, space or symbol counts as 0.' });
  let digits = r.digits;
  // B5: a digit used more than 3 times (the extra ones become 0)
  const seen = {};
  digits = digits.map((d) => {
    if (d === 0) return 0;
    seen[d] = (seen[d] ?? 0) + 1;
    if (seen[d] > 3) {
      if (!notes.some((x) => x.code === 'B5')) notes.push({ code: 'B5', text: 'A digit used more than 3 times: the extra ones count as 0.' });
      return 0;
    }
    return d;
  });
  if (minZeros > 0 && digits.filter((x) => x === 0).length < minZeros) {
    digits = fixZeros(digits, minZeros);
    notes.push({ code: 'ZQ', text: `The sequence needs at least ${minZeros} zeros: the last digits were turned into 0.` });
  }
  return { digits, notes, violation: Boolean(r.bad3 || r.bad4) };
}

/** The batsman's digits for `n` remaining balls after BA1-BA4. */
export function normalizeBatting(raw, n = 6, { minZeros = 0 } = {}) {
  const r = readDigits(raw, n);
  const notes = r.notes.map((x) => ({ ...x, code: x.code.replace('B', 'BA') }));
  if (r.bad3) notes.push({ code: 'BA3', text: 'A digit outside 0-6 counts as 0.' });
  if (r.bad4) notes.push({ code: 'BA4', text: 'A letter, space or symbol counts as 0.' });
  let digits = r.digits;
  if (minZeros > 0 && digits.filter((x) => x === 0).length < minZeros) {
    digits = fixZeros(digits, minZeros);
    notes.push({ code: 'ZQ', text: `The batsman needs ${minZeros} zeros: the last digits were turned into 0.` });
  }
  return { digits, notes, violation: Boolean(r.bad3 || r.bad4) };
}

// ---------------------------------------------------------------- rules of an over by format

/**
 * The zero rules of over number `overNo` (1-based). innings.pp = { bowling: first over of the 5-over Bowling Powerplay | null, batting: ... } for ODI.
 *   bowlMin: the bowler's sequence needs at least this many zeros | batMin / batExact: the batsman's | batMax: more than this = OUT | death: ODI overs 41-50
 *   zeroCap: Test (3 zeros an over, extra ones are Review balls)
 */
export function overRules(cfg, overNo, innings) {
  const r = { bowlMin: 0, batMin: 0, batExact: null, batMax: null, death: false, zeroCap: null, label: '' };
  if (cfg.superOver) return r;
  const home = (cfg.homeRules ?? []).find((h) => overNo >= h.from && overNo <= h.to);
  if (home) Object.assign(r, { bowlMin: home.bowlMin, batMin: home.batMin, batMax: home.batMax, label: 'Power Play' });
  if (cfg.format === 't20' && overNo <= 6) Object.assign(r, { bowlMin: 2, label: 'Power Play' });
  if (cfg.format === 'test') r.zeroCap = 3;
  if (cfg.format === 'odi') {
    const pp = innings?.pp ?? {};
    if (overNo <= 10) Object.assign(r, { bowlMin: 4, batMin: 4, label: 'Mandatory Power Play' });
    else if (overNo <= 20) {
      if (pp.bowling && overNo >= pp.bowling && overNo < pp.bowling + 5) Object.assign(r, { batExact: 4, label: 'Bowling Power Play' });
      else r.batMax = 4;
    } else if (overNo <= 30) {
      if (pp.batting && overNo >= pp.batting && overNo < pp.batting + 5) Object.assign(r, { bowlMin: 2, batMax: 4, label: 'Batting Power Play' });
      else r.batMax = 4;
    } else if (overNo <= 40) r.batMax = 4;
    else Object.assign(r, { death: true, label: 'Death overs' });
  }
  return r;
}

/** What the umpire is told before an over: the rule label ('Power Play') and the zeros required. */
export function overInfo(cfg, overNo, innings) {
  const r = overRules(cfg, overNo, innings);
  return { overNo, powerplay: Boolean(r.label), label: r.label, bowlMin: r.bowlMin, batMin: r.batMin, batMax: r.batMax, batExact: r.batExact, zeroCap: r.zeroCap, death: r.death };
}

// ---------------------------------------------------------------- an innings

export function newInnings(cfg, { batting, bowling, target = null, no = 1 } = {}) {
  return {
    no, batting, bowling, target, runs: 0, wickets: 0, balls: 0, overs: [], batters: {}, bowlers: {}, order: [], fall: [], violations: {}, injured: [], retired: [],
    pp: { bowling: null, batting: null }, ended: false, endReason: null, declared: false, superOver: Boolean(cfg.superOver),
  };
}

const bat = (inn, name) => (inn.batters[name] ??= { name, runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, out: false, how: null, bowler: null, retired: false, at: null });
const bowl = (inn, name) => (inn.bowlers[name] ??= { name, balls: 0, runs: 0, wickets: 0, maidens: 0, dots: 0 });

function violate(inn, name, notes, code) {
  const n = (inn.violations[name] = (inn.violations[name] ?? 0) + 1);
  if (n === 1) notes.push({ code: 'W1', text: `${name}: official warning (${code}). A second violation makes the player INJURED for the rest of the match.` });
  else {
    if (!inn.injured.includes(name)) inn.injured.push(name);
    notes.push({ code: 'W1', text: `${name}: second violation (${code}): INJURED, out of the rest of the match (cannot bat or bowl).` });
  }
}

const isEnd = (cfg, inn) => inn.wickets >= cfg.wickets || inn.balls >= cfg.maxBalls || inn.declared || (inn.target !== null && inn.runs >= inn.target);
function endReason(cfg, inn) {
  if (inn.declared) return 'declared';
  if (inn.target !== null && inn.runs >= inn.target) return 'target reached';
  if (inn.wickets >= cfg.wickets) return 'all out';
  if (inn.balls >= cfg.maxBalls) return 'overs complete';
  return null;
}

/** Ends the innings by hand (a declaration in a Test, or the umpire stops it). */
export function endInnings(cfg, innings, reason = 'declared') {
  const inn = clone(innings);
  inn.ended = true;
  inn.endReason = reason;
  if (reason === 'declared') inn.declared = true;
  return inn;
}

/** The Powerplay windows of an ODI innings (the fielding team picks 5 continuous overs in 11-20, the batting team 5 in 21-30), set once. */
export function setPowerplay(cfg, innings, kind, start) {
  const inn = clone(innings);
  const lo = kind === 'bowling' ? 11 : 21;
  if (cfg.format !== 'odi') return { error: 'Power Play windows are only used in an ODI.' };
  if (!(kind === 'bowling' || kind === 'batting')) return { error: 'Choose the bowling or the batting Power Play.' };
  if (inn.pp[kind]) return { error: 'This Power Play was already chosen.' };
  if (!Number.isInteger(start) || start < lo || start > lo + 5) return { error: `The 5 overs must lie inside overs ${lo}-${lo + 9}.` };
  inn.pp[kind] = start;
  return { ok: true, innings: inn };
}

/**
 * Plays one over. Pure: the innings you pass in is not changed; a new one is returned. The same over can be submitted again with one more part
 * after a wicket (that is how the page asks for the new batsman's digits).
 */
export function scoreOver(cfg, innings, over) {
  if (innings.ended || isEnd(cfg, innings)) return { error: 'This innings is over.' };
  const inn = clone(innings);
  const n = cfg.ballsPerOver;
  const overNo = inn.overs.length + 1;
  const room = Math.min(n, cfg.maxBalls - inn.balls);
  const rules = overRules(cfg, overNo, inn);
  const notes = [];
  const bowler = nameKey(over?.bowler);
  if (!bowler) return { error: 'Choose the bowler.' };
  if (inn.injured.includes(bowler)) return { error: `${bowler} is injured and cannot bowl.` };
  const parts = Array.isArray(over?.parts) ? over.parts : [];
  if (!parts.length) return { error: 'Enter the batsman and his digits.' };
  const b0 = inn.bowlers[bowler]?.balls ?? 0;
  if (cfg.maxBowlerBalls && b0 + room > cfg.maxBowlerBalls && !over.allowQuota) return { error: `${bowler} may bowl at most ${cfg.maxOversPerBowler} overs in an innings.` };
  if (inn.overs.length && inn.overs[inn.overs.length - 1].bowler === bowler && cfg.noConsecutive) return { error: `${bowler} cannot bowl two overs in a row.` };

  // the bowler's first sequence (for all the balls of the over); a part with its own bowler replaces the digits from its first ball on
  const bw = normalizeBowling(over.bowlRaw, room, { minZeros: Math.min(rules.bowlMin, room) });
  notes.push(...bw.notes.map((x) => ({ ...x, who: bowler })));
  if (bw.violation) violate(inn, bowler, notes, 'B3/B4');
  let bowlDigits = bw.digits;
  const bowlerAt = new Array(room).fill(bowler);
  const void_ = over.bowlEvent === 'B6' || over.bowlEvent === 'B8';
  if (void_) notes.push({ code: over.bowlEvent, text: over.bowlEvent === 'B6' ? 'Edited bowling message: it is void, the batsman gets the runs of every ball.' : 'Deleted bowling message: counted as 000000, the batsman gets the runs.' });

  const balls = [];
  let used = 0;
  let wickets = 0;
  let runsOver = 0;
  let batZeros = 0;
  const reviewNeeds = [];
  const overBat = []; // names that batted in this over

  // ODI death overs: the zero penalties decide the whole over
  if (rules.death) {
    if (parts.length !== 1) return { error: 'In the Death overs (41-50) one batsman plays the whole over.' };
    const p = parts[0];
    const bn = nameKey(p.batsman);
    if (!bn) return { error: 'Choose the batsman.' };
    const st = bat(inn, bn);
    if (st.out || inn.injured.includes(bn)) return { error: `${bn} cannot bat.` };
    const tb = normalizeBatting(p.batRaw, room);
    notes.push(...tb.notes.map((x) => ({ ...x, who: bn })));
    if (tb.violation) violate(inn, bn, notes, 'BA3/BA4');
    const bz = void_ ? -1 : bowlDigits.indexOf(0);
    const tz = tb.digits.indexOf(0);
    if (bz !== -1 && (tz === -1 || bz <= tz)) {
      notes.push({ code: 'DEATH', text: 'Death overs: a zero in the bowling sequence gives 36 runs and no wicket.' });
      for (let i = 0; i < room; i++) balls.push({ pos: i, batsman: bn, bowler, bd: bowlDigits[i], td: tb.digits[i], runs: 6, out: false, kind: 'penalty' });
    } else if (tz !== -1) {
      notes.push({ code: 'DEATH', text: 'Death overs: a zero in the batting sequence is OUT on the last ball, with no runs.' });
      for (let i = 0; i < room; i++) balls.push({ pos: i, batsman: bn, bowler, bd: bowlDigits[i], td: tb.digits[i], runs: 0, out: i === room - 1, kind: i === room - 1 ? 'zero-out' : 'dot' });
    } else {
      for (let i = 0; i < room; i++) {
        const hit = !void_ && bowlDigits[i] === tb.digits[i];
        balls.push({ pos: i, batsman: bn, bowler, bd: bowlDigits[i], td: tb.digits[i], runs: hit ? 0 : tb.digits[i], out: hit, kind: hit ? 'wicket' : 'run' });
        if (hit) break;
      }
    }
    used = balls.length;
    overBat.push(bn);
  } else {
    for (let pi = 0; pi < parts.length && used < room; pi++) {
      const p = parts[pi];
      const remaining = room - used;
      if (used > 0 && (p.bowlRaw !== undefined || (p.bowler && nameKey(p.bowler) !== bowler))) {
        // after a wicket the bowler sends NEW digits for the balls that are left (the same bowler or a replacement)
        const nb = nameKey(p.bowler) || bowlerAt[used];
        if (inn.injured.includes(nb)) return { error: `${nb} is injured and cannot bowl.` };
        const rb = normalizeBowling(p.bowlRaw, remaining, { minZeros: Math.max(0, Math.min(rules.bowlMin - bowlDigits.slice(0, used).filter((x) => x === 0).length, remaining)) });
        notes.push(...rb.notes.map((x) => ({ ...x, who: nb })));
        if (rb.violation) violate(inn, nb, notes, 'B3/B4');
        bowlDigits = [...bowlDigits.slice(0, used), ...rb.digits];
        for (let i = used; i < room; i++) bowlerAt[i] = nb;
      }
      const bn = nameKey(p.batsman);
      if (!bn) return { error: 'Choose the batsman for the next balls.' };
      const st = bat(inn, bn);
      if (st.out) return { error: `${bn} is already out.` };
      if (inn.injured.includes(bn)) return { error: `${bn} is injured and cannot bat.` };
      if (st.retired && !over.allowReturn) st.retired = false;
      overBat.push(bn);
      const ev = p.event ?? null;
      if (ev === 'T1') {
        wickets++;
        notes.push({ code: 'T1', text: `${bn} is TIMED OUT (no ball is bowled).`, who: bn });
        balls.push({ pos: used, batsman: bn, bowler: bowlerAt[used] ?? bowler, runs: 0, out: true, kind: 'timed-out', noBall: true });
        if (inn.wickets >= cfg.wickets) break;
        continue;
      }
      if (ev === 'RH') {
        st.retired = true; st.how = 'retired hurt'; inn.retired.push(bn);
        notes.push({ code: 'RH', text: `${bn} retired hurt (not out; he may return at the end of the order).`, who: bn });
        balls.push({ pos: used, batsman: bn, bowler: bowlerAt[used] ?? bowler, runs: 0, out: false, kind: 'retired', noBall: true });
        continue;
      }
      if (ev === 'T2') {
        notes.push({ code: 'T2', text: `The bowler was late: ${bn} gets ${remaining * 6} runs for the ${remaining} remaining ball${remaining === 1 ? '' : 's'}.`, who: bowler });
        for (let i = 0; i < remaining; i++) balls.push({ pos: used + i, batsman: bn, bowler: bowlerAt[used + i], bd: null, td: null, runs: 6, out: false, kind: 'penalty' });
        used = room;
        break;
      }
      if (ev === 'BA5' || ev === 'BA7') {
        notes.push({ code: ev, text: ev === 'BA5' ? 'Edited batting message: out on the first ball.' : 'Deleted batting message: out on the first ball.', who: bn });
        balls.push({ pos: used, batsman: bn, bowler: bowlerAt[used], bd: bowlDigits[used], td: null, runs: 0, out: true, kind: 'invalid-out' });
        used += 1;
        wickets++;
        if (inn.wickets + wickets >= cfg.wickets) break;
        continue;
      }
      // normal part: the batsman's digits for the remaining balls
      let minZ = 0;
      if (rules.batMin) minZ = Math.max(0, rules.batMin - batZeros);
      if (rules.batExact) minZ = Math.max(0, rules.batExact - batZeros);
      const tb = normalizeBatting(p.batRaw, remaining, { minZeros: Math.min(minZ, remaining) });
      notes.push(...tb.notes.map((x) => ({ ...x, who: bn })));
      if (tb.violation) violate(inn, bn, notes, 'BA3/BA4');
      let out = false;
      const base = used;
      for (let i = 0; i < remaining; i++) {
        const pos = base + i;
        const td = tb.digits[i];
        const bd = bowlDigits[pos];
        let ball = { pos, batsman: bn, bowler: bowlerAt[pos], bd, td, runs: td, out: false, kind: td === 0 ? 'dot' : 'run' };
        if (td === 0) batZeros++;
        const overMax = rules.batMax !== null && batZeros > rules.batMax;
        const overExact = rules.batExact !== null && batZeros > rules.batExact;
        if (overMax || overExact) {
          notes.push({ code: 'ZMAX', text: `${bn} used more than ${rules.batExact ?? rules.batMax} zeros in the over: OUT.`, who: bn });
          ball = { ...ball, runs: 0, out: true, kind: 'zeros-out' };
        } else if (rules.zeroCap !== null && td === 0 && batZeros > rules.zeroCap) {
          const rv = p.reviews?.[pos] ?? p.reviews?.[String(pos)];
          if (!rv) { reviewNeeds.push(pos); balls.push({ ...ball, kind: 'review', pending: true }); continue; }
          const same = Number(rv[0]) === Number(rv[1]);
          ball = { ...ball, runs: 0, out: same, kind: same ? 'review-out' : 'review-safe', review: [Number(rv[0]), Number(rv[1])] };
          notes.push({ code: 'REVIEW', text: same ? `Review on ball ${pos + 1}: both sent ${rv[0]}: OUT.` : `Review on ball ${pos + 1}: ${rv[0]} v ${rv[1]}: SAFE (dot ball).`, who: bn });
        } else if (!void_ && bd === td && td !== 0) {
          ball = { ...ball, runs: 0, out: true, kind: 'wicket' };
        }
        balls.push(ball);
        used = pos + 1;
        if (ball.out) { out = true; break; }
      }
      used = Math.max(used, 0);
      if (out) {
        wickets++;
        if (inn.wickets + wickets >= cfg.wickets) break;
      } else break;
    }
  }

  if (reviewNeeds.length) return { needs: 'review', positions: reviewNeeds, balls };
  const last = balls.filter((b) => !b.noBall).length;
  const innEnds = inn.wickets + balls.filter((b) => b.out).length >= cfg.wickets;
  const remainingBalls = room - last;
  if (remainingBalls > 0 && !innEnds && !(inn.target !== null && inn.runs + balls.reduce((s, b) => s + b.runs, 0) >= inn.target)) {
    const lastBall = balls.filter((b) => !b.noBall).slice(-1)[0];
    if (lastBall?.out || parts.length === 0) return { needs: 'batsman', remaining: remainingBalls, balls, notes };
    return { needs: 'batsman', remaining: remainingBalls, balls, notes };
  }

  // apply the balls to the innings
  const oRecord = { no: overNo, bowler, bowlRaw: String(over.bowlRaw ?? ''), bowlDigits: bowlDigits.slice(0, room), bowlNotes: bw.notes, balls: [], runs: 0, wickets: 0, rule: rules.label };
  const bowlersTouched = new Set();
  for (const b of balls) {
    const st = bat(inn, b.batsman);
    if (!b.noBall) {
      st.balls += 1;
      st.runs += b.kind === 'penalty' ? b.runs : b.runs;
      if (b.kind !== 'penalty' && b.runs === 4) st.fours += 1;
      if (b.kind !== 'penalty' && b.runs === 6) st.sixes += 1;
      if (b.runs === 0) st.dots += 1;
      if (!inn.order.includes(b.batsman)) inn.order.push(b.batsman);
      const bw2 = bowl(inn, b.bowler);
      bw2.balls += 1;
      bw2.runs += b.runs;
      if (b.runs === 0) bw2.dots += 1;
      bowlersTouched.add(b.bowler);
      inn.balls += 1;
      inn.runs += b.runs;
      oRecord.runs += b.runs;
    } else if (!inn.order.includes(b.batsman)) inn.order.push(b.batsman);
    if (b.out) {
      st.out = true;
      st.how = b.kind === 'timed-out' ? 'timed out' : b.kind === 'invalid-out' ? 'invalid message' : b.kind === 'zeros-out' ? 'too many zeros' : b.kind === 'zero-out' ? 'zero in the Death overs' : b.kind === 'review-out' ? 'review' : 'bowled out';
      st.bowler = b.kind === 'timed-out' ? null : b.bowler;
      st.at = `${overNo - 1}.${b.pos + 1}`;
      if (b.kind !== 'timed-out') bowl(inn, b.bowler).wickets += 1;
      oRecord.wickets += 1;
      inn.wickets += 1;
      inn.fall.push({ runs: inn.runs, wicket: inn.wickets, batsman: b.batsman, over: `${overNo - 1}.${b.pos + (b.noBall ? 0 : 1)}` });
    }
    oRecord.balls.push({ pos: b.pos, batsman: b.batsman, bowler: b.bowler, bd: b.bd ?? null, td: b.td ?? null, runs: b.runs, out: b.out, kind: b.kind, ...(b.review ? { review: b.review } : {}) });
  }
  // a maiden: a whole over by one bowler with no run conceded
  if (bowlersTouched.size === 1 && last === n && oRecord.runs === 0) bowl(inn, bowler).maidens += 1;
  inn.overs.push(oRecord);
  if (isEnd(cfg, inn)) { inn.ended = true; inn.endReason = endReason(cfg, inn); }
  return { ok: true, innings: inn, over: oRecord, notes };
}

// ---------------------------------------------------------------- match results

/** The first innings of a side is `a`, etc. `innings` = [{ batting: 0|1, state }]. Returns { text, winner: 0|1|'tie'|'draw'|null, ... }. */
export function matchOutcome(cfg, teams, innings) {
  const tot = [0, 0];
  for (const i of innings) tot[i.batting] += i.state.runs;
  const done = innings.length && innings.every((i) => i.state.ended);
  if (cfg.format === 'test') {
    const need = cfg.inningsEach * 2;
    if (innings.length < need || !done) return { winner: null, text: null, totals: tot };
    if (tot[0] === tot[1]) return { winner: 'tie', text: 'Match tied', totals: tot };
    const w = tot[0] > tot[1] ? 0 : 1;
    const lastInn = innings[innings.length - 1];
    if (lastInn.batting === w) return { winner: w, text: `${teams[w]} won by ${cfg.wickets - lastInn.state.wickets} wicket${cfg.wickets - lastInn.state.wickets === 1 ? '' : 's'}`, totals: tot };
    return { winner: w, text: `${teams[w]} won by ${Math.abs(tot[0] - tot[1])} runs`, totals: tot };
  }
  if (innings.length < 2 || !done) return { winner: null, text: null, totals: tot };
  const first = innings[0];
  const second = innings[1];
  if (second.state.runs > first.state.runs) {
    const left = cfg.wickets - second.state.wickets;
    return { winner: second.batting, text: `${teams[second.batting]} won by ${left} wicket${left === 1 ? '' : 's'}`, totals: tot };
  }
  if (second.state.runs < first.state.runs) {
    const d = first.state.runs - second.state.runs;
    return { winner: first.batting, text: `${teams[first.batting]} won by ${d} run${d === 1 ? '' : 's'}`, totals: tot };
  }
  return { winner: 'tie', text: 'Scores level: Super Over', totals: tot };
}

/** The Super Over configuration: one over, 2 wickets, no Power Play. */
export function superOverConfig(cfg) {
  return makeConfig('basic', { overs: 1, wickets: 2, ballsPerOver: cfg.ballsPerOver, maxOversPerBowler: 1, superOver: true, inningsEach: 1 });
}

// ---------------------------------------------------------------- statistics (the same columns as the scorer's CSV)

const r1 = (n) => Math.round(n * 10) / 10;
/** One row per player of the innings given, in the order of FIELD_NAMES (scorerCsv.mjs): name, team, matches, pom, batInn, ... runOuts. */
export function statTallies(teams, innings, { pom = null } = {}) {
  const people = new Map();
  const who = (name, team) => {
    const k = `${team}|${name}`;
    if (!people.has(k)) people.set(k, { name, team, batInn: 0, runs: 0, balls: 0, notOuts: 0, fours: 0, sixes: 0, thirties: 0, fifties: 0, hundreds: 0, hs: null, hsN: -1, hsNot: false, most6: 0, most4: 0, fast50: null, fast100: null, bowlInn: 0, wickets: 0, rc: 0, mai: 0, bb: 0, dots: 0, best: null, three: 0, five: 0 });
    return people.get(k);
  };
  for (const i of innings) {
    if (i.state.superOver) continue; // a Super Over decides the result only: its runs and wickets are not player statistics
    const battingTeam = teams[i.batting];
    const bowlingTeam = teams[1 - i.batting];
    // balls to reach 50 / 100, from the over records
    const tally = {};
    for (const o of i.state.overs) for (const b of o.balls) {
      if (b.kind === 'timed-out' || b.kind === 'retired') continue;
      const t = (tally[b.batsman] ??= { runs: 0, balls: 0, f50: null, f100: null });
      t.balls += 1;
      t.runs += b.runs;
      if (t.runs >= 50 && t.f50 === null) t.f50 = t.balls;
      if (t.runs >= 100 && t.f100 === null) t.f100 = t.balls;
    }
    for (const b of Object.values(i.state.batters)) {
      if (!i.state.order.includes(b.name)) continue;
      const p = who(b.name, battingTeam);
      p.batInn += 1;
      p.runs += b.runs;
      p.balls += b.balls;
      if (!b.out) p.notOuts += 1;
      p.fours += b.fours;
      p.sixes += b.sixes;
      if (b.runs >= 100) p.hundreds += 1;
      else if (b.runs >= 50) p.fifties += 1;
      else if (b.runs >= 30) p.thirties += 1;
      if (b.runs > p.hsN || (b.runs === p.hsN && !b.out && !p.hsNot)) { p.hsN = b.runs; p.hsNot = !b.out; }
      p.most6 = Math.max(p.most6, b.sixes);
      p.most4 = Math.max(p.most4, b.fours);
      const t = tally[b.name];
      if (t?.f50 && (p.fast50 === null || t.f50 < p.fast50)) p.fast50 = t.f50;
      if (t?.f100 && (p.fast100 === null || t.f100 < p.fast100)) p.fast100 = t.f100;
    }
    for (const w of Object.values(i.state.bowlers)) {
      const p = who(w.name, bowlingTeam);
      p.bowlInn += 1;
      p.wickets += w.wickets;
      p.rc += w.runs;
      p.mai += w.maidens;
      p.bb += w.balls;
      p.dots += w.dots;
      if (w.wickets >= 3) p.three += 1;
      if (w.wickets >= 5) p.five += 1;
      if (!p.best || w.wickets > p.best[0] || (w.wickets === p.best[0] && w.runs < p.best[1])) p.best = [w.wickets, w.runs];
    }
  }
  for (const p of people.values()) p.matches = 1, p.pom = p.name === pom ? 1 : 0;
  return [...people.values()];
}

const SUM = ['batInn', 'runs', 'balls', 'notOuts', 'fours', 'sixes', 'thirties', 'fifties', 'hundreds', 'bowlInn', 'wickets', 'rc', 'mai', 'bb', 'dots', 'three', 'five', 'matches', 'pom'];
/** Adds the tallies of several matches into one tally per player (name + team): sums, the best of the highs, the fastest of the quickest. */
export function mergeTallies(lists) {
  const all = new Map();
  for (const list of lists) for (const p of list) {
    const k = `${p.team}|${p.name}`;
    const q = all.get(k);
    if (!q) { all.set(k, JSON.parse(JSON.stringify(p))); continue; }
    for (const f of SUM) q[f] += p[f];
    if (p.hsN > q.hsN || (p.hsN === q.hsN && p.hsNot && !q.hsNot)) { q.hsN = p.hsN; q.hsNot = p.hsNot; }
    q.most6 = Math.max(q.most6, p.most6);
    q.most4 = Math.max(q.most4, p.most4);
    for (const f of ['fast50', 'fast100']) if (p[f] && (!q[f] || p[f] < q[f])) q[f] = p[f];
    if (p.best && (!q.best || p.best[0] > q.best[0] || (p.best[0] === q.best[0] && p.best[1] < q.best[1]))) q.best = p.best;
  }
  return [...all.values()];
}

/** One row per player in the order of FIELD_NAMES (scorer CSV): name, team, matches, pom, batInn, ... runOuts. */
export function rowsOfTallies(list) {
  const out = [];
  for (const p of list) {
    const outs = p.batInn - p.notOuts;
    out.push([
      p.name, p.team, p.matches, p.pom, p.batInn, p.runs, outs > 0 ? r1(p.runs / outs) : p.runs, p.balls ? r1((p.runs / p.balls) * 100) : 0,
      p.thirties, p.fifties, p.hundreds, p.hsN >= 0 ? `${p.hsN}${p.hsNot ? '*' : ''}` : '', p.sixes, p.fours, p.balls, p.notOuts, p.most6, p.most4,
      p.fast50 ? `50 (${p.fast50})` : '', p.fast100 ? `100 (${p.fast100})` : '', p.bowlInn, p.wickets, p.rc, p.mai,
      p.wickets ? r1(p.rc / p.wickets) : 0, p.wickets ? r1(p.bb / p.wickets) : 0, p.bb ? r1((p.rc / p.bb) * 6) : 0, p.three, p.five,
      p.best ? `${p.best[0]}-${p.best[1]}` : '', p.bb, p.dots, 0, 0, 0,
    ]);
  }
  return out;
}
export const statRows = (teams, innings, o) => rowsOfTallies(statTallies(teams, innings, o));

/** A readable over line for the scoreboard, e.g. "1 4 W 0 6 2" (W = wicket, - = penalty ball counted as runs). */
export const overLine = (o) => o.balls.map((b) => (b.out ? 'W' : b.kind === 'retired' ? 'RH' : String(b.runs))).join(' ');
export const oversText = (cfg, balls) => `${Math.floor(balls / cfg.ballsPerOver)}.${balls % cfg.ballsPerOver}`;

// ---------------------------------------------------------------- Man of the Match suggestions

/** The best three players of a match (the umpire picks): 1 point a run, 20 a wicket, 2 a four, 4 a six, 5 a maiden, 1 a dot ball bowled / 10 a win. */
export function momSuggestions(teams, innings, winner = null) {
  const pts = new Map();
  const add = (name, team, n) => {
    const k = `${team}|${name}`;
    const p = pts.get(k) ?? { name, team, points: 0 };
    p.points += n;
    pts.set(k, p);
  };
  for (const i of innings) {
    if (i.state.superOver) continue;
    for (const b of Object.values(i.state.batters)) if (i.state.order.includes(b.name)) add(b.name, teams[i.batting], b.runs + b.fours * 2 + b.sixes * 4);
    for (const w of Object.values(i.state.bowlers)) add(w.name, teams[1 - i.batting], w.wickets * 20 + w.maidens * 5 + Math.floor(w.dots / 2));
  }
  const list = [...pts.values()].map((p) => ({ ...p, points: p.points + (winner !== null && winner !== 'tie' && teams[winner] === p.team ? 10 : 0) }));
  return list.sort((a, b) => b.points - a.points || a.name.localeCompare(b.name)).slice(0, 3);
}
