// Builds the guide slides (PNG 1080x1350) from SVG with sharp. Run: node build.mjs   (from the project root: node "Registration Guide/_source/build.mjs")
import sharp from '../../node_modules/sharp/lib/index.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '..');
const logo = 'data:image/png;base64,' + readFileSync(join(out, '..', 'IOCF logo.png')).toString('base64');
const W = 1080, H = 1350, PX = 72, N = 15;
const F = "font-family=\"Helvetica Neue, Helvetica, Arial, sans-serif\"";
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const wrap = (text, size, width) => { // greedy wrap by estimated glyph width
  const max = Math.floor(width / (size * 0.53)); const words = String(text).split(' '); const lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > max) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur); return lines;
};
const txt = (x, y, lines, size, fill, { weight = 400, ls = 0, anchor = 'start', lh = 1.32 } = {}) =>
  lines.map((l, i) => `<text x="${x}" y="${y + i * size * lh}" font-size="${size}" fill="${fill}" font-weight="${weight}" letter-spacing="${ls}" text-anchor="${anchor}" ${F}>${esc(l)}</text>`).join('');
const RED = '#ff3d5a', GOLD = '#e8c25a', BONE = '#f4f1ec', MIST = '#a7a6ad', GREEN = '#6fd18e';

// each item draws at (x, y, w) and returns [svg, height]
const I = {
  tile: (t, s = '', hot = false) => (x, y, w) => { const tl = wrap(t, 30, w - 60); const sl = s ? wrap(s, 24, w - 60) : []; const h = 30 + tl.length * 40 + (sl.length ? 8 + sl.length * 32 : 0) + 14;
    return [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="20" fill="#16161d" stroke="${hot ? RED : '#3a3a44'}" stroke-width="${hot ? 4 : 2}"/>` + txt(x + 30, y + 58, tl, 30, BONE, { weight: 800, ls: 1, lh: 1.3 }) + txt(x + 30, y + 58 + (tl.length - 1) * 39 + 38, sl, 24, MIST), h + 18]; },
  field: (t, hot = false, arrow = false) => (x, y, w) => [`<rect x="${x}" y="${y}" width="${w}" height="72" rx="14" fill="#07070a" stroke="${hot ? RED : '#4a4a55'}" stroke-width="${hot ? 4 : 2}"/>` + txt(x + 24, y + 46, [t], 27, hot ? BONE : MIST) + (arrow ? txt(x + w - 30, y + 46, ['▾'], 27, BONE, { anchor: 'end' }) : ''), 90],
  row: (l, r = '', rcolor = MIST, pill = false) => (x, y, w) => { let s = `<rect x="${x}" y="${y}" width="${w}" height="64" rx="12" fill="#16161d"/>` + txt(x + 22, y + 42, [l], 27, BONE);
    if (pill) { const pw = r.length * 15 + 40; s += `<rect x="${x + w - pw - 14}" y="${y + 12}" width="${pw}" height="40" rx="20" fill="${pill === 'ok' ? '#1f5a34' : '#2e2e38'}"/>` + txt(x + w - 14 - pw / 2, y + 40, [r], 19, pill === 'ok' ? '#bff0cf' : '#d5d3d8', { weight: 800, ls: 2, anchor: 'middle' }); }
    else s += txt(x + w - 22, y + 42, [r], 26, rcolor, { anchor: 'end', weight: rcolor === MIST ? 400 : 800 }); return [s, 76]; },
  btns: (...b) => (x, y) => { let cx = x, s = ''; for (const [t, kind] of b) { const bw = t.length * 19 + 64; s += `<rect x="${cx}" y="${y}" width="${bw}" height="68" rx="14" fill="${kind === 'gold' ? GOLD : 'none'}" stroke="${kind === 'hot' ? RED : kind === 'gold' ? GOLD : '#6a6a75'}" stroke-width="${kind === 'hot' ? 5 : 2}"/>` + txt(cx + bw / 2, y + 44, [t], 23, kind === 'gold' ? '#1b1400' : BONE, { weight: 800, ls: 3, anchor: 'middle' }); cx += bw + 18; } return [s, 90]; },
  label: (t) => (x, y) => [txt(x, y + 24, [t], 22, MIST, { weight: 700, ls: 4 }), 44],
  big: (t, size = 44) => (x, y) => [txt(x, y + size, [t], size, BONE, { weight: 900 }), size + 24],
  small: (t) => (x, y, w) => { const l = wrap(t, 25, w); return [txt(x, y + 22, l, 25, MIST), l.length * 33 + 14]; },
  gap: (n) => () => ['', n],
  note: (t, tone = 'gold') => (x, y, w) => { const l = wrap(t, 29, w - 70); const h = l.length * 38 + 40; const c = tone === 'red' ? RED : tone === 'green' ? GREEN : GOLD;
    return [`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${c}" fill-opacity=".1"/><rect x="${x}" y="${y}" width="10" height="${h}" rx="5" fill="${c}"/>` + txt(x + 38, y + 46, l, 29, BONE), h + 24]; },
  check: (t) => (x, y, w) => { const l = wrap(t, 33, w - 90); const h = l.length * 44 + 34;
    return [`<circle cx="${x + 28}" cy="${y + 40}" r="22" fill="#e5132b"/>` + txt(x + 28, y + 50, ['✓'], 26, '#fff', { weight: 900, anchor: 'middle' }) + txt(x + 78, y + 48, l, 33, BONE) + `<line x1="${x}" x2="${x + w}" y1="${y + h}" y2="${y + h}" stroke="#2a2a33"/>`, h + 6]; },
};
const flow = (items, x, y, w) => { let s = ''; for (const it of items) { const [g, h] = it(x, y, w); s += g; y += h; } return [s, y]; };

function slide(n, step, titleLines, lead, mock, tail) {
  let y = 150, s = '';
  s += txt(PX, 98, ['IOCF · MLC 2027 & EEL 2027'], 22, MIST, { weight: 700, ls: 4 }) + `<image href="${logo}" x="${W - PX - 64}" y="50" width="64" height="64"/>`;
  if (step) { const sw = step.length * 17 + 56; s += `<rect x="${PX}" y="${y + 20}" width="${sw}" height="54" rx="27" fill="#e5132b"/>` + txt(PX + sw / 2, y + 56, [step], 23, '#fff', { weight: 800, ls: 4, anchor: 'middle' }); y += 94; } else y += 40;
  // title: array of [text, accent?] lines
  y += 74;
  for (const line of titleLines) { let tx = PX; let parts = ''; for (const [t, acc] of line) { parts += `<tspan fill="${acc ? RED : BONE}">${esc(t)}</tspan>`; } s += `<text x="${tx}" y="${y}" font-size="72" font-weight="900" xml:space="preserve" ${F}>${parts}</text>`; y += 82; }
  if (lead) { const l = wrap(lead, 33, W - 2 * PX); s += txt(PX, y + 14, l, 33, '#d5d3d8'); y += l.length * 44 + 18; }
  y += 14;
  if (mock) { const [inner, ye] = flow(mock, PX + 34, y + 70, W - 2 * PX - 68); s += `<rect x="${PX}" y="${y}" width="${W - 2 * PX}" height="${ye - y + 20}" rx="26" fill="#0e0e13" stroke="#2c2c35" stroke-width="2"/>` + [0, 1, 2].map((i) => `<circle cx="${PX + 44 + i * 28}" cy="${y + 34}" r="8" fill="#2a2a33"/>`).join('') + inner; y = ye + 20 + 30; }
  if (tail) { const [t, ye] = flow(tail, PX, y, W - 2 * PX); s += t; y = ye; }
  s += txt(PX, H - 60, ['PLAYER REGISTRATION GUIDE FOR BOARD MANAGERS'], 20, '#6d6c75', { ls: 3 }) + txt(W - PX, H - 60, [`${n} / ${N}`], 20, '#6d6c75', { ls: 3, anchor: 'end' });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><radialGradient id="g1" cx="85%" cy="0%" r="70%"><stop offset="0" stop-color="#e5132b" stop-opacity=".30"/><stop offset="1" stop-color="#e5132b" stop-opacity="0"/></radialGradient><radialGradient id="g2" cx="0%" cy="100%" r="60%"><stop offset="0" stop-color="#e5132b" stop-opacity=".15"/><stop offset="1" stop-color="#e5132b" stop-opacity="0"/></radialGradient></defs><rect width="${W}" height="${H}" fill="#07070a"/><rect width="${W}" height="${H}" fill="url(#g1)"/><rect width="${W}" height="${H}" fill="url(#g2)"/>${s}</svg>`;
}
const T = (a, b = '') => [[[a], ...(b ? [] : [])]]; // helper not used
const L = (...p) => p; // a line = list of [text, accent]
const t = (x) => [x, false], a = (x) => [x, true];
const ok = 'ok';

const slides = [
 slide(1, '', [L(t('Player')), L(t('Registration '), a('Guide'))], 'For board managers: register your players for MLC 2027 and EEL 2027.', [
   I.tile('MLC 2027', 'Major League Cricket · hosted by the USA Board'), I.tile('EEL 2027', 'Emirates Elite League · hosted by the UAE Board'), I.tile('Registration window', '28 – 31 December 2026 · India time', true)],
   [I.big('Swipe through 15 short steps →', 38)]),
 slide(2, 'BEFORE YOU START', [L(t('The rules in '), a('one page'))], '', null, [
   I.check('Registration is open 28 – 31 Dec 2026 (India time). Before and after, the page is locked.'), I.check("Only your board's registered players can be added."), I.check('A player can be registered for one league only: MLC or EEL, not both.'),
   I.check('Add at least one player. You send one list per league.'), I.check('Once sent, the list is locked. Only the IOCF admin can reopen it.'), I.check('Team Captains and Marquee Players are already placed, so they are not offered again.')]),
 slide(3, 'STEP 1', [L(t('Sign in to the')), L(a('Command Center'))], 'Use your board manager login for the IOCF Command Center.', [
   I.label('BOARD SIGN IN'), I.field('Username'), I.field('Password   ••••••••••', true), I.btns(['SIGN IN', 'gold'])], [I.note('Forgot the password? Ask the IOCF administrator. Never share it outside your board.')]),
 slide(4, 'STEP 2', [L(t('Open '), a('Franchise')), L(a('League Updates'))], 'On your board dashboard, find the module called All Franchise League Updates and tap it.', [
   I.tile('Your other modules', 'Series, statistics and so on'), I.tile('ALL FRANCHISE LEAGUE UPDATES', 'Major League Cricket 2027 · Emirates Elite League 2027', true)],
   [I.note('Do not see it? The module may be switched off for your board: ask the IOCF administrator.')]),
 slide(5, 'STEP 3', [L(t('Choose the '), a('league'))], 'Pick the league you are registering players for. Each league has its own list.', [
   I.label('FRANCHISE LEAGUE'), I.tile('MAJOR LEAGUE CRICKET 2027', 'Registration: send your players for this league.', true), I.tile('EMIRATES ELITE LEAGUE 2027', 'Registration: send your players for this league.')],
   [I.note('One player can be in only one of the two leagues. Decide who goes where before you start.', 'red')]),
 slide(6, 'STEP 4', [L(t('Open '), a('Registration'))], 'The page shows the dates and tells you whether registration is open.', [
   I.big('Registration'), I.note('Registration is open until 31 December 2026.', 'green'), I.tile('How it works', 'Add the players of your board one by one from your registered players, then press Send the list.')],
   [I.note('Seeing "Registration is not open"? You are outside 28 – 31 Dec. The fields stay disabled.', 'red')]),
 slide(7, 'STEP 5', [L(t('Add players '), a('one by one'))], 'Open the drop-down, choose a player, and he is added to your list.', [
   I.field('Choose a player…', true, true), I.row('Player A', 'choose'), I.row('Player B', 'choose'), I.row('Player C', 'choose'), I.small('Only players registered with your board appear here.')],
   [I.note("A name missing? He is already placed: in your other league's list, or as a team Captain or Marquee Player.")]),
 slide(8, 'STEP 6', [L(t('Check your '), a('list'))], 'Every player you add shows in the list. Wrong player? Press ✕ to remove him.', [
   I.label('YOUR LIST · 4 PLAYERS'), I.row('1.  Player A', '✕', RED), I.row('2.  Player B', '✕', RED), I.row('3.  Player C', '✕', RED), I.row('4.  Player D', '✕', RED)],
   [I.note('Take your time. Nothing goes to the IOCF until you press Send the list.')]),
 slide(9, 'STEP 7', [L(t('Not ready? '), a('Save a draft'))], 'A draft keeps your list safe so you can come back and finish it before 31 Dec.', [
   I.row('Your list', 'DRAFT', MIST, 'draft'), I.btns(['SEND THE LIST', 'gold'], ['SAVE DRAFT', 'hot']), I.note('"Draft saved. It has not been sent yet."', 'green')],
   [I.note('A draft is not a registration. The admin only sees lists that were sent.', 'red')]),
 slide(10, 'STEP 8', [L(t('Press '), a('Send the list'))], 'When your list is final, send it. A box asks you to confirm.', [
   I.tile('Send 12 players for Major League Cricket 2027 to the IOCF administrator?', 'The list is locked once sent.', true), I.btns(['SEND THE LIST', 'gold'], ['CANCEL', 'plain'])],
   [I.note('After sending you see "Sent to the IOCF administrator" with the date and time. That is your proof.')]),
 slide(11, 'AFTER SENDING', [L(t('Made a '), a('mistake?'))], 'A sent list cannot be edited by the board.', [
   I.row('Status', 'SENT · LOCKED', MIST, ok), I.row('Need a change?', 'Message the IOCF admin'), I.row('Admin presses', 'REOPEN', BONE), I.row('You edit, then', 'SEND AGAIN', BONE)],
   [I.note('Ask early. The admin can reopen your list, but you must send it again before 31 Dec.')]),
 slide(12, 'HOST BOARDS · USA & UAE', [L(t('Host boards: ')), L(a('Teams details'))], 'Hosts fill in the 8 teams first, then register their remaining players.', [
   I.tile('TEAM 1 of 8', 'Team name · Logo (PNG, JPEG or WebP)'), I.field("Captain: choose from your board's players", true), I.field("Marquee Player: choose from your board's players"), I.btns(['SAVE TEAM', 'gold'])],
   [I.note('One team per player. Captain and Marquee Player must be two different players of the host board.')]),
 slide(13, 'HOST BOARDS · DEADLINE', [L(t('Changes allowed until ')), L(a('28 December'))], 'Hosts can change a Captain, Marquee Player or Direct Signing only until registration starts.', [
   I.row('Until 28 Dec', 'CHANGE FREELY', MIST, ok), I.row('From 28 Dec', 'LOCKED', MIST, 'draft'), I.row('Team name and logo', 'ALWAYS EDITABLE', MIST, ok), I.row('IOCF admin', 'CAN ALWAYS CHANGE', MIST, ok)],
   [I.note('Direct Signing: a host team picks one player from another board. That board gets a request and taps Accept or Reject.')]),
 slide(14, 'OTHER BOARDS', [L(t('Got a Direct Signing')), L(a('request?'))], 'If a host team asks for one of your players, you see a badge on All Franchise League Updates.', [
   I.tile('Request from the USA Board', 'Team 3 wants Player X of your board.'), I.btns(['ACCEPT', 'gold'], ['REJECT', 'plain'])],
   [I.note('Accepting a Direct Signing earns your board 10,000 IOCF 2.0 credits, paid automatically. When rejecting you can add a reason.')]),
 slide(15, 'DONE', [L(t('Your '), a('checklist'))], '', null, [
   I.check('Signed in and opened All Franchise League Updates'), I.check('Chose the right league (a player is in one league only)'), I.check('Added every player from the drop-down'),
   I.check('Pressed Send the list before 31 Dec 2026'), I.check('Saw "Sent to the IOCF administrator"'), I.check('Answered any Direct Signing requests'), I.gap(20), I.note('Questions? Contact the IOCF administrator. Good luck at the auction!')]),
];
for (const [i, svg] of slides.entries()) await sharp(Buffer.from(svg)).png().toFile(join(out, `${String(i + 1).padStart(2, '0')}.png`));
console.log('built', slides.length);
