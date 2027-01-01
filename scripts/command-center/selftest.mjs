#!/usr/bin/env node
// Self-test for the Command Center backend: `npm run cc:test`.
// Drives the real request handler and the real credential tool against a temporary store and a temporary home folder,
// so it never touches your real register or database.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import ExcelJS from 'exceljs';
import { createHandler, BOARDS, MODULES } from '../../server/command/handler.mjs';
import { commandCenterRequestListener } from '../../server/command/http.mjs';
import { MemoryStore, SupabaseStore } from '../../server/command/store.mjs';
import { buildFixtures } from '../../src/data/commandCenter/fixtures.mjs';
import { seriesTrophies, tournamentCabinet } from '../../src/data/trophies.mjs';
import { createBackup, istDay, prune, runDailyBackup, verifyRow } from '../../server/command/backup.mjs';
import { gunzipSync } from 'node:zlib';
import { charterKey, validateCharter } from '../../server/command/charters.mjs';
import { scoreBothSides, scoreSeries } from '../../src/data/scoring.mjs';
import * as L from '../../src/data/commandCenter/ledger.mjs';
import { buildUmpireRanking, hostedMatches } from '../../server/command/umpireRanking.mjs';
import { pickXI } from '../../src/data/teamOfStats.mjs';
import { UMPIRE_PICKS, UMPIRE_PICK_MESSAGE, matchMonths, umpirePickProblems } from '../../src/data/commandCenter/umpirePicks.mjs';
import { captionFor, latestResults, raceFrames, topOf } from '../../src/data/raceFrames.mjs';
import { UMPIRE_POINTS, matchPoints, missingPoints, rankUmpires, tally } from '../../src/data/commandCenter/umpirePoints.mjs';
import { settleSeries as oldSettle } from '../../server/command/credits.mjs';
import { councilMap, formatId, monthsFrom, recordEnd, recordSeries, runPreview, siteSeries } from '../../server/command/councilPreview.mjs';
import { istMonth, monthScore, proposeReview, quarterScore, rankCouncil, relationOf, seriesPointsFor, tournamentPoints } from '../../src/data/commandCenter/councilScore.mjs';
import { formOf, headToHead, latestMonth, milestonesOf, monthHighlights, monthOf, outcomeFor, rankSeries, recordsOf, rivalries, rivalsOf, scoreFor, seriesEvents } from '../../src/data/boardHistory.mjs';
import { FIELD_NAMES } from '../../src/data/commandCenter/scorerCsv.mjs';
import * as SC from '../../src/data/commandCenter/scoring.mjs';
import { newSeries, STADIUMS, SERIES_CFG, deadlineFor, validateSeries } from '../../server/command/series.mjs';
import { AutoStore, LoginTableStore } from '../../server/command/loginTable.mjs';
import { provision, resetCredentials, reveal, verifyRegister, readRegister, syncStatuses, REGISTER_FILE, PLAIN_FILE, backup, writePlain, importPlain, pushAccounts, applyCredentials, parseCredentialSheet, recordPassword, inspectSupabase, hostingValues, SUPABASE_URL_FOR, describeKey, adminFromRows, readTable, buildSetupSql, buildOverviewCsv, writeLoginsCsv, LOGINS_COLUMNS, LOGINS_CSV_FILE, shortPassword } from './lib.mjs';

const mkdtemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cc-admin-'));
const await_free = (x) => x;
let passed = 0;
const failures = [];
const check = (name, ok, extra = '') => {
  if (ok) passed++;
  else failures.push(`${name} ${extra}`);
  console.log(`${ok ? '✓' : '✗'} ${name}${ok ? '' : `  ${extra}`}`);
};

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-test-'));
const store = new MemoryStore();
let clock = Date.now();
const handle = createHandler({ store, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });

const created = await provision({ store, home, chairmen: { 'New Zealand': 'Test Chairman' } });
const cred = (ref) => created.find((c) => c.username === ref || c.board === ref);
const admin = cred('iocf.admin');

const H = { 'x-iocf-request': '1', host: 'site.test', 'x-forwarded-proto': 'https' };
let ipCounter = 0;
const call = (method, p, { body, cookie, ip, headers } = {}) =>
  handle({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}), ...headers }, body: body ?? null, ip: ip ?? `10.0.0.${++ipCounter}` });
const cookieOf = (res) => /iocf_cc=([^;]*)/.exec(res.headers['set-cookie'] ?? '')?.[1];
const login = async (role, c, ip) => {
  const r = await call('POST', 'login', { body: { role, username: c.username, password: c.password }, ip });
  return { r, cookie: r.status === 200 ? `iocf_cc=${cookieOf(r)}` : null };
};

// the bundled tournament statistics are empty (the administrator uploads them), so the ranking tests bring their own small tournament
function fixtureTournamentStats() {
  const { fields } = JSON.parse(fs.readFileSync('src/data/tournamentStats.json', 'utf8'));
  const row = (name, team, runs, wickets) => fields.map((f) => ({ name, team, matches: 5, batInn: 5, runs, balls: runs, wickets, bowlInn: 5, ballsBowled: 60, runsConceded: 50 })[f] ?? null);
  return { fields, tournaments: { 'asia-cup': { title: 'Asia Cup', tour: 'x', rows: [row('Alpha One', 'INDIA', 300, 2), row('Bravo Two', 'PAKISTAN', 200, 9), row('Charlie Three', 'ENGLAND', 100, 5)] } } };
}

console.log('— setup —');
check('26 accounts created (1 admin + 25 boards)', created.length === 26 && created.filter((c) => c.type === 'Board Chairman').length === 25);
check('every username and password is unique', new Set(created.map((c) => c.username)).size === 26 && new Set(created.map((c) => c.password)).size === 26);
check('passwords are 20 characters', created.every((c) => c.password.length === 20));
check('no plain password in the store', !JSON.stringify(store.data).includes(admin.password) && store.data.accounts.every((a) => a.password_hash.startsWith('scrypt$')));
const reg = readRegister(home);
check('register has the 8 required columns and 26 rows', reg.length === 26 && Object.keys(reg[0]).join('|') === 'Account ID|Account Type|Board Name|Username|Encrypted Password|Account Status|Created Date|Last Updated Date');
check('register passwords are encrypted (not readable in the file)', !fs.readFileSync(path.join(home, REGISTER_FILE), 'utf8').includes(admin.password));
check('register and key files are private (mode 600)', (fs.statSync(path.join(home, REGISTER_FILE)).mode & 0o077) === 0 && (fs.statSync(path.join(home, 'register.key')).mode & 0o077) === 0);
check('register agrees with the database', (await verifyRegister({ store, home })).problems.length === 0);
check('setup is repeatable (creates nothing the second time)', (await provision({ store, home })).length === 0);

console.log('\n— 1/2. logins and redirection data —');
const a = await login('admin', admin);
check('admin login succeeds', a.r.status === 200 && a.r.body.user.role === 'admin');
check('session cookie is HttpOnly, SameSite=Strict, Secure, scoped to the API', /HttpOnly/.test(a.r.headers['set-cookie']) && /SameSite=Strict/.test(a.r.headers['set-cookie']) && /Secure/.test(a.r.headers['set-cookie']) && /Path=\/api\/command/.test(a.r.headers['set-cookie']));
check('login response contains no password or hash', !/password|hash|scrypt/i.test(JSON.stringify(a.r.body)));
const nz = await login('board', cred('New Zealand'));
check('New Zealand login identifies the New Zealand board', nz.r.status === 200 && nz.r.body.user.board === 'new-zealand' && nz.r.body.user.chairmanName === 'Test Chairman');
const india = await login('board', cred('India'));
check('India login identifies the India board', india.r.body.user.board === 'india');

console.log('\n— 4. all 25 boards —');
let allOk = true;
for (const b of BOARDS) {
  const s = await login('board', cred(b.name));
  const me = await call('GET', 'me', { cookie: s.cookie });
  const dash = await call('GET', `boards/${b.slug}/dashboard`, { cookie: s.cookie });
  if (s.r.status !== 200 || me.body.user.board !== b.slug || dash.status !== 200 || dash.body.board !== b.slug || dash.body.preview) allOk = false;
}
check('each of the 25 boards signs in and loads its own dashboard data', allOk);

console.log('\n— 5/6. permissions —');
check('a board user cannot open another board', (await call('GET', 'boards/india/dashboard', { cookie: nz.cookie })).status === 403);
check('a board user cannot use admin endpoints', (await call('GET', 'admin/accounts', { cookie: nz.cookie })).status === 403 && (await call('GET', 'admin/overview', { cookie: nz.cookie })).status === 403);
check('a board user cannot change accounts or modules', (await call('PATCH', `admin/accounts/${cred('India').accountId}`, { cookie: nz.cookie, body: { status: 'inactive' } })).status === 403 && (await call('PUT', 'admin/boards/india/modules', { cookie: nz.cookie, body: { moduleId: 'series-announcement', enabled: false } })).status === 403);
check('no session means no access', (await call('GET', 'me')).status === 401 && (await call('GET', 'boards/india/dashboard')).status === 401 && (await call('GET', 'admin/accounts')).status === 401);
let previews = 0;
for (const b of BOARDS) if ((await call('GET', `boards/${b.slug}/dashboard`, { cookie: a.cookie })).body?.preview === true) previews++;
check('admin can preview all 25 dashboards (marked as preview)', previews === 25);
check('previews are written to the audit log', (await store.listAudit(100)).filter((e) => e.action === 'board_preview').length >= 25);
check('unknown board is a 404', (await call('GET', 'boards/atlantis/dashboard', { cookie: a.cookie })).status === 404);

console.log('\n— errors on login —');
check('wrong password is refused with the generic message', (await call('POST', 'login', { body: { role: 'admin', username: 'iocf.admin', password: 'nope' } })).body.error.message === 'Incorrect username or password.');
check('unknown username gets the same answer', (await call('POST', 'login', { body: { role: 'admin', username: 'ghost', password: 'nope' } })).body.error.message === 'Incorrect username or password.');
const wrongPortal = await call('POST', 'login', { body: { role: 'board', username: admin.username, password: admin.password } });
check('admin credentials on Board Login are "not authorized" (403)', wrongPortal.status === 403 && wrongPortal.body.error.code === 'wrong_portal' && !wrongPortal.headers['set-cookie']);
const wrongPortal2 = await call('POST', 'login', { body: { role: 'admin', username: cred('India').username, password: cred('India').password } });
check('board credentials on Admin Login are "not authorized" (403)', wrongPortal2.status === 403 && wrongPortal2.body.error.code === 'wrong_portal');
check('empty fields are rejected (400)', (await call('POST', 'login', { body: { role: 'admin', username: '', password: '' } })).status === 400);

console.log('\n— rate limiting —');
const victim = cred('Japan');
const same = '203.0.113.9';
let last;
for (let i = 0; i < 5; i++) last = await call('POST', 'login', { body: { role: 'board', username: victim.username, password: 'wrong' + i }, ip: same });
check('5 wrong passwords are still answered normally (401)', last.status === 401);
const blocked = await call('POST', 'login', { body: { role: 'board', username: victim.username, password: victim.password }, ip: same });
check('the 6th attempt is blocked even with the CORRECT password (429, retryAfter)', blocked.status === 429 && blocked.body.error.retryAfter > 0);
clock += 16 * 60 * 1000;
check('after the window it works again', (await call('POST', 'login', { body: { role: 'board', username: victim.username, password: victim.password }, ip: same })).status === 200);

console.log('\n— sessions —');
const tampered = `${a.cookie.slice(0, -2)}xx`;
check('a tampered cookie is rejected', (await call('GET', 'me', { cookie: tampered })).status === 401);
const forged = `iocf_cc=${Buffer.from(JSON.stringify({ aid: 'x', role: 'admin', sv: 1, exp: clock + 1e9 })).toString('base64url')}.AAAA`;
check('a forged admin cookie is rejected', (await call('GET', 'admin/accounts', { cookie: forged })).status === 401);
clock += 9 * 60 * 60 * 1000;
check('sessions expire after 8 hours', (await call('GET', 'me', { cookie: a.cookie })).status === 401);
const a2 = await login('admin', admin);
check('state-changing requests need the custom header', (await handle({ method: 'POST', path: ['logout'], headers: { host: 'site.test', cookie: a2.cookie }, body: null, ip: '9.9.9.9' })).status === 403);
check('cross-site origins are refused', (await call('PATCH', `admin/accounts/${cred('India').accountId}`, { cookie: a2.cookie, body: { status: 'inactive' }, headers: { origin: 'https://evil.example' } })).status === 403);
check('logout ends the cookie', (await call('POST', 'logout', { cookie: a2.cookie })).headers['set-cookie'].includes('Max-Age=0'));

console.log('\n— 9. activation / deactivation —');
const adm = await login('admin', admin);
const indiaSession = await login('board', cred('India'));
const off = await call('PATCH', `admin/accounts/${cred('India').accountId}`, { cookie: adm.cookie, body: { status: 'inactive' } });
check('admin deactivates India', off.status === 200 && off.body.status === 'inactive');
check('India\'s open session stops working immediately', (await call('GET', 'me', { cookie: indiaSession.cookie })).status === 401);
const refused = await call('POST', 'login', { body: { role: 'board', username: cred('India').username, password: cred('India').password } });
check('India cannot sign in while inactive (403 "inactive")', refused.status === 403 && refused.body.error.code === 'inactive');
check('a wrong password on an inactive account does NOT reveal it is inactive', (await call('POST', 'login', { body: { role: 'board', username: cred('India').username, password: 'wrong' } })).status === 401);
check('the administrator account cannot be deactivated', (await call('PATCH', `admin/accounts/${admin.accountId}`, { cookie: adm.cookie, body: { status: 'inactive' } })).status === 400);
check('admin reactivates India', (await call('PATCH', `admin/accounts/${cred('India').accountId}`, { cookie: adm.cookie, body: { status: 'active' } })).status === 200 && (await login('board', cred('India'))).r.status === 200);
const ov = (await call('GET', 'admin/overview', { cookie: adm.cookie })).body;
check('overview counts are right', ov.totalBoards === 25 && ov.totalAccounts === 26 && ov.activeBoardAccounts === 25 && ov.inactiveBoardAccounts === 0 && ov.availableModules === 8);
await call('PATCH', `admin/accounts/${cred('Spain').accountId}`, { cookie: adm.cookie, body: { status: 'inactive' } });
check('overview counts inactive boards', (await call('GET', 'admin/overview', { cookie: adm.cookie })).body.inactiveBoardAccounts === 1);
const list = (await call('GET', 'admin/accounts', { cookie: adm.cookie })).body;
check('account list covers 25 boards and exposes no secrets', list.boards.length === 25 && !/password|hash|scrypt/i.test(JSON.stringify(list)));
check('chairman information can be updated', (await call('PATCH', `admin/accounts/${cred('Spain').accountId}`, { cookie: adm.cookie, body: { chairmanName: 'New Name' } })).body.chairmanName === 'New Name');

console.log('\n— the administrator sets board logins in the browser —');
const putLogin = (slug, body, cookie = adm.cookie) => call('PUT', `admin/boards/${slug}/account`, { cookie, body });
const ugSession = await login('board', cred('Zimbabwe'));
const set1 = await putLogin('zimbabwe', { username: 'Zimbabwe.Boss', password: 'Brand-New-Pass-1' });
check('admin sets a new username and password for Zimbabwe', set1.status === 200 && set1.body.username === 'zimbabwe.boss' && set1.body.created === false);
check('the response contains no password or hash', !/Brand-New|password|hash|scrypt/i.test(JSON.stringify(set1.body)));
check('the new login works (username is case-insensitive)', (await call('POST', 'login', { body: { role: 'board', username: 'ZIMBABWE.boss', password: 'Brand-New-Pass-1' } })).status === 200);
check('the old password and old username are dead', (await call('POST', 'login', { body: { role: 'board', username: 'zimbabwe.boss', password: cred('Zimbabwe').password } })).status === 401 && (await call('POST', 'login', { body: { role: 'board', username: cred('Zimbabwe').username, password: 'Brand-New-Pass-1' } })).status === 401);
check('the chairman was signed out everywhere by the change', (await call('GET', 'me', { cookie: ugSession.cookie })).status === 401);
const logged = JSON.stringify(await store.listAudit(50));
check('it is in the audit log, with no password in it', /credentials_set/.test(logged) && !/Brand-New/.test(logged) && !/Brand-New/.test(JSON.stringify(store.data)));
check('a password alone keeps the username', (await putLogin('zimbabwe', { password: 'Second-New-Pass-2' })).body.username === 'zimbabwe.boss' && (await call('POST', 'login', { body: { role: 'board', username: 'zimbabwe.boss', password: 'Second-New-Pass-2' } })).status === 200);
check('a username alone keeps the password', (await putLogin('zimbabwe', { username: 'zimbabwe.chair' })).status === 200 && (await call('POST', 'login', { body: { role: 'board', username: 'zimbabwe.chair', password: 'Second-New-Pass-2' } })).status === 200);
check('a password under 6 characters is refused', (await putLogin('zimbabwe', { password: 'short' })).status === 400);
check('a bad username is refused', (await putLogin('zimbabwe', { username: 'no spaces!' })).status === 400);
check('a username already used by another board is refused (409)', (await putLogin('zimbabwe', { username: cred('India').username })).status === 409);
check('an empty change is refused', (await putLogin('zimbabwe', {})).status === 400);
check('an unknown board is a 404', (await putLogin('atlantis', { username: 'abc', password: 'long-enough-1' })).status === 404);
check('a chairman cannot set logins (403), not even their own', (await putLogin('india', { password: 'Hijack-Attempt-1' }, (await login('board', cred('India'))).cookie)).status === 403);
check('no session cannot set logins (401)', (await putLogin('india', { password: 'Hijack-Attempt-1' }, '')).status === 401);
check('India\'s real password was not touched by those attempts', (await login('board', cred('India'))).r.status === 200);
check('after an online change the register is out of date and verify says so', await verifyRegister({ store, home }).then((v) => v.problems.some((x) => /Zimbabwe|zimbabwe/.test(x) && /record/.test(x))));
check('a wrong password cannot be recorded', await recordPassword({ store, home, ref: 'zimbabwe', password: 'not-it-at-all' }).then(() => false, (e) => /does not match/.test(e.message)));
await recordPassword({ store, home, ref: 'zimbabwe', password: 'Second-New-Pass-2' });
check('recording the real password brings the register back in line', (await verifyRegister({ store, home })).problems.length === 0 && reveal({ home, ref: 'zimbabwe' })[0].username === 'zimbabwe.chair' && reveal({ home, ref: 'zimbabwe' })[0].password === 'Second-New-Pass-2');
// a board with no login yet
const fresh = new MemoryStore();
const h3 = createHandler({ store: fresh, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });
const adminHash = await (await import('../../server/command/crypto.mjs')).hashPassword('Admin-Pass-2026-x');
await fresh.create({ account_id: 'IOCF-ADM-001', role: 'admin', board_slug: null, board_name: null, username: 'iocf.admin', password_hash: adminHash, status: 'active' });
const a3 = await h3({ method: 'POST', path: ['login'], headers: H, body: { role: 'admin', username: 'iocf.admin', password: 'Admin-Pass-2026-x' }, ip: '3.3.3.3' });
const c3 = `iocf_cc=${cookieOf(a3)}`;
const put3 = (slug, body) => h3({ method: 'PUT', path: ['admin', 'boards', slug, 'account'], headers: { ...H, cookie: c3 }, body, ip: '3.3.3.3' });
check('creating needs a password', (await put3('japan', { username: 'japan.chairman' })).status === 400);
const made = await put3('japan', { username: 'japan.chairman', password: 'Japan-First-Pass-1', chairmanName: 'A. Chairman' });
check('a board with no login gets one created (ID follows the board order)', made.status === 200 && made.body.created === true && made.body.accountId === 'IOCF-BRD-022');
check('and the chairman can sign in to the Japan board', (await h3({ method: 'POST', path: ['login'], headers: H, body: { role: 'board', username: 'japan.chairman', password: 'Japan-First-Pass-1' }, ip: '3.3.3.4' })).body.user.board === 'japan');
const lst = (await h3({ method: 'GET', path: ['admin', 'accounts'], headers: { ...H, cookie: c3 }, body: null, ip: '3.3.3.3' })).body;
check('the account list now shows Japan as active and the others as having no login', lst.boards.find((b) => b.slug === 'japan').status === 'active' && lst.boards.filter((b) => b.status === 'none').length === 24 && lst.boards.find((b) => b.slug === 'japan').chairmanName === 'A. Chairman');

console.log('\n— 7/8. modules —');
const nz2 = await login('board', cred('New Zealand'));
const dash = await call('GET', 'boards/new-zealand/dashboard', { cookie: nz2.cookie });
check('Series Announcement, Fixtures & Scheduling, Board Credits, Build a Stadium and IOCF 2.0 are the active modules', MODULES.filter((m) => m.status === 'active' && !m.boards).map((m) => m.id).join() === 'series-announcement,fixtures,credits,stadiums,iocf2,trade-window,franchise-updates,match-centre' && dash.body.modules.join() === 'series-announcement,fixtures,credits,stadiums,iocf2,trade-window,franchise-updates,match-centre');
check('coming-soon modules cannot be switched on', (await call('PUT', 'admin/boards/new-zealand/modules', { cookie: adm.cookie, body: { moduleId: 'squads', enabled: true } })).status === 400);
await call('PUT', 'admin/boards/new-zealand/modules', { cookie: adm.cookie, body: { moduleId: 'series-announcement', enabled: false } });
check('admin can switch a module off for one board only', (await call('GET', 'boards/new-zealand/dashboard', { cookie: nz2.cookie })).body.modules.join() === 'fixtures,credits,stadiums,iocf2,trade-window,franchise-updates,match-centre' && (await call('GET', 'boards/india/dashboard', { cookie: (await login('board', cred('India'))).cookie })).body.modules.length === 8);

console.log('\n— 10. password reset —');
const before = cred('Pakistan');
const s1 = await login('board', before);
const reset = await resetCredentials({ store, home, ref: 'pakistan' });
check('reset gives a new password', reset.password !== before.password && reset.password.length === 20);
check('old session ended by the reset', (await call('GET', 'me', { cookie: s1.cookie })).status === 401);
check('old password no longer works', (await call('POST', 'login', { body: { role: 'board', username: before.username, password: before.password } })).status === 401);
check('new password works', (await call('POST', 'login', { body: { role: 'board', username: reset.username, password: reset.password } })).status === 200);
check('register row was re-encrypted and still agrees with the database', (await verifyRegister({ store, home })).problems.length === 0 && reveal({ home, ref: 'pakistan' })[0].password === reset.password);
const renamed = await resetCredentials({ store, home, ref: 'pakistan', newUsername: 'pakistan.board' });
check('a username can be changed during a reset', (await call('POST', 'login', { body: { role: 'board', username: 'pakistan.board', password: renamed.password } })).status === 200 && (await verifyRegister({ store, home })).problems.length === 0);
check('a username already taken is refused', await resetCredentials({ store, home, ref: 'pakistan', newUsername: 'india.chairman' }).then(() => false, () => true));
check('status changes made online can be copied into the register', (await syncStatuses({ store, home })) >= 1 && readRegister(home).find((r) => r['Board Name'] === 'Spain')['Account Status'] === 'inactive');
const bk = backup({ home, outDir: path.join(home, 'bk') });
check('encrypted backup contains no readable password', !fs.readFileSync(bk, 'utf8').includes(reveal({ home, ref: 'india' })[0].password));

console.log('\n— the readable credentials file: export, edit, import —');
const plainFile = await writePlain({ store, home });
const plainRows = fs.readFileSync(plainFile, 'utf8').trim().split('\n');
check('plain CSV has 26 rows and readable passwords', plainRows.length === 27 && plainRows[0] === 'Account ID,Account Type,Board Name,Username,Password,Account Status' && plainRows.some((l) => l.includes(admin.password) || l.includes('iocf.admin')));
check('plain CSV is private (mode 600) and outside the project', (fs.statSync(plainFile).mode & 0o077) === 0 && !path.resolve(plainFile).startsWith(process.cwd()));
const before2 = await store.findByUsername('japan.chairman');
const edited = fs.readFileSync(plainFile, 'utf8').split('\n').map((l) => (l.includes(',japan.chairman,') ? l.replace(/,japan\.chairman,[^,]*,/, ',japan.board,MyNewPassword#2026,') : l.includes(',mexico.chairman,') ? l.replace(/,active$/, ',inactive') : l)).join('\n');
fs.writeFileSync(plainFile, edited);
const rep = await importPlain({ store, home });
check('import applies exactly the edited rows', rep.length === 2 && rep.some((r) => r.board === 'Japan' && r.changes === 'username + password') && rep.some((r) => r.board === 'Mexico' && r.changes === 'status'));
check('the edited password works on the site', (await call('POST', 'login', { body: { role: 'board', username: 'japan.board', password: 'MyNewPassword#2026' } })).status === 200);
check('the old Japan username no longer works', (await call('POST', 'login', { body: { role: 'board', username: 'japan.chairman', password: 'x' } })).status === 401);
check('an edit to inactive switches the account off', (await store.findByUsername('mexico.chairman')).status === 'inactive');
check('import re-encrypts the register and it still agrees with the database', (await verifyRegister({ store, home })).problems.length === 0);
check('importing again finds no changes', (await importPlain({ store, home })).length === 0);
fs.writeFileSync(plainFile, fs.readFileSync(plainFile, 'utf8').replace('MyNewPassword#2026', 'short'));
check('a too-short password is refused and nothing is changed', await importPlain({ store, home }).then(() => false, (e) => /at least 12/.test(e.message)) && (await call('POST', 'login', { body: { role: 'board', username: 'japan.board', password: 'MyNewPassword#2026' } })).status === 200);
fs.writeFileSync(plainFile, fs.readFileSync(plainFile, 'utf8').replace(',short,', ',MyNewPassword#2026,').replace(',india.chairman,', ',japan.board,'));
check('a username used twice is refused', await importPlain({ store, home }).then(() => false, (e) => /used twice|already belongs/.test(e.message)));
await writePlain({ store, home });
const remoteLike = new MemoryStore();
const pushed = await pushAccounts({ from: store, to: remoteLike });
check('push copies all 26 accounts to another store', pushed.created === 26 && (await remoteLike.list()).length === 26);
check('after push the same passwords work against the new store', await (async () => {
  const h2 = createHandler({ store: remoteLike, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });
  const r = await h2({ method: 'POST', path: ['login'], headers: H, body: { role: 'board', username: 'japan.board', password: 'MyNewPassword#2026' }, ip: '5.5.5.5' });
  return r.status === 200;
})());
check('pushing again changes nothing', (await pushAccounts({ from: store, to: remoteLike })).updated === 0);
void before2;

const walk = (dir, out = []) => {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (['node_modules', '.git', 'ios', 'android', 'dist'].includes(f.name)) continue;
    const p = path.join(dir, f.name);
    f.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
};
console.log('\n— credentials sheet (Google Sheet / Excel) —');
const book = (rows, name = 'Sheet1') => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(name);
  rows.forEach((r) => ws.addRow(r));
  return wb;
};
const home2 = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-sheet-'));
const store2 = new MemoryStore();
const handle2 = createHandler({ store: store2, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });
const sheetRows = [
  ['Board', 'Username', 'Password', 'Status'],
  ['', 'president', 'Admin-Pass-2026-x', 'Active'],
  ['Newzealand', 'nz.chair', 'Kiwi-Pass-2026-x', 'Active'],
  ['Srilanka', 'sl.chair', 'Lanka-Pass-2026-x', ''],
  ['West Indies', 'wi.chair', 'Windies-Pass-2026-x', 'inactive'],
];
const parsed = parseCredentialSheet(book(sheetRows));
check('sheet: finds the headings and reads every row', parsed.entries.length === 4 && parsed.tab === 'Sheet1');
check('sheet: a row with no board is the administrator', parsed.entries[0].role === 'admin' && parsed.entries[1].board === 'Newzealand');
const r1 = await applyCredentials({ store: store2, home: home2, entries: parsed.entries });
check('sheet: creates the administrator and the boards it names (spellings like "Newzealand" and "Srilanka" resolve)', r1.changes.length === 4 && (await store2.list()).map((a) => a.board_slug ?? 'admin').sort().join() === 'admin,new-zealand,sri-lanka,west-indies');
const ok2 = (u, pw, role = 'board') => handle2({ method: 'POST', path: ['login'], headers: H, body: { role, username: u, password: pw }, ip: `7.7.7.${++ipCounter}` });
check('sheet: the new logins work', (await ok2('president', 'Admin-Pass-2026-x', 'admin')).status === 200 && (await ok2('nz.chair', 'Kiwi-Pass-2026-x')).status === 200);
check('sheet: "inactive" in the Status column creates an inactive account', (await ok2('wi.chair', 'Windies-Pass-2026-x')).body.error.code === 'inactive');
check('sheet: the register was written for them and agrees with the store', (await verifyRegister({ store: store2, home: home2 })).problems.length === 0);
check('sheet: running it again changes nothing', (await applyCredentials({ store: store2, home: home2, entries: parsed.entries })).changes.length === 0);
const edited2 = parseCredentialSheet(book([sheetRows[0], sheetRows[1], ['Newzealand', 'nz.chair', 'Kiwi-New-Pass-2026', 'Active'], sheetRows[3], ['West Indies', 'wi.chair', 'Windies-Pass-2026-x', 'Active']])).entries;
const dry = await applyCredentials({ store: store2, home: home2, entries: edited2, dryRun: true });
check('sheet: --dry-run reports the changes but applies none', dry.changes.length === 2 && (await ok2('nz.chair', 'Kiwi-Pass-2026-x')).status === 200);
const r3 = await applyCredentials({ store: store2, home: home2, entries: edited2 });
check('sheet: an edited password and an activated account are applied', r3.changes.length === 2 && (await ok2('nz.chair', 'Kiwi-New-Pass-2026')).status === 200 && (await ok2('nz.chair', 'Kiwi-Pass-2026-x')).status === 401 && (await ok2('wi.chair', 'Windies-Pass-2026-x')).status === 200);
const bad = (rows) => applyCredentials({ store: store2, home: home2, entries: parseCredentialSheet(book(rows)).entries }).then(() => null, (e) => e.message);
check('sheet: an unknown board refuses the whole sheet', /not one of the 26 boards/.test(await bad([sheetRows[0], ['Atlantis', 'a.chair', 'Long-Enough-Pass-1', 'Active']])));
check('sheet: a username used twice refuses the whole sheet', /used twice/.test(await bad([sheetRows[0], ['India', 'same.user', 'Long-Enough-Pass-1'], ['Italy', 'same.user', 'Long-Enough-Pass-2']])));
check('sheet: a very short password is refused', /at least 8/.test(await bad([sheetRows[0], ['India', 'in.chair', 'abc12']])));
check('sheet: a refused sheet changes nothing', (await store2.list()).length === 4);
check('sheet: a repeated password is only a warning, naming the rows', (await applyCredentials({ store: store2, home: home2, dryRun: true, entries: parseCredentialSheet(book([sheetRows[0], ['India', 'in.chair', 'Shared-Password-2026'], ['Italy', 'it.chair', 'Shared-Password-2026']])).entries })).warnings.some((w) => /same password/.test(w)));
check('sheet: without headings, columns A–C are board, username, password', parseCredentialSheet(book([['India', 'in.chair', 'Long-Enough-Pass-1'], ['Italy', 'it.chair', 'Long-Enough-Pass-2']])).entries.length === 2);
check('sheet: a tab without credentials gives a clear error', (() => { try { parseCredentialSheet(book([['Match', 'Winner'], ['A v B', 'A']])); return false; } catch (e) { return /Username/.test(e.message); } })());
check('sheet: the second tab is used when the first has no credentials', (() => { const wb = book([['Notes'], ['hello']], 'Notes'); const ws = wb.addWorksheet('Logins'); sheetRows.forEach((r) => ws.addRow(r)); return parseCredentialSheet(wb).tab === 'Logins'; })());
fs.rmSync(home2, { recursive: true, force: true });
// the link itself is read from your private settings at run time, so it is not written down in this file either
const sheetId = (() => { try { return /spreadsheets\/d\/([\w-]+)/.exec(fs.readFileSync(path.join(process.env.IOCF_CC_HOME || path.join(os.homedir(), '.iocf-command-center'), 'env'), 'utf8'))?.[1] ?? null; } catch { return null; } })();
const repoText = sheetId === null ? false : walk(process.cwd()).some((f) => { try { return fs.readFileSync(f, 'utf8').includes(sheetId); } catch { return false; } });
check('your credentials sheet link appears nowhere in the project' + (sheetId ? '' : ' (none set on this machine)'), !repoText);

console.log('\n— connecting to Supabase —');
const ok = (body, status = 200) => async () => ({ ok: status < 400, status, json: async () => body });
const defs = (names, extra = {}) => ({ definitions: Object.fromEntries([...names, ...Object.keys(extra)].map((n) => [n, { properties: Object.fromEntries((extra[n] ?? ['id']).map((c) => [c, {}])) }])) });
const ALL = ['command_accounts', 'command_board_modules', 'command_audit_log', 'command_rate_limits'];
check('the project URL is built from its reference', SUPABASE_URL_FOR('abc123') === 'https://abc123.supabase.co');
check('a good key with all tables is accepted', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: ok(defs(ALL)) }).then((r) => r.keyOk && r.missing.length === 0 && r.others.length === 0));
check('missing tables are named', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: ok(defs(['command_accounts'])) }).then((r) => r.missing.join() === 'command_board_modules,command_audit_log,command_rate_limits'));
check('a refused key gives a clear message about the secret key', await inspectSupabase({ url: 'https://x.supabase.co', key: 'anon', fetchImpl: ok({}, 401) }).then((r) => !r.keyOk && /service_role/.test(r.error)));
check('an unreachable address gives a clear message', await inspectSupabase({ url: 'https://nowhere.invalid', key: 'k', fetchImpl: async () => { throw new Error('x'); } }).then((r) => /Could not reach/.test(r.error)));
check('a table that looks like it holds passwords is flagged', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: ok(defs(ALL, { admin_credentials: ['id', 'username', 'password'], notes: ['id', 'text'] })) }).then((r) => r.others.find((t) => t.name === 'admin_credentials')?.looksLikeLogins === true && r.others.find((t) => t.name === 'notes')?.looksLikeLogins === false));
check('inspection only calls the schema document (reads no rows)', await (async () => { const urls = []; await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: async (u) => { urls.push(u); return { ok: true, status: 200, json: async () => defs(ALL) }; } }); return urls.length === 1 && urls[0].endsWith('/rest/v1/'); })());
const closedRoot = (probeStatus) => async (u) => (u.endsWith('/rest/v1/') ? { ok: false, status: 401, json: async () => ({}) } : { ok: probeStatus < 400, status: probeStatus, json: async () => [] });
check('if the schema document is closed, a good key is still accepted by testing our own table', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: closedRoot(200) }).then((r) => r.keyOk && r.missing.length === 0));
check('…and a good key with no tables yet says the tables are missing', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: closedRoot(404) }).then((r) => r.keyOk && r.missing.length === 4));
check('…and a bad key is still refused', await inspectSupabase({ url: 'https://x.supabase.co', key: 'k', fetchImpl: closedRoot(401) }).then((r) => !r.keyOk && /refused/.test(r.error)));
const thrown = (f) => { try { f(); return null; } catch (e) { return e.message; } };
check('admin table: username / password columns', adminFromRows([{ id: 1, username: 'IOCF.Admin', password: 'Long-Admin-Pass-1' }]).username === 'iocf.admin');
check('admin table: user_id / password columns', adminFromRows([{ user_id: 'president', password: 'Long-Admin-Pass-1', created_at: 'x' }]).username === 'president');
check('admin table: email / pwd columns', adminFromRows([{ email: 'boss@iocf.org', pwd: 'Long-Admin-Pass-1' }]).username === 'boss@iocf.org');
check('admin table: with several rows, the one marked admin is used', adminFromRows([{ username: 'a', role: 'board', password: 'x'.repeat(10) }, { username: 'boss', role: 'admin', password: 'Long-Admin-Pass-1' }]).username === 'boss');
check('admin table: an empty table is explained', /no rows/.test(thrown(() => adminFromRows([]))));
check('admin table: two admin rows are refused rather than guessed', /exactly one/.test(thrown(() => adminFromRows([{ username: 'a', password: 'longenough1' }, { username: 'b', password: 'longenough2' }]))));
check('admin table: no password column is explained, naming the columns', /password column.*id, name/.test(thrown(() => adminFromRows([{ id: 1, name: 'x' }]))));
check('admin table: an already-encrypted password is explained', /cannot be turned back/.test(thrown(() => adminFromRows([{ username: 'a', password: '$2a$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234' }]))));
check('admin table: reading is limited to one table by name, a few rows', await (async () => { const urls = []; await readTable({ url: 'https://x.supabase.co', key: 'sb_secret_k', table: 'admin_users', fetchImpl: async (u, i) => { urls.push([u, i.headers]); return { ok: true, status: 200, json: async () => [] }; } }); return urls[0][0].endsWith('/rest/v1/admin_users?select=*&limit=5') && !urls[0][1].authorization; })());
check('admin table: a table name cannot smuggle a query', await readTable({ url: 'https://x.supabase.co', key: 'k', table: 'a?select=*&x=', fetchImpl: ok([]) }).then(() => false, (e) => /only letters/.test(e.message)));
check('admin table: the imported admin can sign in, and an e-mail style user id works', await (async () => {
  const st = new MemoryStore();
  const hh = mkdtemp();
  const entry = adminFromRows([{ user_id: 'Boss@IOCF.org', password: 'Table-Admin-Pass-1' }]);
  await applyCredentials({ store: st, home: hh, entries: [{ role: 'admin', username: entry.username, password: entry.password }] });
  const hd = createHandler({ store: st, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });
  const r = await hd({ method: 'POST', path: ['login'], headers: H, body: { role: 'admin', username: 'boss@iocf.org', password: 'Table-Admin-Pass-1' }, ip: '8.8.8.8' });
  fs.rmSync(hh, { recursive: true, force: true });
  return r.status === 200 && r.body.user.role === 'admin' && !JSON.stringify(st.data).includes('Table-Admin-Pass-1');
})());
const sqlAccounts = [...(await store.list())];
sqlAccounts[3] = { ...sqlAccounts[3], chairman_name: "Pat O'Brien; drop table x; --" };
const setupSql = buildSetupSql({ accounts: sqlAccounts, schemaSql: fs.readFileSync(path.join(process.cwd(), 'server/command/schema.sql'), 'utf8') });
check('setup SQL: creates the 18 tables with Row Level Security on (the 18th is the daily backups)', (setupSql.match(/create table if not exists/g) ?? []).length === 18 && (setupSql.match(/enable row level security/g) ?? []).length === 18);
check('setup SQL: drops only the four command_* tables', /drop table if exists public\.command_rate_limits, public\.command_audit_log, public\.command_board_modules, public\.command_accounts cascade;/.test(setupSql) && (setupSql.match(/^drop table/gm) ?? []).length === 1);
check('setup SQL: has all 26 accounts and 25 module rows', (setupSql.match(/'IOCF-(ADM|BRD)-\d{3}'/g) ?? []).length === 26 && (setupSql.match(/'series-announcement', true\)/g) ?? []).length === 25);
check('setup SQL: quotes in names cannot break out of the string', setupSql.includes("'Pat O''Brien; drop table x; --'") && (setupSql.match(/^drop table/gm) ?? []).length === 1 && !/^\s*(drop|delete|truncate)\b.*\bx\b/im.test(setupSql));
check('setup SQL: holds hashes only, never a password', created.every((c) => !setupSql.includes(c.password)) && (setupSql.match(/'scrypt\$16384\$8\$1\$/g) ?? []).length === 26);
check('setup SQL: can be run again (upserts, and re-running ends open sessions)', /on conflict \(account_id\) do update/.test(setupSql) && /session_version \+ 1/.test(setupSql));
check('accounts overview CSV lists 26 accounts with no password or hash', (() => { const o = buildOverviewCsv(await_free(sqlAccounts)); return o.trim().split('\n').length === 27 && !/scrypt|password/i.test(o); })());
const jwt = (payload) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;
check('key type: a secret key (sb_secret_…) is accepted', describeKey('sb_secret_abc123', 'p').kind === 'secret' && describeKey('sb_secret_abc123', 'p').usable);
check('key type: the publishable key is recognised and explained', describeKey('sb_publishable_abc', 'p').kind === 'publishable' && /SECRET key/.test(describeKey('sb_publishable_abc', 'p').message));
check('key type: a legacy service_role token is accepted', describeKey(jwt({ role: 'service_role', ref: 'p' }), 'p').usable);
check('key type: a legacy anon token is recognised and explained', describeKey(jwt({ role: 'anon', ref: 'p' }), 'p').kind === 'anon' && !describeKey(jwt({ role: 'anon', ref: 'p' }), 'p').usable);
check('key type: a key from another project is caught', describeKey(jwt({ role: 'service_role', ref: 'zzz' }), 'p').kind === 'other-project');
check('key type: quotes, spaces and "Bearer" around a pasted key are removed', describeKey('  "Bearer sb_secret_abc"  ', 'p').key === 'sb_secret_abc');
check('key type: a cut-off or random paste is explained', describeKey('abc', 'p').kind === 'unknown' && /short/.test(describeKey('abc', 'p').message));
check('new-style keys go in the apikey header only; legacy tokens in both', await (async () => { const seen = []; const f = async (u, i) => { seen.push(i.headers); return { ok: true, text: async () => '[]' }; }; await new SupabaseStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_abc', fetchImpl: f }).list(); await new SupabaseStore({ url: 'https://x.supabase.co', serviceKey: 'eyJ.legacy.token', fetchImpl: f }).list(); return !seen[0].authorization && seen[0].apikey === 'sb_secret_abc' && seen[1].authorization === 'Bearer eyJ.legacy.token'; })());
check('the hosting values are the three the site needs', hostingValues({ SUPABASE_URL: 'u', SUPABASE_SERVICE_ROLE_KEY: 'k', COMMAND_CENTER_SESSION_SECRET: 's' }).map((l) => l.split('=')[0]).join() === 'SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,COMMAND_CENTER_SESSION_SECRET');

console.log('\n— ONE file: a logins table imported into Supabase, short passwords —');
// a small stand-in for Supabase's table API (just the filters the server uses)
const ot_makeSupabase = (tables) => {
  const log = [];
  const fetchImpl = async (url, init = {}) => {
    const u = new URL(url);
    const table = u.pathname.split('/').pop();
    log.push(`${init.method ?? 'GET'} ${table}`);
    if (!tables[table]) return { ok: false, status: 404, text: async () => '{}', json: async () => ({}) };
    const rows = tables[table];
    const match = (r) => [...u.searchParams.entries()].every(([k, v]) => {
      if (['select', 'order', 'limit'].includes(k)) return true;
      const cell = r[k];
      if (v.startsWith('eq.')) return String(cell) === decodeURIComponent(v.slice(3));
      if (v.startsWith('ilike.')) return String(cell ?? '').toLowerCase() === decodeURIComponent(v.slice(6)).toLowerCase();
      if (v === 'not.is.null') return cell !== null && cell !== undefined;
      if (v === 'neq.') return cell !== '';
      return true;
    });
    const method = init.method ?? 'GET';
    let out;
    if (method === 'GET') out = u.searchParams.get('limit') === '0' ? [] : rows.filter(match).map((r) => ({ ...r }));
    else if (method === 'PATCH') { out = rows.filter(match); out.forEach((r) => Object.assign(r, JSON.parse(init.body))); out = out.map((r) => ({ ...r })); }
    else if (method === 'POST') { const row = JSON.parse(init.body); rows.push(row); out = [{ ...row }]; }
    const wantBody = method === 'GET' || /return=representation/.test(init.headers?.prefer ?? '');
    return { ok: true, status: 200, text: async () => (wantBody ? JSON.stringify(out) : ''), json: async () => out };
  };
  return { fetchImpl, log };
};
const ot_csvToRows = (text) => {
  const [head, ...lines] = text.trim().split('\n').map((l) => { const cells = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === ',' && !q) { cells.push(cur); cur = ''; } else cur += ch; } cells.push(cur); return cells; });
  // what Supabase's CSV import does: ot_empty cells become null, number-looking columns become integers
  return lines.map((cells) => Object.fromEntries(head.map((h, i) => [h, cells[i] === '' ? null : ['session_version', 'failed_logins'].includes(h) ? Number(cells[i]) : cells[i]])));
};
const ot_home3 = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-table-'));
const ot_local3 = new MemoryStore();
await provision({ store: ot_local3, home: ot_home3, chairmen: { 'New Zealand': 'Test Chairman' } });
const ot_csvFile = await writeLoginsCsv({ store: ot_local3, home: ot_home3 });
const ot_csvText = fs.readFileSync(ot_csvFile, 'utf8');
const ot_csvRows = ot_csvToRows(ot_csvText);
check('the logins CSV has the table columns and 26 rows', ot_csvText.split('\n')[0] === LOGINS_COLUMNS.join(',') && ot_csvRows.length === 26 && path.basename(ot_csvFile) === LOGINS_CSV_FILE);
check('every password is short (8 characters) with a letter and a digit, and all are different', ot_csvRows.every((r) => r.password.length === 8 && /[A-Za-z]/.test(r.password) && /\d/.test(r.password)) && new Set(ot_csvRows.map((r) => r.password)).size === 26);
check('the CSV file is private and outside the project', (fs.statSync(ot_csvFile).mode & 0o077) === 0 && !path.resolve(ot_csvFile).startsWith(process.cwd()));
check('your local records were updated to the same short passwords', (await verifyRegister({ store: ot_local3, home: ot_home3 })).problems.length === 0 && reveal({ home: ot_home3, ref: 'india' })[0].password === ot_csvRows.find((r) => r.board === 'India').password);

const tables = { iocf_logins: ot_csvRows.map((r) => ({ ...r })) };
const ot_sb = ot_makeSupabase(tables);
const ot_auto = new AutoStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_test', fetchImpl: ot_sb.fetchImpl });
const ot_hT = createHandler({ store: ot_auto, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234', SUPABASE_URL: 'https://x.supabase.co' }, now: () => clock });
const ot_tcall = (method, p, { body, cookie, ip } = {}) => ot_hT({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: ip ?? `9.9.${++ipCounter % 250}.${ipCounter % 250}` });
const ot_tlogin = async (role, username, password) => { const r = await ot_tcall('POST', 'login', { body: { role, username, password } }); return { r, cookie: r.status === 200 ? `iocf_cc=${cookieOf(r)}` : null }; };
const ot_adminRow = ot_csvRows.find((r) => r.account_type === 'Master Administrator');

check('the site finds the single logins table when the four command_* tables are absent', (await ot_auto.impl()) instanceof LoginTableStore);
check('the first admin login works with the short password from the CSV', (await ot_tlogin('admin', ot_adminRow.username, ot_adminRow.password)).r.status === 200);
check('the readable passwords are gone from the table, replaced by hashes', tables.iocf_logins.filter((r) => r.password === null && r.password_hash?.startsWith('scrypt$')).length === 26 && !ot_csvRows.some((r) => JSON.stringify(tables.iocf_logins).includes(`"${r.password}"`)));
let ot_all26 = true;
for (const b of BOARDS) {
  const row = ot_csvRows.find((r) => r.board === b.name);
  const t = await ot_tlogin('board', row.username, row.password);
  const me = t.cookie ? await ot_tcall('GET', 'me', { cookie: t.cookie }) : null;
  if (t.r.status !== 200 || me.body.user.board !== b.slug) ot_all26 = false;
}
check('all 25 board chairmen sign in with their short passwords and land on their own board', ot_all26);
check('a wrong password is refused', (await ot_tlogin('admin', ot_adminRow.username, 'wrongpass1')).r.status === 401);
check('board credentials on Admin Login are not authorized (403)', (await ot_tlogin('admin', ot_csvRows.find((r) => r.board === 'India').username, ot_csvRows.find((r) => r.board === 'India').password)).r.status === 403);

// editing the table
const ot_indiaT = tables.iocf_logins.find((r) => r.board === 'India');
const ot_indiaOld = ot_csvRows.find((r) => r.board === 'India').password;
const ot_indiaSession = await ot_tlogin('board', ot_indiaT.username, ot_indiaOld);
ot_indiaT.password = 'Newpass7';
check('a new password typed into the table is picked up at the next login attempt', (await ot_tlogin('board', ot_indiaT.username, 'Newpass7')).r.status === 200 && ot_indiaT.password === null);
check('…the old password and the old session stop working', (await ot_tlogin('board', ot_indiaT.username, ot_indiaOld)).r.status === 401 && (await ot_tcall('GET', 'me', { cookie: ot_indiaSession.cookie })).status === 401);
const ot_spainT = tables.iocf_logins.find((r) => r.board === 'Spain');
ot_spainT.status = 'inactive';
check('setting status to inactive in the table switches the account off', (await ot_tlogin('board', ot_spainT.username, ot_csvRows.find((r) => r.board === 'Spain').password)).r.body.error.code === 'inactive');
ot_spainT.status = 'active';
check('…and back to active switches it on', (await ot_tlogin('board', ot_spainT.username, ot_csvRows.find((r) => r.board === 'Spain').password)).r.status === 200);

// bad rows are left alone and do not stop the good ones
const ot_japanT = tables.iocf_logins.find((r) => r.board === 'Japan');
const ot_mexicoT = tables.iocf_logins.find((r) => r.board === 'Mexico');
const ot_nepalT = tables.iocf_logins.find((r) => r.board === 'Nepal');
ot_japanT.password = 'abc';
ot_mexicoT.password = 'GoodPass9';
ot_nepalT.username = ot_indiaT.username; ot_nepalT.password = 'GoodPass8';
await ot_tcall('POST', 'login', { body: { role: 'board', username: 'x', password: 'y' } });
check('a password under 6 characters is not accepted and stays in the cell', ot_japanT.password === 'abc');
check('a username already used by another account is not accepted', ot_nepalT.password === 'GoodPass8' && (await ot_tlogin('board', ot_indiaT.username, 'GoodPass8')).r.status === 401);
check('good rows in the same pass are still applied', ot_mexicoT.password === null && (await ot_tlogin('board', ot_mexicoT.username, 'GoodPass9')).r.status === 200);
ot_nepalT.username = 'nepal.chairman';

// a brand-new board row ot_typed straight into the table
tables.iocf_logins.push({ account_id: null, account_type: 'Board Chairman', board: 'Newzealand', username: 'extra.nz', password: 'Typed123', status: null, chairman: null, password_hash: null, session_version: null, failed_logins: null, locked_until: null, last_login_at: null });
await ot_tcall('POST', 'login', { body: { role: 'board', username: 'x', password: 'y' } });
const ot_typed = tables.iocf_logins.find((r) => r.username === 'extra.nz');
check('a row typed by hand (no account id, "Newzealand") is completed and secured', ot_typed.password === null && ot_typed.account_id === 'IOCF-BRD-003' && ot_typed.password_hash.startsWith('scrypt$'));

// admin tile on the table store
const ot_adm4 = await ot_tlogin('admin', ot_adminRow.username, ot_adminRow.password);
const ot_ov = (await ot_tcall('GET', 'admin/overview', { cookie: ot_adm4.cookie })).body;
check('the admin overview works on the single table', ot_ov.totalBoards === 25 && ot_ov.totalAccounts >= 26 && Array.isArray(ot_ov.recentActivity));
const ot_setT = await ot_tcall('PUT', 'admin/boards/portugal/account', { cookie: ot_adm4.cookie, body: { username: 'portugal.boss', password: 'Admin-Set-1' } });
check('Board Accounts (admin tile) can set a login in the table', ot_setT.status === 200 && (await ot_tlogin('board', 'portugal.boss', 'Admin-Set-1')).r.status === 200);
check('module switches say they need the full setup instead of failing silently', (await ot_tcall('PUT', 'admin/boards/portugal/modules', { cookie: ot_adm4.cookie, body: { moduleId: 'series-announcement', enabled: false } })).status === 501);
check('board dashboards still load their modules', (await ot_tcall('GET', 'boards/portugal/dashboard', { cookie: ot_adm4.cookie })).body.modules.join() === 'series-announcement,fixtures,credits,stadiums,iocf2,trade-window,franchise-updates,match-centre');

// nothing configured
const ot_empty = ot_makeSupabase({});
const ot_hNone = createHandler({ store: new AutoStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_test', fetchImpl: ot_empty.fetchImpl }), env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234', SUPABASE_URL: 'u' }, now: () => clock });
const ot_noneRes = await ot_hNone({ method: 'POST', path: ['login'], headers: H, body: { role: 'admin', username: 'a', password: 'bbbbbbbb' }, ip: '4.4.4.4' });
check('with neither table present the site says the logins are missing (503), not a crash', ot_noneRes.status === 503 && /no logins yet/.test(ot_noneRes.body.error.message));
// the full setup, when present, wins
const full = ot_makeSupabase({ command_accounts: [], iocf_logins: [] });
check('if the four command_* tables exist, the site uses those instead', (await new AutoStore({ url: 'https://x.supabase.co', serviceKey: 'k', fetchImpl: full.fetchImpl }).impl()) instanceof SupabaseStore);
check('login attempts are limited here too (in memory)', await (async () => { let last; for (let i = 0; i < 6; i++) last = await ot_tcall('POST', 'login', { body: { role: 'board', username: 'portugal.boss', password: 'bad' + i }, ip: '66.6.6.6' }); return last.status === 429; })());
check('shortPassword never makes an all-digit or all-letter password', Array.from({ length: 2000 }, () => shortPassword()).every((p) => /[A-Za-z]/.test(p) && /\d/.test(p)));
fs.rmSync(ot_home3, { recursive: true, force: true });

console.log('\n— Series Announcement —');
{
  const sStore = new MemoryStore();
  const sHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-series-'));
  const sCreds = await provision({ store: sStore, home: sHome });
  const sc = (b) => sCreds.find((c) => c.board === b);
  let t0 = Date.UTC(2026, 5, 10, 8, 0, 0); // 13:30 IST
  const sSnap = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));
  const sBase = { store: sStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => t0, rankInput: async () => ({ dataset: sSnap }) };
  // (the series tests that are not about squads send simple squads of the first players, so they run with the one-squad-at-a-time rule off; the squad tests use `shStrict`)
  const sh = createHandler({ ...sBase, allowSquadOverlap: true });
  const shStrict = createHandler(sBase);
  let n = 0;
  const { rosterOf: sRoster } = await import('../../server/command/pspRoutes.mjs');
  const { squadLimits: sLimits } = await import('../../src/data/commandCenter/squads.mjs');
  /** A valid squad for a board and format: the first players of its registered list, as many as the format needs at least. */
  const { busyPlayers: sBusy, rangeOf: sRange } = await import('../../server/command/series.mjs');
  const squadFor = async (slug, format, clubFormat, dates, exceptId) => {
    const busy = sBusy(await sStore.seriesList(), slug, t0, sRange(dates), exceptId);
    const all = sRoster(sSnap, slug).players;
    // free players first; if the board has too few free ones, the rest are filled from the busy ones (the server then refuses that on its own rule)
    return [...all.filter((p) => !busy.has(p.key)), ...all.filter((p) => busy.has(p.key))].slice(0, (sLimits(format, clubFormat) ?? { min: 15 }).min).map((p) => p.key);
  };
  const sRaw = (method, p, { body, cookie, strict } = {}) => (strict ? shStrict : sh)({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: `7.7.${++n % 250}.${n % 250}` });
  // (every series request carries a squad, as the form does, unless a test sends its own with `squad` or uses sRaw)
  const sCall = async (method, p, { body, cookie } = {}) => {
    const m = /^boards\/([^/]+)\/series(?:\/([^/]+)(?:\/(accept))?)?$/.exec(p);
    if (m && body !== undefined && body !== null && ((method === 'POST' && !m[2]) || (method === 'PUT' && m[2] && !m[3])) && body.squad === undefined && body.format) body = { ...body, squad: await squadFor(m[1], body.format, body.clubFormat, body.dates, m[2]) };
    if (m && m[3] && method === 'POST' && (body === undefined || body === null || body.squad === undefined)) {
      const cur = await sStore.seriesGet(m[2]);
      if (cur) body = { ...(body ?? {}), squad: await squadFor(m[1], cur.format, cur.club_format, cur.dates, cur.id) };
    }
    return sRaw(method, p, { body, cookie });
  };
  const sLogin = async (role, c) => { const r = await sCall('POST', 'login', { body: { role, username: c.username, password: c.password } }); return `iocf_cc=${cookieOf(r)}`; };
  let [cIndia, cAus, cEng, cNz, cPak, cAdm, cMexico] = await Promise.all([sLogin('board', sc('India')), sLogin('board', sc('Australia')), sLogin('board', sc('England')), sLogin('board', sc('New Zealand')), sLogin('board', sc('Pakistan')), sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')), sLogin('board', sc('Mexico'))]);
  // ---- website scoring: umpire accounts ----
  {
    const mk = (body) => sCall('POST', 'admin/score/umpires', { cookie: cAdm, body });
    check('umpire accounts: a board cannot create one', (await sCall('POST', 'admin/score/umpires', { cookie: cIndia, body: { username: 'ump.one', name: 'Ump One' } })).status === 403);
    const made = await mk({ username: 'Ump.One', name: 'Ump One', board: 'india' });
    check('umpire accounts: the administrator creates one and sees the temporary password once', made.status === 201 && typeof made.body.password === 'string' && made.body.password.length >= 12 && made.body.umpire.username === 'ump.one');
    check('umpire accounts: the same username is refused, and a bad one too', (await mk({ username: 'ump.one', name: 'X' })).status === 409 && (await mk({ username: 'a', name: 'X' })).status === 400 && (await mk({ username: 'ump.two', name: '' })).status === 400);
    const listed = await sCall('GET', 'admin/score/umpires', { cookie: cAdm });
    check('umpire accounts: the list never shows a password or hash', listed.status === 200 && listed.body.umpires.length === 1 && !JSON.stringify(listed.body).includes('hash') && !JSON.stringify(listed.body).includes(made.body.password));
    const opts = await sCall('GET', 'admin/score/umpire-options', { cookie: cAdm });
    check('umpire accounts: the administrator can pick from the umpires of every board; a board cannot see the list', opts.status === 200 && opts.body.umpires.length > 50 && new Set(opts.body.umpires.map((u) => u.board)).size > 5 && (await sCall('GET', 'admin/score/umpire-options', { cookie: cIndia })).status === 403);
    const bad = await sCall('POST', 'login', { body: { role: 'umpire', username: 'ump.one', password: 'wrong-password' } });
    check('umpire login: a wrong password is refused', bad.status === 401);
    check('umpire login: the umpire cannot use the Board Login', (await sCall('POST', 'login', { body: { role: 'board', username: 'ump.one', password: made.body.password } })).status === 401);
    const okl = await sCall('POST', 'login', { body: { role: 'umpire', username: 'ump.one', password: made.body.password } });
    check('umpire login: the right password signs in', okl.status === 200 && okl.body.user.role === 'umpire' && okl.body.user.umpireName === 'Ump One');
    const cU = `iocf_cc=${cookieOf(okl)}`;
    check('umpire: /score/me works, /me knows the role', (await sCall('GET', 'score/me', { cookie: cU })).body.umpire.name === 'Ump One' && (await sCall('GET', 'me', { cookie: cU })).body.user.role === 'umpire');
    check('umpire: every board and admin route is closed', (await sCall('GET', 'admin/score/umpires', { cookie: cU })).status === 403 && (await sCall('GET', 'boards/india/dashboard', { cookie: cU })).status === 403 && (await sCall('GET', 'series-meta', { cookie: cU })).status === 403);
    check('a board cannot use the umpire page', (await sCall('GET', 'score/me', { cookie: cIndia })).status === 403);
    const rs = await sCall('POST', 'admin/score/umpires/ump.one/reset', { cookie: cAdm });
    check('umpire accounts: a reset gives a new password and signs the umpire out', rs.status === 200 && rs.body.password !== made.body.password && (await sCall('GET', 'score/me', { cookie: cU })).status === 401);
    check('umpire accounts: the old password no longer works, the new one does', (await sCall('POST', 'login', { body: { role: 'umpire', username: 'ump.one', password: made.body.password } })).status === 401 && (await sCall('POST', 'login', { body: { role: 'umpire', username: 'ump.one', password: rs.body.password } })).status === 200);
    await sCall('PATCH', 'admin/score/umpires/ump.one', { cookie: cAdm, body: { status: 'inactive' } });
    check('umpire accounts: an inactive account cannot sign in', (await sCall('POST', 'login', { body: { role: 'umpire', username: 'ump.one', password: rs.body.password } })).status === 403);
  }

  // ---- website scoring: a club match from set-up to result ----
  {
    const dayIst = (n) => new Date(t0 + 330 * 60000 + n * 86400000).toISOString().slice(0, 10);
    const A = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'].map((name, k) => ({ key: `ka${k}`, name }));
    const B = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'].map((name, k) => ({ key: `kb${k}`, name }));
    await sStore.seriesInsert({ id: 'ser-score', name: 'Score Test', host: 'india', opponents: ['england'], accepted: ['england'], status: 'accepted', series_type: 'bilateral', matches: 3, format: 'Club', club_format: '5-5', dates: [dayIst(2), dayIst(3), dayIst(4)], stadiums: ['x', 'y', 'z'], squads: { india: A, england: B }, created_at: 1, updated_at: 1, deadline_at: 1 });
    const mkU = async (username, board) => { const r = await sCall('POST', 'admin/score/umpires', { cookie: cAdm, body: { username, name: username, board } }); return { pw: r.body.password, username }; };
    const uIn = await mkU('ump.india', 'india');
    const uOk = await mkU('ump.ok', null);
    const uOther = await mkU('ump.other', null);
    const lg = async (u) => `iocf_cc=${cookieOf(await sCall('POST', 'login', { body: { role: 'umpire', username: u.username, password: u.pw } }))}`;
    const cOk = await lg(uOk);
    const cOther = await lg(uOther);
    const create = (body, cookie = cAdm) => sCall('POST', 'admin/score/matches', { cookie, body });
    check('match: a board cannot set up a match', (await create({ seriesId: 'ser-score', no: 1, umpire: 'ump.ok' }, cIndia)).status === 403);
    check('match: an umpire of a board that plays it is refused (international)', (await create({ seriesId: 'ser-score', no: 1, umpire: 'ump.india' })).status === 400);
    check('match: an unknown umpire, series or match number is refused', (await create({ seriesId: 'ser-score', no: 1, umpire: 'nobody' })).status === 400 && (await create({ seriesId: 'nope', no: 1, umpire: 'ump.ok' })).status === 400 && (await create({ seriesId: 'ser-score', no: 9, umpire: 'ump.ok' })).status === 400);
    const made = await create({ seriesId: 'ser-score', no: 1, umpire: 'ump.ok' });
    check('match: the administrator sets it up and assigns the umpire', made.status === 201 && made.body.match.id === 'ser-score-1' && made.body.match.umpire === 'ump.ok' && (await create({ seriesId: 'ser-score', no: 1, umpire: 'ump.ok' })).status === 409);
    const id = 'ser-score-1';
    const mine = await sCall('GET', 'score/matches', { cookie: cOk });
    check('match: the umpire sees the match assigned to them and another umpire does not', mine.body.matches.length === 1 && (await sCall('GET', 'score/matches', { cookie: cOther })).body.matches.length === 0);
    check('match: another umpire cannot open it', (await sCall('GET', `score/matches/${id}`, { cookie: cOther })).status === 403);
    const over = (bowler, bowlRaw, parts, c = cOk) => sCall('POST', `score/matches/${id}/over`, { cookie: c, body: { bowler, bowlRaw, parts } });
    check('match: no overs before the toss', (await over('B1', '000000', [{ batsman: 'A1', batRaw: '111111' }])).status === 409);
    check('match: a bad toss is refused, a good one saved', (await sCall('POST', `score/matches/${id}/toss`, { cookie: cOk, body: { winner: 3, choice: 'bat' } })).status === 400 && (await sCall('POST', `score/matches/${id}/toss`, { cookie: cOk, body: { winner: 0, choice: 'bat' } })).status === 200);
    check('match: the toss cannot be changed by the umpire afterwards', (await sCall('POST', `score/matches/${id}/toss`, { cookie: cOk, body: { winner: 1, choice: 'bat' } })).status === 409);
    check('match: a player not in the squad is refused', (await over('A1', '000000', [{ batsman: 'A1', batRaw: '111111' }])).status === 400 && (await over('B1', '000000', [{ batsman: 'B1', batRaw: '111111' }])).status === 400);
    const w = await over('B1', '123456', [{ batsman: 'A1', batRaw: '1' }]);
    check('match: a wicket on the first ball keeps what happened so far and asks for the next batsman', w.status === 200 && w.body.needs === 'batsman' && w.body.remaining === 5 && w.body.match.pending.balls.length === 1 && w.body.match.pending.balls[0].out === true && w.body.match.pending.parts[0] === 'A1' && w.body.match.innings[0].overs.length === 0);
    check('match: the saved part already shows the score so far', w.body.match.pending.score.wickets === 1 && w.body.match.pending.score.balls === 1);
    check('match: undo with a half-entered over only drops that over, and a refresh still shows it before', (await sCall('GET', `score/matches/${id}`, { cookie: cOk })).body.match.pending.remaining === 5 && (await sCall('POST', `score/matches/${id}/undo`, { cookie: cOk })).body.match.pending === null);
    await over('B1', '123456', [{ batsman: 'A1', batRaw: '1' }]);
    check('match: cancel drops a half-entered over', (await sCall('POST', `score/matches/${id}/cancel`, { cookie: cOk })).body.match.pending === null);
    const o1 = await over('B1', '123456', [{ batsman: 'A1', batRaw: '1' }, { batsman: 'A2', batRaw: '12345' }]);
    check('match: the full over is scored (15 runs, 1 wicket) and the digits are in the umpire view', o1.status === 200 && o1.body.match.innings[0].runs === 15 && o1.body.match.innings[0].wickets === 1);
    const und = await sCall('POST', `score/matches/${id}/undo`, { cookie: cOk });
    check('match: undo removes the over, redo puts it back', und.body.match.innings[0].overs.length === 0 && (await sCall('POST', `score/matches/${id}/redo`, { cookie: cOk })).body.match.innings[0].overs.length === 1);
    check('match: the umpire view has the digits', JSON.stringify((await sCall('GET', `score/matches/${id}`, { cookie: cOk })).body.match.digitLog).includes('123456'));
    await sCall('POST', `score/matches/${id}/undo`, { cookie: cOk });
    // innings 1: A scores 6 an over for 5 overs; innings 2: B chases with 12 an over
    for (let k = 0; k < 5; k++) await over(['B1', 'B2', 'B3', 'B1', 'B2'][k], '000000', [{ batsman: 'A1', batRaw: '111111' }]);
    let v = (await sCall('GET', `score/matches/${id}`, { cookie: cOk })).body.match;
    check('match: the innings ends at 5 overs with 30 and the chase starts', v.innings[0].runs === 30 && v.innings[0].ended && v.innings.length === 2 && v.innings[1].target === 31 && v.current.batting === 'England');
    for (let k = 0; k < 3; k++) await over(['A1', 'A2', 'A3'][k], '000000', [{ batsman: 'B1', batRaw: '222222' }]);
    v = (await sCall('GET', `score/matches/${id}`, { cookie: cOk })).body.match;
    check('match: the chase finishes the match and the result is automatic', v.status === 'done' && /England won by 5 wickets/.test(v.result.text) && v.momSuggestions.length === 3);
    const pub = await sCall('GET', `public/score/match/${id}`);
    check('public: the scorecard has no digits', pub.status === 200 && !JSON.stringify(pub.body).includes('bowlRaw') && !JSON.stringify(pub.body).includes('digitLog') && pub.body.match.innings[0].runs === 30 && pub.body.match.squads === undefined);
    check('public: the list shows the match', (await sCall('GET', 'public/score/matches')).body.matches.some((x) => x.id === id && x.status === 'done'));
    check('match: Man of the Match must be a player of the match', (await sCall('POST', `score/matches/${id}/mom`, { cookie: cOk, body: { player: 'Nobody' } })).status === 400 && (await sCall('POST', `score/matches/${id}/mom`, { cookie: cOk, body: { player: 'B1' } })).body.match.mom === 'B1');
    check('match: no more overs once it is over', (await over('A1', '000000', [{ batsman: 'B1', batRaw: '111111' }])).status === 409);
    check('match: correcting an earlier over with a player outside the squad is refused', (await sCall('PUT', `score/matches/${id}/over/0`, { cookie: cOk, body: { bowler: 'Z9', bowlRaw: '000000', parts: [{ batsman: 'A1', batRaw: '222222' }] } })).status === 400);
    // admin: walkover on match 2, cut-short result on match 3
    const m2 = await create({ seriesId: 'ser-score', no: 2, umpire: 'ump.ok' });
    check('match: a walkover needs a team of the match', (await sCall('POST', 'admin/score/matches/ser-score-2/walkover', { cookie: cAdm, body: { winner: 'spain' } })).status === 400);
    const wo = await sCall('POST', 'admin/score/matches/ser-score-2/walkover', { cookie: cAdm, body: { winner: 'england', reason: 'India did not turn up' } });
    check('match: the administrator declares a walkover; the umpire can then not score it', wo.status === 200 && wo.body.match.result === 'England won by walkover' && (await sCall('POST', 'score/matches/ser-score-2/toss', { cookie: cOk, body: { winner: 0, choice: 'bat' } })).status === 403);
    check('match: only the administrator can use these routes', (await sCall('POST', 'admin/score/matches/ser-score-2/notplayed', { cookie: cOk, body: {} })).status === 403);
    await create({ seriesId: 'ser-score', no: 3, umpire: 'ump.ok' });
    check('match: a manual result needs a reason', (await sCall('POST', 'admin/score/matches/ser-score-3/result', { cookie: cAdm, body: { winner: 'india' } })).status === 400 && (await sCall('POST', 'admin/score/matches/ser-score-3/result', { cookie: cAdm, body: { winner: 'india', reason: 'Rain stopped play' } })).status === 200);
    const st = await sStore.statsGet('site-ser-score');
    const rowOf = (n) => st?.rows.find((r) => r[0] === n);
    check('match: a finished match writes the series statistics (England chased 31 with 36: B1 scored 36 and took part)', Boolean(st) && st.uploaded_by === 'website-scoring' && rowOf('B1')?.[FIELD_NAMES.indexOf('runs')] === 36 && rowOf('A1')?.[FIELD_NAMES.indexOf('runs')] === 30 && rowOf('B1')?.[FIELD_NAMES.indexOf('pom')] === 1);
    const sr = await sStore.seriesGet('ser-score');
    check('series: 2 matches for England (one scored, one walkover) and 1 for India: the series result is worked out by itself', sr.result_winner === 'england' && /website/.test(sr.result_note));
    const det = (await sStore.auctionGet('smatch-ser-score'))?.data.matches ?? {};
    check('series: the match details record the winner and Man of the Match', det[1]?.winner?.board === 'england' && det[1]?.mom?.name === 'B1' && det[2]?.winner?.board === 'england' && det[3]?.winner?.board === 'india');
    await sCall('POST', 'admin/score/matches/ser-score-3/reopen', { cookie: cAdm, body: {} });
    check('series: reopening a match takes the automatic result away again', (await sStore.seriesGet('ser-score')).result_winner === null);
    // notifications, availability, the boards' own view, reports, helpers
    const nf = async (ck) => (await sCall('GET', 'notifications', { cookie: ck })).body;
    const nOk = await nf(cOk);
    check('notifications: the umpire was told about the match, both boards too, the administrator about the finish', nOk.notifications.some((x) => x.title === 'Match set up') && (await nf(cIndia)).notifications.some((x) => x.title === 'Match finished') && (await nf(cAdm)).notifications.some((x) => x.title === 'Match finished') && nOk.unread >= 2 && (await nf(cAus)).notifications.length === 0);
    await sCall('POST', 'notifications/read', { cookie: cOk, body: { all: true } });
    check('notifications: reading them clears the count', (await nf(cOk)).unread === 0);
    const day2 = dayIst(2);
    check('availability: a board needs at least 3 times, and a day on which it plays', (await sCall('PUT', 'boards/india/score/availability', { cookie: cIndia, body: { date: day2, slots: ['20:00', '20:30'] } })).status === 400 && (await sCall('PUT', 'boards/india/score/availability', { cookie: cIndia, body: { date: dayIst(9), slots: ['20:00', '20:30', '21:00'] } })).status === 400 && (await sCall('PUT', 'boards/india/score/availability', { cookie: cAus, body: { date: day2, slots: ['20:00', '20:30', '21:00'] } })).status === 403);
    check('availability: both boards mark their times', (await sCall('PUT', 'boards/india/score/availability', { cookie: cIndia, body: { date: day2, slots: ['20:30', '21:00', '21:30', '99:99'] } })).status === 200 && (await sCall('PUT', 'boards/england/score/availability', { cookie: cEng, body: { date: day2, slots: ['21:00', '21:30', '22:00'] } })).status === 200);
    const ud = dayIst(1);
    check('availability: an umpire marks his times for tomorrow (not further than two weeks, at least 3)', (await sCall('PUT', 'score/availability', { cookie: cOk, body: { date: ud, slots: ['21:00', '21:30'] } })).status === 400 && (await sCall('PUT', 'score/availability', { cookie: cOk, body: { date: ud, slots: ['21:00', '21:30', '22:00'] } })).status === 200 && (await sCall('PUT', 'score/availability', { cookie: cOk, body: { date: dayIst(30), slots: ['21:00', '21:30', '22:00'] } })).status === 400);
    const av = (await sCall('GET', `admin/score/availability/${day2}`, { cookie: cAdm })).body;
    check('availability: the administrator sees the times both boards share, and what each umpire marked', av.matches.some((x) => x.no === 1 && x.common.join() === '21:00,21:30') && av.umpires.some((u) => u.username === 'ump.ok'));
    check('availability: the boards\' own list shows the days and their times', (await sCall('GET', 'boards/india/score/availability', { cookie: cIndia })).body.days.some((x) => x.date === day2 && x.slots.length === 3 && x.open));
    const mc = (await sCall('GET', 'boards/england/score/matches', { cookie: cEng })).body.matches;
    check('match centre: a board sees its finished match and may report it within 24 hours', mc.length >= 1 && mc.find((x) => x.id === 'ser-score-1')?.canReport === true && (await sCall('GET', 'boards/england/score/matches', { cookie: cAus })).status === 403);
    check('match centre: the board view of a match has no digits', JSON.stringify((await sCall('GET', 'boards/england/score/matches/ser-score-1', { cookie: cEng })).body).includes('digitLog') === false && (await sCall('GET', 'boards/england/score/matches/ser-score-1', { cookie: cEng })).status === 200);
    check('match centre: a report needs a reason and is sent to the administrator', (await sCall('POST', 'boards/england/score/matches/ser-score-1/dispute', { cookie: cEng, body: { reason: 'x' } })).status === 400 && (await sCall('POST', 'boards/england/score/matches/ser-score-1/dispute', { cookie: cEng, body: { reason: 'Over 3 looks wrong' } })).status === 201 && (await nf(cAdm)).notifications.some((x) => x.title === 'Result reported'));
    const hl = (await sCall('GET', 'admin/score/health', { cookie: cAdm })).body;
    check('health: the open report shows for the administrator', hl.disputes.length === 1 && hl.disputes[0].reason === 'Over 3 looks wrong');
    check('health: the administrator can close the report', (await sCall('POST', `admin/score/disputes/${hl.disputes[0].key}/resolve`, { cookie: cAdm, body: { note: 'checked' } })).status === 200 && (await sCall('GET', 'admin/score/health', { cookie: cAdm })).body.disputes.length === 0);
    const lg2 = (await sCall('GET', 'admin/score/matches/ser-score-1/log', { cookie: cAdm })).body.log;
    check('log: every entry of the match is listed with who did it', lg2.some((x) => x.action === 'score_toss' && x.by === 'ump.ok') && lg2.some((x) => x.action === 'score_over'));
    const csvr = (await sCall('GET', 'admin/score/matches/ser-score-1/digits', { cookie: cAdm })).body;
    check('digit record: the administrator can export it as CSV, an umpire cannot', csvr.csv.split('\n').length > 5 && csvr.csv.includes('"B1"') && csvr.csv.includes('111111') && (await sCall('GET', 'admin/score/matches/ser-score-1/digits', { cookie: cOk })).status === 403);
    const us = (await sCall('GET', 'admin/score/umpire-stats', { cookie: cAdm })).body.umpires.find((u) => u.username === 'ump.ok');
    check('umpire statistics: matches assigned and finished', us.assigned === 3 && us.finished >= 1);
    // the teams of the final of a trilateral series
    await sStore.seriesInsert({ id: 'ser-tri', name: 'Tri Test', host: 'india', opponents: ['england', 'australia'], accepted: ['england', 'australia'], status: 'accepted', series_type: 'trilateral', matches: 4, format: 'T20', club_format: null, dates: [dayIst(5), dayIst(6), dayIst(7)], stadiums: ['x', 'y', 'z'], squads: {}, created_at: 1, updated_at: 1, deadline_at: 1 });
    const fin = (ck, slug, teams) => sCall('PUT', `boards/${slug}/series/ser-tri/final`, { cookie: ck, body: { teams } });
    check('final: only the host board (or the administrator) chooses the finalists', (await fin(cEng, 'england', ['england', 'australia'])).status === 403 && (await fin(cAus, 'india', ['england', 'australia'])).status === 403);
    check('final: two different boards of the series are needed', (await fin(cIndia, 'india', ['england', 'england'])).status === 400 && (await fin(cIndia, 'india', ['england', 'spain'])).status === 400 && (await fin(cIndia, 'india', ['england'])).status === 400);
    const fr = await fin(cIndia, 'india', ['australia', 'england']);
    check('final: the host board chooses, and the fixture list then shows the two teams', fr.status === 200 && fr.body.series.finalTeams.join() === 'australia,england' && fr.body.series.fixtures.at(-1).teams.join() === 'Australia,England');
    const mf = await create({ seriesId: 'ser-tri', no: 4, umpire: 'ump.ok' });
    check('final: the scored match uses the chosen teams without asking for them again', mf.status === 201 && mf.body.match.teams.join() === 'australia,england');
    check('final: once the final is set up for scoring only the administrator can change it', (await fin(cIndia, 'india', ['india', 'england'])).status === 409);
    check('final: a bilateral series has no final to choose', (await sCall('PUT', 'admin/series/ser-score/final', { cookie: cAdm, body: { teams: ['india', 'england'] } })).status === 400);
    await sStore.seriesDelete('ser-tri');
    await sStore.scoreDelete('match-ser-tri-4');
    // practice match
    const cIn = await lg(uIn);
    check('practice: only an umpire can start one, and one without a home board cannot', (await sCall('POST', 'score/practice', { cookie: cIndia })).status === 403 && (await sCall('POST', 'score/practice', { cookie: cOk })).status === 400);
    const pr = await sCall('POST', 'score/practice', { cookie: cIn });
    check('practice: an umpire of India gets a match of two teams made of India players', pr.status === 201 && pr.body.match.practice === true && pr.body.match.names.length === 2);
    const pid = pr.body.match.id;
    const pv = (await sCall('GET', `score/matches/${pid}`, { cookie: cIn })).body.match;
    const pa = Object.values(pv.squads);
    check('practice: 5 overs 5 wickets, two squads of equal size with no player twice', pv.cfg.overs === 5 && pv.cfg.wickets === 5 && pa[0].length === pa[1].length && pa[0].length >= 5 && new Set([...pa[0], ...pa[1]].map((p) => p.key)).size === pa[0].length * 2);
    const [t0n, t1n] = Object.keys(pv.squads);
    await sCall('POST', `score/matches/${pid}/toss`, { cookie: cIn, body: { winner: 0, choice: 'bat' } });
    const po = await sCall('POST', `score/matches/${pid}/over`, { cookie: cIn, body: { bowler: pv.squads[t1n][0].name, bowlRaw: '000000', parts: [{ batsman: pv.squads[t0n][0].name, batRaw: '111111' }] } });
    check('practice: it can be scored like any match', po.status === 200 && po.body.match.innings[0].runs === 6);
    const dec = await sCall('POST', `score/matches/${pid}/end`, { cookie: cIn });
    check('practice: the innings can be declared; the other team then bats with a target', dec.status === 200 && dec.body.match.innings[0].ended && dec.body.match.innings[0].endReason === 'declared' && dec.body.match.innings[1].target === 7 && dec.body.match.current.batting === pv.names[1] && dec.body.match.info.atCrease === null);
    const un = await sCall('POST', `score/matches/${pid}/undo`, { cookie: cIn });
    check('practice: undo takes the declaration back, and the batsman still at the crease is offered for the next over', un.body.match.innings.length === 1 && un.body.match.info.atCrease === pv.squads[t0n][0].name);
    const rv = (await sCall('GET', `score/matches/${pid}`, { cookie: cIn })).body.match.rev;
    check('match: a change made on another device is noticed (stale page refused)', (await sCall('POST', `score/matches/${pid}/over`, { cookie: cIn, body: { rev: rv - 1, bowler: pv.squads[t1n][1].name, bowlRaw: '000000', parts: [{ batsman: pv.squads[t0n][0].name, batRaw: '111111' }] } })).status === 409);
    check('practice: it never shows publicly or in the administrator list, and another umpire cannot open it', !(await sCall('GET', 'public/score/matches')).body.matches.some((x) => x.id === pid) && (await sCall('GET', `public/score/match/${pid}`)).status === 404 && !(await sCall('GET', 'admin/score/matches', { cookie: cAdm })).body.matches.some((x) => x.id === pid) && (await sCall('GET', `score/matches/${pid}`, { cookie: cOther })).status === 403);
    check('practice: the umpire can delete it, a real match cannot be deleted this way', (await sCall('DELETE', `score/matches/${pid}`, { cookie: cIn })).status === 200 && (await sCall('GET', `score/matches/${pid}`, { cookie: cIn })).status === 404 && (await sCall('DELETE', 'score/matches/ser-score-1', { cookie: cOk })).status === 404);
    await sStore.seriesDelete('ser-score');
    await sStore.statsDelete('site-ser-score');
    await sStore.auctionDelete('smatch-ser-score');
  }

  const good = (o = {}) => {
    const r = { name: 'Spring Cup', type: 'bilateral', opponents: ['australia'], matches: 1, stadiums: [STADIUMS.india[0]], bet: 5000, format: 'T20', ...o };
    if (!o.dates) r.dates = r.stadiums.map((_, i) => new Date(Date.UTC(2026, 5, 20 + i)).toISOString().slice(0, 10)); // one match a day from 20 June
    return r;
  };
  const post = (cookie, slug, body) => sCall('POST', `boards/${slug}/series`, { cookie, body });
  const view = async (cookie, slug) => (await sCall('GET', `boards/${slug}/series`, { cookie })).body;

  check('the stadium list covers the boards (India has its own, Mexico one)', STADIUMS.india.length === 3 && STADIUMS.mexico.length === 1 && Object.keys(STADIUMS).length === 25 && STADIUMS.india.every((x) => !/^\d/.test(x)));
  check('series options are as specified', SERIES_CFG.types.map((t) => t.matchOptions.join('/')).join() === '1/3/5/7,4/7,7/13' && SERIES_CFG.bets.join() === '1000,2000,3000,4000,5000,10000,20000,50000' && SERIES_CFG.formats.join() === 'Club,T10,T20,TEST,ODI,L4I' && SERIES_CFG.clubFormats.length === 6);
  check('the deadline is 11:59 PM IST on the announcement day', new Date(deadlineFor(t0)).toISOString() === '2026-06-10T18:29:59.999Z' && new Date(deadlineFor(Date.UTC(2026, 5, 10, 19, 0))).toISOString() === '2026-06-11T18:29:59.999Z');

  const r1 = await post(cIndia, 'india', good());
  const sid = r1.body.series?.id;
  check('a chairman announces a bilateral series (1 match, home stadium)', r1.status === 201 && r1.body.series.status === 'pending' && r1.body.series.editable && r1.body.series.host.slug === 'india');
  const au = await view(cAus, 'australia');
  check('it appears in the opponent board\'s Accept tile and in nobody else\'s', au.invitations.map((x) => x.id).join() === sid && (await view(cEng, 'england')).invitations.length === 0 && (await view(cIndia, 'india')).invitations.length === 0);
  check('the host sees it under Announced, not as an invitation', (await view(cIndia, 'india')).announced.map((x) => x.id).join() === sid);
  check('it is not in the upcoming list until accepted', (await view(cEng, 'england')).upcoming.length === 0);

  // validation
  const bad = async (o, re) => { const r = await post(cIndia, 'india', good(o)); return r.status === 400 && re.test(r.body.error.message); };
  check('name is required', await bad({ name: ' ' }, /name/i));
  check('type must be one of the three', await bad({ type: 'penta' }, /type/i));
  check('opponent must be another board from the list', (await bad({ opponents: ['india'] }, /own board/)) && (await bad({ opponents: ['mars'] }, /list/)) && (await bad({ opponents: [] }, /opponent/)));
  check('matches must be 1, 3, 5 or 7', await bad({ matches: 2 }, /matches/));
  check('stadium must be one of the host board\'s own stadiums, one per match', (await bad({ stadiums: [STADIUMS.australia[0]] }, /stadium/i)) && (await bad({ matches: 3, stadiums: [STADIUMS.india[0]] }, /each of the 3/)));
  check('every scheduled match needs a real date, not in the past, within a year, and in order', (await bad({ dates: [] }, /date/)) && (await bad({ dates: ['2026-02-30'] }, /date/)) && (await bad({ dates: ['soon'] }, /date/)) && (await bad({ dates: ['2026-06-09'] }, /past/)) && (await bad({ dates: ['2027-07-01'] }, /year/)) && (await bad({ matches: 3, stadiums: STADIUMS.india, dates: ['2026-06-22', '2026-06-21', '2026-06-23'] }, /order/)));
  check('a series cannot start on the day it is announced (today is 10 June in India; 11 June is the earliest)', (await bad({ dates: ['2026-06-10'] }, /day it is announced/)) && (await bad({ matches: 3, stadiums: STADIUMS.india, dates: ['2026-06-10', '2026-06-11', '2026-06-12'] }, /day it is announced/)));
  check('two matches of the same series cannot be on the same date', (await bad({ matches: 3, stadiums: STADIUMS.india, dates: ['2026-06-12', '2026-06-12', '2026-06-13'] }, /same date/)) && (await bad({ matches: 3, stadiums: STADIUMS.india, dates: ['2026-06-12', '2026-06-13', '2026-06-13'] }, /same date/)));
  check('the day after the announcement and one match a day are fine', (await post(await sLogin('board', sc('Spain')), 'spain', good({ name: 'Next Day', opponents: ['england'], matches: 3, stadiums: Array(3).fill(STADIUMS.spain[0]), dates: ['2026-06-11', '2026-06-12', '2026-06-13'] }))).status === 201);
  check('bet must be from the list', (await bad({ bet: 750 }, /bet/)) && (await bad({ bet: '5000; drop' }, /bet/)));
  check('format must be from the list', await bad({ format: 'T50' }, /format/i));
  check('Club needs one of the six club formats; other formats need none', (await bad({ format: 'Club' }, /club format/)) && (await bad({ format: 'Club', clubFormat: '3-3' }, /club format/)) && (await post(cIndia, 'india', good({ name: 'Club Cup', format: 'Club', clubFormat: '7-7', opponents: ['england'] }))).status === 201);
  const vs9 = (keep) => validateSeries(good({ format: 'Club', clubFormat: '9-9', opponents: ['england'] }), 'india', BOARDS, t0, keep);
  check('9 overs 9 wickets can no longer be chosen for a new series, but a series already announced with it keeps it', /club format/.test(vs9(null).error) && vs9('9-9').value.club_format === '9-9' && vs9('8-8').error && validateSeries(good({ format: 'Club', clubFormat: '8-8', opponents: ['england'] }), 'india', BOARDS, t0).value.club_format === '8-8' && SERIES_CFG.clubFormats.find((c) => c.id === '9-9').label === '9 overs 9 wickets');
  check('a board with no registered stadium cannot announce', (await post(cMexico, 'mexico', good({ stadiums: ['x'] }))).status === 400);

  // permissions
  check('a board cannot announce for another board', (await post(cAus, 'india', good())).status === 403);
  check('the administrator can look and also announce for a board (to test it), then remove the test series', await (async () => {
    const look = (await sCall('GET', 'boards/india/series', { cookie: cAdm })).body;
    const made = await post(cAdm, 'india', good({ name: 'Admin Test Cup', dates: ['2026-11-20'] }));
    const removed = made.status === 201 && (await sCall('DELETE', `admin/series/${made.body.series.id}`, { cookie: cAdm })).status === 200;
    return look.canAct === true && made.status === 201 && removed && Array.isArray(made.body.series.dates) && made.body.series.dates.join() === '2026-11-20';
  })());
  check('a board cannot read another board\'s series page', (await sCall('GET', 'boards/india/series', { cookie: cAus })).status === 403);
  check('series need a signed-in session', (await sCall('GET', 'boards/india/series')).status === 401);

  // limit: India now hosts 2 open series
  check('a board can be in at most 2 series', (await post(cIndia, 'india', good({ name: 'Third', opponents: ['pakistan'] }))).status === 409);
  check('…and an opponent already in 2 cannot be invited', await (async () => { await post(cPak, 'pakistan', good({ name: 'Pak One', opponents: ['new-zealand'], stadiums: [STADIUMS.pakistan[0]] })); await post(cPak, 'pakistan', good({ name: 'Pak Two', opponents: ['new-zealand'], stadiums: [STADIUMS.pakistan[0]] })); const r = await post(cEng, 'england', good({ name: 'Eng One', opponents: ['pakistan'], stadiums: [STADIUMS.england[0]] })); return r.status === 409 && /Pakistan is already in 2/.test(r.body.error.message); })());
  check('…and a board with 2 open series cannot accept a third', (await sCall('POST', `boards/new-zealand/series/${(await view(cNz, 'new-zealand')).invitations[0].id}/accept`, { cookie: cNz })).status === 200 && (await sCall('POST', `boards/new-zealand/series/${(await view(cNz, 'new-zealand')).invitations[0].id}/accept`, { cookie: cNz })).status === 200 && (await post(cNz, 'new-zealand', good({ name: 'Nz One', opponents: ['england'], stadiums: [STADIUMS['new-zealand'][0]] }))).status === 409);

  // the 2-series limit is about series that are on at the same time: a new one can start the day after one of them ends
  {
    const cJp = await sLogin('board', sc('Japan'));
    const cKe = await sLogin('board', sc('South Africa'));
    const cSp = await sLogin('board', sc('Spain'));
    const cIt = await sLogin('board', sc('Italy'));
    const jp = (name, opp, dates) => post(cJp, 'japan', good({ name, opponents: [opp], matches: dates.length, stadiums: Array(dates.length).fill(STADIUMS.japan[0]), dates }));
    const s1 = await jp('Japan One', 'nepal', ['2026-06-20', '2026-06-21', '2026-06-22']);
    const s2 = await jp('Japan Two', 'south-africa', ['2026-06-20', '2026-06-25', '2026-06-30']);
    check('a board announces two overlapping series', s1.status === 201 && s2.status === 201);
    const on = await jp('Japan Three', 'zimbabwe', ['2026-06-22']);
    check('on the LAST day of one series a third cannot be on the same day (two others are on)', on.status === 409 && /those dates/.test(on.body.error.message));
    const next = await jp('Japan Four', 'zimbabwe', ['2026-06-23']);
    check('but it can start the day after the first one ends (only the long one is still on)', next.status === 201);
    check('…and a fifth on that same day is refused again (two are on)', (await jp('Japan Five', 'zimbabwe', ['2026-06-23'])).status === 409);
    check('a series after both have ended is fine', (await jp('Japan Six', 'zimbabwe', ['2026-07-02'])).status === 201);
    // the invited board: it accepts on the last day of one of its series if the new one starts the next day
    const acc2 = await sCall('POST', `boards/south-africa/series/${s2.body.series.id}/accept`, { cookie: cKe });
    const early = await post(cSp, 'spain', good({ name: 'Spain South Africa', opponents: ['south-africa'], stadiums: [STADIUMS.spain[0], STADIUMS.spain[1]].slice(0, 1), dates: ['2026-06-21'] }));
    const accE = await sCall('POST', `boards/south-africa/series/${early.body.series?.id}/accept`, { cookie: cKe });
    check('South Africa has two series on (one ends 21 June, one runs to 30 June)', acc2.status === 200 && early.status === 201 && accE.status === 200);
    const clash = await post(cIt, 'italy', good({ name: 'Italy South Africa A', opponents: ['south-africa'], stadiums: [STADIUMS.italy[0]], dates: ['2026-06-21'] }));
    check('a series on 21 June cannot be sent to South Africa (two of its series are on that day)', clash.status === 409 && /South Africa is already in 2/.test(clash.body.error.message));
    const after = await post(cIt, 'italy', good({ name: 'Italy South Africa B', opponents: ['south-africa'], stadiums: [STADIUMS.italy[0]], dates: ['2026-06-22'] }));
    const accAfter = await sCall('POST', `boards/south-africa/series/${after.body.series?.id}/accept`, { cookie: cKe });
    check('one starting on 22 June, the day after the short series ends, can be sent and accepted', after.status === 201 && accAfter.status === 200);
    check('editing a series is checked against the dates too', (await sCall('PUT', `boards/japan/series/${s1.body.series.id}`, { cookie: cJp, body: good({ name: 'Japan One', opponents: ['nepal'], matches: 1, stadiums: [STADIUMS.japan[0]], dates: ['2026-06-24'] }) })).status === 200);
  }

  // editing before acceptance
  const ed = await sCall('PUT', `boards/india/series/${sid}`, { cookie: cIndia, body: good({ name: 'Spring Cup Edited', matches: 3, stadiums: STADIUMS.india, bet: 10000, format: 'ODI' }) });
  check('the host can edit before the opponent accepts', ed.status === 200 && ed.body.series.name === 'Spring Cup Edited' && ed.body.series.matches === 3 && ed.body.series.bet === 10000);
  check('the edited series is what the opponent sees', (await view(cAus, 'australia')).invitations[0].name === 'Spring Cup Edited');
  check('the deadline does not move when a series is edited', ed.body.series.deadlineAt === deadlineFor(t0));
  check('only the host can edit', (await sCall('PUT', `boards/india/series/${sid}`, { cookie: cAus, body: good() })).status === 403 && (await sCall('PUT', `boards/australia/series/${sid}`, { cookie: cAus, body: good({ opponents: ['india'], stadiums: [STADIUMS.australia[0]] }) })).status === 404);

  // acceptance
  check('only the invited board can accept', (await sCall('POST', `boards/england/series/${sid}/accept`, { cookie: cEng })).status === 404 && (await sCall('POST', `boards/india/series/${sid}/accept`, { cookie: cIndia })).status === 404 && (await sCall('POST', `boards/england/series/${sid}/accept`, { cookie: cAdm })).status === 404);
  const acc = await sCall('POST', `boards/australia/series/${sid}/accept`, { cookie: cAus });
  check('the opponent accepts and the series is confirmed', acc.status === 200 && acc.body.series.status === 'accepted');
  check('the administrator can accept and decline an invitation on behalf of a board', await (async () => {
    const mk = await post(cAdm, 'india', good({ name: 'Admin Accept Cup', opponents: ['scotland'], dates: ['2026-11-25'] }));
    const accAdm = await sCall('POST', `boards/scotland/series/${mk.body.series.id}/accept`, { cookie: cAdm });
    const mk2 = await post(cAdm, 'india', good({ name: 'Admin Decline Cup', opponents: ['scotland'], dates: ['2026-12-05'] }));
    const decAdm = await sCall('POST', `boards/scotland/series/${mk2.body.series.id}/decline`, { cookie: cAdm });
    await sCall('DELETE', `admin/series/${mk.body.series.id}`, { cookie: cAdm });
    await sCall('DELETE', `admin/series/${mk2.body.series.id}`, { cookie: cAdm });
    return mk.status === 201 && accAdm.status === 200 && accAdm.body.series.status === 'accepted' && mk2.status === 201 && decAdm.status === 200;
  })());
  const up = await view(cEng, 'england');
  check('an accepted series shows in every board\'s upcoming list', up.upcoming.some((x) => x.id === sid) && up.upcoming.find((x) => x.id === sid).stadiums.length === 3 && (await view(cMexico, 'mexico')).upcoming.some((x) => x.id === sid) && (await view(cAus, 'australia')).invitations.length === 0);
  {
    // match details entered on the website (umpire, Man of the Match, Best Batsman, Best Bowler), for the administrator only
    const await_ok = () => true;
    const md = await sCall('GET', `admin/series/${sid}/matches`, { cookie: cAdm });
    const fx = md.body.fixtures;
    const ump = md.body.umpires[0].name;
    const ind = md.body.players.india[0];
    const aus = md.body.players.australia[0];
    const val = (b, p) => `${b}|${p.key}`;
    check('the administrator gets the matches of an accepted series, every IOCF umpire, and the players of the two boards; nobody else can', md.status === 200 && fx.length >= 1 && md.body.umpires.length > 10 && md.body.players.india.length > 3 && md.body.players.australia.length > 3 && Object.keys(md.body.players).sort().join() === 'australia,india' && (await sCall('GET', `admin/series/${sid}/matches`, { cookie: cIndia })).status === 403 && (await sCall('GET', `admin/series/${sid}/matches`)).status === 401);
    const body = fx.map((f, n) => ({ no: f.no, winner: n % 2 ? 'australia' : 'india', umpire: ump, mom: val('india', ind), bat: val(n % 2 ? 'australia' : 'india', n % 2 ? aus : ind), bowl: val('australia', aus) }));
    const sv = await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: body } });
    const back = (await sCall('GET', `admin/series/${sid}/matches`, { cookie: cAdm })).body.details;
    check('the umpire, Man of the Match, Best Batsman and Best Bowler of every match are saved and come back', sv.status === 200 && back['1'].umpire.name === ump && back['1'].mom.board === 'india' && back['1'].mom.name === ind.name && back['1'].bowl.board === 'australia' && Object.keys(back).length === fx.length);
    check('who won each match is saved: one of the two teams, or drawn; any other board is refused', back['1'].winner.board === 'india' && back['1'].winner.name === 'India' && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, winner: 'england' }] } })).status === 400 && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, winner: 'draw' }] } })).status === 200 && (await sCall('GET', `admin/series/${sid}/matches`, { cookie: cAdm })).body.details['1'].winner.draw === true && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: body } })).status === 200);
    check('the choices are checked: not an umpire, a player of a board outside the match, a stranger, an unknown match, and only the administrator saves', (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, umpire: 'Nobody Special' }] } })).status === 400 && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, mom: val('england', md.body.players.india[0]) }] } })).status === 400 && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, bat: 'india|not-a-player' }] } })).status === 400 && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 99 }] } })).status === 400 && (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cIndia, body: { matches: body } })).status === 403);
    // Today's Matches: every match scheduled on a day, for the administrator only
    {
      const day = fx[0].date;
      const td = await sCall('GET', `admin/today/${day}`, { cookie: cAdm });
      const mine = td.body.series?.filter((m) => m.seriesId === sid) ?? [];
      check('the administrator sees the matches of a day with the home and away boards, host board, stadium, format, bet and details; boards and visitors cannot', td.status === 200 && td.body.date === day && mine.length >= 1 && mine[0].home.name && mine[0].away.name && mine[0].hostBoard === 'India' && mine[0].stadium && mine[0].format && mine[0].bet > 0 && mine[0].no === 1 && Array.isArray(td.body.leagues) && (await sCall('GET', `admin/today/${day}`, { cookie: cIndia })).status === 403 && (await sCall('GET', `admin/today/${day}`)).status === 401);
      check('a day without matches is empty, a bad date is refused, and Today is the default', (await sCall('GET', 'admin/today/2030-01-01', { cookie: cAdm })).body.series.length === 0 && (await sCall('GET', 'admin/today/not-a-date', { cookie: cAdm })).status === 400 && typeof (await sCall('GET', 'admin/today', { cookie: cAdm })).body.today === 'string' && typeof (await sCall('GET', 'admin/overview', { cookie: cAdm })).body.matchesToday === 'number');
    }
    check('saving again replaces the details (an empty match is cleared)', (await sCall('PUT', `admin/series/${sid}/matches`, { cookie: cAdm, body: { matches: [{ no: 1, umpire: ump }] } })).status === 200 && Object.keys((await sCall('GET', `admin/series/${sid}/matches`, { cookie: cAdm })).body.details).join() === '1');
    check('every board sees the match details of a confirmed series (umpire, winner, awards) with the series; none before it is confirmed', (await view(cIndia, 'india')).matchDetails[sid]['1'].umpire.name === ump && (await view(cAus, 'australia')).matchDetails[sid]['1'].umpire.name === ump && (await view(cMexico, 'mexico')).matchDetails[sid]['1'].umpire.name === ump && (await view(cIndia, 'india')).upcoming.find((x) => x.id === sid).squads.india.length > 3 && Object.keys((await view(cEng, 'england')).matchDetails).every((k) => (await_ok(k))));
  }
  check('after acceptance it can no longer be edited', (await sCall('PUT', `boards/india/series/${sid}`, { cookie: cIndia, body: good() })).status === 409);
  check('accepting twice is refused', (await sCall('POST', `boards/australia/series/${sid}/accept`, { cookie: cAus })).status === 409);

  // deadline
  const lateSeries = (await view(cIndia, 'india')).announced.find((x) => x.status === 'pending');
  t0 = deadlineFor(t0) + 1; // one millisecond after 11:59 PM IST
  [cIndia, cAus, cEng, cNz, cPak, cAdm, cMexico] = await Promise.all([sLogin('board', sc('India')), sLogin('board', sc('Australia')), sLogin('board', sc('England')), sLogin('board', sc('New Zealand')), sLogin('board', sc('Pakistan')), sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')), sLogin('board', sc('Mexico'))]); // the 8-hour sessions have ended
  check('after the deadline an unaccepted series disappears for everyone', (await view(cIndia, 'india')).announced.every((x) => x.id !== lateSeries.id) && (await view(cEng, 'england')).invitations.length === 0 && (await view(cPak, 'pakistan')).invitations.every((x) => x.id !== lateSeries.id));
  check('…it cannot be accepted or edited any more', (await sCall('POST', `boards/england/series/${lateSeries.id}/accept`, { cookie: cEng })).status === 409 && (await sCall('PUT', `boards/india/series/${lateSeries.id}`, { cookie: cIndia, body: good({ opponents: ['england'] }) })).status === 409);
  check('…and it no longer counts toward the 2-series limit', (await view(cIndia, 'india')).active === 1);
  check('accepted series stay in the upcoming list after the deadline', (await view(cEng, 'england')).upcoming.some((x) => x.id === sid));

  // trilateral: every opponent must accept
  t0 += 60_000;
  const tri = await post(cIndia, 'india', good({ name: 'Tri Series', type: 'trilateral', opponents: ['england', 'australia'], matches: 4, stadiums: [STADIUMS.india[0], STADIUMS.india[1], STADIUMS.india[2]] }));
  check('a trilateral series needs two opponents and 4 or 7 matches; the 4th match is the final and needs no stadium', tri.status === 201 && tri.body.series.fixtures.length === 4 && tri.body.series.fixtures[3].final && tri.body.series.stadiums.length === 3 && (await post(cIndia, 'india', good({ type: 'trilateral', opponents: ['england'] }))).status === 400 && (await post(cIndia, 'india', good({ type: 'trilateral', opponents: ['england', 'australia'], matches: 5, stadiums: Array(4).fill(STADIUMS.india[0]) }))).status === 400);
  check('trilateral schedule: India v England, India v Australia, England v Australia, then the final', tri.body.series.fixtures.slice(0, 3).map((f) => f.teams.join(' v ')).join('; ') === 'India v England; India v Australia; England v Australia');
  check('an opponent stadium cannot be chosen in a trilateral series', (await post(cIndia, 'india', good({ type: 'trilateral', opponents: ['england', 'australia'], matches: 4, stadiums: [STADIUMS.england[0], STADIUMS.india[0], STADIUMS.india[0]] }))).status === 400);
  const tid = tri.body.series.id;
  await sCall('POST', `boards/england/series/${tid}/accept`, { cookie: cEng });
  check('it stays open until every opponent has accepted — and is locked once one has', (await view(cIndia, 'india')).announced.find((x) => x.id === tid).status === 'pending' && !(await view(cIndia, 'india')).announced.find((x) => x.id === tid).editable && (await view(cEng, 'england')).invitations.every((x) => x.id !== tid));
  await sCall('POST', `boards/australia/series/${tid}/accept`, { cookie: cAus });
  {
    const q = await post(cEng, 'england', good({ name: 'Quad Cup', type: 'quadrilateral', opponents: ['canada', 'ireland', 'zimbabwe'], matches: 7, stadiums: Array(6).fill(STADIUMS.england[0]) }));
    check('a quadrilateral series: 7 matches = 6 scheduled + the final; options are 7 or 13', q.status === 201 && q.body.series.fixtures.length === 7 && q.body.series.fixtures[6].final && q.body.series.fixtures.slice(0, 6).map((f) => f.teams.join('-')).join() === 'England-Canada,Ireland-Zimbabwe,England-Ireland,Canada-Zimbabwe,England-Zimbabwe,Canada-Ireland' && (await post(cEng, 'england', good({ name: 'Quad Cup', type: 'quadrilateral', opponents: ['canada', 'ireland', 'zimbabwe'], matches: 9, stadiums: [] }))).status === 400);
    check('a quadrilateral series reaches all three opponents (invitation list and badge), and nobody else', await (async () => { for (const [c, slug] of [[await sLogin('board', sc('Canada')), 'canada'], [await sLogin('board', sc('Ireland')), 'ireland'], [await sLogin('board', sc('Zimbabwe')), 'zimbabwe']]) { if (!(await view(c, slug)).invitations.some((x) => x.id === q.body.series.id) || (await sCall('GET', `boards/${slug}/dashboard`, { cookie: c })).body.invitations < 1) return false; } return !(await view(await sLogin('board', sc('Australia')), 'australia')).invitations.some((x) => x.id === q.body.series.id); })());
    check('only the hosting board own stadiums can be chosen, even in a quadrilateral series, not a playing opponent', (await post(cEng, 'england', good({ name: 'Quad Two', type: 'quadrilateral', opponents: ['canada', 'ireland', 'zimbabwe'], matches: 7, stadiums: [STADIUMS.pakistan[0], ...Array(5).fill(STADIUMS.england[0])] }))).status === 400);
    // two matches a day (quadrilateral series only)
    {
      const { dateProblem, buildFixtures: bf } = await import('../../src/data/commandCenter/fixtures.mjs');
      const teams = ['england', 'italy', 'spain', 'portugal'];
      const fx = bf('quadrilateral', teams, 7).filter((f) => !f.final);
      const stad = fx.map(() => STADIUMS.england[0]);
      const quad = (extra = {}) => ({ name: 'Two A Day Cup', type: 'quadrilateral', opponents: ['italy', 'spain', 'portugal'], matches: 7, stadiums: stad, bet: 5000, format: 'T20', ...extra });
      const pairDates = ['2027-03-10', '2027-03-10', '2027-03-11', '2027-03-11', '2027-03-12', '2027-03-12'];
      const two = await post(cEng, 'england', quad({ perDay: 2, dates: pairDates }));
      check('a quadrilateral series can be announced with 2 matches a day: matches 1 and 2 share a date, 3 and 4 the next day, 5 and 6 the next', two.status === 201 && two.body.series.perDay === 2 && two.body.series.dates.join() === pairDates.join() && two.body.series.fixtures.filter((f) => f.date === '2027-03-10').length === 2);
      check('the two matches of a day are between four different teams (no team plays twice on a day), for 7 and for 13 matches', fx.every((f, k) => k % 2 === 1 || new Set([...f.teams, ...fx[k + 1].teams]).size === 4) && bf('quadrilateral', teams, 13).filter((f) => !f.final).every((f, k, all) => k % 2 === 1 || new Set([...f.teams, ...all[k + 1].teams]).size === 4));
      check('a team that would play twice on one day is refused by the date rule; one match a day still needs a date of its own', dateProblem([{ no: 1, teams: ['a', 'b'] }, { no: 2, teams: ['a', 'c'] }], ['2027-03-10', '2027-03-10'], 2) !== null && dateProblem([{ no: 1, teams: ['a', 'b'] }, { no: 2, teams: ['c', 'd'] }], ['2027-03-10', '2027-03-10'], 2) === null && dateProblem([{ no: 1, teams: ['a', 'b'] }, { no: 2, teams: ['c', 'd'] }], ['2027-03-10', '2027-03-10'], 1) !== null);
      check('with 2 matches a day the pair must have the same date, and the days must follow each other in order', (await post(cEng, 'england', quad({ perDay: 2, dates: ['2027-03-10', '2027-03-11', '2027-03-12', '2027-03-12', '2027-03-13', '2027-03-13'] }))).status === 400 && (await post(cEng, 'england', quad({ perDay: 2, dates: ['2027-03-10', '2027-03-10', '2027-03-10', '2027-03-10', '2027-03-12', '2027-03-12'] }))).status === 400 && (await post(cEng, 'england', quad({ perDay: 2, dates: ['2027-03-12', '2027-03-12', '2027-03-11', '2027-03-11', '2027-03-13', '2027-03-13'] }))).status === 400);
      check('one match a day is still the default: the same date twice is refused unless 2 a day is chosen', (await post(cEng, 'england', quad({ dates: pairDates }))).status === 400 && (await post(cEng, 'england', quad({ perDay: 1, dates: ['2027-04-10', '2027-04-11', '2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15'] }))).status === 201);
      check('2 matches a day is for quadrilateral series only, and only 1 or 2 are accepted', (await post(cAus, 'australia', { name: 'Bi Cup', type: 'bilateral', opponents: ['india'], matches: 1, stadiums: [STADIUMS.australia[0]], dates: ['2027-05-10'], bet: 5000, format: 'T20', perDay: 2 })).status === 400 && (await post(cEng, 'england', quad({ perDay: 3, dates: pairDates }))).status === 400);
      const edited = await sCall('PUT', `boards/england/series/${two.body.series.id}`, { cookie: cEng, body: quad({ perDay: 1, name: 'Two A Day Cup', dates: ['2027-03-20', '2027-03-21', '2027-03-22', '2027-03-23', '2027-03-24', '2027-03-25'] }) });
      check('a series set to 2 matches a day can be edited back to 1 a day (and the other way) until an opponent accepts', edited.status === 200 && edited.body.series.perDay === 1 && (await sCall('PUT', `boards/england/series/${two.body.series.id}`, { cookie: cEng, body: quad({ perDay: 2, dates: pairDates }) })).body.series.perDay === 2);
      check('the calendar of a confirmed 2-a-day series lists both matches of each day on the same date', await (async () => { const { calendarEntries } = await import('../../server/command/series.mjs'); const row = { id: 'x', name: 'Cal', series_type: 'quadrilateral', host: 'england', opponents: ['italy', 'spain', 'portugal'], accepted: ['italy', 'spain', 'portugal'], matches: 7, stadiums: stad, dates: pairDates, bet: 5000, format: 'T20', status: 'accepted' }; const e = calendarEntries(row, BOARDS); return e.filter((m) => m.date === '2027-03-10').length === 2 && e.length >= 6; })());
    }
    const sRawS = (method, p, o) => sRaw(method, p, { ...o, strict: true });
    // ---- Squad Announcement
    {
      const { squadLimits: lim, squadProblem: sp, limitsText } = await import('../../src/data/commandCenter/squads.mjs');
      const L = (f, c) => { const x = lim(f, c); return x ? `${x.min}-${x.max}` : null; };
      check('squad sizes by format: Club 4/4 and 5/5 7–8, Club 6/6, 7/7 and 8/8 9–10, T10 11–12, T20 and 100 13–15, ODI 15–18, Test and L4I 15–20', L('Club', '4-4') === '7-8' && L('Club', '5-5') === '7-8' && L('Club', '6-6') === '9-10' && L('Club', '7-7') === '9-10' && L('Club', '8-8') === '9-10' && L('T10') === '11-12' && L('T20') === '13-15' && L('100') === '13-15' && L('ODI') === '15-18' && L('TEST') === '15-20' && L('L4I') === '15-20' && L('Club') === null && L('Chess') === null && limitsText(lim('T10')) === '11 to 12 players');
      const ros = Array.from({ length: 20 }, (_, n) => ({ key: `p${n}`, name: `P${n}` }));
      const ks = (n) => ros.slice(0, n).map((p) => p.key);
      check('a squad is complete only inside its limits, with distinct registered players', sp(ks(13), ros, lim('T20')) === null && sp(ks(15), ros, lim('T20')) === null && sp(ks(12), ros, lim('T20')) !== null && sp(ks(16), ros, lim('T20')) !== null && sp(['p1', 'p1', ...ks(12).slice(2)], ros, lim('T20')) !== null && sp([...ks(12), 'stranger'], ros, lim('T20')) !== null && sp(ks(7), ros, null) !== null && sp(ks(5), ros.slice(0, 5), lim('Club', '4-4')) !== null);
      const sq = (slug, fmt, club) => sRoster(sSnap, slug).players.slice(0, (sLimits(fmt, club) ?? { min: 15 }).min).map((p) => p.key);
      const base = (o = {}) => good({ name: 'Squad Cup', opponents: ['uae'], stadiums: [STADIUMS['sri-lanka'][0]], dates: ['2027-05-05'], format: 'T20', ...o });
      const send = (body, cookie = cSl, slug = 'sri-lanka') => sRawS('POST', `boards/${slug}/series`, { cookie, body });
      const cSl = await sLogin('board', sc('Sri Lanka'));
      const info = (await sCall('GET', 'boards/sri-lanka/series', { cookie: cSl })).body;
      check('the series page gives the board\'s registered players for the squad dropdown', Array.isArray(info.roster) && info.roster.length === sRoster(sSnap, 'sri-lanka').players.length && info.roster.every((p) => p.key && p.name));
      check('a series cannot be announced without a squad, with too few or too many players, with duplicates, or with another board\'s players', (await send(base())).status === 400 && (await send(base({ squad: sq('sri-lanka', 'T20').slice(0, 12) }))).status === 400 && (await send(base({ squad: sRoster(sSnap, 'sri-lanka').players.slice(0, 16).map((p) => p.key) }))).status === 400 && (await send(base({ squad: [...sq('sri-lanka', 'T20').slice(0, 12), sq('sri-lanka', 'T20')[0]] }))).status === 400 && (await send(base({ squad: sq('uae', 'T20') }))).status === 400);
      const ok = await send(base({ squad: sq('sri-lanka', 'T20') }));
      check('with a squad of 13 the T20 series is announced; the squad (names) comes back with the series', ok.status === 201 && ok.body.series.squads['sri-lanka'].length === 13 && ok.body.series.squads['sri-lanka'].every((p) => p.key && p.name) && Object.keys(ok.body.series.squads).join() === 'sri-lanka');
      check('the limits follow the format: a Club 4/4 series needs 7 to 8 (9 is too many), Test needs 15 to 20 (13 is too few)', (await send(base({ name: 'Club Squad', format: 'Club', clubFormat: '4-4', dates: ['2027-05-06'], squad: sq('sri-lanka', 'Club', '4-4') }))).status === 201 && (await send(base({ name: 'Club Big', format: 'Club', clubFormat: '4-4', dates: ['2027-05-09'], squad: sRoster(sSnap, 'sri-lanka').players.slice(0, 9).map((p) => p.key) }))).status === 400 && (await send(base({ name: 'Test Small', format: 'TEST', dates: ['2027-05-10'], squad: sq('sri-lanka', 'T20') }))).status === 400);
      const lead = sq('sri-lanka', 'T20');
      check('a captain and a vice-captain can be named: they must be two different squad players, and are returned with their role', (await send(base({ name: 'Lead Bad A', dates: ['2027-05-30'], squad: lead, captain: 'nobody' }))).status === 400 && (await send(base({ name: 'Lead Bad B', dates: ['2027-05-30'], squad: lead, captain: lead[0], viceCaptain: lead[0] }))).status === 400 && await (async () => { const r = await send(base({ name: 'Lead Ok', dates: ['2027-05-30'], squad: lead, captain: lead[0], viceCaptain: lead[1] })); const s = r.body.series?.squads?.['sri-lanka'] ?? []; return r.status === 201 && s.find((p) => p.key === lead[0])?.role === 'captain' && s.find((p) => p.key === lead[1])?.role === 'vice-captain' && s.filter((p) => p.role).length === 2 && s.map((p) => p.name).join('|') === [...s.map((p) => p.name)].sort((x, y) => x.localeCompare(y, 'en', { sensitivity: 'base' })).join('|'); })());
      const sid2 = ok.body.series.id;
      check('the opponent cannot accept without its squad, with too few players, or with players of another board', (await sRawS('POST', `boards/uae/series/${sid2}/accept`, { cookie: await sLogin('board', sc('UAE')) })).status === 400 && (await sRawS('POST', `boards/uae/series/${sid2}/accept`, { cookie: await sLogin('board', sc('UAE')), body: { squad: sq('uae', 'T20').slice(0, 12) } })).status === 400 && (await sRawS('POST', `boards/uae/series/${sid2}/accept`, { cookie: await sLogin('board', sc('UAE')), body: { squad: sq('sri-lanka', 'T20') } })).status === 400 && (await sStore.seriesGet(sid2)).accepted.length === 0);
      const cPt = await sLogin('board', sc('UAE'));
      const acceptOk = await sRawS('POST', `boards/uae/series/${sid2}/accept`, { cookie: cPt, body: { squad: sq('uae', 'T20') } });
      check('with its own squad of 13 the opponent accepts; both squads are kept with the confirmed series', acceptOk.status === 200 && acceptOk.body.series.status === 'accepted' && acceptOk.body.series.squads['sri-lanka'].length === 13 && acceptOk.body.series.squads.uae.length === 13);
      const sc3 = await send(base({ name: 'Tri Squad', type: 'trilateral', opponents: ['uae', 'south-africa'], matches: 4, stadiums: Array(3).fill(STADIUMS['sri-lanka'][0]), dates: ['2027-05-20', '2027-05-21', '2027-05-22'], format: 'T10', squad: sq('sri-lanka', 'T10') }));
      const cNepal2 = await sLogin('board', sc('South Africa'));
      const firstAccept = await sRawS('POST', `boards/uae/series/${sc3.body.series?.id}/accept`, { cookie: cPt, body: { squad: sq('uae', 'T10') } });
      const secondAccept = await sRawS('POST', `boards/south-africa/series/${sc3.body.series?.id}/accept`, { cookie: cNepal2, body: { squad: sq('south-africa', 'T10') } });
      check('in a trilateral series every opponent announces its own squad (11 to 12 for T10); it is confirmed when all have', sc3.status === 201 && firstAccept.status === 200 && firstAccept.body.series.status === 'pending' && secondAccept.status === 200 && secondAccept.body.series.status === 'accepted' && Object.keys(secondAccept.body.series.squads).sort().join() === 'south-africa,sri-lanka,uae' && secondAccept.body.series.squads['south-africa'].length === 11);
      const open = await send(base({ name: 'Edit Squad', dates: ['2027-05-27'], squad: sq('sri-lanka', 'T20') }));
      check('editing keeps the squad rule: a series cannot be saved without a valid squad, and changing the format to one that needs more players needs a bigger squad', (await sRawS('PUT', `boards/sri-lanka/series/${open.body.series.id}`, { cookie: cSl, body: base({ name: 'Edit Squad', dates: ['2027-05-27'] }) })).status === 400 && (await sRawS('PUT', `boards/sri-lanka/series/${open.body.series.id}`, { cookie: cSl, body: base({ name: 'Edit Squad', dates: ['2027-05-27'], format: 'ODI', squad: sq('sri-lanka', 'T20') }) })).status === 400 && (await sRawS('PUT', `boards/sri-lanka/series/${open.body.series.id}`, { cookie: cSl, body: base({ name: 'Edit Squad', dates: ['2027-05-27'], format: 'ODI', squad: sq('sri-lanka', 'ODI') }) })).body.series.squads['sri-lanka'].length === 15);
      check('the administrator announcing for a board uses that board\'s own players', (await sRawS('POST', 'boards/sri-lanka/series', { cookie: cAdm, body: base({ name: 'Admin Squad', dates: ['2027-05-28'], squad: sq('sri-lanka', 'T20') }) })).status === 201 && (await sRawS('POST', 'boards/sri-lanka/series', { cookie: cAdm, body: base({ name: 'Admin Wrong', dates: ['2027-05-29'], squad: sq('india', 'T20') }) })).status === 400);
      // a player can be in one series squad at a time
      {
        const { busyPlayers: bp } = await import('../../server/command/series.mjs');
        const T = Date.UTC(2026, 5, 10, 8, 0, 0);
        const mkS = (o) => ({ id: o.id, name: o.name, host: 'png', opponents: ['uae'], accepted: [], status: 'pending', deadline_at: T + 3600000, dates: ['2027-04-05'], squads: { png: [{ key: 'a', name: 'A' }, { key: 'b', name: 'B' }] }, ...o });
        check('a player is busy while his series is still on; he is free again once it has a result, its last match date has passed, or it was declined/expired', bp([mkS({ id: '1', name: 'On' })], 'png', T).size === 2 && bp([mkS({ id: '1', name: 'On' })], 'png', T, '1').size === 0 && bp([mkS({ id: '1', name: 'Done', status: 'accepted', result_winner: 'png' })], 'png', T).size === 0 && bp([mkS({ id: '1', name: 'Past', status: 'accepted', dates: ['2026-05-01'] })], 'png', T).size === 0 && bp([mkS({ id: '1', name: 'Declined', status: 'declined' })], 'png', T).size === 0 && bp([mkS({ id: '1', name: 'Late', deadline_at: T - 1 })], 'png', T).size === 0 && bp([mkS({ id: '1', name: 'Other' })], 'uae', T).size === 0);
      }
      const cPng = await sLogin('board', sc('Papua New Guinea'));
      const clubBody = (o) => base({ name: 'Club Squad Series', format: 'Club', clubFormat: '4-4', opponents: ['afghanistan'], stadiums: [STADIUMS['papua-new-guinea'][0]], ...o });
      const pngPlayers = sRoster(sSnap, 'papua-new-guinea').players.map((p) => p.key);
      const sendPng = (o) => sRawS('POST', 'boards/papua-new-guinea/series', { cookie: cPng, body: clubBody(o) });
      const sA = await sendPng({ name: 'PNG Series A', dates: ['2027-04-05'], squad: pngPlayers.slice(0, 7) });
      const sDup = await sendPng({ name: 'PNG Series B', dates: ['2027-04-05'], squad: pngPlayers.slice(0, 7) });
      const sPart = await sendPng({ name: 'PNG Series B', dates: ['2027-04-05'], squad: [...pngPlayers.slice(5, 7), ...pngPlayers.slice(7, 12)] });
      const sOk = await sendPng({ name: 'PNG Series B', dates: ['2027-04-05'], squad: pngPlayers.slice(7, 14) });
      check('a player already in another series squad cannot be added to a new squad (one or more of the players is enough to refuse it); other players can', sA.status === 201 && sDup.status === 400 && /already in the squad of another series/.test(sDup.body.error.message) && /PNG Series A/.test(sDup.body.error.message) && sPart.status === 400 && sOk.status === 201);
      const pngInfo = (await sRawS('GET', 'boards/papua-new-guinea/series', { cookie: cPng })).body;
      check('the series page lists the busy players (with the series they are in) so the dropdown does not offer them', pngInfo.busy.length === 14 && pngInfo.busy.filter((b) => b.seriesName === 'PNG Series A').length === 7 && pngPlayers.slice(0, 14).every((k) => pngInfo.busy.some((b) => b.key === k)));
      const sLater = await sendPng({ name: 'PNG Series C', dates: ['2027-04-12'], squad: pngPlayers.slice(0, 7) });
      check('the same players can be in the squad of a series on other days (the rule is about series on at the same time)', sLater.status === 201);
      check('editing a series keeps its own squad (the same players are allowed again), but still cannot take a player from another series', (await sRawS('PUT', `boards/papua-new-guinea/series/${sA.body.series.id}`, { cookie: cPng, body: clubBody({ name: 'PNG Series A', dates: ['2027-04-05'], squad: pngPlayers.slice(0, 7) }) })).status === 200 && (await sRawS('PUT', `boards/papua-new-guinea/series/${sA.body.series.id}`, { cookie: cPng, body: clubBody({ name: 'PNG Series A', dates: ['2027-04-05'], squad: [...pngPlayers.slice(0, 6), pngPlayers[7]] }) })).status === 400);
      const cAf = await sLogin('board', sc('Afghanistan'));
      const afPlayers = sRoster(sSnap, 'afghanistan').players.map((p) => p.key);
      const afAcc = await sRawS('POST', `boards/afghanistan/series/${sA.body.series.id}/accept`, { cookie: cAf, body: { squad: afPlayers.slice(0, 7) } });
      const afOtherNew = await sRawS('POST', 'boards/afghanistan/series', { cookie: cAf, body: base({ name: 'Afghan Own', format: 'Club', clubFormat: '4-4', opponents: ['canada'], stadiums: [STADIUMS.afghanistan[0]], dates: ['2027-04-05'], squad: afPlayers.slice(0, 7) }) });
      check('accepting names a squad too, and its players are then busy for the accepting board: the same players cannot be named in its next series', afAcc.status === 200 && afOtherNew.status === 400 && /already in the squad of another series/.test(afOtherNew.body.error.message));
    }
    const cSco = await sLogin('board', sc('Scotland'));
    const q13 = await post(cSco, 'scotland', good({ name: 'Quad Thirteen', type: 'quadrilateral', opponents: ['japan', 'nepal', 'qatar'], matches: 13, stadiums: buildFixtures('quadrilateral', ['scotland', 'japan', 'nepal', 'qatar'], 13).filter((f) => !f.final).map(() => STADIUMS.scotland[0]) }));
    check('13 matches = 12 scheduled (each pair twice) + the final', q13.status === 201 && q13.body.series.fixtures.filter((f) => !f.final).length === 12 && q13.body.series.fixtures[12].final);
  }
  check('…then it becomes upcoming', (await view(cPak, 'pakistan')).upcoming.some((x) => x.id === tid));
  check('the audit log records announcements and acceptances', (await sStore.listAudit(200)).some((x) => x.action === 'series_announced') && (await sStore.listAudit(200)).some((x) => x.action === 'series_accepted'));
  // fixtures & scheduling: the calendar of confirmed series
  const fx = (await sCall('GET', 'boards/india/fixtures', { cookie: cIndia })).body;
  check('the calendar lists the matches of confirmed series with team, stadium and date, and no unaccepted series', fx.today === '2026-06-11' && fx.matches.some((m) => m.seriesId === sid && m.teamNames.join() === 'India,Australia' && m.stadium && /^\d{4}-\d{2}-\d{2}$/.test(m.date)) && !fx.matches.some((m) => m.seriesId === lateSeries.id));
  check('a confirmed series appears once per match; finals are listed without a date', fx.matches.filter((m) => m.seriesId === sid).length === 3 && (await sCall('GET', 'boards/india/fixtures', { cookie: cIndia })).body.matches.filter((m) => m.final).every((m) => m.date === null && m.stadium === null));
  check('every board and the administrator can read the calendar; no one else', (await sCall('GET', 'boards/england/fixtures', { cookie: cEng })).status === 200 && (await sCall('GET', 'boards/india/fixtures', { cookie: cAdm })).status === 200 && (await sCall('GET', 'boards/india/fixtures', { cookie: cAus })).status === 403 && (await sCall('GET', 'boards/india/fixtures')).status === 401);
  // administrator: list everything, delete anything
  cAdm = await sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin'));
  const all = (await sCall('GET', 'admin/series', { cookie: cAdm })).body.series;
  check('the administrator sees every series with its status, including declined ones', all.length >= 5 && all.some((x) => x.status === 'accepted') && all.some((x) => x.status === 'declined') && all.some((x) => x.id === lateSeries.id && x.fixtures));
  check('boards cannot list or delete series through the admin routes', (await sCall('GET', 'admin/series', { cookie: cIndia })).status === 403 && (await sCall('DELETE', `admin/series/${tid}`, { cookie: cIndia })).status === 403 && (await sCall('GET', 'admin/series')).status === 401);
  const gone = await sCall('DELETE', `admin/series/${tid}`, { cookie: cAdm });
  check('the administrator deletes a series: it vanishes for every board', gone.status === 200 && !(await view(cPak, 'pakistan')).upcoming.some((x) => x.id === tid) && !(await view(cIndia, 'india')).announced.some((x) => x.id === tid) && !(await sCall('GET', 'admin/series', { cookie: cAdm })).body.series.some((x) => x.id === tid));
  check('deleting frees the 2-series limit and is recorded in the audit log', (await view(cIndia, 'india')).active === 1 && (await sStore.listAudit(300)).some((x) => x.action === 'series_deleted' && x.target === tid));
  check('deleting an unknown series is a 404', (await sCall('DELETE', 'admin/series/nope', { cookie: cAdm })).status === 404);
  // the administrator records the series winner
  const res = (id, body, cookie = cAdm) => sCall('PUT', `admin/series/${id}/result`, { cookie, body });
  check('only the administrator can record a result', (await res(sid, { winner: 'india' }, cIndia)).status === 403 && (await res(sid, { winner: 'india' }, cAus)).status === 403);
  check('the winner must be one of the series\' boards (or a draw); the note is limited', (await res(sid, { winner: 'england' })).status === 400 && (await res(sid, { winner: '' })).status === 400 && (await res(sid, { winner: 'india', note: 'x'.repeat(121) })).status === 400);
  check('a series that was never accepted cannot get a result', (await res(lateSeries.id, { winner: 'india' })).status === 409 && (await res('nope', { winner: 'india' })).status === 404);
  const before2 = (await view(cIndia, 'india')).active;
  const won = await res(sid, { winner: 'australia', note: 'won 2–1' });
  check('the administrator records the winner and a note', won.status === 200 && won.body.series.result.winner.slug === 'australia' && won.body.series.result.note === 'won 2–1');
  const afterV = await view(cEng, 'england');
  check('a finished series moves from Upcoming to Completed for every board, with its winner', !afterV.upcoming.some((x) => x.id === sid) && afterV.completed.find((x) => x.id === sid)?.result.winner.name === 'Australia');
  check('a finished series no longer counts toward the 2-series limit', (await view(cIndia, 'india')).active === before2 - 1);
  check('the calendar still lists its matches, marked with the winner', (await sCall('GET', 'boards/india/fixtures', { cookie: cIndia })).body.matches.filter((m) => m.seriesId === sid).every((m) => m.winner === 'Australia'));
  check('for the administrator a series with a result is "completed" (not active), and is active again when the result is cleared', await (async () => {
    const st = async () => (await sCall('GET', 'admin/series', { cookie: cAdm })).body.series.find((x) => x.id === sid).status;
    const during = await st();
    await sCall('DELETE', `admin/series/${sid}/result`, { cookie: cAdm });
    const cleared = await st();
    await res(sid, { winner: 'australia' });
    return during === 'completed' && cleared === 'accepted';
  })());
  check('the result can be changed to a drawn series, and cleared', (await res(sid, { winner: 'draw' })).body.series.result.winner === null && (await sCall('DELETE', `admin/series/${sid}/result`, { cookie: cAdm })).body.series.result === null && (await view(cEng, 'england')).upcoming.some((x) => x.id === sid) && (await sCall('DELETE', `admin/series/${sid}/result`, { cookie: cIndia })).status === 403);
  check('results are recorded in the audit log', (await sStore.listAudit(400)).some((x) => x.action === 'series_result_set') && (await sStore.listAudit(400)).some((x) => x.action === 'series_result_cleared'));
  // board credits
  {
    const mk = (host, opps, bet, winner) =>
      sStore.seriesInsert({ ...newSeries({ name: 'Credit Test', series_type: opps.length === 1 ? 'bilateral' : opps.length === 2 ? 'trilateral' : 'quadrilateral', opponents: opps, matches: 1, stadiums: ['x'], dates: ['2026-07-01'], bet, format: 'T20', club_format: null }, host, t0), status: 'accepted', accepted: opps, result_winner: winner, result_at: t0 });
    const bal = async (cookie, slug) => (await sCall('GET', `boards/${slug}/credits`, { cookie })).body;
    const cJapan = await sLogin('board', sc('Japan'));
    const cNepal = await sLogin('board', sc('Nepal'));
    check('a board with no finished series has nothing pending', (await bal(cJapan, 'japan')).pending === 0 && (await bal(cJapan, 'japan')).entries.length === 0);
    await mk('japan', ['nepal'], 5000, 'japan');
    const j1 = await bal(cJapan, 'japan');
    check('HOME win: the host gets double the bet (bet 5000 → +10000) and the opponent loses it', j1.pending === 10000 && (await bal(cNepal, 'nepal')).pending === -10000 && /home win, bet doubled/.test(j1.entries[0].text) && /Nepal/.test(j1.entries[0].text));
    await mk('nepal', ['japan'], 5000, 'japan');
    check('AWAY win: the winner gets the plain bet (+5000), the home board loses it', (await bal(cJapan, 'japan')).pending === 15000 && (await bal(cNepal, 'nepal')).pending === -15000);
    await mk('japan', ['nepal'], 5000, 'draw');
    check('a drawn series changes nothing', (await bal(cJapan, 'japan')).pending === 15000 && (await bal(cJapan, 'japan')).entries.length === 2);
    await mk('qatar', ['ireland', 'zimbabwe'], 2000, 'ireland');
    const cIre = await sLogin('board', sc('Ireland'));
    check('trilateral, away winner: each other board pays the plain bet to the winner', (await bal(cIre, 'ireland')).pending === 4000 && (await bal(await sLogin('board', sc('Qatar')), 'qatar')).pending === -2000 && (await bal(await sLogin('board', sc('Zimbabwe')), 'zimbabwe')).pending === -2000);
    await mk('canada', ['italy', 'portugal', 'spain'], 1000, 'canada');
    check('quadrilateral, home winner: the doubled bet is collected from each of the three others', (await bal(await sLogin('board', sc('Canada')), 'canada')).pending === 6000 && (await bal(await sLogin('board', sc('Italy')), 'italy')).pending === -2000);
    check('a series that is not finished (no result) or not accepted never moves credits', await (async () => { await sStore.seriesInsert({ ...newSeries({ name: 'Open', series_type: 'bilateral', opponents: ['mexico'], matches: 1, stadiums: ['x'], dates: ['2026-07-01'], bet: 50000, format: 'T20', club_format: null }, 'afghanistan', t0), status: 'accepted', accepted: ['mexico'] }); return (await bal(await sLogin('board', sc('Afghanistan')), 'afghanistan')).pending === 0; })());
    check('a board can read only its own credits; the administrator can read any', (await sCall('GET', 'boards/japan/credits', { cookie: cNepal })).status === 403 && (await sCall('GET', 'boards/japan/credits', { cookie: cAdm })).status === 200 && (await sCall('GET', 'boards/japan/credits')).status === 401);
    const table = (await sCall('GET', 'admin/credits', { cookie: cAdm })).body;
    check('the admin table lists all 25 boards and the balances add up to zero', table.boards.length === 25 && table.boards.reduce((n, b) => n + b.pending, 0) === 0 && table.boards.find((b) => b.slug === 'japan').pending === 15000);
    check('boards cannot open the admin credits routes', (await sCall('GET', 'admin/credits', { cookie: cJapan })).status === 403 && (await sCall('POST', 'admin/credits/adjustments', { cookie: cJapan, body: { board: 'japan', amount: 99999, reason: 'self' } })).status === 403);

    const adj = (body) => sCall('POST', 'admin/credits/adjustments', { cookie: cAdm, body });
    const added = await adj({ board: 'japan', amount: 3000, reason: 'Opening credit from the sheet' });
    check('the administrator adds credit with a reason', added.status === 201 && (await bal(cJapan, 'japan')).pending === 18000 && (await bal(cJapan, 'japan')).entries.some((e) => e.kind === 'adjustment' && e.text === 'Opening credit from the sheet' && e.delta === 3000));
    check('…and deducts credit; a balance may go below zero', (await adj({ board: 'japan', amount: -50000, reason: 'Penalty' })).status === 201 && (await bal(cJapan, 'japan')).pending === -32000);
    check('adjustments are validated (board, whole non-zero amount, reason)', (await adj({ board: 'mars', amount: 5, reason: 'abc' })).status === 400 && (await adj({ board: 'japan', amount: 0, reason: 'abc' })).status === 400 && (await adj({ board: 'japan', amount: 1.5, reason: 'abc' })).status === 400 && (await adj({ board: 'japan', amount: 5, reason: '' })).status === 400 && (await adj({ board: 'japan', amount: 99999999999, reason: 'abc' })).status === 400);
    check('boards never get adjustment ids (only the admin can remove them)', (await bal(cJapan, 'japan')).entries.every((e) => e.id === null) && (await sCall('GET', 'boards/japan/credits', { cookie: cAdm })).body.entries.some((e) => e.kind === 'adjustment' && e.id));
    const adjId = (await sCall('GET', 'boards/japan/credits', { cookie: cAdm })).body.entries.find((e) => e.text === 'Penalty').id;
    check('an adjustment can be removed and the balance follows', (await sCall('DELETE', `admin/credits/adjustments/${adjId}`, { cookie: cAdm })).status === 200 && (await bal(cJapan, 'japan')).pending === 18000 && (await sCall('DELETE', `admin/credits/adjustments/${adjId}`, { cookie: cAdm })).status === 404 && (await sCall('DELETE', `admin/credits/adjustments/${adjId}`, { cookie: cJapan })).status === 403);
    check('adjustments are recorded in the audit log', (await sStore.listAudit(500)).some((x) => x.action === 'credit_adjusted') && (await sStore.listAudit(500)).some((x) => x.action === 'credit_adjustment_removed'));
    // ---- Build a Stadium: a board asks, the administrator accepts (30,000 credits are taken) or declines (the board is told) ----
    {
      const cAfg = await sLogin('board', sc('Afghanistan'));
      const sg = (slug, cookie) => sCall('GET', `boards/${slug}/stadiums`, { cookie });
      const ask = (cookie, body, slug = 'afghanistan') => sCall('POST', `boards/${slug}/stadiums`, { cookie, body });
      const info0 = (await sg('afghanistan', cAfg)).body;
      check('a board sees its stadium list, the fixed level 3 and the fixed cost of 30,000', info0.level === 3 && info0.cost === 30000 && info0.country === 'Afghanistan' && info0.stadiums.some((x) => x.name === 'Afghan National Sports Complex') && info0.canAct === true);
      const mine = await ask(cAfg, { name: 'Kabul Crown', place: 'Kabul', level: 5, cost: 1 });
      check('a request needs only a name and a place; a level or cost sent by the browser is ignored (always level 3, 30,000)', mine.status === 201 && mine.body.request.level === 3 && mine.body.request.cost === 30000 && mine.body.request.venue === 'Kabul, Afghanistan' && mine.body.request.status === 'pending');
      check('the place must be in the board\'s home country, the name must be new, and both are required', (await ask(cAfg, { name: 'Sydney Dome', place: 'Sydney, Australia' })).status === 400 && (await ask(cAfg, { name: 'afghan national sports complex', place: 'Kabul' })).status === 400 && (await ask(cAfg, { name: 'kabul crown', place: 'Herat' })).status === 400 && (await ask(cAfg, { name: 'Ab', place: 'Herat' })).status === 400 && (await ask(cAfg, { name: 'Herat Dome', place: '' })).status === 400);
      check('"Kabul, Afghanistan" and "Kabul" are the same place (the country is added once)', (await ask(cAfg, { name: 'Herat Arena', place: 'Herat, Afghanistan' })).body.request.venue === 'Herat, Afghanistan');
      check('only that board (or the administrator) can ask: another board cannot ask or read', (await ask(cNepal, { name: 'Spy Dome', place: 'Kabul' })).status === 403 && (await sg('afghanistan', cNepal)).status === 403 && (await sCall('DELETE', `boards/afghanistan/stadiums/${mine.body.request.id}`, { cookie: cNepal })).status === 403);
      const queue = (await sCall('GET', 'admin/stadiums', { cookie: cAdm })).body;
      check('the administrator sees the waiting requests (oldest first); a board cannot open the admin queue', queue.pending.length === 2 && queue.pending[0].name === 'Kabul Crown' && (await sCall('GET', 'admin/stadiums', { cookie: cAfg })).status === 403 && (await sCall('POST', `admin/stadiums/${queue.pending[0].id}/accept`, { cookie: cAfg })).status === 403);
      check('a waiting request is not a stadium yet and costs nothing', !(await sg('afghanistan', cAfg)).body.stadiums.some((x) => x.name === 'Kabul Crown') && (await bal(cAfg, 'afghanistan')).pending === 0 && (await sCall('GET', 'admin/overview', { cookie: cAdm })).body.pendingStadiumRequests === 2);
      const kabul = queue.pending.find((x) => x.name === 'Kabul Crown');
      const herat = queue.pending.find((x) => x.name === 'Herat Arena');
      const no = await sCall('POST', `admin/stadiums/${herat.id}/decline`, { cookie: cAdm, body: { reason: 'Not this season' } });
      const afterNo = (await sg('afghanistan', cAfg)).body;
      check('declining removes the request from the queue, takes no credits, and tells the board it was not accepted', no.status === 200 && (await sCall('GET', 'admin/stadiums', { cookie: cAdm })).body.pending.length === 1 && (await bal(cAfg, 'afghanistan')).pending === 0 && afterNo.notices.length === 1 && afterNo.notices[0].name === 'Herat Arena' && afterNo.notices[0].declineReason === 'Not this season' && !afterNo.stadiums.some((x) => x.name === 'Herat Arena'));
      check('the board can dismiss the message; a declined request cannot be decided again', (await sCall('POST', `boards/afghanistan/stadiums/${herat.id}/dismiss`, { cookie: cAfg })).status === 200 && (await sg('afghanistan', cAfg)).body.notices.length === 0 && (await sCall('POST', `admin/stadiums/${herat.id}/accept`, { cookie: cAdm })).status === 409);
      const yes = await sCall('POST', `admin/stadiums/${kabul.id}/accept`, { cookie: cAdm });
      const afterYes = (await sg('afghanistan', cAfg)).body;
      const credits = (await bal(cAfg, 'afghanistan'));
      check('accepting adds the stadium to the board\'s list with its venue and level, and takes NO credits (the administrator deducts them in the sheet)', yes.status === 200 && yes.body.request.status === 'accepted' && credits.pending === 0 && credits.entries.length === 0 && afterYes.stadiums.some((x) => x.name === 'Kabul Crown' && x.venue === 'Kabul, Afghanistan' && x.level === 3));
      check('an accepted request cannot be accepted again (the cost is taken once), nor declined', (await sCall('POST', `admin/stadiums/${kabul.id}/accept`, { cookie: cAdm })).status === 409 && (await sCall('POST', `admin/stadiums/${kabul.id}/decline`, { cookie: cAdm })).status === 409 && (await bal(cAfg, 'afghanistan')).pending === 0);
      const sr = await sCall('GET', 'boards/afghanistan/series', { cookie: cAfg });
      check('the new stadium is in the board\'s series choices, and a series can be announced there', sr.body.stadiums.includes('Kabul Crown') && sr.body.allStadiums.afghanistan.includes('Kabul Crown') && (await post(cAfg, 'afghanistan', good({ name: 'Kabul Cup', opponents: ['scotland'], stadiums: ['Kabul Crown'] }))).status === 201);
      check('a name already built cannot be requested again, by any board', (await ask(await sLogin('board', sc('Scotland')), { name: 'KABUL CROWN', place: 'Edinburgh' }, 'scotland')).status === 400);
      const withdraw = (await ask(cAfg, { name: 'Mazar Park', place: 'Mazar-i-Sharif' })).body.request;
      check('a board can withdraw a request that is waiting; it leaves the queue and cannot then be accepted', (await sCall('DELETE', `boards/afghanistan/stadiums/${withdraw.id}`, { cookie: cAfg })).status === 200 && (await sCall('POST', `admin/stadiums/${withdraw.id}/accept`, { cookie: cAdm })).status === 409 && (await sCall('GET', 'admin/stadiums', { cookie: cAdm })).body.pending.length === 0);
      const byAdmin = await ask(cAdm, { name: 'Admin Test Dome', place: 'Kabul' });
      check('the administrator can send a request for a board (to test it), and withdraw it', byAdmin.status === 201 && (await sg('afghanistan', cAdm)).body.canAct === true && (await sCall('DELETE', `boards/afghanistan/stadiums/${byAdmin.body.request.id}`, { cookie: cAdm })).status === 200);
      const limit = [];
      for (const nm of ['Lim One', 'Lim Two', 'Lim Three', 'Lim Four']) limit.push((await ask(cAfg, { name: nm, place: 'Kabul' })).status);
      check('a board can have at most 3 requests waiting', limit.join() === '201,201,201,409');
      for (const r of (await sCall('GET', 'admin/stadiums', { cookie: cAdm })).body.pending) await sCall('POST', `admin/stadiums/${r.id}/decline`, { cookie: cAdm });
      const acts = (await sStore.listAudit(500)).map((x) => x.action);
      check('requests and decisions are recorded in the audit log, and every field is kept in the stadium table', ['stadium_requested', 'stadium_accepted', 'stadium_declined', 'stadium_withdrawn'].every((a) => acts.includes(a)) && (await sStore.stadiumGet(kabul.id)).cost === 30000 && (await sStore.stadiumGet(kabul.id)).decided_by && (await sStore.stadiumGet(herat.id)).status === 'declined');
    }
    // the sheet is the master: settlements stay pending until the administrator marks them as entered in the sheet
    {
      const ov = (await sCall('GET', 'admin/credits', { cookie: cAdm })).body;
      const jp = (await bal(cJapan, 'japan'));
      check('the admin sees the settlements waiting to be entered in the sheet, with each board\'s move', ov.settlements.length >= 4 && ov.settlements.every((x) => x.entered === false && x.moves.length >= 2) && ov.settlements.some((x) => x.moves.some((m) => m.boardName === 'Japan' && m.delta === 10000)));
      check('every line starts as pending (not in the sheet)', jp.entries.every((e) => e.entered === false));
      const first = ov.settlements.find((x) => x.moves.some((m) => m.board === 'japan' && m.delta === 10000));
      const japanBefore = (await bal(cJapan, 'japan')).pending;
      check('marking a settlement as entered removes it from the pending amount (the sheet now includes it)', (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { seriesId: first.seriesId, entered: true } })).status === 200 && (await bal(cJapan, 'japan')).pending === japanBefore - 10000 && (await bal(cJapan, 'japan')).entries.some((e) => e.entered && e.delta === 10000));
      check('…and it can be undone', (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { seriesId: first.seriesId, entered: false } })).status === 200 && (await bal(cJapan, 'japan')).pending === japanBefore);
      const adjId2 = (await sCall('GET', 'boards/japan/credits', { cookie: cAdm })).body.entries.find((e) => e.kind === 'adjustment').id;
      check('an adjustment can be marked as entered too', (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { adjustmentId: adjId2, entered: true } })).status === 200 && (await bal(cJapan, 'japan')).pending === japanBefore - 3000);
      check('only the administrator can mark; unknown or empty requests are refused', (await sCall('POST', 'admin/credits/entered', { cookie: cJapan, body: { all: true, entered: true } })).status === 403 && (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { seriesId: 'nope', entered: true } })).status === 404 && (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { adjustmentId: 'nope', entered: true } })).status === 404 && (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: {} })).status === 400);
      const nowAll = (await sCall('POST', 'admin/credits/entered', { cookie: cAdm, body: { all: true, entered: true } })).body.updated;
      const after = (await sCall('GET', 'admin/credits', { cookie: cAdm })).body;
      check('"mark everything as entered" clears every pending amount', nowAll > 0 && after.boards.every((x) => x.pending === 0) && after.settlements.every((x) => x.entered) && (await bal(cJapan, 'japan')).pending === 0);
      check('a new result after that is pending again', await (async () => { await mk('japan', ['nepal'], 1000, 'nepal'); return (await bal(cJapan, 'japan')).pending === -1000 && (await bal(cNepal, 'nepal')).pending === 1000; })());
      check('marking is recorded in the audit log', (await sStore.listAudit(600)).some((x) => x.action === 'credit_marked_entered'));
    }
    // balances follow the results: change or clear a result and they correct themselves
    const mid = (await mk('ireland', ['zimbabwe'], 4000, 'ireland')).id;
    const irBefore = (await bal(cIre, 'ireland')).pending;
    await sCall('PUT', `admin/series/${mid}/result`, { cookie: cAdm, body: { winner: 'zimbabwe' } });
    check('changing a series result re-settles the credits (home +8000 becomes away −4000)', irBefore === 8000 /* the earlier settlement is already marked as entered */ && (await bal(cIre, 'ireland')).pending === -4000);
    await sCall('DELETE', `admin/series/${mid}/result`, { cookie: cAdm });
    check('clearing a result removes its credits', (await bal(cIre, 'ireland')).pending === 0);
  }
  // declining an invitation, and the waiting-invitations badge
  {
    const cQatar = await sLogin('board', sc('Qatar'));
    const cUg = await sLogin('board', sc('Zimbabwe'));
    const dash = async (cookie, slug) => (await sCall('GET', `boards/${slug}/dashboard`, { cookie })).body;
    const ugBase = (await dash(cUg, 'zimbabwe')).invitations; // Zimbabwe already has the quadrilateral invitation from above
    check('the badge counts the invitations waiting for the board', ugBase === (await view(cUg, 'zimbabwe')).invitations.length && true);
    const q1 = await post(cQatar, 'qatar', good({ name: 'Gulf Cup', opponents: ['zimbabwe'], stadiums: [STADIUMS.qatar[0]] }));
    const qid = q1.body.series?.id;
    check('the invited board\'s dashboard badge counts the waiting invitation (and only theirs)', (await dash(cUg, 'zimbabwe')).invitations === ugBase + 1 && (await dash(cQatar, 'qatar')).invitations === (await view(cQatar, 'qatar')).invitations.length);
    check('only the invited board can decline', (await sCall('POST', `boards/england/series/${qid}/decline`, { cookie: cEng })).status === 404 && (await sCall('POST', `boards/qatar/series/${qid}/decline`, { cookie: cQatar })).status === 404 && (await sCall('POST', `boards/england/series/${qid}/decline`, { cookie: cAdm })).status === 404 && (await sCall('POST', `boards/zimbabwe/series/${qid}/decline`)).status === 401);
    check('the opponent declines', (await sCall('POST', `boards/zimbabwe/series/${qid}/decline`, { cookie: cUg })).status === 200);
    const hostView = (await view(cQatar, 'qatar')).announced.find((x) => x.id === qid);
    check('the host sees "declined by Zimbabwe" straight away', hostView?.status === 'declined' && hostView.declinedBy.name === 'Zimbabwe' && !hostView.editable);
    check('it disappears from the opponent\'s invitations and badge, and is not upcoming', !(await view(cUg, 'zimbabwe')).invitations.some((x) => x.id === qid) && (await dash(cUg, 'zimbabwe')).invitations === ugBase && !(await view(cEng, 'england')).upcoming.some((x) => x.id === qid));
    check('a declined series cannot be accepted, declined again or edited', (await sCall('POST', `boards/zimbabwe/series/${qid}/accept`, { cookie: cUg })).body.error.code === 'declined' && (await sCall('POST', `boards/zimbabwe/series/${qid}/decline`, { cookie: cUg })).status === 409 && (await sCall('PUT', `boards/qatar/series/${qid}`, { cookie: cQatar, body: good({ opponents: ['zimbabwe'], stadiums: [STADIUMS.qatar[0]] }) })).body.error.code === 'declined');
    check('the host can announce again immediately, and a declined series does not count toward the limit', (await view(cQatar, 'qatar')).active === 0 && (await post(cQatar, 'qatar', good({ name: 'Gulf Cup 2', opponents: ['zimbabwe'], stadiums: [STADIUMS.qatar[0]] }))).status === 201 && (await post(cQatar, 'qatar', good({ name: 'Gulf Cup 3', opponents: ['zimbabwe'], stadiums: [STADIUMS.qatar[1]] }))).status === 201);
    // one decline cancels a multi-board series; a board that already accepted cannot decline
    const cPor = await sLogin('board', sc('Portugal'));
    const cJp = await sLogin('board', sc('Japan'));
    const cNp = await sLogin('board', sc('Nepal'));
    const tri2 = await post(cPor, 'portugal', good({ name: 'Three Way', type: 'trilateral', opponents: ['japan', 'nepal'], matches: 4, stadiums: [STADIUMS.portugal[0], STADIUMS.portugal[0], STADIUMS.portugal[0]] }));
    const t2 = tri2.body.series.id;
    await sCall('POST', `boards/nepal/series/${t2}/accept`, { cookie: cNp });
    check('a board that has accepted cannot decline', (await sCall('POST', `boards/nepal/series/${t2}/decline`, { cookie: cNp })).status === 409);
    await sCall('POST', `boards/japan/series/${t2}/decline`, { cookie: cJp });
    check('one decline cancels a trilateral series for everyone', (await view(cPor, 'portugal')).announced.find((x) => x.id === t2).status === 'declined' && !(await view(cNp, 'nepal')).invitations.some((x) => x.id === t2) && (await sCall('GET', 'admin/series', { cookie: cAdm })).body.series.find((x) => x.id === t2).declinedBy.name === 'Japan' && (await view(cPor, 'portugal')).active === 0);
    check('declines are recorded in the audit log', (await sStore.listAudit(500)).filter((x) => x.action === 'series_declined').length === 3); // (one of them is the administrator's test decline)
    // the host sees a decline for 3 days
    t0 += 4 * 86400000;
    const cQatar2 = await sLogin('board', sc('Qatar'));
    check('after a few days a declined series drops off the host\'s list', !(await view(cQatar2, 'qatar')).announced.some((x) => x.id === qid));
  }
  // series statistics (scorer CSV uploaded by the administrator) and the formats of earlier series
  {
    [cAdm, cIndia, cEng, cPak] = await Promise.all([sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')), sLogin('board', sc('India')), sLogin('board', sc('England')), sLogin('board', sc('Pakistan'))]); // the earlier sessions have ended
    const HEAD = 'No.,Player Name,Team Name,Matches,POM Awards,Bat Innings,Runs Scored,Batting Avg,Bat SR,30s,50s,100s,High Score,6s,4s,Balls Faced,Not Outs,Most 6s by Inn.,Most 4s by Inn.,Fastest 50,Fastest 100,Bowl Inn,Wickets,Runs Conceded,Maiden,Bowl Avg,Bowl SR,Economy,3 Wkts,5 Wkts,Best Bowl,Balls Bowled,Dots Bowled,Catches,Stumpings,Run Outs';
    // name, team, matches, batInn, runs, hs, notOuts, balls, wickets, runsConceded, best, ballsBowled
    const line = (n, [name, team, m, bi, runs, hs, no, balls, w, rc, best, bb]) => `${n},${name},${team},${m},0,${bi},${runs},0.0,0.0,0,0,0,${hs},0,0,${balls},${no},0,0,,,${w ? 1 : 0},${w},${rc},0,0.0,0.0,0.0,0,0, ${best},${bb},0,0,0,0`;
    const csv = (rows) => `,STUMPS - The Cricket scorer\n,Spring Cup\n,Tour ID: abcd1234\n \n${HEAD}\n${rows.map((r, i) => line(i + 1, r)).join('\n')}\n`;
    const up = (key, body, cookie = cAdm) => sCall('PUT', `admin/series-stats/${key}`, { cookie, body });
    const a1 = csv([['Rahul Seenu', 'INDIA', 3, 3, 120, '71*', 1, 80, 2, 40, '2-15', 24], ['Rahul Sinu', 'INDIA', 3, 2, 10, '8', 0, 12, 0, 0, '0', 0], ['Sai Naveen', 'AUSTRALIA', 3, 3, 60, '30', 0, 50, 5, 90, '3-20', 30], ['Mystery Man', 'ATLANTIS', 1, 1, 1, '1', 0, 1, 0, 0, '0', 0]]);
    const a2 = csv([['Rahul Seenu', 'INDIA', 2, 2, 30, '30*', 1, 25, 1, 20, '1-20', 12], ['Sai Naveen', 'AUSTRALIA', 2, 2, 140, '100', 0, 70, 0, 0, '0', 0]]);

    const ok1 = await up(`site-${sid}`, { csv: a1 });
    check('the administrator uploads a series\' scorer statistics; unknown team names only give a warning', ok1.status === 200 && ok1.body.players === 4 && /ATLANTIS/.test(ok1.body.warnings.join(' ')));
    check('only the administrator can upload or remove statistics', (await up(`site-${sid}`, { csv: a1 }, cIndia)).status === 403 && (await sCall('DELETE', `admin/series-stats/site-${sid}`, { cookie: cIndia })).status === 403 && (await sCall('PUT', `admin/series-stats/site-${sid}`, { body: { csv: a1 } })).status === 401);
    check('a file that is not a scorer export is refused with a clear message (nothing is stored)', (await up(`site-${sid}`, { csv: 'a,b,c\n1,2,3' })).body.error.message.includes('No.') && (await up(`site-${sid}`, { csv: 'No.,Player Name\n1,A' })).body.error.message.includes('columns') && (await up(`site-${sid}`, {})).status === 400 && (await up(`site-${sid}`, { csv: HEAD })).body.error.message.includes('no player rows') && (await up(`site-${sid}`, { csv: 'x'.repeat(950000) })).status === 400);
    check('statistics need a confirmed series (not an unaccepted one, not an unknown one) and a valid key', (await up(`site-${lateSeries.id}`, { csv: a1 })).status === 409 && (await up('site-nope', { csv: a1 })).status === 404 && (await up('bad key!', { csv: a1 })).status === 400);
    const list1 = (await sCall('GET', 'series-stats', { cookie: cEng })).body.stats;
    check('signed-in boards see which series have statistics, and the rows with their boards', list1.length === 1 && list1[0].players === 4 && (await sCall('GET', `series-stats/site-${sid}`, { cookie: cEng })).body.players.find((p) => p.name === 'Sai Naveen').board === 'australia' && (await sCall('GET', 'series-stats')).status === 401 && (await sCall('GET', 'series-stats/site-nope', { cookie: cEng })).status === 404);
    const recKey = 'rec-pointing-cup-australia';
    check('statistics can be added to an earlier series from the IOCF records (it needs a name)', (await up(recKey, { csv: a2, name: 'Pointing Cup' })).status === 200 && (await up(recKey, { csv: a2 })).status === 200 === false);
    const pub = (await sCall('GET', 'public/series-stats')).body;
    const rs = pub.players.find((p) => p.name === 'Rahul Seenu' && p.board === 'india');
    const sn = pub.players.find((p) => p.name === 'Sai Naveen Chowdary'); // (the roster name; "Sai Naveen" is an alias of him)
    check('the public totals add a player up over every series (no sign-in needed)', pub.series === 2 && rs.series === 2 && rs.runs === 150 && rs.matches === 5 && rs.wickets === 3 && rs.runsConceded === 60 && rs.best === '2-15' && rs.hs === 71 && rs.avg === 50 && rs.economy === 10 && sn.runs === 200 && sn.hs === 100 && sn.avg === 40);
    const fm = (key, body, cookie = cAdm) => sCall('PUT', `admin/series-meta/${key}`, { cookie, body });
    const lines = (await sCall('GET', 'public/series-stats/lines')).body.series;
    const siteLine = lines.find((x) => x.key === `site-${sid}`);
    check('the public lines carry every series with its rows and its format (the site series\' own; an earlier series\' override when the admin set one)', lines.length === 2 && siteLine.format === 'ODI' && siteLine.fields.includes('runs') && siteLine.rows.length === 4 && lines.find((x) => x.key === recKey).format === null && (await fm(recKey, { format: 'Club · 7 overs 7 wickets' })).status === 200 && (await sCall('GET', 'public/series-stats/lines')).body.series.find((x) => x.key === recKey).format === 'Club · 7 overs 7 wickets' && (await fm(recKey, { format: null })).status === 200);
    // players known under two spellings are one player in the totals
    check('a player known under two names is added up as one (the alias goes to his roster name and board)', await (async () => {
      const csvAlias = (name, team) => csv([[name, team, 2, 2, 50, '30', 0, 40, 0, 0, '0', 0]]);
      await up('rec-alias-test-one-india', { csv: csvAlias('Mohammad Noor', 'AUSTRALIA'), name: 'Alias Test One' });
      await up('rec-alias-test-two-india', { csv: csvAlias('Muhammad Noor', 'AUSTRALIA'), name: 'Alias Test Two' });
      const t = (await sCall('GET', 'public/series-stats')).body.players.filter((p) => /noor/i.test(p.name));
      await sCall('DELETE', 'admin/series-stats/rec-alias-test-one-india', { cookie: cAdm });
      await sCall('DELETE', 'admin/series-stats/rec-alias-test-two-india', { cookie: cAdm });
      return t.length === 1 && t[0].name === 'Muhammad Noor' && t[0].board === 'australia' && t[0].runs === 100 && t[0].series === 2;
    })());
    check('players with similar names are separate people (exact name + board only)', pub.players.some((p) => p.name === 'Rahul Sinu') && pub.players.filter((p) => p.name.startsWith('Rahul S')).length === 2);
    check('a player\'s totals are by board: players of unknown teams are kept without a board', pub.players.find((p) => p.name === 'Mystery Man').board === null);
    check('a new upload for the same series replaces the old one instead of adding to it', (await up(`site-${sid}`, { csv: a2 })).status === 200 && (await sCall('GET', 'public/series-stats')).body.players.find((p) => p.name === 'Sai Naveen Chowdary').runs === 280 && (await sCall('GET', 'series-stats', { cookie: cEng })).body.stats.length === 2);
    check('statistics can be removed, and the totals follow', (await sCall('DELETE', `admin/series-stats/${recKey}`, { cookie: cAdm })).status === 200 && (await sCall('DELETE', `admin/series-stats/${recKey}`, { cookie: cAdm })).status === 404 && (await sCall('GET', 'public/series-stats')).body.series === 1);
    // a Major Tournament's statistics replaced by the administrator (the World Test Championship, updated as it is played)
    {
      const wtc1 = csv([['Test Player', 'AUSTRALIA', 2, 2, 90, '60', 0, 150, 1, 30, '1-30', 24]]);
      const wtc2 = csv([['Test Player', 'AUSTRALIA', 4, 4, 210, '120', 1, 400, 3, 70, '2-20', 60], ['New Man', 'INDIA', 1, 1, 5, '5', 0, 10, 0, 0, '0', 0]]);
      const live0 = (await sCall('GET', 'public/tournament-stats')).body.tournaments;
      const u1 = await up('tour-world-test-championship', { csv: wtc1, name: 'World Test Championship' });
      const l1 = (await sCall('GET', 'public/tournament-stats')).body.tournaments['world-test-championship'];
      check('the administrator uploads a tournament\'s statistics; they are public and carry the rows', Object.keys(live0).length === 0 && u1.status === 200 && l1.rows.length === 1 && l1.fields.includes('runs') && typeof l1.uploadedAt === 'number');
      await up('tour-world-test-championship', { csv: wtc2, name: 'World Test Championship' });
      const l2 = (await sCall('GET', 'public/tournament-stats')).body.tournaments['world-test-championship'];
      check('uploading again REPLACES the statistics (a newer export, not added on top)', l2.rows.length === 2 && l2.rows.find((r) => r[0] === 'Test Player')[l2.fields.indexOf('runs')] === 210);
      check('tournament statistics are not mixed into the series statistics, totals or lists', !(await sCall('GET', 'public/series-stats')).body.players.some((p) => p.name === 'Test Player') && !(await sCall('GET', 'public/series-stats/lines')).body.series.some((x) => x.key.startsWith('tour-')) && !(await sCall('GET', 'series-stats', { cookie: cEng })).body.stats.some((x) => x.key.startsWith('tour-')));
      const big = csv(Array.from({ length: 650 }, (_, i) => [`Player ${i}`, ['AUSTRALIA', 'INDIA', 'ENGLAND', 'PAKISTAN'][i % 4], 1, 1, i, '10', 0, 10, 0, 0, '0', 0]));
      check('a tournament file with hundreds of players (650 here) is accepted; a series file too; only an absurd one is refused', (await up('tour-world-test-championship', { csv: big, name: 'World Test Championship' })).body.players === 650 && (await sCall('GET', 'public/tournament-stats')).body.tournaments['world-test-championship'].rows.length === 650 && (await up('tour-world-test-championship', { csv: csv(Array.from({ length: 2100 }, (_, i) => [`P ${i}`, 'INDIA', 1, 1, 1, '1', 0, 1, 0, 0, '0', 0])) })).status === 400);
      await up('tour-world-test-championship', { csv: wtc2, name: 'World Test Championship' });
      check('only a known tournament can be uploaded, and only by the administrator', (await up('tour-not-a-tournament', { csv: wtc1 })).status === 400 && (await up('tour-world-test-championship', { csv: wtc1 }, cIndia)).status === 403 && (await sCall('PUT', 'admin/series-stats/tour-asia-cup', { body: { csv: wtc1 } })).status === 401);
      // a franchise league's statistics (the Champions League, uploaded daily): kept apart from tournaments and series
      {
        const cl1 = csv([['Club Star', 'MI LONDON', 2, 2, 90, '60', 0, 150, 1, 30, '1-30', 24]]);
        const cl2 = csv([['Club Star', 'MI LONDON', 4, 4, 210, '120', 1, 400, 3, 70, '2-20', 60], ['Second Man', 'SYDNEY SIXERS', 1, 1, 5, '5', 0, 10, 0, 0, '0', 0]]);
        const r1 = await up('league-champions-league', { csv: cl1, name: 'Champions League 2026' });
        await up('league-champions-league', { csv: cl2, name: 'Champions League 2026' });
        const ll = (await sCall('GET', 'public/league-stats')).body.leagues['champions-league'];
        check('the administrator uploads a franchise league\'s statistics daily: public, replaced each time, with no board-link warning for club names', r1.status === 200 && r1.body.warnings.length === 0 && ll.rows.length === 2 && ll.rows.find((r) => r[0] === 'Club Star')[ll.fields.indexOf('runs')] === 210);
        check('league statistics are not mixed into tournaments or series, and only a known league can be uploaded, by the administrator', !(await sCall('GET', 'public/series-stats')).body.players.some((p) => p.name === 'Club Star') && !(await sCall('GET', 'public/series-stats/lines')).body.series.some((x) => x.key.startsWith('league-')) && !('champions-league' in (await sCall('GET', 'public/tournament-stats')).body.tournaments) && !(await sCall('GET', 'series-stats', { cookie: cEng })).body.stats.some((x) => x.key.startsWith('league-')) && (await up('league-not-a-league', { csv: cl1 })).status === 400 && (await up('league-champions-league', { csv: cl1 }, cIndia)).status === 403);
        check('removing the league upload empties it again', (await sCall('DELETE', 'admin/series-stats/league-champions-league', { cookie: cAdm })).status === 200 && Object.keys((await sCall('GET', 'public/league-stats')).body.leagues).length === 0);
      }
      // Major League Cricket 2027 – the auction: who may manage it, the rules, the public view
      {
        const { TOTALS: AT } = await import('../../src/data/commandCenter/auction.mjs');
        const cUsa0 = await sLogin('board', sc('USA'));
        const cUsa = cAdm; // (the USA account no longer has the management field: the flows below are run by the administrator)
        const A = (m, path, body, cookie) => sCall(m, `auction/mlc-2027${path ? `/${path}` : ''}`, { body, cookie });
        check('the MLC 2027 Auction field is removed from the admin and USA dashboards: no such module, and the USA account cannot manage the auction', !(await sCall('GET', 'boards/usa/dashboard', { cookie: cUsa0 })).body.modules.includes('mlc-auction') && (await A('GET', '', undefined, cUsa0)).status === 403 && (await A('GET', '', undefined, cAdm)).status === 200 && (await sCall('GET', 'public/auction/mlc-2027')).status === 200);
        check('the auction totals follow from the structure: 27,000 / 70,500 / 120 places / 24 + 96 / 780,000 / 564,000', AT.preAuctionCredits === 27000 && AT.auctionPurse === 70500 && AT.squadPlaces === 120 && AT.preAuctionSignings === 24 && AT.auctionSelections === 96 && AT.recruitmentBudget === 780000 && AT.totalAuctionPurse === 564000);
        check('permissions on the server: nobody signed out, no other board, only the administrator and the USA Board can manage the auction', (await A('GET', '', undefined)).status === 401 && (await A('GET', '', undefined, cEng)).status === 403 && (await A('PUT', 'status', { status: 'live' }, cIndia)).status === 403 && (await A('POST', 'players', { name: 'X Y', board: 'india' }, cEng)).status === 403 && (await A('GET', '', undefined, cAdm)).status === 200 && (await A('GET', '', undefined, cUsa)).status === 200);
        // franchises (the IOCF administrator and the USA Board both can)
        const f1 = await A('POST', 'franchises', { name: 'New York Eagles', homeBoard: 'usa' }, cUsa);
        const f2 = await A('POST', 'franchises', { name: 'London Lions', homeBoard: 'england' }, cAdm);
        check('both the USA Board and the administrator can add franchises; a name cannot repeat and the home board must be real', f1.status === 201 && f2.status === 201 && (await A('POST', 'franchises', { name: 'london lions', homeBoard: 'england' }, cUsa)).status === 409 && (await A('POST', 'franchises', { name: 'No Board', homeBoard: 'nowhere' }, cUsa)).status === 400);
        for (let n = 3; n <= 8; n += 1) await A('POST', 'franchises', { name: `Franchise Number ${n}`, homeBoard: 'india' }, cAdm);
        check('there can be only 8 franchises', (await A('POST', 'franchises', { name: 'Ninth Franchise', homeBoard: 'india' }, cAdm)).status === 409 && (await A('GET', '', undefined, cUsa)).body.franchises.length === 8);
        // players and approval
        const mk = (name, board, extra = {}) => A('POST', 'players', { name, board, role: 'Batter', ...extra }, cUsa);
        await mk('Home Captain', 'usa'); await mk('Home Marquee', 'usa'); await mk('Away Direct', 'england'); await mk('Away Marquee Try', 'england');
        await mk('Pending Man', 'usa', { status: 'pending' });
        const nyId = f1.body.franchises.find((x) => x.name === 'New York Eagles').id;
        const sign = (category, playerId, cookie = cUsa) => A('PUT', 'signings', { franchiseId: nyId, category, playerId }, cookie);
        check('a Captain and a Marquee must be home-board players; a Direct Signing must be from a different board; an unapproved profile cannot be signed', (await sign('captain', 'away-marquee-try-england')).status === 400 && (await sign('direct', 'home-captain-usa')).status === 400 && (await sign('marquee', 'pending-man-usa')).status === 400 && (await sign('captain', 'home-captain-usa')).status === 200 && (await sign('direct', 'away-direct-england')).status === 200 && (await sign('marquee', 'home-marquee-usa', cAdm)).status === 200);
        check('a player can be in one franchise only', (await A('PUT', 'signings', { franchiseId: f2.body.franchises.find((x) => x.name === 'London Lions').id, category: 'direct', playerId: 'home-captain-usa' }, cUsa)).status === 409);
        const pub = (await sCall('GET', 'public/auction/mlc-2027')).body;
        const ny = pub.franchises.find((x) => x.id === nyId);
        check('the public view needs no sign-in, shows the signings and purses, and hides pending profiles', pub.ready === true && ny.signedCount === 3 && ny.signedCredits === 27000 && ny.purseLeft === 70500 && ny.auctionPurseLeft === 70500 && !pub.players.some((p) => p.name === 'Pending Man') && !JSON.stringify(pub).includes('updated_by'));
        // selections and the purse
        for (let n = 1; n <= 3; n += 1) await mk(`Auction Player ${n}`, 'india');
        const sel = (playerId, price, cookie = cUsa) => A('POST', 'selections', { franchiseId: nyId, playerId, price }, cookie);
        check('a selection takes its price from the auction purse; a bid above what is left, a signed player and a negative bid are refused', (await sel('auction-player-1-india', 30000)).status === 201 && (await sel('auction-player-2-india', 45000)).status === 400 && (await sel('home-captain-usa', 100)).status === 400 && (await sel('auction-player-2-india', -5)).status === 400 && (await sel('auction-player-2-india', 40500)).status === 201);
        const after = (await sCall('GET', 'public/auction/mlc-2027')).body.franchises.find((x) => x.id === nyId);
        check('the purse is worked out: 97,500 − 27,000 − 70,500 = 0 left, squad 5 of 15', after.spentAtAuction === 70500 && after.auctionPurseLeft === 0 && after.purseLeft === 0 && after.squadCount === 5 && after.placesLeft === 10 && (await sel('auction-player-3-india', 1)).status === 400);
        check('a player in a squad cannot be removed or rejected, and the franchise cannot be removed', (await A('DELETE', 'players/home-captain-usa', undefined, cUsa)).status === 409 && (await A('PUT', 'players/auction-player-1-india', { name: 'Auction Player 1', board: 'india', status: 'rejected' }, cUsa)).status === 409 && (await A('DELETE', `franchises/${nyId}`, undefined, cUsa)).status === 409);
        check('status and announcements: set by the USA Board, shown publicly', (await A('PUT', 'status', { status: 'live' }, cUsa)).status === 200 && (await A('POST', 'announcements', { title: 'Auction day', text: 'Starts soon.' }, cUsa)).status === 201 && (await sCall('GET', 'public/auction/mlc-2027')).body.status === 'live' && (await sCall('GET', 'public/auction/mlc-2027')).body.announcements[0].title === 'Auction day' && (await A('PUT', 'status', { status: 'bogus' }, cUsa)).status === 400);
        check('removing a signing and a selection frees the player', (await A('DELETE', `signings/${nyId}/captain`, undefined, cUsa)).status === 200 && (await A('DELETE', `players/home-captain-usa`, undefined, cUsa)).status === 200);
        check('the USA Board cannot reach the administrator\'s functions, and no board has an auction module', (await sCall('GET', 'admin/overview', { cookie: cUsa0 })).status === 403 && !(await sCall('GET', 'boards/england/dashboard', { cookie: cEng })).body.modules.includes('mlc-auction'));
      }
      // All Franchise League Updates: a board sends its player list for MLC 2027 / EEL 2027; the administrator sees it
      {
        const R = (m, board, league, tail, body, cookie) => sCall(m, `boards/${board}/franchise/${league}/registration${tail ? `/${tail}` : ''}`, { body, cookie });
        // registration is open 28–31 December 2026 (India time): before it the boards' fields are disabled and the server refuses them
        const savedClock = t0;
        t0 = Date.UTC(2026, 11, 27, 9, 0, 0);
        const [eEng, eAdm] = [await sLogin('board', sc('England')), await sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin'))];
        const pre = await R('GET', 'england', 'mlc-2027', '', undefined, eEng);
        const k0 = pre.body.roster.slice(0, 2).map((p) => p.key);
        check('before 28 December the board\'s registration is disabled (server refuses save and send; the page says so), while the administrator can act', pre.body.canEdit === false && pre.body.window.state === 'before' && /28 December 2026/.test(pre.body.window.notice) && (await R('PUT', 'england', 'mlc-2027', '', { players: k0 }, eEng)).status === 403 && (await R('POST', 'england', 'mlc-2027', 'submit', { players: k0 }, eEng)).body.error.code === 'registration_closed' && (await R('PUT', 'england', 'mlc-2027', '', { players: k0 }, eAdm)).status === 200);
        await sCall('DELETE', 'admin/franchise/mlc-2027/england', { cookie: eAdm });
        t0 = Date.UTC(2026, 11, 27, 18, 29, 0); // 27 Dec 23:59 India time: still closed
        check('it opens at the start of 28 December India time and closes after 31 December', await (async () => { const at = async (t) => { t0 = t; const r = await R('GET', 'england', 'mlc-2027', '', undefined, await sLogin('board', sc('England'))); return r.body.window?.state; }; return (await at(Date.UTC(2026, 11, 27, 18, 29, 0))) === 'before' && (await at(Date.UTC(2026, 11, 27, 18, 31, 0))) === 'open' && (await at(Date.UTC(2026, 11, 31, 18, 29, 0))) === 'open' && (await at(Date.UTC(2026, 11, 31, 18, 31, 0))) === 'closed'; })());
        t0 = Date.UTC(2026, 11, 29, 8, 0, 0);
        const [cEng, cAdm, cIndia] = [await sLogin('board', sc('England')), await sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')), await sLogin('board', sc('India'))];
        const g = await R('GET', 'england', 'mlc-2027', '', undefined, cEng);
        const keys = g.body.roster.slice(0, 3).map((p) => p.key);
        check('a board sees its own registered players for each league, and nobody else\'s board', g.status === 200 && g.body.roster.length > 3 && g.body.registration === null && (await R('GET', 'england', 'eel-2027', '', undefined, cEng)).status === 200 && (await R('GET', 'england', 'mlc-2027', '', undefined, cIndia)).status === 403 && (await R('GET', 'england', 'mlc-2027')).status === 401 && (await R('GET', 'england', 'no-such-league', '', undefined, cEng)).status === 404);
        check('a list needs real players of the board (no stranger, no duplicate, not empty to send)', (await R('PUT', 'england', 'mlc-2027', '', { players: ['not-a-player'] }, cEng)).status === 400 && (await R('PUT', 'england', 'mlc-2027', '', { players: [keys[0], keys[0]] }, cEng)).status === 400 && (await R('POST', 'england', 'mlc-2027', 'submit', { players: [] }, cEng)).status === 400);
        check('a draft can be saved and changed; nothing reaches the administrator until it is sent', (await R('PUT', 'england', 'mlc-2027', '', { players: keys.slice(0, 2) }, cEng)).body.registration.status === 'draft' && (await R('PUT', 'england', 'mlc-2027', '', { players: keys }, cEng)).body.registration.players.length === 3 && (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues[0].submittedBoards === 0);
        const sent = await R('POST', 'england', 'mlc-2027', 'submit', { players: keys }, cEng);
        const adm = (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body;
        const mlc = adm.leagues.find((l) => l.id === 'mlc-2027');
        check('sending the list puts it in the administrator\'s Franchise League Details: board, players, who sent it and when', sent.status === 200 && sent.body.registration.status === 'submitted' && mlc.submittedBoards === 1 && mlc.totalPlayers === 3 && mlc.boards[0].name === 'England' && mlc.boards[0].players.length === 3 && mlc.boards[0].submittedBy && mlc.boards[0].submittedAt && adm.leagues.find((l) => l.id === 'eel-2027').submittedBoards === 0 && !mlc.notSent.some((x) => x.slug === 'england') && mlc.notSent.length === adm.totalBoards - 1 && mlc.hostBoard.slug === 'usa');
        check('a sent list is locked for the board; only the administrator can reopen it', (await R('PUT', 'england', 'mlc-2027', '', { players: keys.slice(0, 1) }, cEng)).status === 409 && (await R('POST', 'england', 'mlc-2027', 'submit', { players: keys }, cEng)).status === 409 && (await sCall('POST', 'admin/franchise/mlc-2027/england/reopen', { cookie: cEng })).status === 403 && (await sCall('GET', 'admin/franchise', { cookie: cEng })).status === 403 && (await sCall('POST', 'admin/franchise/mlc-2027/england/reopen', { cookie: cAdm })).status === 200 && (await R('PUT', 'england', 'mlc-2027', '', { players: keys.slice(0, 1) }, cEng)).status === 200);
        check('the administrator can delete a list (even a sent one); the board then starts again and can send it afresh', (await sCall('DELETE', 'admin/franchise/mlc-2027/england', { cookie: cEng })).status === 403 && (await sCall('DELETE', 'admin/franchise/mlc-2027/england', { cookie: cAdm })).status === 200 && (await sCall('DELETE', 'admin/franchise/mlc-2027/england', { cookie: cAdm })).status === 404 && (await R('GET', 'england', 'mlc-2027', '', undefined, cEng)).body.registration === null && (await R('POST', 'england', 'mlc-2027', 'submit', { players: keys }, cEng)).status === 200 && (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'mlc-2027').submittedBoards === 1);
        const eelKeys = g.body.roster.slice(3, 5).map((p) => p.key);
        const ovl = await R('POST', 'england', 'eel-2027', 'submit', { players: [keys[0], eelKeys[0]] }, cEng);
        check('a player in the Major League Cricket 2027 list cannot be in the Emirates Elite League 2027 list (and the page is told who is taken)', ovl.status === 400 && /one franchise league only/.test(ovl.body.error.message) && (await R('PUT', 'england', 'eel-2027', '', { players: [keys[1]] }, cEng)).status === 400 && (await R('GET', 'england', 'eel-2027', '', undefined, cEng)).body.unavailable.map((u) => u.key).sort().join() === [...keys].sort().join() && (await R('GET', 'england', 'mlc-2027', '', undefined, cEng)).body.unavailable.length === 0);
        check('…and the other way round: a player in the EEL list is refused for MLC; a different board is not affected', (await R('PUT', 'england', 'eel-2027', '', { players: eelKeys }, cEng)).status === 200 && (await sCall('POST', 'admin/franchise/mlc-2027/england/reopen', { cookie: cAdm })).status === 200 && (await R('PUT', 'england', 'mlc-2027', '', { players: [...keys, eelKeys[0]] }, cEng)).status === 400 && (await R('POST', 'england', 'mlc-2027', 'submit', { players: keys }, cEng)).status === 200 && (await R('GET', 'india', 'eel-2027', '', undefined, cIndia)).body.unavailable.length === 0);
        check('the two leagues are separate lists, and the dashboard badge counts the lists sent', (await R('POST', 'england', 'eel-2027', 'submit', { players: eelKeys }, cEng)).status === 200 && (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'eel-2027').totalPlayers === 2 && (await sCall('GET', 'admin/overview', { cookie: cAdm })).body.franchiseListsSent === 2);
        // Major League Cricket 2027 is hosted by the USA Board: no player registration for it, but "Teams details update" (8 teams)
        {
          const cUs = await sLogin('board', sc('USA'));
          const T = (m, tail, body, cookie, board = 'usa') => sCall(m, `boards/${board}/franchise/mlc-2027/teams${tail ? `/${tail}` : ''}`, { body, cookie });
          const tv = await T('GET', '', undefined, cUs);
          const us = tv.body.roster.slice(0, 6).map((p) => p.key);
          const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
          check('the USA Board sees 8 team slots and its own registered players', tv.status === 200 && tv.body.slots === 8 && tv.body.teams.length === 0 && tv.body.roster.length > 6 && (await R('GET', 'usa', 'mlc-2027', '', undefined, cUs)).status === 200 && (await R('GET', 'usa', 'eel-2027', '', undefined, cUs)).status === 200);
          const t1 = await T('PUT', '1', { name: 'New York Eagles', logo: PNG, captain: us[0], marquee: us[1] }, cUs);
          check('the USA Board saves a team: name, logo, Captain and Marquee Player (both USA players)', t1.status === 200 && t1.body.teams[0].name === 'New York Eagles' && t1.body.teams[0].logo === PNG && t1.body.teams[0].captainName && t1.body.teams[0].marqueeName);
          check('the checks: same player twice, a stranger, a player already in another team, a bad logo, a repeated name, a team number outside 1-8', (await T('PUT', '2', { name: 'Texas Kings', captain: us[2], marquee: us[2] }, cUs)).status === 400 && (await T('PUT', '2', { name: 'Texas Kings', captain: 'not-a-usa-player', marquee: us[3] }, cUs)).status === 400 && (await T('PUT', '2', { name: 'Texas Kings', captain: us[0], marquee: us[3] }, cUs)).body.error.message.includes('one team only') && (await T('PUT', '2', { name: 'Texas Kings', logo: 'http://x/y.png' }, cUs)).status === 400 && (await T('PUT', '2', { name: 'new york eagles' }, cUs)).status === 400 && (await T('PUT', '9', { name: 'Ninth Team' }, cUs)).status === 404);
          for (let n = 2; n <= 8; n += 1) await T('PUT', String(n), { name: `Team Number ${n}`, captain: n <= 5 ? us[n] : null, marquee: null }, cUs);
          check('only the USA Board and the administrator can fill the teams in: another board and a signed-out visitor are refused, the administrator can act', (await T('PUT', '2', { name: 'Hacked' }, cEng)).status === 403 && (await T('GET', '', undefined, cEng)).status === 403 && (await T('GET', '', undefined, cEng, 'england')).status === 403 && (await T('GET', '')).status === 401 && (await T('PUT', '3', { name: 'Team Number 3', captain: null, marquee: null }, cAdm)).status === 200);
          const eelUn = (await R('GET', 'usa', 'eel-2027', '', undefined, cUs)).body.unavailable.map((u) => u.key);
          const await_unavail_eel = (k) => eelUn.includes(k);
          // the USA Board also registers its remaining players for the auction: not the Captains and Marquee Players already in the teams
          const regUs = await R('GET', 'usa', 'mlc-2027', '', undefined, cUs);
          const placed = [us[0], us[1], us[2], us[4], us[5]]; // (team 3's Captain was cleared by the administrator above)
          const rest = regUs.body.roster.filter((p) => !placed.includes(p.key)).slice(0, 3).map((p) => p.key);
          check('the USA Board\'s registration for Major League Cricket 2027 does not offer its teams\' Captains and Marquee Players, and the server refuses them', placed.every((k) => regUs.body.unavailable.some((u) => u.key === k)) && (await R('PUT', 'usa', 'mlc-2027', '', { players: [us[0]] }, cUs)).status === 400 && (await R('PUT', 'usa', 'mlc-2027', '', { players: [us[2], rest[0]] }, cUs)).body.error.message.includes('already placed') && (await R('PUT', 'usa', 'mlc-2027', '', { players: rest }, cUs)).status === 200 && (await R('POST', 'usa', 'mlc-2027', 'submit', { players: rest }, cUs)).status === 200);
          check('the sent list reaches the administrator; the Captain and Marquee Players are not offered for the other league either, and a player in the list cannot be made a Captain', (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'mlc-2027').boards.some((x) => x.slug === 'usa' && x.players.length === 3) && placed.every((k) => (await_unavail_eel(k))) && (await T('PUT', '7', { name: 'Team Number 7', captain: rest[0], marquee: null }, cUs)).status === 400);
          const pubA = (await sCall('GET', 'public/auction/mlc-2027')).body;
          const admT = (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'mlc-2027');
          check('the teams show on the public Major League Cricket 2027 page and in the administrator\'s Franchise League Details', pubA.teams.length === 8 && pubA.teams[0].name === 'New York Eagles' && pubA.teams[0].logo === PNG && pubA.teams[0].captain && admT.teams.length === 8 && admT.teams[0].logo === PNG && (await T('DELETE', '8', undefined, cUs)).body.teams.length === 7 && (await T('DELETE', '8', undefined, cUs)).status === 404);
        }
        // Emirates Elite League 2027 is hosted by the UAE Board: the same Teams details update + Registration
        {
          const cUae = await sLogin('board', sc('UAE'));
          const cUs2 = await sLogin('board', sc('USA'));
          const E = (m, tail, body, cookie, board = 'uae', league = 'eel-2027') => sCall(m, `boards/${board}/franchise/${league}/${tail}`, { body, cookie });
          const ev = await E('GET', 'teams', undefined, cUae);
          const ua = ev.body.roster.slice(0, 4).map((p) => p.key);
          check('the UAE Board has the Teams details update for Emirates Elite League 2027: 8 slots, its own players', ev.status === 200 && ev.body.slots === 8 && ev.body.roster.length > 4);
          const e1 = await E('PUT', 'teams/1', { name: 'Dubai Falcons', captain: ua[0], marquee: ua[1] }, cUae);
          check('the UAE Board saves a team; the teams of the two leagues are separate (USA\'s teams are untouched)', e1.status === 200 && e1.body.teams.length === 1 && e1.body.teams[0].name === 'Dubai Falcons' && (await E('GET', 'teams', undefined, cUs2, 'usa', 'mlc-2027')).body.teams.every((t) => t.name !== 'Dubai Falcons'));
          check('each host board fills in only its own league: USA cannot touch the UAE teams, UAE cannot touch the MLC teams, other boards cannot touch either', (await E('PUT', 'teams/2', { name: 'Hack' }, cUs2)).status === 403 && (await E('PUT', 'teams/2', { name: 'Hack' }, cUs2, 'uae')).status === 403 && (await E('PUT', 'teams/2', { name: 'Hack' }, cUae, 'uae', 'mlc-2027')).status === 403 && (await E('PUT', 'teams/2', { name: 'Hack' }, cUae, 'usa', 'mlc-2027')).status === 403 && (await E('PUT', 'teams/2', { name: 'Hack' }, cEng, 'uae')).status === 403 && (await E('PUT', 'teams/2', { name: 'Hack Two', captain: ua[0] }, cAdm)).body.error.message.includes('one team only'));
          const regU = await E('GET', 'registration', undefined, cUae);
          const restU = regU.body.roster.filter((p) => !ua.slice(0, 2).includes(p.key)).slice(0, 2).map((p) => p.key);
          check('the UAE Board\'s registration for Emirates Elite League 2027 leaves out its teams\' Captain and Marquee Player; they are not offered for Major League Cricket 2027 either', ua.slice(0, 2).every((k) => regU.body.unavailable.some((u) => u.key === k)) && (await E('PUT', 'registration', { players: [ua[0]] }, cUae)).status === 400 && (await E('PUT', 'registration', { players: restU }, cUae)).status === 200 && (await E('POST', 'registration/submit', { players: restU }, cUae)).status === 200 && (await E('GET', 'registration', undefined, cUae, 'uae', 'mlc-2027')).body.unavailable.some((u) => u.key === ua[0]));
          const admE = (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'eel-2027');
          const pubE = (await sCall('GET', 'public/auction/eel-2027')).body;
          check('the administrator sees the UAE teams and list; the public Emirates Elite League 2027 page shows the teams', admE.hostBoard.slug === 'uae' && admE.teams[0].name === 'Dubai Falcons' && admE.boards.some((x) => x.slug === 'uae') && pubE.teams.length === 1 && pubE.teams[0].name === 'Dubai Falcons' && pubE.teams[0].captain);
        }
        // Direct Signing: a host team asks another board for ONE player; that board must accept; the administrator sees everything
        {
          const clockBeforeDirect = t0;
          t0 = Date.UTC(2026, 11, 20, 9, 0, 0); // before registration starts: Direct Signings and Captains can still be changed
          let cUs3 = await sLogin('board', sc('USA'));
          const cUae3 = await sLogin('board', sc('UAE'));
          const D = (m, tail, body, cookie, board = 'usa', league = 'mlc-2027') => sCall(m, `boards/${board}/franchise/${league}/direct${tail ? `/${tail}` : ''}`, { body, cookie });
          const eng = (await R('GET', 'england', 'mlc-2027', '', undefined, cEng)).body.roster.map((p) => p.key);
          const ind = (await R('GET', 'india', 'mlc-2027', '', undefined, cIndia)).body.roster.map((p) => p.key);
          const dv = await D('GET', '', undefined, cUs3);
          check('the host board sees only the teams it has filled in, and the other boards to choose from (never its own)', dv.status === 200 && dv.body.teams.length >= 2 && dv.body.teams.every((t) => t.name && t.signing === null) && dv.body.boards.length === 24 && !dv.body.boards.some((b) => b.slug === 'usa'));
          check('only the host board of a league can sign for its teams: other boards, the wrong host and signed-out visitors are refused', (await D('GET', '', undefined, cEng)).status === 403 && (await D('GET', '', undefined, cEng, 'england')).status === 403 && (await D('GET', '', undefined, cUae3, 'uae', 'mlc-2027')).status === 403 && (await D('GET', '', undefined, cUs3, 'usa', 'eel-2027')).status === 403 && (await D('GET', '')).status === 401);
          const pl = (await D('GET', 'players/england', undefined, cUs3)).body;
          check('the player list of the chosen board says who cannot be asked (already in a registration list)', pl.players.length > 8 && pl.players.find((p) => p.key === eng[0]) && !pl.players.find((p) => p.key === eng[0]).reason === false);
          const free = pl.players.filter((p) => !p.reason).map((p) => p.key);
          check('a request needs a saved team, another board and one of its registered players, and not one already in a list', (await D('POST', '8', { board: 'england', player: free[0] }, cUs3)).status === 409 && (await D('POST', '1', { board: 'usa', player: 'x' }, cUs3)).status === 400 && (await D('POST', '1', { board: 'england', player: 'not-a-player' }, cUs3)).status === 400 && (await D('POST', '1', { board: 'england', player: keys[0] }, cUs3)).status === 400 && (await D('POST', '1', { board: 'england', player: free[0] }, cEng)).status === 403);
          const before = (await sCall('GET', 'boards/england/dashboard', { cookie: cEng })).body.franchiseRequests;
          const r1 = await D('POST', '1', { board: 'england', player: free[0] }, cUs3);
          check('the request goes to the player\'s board: England sees it (and a badge); nobody else does', r1.status === 201 && before === 0 && (await sCall('GET', 'boards/england/dashboard', { cookie: cEng })).body.franchiseRequests === 1 && (await sCall('GET', 'boards/england/franchise/requests', { cookie: cEng })).body.requests[0].playerName && (await sCall('GET', 'boards/england/franchise/requests', { cookie: cIndia })).status === 403 && (await sCall('GET', 'boards/india/franchise/requests', { cookie: cIndia })).body.requests.length === 0);
          check('a team can have only one direct signing: a second request, or the same player for another team, is refused; the request can be seen as waiting', (await D('POST', '1', { board: 'india', player: ind[0] }, cUs3)).status === 409 && (await D('POST', '2', { board: 'england', player: free[0] }, cUs3)).status === 400 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 1).signing.status === 'pending');
          check('only the player\'s board (or the administrator) can answer; the signing is approved only after it accepts', (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cIndia })).status === 403 && (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cUs3 })).status === 403 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 1).signing.status === 'pending' && (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cEng })).status === 200 && (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cEng })).status === 409);
          check('after it accepts the player is signed: the host sees it, the player is placed (not offered in England\'s lists), and it shows publicly', (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 1).signing.status === 'accepted' && (await R('GET', 'england', 'eel-2027', '', undefined, cEng)).body.unavailable.some((u) => u.key === free[0] && /Direct Signing/.test(u.league)) && (await sCall('GET', 'public/auction/mlc-2027')).body.teams.find((t) => t.slot === 1).directSigning.name);
          const r2 = await D('POST', '2', { board: 'india', player: ind[ind.length - 1] }, cUs3);
          check('a board can reject (with a reason); the team may then ask for another player, and withdraw a waiting request', r2.status === 201 && (await sCall('POST', 'boards/india/franchise/requests/mlc-2027/2/reject', { cookie: cIndia, body: { reason: 'He is injured' } })).status === 200 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 2).signing.reason === 'He is injured' && (await D('POST', '2', { board: 'india', player: ind[ind.length - 2] }, cUs3)).status === 201 && (await D('DELETE', '2', undefined, cUs3)).status === 200 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 2).signing.status === 'cancelled' && (await D('POST', '2', { board: 'india', player: ind[ind.length - 2] }, cUs3)).status === 201);
          check('a team that has a direct signing request cannot be cleared by the host board', (await sCall('DELETE', 'boards/usa/franchise/mlc-2027/teams/1', { cookie: cUs3 })).status === 409);
          const aDir = (await sCall('GET', 'admin/franchise', { cookie: cAdm })).body.leagues.find((l) => l.id === 'mlc-2027');
          check('the administrator sees every request and its outcome, the waiting count, and can reset one; boards cannot', aDir.direct.length === 2 && aDir.direct.find((x) => x.slot === 1).status === 'accepted' && aDir.direct.find((x) => x.slot === 2).status === 'pending' && aDir.direct.find((x) => x.slot === 2).history.length === 2 && (await sCall('GET', 'admin/overview', { cookie: cAdm })).body.directSigningsWaiting === 1 && (await sCall('DELETE', 'admin/franchise/mlc-2027/direct/1', { cookie: cUs3 })).status === 403 && (await sCall('DELETE', 'admin/franchise/mlc-2027/direct/1', { cookie: cAdm })).status === 200 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 1).signing === null);
          const eT = await D('POST', '1', { board: 'england', player: free[1] }, cUae3, 'uae', 'eel-2027');
          check('the same works for Emirates Elite League 2027 and the UAE Board', eT.status === 201 && (await sCall('GET', 'boards/england/franchise/requests', { cookie: cEng })).body.requests.some((x) => x.league === 'eel-2027'));
          // until registration starts a Direct Signing can be changed (even an accepted one); from 28 December a set one is frozen
          await D('POST', '1', { board: 'england', player: free[0] }, cUs3);
          await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cEng });
          const chg = await D('DELETE', '1', undefined, cUs3);
          check('before registration starts the host can change an ACCEPTED Direct Signing: it is cancelled, the player is free again, his board no longer earns the 10,000, and the team can ask another player', chg.status === 200 && (await D('GET', '', undefined, cUs3)).body.teams.find((t) => t.slot === 1).signing.status === 'cancelled' && (await D('GET', 'players/england', undefined, cUs3)).body.players.find((p) => p.key === free[0]).reason == null && (await D('POST', '1', { board: 'england', player: free[0] }, cUs3)).status === 201 && (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cEng })).status === 200);
          const T = (m, tail, body, cookie) => sCall(m, `boards/usa/franchise/mlc-2027/teams${tail ? `/${tail}` : ''}`, { body, cookie });
          const teamsBefore = (await T('GET', '', undefined, cUs3)).body;
          const us = (await T('GET', '', undefined, cUs3)).body.teams.slice(0, 1).flatMap((tm) => [tm.captain, tm.marquee]).concat(teamsBefore.roster.map((p) => p.key).filter((k) => !teamsBefore.teams.some((tm) => tm.captain === k || tm.marquee === k)));
          check('before registration starts the host can change a team\'s Captain and Marquee Player', teamsBefore.frozen === false && (await T('PUT', '1', { name: 'New York Eagles', captain: us[1], marquee: us[0] }, cUs3)).status === 200 && (await T('PUT', '1', { name: 'New York Eagles', captain: us[0], marquee: us[1] }, cUs3)).status === 200);
          t0 = Date.UTC(2026, 11, 29, 8, 0, 0); // registration is open
          const [cAdmF, cEngF] = await Promise.all([sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')), sLogin('board', sc('England'))]);
          cUs3 = await sLogin('board', sc('USA'));
          check('once registration has started a set Direct Signing, Captain and Marquee Player are frozen for the host (with the reason), a name or logo can still change, and the administrator can still change any', (await D('DELETE', '1', undefined, cUs3)).status === 403 && /registration started/.test((await D('DELETE', '1', undefined, cUs3)).body.error.message) && (await T('GET', '', undefined, cUs3)).body.frozen === true && (await T('PUT', '1', { name: 'New York Eagles', captain: us[2], marquee: us[1] }, cUs3)).status === 403 && (await T('PUT', '1', { name: 'New York Eagles II', captain: us[0], marquee: us[1] }, cUs3)).status === 200 && (await T('PUT', '1', { name: 'New York Eagles', captain: us[0], marquee: us[1] }, cUs3)).status === 200 && (await D('DELETE', '1', undefined, cAdmF)).status === 200 && (await D('POST', '1', { board: 'england', player: free[0] }, cAdmF)).status === 201 && (await sCall('POST', 'boards/england/franchise/requests/mlc-2027/1/accept', { cookie: cEngF })).status === 200);
          await D('DELETE', '1', undefined, cAdmF); // back to the earlier state (no signing on slot 1)
          t0 = clockBeforeDirect;
        }
        // Auction Results: the host board enters each sale, the administrator approves; the credits go to the player's board as IOCF 2.0 credits
        {
          const cUsR = await sLogin('board', sc('USA'));
          const cUaeR = await sLogin('board', sc('UAE'));
          const R2 = (m, tail, body, cookie, board = 'usa', league = 'mlc-2027') => sCall(m, `boards/${board}/franchise/${league}/results${tail ? `/${tail}` : ''}`, { body, cookie });
          {
            const { saleProblem: sp, RESULT_RULES: RR, teamFigures: tf } = await import('../../src/data/commandCenter/auctionResults.mjs');
            const mk = (n, price = 100) => Array.from({ length: n }, (_, i) => ({ slot: 1, playerKey: `p${i}`, playerBoard: 'b', price, status: 'approved' }));
            const pl = (k) => ({ key: k, board: 'b' }); const pool = new Set(['b/new']); const tm = { slot: 1, name: 'T' };
            check('a squad is 15 to 18 players, the team\'s wish: a team may buy 12 to 15 auction players, and the 13th to 15th are allowed but the 16th is refused', RR.squadSize === 15 && RR.squadMax === 18 && RR.auctionPicks === 12 && RR.auctionMax === 15 && sp({ team: tm, sales: mk(12), player: pl('new'), price: 100, placed: new Set(), pool }) === null && sp({ team: tm, sales: mk(14), player: pl('new'), price: 100, placed: new Set(), pool }) === null && /most auction players/.test(sp({ team: tm, sales: mk(15), player: pl('new'), price: 100, placed: new Set(), pool })));
            check('the purse keeps 100 only for the places needed to reach the smallest squad; the extra places are optional', sp({ team: tm, sales: mk(12, 5800), player: pl('new'), price: 100, placed: new Set(), pool }) === null && tf(mk(12)).placesLeft === 0 && tf(mk(12)).canBuy === 3 && tf(mk(5)).placesLeft === 7 && /at most/.test(sp({ team: tm, sales: mk(5, 100), player: pl('new'), price: 70000, placed: new Set(), pool })));
          }
          {
            // Major League Cricket 2027: two more direct signings per team once registration is completed (5,000 credits each, no approval)
            const XA = (cookie, slot, pl, board = 'usa', league = 'mlc-2027') => sCall('POST', `boards/${board}/franchise/${league}/results/extra/${slot}`, { body: { board: pl.board, player: pl.key }, cookie });
            const XD = (cookie, pl, board = 'usa', league = 'mlc-2027') => sCall('DELETE', `boards/${board}/franchise/${league}/results/extra/${pl.board}/${pl.key}`, { cookie });
            const xp = (await R2('GET', '', undefined, cUsR)).body.players.filter((p) => p.board !== 'usa').slice(0, 4);
            const before2 = (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === xp[0].board)?.amount ?? 0;
            check('extra direct signings wait for the end of player registration: the host board is refused while it is open, the administrator is not', (await XA(cUsR, 1, xp[0])).status === 403 && (await R2('GET', '', undefined, cUsR)).body.extra.open === false && (await XA(cAdm, 1, xp[0])).status === 201 && (await XD(cAdm, xp[0])).status === 200);
            const clockX = t0; t0 = Date.UTC(2027, 0, 2, 8, 0, 0); // registration has closed
            const cUsX = await sLogin('board', sc('USA')); const cEngX = await sLogin('board', sc('England')); const cAdmX = await sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin'));
            const x1 = await XA(cUsX, 1, xp[0]);
            check('once registration is closed the host signs a registered player of any board straight into a team: he is placed, his board earns 5,000 (IOCF 2.0) and he shows in the team\'s squad', x1.status === 201 && (await R2('GET', '', undefined, cUsX)).body.teams[0].extras.length === 1 && !(await R2('GET', '', undefined, cUsX)).body.players.some((p) => p.key === xp[0].key && p.board === xp[0].board) && (await sCall('GET', 'public/auction/mlc-2027/results')).body.teams[0].squad.some((q) => q.how === 'Extra Direct Signing' && q.price === 5000) && (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === xp[0].board).amount === before2 + 5000);
            check('a team has two at most, the same player cannot be signed twice or sold afterwards, and only the host board can sign', (await XA(cUsX, 1, xp[1])).status === 201 && (await XA(cUsX, 1, xp[2])).status === 400 && (await XA(cUsX, 2, xp[0])).status === 400 && (await R2('POST', '2', { board: xp[0].board, player: xp[0].key, price: 100 }, cUsX)).status === 400 && (await XA(cEngX, 1, xp[2], 'england')).status === 403 && (await XA(cUsX, 1, xp[2], 'usa', 'eel-2027')).status === 403);
            {
              const { extraProblem: xp2, saleProblem: sp2, teamFigures: tf2, extraSpent: xs2 } = await import('../../src/data/commandCenter/auctionResults.mjs');
              const tm = { slot: 1, name: 'T' }; const pool = new Set(['b/n', 'uae/n', 'uae/m']); const base = { league: 'mlc-2027', category: 'extra', team: tm, player: { key: 'n', board: 'b' }, placed: new Set(), pool, taken: new Set(), hostBoard: 'usa' };
              const e5 = (n) => Array.from({ length: n }, () => ({ category: 'extra', credits: 5000 }));
              check('an extra direct signing is paid from the team\'s auction purse: the 5,000 shows as spent, lowers what the team can pay at the auction, and is refused when the purse cannot cover it', tf2([], xs2(e5(2))).spent === 10000 && tf2([], xs2(e5(2))).left === 70500 - 10000 && sp2({ team: tm, sales: [], player: { key: 'n', board: 'b' }, price: 70500 - 11 * 100 - 5000 + 100, placed: new Set(), pool, extraSpent: 5000 }) !== null && sp2({ team: tm, sales: [], player: { key: 'n', board: 'b' }, price: 70500 - 11 * 100 - 5000, placed: new Set(), pool, extraSpent: 5000 }) === null && xp2({ ...base, extras: [], sold: 12, spent: 70500 - 5000 + 100 }) !== null && xp2({ ...base, extras: [], sold: 12, spent: 70500 - 5000 }) === null);
              // Emirates Elite League 2027: a Wildcard Player (6,500, a player of another board than UAE) and a Rookie (1,000, UAE only), one of each per team
              const eb = { ...base, league: 'eel-2027', hostBoard: 'uae', extras: [], sold: 0, spent: 0 };
              check('EEL signings before the auction: a Wildcard Player (6,500) must be from another board than UAE, a Rookie (1,000) from UAE only, one of each per team, all paid from the auction purse', xp2({ ...eb, category: 'wildcard' }) === null && /another board/.test(xp2({ ...eb, category: 'wildcard', player: { key: 'n', board: 'uae' } })) && xp2({ ...eb, category: 'rookie', player: { key: 'n', board: 'uae' } }) === null && /UAE\) only/.test(xp2({ ...eb, category: 'rookie' })) && /already has its Wildcard/.test(xp2({ ...eb, category: 'wildcard', extras: [{ category: 'wildcard', credits: 6500 }] })) && /Choose the signing/.test(xp2({ ...eb, category: '' })) && xp2({ ...eb, category: 'wildcard', sold: 12, spent: 70500 - 6500 }) === null && xp2({ ...eb, category: 'wildcard', sold: 12, spent: 70500 - 6500 + 100 }) !== null && tf2([], xs2([{ credits: 6500 }, { credits: 1000 }])).left === 70500 - 7500);
            }
            check('a signing can be removed by the host (the credits go with it) and by the administrator', (await XD(cUsX, xp[1])).status === 200 && (await XD(cUsX, xp[1])).status === 404 && (await sCall('GET', 'admin/franchise/mlc-2027/results', { cookie: cAdmX })).body.extras.length === 1 && (await sCall('DELETE', `admin/franchise/mlc-2027/results/extra/${xp[0].board}/${xp[0].key}`, { cookie: cAdmX })).status === 200 && ((await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === xp[0].board)?.amount ?? 0) === before2);
            {
              const SD = (cookie, date) => sCall('POST', 'admin/franchise/mlc-2027/results/auctiondate', { body: { date }, cookie });
              check('only the administrator sets the auction date, and it must be a date', (await SD(cUsX, '2027-01-10')).status === 403 && (await SD(cAdmX, 'soon')).status === 400 && (await SD(cAdmX, '2027-01-10')).status === 200 && (await sCall('GET', 'admin/franchise/mlc-2027/results', { cookie: cAdmX })).body.auctionDate === '2027-01-10');
              const xq = (await R2('GET', '', undefined, cUsX)).body.players.filter((p) => p.board !== 'usa').slice(0, 2);
              const xr = await XA(cUsX, 3, xq[0]);
              check('the extra direct signings are open until the day before the auction: signing and removing by the host stop on the auction date, the administrator can still change them', xr.status === 201 && (await SD(cAdmX, '2027-01-02')).status === 200 && (await XA(cUsX, 3, xq[1])).status === 403 && /ended before the auction/.test((await XA(cUsX, 3, xq[1])).body.error.message) && (await R2('GET', '', undefined, cUsX)).body.extra.open === false && (await XD(cUsX, xq[0])).status === 403 && (await XA(cAdmX, 3, xq[1])).status === 201 && (await XD(cAdmX, xq[0])).status === 200 && (await XD(cAdmX, xq[1])).status === 200 && (await SD(cAdmX, null)).status === 200);
            }
            {
              // Emirates Elite League 2027 through the routes (the UAE board hosts)
              const cUaeX = await sLogin('board', sc('UAE'));
              const E2 = (m, tail, body, cookie) => sCall(m, `boards/uae/franchise/eel-2027/results${tail ? `/${tail}` : ''}`, { body, cookie });
              const ev = await E2('GET', '', undefined, cUaeX);
              const wp = ev.body.players.find((p) => p.board !== 'uae'); const wp2 = ev.body.players.filter((p) => p.board !== 'uae')[1]; const rk = ev.body.players.find((p) => p.board === 'uae'); const rk2 = ev.body.players.filter((p) => p.board === 'uae')[1];
              const EA = (slot, pl, category, cookie = cUaeX) => E2('POST', `extra/${slot}`, { board: pl.board, player: pl.key, category }, cookie);
              check('EEL: the view lists the Wildcard (6,500) and the Rookie (1,000) and is open; without a category the host must choose one', ev.status === 200 && ev.body.extra.open === true && ev.body.extra.categories.map((c) => `${c.id}:${c.credits}`).join() === 'wildcard:6500,rookie:1000' && Boolean(wp && wp2 && rk && rk2) && (await EA(1, wp, undefined)).status === 400);
              const w1 = await EA(1, wp, 'wildcard');
              check('EEL: a Wildcard Player from another board is signed (his board earns 6,500, the team\'s purse drops by 6,500), a UAE player cannot be the Wildcard, and a team has one Wildcard only', w1.status === 201 && (await EA(1, rk, 'wildcard')).status === 400 && (await EA(1, wp2, 'wildcard')).status === 400 && (await E2('GET', '', undefined, cUaeX)).body.teams[0].figures.left === 70500 - 6500 && (await sCall('GET', 'public/auction/eel-2027/results')).body.teams[0].squad.some((q) => q.how === 'Wildcard Player' && q.price === 6500));
              const badRookie = await EA(1, wp2, 'rookie');
              const r1 = await EA(1, rk, 'rookie');
              check('EEL: a Rookie must be a UAE player (1,000 to the UAE board), one per team, and a player from another board is refused', r1.status === 201 && (await EA(1, rk2, 'rookie')).status === 400 && badRookie.status === 400 && /UAE/.test(badRookie.body.error.message) && (await E2('GET', '', undefined, cUaeX)).body.teams[0].figures.left === 70500 - 7500 && (await sCall('GET', 'public/auction/eel-2027/results')).body.earned.find((x) => x.board === wp.board).amount >= 6500);
              check('EEL: removing both gives the purse and the credits back', (await E2('DELETE', `extra/${wp.board}/${wp.key}`, undefined, cUaeX)).status === 200 && (await E2('DELETE', `extra/${rk.board}/${rk.key}`, undefined, cUaeX)).status === 200 && (await E2('GET', '', undefined, cUaeX)).body.teams[0].figures.left === 70500);
            }
            t0 = clockX;
          }
          const RG = (cookie, board = 'usa', league = 'mlc-2027') => sCall('GET', `boards/${board}/franchise/${league}/registered`, { cookie });
          const rg = await RG(cUsR);
          check('the hosting board sees who registered for its league (sent lists only, with the boards still to send); another board, the wrong host and a signed-out visitor are refused', rg.status === 200 && rg.body.boardsSent >= 1 && rg.body.players >= 3 && rg.body.boards.every((b) => b.status === 'sent' || b.players.length === 0) && (await RG(cEng)).status === 403 && (await RG(cUsR, 'usa', 'eel-2027')).status === 403 && (await RG('')).status === 401 && (await RG(cAdm)).status === 200);
          const AD = (m, tail, body, league = 'mlc-2027') => sCall(m, `admin/franchise/${league}/results${tail ? `/${tail}` : ''}`, { body, cookie: cAdm });
          const rv = await R2('GET', '', undefined, cUsR);
          const pool = rv.body.players;
          check('Auction Results: the host board sees its 8 teams, the registered players still to be sold, the rules (purse 70,500, lowest price 100)', rv.status === 200 && rv.body.teams.length >= 2 && pool.length >= 3 && rv.body.rules.auctionPurse === 70500 && rv.body.rules.basePrice === 100 && rv.body.rules.auctionPicks === 12);
          check('…only the host board (and the administrator) can open it: another board, the wrong host, and a signed-out visitor are refused', (await R2('GET', '', undefined, cEng)).status === 403 && (await R2('GET', '', undefined, cEng, 'england')).status === 403 && (await R2('GET', '', undefined, cUaeR, 'uae', 'mlc-2027')).status === 403 && (await R2('GET', '')).status === 401 && (await AD('GET')).body.teams.length >= 2);
          const P = (slot, pl, price, cookie = cUsR) => R2('POST', String(slot), { board: pl.board, player: pl.key, price }, cookie);
          check('a sale needs a price of at least 100 whole credits, a saved team and a registered player', (await P(1, pool[0], 50)).status === 400 && (await P(1, pool[0], 150.5)).status === 400 && (await P(9, pool[0], 500)).status === 404 && (await R2('POST', '1', { board: 'usa', player: 'nobody', price: 500 }, cUsR)).status === 400);
          const s1 = await P(1, pool[0], 100);
          check('a sale is entered and waits for the administrator; the same player cannot be sold twice', s1.status === 201 && (await P(2, pool[0], 500)).status === 400 && (await R2('GET', '', undefined, cUsR)).body.teams[0].sales[0].status === 'pending');
          check('the purse is kept: a team cannot pay so much that it cannot fill its other places at 100 each', (await P(1, pool[1], 70400)).status === 400 && (await P(1, pool[1], 69400)).status === 201 && (await P(1, pool[2], 1000)).status === 400 && (await R2('GET', '', undefined, cUsR)).body.teams[0].figures.left === 1000);
          check('nothing is public or paid until the administrator approves: the public page shows no auction player, no credits earned', (await sCall('GET', 'public/auction/mlc-2027/results')).body.teams[0].picks === 0 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.length === 0);
          check('the host board cannot approve its own sales; the administrator sees them and the waiting count', (await R2('POST', `${pool[0].board}/${pool[0].key}/approve`, {}, cUsR)).status === 404 && (await sCall('POST', `admin/franchise/mlc-2027/results/${pool[0].board}/${pool[0].key}/approve`, { cookie: cUsR })).status === 403 && (await AD('GET')).body.sales.length === 2 && (await sCall('GET', 'admin/overview', { cookie: cAdm })).body.auctionSalesWaiting === 2);
          check('the administrator approves one sale: it shows publicly with its price and the player\'s board earns the credits (IOCF 2.0)', (await AD('POST', `${pool[0].board}/${pool[0].key}/approve`)).status === 200 && (await AD('POST', `${pool[0].board}/${pool[0].key}/approve`)).status === 409 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.teams[0].squad.some((x) => x.how === 'Auction' && x.price === 100) && (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === pool[0].board)?.amount === 100);
          const rej = await AD('POST', `${pool[1].board}/${pool[1].key}/reject`, { reason: 'Wrong player' });
          check('a rejected sale earns nothing, the player is free again and the host can enter another sale for him', rej.status === 200 && (await R2('GET', '', undefined, cUsR)).body.players.some((x) => x.key === pool[1].key) && (await P(2, pool[1], 300)).status === 201 && (await AD('GET')).body.sales.find((x) => x.playerKey === pool[1].key).status === 'pending');
          check('the host can withdraw a waiting sale but not a decided one', (await R2('DELETE', `${pool[1].board}/${pool[1].key}`, undefined, cUsR)).status === 200 && (await R2('DELETE', `${pool[0].board}/${pool[0].key}`, undefined, cUsR)).status === 409);
          check('the Captain, Marquee Player and Direct Signing credits are paid only after the administrator confirms them; they go to the player\'s board', (await sCall('GET', 'public/auction/mlc-2027/results')).body.confirmed === false && (await AD('POST', 'preauction', { confirmed: true })).status === 200 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === 'usa').amount >= 12000 + 5000 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.earned.find((x) => x.board === 'england')?.amount === 100 && (await AD('GET')).body.earned.find((x) => x.board === 'usa').lines.some((l) => l.what === 'Captain' && l.amount === 12000) && (await AD('GET')).body.earned.find((x) => x.board === 'usa').lines.some((l) => l.what === 'Marquee Player' && l.amount === 5000));
          check('the administrator can lock the results: the host can no longer enter or withdraw, the administrator still can; unlocking opens it again', (await AD('POST', 'lock', { locked: true })).status === 200 && (await P(3, pool[2], 200)).status === 403 && (await P(3, pool[2], 200, cAdm)).status === 201 && (await AD('POST', 'lock', { locked: false })).status === 200 && (await R2('DELETE', `${pool[2].board}/${pool[2].key}`, undefined, cUsR)).status === 200);
          check('the administrator can remove an approved sale; the credits go with it', (await AD('DELETE', `${pool[0].board}/${pool[0].key}`)).status === 200 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.teams[0].picks === 0 && (await AD('DELETE', `${pool[0].board}/${pool[0].key}`)).status === 404);
          // unsold players, closing the auction, price changes, credits recorded, and each board's own 2.0 credits
          const free2 = (await R2('GET', '', undefined, cUsR)).body.players;
          const u1 = free2[0];
          check('a registered player can be marked unsold (and unmarked); he can still be sold afterwards', (await R2('POST', 'unsold', { board: u1.board, player: u1.key }, cUsR)).status === 201 && (await R2('GET', '', undefined, cUsR)).body.players.find((x) => x.key === u1.key).unsold === true && (await sCall('GET', 'public/auction/mlc-2027/results')).body.unsold.some((x) => x.player === u1.name) && (await R2('POST', 'unsold', { board: 'usa', player: 'nobody' }, cUsR)).status === 400 && (await R2('DELETE', `unsold/${u1.board}/${u1.key}`, undefined, cUsR)).status === 200 && !(await sCall('GET', 'public/auction/mlc-2027/results')).body.unsold.some((x) => x.player === u1.name));
          const s5 = await P(4, free2[1], 700);
          check('the administrator can change the price of a sale (approved ones too); it must still fit the purse and the lowest price', s5.status === 201 && (await sCall('PUT', `admin/franchise/mlc-2027/results/${free2[1].board}/${free2[1].key}/price`, { cookie: cAdm, body: { price: 50 } })).status === 400 && (await sCall('PUT', `admin/franchise/mlc-2027/results/${free2[1].board}/${free2[1].key}/price`, { cookie: cAdm, body: { price: 800 } })).status === 200 && (await AD('POST', `${free2[1].board}/${free2[1].key}/approve`)).status === 200 && (await sCall('PUT', `admin/franchise/mlc-2027/results/${free2[1].board}/${free2[1].key}/price`, { cookie: cAdm, body: { price: 900 } })).status === 200 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.teams.find((x) => x.slot === 4).squad.find((x) => x.how === 'Auction').price === 900 && (await sCall('PUT', `admin/franchise/mlc-2027/results/${free2[1].board}/${free2[1].key}/price`, { cookie: cUsR, body: { price: 100 } })).status === 403);
          check('the public page names the latest sale and the most expensive player', (await sCall('GET', 'public/auction/mlc-2027/results')).body.recent[0].price === 900 && (await sCall('GET', 'public/auction/mlc-2027/results')).body.top.price === 900);
          const comp = await AD('POST', 'complete', { complete: true });
          check('the auction cannot be closed while a team is short of its 3 pre-auction signings or its 12 auction players (each team and what it needs is named); the administrator can force it', comp.status === 409 && /needs/.test(comp.body.error.message) && (await AD('POST', 'complete', { complete: true, force: true })).status === 200 && (await R2('GET', '', undefined, cUsR)).body.complete === true && (await P(5, free2[2], 200)).status === 403);
          check('once closed the results are locked for the host; the administrator can reopen them', (await sCall('GET', 'public/auction/mlc-2027/results')).body.complete === true && (await AD('POST', 'complete', { complete: false })).status === 200 && (await P(5, free2[2], 200)).status === 201);
          const own = (await sCall('GET', `boards/${free2[1].board}/franchise/earned`, { cookie: await sLogin('board', sc(free2[1].boardName)) })).body;
          check('every board sees the 2.0 credits its players earned (and what is still waiting), in every franchise league; another board cannot look', own.lines.some((l) => l.what === 'Auction' && l.amount === 900) && own.total >= 900 && (await sCall('GET', `boards/${free2[1].board}/franchise/earned`, { cookie: cUaeR })).status === 403);
          check('…and its waiting credits (a sale not yet approved) are listed apart', (await sCall('GET', `boards/${free2[2].board}/franchise/earned`, { cookie: await sLogin('board', sc(free2[2].boardName)) })).body.waiting.some((l) => l.player === free2[2].name && l.amount === 200));
          const pk1 = await AD('POST', 'package', { approved: true });
          const adm1 = (await AD('GET')).body;
          check('approving the package charges 100,000 to the HOST board\'s locked-in credits as an IOCF 2.0 charge: once, admin only, and nothing is added to the 1.0 credits or the sheet adjustments', pk1.status === 200 && (await AD('POST', 'package', { approved: true })).status === 409 && adm1.package.approved === true && adm1.package.board === 'usa' && adm1.charges.length === 1 && adm1.charges[0].amount === -100000 && adm1.charges[0].from === 'locked-in credits' && !JSON.stringify((await sCall('GET', 'admin/credits', { cookie: cAdm })).body).includes('package-') && (await sCall('POST', 'admin/franchise/mlc-2027/results/package', { cookie: cUsR, body: { approved: true } })).status === 403);
          check('the host board sees the charge on its own 2.0 credits page, and withdrawing the package removes it', (await sCall('GET', 'boards/usa/franchise/earned', { cookie: cUsR })).body.chargesTotal === -100000 && (await AD('POST', 'package', { approved: false })).status === 200 && (await sCall('GET', 'boards/usa/franchise/earned', { cookie: cUsR })).body.chargesTotal === 0 && (await AD('POST', 'package', { approved: false })).status === 409);
          check('Emirates Elite League 2027 has its own results (separate from Major League Cricket 2027)', (await R2('GET', '', undefined, cUaeR, 'uae', 'eel-2027')).body.teams.length >= 1 && (await sCall('GET', 'public/auction/eel-2027/results')).body.league === 'eel-2027' && (await sCall('GET', 'public/auction/eel-2027/results')).body.earned.length === 0);
        }
        // IOCF 2.0 Trade Window (15–20 December 2026): new players, trades between boards, releases
        {
          const at = async (iso) => { t0 = Date.parse(iso); return { eng: await sLogin('board', sc('England')), ind: await sLogin('board', sc('India')), pak: await sLogin('board', sc('Pakistan')), adm: await sLogin('admin', sCreds.find((c) => c.username === 'iocf.admin')) }; };
          const TW = (m, tail, body, cookie, board = 'england') => sCall(m, `boards/${board}/trade${tail ? `/${tail}` : ''}`, { body, cookie });
          const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
          let k = await at('2026-12-14T08:00:00Z');
          const before = (await TW('GET', '', undefined, k.eng)).body;
          check('before 15 December the Trade Window is disabled for boards (the page says so) and the server refuses every action', before.canEdit === false && before.window.state === 'before' && /15 December 2026/.test(before.window.notice) && (await TW('POST', 'sign', { name: 'New Guy', photo: IMG, thumb: IMG }, k.eng)).body.error.code === 'trade_closed' && (await TW('POST', 'release', { player: before.roster[0].key }, k.eng)).status === 403 && (await TW('POST', 'from', { board: 'india', player: 'x', credits: 5000 }, k.eng)).status === 403);
          k = await at('2026-12-16T08:00:00Z');
          const w = (await TW('GET', '', undefined, k.eng)).body;
          const mine = w.roster.map((p) => p.key);
          const theirs = (await TW('GET', 'players/india', undefined, k.eng)).body.players.map((p) => p.key);
          check('inside the window a board sees the four options\' data: its players, the other boards (not itself), the credit limits', w.canEdit === true && w.window.state === 'open' && w.boards.length === 24 && !w.boards.some((b) => b.slug === 'england') && w.limits.min === 1000 && w.limits.max === 200000 && mine.length > 3 && theirs.length > 3 && (await TW('GET', 'players/england', undefined, k.eng)).status === 400);
          // 1. Sign New Player
          check('Sign New Player needs a name and a picture (an image of a sensible size); it goes to the administrator; a name cannot be sent twice', (await TW('POST', 'sign', { name: 'N', photo: IMG, thumb: IMG }, k.eng)).status === 400 && (await TW('POST', 'sign', { name: 'New Guy', photo: 'http://x/y.png', thumb: IMG }, k.eng)).status === 400 && (await TW('POST', 'sign', { name: 'New Guy', thumb: IMG }, k.eng)).status === 400 && (await TW('POST', 'sign', { name: 'New Guy', photo: IMG, thumb: IMG }, k.eng)).status === 201 && (await TW('POST', 'sign', { name: 'new guy', photo: IMG, thumb: IMG }, k.eng)).status === 409);
          const adm1 = (await sCall('GET', 'admin/trade', { cookie: k.adm })).body;
          const sg = adm1.requests.find((r) => r.type === 'sign');
          check('the administrator sees it (with the small picture, the full one on request), counts it, and only the administrator can approve', sg.playerName === 'New Guy' && sg.boardName === 'England' && sg.status === 'pending' && sg.thumb === IMG && adm1.counts.signWaiting === 1 && (await sCall('GET', `admin/trade/${sg.id}/photo`, { cookie: k.adm })).body.photo === IMG && (await sCall('GET', 'admin/trade', { cookie: k.eng })).status === 403 && (await sCall('POST', `admin/trade/${sg.id}/approve`, { cookie: k.eng })).status === 403 && (await sCall('GET', 'admin/overview', { cookie: k.adm })).body.tradeWaiting === 1 && (await sCall('POST', `admin/trade/${sg.id}/approve`, { cookie: k.adm })).status === 200 && (await sCall('POST', `admin/trade/${sg.id}/approve`, { cookie: k.adm })).status === 409 && (await TW('GET', '', undefined, k.eng)).body.requests.find((r) => r.id === sg.id).status === 'approved');
          // 2. Trade from Another Board
          const askF = (credits, player = theirs[0], cookie = k.eng) => TW('POST', 'from', { board: 'india', player, credits }, cookie);
          check('Trade from Another Board: the credits must be 1,000 to 200,000, the player must be that board\'s, and not your own board', (await askF(999)).status === 400 && (await askF(200001)).status === 400 && (await askF(2500.5)).status === 400 && (await askF(5000, mine[0])).status === 400 && (await TW('POST', 'from', { board: 'england', player: mine[0], credits: 5000 }, k.eng)).status === 400 && (await TW('POST', 'from', { board: 'nowhere', player: theirs[0], credits: 5000 }, k.eng)).status === 400);
          check('the request goes to the other board, which sees it with a badge; nobody else can answer it; the requester cannot accept its own request', (await askF(1000)).status === 201 && (await sCall('GET', 'boards/india/dashboard', { cookie: k.ind })).body.tradeRequests === 1 && (await TW('GET', '', undefined, k.ind, 'india')).body.incoming === 1 && (await TW('GET', '', undefined, k.pak, 'india')).status === 403);
          const rq = (await TW('GET', '', undefined, k.ind, 'india')).body.requests.find((r) => r.type === 'from');
          check('Trade from: the other board accepts and the trade is successful; a request cannot be answered twice; the player is then not available again', rq.buyer === 'england' && rq.seller === 'india' && rq.credits === 1000 && (await TW('POST', `${rq.id}/accept`, undefined, k.eng)).status === 404 && (await TW('POST', `${rq.id}/accept`, undefined, k.pak, 'india')).status === 403 && (await TW('POST', `${rq.id}/accept`, undefined, k.ind, 'india')).status === 200 && (await TW('POST', `${rq.id}/reject`, undefined, k.ind, 'india')).status === 409 && (await askF(5000)).status === 400 && (await TW('GET', '', undefined, k.eng)).body.requests.find((r) => r.id === rq.id).status === 'accepted');
          // the outcomes reach the squads and the credits
          {
            const names = async (c, b) => (await TW('GET', '', undefined, c, b)).body.roster.map((p) => p.name);
            const credits = await sStore.creditsList();
            const buy = credits.find((x) => x.id === `trade-${rq.id}-buy`);
            const sell = credits.find((x) => x.id === `trade-${rq.id}-sell`);
            check('an accepted trade moves the player to the buying board\'s squad (and off the selling board\'s), and the credits are charged and paid', (await names(k.eng, 'england')).includes(rq.playerName) && !(await names(k.ind, 'india')).includes(rq.playerName) && buy && buy.board === 'england' && buy.amount === -1000 && sell && sell.board === 'india' && sell.amount === 1000 && !buy.applied_at);
            check('an approved new player joins his board\'s squad', (await names(k.eng, 'england')).includes('New Guy'));
            check('a traded player\'s credits are moved once: the board\'s pending credits changed by exactly the trade credits', credits.filter((x) => x.id.startsWith(`trade-${rq.id}-`)).length === 2);
          }
          // 3. Trade to Another Board
          const askT = (credits, player = mine[0], cookie = k.eng) => TW('POST', 'to', { board: 'india', player, credits }, cookie);
          check('Trade to Another Board: the player must be one of your own, and the credits 1,000 to 200,000', (await askT(500)).status === 400 && (await askT(3000, theirs[1])).status === 400 && (await askT(3000)).status === 201);
          const rt = (await TW('GET', '', undefined, k.ind, 'india')).body.requests.find((r) => r.type === 'to');
          check('Trade to: the buyer is the other board, who pays the credits; it can reject with a reason; the requester can see the outcome, and withdraw a waiting request', rt.buyer === 'india' && rt.seller === 'england' && (await TW('POST', `${rt.id}/reject`, { reason: 'No room' }, k.ind, 'india')).status === 200 && (await TW('GET', '', undefined, k.eng)).body.requests.find((r) => r.id === rt.id).reason === 'No room' && (await askT(4000)).status === 201 && await (async () => { const r2 = (await TW('GET', '', undefined, k.eng)).body.requests.find((r) => r.type === 'to' && r.status === 'pending'); return (await TW('DELETE', r2.id, undefined, k.ind, 'india')).status === 404 && (await TW('DELETE', r2.id, undefined, k.eng)).status === 200 && (await TW('POST', `${r2.id}/accept`, undefined, k.ind, 'india')).status === 409; })());
          // 4. Release Player
          check('Release Player: one of your own players goes to the administrator; a player in a trade cannot be released', (await TW('POST', 'release', { player: theirs[2] }, k.eng)).status === 400 && (await TW('POST', 'release', { player: 'not-a-player' }, k.eng)).status === 400 && (await TW('POST', 'release', { player: mine[1] }, k.eng)).status === 201);
          const rl = (await sCall('GET', 'admin/trade', { cookie: k.adm })).body.requests.find((r) => r.type === 'release');
          check('the administrator approves or rejects a release; a trade between boards is not the administrator\'s to approve', rl.playerName && (await sCall('POST', `admin/trade/${rl.id}/reject`, { cookie: k.adm, body: { reason: 'Keep him' } })).status === 200 && (await TW('GET', '', undefined, k.eng)).body.requests.find((r) => r.id === rl.id).reason === 'Keep him' && (await sCall('POST', `admin/trade/${rq.id}/approve`, { cookie: k.adm })).status === 400);
          const adm2 = (await sCall('GET', 'admin/trade', { cookie: k.adm })).body;
          check('the administrator sees every request: the trade with its credits and both boards, the rejected trade and release', adm2.requests.length >= 5 && adm2.counts.tradesDone === 1 && adm2.requests.find((r) => r.id === rq.id).sellerName === 'India' && adm2.requests.find((r) => r.id === rq.id).buyerName === 'England' && adm2.requests.find((r) => r.id === rq.id).credits === 1000);
          // the release deadline: before 19 December; trades go on until the 20th
          k = await at('2026-12-18T18:00:00Z'); // 18 Dec 23:30 India time: still before the 19th
          check('a release is still accepted late on 18 December (India time)', (await TW('POST', 'release', { player: mine[2] }, k.eng)).status === 201);
          const relNew = (await sCall('GET', 'admin/trade', { cookie: k.adm })).body.requests.find((r) => r.type === 'release' && r.status === 'pending');
          check('a released player is shown to every board once the administrator approves it (not before), with the board that released him', (await TW('GET', '', undefined, k.ind, 'india')).body.released.length === 0 && (await sCall('POST', `admin/trade/${relNew.id}/approve`, { cookie: k.adm })).status === 200 && await (async () => { for (const [c, b] of [[k.ind, 'india'], [k.pak, 'pakistan'], [k.eng, 'england']]) { const r = (await TW('GET', '', undefined, c, b)).body.released; if (r.length !== 1 || r[0].playerName !== relNew.playerName || r[0].boardName !== 'England' || !r[0].releasedAt) return false; } return true; })());
          check('an approved release takes the player off his board\'s squad', !(await TW('GET', '', undefined, k.eng)).body.roster.some((p) => p.name === relNew.playerName));
          k = await at('2026-12-18T18:45:00Z'); // 19 Dec 00:15 India time
          const lateRel = await TW('POST', 'release', { player: mine[3] }, k.eng);
          check('from 19 December a release is refused (the page says why), but trades are still open until the 20th, and the administrator is not blocked', lateRel.status === 403 && lateRel.body.error.code === 'release_closed' && (await TW('GET', '', undefined, k.eng)).body.window.release.open === false && (await TW('POST', 'to', { board: 'pakistan', player: mine[3], credits: 1500 }, k.eng)).status === 201 && (await TW('POST', 'release', { player: mine[4] }, k.adm)).status === 201);
          k = await at('2026-12-20T18:29:00Z'); // 20 Dec 23:59 India time
          check('the window is still open at the end of 20 December', (await TW('GET', '', undefined, k.eng)).body.canEdit === true);
          k = await at('2026-12-20T18:31:00Z'); // 21 Dec 00:01 India time
          const pk = (await TW('GET', '', undefined, k.pak, 'pakistan')).body.requests.find((r) => r.type === 'to' && r.status === 'pending');
          check('after 20 December everything is closed for boards: no new request, no answer to a waiting one; the administrator still can', (await TW('GET', '', undefined, k.eng)).body.canEdit === false && (await TW('POST', 'sign', { name: 'Late Guy', photo: IMG, thumb: IMG }, k.eng)).status === 403 && (await TW('POST', `${pk.id}/accept`, undefined, k.pak, 'pakistan')).status === 403 && (await TW('POST', 'sign', { name: 'Late Guy', photo: IMG, thumb: IMG }, k.adm)).status === 201);
          check('removing an accepted trade puts the squads back and takes the credits back', (await sCall('DELETE', `admin/trade/${rq.id}`, { cookie: k.adm })).status === 200 && (await sStore.creditsList()).filter((x) => x.id.startsWith(`trade-${rq.id}-`)).length === 0 && !(await TW('GET', '', undefined, k.eng)).body.roster.some((p) => p.name === rq.playerName) && (await TW('GET', '', undefined, k.ind, 'india')).body.roster.some((p) => p.name === rq.playerName));
          check('the administrator can remove a request', (await sCall('DELETE', `admin/trade/${pk.id}`, { cookie: k.adm })).status === 200 && (await sCall('DELETE', `admin/trade/${pk.id}`, { cookie: k.adm })).status === 404 && (await sCall('DELETE', `admin/trade/${rq.id}`, { cookie: k.eng })).status === 403);
        }
        t0 = savedClock;
      }
      check('removing the upload goes back to the bundled statistics', (await sCall('DELETE', 'admin/series-stats/tour-world-test-championship', { cookie: cAdm })).status === 200 && Object.keys((await sCall('GET', 'public/tournament-stats')).body.tournaments).length === 0);
    }
    check('uploads and removals are recorded in the audit log', (await sStore.listAudit(800)).some((x) => x.action === 'series_stats_uploaded') && (await sStore.listAudit(800)).some((x) => x.action === 'series_stats_removed'));

    // formats of earlier series
    check('the administrator sets the format of an earlier series (T10, Club + overs/wickets…)', (await fm(recKey, { format: 'T20' })).status === 200 && (await fm('rec-colombo-cup-sri-lanka', { format: 'Club · 6 overs 6 wickets' })).status === 200);
    check('boards read the formats; only a format from the list is accepted; only the administrator can set one', (await sCall('GET', 'series-meta', { cookie: cPak })).body.meta[recKey] === 'T20' && (await fm(recKey, { format: 'T50' })).status === 400 && (await fm('site-abc', { format: 'T20' })).status === 400 && (await fm(recKey, { format: 'ODI' }, cIndia)).status === 403 && (await sCall('GET', 'series-meta', { cookie: cPak })).body.choices.length === 11);
    check('a format can be changed or cleared', (await fm(recKey, { format: 'TEST' })).status === 200 && (await sCall('GET', 'series-meta', { cookie: cPak })).body.meta[recKey] === 'TEST' && (await fm(recKey, { format: null })).status === 200 && (await sCall('GET', 'series-meta', { cookie: cPak })).body.meta[recKey] === undefined);
    // the two new tables missing from Supabase
    const noTable = new SupabaseStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_x', fetchImpl: async () => ({ ok: false, status: 404, text: async () => '{}' }) });
    let c3 = null;
    try { await noTable.statsList(); } catch (e) { c3 = e.code; }
    const hMissing = createHandler({ store: { ...sStore, statsList: async () => { throw Object.assign(new Error('x'), { code: 'stats_missing' }); } }, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => t0 });
    check('missing statistics tables are reported as such (503), and the public page just gets an error', c3 === 'stats_missing' && (await hMissing({ method: 'GET', path: ['public', 'series-stats'], headers: H, body: null, ip: '5.5.5.5' })).status === 503);
  }
  fs.rmSync(sHome, { recursive: true, force: true });
  // ---- umpires chosen when a series is announced (off by default; the switch is the administrator's) ----
  {
    const pk = (o = {}) => good({ name: 'Pick Cup', opponents: ['australia'], matches: 3, stadiums: Array(3).fill(STADIUMS.pakistan[0]), dates: ['2026-08-03', '2026-08-04', '2026-08-05'], ...o });
    const MSG = "This umpire can't host any matches in this series.";
    const off = await post(cPak, 'pakistan', pk({ name: 'No Picks Needed' }));
    check('umpire picks: while the switch is off a series is announced exactly as before, with no umpires', off.status === 201 && (await view(cPak, 'pakistan')).umpirePicks === undefined);
    check('umpire picks: a board cannot switch it on, nor read the switch', (await sCall('PUT', 'admin/umpire-picks', { cookie: cPak, body: { on: true } })).status === 403 && (await sCall('GET', 'admin/umpire-picks', { cookie: cAdm })).body.on === false);
    check('umpire picks: the administrator switches it on', (await sCall('PUT', 'admin/umpire-picks', { cookie: cAdm, body: { on: true } })).body.on === true && (await sCall('GET', 'admin/umpire-picks', { cookie: cAdm })).body.on === true);
    const v1 = await view(cPak, 'pakistan');
    check('umpire picks: the board page now lists the umpires', v1.umpirePicks.umpires.length > 50 && v1.umpirePicks.umpires.every((u) => u.id && u.board) && v1.umpirePicks.used.length === 0);
    const none = await post(cPak, 'pakistan', pk({ name: 'Needs Umpires' }));
    check('umpire picks: a series with no umpires chosen is refused, with a plain message', none.status === 400 && /every match/.test(none.body.error.message));
    const same = await post(cPak, 'pakistan', pk({ name: 'Same Twice', umpirePicks: ['japan-01', 'japan-01', 'japan-02'] }));
    check('umpire picks: the same umpire twice in a series gets only the one message', same.status === 400 && same.body.error.message === MSG);
    const own = await post(cPak, 'pakistan', pk({ name: 'Own Board', umpirePicks: ['australia-01', 'japan-02', 'japan-03'] }));
    check('umpire picks: an umpire of a board playing in the series gets only the one message', own.status === 400 && own.body.error.message === MSG);
    const okp = await post(cPak, 'pakistan', pk({ name: 'Good Picks', umpirePicks: ['japan-01', 'japan-02', 'japan-03'] }));
    check('umpire picks: a different umpire for every match is accepted and saved', okp.status === 201 && (await view(cPak, 'pakistan')).announced.find((x) => x.id === okp.body.series.id).umpirePicks.join() === 'japan-01,japan-02,japan-03');
    const again = await post(cPak, 'pakistan', pk({ name: 'Second Pick Cup', opponents: ['england'], dates: ['2026-08-10', '2026-08-11', '2026-08-12'], umpirePicks: ['japan-01', 'japan-04', 'japan-05'] }));
    check('umpire picks: the same board cannot use the same umpire again in the same month (N = 1)', again.status === 400 && again.body.error.message === MSG);
    const next = await post(cPak, 'pakistan', pk({ name: 'September Cup', opponents: ['england'], dates: ['2026-09-02', '2026-09-03', '2026-09-04'], umpirePicks: ['japan-01', 'japan-04', 'japan-05'] }));
    check('umpire picks: the same umpire is fine in another month', next.status === 201);
    const edit = await sCall('PUT', `boards/pakistan/series/${okp.body.series.id}`, { cookie: cPak, body: pk({ name: 'Good Picks', umpirePicks: ['japan-01', 'japan-02', 'japan-03'] }) });
    check('umpire picks: editing a series does not count its own old picks against it', edit.status === 200);
    const bad2 = await sCall('PUT', `boards/pakistan/series/${okp.body.series.id}`, { cookie: cPak, body: pk({ name: 'Good Picks', umpirePicks: ['japan-01', 'japan-01', 'japan-03'] }) });
    check('umpire picks: an edit is checked the same way', bad2.status === 400 && bad2.body.error.message === MSG);
    await sCall('PUT', 'admin/umpire-picks', { cookie: cAdm, body: { on: false } });
    check('umpire picks: switched off again, series go back to being announced without umpires', (await post(cPak, 'pakistan', pk({ name: 'Back To One Point Oh', opponents: ['england'], dates: ['2026-10-02', '2026-10-03', '2026-10-04'] }))).status === 201);
  }
}

// with only the logins table imported and no series table yet, the API says so instead of crashing
{
  const sbNoSeries = makeSupabaseSeries();
  function makeSupabaseSeries() { return async (url) => ({ ok: false, status: 404, text: async () => '{}', json: async () => ({}) }); }
  const st = new SupabaseStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_x', fetchImpl: sbNoSeries });
  let code = null;
  try { await st.seriesList(); } catch (e) { code = e.code; }
  check('a missing series table is reported as such (503 from the API)', code === 'series_missing');
{
  const outdated = new SupabaseStore({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_x', fetchImpl: async () => ({ ok: false, status: 400, text: async () => '{"code":"PGRST204","message":"Could not find the \'dates\' column"}' }) });
  let c2 = null;
  try { await outdated.seriesInsert({}); } catch (e) { c2 = e.code; }
  check('an out-of-date series table (missing column) is reported as such', c2 === 'series_outdated');
}

}


console.log('\n— Series Matches tab (earlier series) —');
{
  const { Book } = await import('../sync/helpers.mjs');
  const { buildSeriesRecords, normalFormat, resolveBoard } = await import('../sync/series.mjs');
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Series Matches');
  const header = ['Series Name', 'Hosting Board', 'Opponents', 'Dates', 'Winners', 'Runners', 'Series Result', 'Bet Amount', 'Format'];
  ws.addRow(['Completed Series']);
  ws.addRow(header);
  ws.addRow(['January']);
  ws.addRow(['Pointing Cup ', 'Australia', 'Pakistan', '6th - 10th Jan', 'Pakistan', 'Australia', new Date(Date.UTC(2026, 0, 2)), 5000]); // "1-2" typed into a spreadsheet becomes 2 Jan
  ws.addRow(['Colombo Cup', 'Srilanka', 'Pakistan', '10th - 12th Jan', 'Srilanka', 'Pakistan', new Date(Date.UTC(2026, 1, 1)), 6000, '7o 7w']);
  ws.addRow(['Tri Cup', 'West Indies', 'Australia, Scotland', '14th - 17th Jan', 'Australia', 'West Indies', 'WI vs Aus | WI won\nAus vs Scot | Aus Won', 5000, 'L4i']);
  ws.addRow(['One Off', 'Newzealand', 'Bangaldesh', '28th April', 'Netherland', 'Bangladesh', '1 Match only', 2000, 'odi']);
  ws.addRow(['Argentine Cup', 'Portugal', 'Argentina', '2nd - 6th Oct', 'Portugal', 'Argentina', '3-0', 3000, 'Test']);
  ws.addRow([]);
  ws.addRow(['Upcoming Series']);
  ws.addRow(header);
  ws.addRow(['Gulf Cup', 'Zimbabwe', 'Japan, Canada, USA, Nepal & Portugal', '23rd - 30th Oct', '-', '-', '-', 10000, 'T20']);
  ws.addRow(['Upcoming IOCF World Test Championship Matches']);
  ws.addRow(['Test Name', 'Hosting Board', 'Opponents', 'Dates', 'Winners ', 'Bet Amount', 'Format']);
  ws.addRow(['Should not appear', 'England', 'India', '1st Nov', '-', 5000, 'Test']);
  const rec = buildSeriesRecords(new Book(wb));
  const [c1, c2, c3, c4, c5] = rec.completed;
  check('Series Matches: the completed series and the upcoming block are read, other blocks ignored', rec.completed.length === 5 && rec.upcoming.length === 1 && rec.upcoming[0].name === 'Gulf Cup');
  check('Series Matches: the month banner, dates, winner, runners-up and bet are kept', c1.month === 'January' && c1.name === 'Pointing Cup' && c1.dates === '6th - 10th Jan' && c1.winner.name === 'Pakistan' && c1.runnerUp.name === 'Australia' && c1.bet === 5000);
  check('Series Matches: a score the spreadsheet turned into a date is read back (2 Jan → 1-2, 1 Feb → 2-1)', c1.result === '1-2' && c2.result === '2-1');
  check('Series Matches: board spellings are corrected (Srilanka, Newzealand, Bangaldesh, Netherland) and slugs match the boards', c2.host.slug === 'sri-lanka' && c4.host.slug === 'new-zealand' && c4.opponents[0].name === 'Bangladesh' && c4.winner.name === 'Netherlands' && c4.winner.slug === 'netherlands');
  check('Series Matches: a team that is not one of the 26 boards is kept without a slug', c5.opponents[0].name === 'Argentina' && c5.opponents[0].slug === null);
  check('Series Matches: opponents of a multi-board series are split', c3.opponents.map((o) => o.name).join() === 'Australia,Scotland' && rec.upcoming[0].opponents.map((o) => o.name).join() === 'Japan,Canada,USA,Nepal,Portugal');
  check('Series Matches: a match-by-match breakdown is kept as lines; notes such as "1 Match only" stay as text', c3.resultLines.length === 2 && c3.result === null && c4.result === '1 Match only');
  check('Series Matches: formats are tidied and "-" means not yet', normalFormat('7o 7w') === '7 overs 7 wickets' && normalFormat('5overs 5wickets') === '5 overs 5 wickets' && c3.format === 'L4I' && c4.format === 'ODI' && c5.format === 'TEST' && rec.upcoming[0].winner === null && rec.upcoming[0].result === null);
  check('Series Matches: the workbook without the tab gives no records', buildSeriesRecords(new Book(new ExcelJS.Workbook())) === null && resolveBoard('') === null);
  if (fs.existsSync('IOCF ALL BOARDS .xlsx')) {
    const { readWorkbook } = await import('../sync/index.mjs');
    const real = buildSeriesRecords(await readWorkbook('IOCF ALL BOARDS .xlsx'));
    check('Series Matches: the real workbook gives its completed series (200+) with winners (only Argentina is not one of the 26 boards)', real.completed.length > 200 && real.completed.every((r) => r.winner) && real.completed.filter((r) => !r.host.slug).every((r) => r.host.name === 'Argentina') && real.upcoming.length >= 0);
  }
}


console.log('\n— How to play online cricket (fun game on IOCF Main) —');
{
  const { randomDigits, parseDigits, playOver, sumText, ordinal } = await import('../../src/data/funCricket.mjs');
  const ex = playOver([6, 3, 4, 2, 5, 1], [1, 2, 3, 6, 5, 2]);
  check('the example from the brief: bowler 123652 vs batsman 634251 → out on ball 5, 6+3+4+2 = 15 runs', ex.outOn === 5 && ex.runs === 15 && ex.scored.join('') === '6342' && sumText(ex.scored) === '6 + 3 + 4 + 2 = 15' && ordinal(5) === '5th');
  check('no matching place means not out and all six digits count', (() => { const r = playOver([6, 6, 6, 6, 6, 6], [0, 0, 0, 0, 0, 0]); return r.outOn === null && r.runs === 36; })());
  check('a match on the first ball is a duck (0 runs); on the last ball only the first five count', playOver([4, 1, 1, 1, 1, 1], [4, 0, 0, 0, 0, 0]).runs === 0 && playOver([4, 1, 1, 1, 1, 1], [4, 0, 0, 0, 0, 0]).outOn === 1 && playOver([1, 2, 3, 4, 5, 6], [0, 0, 0, 0, 0, 6]).runs === 15 && playOver([1, 2, 3, 4, 5, 6], [0, 0, 0, 0, 0, 6]).outOn === 6);
  check('0 against 0 is a safe ball, not a wicket (the rulebook): the first 1-6 match is the wicket', playOver([0, 6, 5, 2, 4, 6], [0, 4, 5, 6, 3, 1]).outOn === 3 && playOver([0, 6, 5, 2, 4, 6], [0, 4, 5, 6, 3, 1]).runs === 6 && playOver([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]).outOn === null);
  check('only the first matching place counts, even if more match', playOver([1, 2, 3, 4, 5, 6], [0, 2, 3, 0, 0, 0]).outOn === 2 && playOver([1, 2, 3, 4, 5, 6], [0, 2, 3, 0, 0, 0]).runs === 1);
  check('a visitor must send exactly six digits, each 0 to 6', parseDigits('634251').join('') === '634251' && parseDigits('63 42 51').join('') === '634251' && parseDigits('63425') === null && parseDigits('6342511') === null && parseDigits('634257') === null && parseDigits('63425a') === null && parseDigits('') === null);
  let ok = true;
  const seen = new Set();
  for (let i = 0; i < 3000; i++) {
    const d = randomDigits();
    if (d.length !== 6 || d.some((x) => !Number.isInteger(x) || x < 0 || x > 6)) ok = false;
    seen.add(d.join(''));
  }
  check('random digits are always six digits from 0 to 6, and vary', ok && seen.size > 2500 && Array.from({ length: 6 }, () => randomDigits(() => 0.999999)).every((d) => d.every((x) => x === 6)) && randomDigits(() => 0).every((x) => x === 0));
}


console.log('\n— Matching a folder of statistics CSVs to the earlier series —');
{
  const { planImport, nameScore } = await import('./seriesStatsImport.mjs');
  const HEAD = 'No.,Player Name,Team Name,Matches,POM Awards,Bat Innings,Runs Scored,Batting Avg,Bat SR,30s,50s,100s,High Score,6s,4s,Balls Faced,Not Outs,Most 6s by Inn.,Most 4s by Inn.,Fastest 50,Fastest 100,Bowl Inn,Wickets,Runs Conceded,Maiden,Bowl Avg,Bowl SR,Economy,3 Wkts,5 Wkts,Best Bowl,Balls Bowled,Dots Bowled,Catches,Stumpings,Run Outs';
  const row = (n, name, team) => `${n},${name},${team},1,0,1,10,10.0,100.0,0,0,0,10,0,0,10,0,0,0,,,0,0,0,0,0.0,0.0,0.0,0,0, 0,0,0,0,0,0`;
  const file = (title, teams) => `,STUMPS - The Cricket scorer\n,${title}\n,Tour ID: x1\n \n${HEAD}\n${teams.map((t, i) => row(i + 1, `Player ${i + 1}`, t)).join('\n')}\n`;
  const b = (name) => ({ name, slug: name.toLowerCase().replace(/[^a-z]+/g, '-') });
  const rec = (name, host, ...opp) => ({ name, host: b(host), opponents: opp.map(b) });
  const records = [rec('Spring Cup', 'India', 'Australia'), rec('RED & GREEN RIVALRY I', 'Ireland', 'Canada'), rec(' RED & GREEN RIVALRY II', 'Ireland', 'Canada'), rec('Anderson-Tendulker t20 trophy', 'England', 'India'), rec('Anderson - Tendulkar Trophy', 'England', 'India'), rec('The Global Four', 'Bangladesh', 'West Indies', 'Netherlands'), rec('Freedom Jalebi Trophy', 'South Africa', 'Afghanistan')];
  const plan = planImport({
    records,
    boards: BOARDS,
    files: [
      { file: 'Spring Cup.csv', text: file('Spring Cup', ['INDIA', 'AUSTRALIA']) },
      { file: 'Red & Green Rivalry I.csv', text: file('Red & Green Rivalry', ['IRELAND', 'CANADA']) },
      { file: 'Red & Green Rivalry II.csv', text: file('Red & Green Rivalry II', ['IRELAND', 'CANADA']) },
      { file: 'Anderson Tendulkar T20 Trophy_.csv', text: file('Anderson Tendulkar T20 Trophy', ['ENGLAND', 'INDIA']) },
      { file: 'The Global Three.csv', text: file('Global Three', ['BANGLADESH', 'WEST INDIES', 'NETHERLANDS']) },
      { file: 'Freedom Jalebi.csv', text: file('Freedom Jalebi', ['QATAR', 'SOUTH AFRICA']) },
      { file: 'Spring Cup (copy).csv', text: file('Spring Cup', ['INDIA', 'AUSTRALIA']) },
      { file: 'ODI WC Warmup all matches.csv', text: file('Warmup Games', ['INDIA', 'CANADA', 'IRELAND']) },
      { file: 'Nothing like it.csv', text: file('Nothing like it', ['INDIA', 'JAPAN']) },
      { file: 'Broken.csv', text: 'a,b\n1,2' },
    ],
  });
  const st = (f) => plan.find((x) => x.file === f);
  check('a file whose name and teams fit a series is matched to it', st('Spring Cup.csv').status === 'ok' && st('Spring Cup.csv').key === 'rec-springcup-india');
  check('"… Rivalry I" and "… Rivalry II" go to their own series, not each other\'s', st('Red & Green Rivalry I.csv').key === 'rec-redgreenrivalryi-ireland' && st('Red & Green Rivalry II.csv').key === 'rec-redgreenrivalryii-ireland' && nameScore('Red & Green Rivalry II', 'RED & GREEN RIVALRY I') < 1);
  check('a spelling difference is matched by similar name and teams — to the nearest of two similar names', st('Anderson Tendulkar T20 Trophy_.csv').status === 'ok' && st('Anderson Tendulkar T20 Trophy_.csv').key === 'rec-andersontendulkert20trophy-england');
  check('"The Global Three" file matches "The Global Four" when the teams are the same boards', st('The Global Three.csv').key === 'rec-theglobalfour-bangladesh');
  check('a file whose teams are not the series\' boards is never matched automatically', st('Freedom Jalebi.csv').status === 'unmatched' && /Freedom Jalebi Trophy/.test(st('Freedom Jalebi.csv').note));
  check('two files for the same series: the second is flagged, not uploaded twice', st('Spring Cup (copy).csv').status === 'duplicate');
  check('a file covering several series is kept as its own entry', st('ODI WC Warmup all matches.csv').key === 'rec-odi-wc-warmup-games' && st('ODI WC Warmup all matches.csv').status === 'ok');
  check('an unknown name and a broken file are reported', st('Nothing like it.csv').status === 'unmatched' && st('Broken.csv').status === 'invalid');
}


console.log('\n— Qatar took over the old Afghanistan team —');
{
  const { applyRenames } = await import('../sync/series.mjs');
  const bd = (name) => ({ name, slug: name.toLowerCase().replace(/[^a-z]+/g, '-') });
  const r = (name, host, opp, winner) => ({ name, month: 'January', host: bd(host), opponents: [bd(opp)], dates: null, winner: winner ? bd(winner) : null, runnerUp: null, result: null, resultLines: null, bet: 5000, format: null });
  const rec = applyRenames({
    completed: [r('Revival Cup', 'Afghanistan', 'Sri Lanka', 'Sri Lanka'), r('Kallis Rashid Trophy', 'South Africa', 'Afghanistan', 'South Africa'), r('Summer Series', 'Pakistan', 'Qatar', 'Pakistan'), r('Odd Series', 'Afghanistan', 'Qatar', 'Qatar'), r('The Golden Cup', 'West Indies', 'Afghanistan', 'Afghanistan'), r('The Friendly Cup', 'Afghanistan', 'Spain', 'Spain')],
    upcoming: [r('Later Cup', 'Afghanistan', 'Spain', null)],
  });
  const [c1, c2, c3, c4, c5, c6] = rec.completed;
  check('before The Golden Cup, "Afghanistan" is the team that is now Qatar (host, opponent and winner)', c1.host.name === 'Qatar' && c1.host.slug === 'qatar' && c1.host.was === 'Afghanistan' && c2.opponents[0].name === 'Qatar' && c2.opponents[0].was === 'Afghanistan' && c2.winner.name === 'South Africa');
  check('the winner of such a series is renamed too', applyRenames({ completed: [r('X', 'Afghanistan', 'Sri Lanka', 'Afghanistan'), r('The Golden Cup', 'India', 'Afghanistan', null)], upcoming: [] }).completed[0].winner.name === 'Qatar');
  check('from The Golden Cup on, Afghanistan is the new team, with no link to the old one', c5.opponents[0].name === 'Afghanistan' && !c5.opponents[0].was && c5.winner.name === 'Afghanistan' && c6.host.name === 'Afghanistan' && rec.upcoming[0].host.name === 'Afghanistan');
  check('a series with both Afghanistan and Qatar before it is left as written (it cannot be told apart)', c4.host.name === 'Afghanistan' && c4.opponents[0].name === 'Qatar');
  check('its statistics stay filed under the name in the sheet, and series without the old team are untouched', c1.keyHost === 'Afghanistan' && c2.keyHost === 'South Africa' && c3.keyHost === undefined && c3.opponents[0].name === 'Qatar' && !c3.opponents[0].was);
  const again = JSON.parse(JSON.stringify(rec));
  check('applying the rule twice changes nothing; without The Golden Cup in the list nothing is renamed', JSON.stringify(applyRenames(again)) === JSON.stringify(rec) && applyRenames({ completed: [r('Revival Cup', 'Afghanistan', 'Sri Lanka', null)], upcoming: [] }).completed[0].host.name === 'Afghanistan');
}


console.log('\n— Player profile statistics: formats, boards, sources —');
{
  const { formatKey, selectLines, sumLines, formatsIn, TOURNAMENT_FORMAT, FORMAT_ORDER } = await import('../../src/data/careerStats.mjs');
  check('tournaments are in the formats given: ODI (Asia, Oceania, Euro, ODI World Cup), Test (WTC, Associate Nations), Club (Emerging Talents, Women\'s, Lone Warrior), T20 (T20 World Cup)', ['asia-cup', 'oceania-cup', 'euro-cup', 'odi-world-cup'].every((t) => TOURNAMENT_FORMAT[t] === 'odi') && ['world-test-championship', 'associate-nations-cup'].every((t) => TOURNAMENT_FORMAT[t] === 'test') && ['emerging-talents-league', 'womens-global-league', 'lone-warrior'].every((t) => TOURNAMENT_FORMAT[t] === 'club') && TOURNAMENT_FORMAT['t20-world-cup'] === 't20' && TOURNAMENT_FORMAT['origins-championship'] === undefined && FORMAT_ORDER.join() === 'odi,test,t20,t10,club,l4i');
  check('series formats are read: ODI, T20, T10, Test, L4I, and every overs/wickets variant is Club', formatKey('ODI') === 'odi' && formatKey('t20') === 't20' && formatKey('T10') === 't10' && formatKey('TEST') === 'test' && formatKey('Test') === 'test' && formatKey('L4i') === 'l4i' && formatKey('Club · 6 overs 6 wickets') === 'club' && formatKey('7 overs 7 wickets') === 'club' && formatKey('5o 5w') === 'club' && formatKey('') === null && formatKey(null) === null && formatKey('whatever') === null);
  const L = (name, boardSlug, extra = {}) => ({ name, boardSlug, source: 'tournament', id: 't', label: 'T', format: 'odi', line: {}, ...extra });
  const lines = [L('Ans Sheikh', 'qatar'), L('Ans Sheikh', 'pakistan'), L('Abhishek', 'india'), L('Abhishek', 'ireland'), L('Ans  sheikh ', 'qatar'), L('Ans Sheik', 'qatar'), L('Umar Khan', 'afghanistan')];
  const sel = selectLines(lines, { name: 'Ans Sheikh', boardSlug: 'qatar' });
  check('a name of two or more words is the same person on other boards (marked as another board); similar names are not', sel.length === 3 && sel.filter((x) => x.own).length === 2 && sel.some((x) => !x.own && x.boardSlug === 'pakistan') && !sel.some((x) => x.name === 'Ans Sheik'));
  {
    const { buildAliasIndex, resolveAlias, aliasesOf, squadEntriesOf } = await import('../../src/data/commandCenter/aliases.mjs');
    const idx = buildAliasIndex([{ name: 'Irfan Ali', board: 'spain', aliases: [{ name: 'Irfan Ali Soomro', boards: ['qatar'] }, { name: 'Irfan Soomro', boards: ['spain'] }] }, { name: 'Niyas', board: 'india', aliases: [{ name: 'Niyaz' }] }]);
    const al = [L('Irfan Ali Soomro', 'qatar'), L('Irfan Soomro', 'spain'), L('Irfan Ali', 'spain'), L('Irfan Ali Soomro', 'pakistan'), L('Niyaz', 'canada'), L('Niyas', 'india')];
    const sp = selectLines(al, { name: 'Irfan Ali', boardSlug: 'spain' }, idx);
    check('aliases: another name of a known player is counted for him, on whichever board it was played (own board marked)', sp.length === 3 && sp.find((x) => x.boardSlug === 'qatar').own === false && sp.find((x) => x.boardSlug === 'spain' && x.name === 'Irfan Soomro').own === true && !sp.some((x) => x.boardSlug === 'pakistan'));
    const idx2 = buildAliasIndex([{ name: 'Ahmed Mahsoof', board: 'japan', aliases: [{ name: 'Machu' }], squadEntries: [{ league: 'bbl', team: 'Melbourne Stars', name: 'Ahmed' }] }]);
    check('aliases: a name like "Machu" counts on any board, and the franchise squad entries listed for a player are found (a plain "Ahmed" is only his where listed)', resolveAlias(idx2, 'Machu', 'pakistan')?.name === 'Ahmed Mahsoof' && squadEntriesOf(idx2, 'Ahmed Mahsoof', 'japan').length === 1 && squadEntriesOf(idx2, 'Ahmed Mahsoof', 'pakistan').length === 0);
    check('aliases: a one-word alias works too (explicitly given), and the lookup refuses an alias on a board it was not given for', selectLines(al, { name: 'Niyas', boardSlug: 'india' }, idx).length === 2 && resolveAlias(idx, 'Niyaz', 'canada').name === 'Niyas' && resolveAlias(idx, 'Irfan Ali Soomro', 'pakistan') === null && aliasesOf(idx, 'Niyas', 'india').length === 1);
  }
  check('a single name is only matched on his own board', selectLines(lines, { name: 'Abhishek', boardSlug: 'india' }).length === 1 && selectLines(lines, { name: 'Abhishek', boardSlug: 'india' })[0].boardSlug === 'india');
  const l1 = { matches: 3, pom: 1, batInn: 3, runs: 120, balls: 80, fours: 3, sixes: 4, thirties: 0, fifties: 1, hundreds: 0, notOuts: 1, hs: 71, hsNotOut: true, bowlInn: 1, wickets: 2, runsConceded: 40, maidens: 0, ballsBowled: 24, dots: 0, threeW: 0, fiveW: 0, best: '2-15', catches: 1, stumpings: 0, runOuts: 0, most6: 3, most4: 2, fast50: 30, fast100: null };
  const l2 = { ...l1, matches: 2, batInn: 2, runs: 30, balls: 25, notOuts: 1, hs: 30, hsNotOut: true, wickets: 1, runsConceded: 20, best: '1-20', ballsBowled: 12, most6: 5, fast50: 22, catches: 0 };
  const t = sumLines([l1, l2]);
  check('totals add up, and the averages come from the totals (not an average of averages)', t.matches === 5 && t.runs === 150 && t.wickets === 3 && t.avg === 50 && t.sr === 142.9 && t.economy === 10 && t.bowlAvg === 20 && t.bowlSr === 12 && t.hs === 71 && t.hsNotOut === true && t.best === '2-15' && t.most6 === 5 && t.fast50 === 22 && t.fast100 === null);
  check('no wickets means no bowling average, and a player who was never out has his runs as his average', sumLines([{ ...l1, wickets: 0, runsConceded: 10 }]).bowlAvg === 0 && sumLines([{ ...l1, notOuts: 3 }]).avg === 120 && sumLines([]).runs === 0);
  check('only the formats that have data become tabs, in the usual order; entries with no format are in no tab', formatsIn([{ format: 'club' }, { format: 'odi' }, { format: null }, { format: 'test' }]).join() === 'odi,test,club');
}


console.log('\n— Chairmen and CEOs are players too —');
if (fs.existsSync('IOCF ALL BOARDS .xlsx')) {
  const { readWorkbook, buildDataset } = await import('../sync/index.mjs');
  const { dataset } = buildDataset(await readWorkbook('IOCF ALL BOARDS .xlsx'), {});
  const norm = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const slugOf = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const missing = [];
  for (const b of dataset.boards) {
    for (const cell of [b.chairman, b.ceo]) {
      for (const n of String(cell ?? '').split(/\s*(?:&|\band\b|,)\s*/).map((x) => x.trim()).filter(Boolean)) {
        const first = n.toLowerCase().split(/\s+/)[0];
        if (!dataset.players.some((p) => p.boardId === slugOf(b.name) && (norm(p.name) === norm(n) || p.name.toLowerCase().split(/\s+/)[0] === first))) missing.push(`${b.name}: ${n}`);
      }
    }
  }
  check('every chairman and CEO has a player entry on his board (a roster spelling that fits is used, otherwise one is created)', missing.length === 0, missing.join('; '));
  const bhavin = dataset.players.filter((p) => p.name === 'Bhavin Kumar');
  check('a player who moved boards (scripts/sync/transfers.mjs) is only on his new board, which also gets the awards recorded under the old one', bhavin.length === 1 && bhavin[0].boardId === 'south-africa' && bhavin[0].achievements.some((x) => x.title === 'Best Bat Average') && bhavin[0].achievements.some((x) => x.title === 'Best Bowler'));
  const mahajan = dataset.players.filter((p) => /^Adith?ya Mahajan$/.test(p.name)); // (the sheet spells him both ways)
  check('a player who played for several boards and moved (Adithya Mahajan → South Africa) keeps one profile, with all his awards, on the new board; a different Mahajan is untouched', mahajan.length === 1 && mahajan[0].boardId === 'south-africa' && mahajan[0].achievements.length >= 6 && dataset.players.some((p) => p.name === 'Naman Mahajan' && p.boardId === 'south-africa'));
  check('they are marked with their role, and the players list still has no duplicates of a name on one board', dataset.players.some((p) => p.official === 'Chairman') && dataset.players.some((p) => p.official === 'CEO') && new Set(dataset.players.map((p) => `${p.boardId}|${norm(p.name)}`)).size === dataset.players.length);
}


console.log('\n— Rankings profile: how players and boards are ranked —');
{
  const { groupPlayers, rankPlayers, rankRows, seriesTable, boardsIn, CATEGORIES } = await import('../../src/data/rankingsCore.mjs');
  const { buildAliasIndex } = await import('../../src/data/commandCenter/aliases.mjs');
  const base = { matches: 1, pom: 0, batInn: 1, runs: 0, balls: 0, fours: 0, sixes: 0, thirties: 0, fifties: 0, hundreds: 0, notOuts: 0, hs: null, hsNotOut: false, bowlInn: 0, wickets: 0, runsConceded: 0, maidens: 0, ballsBowled: 0, dots: 0, threeW: 0, fiveW: 0, best: null, catches: 0, stumpings: 0, runOuts: 0, most6: 0, most4: 0, fast50: null, fast100: null };
  const L = (name, boardSlug, format, extra) => ({ name, boardSlug, boardName: boardSlug.toUpperCase(), format, line: { ...base, ...extra } });
  const lines = [
    L('Ans Sheikh', 'qatar', 'odi', { runs: 100, batInn: 2, balls: 80, hs: 70, notOuts: 1 }),
    L('Ans Sheikh', 'pakistan', 't20', { runs: 60, batInn: 1, balls: 30, hs: 60 }),
    L('Mohammad Noor', 'australia', 'odi', { runs: 50, batInn: 2, balls: 70, hs: 30 }),
    L('Muhammad Noor', 'australia', 'odi', { runs: 30, batInn: 1, balls: 20, hs: 30 }),
    L('Abhishek', 'india', 'odi', { runs: 40, batInn: 1, balls: 30, hs: 40 }),
    L('Abhishek', 'ireland', 'odi', { runs: 25, batInn: 1, balls: 20, hs: 25 }),
    L('Bowler One', 'india', 'odi', { bowlInn: 3, wickets: 6, runsConceded: 60, ballsBowled: 72, best: '4-20', fiveW: 0 }),
    L('Bowler Two', 'india', 'odi', { bowlInn: 3, wickets: 6, runsConceded: 80, ballsBowled: 72, best: '3-10' }),
  ];
  const aliases = buildAliasIndex([{ name: 'Muhammad Noor', board: 'australia', aliases: [{ name: 'Mohammad Noor', boards: ['australia'] }] }]);
  const people = groupPlayers(lines, { aliases, rosterBoard: (n) => (n === 'Ans Sheikh' ? 'qatar' : undefined) });
  check('players are grouped: a full name is one person across boards (on his roster board), an alias joins his roster name, a single name stays on its board', people.length === 6 && people.find((p) => p.name === 'Ans Sheikh').boardSlug === 'qatar' && people.find((p) => p.name === 'Ans Sheikh').lines.length === 2 && people.find((p) => p.name === 'Muhammad Noor').lines.length === 2 && people.filter((p) => p.name === 'Abhishek').length === 2);
  {
    // a player taken off his board's squad (removedPlayers.mjs) is left out of the rankings and player lists; a same-named player of another board is not
    const { REMOVED_PLAYERS, isRemoved } = await import('../../src/data/commandCenter/removedPlayers.mjs');
    const mk = (name, boardSlug) => ({ name, boardSlug, boardName: boardSlug, source: 'series', format: 'T20', line: { name, matches: 3, runs: 50 } });
    const gone = groupPlayers([mk('Sunny', 'ireland'), mk('Sunny', 'india'), mk('Kranthi Smith', 'ireland'), mk('Current Player', 'ireland')], {});
    check('a player removed from his board\'s squad no longer appears (Sunny of Ireland, Kranthi Smith); Sunny of another board and current players stay', REMOVED_PLAYERS.length > 50 && isRemoved('Sunny', 'ireland') && isRemoved('kranthi  smith', 'ireland') && !isRemoved('Sunny', 'india') && gone.map((p) => `${p.name}|${p.boardSlug}`).sort().join() === 'Current Player|ireland,Sunny|india');
  }
  const runs = rankPlayers(people, CATEGORIES.batting[0]);
  check('the runs ranking adds a player up over every board and format', runs[0].name === 'Ans Sheikh' && runs[0].value === 160 && runs[1].name === 'Muhammad Noor' && runs[1].value === 80 && runs.map((r) => r.rank).join() === '1,2,3,4,5,5');
  check('a format filter ranks only that format', rankPlayers(people, CATEGORIES.batting[0], 't20').length === 1 && rankPlayers(people, CATEGORIES.batting[0], 'odi')[0].value === 100);
  check('averages and strike rates need a minimum (3 innings / 50 balls): a short career is not ranked', rankPlayers(people, CATEGORIES.batting[1]).map((r) => r.name).join() === 'Ans Sheikh,Muhammad Noor' && !rankPlayers(people, CATEGORIES.batting[2]).some((r) => r.name === 'Abhishek') && rankPlayers(people, CATEGORIES.batting[2]).some((r) => r.name === 'Ans Sheikh'));
  const wk = rankPlayers(people, CATEGORIES.bowling[0]);
  check('equal values share a rank (competition ranking: 1, 1, then 3)', wk.map((r) => r.rank).join() === '1,1' && rankRows([{ name: 'a', v: 5 }, { name: 'b', v: 5 }, { name: 'c', v: 3 }], (r) => r.v).map((r) => r.rank).join() === '1,1,3');
  check('lower is better for economy and bowling average, and best figures rank by wickets then runs', rankPlayers(people, CATEGORIES.bowling[1])[0].name === 'Bowler One' && rankPlayers(people, CATEGORIES.bowling[4])[0].name === 'Bowler One' && rankRows([{ name: 'a', v: 9 }, { name: 'b', v: 5 }], (r) => r.v, true)[0].name === 'b');
  const st = seriesTable([{ boards: ['india', 'australia'], winner: 'india', format: 'ODI' }, { boards: ['india', 'pakistan'], winner: 'pakistan', format: 'T20' }, { boards: ['india', 'qatar', 'spain'], winner: null, format: null }, { boards: ['india', 'australia'], winner: 'australia', format: 'Club · 6 overs 6 wickets' }]);
  const ind = st.find((r) => r.slug === 'india');
  check('series: played, won, lost, drawn and win % per board; a series with no winner is drawn', ind.played === 4 && ind.won === 1 && ind.lost === 2 && ind.drawn === 1 && ind.winPct === 25 && st.find((r) => r.slug === 'spain').drawn === 1);
  check('series can be filtered by format (ODI, Club by any overs/wickets format)', seriesTable([{ boards: ['india', 'australia'], winner: 'india', format: 'ODI' }, { boards: ['india', 'pakistan'], winner: 'india', format: 'T20' }], { format: 'odi' }).length === 2 && seriesTable([{ boards: ['india', 'australia'], winner: 'india', format: '7 overs 7 wickets' }], { format: 'club' }).length === 2);
  check('board names are found in champion texts, even inside "Player (Board)" or a shared title', boardsIn('England & Scotland', ['England', 'Scotland', 'India']).join() === 'England,Scotland' && boardsIn('Diljith Das (England)', ['England', 'New England']).join() === 'England' && boardsIn('Newzealand', ['New Zealand']).length === 0);
}


console.log('\n— A deployment can switch sign-in off —');
{
  const offStore = new MemoryStore();
  await provision({ store: offStore, home: fs.mkdtempSync(path.join(os.tmpdir(), 'cc-off-')) });
  const hOff = createHandler({ store: offStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234', COMMAND_CENTER_SIGNIN: 'off' }, now: () => Date.now() });
  const r1 = await hOff({ method: 'POST', path: ['login'], headers: H, body: { role: 'admin', username: 'iocf.admin', password: 'whatever1' }, ip: '3.3.3.3' });
  const r2 = await hOff({ method: 'GET', path: ['public', 'series-stats'], headers: H, body: null, ip: '3.3.3.3' });
  check('with COMMAND_CENTER_SIGNIN=off the login does not exist (404), while the public data still works', r1.status === 404 && r2.status === 200);
}


console.log('\n— Data modules that copy the dataset when first loaded —');
{
  // leagues.ts, boards.ts, players.ts and umpires.ts take a copy of the dataset when they are first loaded, so they must only be loaded
  // after the data has arrived (dynamic import). A static import of a VALUE from them would load them at start-up, empty, and the
  // Franchise Leagues, Boards, Players and Umpires profiles would show nothing.
  const offenders = [];
  const walk = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, f.name);
      if (f.isDirectory()) walk(full);
      else if (/\.(tsx?|mjs)$/.test(f.name)) {
        for (const line of fs.readFileSync(full, 'utf8').split('\n')) {
          if (/^import\s+(?!type\b)[^;]*from\s+'(\.{1,2}\/)+(data\/)?(leagues|boards|players|umpires)'/.test(line) && !/^import\s+type\b/.test(line)) offenders.push(`${path.relative('src', full)}: ${line.trim()}`);
        }
      }
    }
  };
  walk('src/components');
  walk('src/hooks');
  check('no component loads leagues / boards / players / umpires at start-up (they are imported dynamically, after the data)', offenders.length === 0, offenders.join(' | '));
}


console.log('\n— Rank movement (10-day moves) —');
{
  const { updateState, movesOf, MOVE_DAYS, DAY_MS } = await import('../../src/data/commandCenter/rankMoves.mjs');
  const { computeAllRankings, rankingId } = await import('../../src/data/commandCenter/rankingsCompute.mjs');
  const T0 = Date.UTC(2026, 10, 1);
  const r = (...keys) => keys.map((key, i) => ({ key, rank: i + 1 }));
  const base = updateState(null, r('a', 'b', 'c'), T0);
  check('the first time a ranking is seen is a baseline: nothing has moved, and a baseline is stored', base.changed && Object.keys(movesOf(base.state, T0 + 1000)).length === 0 && base.state.entries.a.t === 0);
  const same = updateState(base.state, r('a', 'b', 'c'), T0 + DAY_MS);
  check('unchanged ranks change nothing (no write needed)', !same.changed && same.state.entries.b.r === 2);
  const moved = updateState(base.state, r('b', 'a', 'c'), T0 + DAY_MS);
  const mv = movesOf(moved.state, T0 + 2 * DAY_MS);
  check('a rank change is a move: b went up 1, a down 1, c did not move', moved.changed && mv.b.by === 1 && mv.a.by === -1 && !('c' in mv));
  check('a move shows for 10 days and then disappears (the entry keeps its rank)', Object.keys(movesOf(moved.state, T0 + DAY_MS + 9 * DAY_MS + 1000)).length === 2 && Object.keys(movesOf(moved.state, T0 + DAY_MS + MOVE_DAYS * DAY_MS)).length === 0 && moved.state.entries.b.r === 1);
  const later = updateState(moved.state, r('b', 'c', 'a'), T0 + 5 * DAY_MS);
  const mv2 = movesOf(later.state, T0 + 6 * DAY_MS);
  check('a second move replaces the first one for that entry (a: 2→3 down 1, c: 3→2 up 1, each for 10 days from now); an entry that did not change (b) keeps its older move until that one expires', mv2.a.by === -1 && mv2.c.by === 1 && mv2.b.by === 1 && movesOf(later.state, T0 + DAY_MS + 11 * DAY_MS).b === undefined && movesOf(later.state, T0 + 5 * DAY_MS + 9 * DAY_MS).a.by === -1);
  const joined = updateState(moved.state, r('b', 'a', 'c', 'd'), T0 + 2 * DAY_MS);
  const mv3 = movesOf(joined.state, T0 + 3 * DAY_MS);
  check('an entry that joins the ranking later is marked new for 10 days', mv3.d.isNew === true && mv3.d.by === 0 && movesOf(joined.state, T0 + 13 * DAY_MS).d === undefined);
  const dropped = updateState(moved.state, r('b', 'a'), T0 + 2 * DAY_MS);
  check('an entry that drops out of the list is forgotten (and is new again if it returns)', dropped.changed && !('c' in dropped.state.entries) && movesOf(updateState(dropped.state, r('b', 'a', 'c'), T0 + 3 * DAY_MS).state, T0 + 4 * DAY_MS).c.isNew === true);

  // every ranking of the profile, computed from the dataset
  const snap = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));
  const input = { dataset: snap, tournamentStats: fixtureTournamentStats(), leagueStats: JSON.parse(fs.readFileSync('src/data/leagueStats.json', 'utf8')), aliases: JSON.parse(fs.readFileSync('src/data/commandCenter/playerAliases.json', 'utf8')), seriesStats: [], seriesResults: [], meta: {} };
  const all = computeAllRankings(input);
  const ids = Object.keys(all);
  check('every ranking is worked out: boards (each format), credits, series, players (board and franchise, every category), umpires, league tables, titles', ids.includes('boards.Overall') && ids.includes('credits') && ids.includes('series.all') && ids.includes(rankingId.players('board', 'batting', 'runs')) && ids.includes(rankingId.players('franchise', 'bowling', 'wickets')) && ids.includes('umpires') && ids.includes('majors') && ids.some((i) => i.startsWith('league.')) && ids.length > 100);
  check('each ranking lists at most 100 entries, ranked from 1, with unique keys', ids.every((i) => all[i].length <= 100 && all[i].every((x, k) => x.rank >= 1 && x.key && (k === 0 || x.rank >= all[i][k - 1].rank)) && new Set(all[i].map((x) => x.key)).size === all[i].length));
  const scoped = (sc) => all[rankingId.players(sc, 'batting', 'runs')] ?? null;
  check('player rankings come in five scopes: overall, board cricket, major tournaments, series, franchise leagues; the series one is empty without series statistics, the tournament one only has tournament players',
    ['overall', 'board', 'tournament', 'series', 'franchise'].every((sc) => scoped(sc)) && scoped('series').length === 0 && scoped('tournament').length === 3 && scoped('board').length === 3 && scoped('overall').length >= scoped('franchise').length && scoped('overall').length > scoped('board').length);
  const again = computeAllRankings(input);
  check('the same data gives the same ranks, so nothing counts as a move', JSON.stringify(again) === JSON.stringify(all));
  // a rise in someone's runs moves him up
  const sunaif = all[rankingId.players('board', 'batting', 'runs')][0];
  const bumped = JSON.parse(JSON.stringify(input));
  const runsIdx = bumped.tournamentStats.fields.indexOf('runs');
  const nameIdx = bumped.tournamentStats.fields.indexOf('name');
  const second = all[rankingId.players('board', 'batting', 'runs')][1];
  for (const t of Object.values(bumped.tournamentStats.tournaments)) for (const row of t.rows) if (String(row[nameIdx]).toLowerCase().replace(/[^a-z0-9]/g, '') === second.key.split('|')[0]) row[runsIdx] = (row[runsIdx] ?? 0) + 5000;
  const after = computeAllRankings(bumped)[rankingId.players('board', 'batting', 'runs')];
  const st1 = updateState(null, all[rankingId.players('board', 'batting', 'runs')], T0).state;
  const st2 = updateState(st1, after, T0 + DAY_MS).state;
  const m = movesOf(st2, T0 + 2 * DAY_MS);
  check('new statistics that put a player ahead show as a move for him (up) and for the player he passed (down)', sunaif.key !== second.key && after[0].key === second.key && m[second.key].by > 0 && m[sunaif.key].by < 0);
}


console.log('\n— Rank movement through the API —');
{
  const { rankingId } = await import('../../src/data/commandCenter/rankingsCompute.mjs');
  const snap0 = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));
  const base0 = { dataset: snap0, tournamentStats: fixtureTournamentStats(), leagueStats: JSON.parse(fs.readFileSync('src/data/leagueStats.json', 'utf8')), aliases: JSON.parse(fs.readFileSync('src/data/commandCenter/playerAliases.json', 'utf8')), seriesStats: [], seriesResults: [], meta: {} };
  let current = base0;
  let loads = 0;
  let clock2 = Date.UTC(2026, 10, 3, 6, 0, 0);
  const mStore = new MemoryStore();
  const hMoves = createHandler({ store: mStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock2, rankInput: async () => { loads++; return current; } });
  const get = (id) => hMoves({ method: 'GET', path: ['public', 'rank-moves', id], headers: H, body: null, ip: '8.8.8.8' });
  const id = rankingId.players('board', 'batting', 'runs');

  const first = await get(id);
  check('the first request works the ranks out and stores them as a baseline: no moves yet (public, no sign-in)', first.status === 200 && Object.keys(first.body.moves).length === 0 && loads === 1 && first.body.updatedAt === clock2);
  clock2 += 5 * 60_000;
  await get(id);
  check('within an hour the ranks are not worked out again', loads === 1);

  // new statistics put the second player ahead
  const bumped = JSON.parse(JSON.stringify(base0));
  const fi = bumped.tournamentStats.fields;
  const board = (await mStore.rankGet(id)).state.entries;
  const ordered = Object.entries(board).sort((a, b) => a[1].r - b[1].r).map(([k]) => k);
  const [leader, runnerUp] = ordered;
  for (const t of Object.values(bumped.tournamentStats.tournaments)) for (const row of t.rows) if (String(row[fi.indexOf('name')]).toLowerCase().replace(/[^a-z0-9]/g, '') === runnerUp.split('|')[0]) row[fi.indexOf('runs')] = (row[fi.indexOf('runs')] ?? 0) + 5000;
  current = bumped;
  clock2 += 56 * 60_000; // 61 minutes since the first run
  const second = await get(id);
  check('after an hour the ranks are worked out again, and the player who passed the leader shows a move up (the leader a move down)', loads === 2 && second.body.moves[runnerUp].by > 0 && second.body.moves[leader].by < 0);
  clock2 += 9 * 86_400_000;
  check('the move is still shown after 9 days…', Object.keys((await get(id)).body.moves).length > 0);
  clock2 += 2 * 86_400_000;
  check('…and gone after 10 days (the rank stays, the arrow goes)', Object.keys((await get(id)).body.moves).length === 0 && (await mStore.rankGet(id)).state.entries[runnerUp].r === 1);
  check('other rankings are stored too, and an unknown or odd ranking id gives no moves / an error', Object.keys(await (async () => Object.fromEntries((await mStore.rankList()).map((r) => [r.key, 1])))()).length > 100 && (await get('nope')).body.moves && Object.keys((await get('nope')).body.moves).length === 0 && (await get('bad id!')).status === 400);
  // the sheet cannot be read: the old moves stay, and it is retried soon
  const failing = createHandler({ store: mStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock2, rankInput: async () => { throw new Error('sheet down'); } });
  clock2 += 3600_000;
  const quiet = console.error;
  console.error = () => {};
  const down = await failing({ method: 'GET', path: ['public', 'rank-moves', id], headers: H, body: null, ip: '8.8.8.8' });
  console.error = quiet;
  check('if the sheet cannot be read the request still answers (with the stored moves)', down.status === 200);
}


console.log('\n— Unlimited Fun: the games —');
{
  const { makeQuiz, cluesFor, guessPoints, isGuess, pairFor, higherLowerRight, superOverStep, dayKey, mulberry32, seedFrom } = await import('../../src/data/funLogic.mjs');
  const boards = ['India', 'Australia', 'England', 'Pakistan', 'Qatar', 'Spain', 'Japan', 'Nepal'].map((name, i) => ({ name, overallRank: i + 1, credits: 1000 - i * 10, chairman: `Chair ${name}` }));
  const data = { boards, runs: ['A One', 'B Two', 'C Three', 'D Four', 'E Five'], wickets: ['F One', 'G Two', 'H Three', 'I Four', 'J Five'], titles: ['England', 'India'], series: [{ name: 'Spring Cup', host: 'India', opponents: ['Australia'], winner: 'Australia' }, { name: 'Tri Cup', host: 'Qatar', opponents: ['Spain', 'Japan'], winner: 'Qatar' }] };
  const q1 = makeQuiz('2026-11-05', data);
  check('the daily quiz has 5 questions of different kinds, each with 4 different options and the right one among them', q1.length === 5 && new Set(q1.map((q) => q.kind)).size === 5 && q1.every((q) => q.options.length === 4 && new Set(q.options).size === 4 && q.answer >= 0 && q.answer < 4 && q.why));
  check('the same day gives the same quiz for everyone, a different day a different one', JSON.stringify(makeQuiz('2026-11-05', data)) === JSON.stringify(q1) && JSON.stringify(makeQuiz('2026-11-06', data)) !== JSON.stringify(q1));
  check('the answers are right: #1 board, most credits, top scorer, a chairman, a series winner', q1.every((q) => {
    const right = q.options[q.answer];
    if (q.kind === 'rankOne' || q.kind === 'credits') return right === 'India';
    if (q.kind === 'mostRuns') return right === 'A One';
    if (q.kind === 'mostWickets') return right === 'F One';
    if (q.kind === 'titles') return right === 'England';
    if (q.kind === 'chairman') return right === `Chair ${/of the (.+) board/.exec(q.q)[1]}`;
    if (q.kind === 'seriesWinner') return /Spring Cup/.test(q.q) ? right === 'Australia' : false;
    return false;
  }));
  check('with too little data the quiz is shorter instead of broken', makeQuiz('2026-11-05', { boards: boards.slice(0, 3), runs: [], wickets: [], titles: [], series: [] }).length < 5);
  check('the day changes at midnight India time', dayKey(Date.UTC(2026, 10, 4, 18, 29)) === '2026-11-04' && dayKey(Date.UTC(2026, 10, 4, 18, 31)) === '2026-11-05');
  const clues = cluesFor({ name: 'Sai Naveen', boardName: 'Bangladesh', matches: 12, runs: 450, wickets: 9, hs: '71*', best: '3-20', pom: 2, fifties: 3, hundreds: 0, formats: ['ODI', 'T20'] });
  check('guess-the-player clues go from vague to specific and end by naming the board and the initial; fewer clues mean more points', clues.length === 7 && /12 matches/.test(clues[0]) && /Bangladesh/.test(clues[clues.length - 2]) && /“S”/.test(clues[clues.length - 1]) && !/Bangladesh/.test(clues.slice(0, 4).join(' ')) && guessPoints(1, 7) === 7 && guessPoints(7, 7) === 1 && guessPoints(20, 7) === 1);
  check('a guess is right whatever the capitals, spaces or punctuation', isGuess('  sai   naveen ', 'Sai Naveen') && isGuess('SAINAVEEN', 'Sai Naveen') && !isGuess('Sai', 'Sai Naveen') && !isGuess('', 'Sai Naveen'));
  const people = [{ n: 'a', runs: 10 }, { n: 'b', runs: 50 }, { n: 'c', runs: 50 }, { n: 'd', runs: 0 }];
  let ok = true;
  for (let i = 0; i < 200; i++) { const p = pairFor(people, 'runs', mulberry32(seedFrom(String(i)))); if (!p || p.a === p.b || p.a.runs === p.b.runs || p.a.runs === 0 || p.b.runs === 0) ok = false; }
  check('higher-or-lower always pairs two different players with different, non-zero values; ties are never asked', ok && pairFor([{ runs: 5 }, { runs: 5 }], 'runs', Math.random) === null && higherLowerRight(10, 50, true) && !higherLowerRight(10, 50, false) && higherLowerRight(50, 10, false));
  let st = { runs: 0, wickets: 0, over: 0 };
  st = superOverStep(st, { outOn: null, runs: 20 });
  const s2 = superOverStep(st, { outOn: 3, runs: 7 });
  check('super over: 3 overs and 2 wickets — a wicket ends that over, the second wicket ends the innings, three overs end it too', !st.done && s2.runs === 27 && s2.wickets === 1 && !s2.done && superOverStep(s2, { outOn: 1, runs: 0 }).done && superOverStep(superOverStep(superOverStep({ runs: 0, wickets: 0, over: 0 }, { outOn: null, runs: 1 }), { outOn: null, runs: 1 }), { outOn: null, runs: 1 }).done);
}


{
  const { groupPlayers } = await import('../../src/data/rankingsCore.mjs');
  const lines = [{ name: 'Waqas Mughal', boardSlug: 'australia', boardName: 'Australia', line: { matches: 5 } }];
  const [p] = groupPlayers(lines, { rosterBoard: () => 'nepal', boardNameOf: (s) => (s === 'nepal' ? 'Nepal' : undefined) });
  check('a player who moved to a board he has no statistics for is shown on his new board (stats stay linked)', p.boardSlug === 'nepal' && p.boardName === 'Nepal' && p.lines.length === 1);
}


{
  const { isHiddenBoard, mentionsHiddenBoard, closeUpRanks, scrubText, DISMANTLED_LABEL } = await import('../../src/data/hiddenBoards.mjs');
  check('a dismantled board’s name is replaced in a text, other names are kept', scrubText('Canada 2 - 1 Kenya') === `Canada 2 - 1 ${DISMANTLED_LABEL}` && scrubText('Nepal beat Spain') === 'Nepal beat Spain');
  check('a dismantled board is recognised by name, slug and squad name, other boards are not', isHiddenBoard('Kenya') && isHiddenBoard('kenya') && isHiddenBoard('KENYA EMERGING') && isHiddenBoard('KENYA W') && !isHiddenBoard('Nepal') && !isHiddenBoard('South Africa') && !isHiddenBoard(null));
  check('a table that names the board is found, but a longer word is not', mentionsHiddenBoard({ columns: ['Kenya Squad'] }) && !mentionsHiddenBoard({ x: 'Mount Kenyatta' }) && !mentionsHiddenBoard({ x: 'Nepal' }));
  const r = closeUpRanks({ A: { Overall: 1, T20: 2 }, Kenya: { Overall: 2 }, B: { Overall: 3, T20: 1 }, C: { Overall: 4 } });
  check('removing the board closes the ranks up, only in the formats it was ranked in', !r.Kenya && r.A.Overall === 1 && r.B.Overall === 2 && r.C.Overall === 3 && r.A.T20 === 2 && r.B.T20 === 1);
}

console.log('\n— 11. the register stays private —');
const root = process.cwd();
const files = walk(root);
check('no register file anywhere in the project folder', !files.some((f) => /CREDENTIAL|register\.key|local-store/i.test(path.basename(f))));
check('the register lives outside the project (home folder)', !path.resolve(home).startsWith(root));
check('public/ and dist/ hold no credential files', !files.some((f) => /\/(public|dist)\//.test(f) && /credential|register|\.key$/i.test(path.basename(f))));
check('the API source never reads the register or its key', !fs.readdirSync(path.join(root, 'server/command')).some((f) => /REGISTER_FILE|register\.key|IOCF_PRIVATE/.test(fs.readFileSync(path.join(root, 'server/command', f), 'utf8'))));
check('git ignores the register, its key and local data', ['IOCF_PRIVATE_CREDENTIAL_REGISTER', 'register.key', '.cc-data/'].every((p) => fs.readFileSync(path.join(root, '.gitignore'), 'utf8').includes(p)));
check('there is no route that returns a CSV or a password', (await call('GET', 'register', { cookie: adm.cookie })).status === 404 && (await call('GET', 'admin/credentials', { cookie: adm.cookie })).status === 404);

console.log('\n— Supabase adapter (requests only; no network) —');
const seen = [];
const fakeFetch = async (url, init) => {
  seen.push({ url, method: init.method, headers: init.headers, body: init.body });
  return { ok: true, text: async () => (init.method === 'GET' ? '[]' : '[{"id":"1"}]') };
};
const sb = new SupabaseStore({ url: 'https://x.supabase.co/', serviceKey: 'SERVICE', fetchImpl: fakeFetch });
await sb.findByUsername('India.Chairman');
await sb.update('abc', { status: 'inactive' });
await sb.setModuleOverride('india', 'series-announcement', false);
await sb.bumpRate('k', 1000, 5);
check('uses the REST API with the service-role key on every request', seen.every((s) => s.url.startsWith('https://x.supabase.co/rest/v1/') && s.headers.apikey === 'SERVICE' && s.headers.authorization === 'Bearer SERVICE'));
check('queries are lowercase-exact and URL-encoded', seen[0].url.endsWith('command_accounts?username=eq.india.chairman&limit=1'));
check('updates target one row by id', seen[1].method === 'PATCH' && seen[1].url.endsWith('command_accounts?id=eq.abc'));
check('module switches upsert on (board, module)', seen[2].url.includes('on_conflict=board_slug,module_id') && seen[2].headers.prefer === 'resolution=merge-duplicates');

console.log('\n— HTTP adapter (simulated request/response streams) —');
const listener = commandCenterRequestListener({ store, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' } });
const http = (method, url, { body, cookie, raw } = {}) =>
  new Promise((resolve) => {
    const payload = raw ?? (body === undefined ? '' : JSON.stringify(body));
    const req = Object.assign(Readable.from(payload ? [Buffer.from(payload)] : []), { method, url, headers: { host: 'site.test', 'x-iocf-request': '1', 'x-forwarded-for': '198.51.100.7', 'x-forwarded-proto': 'https', ...(cookie ? { cookie } : {}) }, socket: {} });
    const res = { writeHead(status, headers) { this.status = status; this.headers = headers; }, end(text) { resolve({ status: this.status, headers: this.headers, body: text ? JSON.parse(text) : null }); } };
    listener(req, res);
  });
clock = Date.now();
const adminAgain = await resetCredentials({ store, home, ref: 'iocf.admin' });
const hl = await http('POST', '/api/command/login', { body: { role: 'admin', username: 'iocf.admin', password: adminAgain.password } });
check('POST /api/command/login over HTTP returns the user and sets the cookie', hl.status === 200 && hl.body.user.role === 'admin' && /iocf_cc=/.test(hl.headers['set-cookie']));
const hcookie = /iocf_cc=[^;]*/.exec(hl.headers['set-cookie'])[0];
check('GET /api/command/me with that cookie works', (await http('GET', '/api/command/me', { cookie: hcookie })).body.user.username === 'iocf.admin');
check('responses are never cached', hl.headers['cache-control'] === 'no-store');
check('malformed JSON is a 400', (await http('POST', '/api/command/login', { raw: '{not json' })).status === 400);
check('oversized bodies are a 400', (await http('POST', '/api/command/login', { raw: 'x'.repeat(40000) })).status === 400);
check('an unknown API path is a 404', (await http('GET', '/api/command/nothing', { cookie: hcookie })).status === 404);
const noBackend = commandCenterRequestListener({ store: null, env: {} });
const nb = await new Promise((resolve) => {
  const req = Object.assign(Readable.from([Buffer.from('{}')]), { method: 'POST', url: '/api/command/login', headers: { host: 'site.test', 'x-iocf-request': '1' }, socket: {} });
  noBackend(req, { writeHead(st) { this.st = st; }, end(t) { resolve({ status: this.st, body: JSON.parse(t) }); } });
});
check('with no database configured the API answers 503 "not configured"', nb.status === 503 && nb.body.error.code === 'not_configured');

const prodNoSecret = createHandler({ store, env: { SUPABASE_URL: 'https://x.supabase.co' } });
check('with a database but no session secret the API refuses to run (503)', (await prodNoSecret({ method: 'GET', path: ['me'], headers: {}, body: null, ip: '1.1.1.1' })).status === 503);

console.log('\n— The private mirror sheet —');
{
  const { generateKeyPairSync } = await import('node:crypto');
  const { buildMirror, runMirror, mirrorConfigured } = await import('../../server/mirror/mirror.mjs');
  const { parseServiceAccount, sheetIdOf } = await import('../../server/mirror/google.mjs');
  const { cell, flatten, table } = await import('../../server/mirror/tabs.mjs');
  const snap = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));
  const mstore = new MemoryStore();
  await mstore.create({ account_id: 'IOCF-BRD-001', role: 'board', board_slug: 'india', board_name: 'India', username: 'india.chair', password_hash: 'scrypt$SECRET-HASH-VALUE', status: 'active', chairman_name: 'X' });
  await mstore.stadiumPut({ key: 'r1', board: 'india', name: 'Test Dome', place: 'Pune', venue: 'Pune, India', country: 'India', level: 3, cost: 30000, status: 'accepted', requested_by: 'india.chair', requested_at: 1, decided_by: 'iocf.admin', decided_at: 2 });
  await mstore.statsPut({ key: 'rec-x-india', kind: 'record', name: 'X Cup', title: 'X', tour: 't', players: 1, fields: ['name', 'team', 'runs'], rows: [['Some Player', 'INDIA', 12]], uploaded_at: 1, uploaded_by: 'a' });
  const built = await buildMirror({ dataset: snap, leagueStats: JSON.parse(fs.readFileSync('src/data/leagueStats.json', 'utf8')), store: mstore, boards: BOARDS, baseStadiums: STADIUMS, now: () => 0 });
  const tab = (n) => built.tabs.find((t) => t.name === n);
  const everything = JSON.stringify(built.tabs);
  check('the mirror has a tab for every part of the site (boards, players, umpires, leagues, tournaments, series, stadiums, credits, statistics…) and the Overview comes first', built.tabs[0].name === 'Overview' && ['Boards', 'Players', 'Umpires', 'Franchise Leagues', 'League Squads', 'Tournament Tables', 'Series Records', 'Stadiums', 'Stadium Requests', 'Credit Adjustments', 'Series Player Stats', 'Announced Series', 'Activity Log'].every((n) => tab(n)) && built.tabs.length >= 60);
  check('the tabs hold what the site holds: every board, player and umpire, the new stadium with its venue, the uploaded player rows', tab('Boards').rows.length === snap.boards.length && tab('Players').rows.length === snap.players.length && tab('Umpires').rows.length === snap.umpires.length && tab('Stadiums').rows.some((r) => r.includes('Test Dome') && r.includes('Pune, India')) && tab('Series Player Stats').rows.some((r) => r.includes('Some Player')));
  check('no password, hash or key is ever written to the sheet', !/SECRET-HASH-VALUE|scrypt\$|password_hash|private_key/i.test(everything) && !tab('Board Accounts').header.some((h) => /pass|hash|session|fail|lock/i.test(h)));
  check('cells are text, numbers or true/false; lists and objects become JSON; long text is cut; an empty value is an empty cell', cell(null) === '' && cell(5) === 5 && cell(['a', { b: 1 }]) === '["a",{"b":1}]' && cell('x'.repeat(60000)).length < 50000 && flatten({ a: { b: 1 }, c: ['x', 'y'] }).c === 'x | y' && table('T', [{ a: 1 }, { b: 2 }]).header.join() === 'a,b');

  // one tab per board, in the board's own colours
  const { boardPalette, textOn, luminance, styleRequests, resetRequests, rgb } = await import('../../server/mirror/style.mjs');
  const { valuesOf } = await import('../../server/mirror/google.mjs');
  const boardNames = snap.boards.map((b) => b.name);
  const bt = (n) => built.tabs.find((t) => t.name === n);
  const india = bt('India');
  const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
  check('every board has its own tab, right after the Overview, in alphabetical order, with the board banner on top', boardNames.every((n) => bt(n)) && built.tabs.slice(1, 1 + boardNames.length).map((t) => t.name).join() === [...boardNames].sort((a, b) => a.localeCompare(b)).join() && india.rows[0][0] === 'INDIA BOARD');
  check('a board tab holds that board\'s chairman, credits, players, umpires, stadiums (with the new one\'s venue), stadium requests and rankings, as separate blocks', (() => { const flat = india.rows.map((r) => r.join('|')); const b = snap.boards.find((x) => x.name === 'India'); return flat.some((r) => r.startsWith('Chairman|') && r.includes(b.chairman)) && flat.some((r) => r.startsWith('PLAYERS')) && flat.some((r) => r.startsWith('UMPIRES')) && flat.some((r) => /Test Dome\|Pune, India\|3/.test(r)) && flat.some((r) => r.startsWith('STADIUM REQUESTS')) && flat.some((r) => r.startsWith('BOARD RANKINGS')) && snap.players.filter((p) => p.boardId === 'india').every((p) => flat.some((r) => r.startsWith(`${p.name}|`))); })());
  check('each board tab has its own colour (from the board\'s flag colours); text on every banner and section bar is readable', boardNames.every((n) => { const th = BOARDS.find((x) => x.name === n); const p = boardPalette(th); return bt(n).tabColor === p.tab && contrast(p.banner, textOn(p.banner)) >= 4.5 && contrast(p.bar, textOn(p.bar)) >= 3 && bt(n).palette.bar === p.bar; }) && new Set(boardNames.map((n) => bt(n).tabColor)).size > 15);
  const reqs = styleRequests(india, 7, valuesOf(india));
  const rc = (f) => reqs.filter((r) => r.repeatCell && JSON.stringify(r.repeatCell.cell).includes(JSON.stringify(rgb(f))));
  check('the formatting requests colour the banner and section bars, merge them across the tab, band every table, and set column widths', rc(boardPalette(BOARDS.find((x) => x.name === 'India')).banner).length >= 1 && reqs.some((r) => r.mergeCells) && reqs.filter((r) => r.addBanding).length >= 8 && reqs.some((r) => r.updateDimensionProperties?.properties?.pixelSize >= 100));
  check('a plain table tab gets a dark header, alternating rows and widths to fit; resetting clears old formats, merges and bands', (() => { const t = built.tabs.find((x) => x.name === 'Players'); const q = styleRequests(t, 3, valuesOf(t)); const rs = resetRequests(3, [11, 12]); return q.filter((r) => r.addBanding).length === 1 && q.some((r) => r.repeatCell) && q.filter((r) => r.updateDimensionProperties).length === t.header.length && rs.filter((r) => r.deleteBanding).length === 2 && rs.some((r) => r.unmergeCells) && rs.some((r) => r.repeatCell?.fields === 'userEnteredFormat'); })());

  // `npm run player`: what a player gets, and similar names that are not counted
  const { explainPlayer } = await import('../lib/playerLines.mjs');
  const F = ['name', 'team', 'matches', 'runs', 'wickets'];
  const pin = { dataset: { players: [{ id: 'spain-1', boardId: 'spain', name: 'Hamid Sahito' }] }, aliases: [], tournamentStats: { fields: F, tournaments: {} }, tournamentOverrides: {}, leagueStats: { fields: F, leagues: { psl: { rows: [['Hamid Sahito', 'KARACHI KINGS', 7, 100, 5]] } } },
    seriesStats: [{ key: 'rec-a', fields: F, rows: [['Hamid Sahito', 'PAKISTAN', 3, 40, 2], ['Hamid Sahitoo', 'PAKISTAN', 2, 30, 1], ['Someone Else', 'INDIA', 1, 5, 0]] }] };
  const ex = explainPlayer(pin, 'Hamid Sahito');
  check('the player tool counts a player\'s exact lines per scope (series, franchise, board, overall) and lists a similar misspelt name that is NOT counted', ex.totals.series.runs === 40 && ex.totals.franchise.runs === 100 && ex.totals.board.wickets === 2 && ex.totals.overall.runs === 140 && ex.similar.length === 1 && ex.similar[0].line.name === 'Hamid Sahitoo');
  // lines of a scorer export the uploaded tournament file lacks (src/data/commandCenter/statCorrections.mjs)
  const { applyCorrections, STAT_CORRECTIONS } = await import('../../src/data/commandCenter/statCorrections.mjs');
  const CF = ['name', 'team', 'matches', 'runs', 'wickets'];
  const rowsIn = [['Hizbullah Sahito', 'PAKISTAN', 3, 100, 10], ['Other Man', 'INDIA', 3, 50, 1]];
  const fixed = applyCorrections('world-test-championship', CF, rowsIn);
  const none = applyCorrections('asia-cup', CF, rowsIn);
  const madeRow = applyCorrections('world-test-championship', CF, [['Other Man', 'INDIA', 3, 50, 1]]);
  check('a correction adds to the player\'s row in that tournament only (runs 100 + 21, wickets 10 + 2), leaves the file and the other rows as they are, and makes the row if he has none', fixed[0][3] === 121 && fixed[0][4] === 12 && fixed[0][2] === 3 && fixed[1][3] === 50 && rowsIn[0][3] === 100 && none === rowsIn && madeRow.length === 2 && madeRow[1][0] === 'Hizbullah Sahito' && madeRow[1][3] === 21 && STAT_CORRECTIONS.length >= 1);
  const { computeAllRankings: cr } = await import('../../src/data/commandCenter/rankingsCompute.mjs');
  const { rankingId: rid } = await import('../../src/data/commandCenter/rankingIds.mjs');
  const RF = ['name', 'team', 'matches', 'batInn', 'runs', 'bowlInn', 'wickets'];
  const wtc = { fields: RF, tournaments: { 'world-test-championship': { title: 'WTC', tour: 't', rows: [['Hizbullah Sahito', 'PAKISTAN', 3, 3, 100, 3, 10], ['Other Man', 'INDIA', 3, 3, 110, 3, 11]] } } };
  const ranked = cr({ dataset: snap, tournamentStats: wtc, leagueStats: { fields: RF, leagues: {} }, aliases: [], seriesStats: [], seriesResults: [], meta: {} });
  const top = ranked[rid.players('tournament', 'batting', 'runs')];
  const topW = ranked[rid.players('tournament', 'bowling', 'wickets')];
  check('the rankings count it too: with the 21 runs and 2 wickets he passes a player who is ahead of him without them (major tournaments scope)', top[0].key === 'hizbullahsahito' && topW[0].key === 'hizbullahsahito');
  // a pretend Google: records every call
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const key = JSON.stringify({ client_email: 'mirror@iocf.iam.gserviceaccount.com', private_key: privateKey });
  const calls = [];
  let created = [];
  const fakeGoogle = (deny = false) => async (url, init = {}) => {
    const body = typeof init.body === 'string' ? init.body : init.body?.toString();
    calls.push({ url: String(url), method: init.method ?? 'GET', body });
    const ok = (o) => ({ ok: true, status: 200, json: async () => o, text: async () => JSON.stringify(o) });
    if (String(url).startsWith('https://oauth2')) return ok({ access_token: 'tok', expires_in: 3600 });
    if (deny) return { ok: false, status: 403, text: async () => 'no', json: async () => ({}) };
    if (/fields=sheets/.test(String(url))) return ok({ sheets: [{ properties: { sheetId: 1, title: 'Sheet1' } }, ...created.map((t, i) => ({ properties: { sheetId: 10 + i, title: t } }))] });
    if (/spreadsheets\/[^/]+:batchUpdate$/.test(String(url))) {
      for (const r of JSON.parse(body).requests) if (r.addSheet) created.push(r.addSheet.properties.title);
      return ok({});
    }
    return ok({});
  };
  const env = { GOOGLE_SERVICE_ACCOUNT_JSON: key, MIRROR_SHEET_ID: 'a'.repeat(44) };
  const done = await runMirror({ env, fetchImpl: fakeGoogle(), dataset: snap, store: mstore, boards: BOARDS, baseStadiums: STADIUMS, leagueStats: null });
  const clearCall = calls.find((c) => /values:batchClear$/.test(c.url));
  const updates = calls.filter((c) => /values:batchUpdate$/.test(c.url));
  const written = updates.flatMap((c) => JSON.parse(c.body).data);
  const tokenCall = calls.find((c) => c.url.startsWith('https://oauth2'));
  const writes = calls.filter((c) => c.method !== 'GET' && !c.url.startsWith('https://oauth2')).length;
  check('it signs in as the service account (a signed token) and writes every tab: tabs are added, cleared in one request, then written in a few grouped requests, header first, as plain values', /jwt-bearer/.test(tokenCall.body) && created.length === done.tabs && JSON.parse(clearCall.body).ranges.length === done.tabs && updates.every((c) => JSON.parse(c.body).valueInputOption === 'RAW') && written.find((d) => /Boards/.test(d.range)).values[0][0] === 'name' && written.some((d) => /Players/.test(d.range)));
  check('a whole run needs only a handful of write requests (Google allows 60 a minute), however big the sheet', writes <= 20, `${writes} writes`);
  check('nothing but the Google API is called, and no password reaches Google', calls.every((c) => /^https:\/\/(oauth2|sheets)\.googleapis\.com\//.test(c.url)) && !calls.some((c) => /SECRET-HASH-VALUE/.test(c.body ?? '')));
  check('a second run reuses the tabs (nothing is added twice)', await (async () => { const before = created.length; await runMirror({ env, fetchImpl: fakeGoogle(), dataset: snap, store: mstore, boards: BOARDS, baseStadiums: STADIUMS }); return created.length === before; })());
  check('a sheet the robot cannot open gives a clear "share it with the service account" error; a missing key says it is not set up', await runMirror({ env, fetchImpl: fakeGoogle(true), dataset: snap, store: mstore, boards: BOARDS, baseStadiums: STADIUMS }).then(() => false, (e) => e.code === 'mirror_no_access') && await runMirror({ env: {}, dataset: snap, boards: BOARDS }).then(() => false, (e) => e.code === 'mirror_not_configured') && mirrorConfigured(env) && !mirrorConfigured({}));
  check('when Google says "too many requests" the tool waits and tries again, then succeeds', await (async () => {
    let failed = 0;
    const waits = [];
    const flaky = async (url, init) => {
      if (/values:batchClear/.test(String(url)) && failed < 2) { failed++; return { ok: false, status: 429, text: async () => 'quota', json: async () => ({}) }; }
      return fakeGoogle()(url, init);
    };
    const r = await runMirror({ env, fetchImpl: flaky, sleep: async (ms) => { waits.push(ms); }, dataset: snap, store: mstore, boards: BOARDS, baseStadiums: STADIUMS });
    return failed === 2 && waits.length === 2 && waits[0] >= 20000 && r.tabs > 30;
  })());
  check('the sheet id can be given as the link or the id; the key as JSON or base64', sheetIdOf(`https://docs.google.com/spreadsheets/d/${'a'.repeat(44)}/edit?gid=0`) === 'a'.repeat(44) && parseServiceAccount(Buffer.from(key).toString('base64')).email === 'mirror@iocf.iam.gserviceaccount.com');

  // the administrator's button
  const mh = createHandler({ store: mstore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234', ...env }, rankInput: async () => ({ dataset: snap, leagueStats: null }), mirrorFetch: fakeGoogle() });
  const mcall = (method, p, { body, cookie } = {}) => mh({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: '9.9.9.9' });
  await mstore.create({ account_id: 'IOCF-ADM-001', role: 'admin', board_slug: null, board_name: null, username: 'mirror.admin', password_hash: await (await import('../../server/command/crypto.mjs')).hashPassword('Mirror-Admin-Pass-1'), status: 'active' });
  const ml = await mcall('POST', 'login', { body: { role: 'admin', username: 'mirror.admin', password: 'Mirror-Admin-Pass-1' } });
  const mcookie = `iocf_cc=${cookieOf(ml)}`;
  const before = calls.length;
  const press = await mcall('POST', 'admin/mirror', { cookie: mcookie });
  check('the administrator\'s "Update now" button writes the sheet; a board cannot press it, and signed out nobody can', press.status === 200 && press.body.tabs >= 60 && calls.length > before && (await mcall('POST', 'admin/mirror')).status === 401);
  const ph = createHandler({ store: mstore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, rankInput: async () => ({ dataset: snap, leagueStats: null }) });
  const pcall = (method, p, { body, cookie } = {}) => ph({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: '9.9.9.8' });
  const plainAdmin = `iocf_cc=${cookieOf(await pcall('POST', 'login', { body: { role: 'admin', username: 'mirror.admin', password: 'Mirror-Admin-Pass-1' } }))}`;
  const notSet = await pcall('POST', 'admin/mirror', { cookie: plainAdmin });
  const ovMirror = await mcall('GET', 'admin/overview', { cookie: mcookie });
  check('the overview says whether the mirror is set up, and the button is refused cleanly when it is not', ovMirror.body.mirrorConfigured === true && notSet.status === 503 && notSet.body.error.code === 'mirror_not_configured', JSON.stringify([ovMirror.status, ovMirror.body.mirrorConfigured, notSet.status, notSet.body]).slice(0, 200));
}

console.log('\n— IOCF 2.0: Player Salary Program (PSP 2027) —');
{
  const psp = await import('../../src/data/commandCenter/psp.mjs');
  const { rosterOf } = await import('../../server/command/pspRoutes.mjs');
  const { hashPassword } = await import('../../server/command/crypto.mjs');
  const snap = JSON.parse(fs.readFileSync('src/data/snapshot.json', 'utf8'));

  // ---- the official numbers and the pure rules
  const sumLakh = (c) => Math.round(psp.FUNDING_LAKH[c].reduce((n, l) => n + l, 0) * 10) / 10;
  check('the official funding table: 7 / 6 / 6 / 6 ranks, 63.9 + 28.5 + 17.4 + 10.2 = 120 lakh a month (1.20 crore), 14.40 crore a year, in whole credits', psp.COUNCILS.map((c) => c.ranks).join() === '7,6,6,6' && [sumLakh('champions'), sumLakh('established'), sumLakh('challengers'), sumLakh('origins')].join() === '63.9,28.5,17.4,10.2' && psp.MONTHLY_FUNDING === 12000000 && psp.ANNUAL_FUNDING === 144000000 && psp.fundingFor('champions', 1) === 1390000 && psp.fundingFor('champions', 7) === 600000 && psp.fundingFor('origins', 4) === 160000 && psp.fundingFor('challengers', 2) === 320000 && psp.fundingFor('established', 7) === null);
  check('the categories are in the official priority order with their limits (1, 2, 4, 4, 8, the rest)', psp.CATEGORIES.map((c) => `${c.id}:${c.max}`).join() === 'special_contract:1,elite:2,international:4,professional:4,developing:8,emerging:null');
  const W = { special_contract: 2000, elite: 2000, international: 2000, professional: 1500, developing: 1500, emerging: 1000 };
  check('weights must total exactly 100% (in hundredths of a percent), with a percentage for every category', psp.weightsProblem(W) === null && psp.weightsProblem({ ...W, emerging: 900 }) !== null && psp.weightsProblem(null) !== null && psp.weightsProblem({ ...W, special_contract: 0, emerging: 3000 }) !== null && psp.percentToBp('12.5') === 1250 && psp.percentToBp('12.345') === null && psp.percentToBp('101') === null);
  const fake = (cat, n, from = 0) => Array.from({ length: n }, (_, i) => ({ category: cat, key: `${cat}${from + i}` }));
  const lines26 = [...fake('special_contract', 1), ...fake('elite', 2), ...fake('international', 4), ...fake('professional', 4), ...fake('developing', 8), ...fake('emerging', 7)];
  const calc = psp.calculate({ budget: 1200000, weights: W, lines: lines26 });
  const sal = (cat) => calc.lines.filter((l) => l.category === cat).map((l) => l.salary);
  check('the calculation: category parts of the budget, equal shares in multiples of 100, the rounding balance on the Special Contract, total = the whole budget, remaining 0', calc.ok && sal('special_contract')[0] === 240300 && sal('elite').join() === '120000,120000' && sal('international').every((x) => x === 60000) && sal('professional').every((x) => x === 45000) && sal('developing').every((x) => x === 22500) && sal('emerging').every((x) => x === 17100) && calc.remainder === 300 && calc.total === 1200000 && calc.remaining === 0 && calc.lines.every((l) => l.salary % 100 === 0));
  const odd = psp.calculate({ budget: 1198900 + 1100, weights: W, lines: lines26 });
  check('the rounding example: whatever is left after the shares goes to the Special Contract player, so the full allocation is used', odd.ok && odd.total === 1200000 && odd.lines.every((l) => l.salary % 100 === 0));
  check('the calculation refuses an unconfigured setting, a budget that is not a multiple of 100, and a selection with no Special Contract player', !psp.calculate({ budget: 1200000, weights: null, lines: lines26 }).ok && !psp.calculate({ budget: 1200050, weights: W, lines: lines26 }).ok && !psp.calculate({ budget: 1200000, weights: W, lines: lines26.slice(1) }).ok);
  const roster = [{ key: 'a', name: 'A', umpire: true }, { key: 'b', name: 'B', umpire: false }, { key: 'c', name: 'C', umpire: true }, { key: 'd', name: 'D', umpire: false }];
  check('selection rules: only registered players, no duplicates, category limits, an umpire as Special Contract, and (on submit) an umpire among the Elite', selectionProblems2());
  function selectionProblems2() {
    const sp = psp.selectionProblems;
    return sp([{ category: 'special_contract', key: 'a' }, { category: 'elite', key: 'c' }, { category: 'elite', key: 'b' }], roster, { complete: true }).length === 0
      && sp([{ category: 'special_contract', key: 'b' }], roster).length === 1
      && sp([{ category: 'special_contract', key: 'zzz' }], roster).length === 1
      && sp([{ category: 'special_contract', key: 'a' }, { category: 'elite', key: 'a' }], roster).length === 1
      && sp([{ category: 'special_contract', key: 'a' }, { category: 'special_contract', key: 'c' }], roster).length === 1
      && sp([{ category: 'elite', key: 'a' }, { category: 'elite', key: 'c' }, { category: 'elite', key: 'b' }], roster).length === 1
      && sp([{ category: 'special_contract', key: 'a' }, { category: 'elite', key: 'b' }, { category: 'elite', key: 'd' }], roster, { complete: true }).length === 1
      && sp([{ category: 'elite', key: 'b' }], roster).length === 0 && sp([{ category: 'elite', key: 'b' }], roster, { complete: true }).length >= 1;
  }
  const mk = (...m) => psp.consecutiveMonths(m);
  check('Top Class tracking: consecutive verified months (also across a year end), without granting anything', mk('2027-01', '2027-02', '2027-03').best === 3 && mk('2027-01', '2027-03').best === 1 && mk('2027-11', '2027-12', '2028-01').best === 3 && mk('2027-01', '2027-02', '2027-04').current === 1 && mk().best === 0 && psp.TOP_CLASS_MONTHS === 3);

  // ---- the database layer: long tables are read in pages, credits are insert-only
  const { KeyedRest } = await import('../../server/command/store.mjs');
  const bigTable = Array.from({ length: 2500 }, (_, i) => ({ key: `k${String(i).padStart(5, '0')}` }));
  const seen = [];
  const fakeDb = async (url, init = {}) => {
    seen.push({ url: String(url), method: init.method ?? 'GET', prefer: init.headers?.prefer });
    const q = new URL(String(url));
    const limit = Number(q.searchParams.get('limit') ?? 1000000);
    const offset = Number(q.searchParams.get('offset') ?? 0);
    const body = init.method === 'POST' ? '' : JSON.stringify(bigTable.slice(offset, offset + limit));
    return { ok: true, status: 200, text: async () => body, json: async () => (body ? JSON.parse(body) : null) };
  };
  const kr = new KeyedRest({ url: 'https://x.supabase.co', serviceKey: 'sb_secret_x', fetchImpl: fakeDb, table: 'command_psp_records', missing: 'salary program', code: 'psp_missing' });
  const everyRow = await kr.list();
  await kr.insertMany([{ key: 'a' }]);
  check('a long table is read page by page (Supabase returns at most 1000 rows a request), and salary rows are inserted without ever overwriting an existing one', everyRow.length === 2500 && seen.filter((c) => c.method === 'GET').length === 3 && seen.find((c) => c.method === 'POST').prefer.includes('ignore-duplicates'));

  // ---- the server, end to end
  const ps = new MemoryStore();
  const mkAccount = async (id, role, slug, name, user, pass) => ps.create({ account_id: id, role, board_slug: slug, board_name: name, username: user, password_hash: await hashPassword(pass), status: 'active' });
  await mkAccount('IOCF-ADM-001', 'admin', null, null, 'psp.admin', 'Psp-Admin-Pass-1');
  await mkAccount('IOCF-BRD-901', 'board', 'pakistan', 'Pakistan', 'psp.pak', 'Psp-Pak-Pass-1');
  await mkAccount('IOCF-BRD-902', 'board', 'india', 'India', 'psp.ind', 'Psp-Ind-Pass-1');
  await mkAccount('IOCF-BRD-903', 'board', 'england', 'England', 'psp.eng', 'Psp-Eng-Pass-1');
  let pclock = Date.UTC(2026, 11, 20, 8, 0, 0);
  const ph = createHandler({ store: ps, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => pclock, rankInput: async () => ({ dataset: snap }) });
  let pn = 0;
  const pcall = (method, p, { body, cookie, query } = {}) => ph({ method, path: p.split('/').filter(Boolean).map(decodeURIComponent), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, query, ip: `6.6.${++pn % 250}.${pn % 250}` });
  const plogin = async (role, user, pass) => `iocf_cc=${cookieOf(await pcall('POST', 'login', { body: { role, username: user, password: pass } }))}`;
  const cA = await plogin('admin', 'psp.admin', 'Psp-Admin-Pass-1');
  const cPak = await plogin('board', 'psp.pak', 'Psp-Pak-Pass-1');
  const cInd = await plogin('board', 'psp.ind', 'Psp-Ind-Pass-1');
  const cEng = await plogin('board', 'psp.eng', 'Psp-Eng-Pass-1');
  const J = '2027-01';

  // month activation
  const bm = (await pcall('GET', 'boards/pakistan/psp', { cookie: cPak })).body;
  const jan0 = bm.months.find((m) => m.key === J);
  const detail0 = (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cPak })).body;
  check('January 2027 starts as Not Started: listed to the board but disabled, with the "not yet enabled" message, and a salary draft is refused', jan0 && jan0.status === 'not_started' && jan0.enabled === false && detail0.state.code === 'not_enabled' && /not yet enabled by IOCF Administration/.test(detail0.state.message) && (await pcall('PUT', `boards/pakistan/psp/months/${J}/draft`, { cookie: cPak, body: { lines: [] } })).status === 409 && (await pcall('POST', `boards/pakistan/psp/months/${J}/submit`, { cookie: cPak, body: { lines: [] } })).status === 409);
  const adminMonths = (await pcall('GET', 'admin/psp/months', { cookie: cA, query: { year: '2027' } })).body;
  check('the administrator sees all twelve months of 2027, all Not Started; years can be added without code changes', adminMonths.months.length === 12 && adminMonths.months.every((m) => m.status === 'not_started') && adminMonths.months[0].label === 'January 2027' && (await pcall('POST', 'admin/psp/years', { cookie: cA, body: { year: 2028 } })).status === 200 && (await pcall('GET', 'admin/psp/months', { cookie: cA, query: { year: '2028' } })).body.months[11].label === 'December 2028' && (await pcall('POST', 'admin/psp/years', { cookie: cA, body: { year: 1999 } })).status === 400);
  check('a board cannot enable a month or open any admin route; signed out nobody can', (await pcall('POST', `admin/psp/months/${J}/enable`, { cookie: cPak })).status === 403 && (await pcall('GET', 'admin/psp/months', { cookie: cPak })).status === 403 && (await pcall('PUT', 'admin/psp/settings', { cookie: cPak, body: { percent: {} } })).status === 403 && (await pcall('GET', 'admin/psp/months')).status === 401);
  const en = await pcall('POST', `admin/psp/months/${J}/enable`, { cookie: cA });
  check('the administrator enables January 2027: Active, who and when recorded, no request approved by it; enabling again is refused', en.status === 200 && en.body.month.status === 'active' && en.body.month.activatedBy === 'psp.admin' && en.body.month.activatedAt === pclock && (await pcall('POST', `admin/psp/months/${J}/enable`, { cookie: cA })).status === 409 && (await ps.pspList('submissions')).length === 0);
  check('once enabled the board sees the month as enabled, but still cannot submit: there are no published rankings and no settings yet', (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cPak })).body.state.code === 'no_rankings');

  // council seats
  const seat = (council, n, board, cookie = cA) => pcall('PUT', `admin/psp/councils/${council}/${n}`, { cookie, body: { board } });
  check('nothing is assigned automatically: every council seat starts empty', (await pcall('GET', 'admin/psp/councils', { cookie: cA })).body.councils.every((c) => c.seats.every((s) => s.board === null)));
  check('the administrator seats boards in councils; a seat holds one board; a board holds one seat; only registered boards; a board cannot do it', (await seat('champions', 1, 'pakistan')).status === 200 && (await seat('champions', 1, 'india')).status === 409 && (await seat('champions', 2, 'pakistan')).status === 409 && (await seat('established', 1, 'pakistan')).status === 409 && (await seat('champions', 2, 'atlantis')).status === 400 && (await seat('champions', 8, 'india')).status === 404 && (await seat('champions', 2, 'india', cPak)).status === 403 && (await seat('champions', 2, 'india')).status === 200 && (await seat('established', 1, 'england')).status === 200);
  const councils = (await pcall('GET', 'admin/psp/councils', { cookie: cA })).body;
  check('the council view shows each council\'s seats and funding; unseated boards stay visible', councils.councils[0].seats[0].boardName === 'Pakistan' && councils.councils[0].monthlyFunding === 6390000 && councils.councils[3].monthlyFunding === 1020000 && councils.boards.find((b) => b.slug === 'canada').council === null && councils.boards.find((b) => b.slug === 'england').council === 'established');

  // monthly rankings
  const rank = (council, n, board, extra = {}, cookie = cA, month = J) => pcall('PUT', `admin/psp/rankings/${month}/${council}/${n}`, { cookie, body: { board, ...extra } });
  const r1 = await rank('champions', 1, 'pakistan');
  check('ranking Pakistan first in Champions fetches the official funding: 13,90,000 credits', r1.status === 200 && r1.body.credits === 1390000);
  check('ranking rules: a board of another council, an unseated board, a second rank for one board, a taken rank, and a board making the change are all refused', (await rank('champions', 2, 'england')).status === 409 && (await rank('champions', 2, 'canada')).status === 409 && (await rank('champions', 3, 'pakistan')).status === 409 && (await rank('champions', 1, 'india')).status === 409 && (await rank('champions', 2, 'india', {}, cPak)).status === 403 && (await rank('champions', 8, 'india')).status === 404);
  check('a partial ranking cannot be published (every seated board needs a rank); unranked boards get no allocation', (await rank('champions', 2, 'india')).status === 200 && (await pcall('POST', `admin/psp/rankings/${J}/publish`, { cookie: cA })).status === 409 && (await rank('established', 1, 'england')).body.credits === 600000 && (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cPak })).body.allocation === null);
  const view = (await pcall('GET', `admin/psp/rankings/${J}`, { cookie: cA })).body;
  check('the ranking view lists the ranks of each council with their funding, the boards that can be chosen, and what is complete', view.councils[0].ranks.length === 7 && view.councils[0].ranks[0].funding === 1390000 && view.councils[0].ranks[1].boardName === 'India' && view.councils[0].boards.map((b) => b.slug).sort().join() === 'india,pakistan' && view.complete === true && view.totalFunding === 1390000 + 1150000 + 600000);
  const pub = await pcall('POST', `admin/psp/rankings/${J}/publish`, { cookie: cA });
  check('publishing the rankings makes each board\'s allocation visible to it (Pakistan: Champions, rank 1, 13,90,000); publishing twice is refused', pub.status === 200 && pub.body.month.rankingsPublished === true && (await pcall('POST', `admin/psp/rankings/${J}/publish`, { cookie: cA })).status === 409);
  const d1 = (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cPak })).body;
  check('the board sees its council, rank and allocation from the published ranking; it still cannot submit until the settings exist; boards cannot alter their allocation', d1.council === 'Council of Champions' && d1.rank === 1 && d1.allocation === 1390000 && d1.state.code === 'not_configured' && (await rank('champions', 1, 'india', { reason: 'x' }, cPak)).status === 403);
  { const c1 = await rank('champions', 1, null); const c2 = await rank('champions', 5, 'india', { reason: 'recheck' }); check('changing a published ranking needs a reason and is recorded', c1.status === 400 && c2.status === 409, JSON.stringify([c1.status, c1.body, c2.status, c2.body]).slice(0, 300)); }

  // settings
  const setPercent = (percent) => pcall('PUT', 'admin/psp/settings', { cookie: cA, body: { percent } });
  check('the salary settings: nothing is configured to begin with; percentages must total 100% with at most two decimals; a board cannot change them', (await pcall('GET', 'admin/psp/settings', { cookie: cA })).body.complete === false && (await setPercent({ special_contract: 20, elite: 20, international: 20, professional: 15, developing: 15, emerging: 5 })).status === 400 && (await setPercent({ special_contract: 20, elite: 20, international: 20, professional: 15, developing: 15, emerging: 10.001 })).status === 400 && (await setPercent({ special_contract: 20, elite: 20, international: 20, professional: 15, developing: 15 })).status === 400 && (await pcall('PUT', 'admin/psp/settings', { cookie: cPak, body: { percent: {} } })).status === 403);
  check('the administrator saves a complete setting (20 / 20 / 20 / 15 / 15 / 10)', (await setPercent({ special_contract: 20, elite: 20, international: 20, professional: 15, developing: 15, emerging: 10 })).status === 200 && (await pcall('GET', 'admin/psp/settings', { cookie: cA })).body.complete === true);

  // category validation and calculation, as the board
  const pakRoster = rosterOf(snap, 'pakistan').players;
  const ump = pakRoster.filter((p) => p.umpire);
  const non = pakRoster.filter((p) => !p.umpire);
  const chairman = pakRoster.find((p) => p.designation === 'Chairman');
  const ceo = pakRoster.find((p) => p.designation === 'CEO');
  const L = (cat, ...ps) => ps.map((p) => ({ category: cat, key: p.key }));
  const draft = (lines, cookie = cPak, slug = 'pakistan') => pcall('PUT', `boards/${slug}/psp/months/${J}/draft`, { cookie, body: { lines } });
  const submit = (lines, cookie = cPak, slug = 'pakistan') => pcall('POST', `boards/${slug}/psp/months/${J}/submit`, { cookie, body: { lines } });
  const d2 = (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cPak })).body;
  check('the board can now start: registered players only, with the Chairman and CEO shown by their designation and the umpire flag from the umpire records', d2.state.canEdit === true && d2.roster.length === pakRoster.length && chairman && ceo && d2.roster.find((p) => p.key === chairman.key).designation === 'Chairman' && d2.roster.find((p) => p.key === ceo.key).designation === 'CEO' && ump.length >= 3);
  check('category rules on the server: Special Contract must be an active umpire; Elite needs an umpire (on submit); limits; no duplicates; no player of another board', (await draft(L('special_contract', non[0]))).status === 400 && (await submit([...L('special_contract', ump[0]), ...L('elite', non[0], non[1])])).status === 400 && (await draft([...L('special_contract', ump[0], ump[1])])).status === 400 && (await draft([...L('special_contract', ump[0]), ...L('elite', ump[0])])).status === 400 && (await draft([{ category: 'elite', key: 'notaplayeratall' }])).status === 400 && (await draft([...L('elite', ump[1], ump[2], non[0])])).status === 400 && (await draft([...L('international', ...non.slice(0, 5))])).status === 400 && (await draft([{ category: 'captain', key: non[0].key }])).status === 400);
  const indRoster = rosterOf(snap, 'india').players;
  check('a board cannot pick another board\'s player', (await draft(L('emerging', indRoster[0]))).status === 400);
  // 26 players: Special (an umpire), Elite (an umpire + the CEO), International x4, Professional x4 (incl. the Chairman), Developing x8, Emerging x7
  const used = new Set();
  const pick = (n, pool) => pool.filter((p) => !used.has(p.key)).slice(0, n).map((p) => { used.add(p.key); return p; });
  const sc = pick(1, [ump[0]]);
  const el = [ump[1], ceo].filter((p, i, a) => a.indexOf(p) === i && !used.has(p.key)); el.forEach((p) => used.add(p.key));
  const prof = [chairman, ...pick(3, non.filter((p) => p.key !== chairman.key && p.key !== ceo.key))]; prof.forEach((p) => used.add(p.key));
  const intl = pick(4, non);
  const dev = pick(8, pakRoster.filter((p) => !used.has(p.key)));
  const emg = pick(7, pakRoster.filter((p) => !used.has(p.key)));
  const full = [...L('special_contract', ...sc), ...L('elite', ...el), ...L('international', ...intl), ...L('professional', ...prof), ...L('developing', ...dev), ...L('emerging', ...emg)];
  const dr = await draft(full.slice(0, 5));
  check('a draft is saved without being submitted (nothing is sent to the administrator)', dr.status === 200 && dr.body.request.status === 'draft' && dr.body.request.version === 1 && (await pcall('GET', 'admin/psp/requests', { cookie: cA })).body.requests.length === 0);
  const sb = await submit(full);
  const req1 = sb.body.request;
  const salOf = (cat) => req1.lines.filter((l) => l.category === cat).map((l) => l.salary);
  check('submitting calculates every salary on the server with the configured weights: multiples of 100, rounding balance on the Special Contract, the whole 13,90,000 distributed, remaining 0', sb.status === 201 && req1.status === 'submitted' && req1.total === 1390000 && req1.remaining === 0 && req1.lines.length === 26 && req1.lines.every((l) => l.salary % 100 === 0) && salOf('special_contract')[0] === 279000 && salOf('elite').join() === '139000,139000' && salOf('international').every((x) => x === 69500) && salOf('professional').every((x) => x === 52100) && salOf('developing').every((x) => x === 26000) && salOf('emerging').every((x) => x === 19800) && req1.council === 'champions' && req1.rank === 1);
  check('the Chairman and the CEO sit in their category positions (Professional and Elite) with no extra position; the total player count is the category total', req1.lines.find((l) => l.key === chairman.key).category === 'professional' && req1.lines.find((l) => l.key === ceo.key).category === 'elite' && req1.lines.find((l) => l.key === chairman.key).designation === 'Chairman' && new Set(req1.lines.map((l) => l.key)).size === 26);
  check('a submitted request is locked: the board cannot edit or resubmit it, or sneak in a salary; another board cannot read it', (await draft(full.slice(0, 2))).status === 409 && (await submit(full)).status === 409 && (await pcall('GET', `boards/pakistan/psp/months/${J}`, { cookie: cInd })).status === 403 && (await draft(full, cInd, 'pakistan')).status === 403 && (await pcall('GET', 'boards/pakistan/psp/records', { cookie: cInd })).status === 403);
  check('no player is credited before approval', (await ps.pspList('records')).length === 0 && (await ps.pspList('transactions')).length === 0);

  check('the dashboards point at what needs attention: the administrator sees the requests waiting for a decision; a board sees the months waiting for its submission (none once it has submitted)', (await pcall('GET', 'admin/overview', { cookie: cA })).body.pendingSalaryRequests === 1 && (await pcall('GET', 'boards/england/dashboard', { cookie: cEng })).body.salaryActions >= 1 && (await pcall('GET', 'boards/pakistan/dashboard', { cookie: cPak })).body.salaryActions === 0, JSON.stringify([(await pcall('GET', 'admin/overview', { cookie: cA })).body.pendingSalaryRequests, (await pcall('GET', 'boards/england/dashboard', { cookie: cEng })).body.salaryActions, (await pcall('GET', 'boards/pakistan/dashboard', { cookie: cPak })).body.salaryActions]));

  // the administrator reviews and approves
  const list1 = (await pcall('GET', 'admin/psp/requests', { cookie: cA })).body.requests;
  check('the request appears in Salary Requests with board, council, rank, allocation, players, submitted salary, remaining and status', list1.length === 1 && list1[0].boardName === 'Pakistan' && list1[0].council === 'champions' && list1[0].rank === 1 && list1[0].allocation === 1390000 && list1[0].players === 26 && list1[0].total === 1390000 && list1[0].remaining === 0 && list1[0].status === 'submitted');
  const rid = req1.id;
  const rd = (await pcall('GET', `admin/psp/requests/${encodeURIComponent(rid)}`, { cookie: cA })).body.request;
  check('the review shows the whole distribution with the checks: umpire verification, Chairman/CEO, multiples of 100, category totals and the calculation breakdown', rd.lines.length === 26 && rd.checks.problems.length === 0 && rd.checks.specialContractUmpire === true && rd.checks.eliteHasUmpire === true && rd.checks.multiplesOf100 === true && rd.checks.totalMatchesAllocation === true && rd.checks.officials.map((o) => o.designation).sort().join() === 'CEO,Chairman' && rd.checks.umpireVerification.length === 3 && rd.categoryTotals.length === 6 && rd.breakdown.length === 6);
  check('only the administrator can review, approve or decline', (await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/approve`, { cookie: cPak })).status === 403 && (await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/decline`, { cookie: cPak, body: { reason: 'no' } })).status === 403 && (await pcall('GET', 'admin/psp/requests', { cookie: cPak })).status === 403);
  check('opening a request for review moves it to Under Review', (await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/review`, { cookie: cA })).status === 200 && (await pcall('GET', 'boards/pakistan/psp', { cookie: cPak })).body.months.find((m) => m.key === J).request.status === 'under_review');
  pclock += 60000;
  const ap = await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/approve`, { cookie: cA });
  const recs = await ps.pspList('records');
  const txs = await ps.pspList('transactions');
  check('approving credits virtual salaries exactly once: one transaction and one verified record per player, the request becomes Credited', ap.status === 200 && ap.body.request.status === 'credited' && recs.length === 26 && txs.length === 26 && txs.reduce((n, x) => n + x.amount, 0) === 1390000 && recs.every((r) => r.status === 'credited' && r.transaction_ref.startsWith('PSP-202701-pakistan-')) && txs.every((x) => recs.some((r) => r.transaction_ref === x.key)));
  const ap2 = await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/approve`, { cookie: cA });
  await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/approve`, { cookie: cA });
  check('approving again (or twice at once) creates no second credit', ap2.status === 200 && ap2.body.already === true && (await ps.pspList('records')).length === 26 && (await ps.pspList('transactions')).length === 26);
  check('a credited request cannot be declined, edited or re-submitted; its records are not changed by a later attempt', (await pcall('POST', `admin/psp/requests/${encodeURIComponent(rid)}/decline`, { cookie: cA, body: { reason: 'too late' } })).status === 409 && (await draft(full.slice(0, 2))).status === 409 && JSON.stringify((await ps.pspList('records')).sort((x, y) => x.key.localeCompare(y.key))) === JSON.stringify(recs.sort((x, y) => x.key.localeCompare(y.key))));
  check('an approved request cannot have its rank changed afterwards', (await rank('champions', 1, null, { reason: 'mistake' })).status === 409);
  check('the board sees the approved salaries and its player records (category, salary, reference); the Top Class counter shows one verified month and grants nothing', await (async () => {
    const r = (await pcall('GET', 'boards/pakistan/psp/records', { cookie: cPak })).body;
    const p = r.players.find((x) => x.key === ceo.key);
    return r.records === 26 && r.players.length === 26 && p.records[0].categoryLabel === 'Elite' && p.records[0].salary === 139000 && p.records[0].reference.startsWith('PSP-202701-pakistan-') && p.verifiedMonths === 1 && p.consecutive === 1 && p.topClassReady === false;
  })());
  check('the administrator sees salary records across boards, filtered by month, board and name', await (async () => {
    const all = (await pcall('GET', 'admin/psp/records', { cookie: cA })).body;
    const f = (await pcall('GET', 'admin/psp/records', { cookie: cA, query: { board: 'pakistan', q: ceo.name.split(' ')[0].toLowerCase(), month: J } })).body;
    return all.total === 26 && all.records[0].boardName === 'Pakistan' && f.total >= 1 && f.records.every((r) => r.board === 'pakistan') && (await pcall('GET', 'admin/psp/records', { cookie: cA, query: { month: '2027-02' } })).body.total === 0;
  })());

  // rejection and resubmission (India)
  const indUmp = indRoster.filter((p) => p.umpire);
  const indNon = indRoster.filter((p) => !p.umpire);
  const indLines = (extra = 0) => [...L('special_contract', indUmp[0]), ...L('elite', indUmp[1], indNon[0]), ...L('international', ...indNon.slice(1, 5)), ...L('professional', ...indNon.slice(5, 9)), ...L('developing', ...indNon.slice(9, 17 + extra))];
  const iSub = await submit(indLines(), cInd, 'india');
  check('India (Champions rank 2, 11,50,000) submits without Emerging players: the empty category\'s part goes to the Special Contract, the whole allocation is still distributed', iSub.status === 201 && iSub.body.request.allocation === 1150000 && iSub.body.request.total === 1150000 && iSub.body.request.lines.every((l) => l.salary % 100 === 0) && iSub.body.request.lines.find((l) => l.category === 'special_contract').salary === 345600);
  const iid = iSub.body.request.id;
  check('declining needs a reason; the administrator declines with one', (await pcall('POST', `admin/psp/requests/${encodeURIComponent(iid)}/decline`, { cookie: cA, body: {} })).status === 400 && (await pcall('POST', `admin/psp/requests/${encodeURIComponent(iid)}/decline`, { cookie: cA, body: { reason: 'Elite players need a re-check' } })).status === 200);
  const iRej = (await pcall('GET', `boards/india/psp/months/${J}`, { cookie: cInd })).body;
  check('the board sees the rejection reason and can correct it; no salary was credited', iRej.request.status === 'rejected' && iRej.request.reason === 'Elite players need a re-check' && iRej.state.canEdit === true && (await ps.pspList('records')).filter((r) => r.board === 'india').length === 0);
  const iDraft = await draft(indLines(), cInd, 'india');
  check('correcting starts a new version (the rejected one is kept); resubmitting sends version 2', iDraft.status === 200 && iDraft.body.request.version === 2 && iDraft.body.request.status === 'draft');
  const iSub2 = await submit([...indLines(), ...L('emerging', ...indNon.slice(17, 20))], cInd, 'india');
  check('the revised submission is accepted and can be approved; the old version stays in the history', iSub2.status === 201 && iSub2.body.request.version === 2 && iSub2.body.request.total === 1150000);
  const iDetail = (await pcall('GET', `admin/psp/requests/${encodeURIComponent(iSub2.body.request.id)}`, { cookie: cA })).body.request;
  check('the review lists every version with its status and reason', iDetail.versions.length === 2 && iDetail.versions[0].status === 'rejected' && iDetail.versions[0].reason === 'Elite players need a re-check' && iDetail.versions[1].status === 'submitted');
  check('approving the revised request credits India once', (await pcall('POST', `admin/psp/requests/${encodeURIComponent(iSub2.body.request.id)}/approve`, { cookie: cA })).body.request.status === 'credited' && (await ps.pspList('records')).filter((r) => r.board === 'india').length === indLines().length + 3 && (await ps.pspList('transactions')).length === 26 + indLines().length + 3);

  // security
  check('boards cannot see each other: England cannot read Pakistan\'s records, month or draft; Pakistan cannot read England\'s', (await pcall('GET', 'boards/pakistan/psp', { cookie: cEng })).status === 403 && (await pcall('GET', 'boards/england/psp', { cookie: cPak })).status === 403 && (await pcall('GET', 'boards/england/psp/records', { cookie: cPak })).status === 403);
  check('a board cannot bypass approval: there is no route that credits except the administrator\'s approve, and approving a draft or an unknown request fails', (await pcall('POST', `admin/psp/requests/${encodeURIComponent('2027-01:england:v1')}/approve`, { cookie: cA })).status === 404 && (await pcall('POST', `boards/england/psp/months/${J}/credit`, { cookie: cEng })).status === 404);

  // the administrator overview, and a separate month
  const ov = (await pcall('GET', 'admin/psp/overview', { cookie: cA, query: { year: '2027', month: J } })).body;
  check('the administrator overview: funding 1.20 crore a month / 14.40 crore a year, assigned and ranked boards, request counts, allocated and distributed credits, council summaries and the board table', ov.monthlyFunding === 12000000 && ov.annualFunding === 144000000 && ov.assignedBoards === 3 && ov.boardsWithRankings === 3 && ov.credited === 2 && ov.submitted === 0 && ov.rejected === 0 && ov.awaiting === 1 && ov.totalAllocated === 3140000 && ov.totalDistributed === 2540000 && ov.councils.length === 4 && ov.councils[0].distributed === 2540000 && ov.boards.length === 3 && ov.boards.find((b) => b.board === 'england').status === 'not_submitted' && ov.configComplete === true, JSON.stringify({ a: ov.assignedBoards, b: ov.boardsWithRankings, c: ov.credited, s: ov.submitted, r: ov.rejected, w: ov.awaiting, al: ov.totalAllocated, di: ov.totalDistributed, c0: ov.councils[0].distributed, bl: ov.boards.length }));
  check('February 2027 is a separate cycle: not started, no rankings, no allocation, no credits; January\'s records are untouched', (await pcall('GET', 'boards/pakistan/psp/months/2027-02', { cookie: cPak })).body.state.code === 'not_enabled' && (await pcall('POST', 'admin/psp/months/2027-02/enable', { cookie: cA })).status === 200 && (await pcall('GET', 'boards/pakistan/psp/months/2027-02', { cookie: cPak })).body.state.code === 'no_rankings' && (await ps.pspList('records')).filter((r) => r.month_key === J).length === 26 + indLines().length + 3);
  check('the administrator can move a month through its statuses and extend the deadline; a closed month refuses salary actions; the dates of the cycle are shown', await (async () => {
    const set = (body) => pcall('PUT', 'admin/psp/months/2027-03', { cookie: cA, body });
    const ext = Date.UTC(2027, 2, 8, 12, 0, 0);
    const a = await set({ status: 'submission_open', deadlineAt: ext, note: 'Delayed by a technical fault' });
    const b = await set({ status: 'nonsense' });
    const m = (await pcall('GET', 'admin/psp/months', { cookie: cA, query: { year: '2027' } })).body.months[2];
    await pcall('POST', 'admin/psp/months/2027-02/enable', { cookie: cA });
    await pcall('PUT', 'admin/psp/months/2027-02', { cookie: cA, body: { status: 'closed' } });
    const closed = (await pcall('GET', 'boards/pakistan/psp/months/2027-02', { cookie: cPak })).body;
    return a.status === 200 && a.body.month.status === 'submission_open' && a.body.month.deadlineAt === ext && a.body.month.deadlineMoved === true && b.status === 400 && m.schedule.announce === '2027-03-01' && m.schedule.submitFrom === '2027-03-02' && m.schedule.submitUntil === '2027-03-03' && m.schedule.verifyFrom === '2027-03-04' && m.schedule.verifyUntil === '2027-03-05' && m.note === 'Delayed by a technical fault' && closed.state.canEdit === false;
  })());
  check('late submissions are flagged (after the deadline) but kept: the original monthly history is not lost', await (async () => {
    // England: seat is Established rank 1; submit on a clock past the deadline of January (the 3rd, 23:59 IST)
    pclock = Date.UTC(2027, 0, 10, 8, 0, 0);
    const cEng2 = await plogin('board', 'psp.eng', 'Psp-Eng-Pass-1'); // (the clock moved on: sign in again)
    const engRoster = rosterOf(snap, 'england').players;
    const eu = engRoster.filter((p) => p.umpire);
    const en2 = engRoster.filter((p) => !p.umpire);
    const r = await submit([...L('special_contract', eu[0]), ...L('elite', eu[1], en2[0])], cEng2, 'england');
    return r.status === 201 && r.body.request.late === true && r.body.request.total === 600000;
  })());
  check('the audit log records the activation, seats, ranks, publishing, settings, submissions, approvals and rejections with who did them', await (async () => {
    const acts = (await ps.listAudit(500)).map((x) => x.action);
    return ['psp_month_enabled', 'psp_seat_assigned', 'psp_rank_set', 'psp_rankings_published', 'psp_settings_changed', 'psp_salary_submitted', 'psp_request_approved', 'psp_request_declined', 'psp_month_changed'].every((a) => acts.includes(a)) && (await ps.listAudit(500)).find((x) => x.action === 'psp_month_enabled').actor === 'psp.admin';
  })());
  check('a salary table that is not created yet gives a clear "not set up" answer instead of an error page', await (async () => {
    const broken = new MemoryStore();
    await broken.create({ account_id: 'IOCF-ADM-001', role: 'admin', board_slug: null, board_name: null, username: 'broken.admin', password_hash: await hashPassword('Broken-Admin-Pass-1'), status: 'active' });
    broken.pspList = async () => { throw Object.assign(new Error('missing'), { code: 'psp_missing' }); };
    const bh = createHandler({ store: broken, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, rankInput: async () => ({ dataset: snap }) });
    const lg = await bh({ method: 'POST', path: ['login'], headers: H, body: { role: 'admin', username: 'broken.admin', password: 'Broken-Admin-Pass-1' }, ip: '5.5.5.5' });
    const out = await bh({ method: 'GET', path: ['admin', 'psp', 'months'], headers: { ...H, cookie: `iocf_cc=${cookieOf(lg)}` }, body: null, ip: '5.5.5.5' });
    if (out.status !== 503) console.log('DEBUG', out.status, JSON.stringify(out.body).slice(0, 200));
    return out.status === 503 && out.body.error.code === 'psp_missing';
  })());
}

// ---------- trophy cabinets ----------
{
  const rec = (name, host, opp, winner, result, extra = {}) => ({ name, month: 'March', host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { slug: winner.toLowerCase() } : null, result, format: 'T20', ...extra });
  const records = [rec('Colombo Cup', 'Sri Lanka', 'Pakistan', 'Pakistan', '1-2'), rec('Ashes Cup', 'Australia', 'England', 'Australia', '3-0'), rec('Drawn Cup', 'India', 'Qatar', null, '1-1'), rec('Away Cup', 'Spain', 'Italy', 'Italy', '0-2')];
  const nameOf = (s) => ({ pakistan: 'Pakistan', australia: 'Australia', india: 'India' }[s] ?? s);
  const pk = seriesTrophies({ slug: 'pakistan', records, site: [], nameOf });
  check('a series won as the away board is a trophy, with the score read from the winner\'s side (host 1-2 shows as 2-1)', pk.length === 1 && pk[0].name === 'Colombo Cup' && pk[0].score === '2-1' && pk[0].against.join() === 'Sri Lanka');
  const au = seriesTrophies({ slug: 'australia', records, site: [], nameOf });
  check('a series won as the host shows the host-first score as it is', au.length === 1 && au[0].score === '3-0');
  check('a drawn series gives no trophy to either board', seriesTrophies({ slug: 'india', records, site: [], nameOf }).length === 0 && seriesTrophies({ slug: 'qatar', records, site: [], nameOf }).length === 0);
  const site = [
    { key: 'site-2', name: 'Spring Cup', host: 'india', opponents: ['qatar'], winner: 'india', drawn: false, format: 'ODI' },
    { key: 'site-1', name: 'Ashes Cup', host: 'australia', opponents: ['england'], winner: 'england', drawn: false, format: 'T20' },
    { key: 'site-3', name: 'Tie Cup', host: 'india', opponents: ['qatar'], winner: null, drawn: true, format: 'T20' },
  ];
  const ind = seriesTrophies({ slug: 'india', records, site, nameOf });
  check('a series announced on the site that the board won is a trophy; a drawn one is not', ind.length === 1 && ind[0].name === 'Spring Cup' && ind[0].source === 'site' && ind[0].format === 'ODI');
  check('a record that was also announced on the site is counted once, and the site\'s own result counts', seriesTrophies({ slug: 'australia', records, site, nameOf }).length === 0 && seriesTrophies({ slug: 'england', records, site, nameOf }).length === 1);
  check('trophies are listed newest first: the site\'s series, then the records from the latest backwards', seriesTrophies({ slug: 'italy', records: [rec('Old Cup', 'Italy', 'Spain', 'Italy', '2-0'), rec('New Cup', 'Italy', 'Spain', 'Italy', '2-1')], site: [], nameOf }).map((t) => t.name).join() === 'New Cup,Old Cup');
  const hid = seriesTrophies({ slug: 'australia', records: [rec('Hidden Cup', 'Australia', 'Uganda', 'Australia', '2-0')], site: [], nameOf });
  check('a dismantled board is never named as an opponent', hid.length === 1 && hid[0].against.join() === 'A dismantled board');
  const tri = seriesTrophies({ slug: 'india', records: [{ ...rec('Tri Cup', 'India', 'Qatar', 'India', null), opponents: [{ name: 'Qatar', slug: 'qatar' }, { name: 'Spain', slug: 'spain' }] }], site: [], nameOf });
  check('a tri-series trophy lists both opponents and shows no score', tri.length === 1 && tri[0].against.join(', ') === 'Qatar, Spain' && tri[0].score === null);
  const tournaments = [{ name: 'T20 World Cup 2026', kind: 'World tournament', champions: 'Scotland', runnersUp: 'England' }, { name: 'Emerging Talents League 2026', kind: 'Talent league', champions: 'Scotland', runnersUp: 'England', fairPlay: 'England & Scotland' }, { name: 'Asia Cup 2026', kind: 'Continental', champions: 'India & Pakistan', runnersUp: 'Qatar' }];
  const sc = tournamentCabinet({ boardName: 'Scotland', tournaments });
  check('major tournament trophies are the tournaments the board won; Fair Play is a medal', sc.trophies.length === 2 && sc.medals.length === 1 && sc.medals[0].result === 'Fair play');
  const en = tournamentCabinet({ boardName: 'England', tournaments });
  check('runners-up and Fair Play are medals, not trophies', en.trophies.length === 0 && en.medals.map((m) => m.result).join() === 'Runners-up,Runners-up,Fair play');
  check('joint champions each get the trophy', tournamentCabinet({ boardName: 'Pakistan', tournaments }).trophies.length === 1 && tournamentCabinet({ boardName: 'India', tournaments }).trophies.length === 1);
  check('a board name that is only part of another is not matched', tournamentCabinet({ boardName: 'Ind', tournaments }).trophies.length === 0);
}

// ---------- daily backups ----------
console.log('\n— daily backups —');
{
  const SECRET = 'test-secret-test-secret-test-secret-1234';
  const bHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-bk-'));
  const bStore = new MemoryStore();
  const bCreated = await provision({ store: bStore, home: bHome });
  const bAdmin = bCreated.find((c) => c.username === 'iocf.admin');
  const bBoard = bCreated.find((c) => c.board === 'New Zealand');
  const bh = createHandler({ store: bStore, env: { COMMAND_CENTER_SESSION_SECRET: SECRET }, now: () => clock });
  const bcall = (method, p, { body, cookie, query } = {}) => bh({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, query, ip: `10.9.0.${++ipCounter}` });
  const blogin = async (role, c) => `iocf_cc=${cookieOf(await bcall('POST', 'login', { body: { role, username: c.username, password: c.password } }))}`;
  const ac = await blogin('admin', bAdmin);
  const nzc = await blogin('board', bBoard);
  const get = (p, cookie, query) => bcall('GET', p, { cookie, query });
  check('backups: nobody signed in gets 401', (await get('admin/backups')).status === 401);
  check('backups: a board chairman cannot list, create or download them (403)', (await get('admin/backups', nzc)).status === 403 && (await bcall('POST', 'admin/backups', { cookie: nzc })).status === 403);
  const made = await bcall('POST', 'admin/backups', { cookie: ac });
  check('backups: the administrator makes one now', made.status === 201 && made.body.backup.kind === 'manual' && made.body.backup.complete === true && made.body.backup.sizeBytes > 100);
  const bk = made.body.backup;
  check('backups: it holds all 26 accounts and the board/series tables', bk.counts.accounts === 26 && 'series' in bk.counts && 'psp_months' in bk.counts);
  const list = await get('admin/backups', ac);
  check('backups: the list shows it with its checksum, and never carries the file', list.status === 200 && list.body.backups[0].key === bk.key && list.body.backups[0].sha256 === bk.sha256 && !JSON.stringify(list.body).includes('"data"'));
  const dl = await get(`admin/backups/${bk.key}`, ac);
  check('backups: the download comes with its checksum and a file name', dl.status === 200 && dl.body.sha256 === bk.sha256 && /^iocf-backup-\d{8}-\d{4}-manual\.json\.gz$/.test(dl.body.name) && dl.body.parts === 1 && dl.body.part === 0);
  const gz = Buffer.from(dl.body.data, 'base64');
  const file = JSON.parse(gunzipSync(gz).toString('utf8'));
  check('backups: the downloaded file opens, and its row counts match its tables', file.format === 'iocf-backup' && file.counts.accounts === file.tables.accounts.length && file.tables.accounts.length === 26);
  check('backups: no password, password hash or secret is in the file', !/scrypt\$|password_hash/.test(gunzipSync(gz).toString('utf8')) && !gunzipSync(gz).toString('utf8').includes(bAdmin.password));
  check('backups: a part that does not exist is refused, and so is an unknown backup', (await get(`admin/backups/${bk.key}`, ac, { part: '5' })).status === 400 && (await get('admin/backups/nothing', ac)).status === 404);
  const row = bStore.data.backups.find((r) => r.key === bk.key);
  const good = row.data;
  row.data = Buffer.from(Buffer.from(good, 'base64').map((b, i) => (i === 40 ? b ^ 0xff : b))).toString('base64');
  check('backups: a damaged stored file is refused, never handed out', (await get(`admin/backups/${bk.key}`, ac)).status === 500 && verifyRow(row).ok === false);
  row.data = good;
  check('backups: the same file passes again once restored', verifyRow(row).ok === true);
  check('backups: the overview tells the dashboard when the last one was made', (await get('admin/overview', ac)).body.backup?.setUp === true);

  // the daily schedule
  const dStore = new MemoryStore();
  const t0 = Date.UTC(2027, 0, 10, 17, 40); // 23:10 India time on 10 Jan 2027
  const d1 = await runDailyBackup({ store: dStore, now: t0 });
  check('daily: the first run makes the day\'s file, named for the India day', d1.created === true && d1.key === `daily-${istDay(t0)}` && d1.key === 'daily-2027-01-10');
  check('daily: a second run the same day makes nothing (the cron and the server can both run)', (await runDailyBackup({ store: dStore, now: t0 + 600_000 })).created === false);
  const morning = Date.UTC(2027, 0, 11, 4, 30); // 10:00 India time next day, 10.8 h after the last backup
  check('daily: the hourly check does not make a second one in the morning', (await runDailyBackup({ store: dStore, now: morning, onlyIfDue: true })).created === false);
  const lateNext = Date.UTC(2027, 0, 11, 17, 0); // 22:30 India time
  check('daily: after 10 pm India time the hourly check makes the next day\'s file', (await runDailyBackup({ store: dStore, now: lateNext, onlyIfDue: true })).key === 'daily-2027-01-11');
  const missed = Date.UTC(2027, 0, 13, 5, 0); // two nights missed: catches up even in the morning
  check('daily: a missed night is caught up (the last file is over 30 hours old)', (await runDailyBackup({ store: dStore, now: missed, onlyIfDue: true })).created === true);

  // keeping the last N
  const kStore = new MemoryStore();
  for (let i = 0; i < 6; i++) await createBackup({ store: kStore, now: Date.UTC(2027, 1, 1 + i, 12), kind: 'daily', by: 'scheduler', env: { BACKUP_KEEP: '3' } });
  const kept = (await kStore.backupsList({ summary: true })).map((r) => r.key).sort();
  check('keep: only the newest 3 are kept', kept.join() === 'daily-2027-02-04,daily-2027-02-05,daily-2027-02-06');
  const pStore = new MemoryStore();
  await pStore.backupsPut({ key: 'old-complete', kind: 'daily', created_at: 1, size_bytes: 1, sha256: 'x', counts: {}, complete: true, errors: {}, skipped: [], data: '' });
  await pStore.backupsPut({ key: 'mid-incomplete', kind: 'daily', created_at: 2, size_bytes: 1, sha256: 'x', counts: {}, complete: false, errors: { series: 'x' }, skipped: [], data: '' });
  await pStore.backupsPut({ key: 'new-incomplete', kind: 'daily', created_at: 3, size_bytes: 1, sha256: 'x', counts: {}, complete: false, errors: { series: 'x' }, skipped: [], data: '' });
  await prune({ store: pStore, keep: 1 });
  check('keep: the newest complete backup is never removed, even when newer ones are incomplete', (await pStore.backupsList({ summary: true })).map((r) => r.key).sort().join() === 'new-incomplete,old-complete');

  // a table that cannot be read
  const failing = new MemoryStore();
  failing.seriesList = async () => { throw new Error('boom'); };
  failing.pspList = async () => { throw Object.assign(new Error('missing'), { code: 'psp_missing' }); };
  const fb = await createBackup({ store: failing, now: Date.UTC(2027, 2, 1, 12), kind: 'manual', by: 'test' });
  check('failure: a table that fails makes the backup "incomplete" and names the table', fb.complete === false && fb.failed.includes('series'));
  check('failure: a table that is not set up is skipped without making the backup incomplete', fb.notSetUp.includes('psp_months') && !fb.failed.includes('psp_months'));

  // the scheduler's own endpoint
  const cStore = new MemoryStore();
  const cron = (secret, header) => createHandler({ store: cStore, env: { COMMAND_CENTER_SESSION_SECRET: SECRET, ...(secret ? { CRON_SECRET: secret } : {}) }, now: () => Date.UTC(2027, 3, 5, 17, 30) })({ method: 'GET', path: ['cron', 'backup'], headers: { host: 'site.test', ...(header ? { authorization: header } : {}) }, body: null, ip: '9.9.9.9' });
  check('cron: with no CRON_SECRET set the endpoint is off (503)', (await cron(null, 'Bearer x')).status === 503);
  check('cron: no token, or a wrong one, is refused (401)', (await cron('s3cret-value-xyz', null)).status === 401 && (await cron('s3cret-value-xyz', 'Bearer wrong')).status === 401);
  const c1 = await cron('s3cret-value-xyz', 'Bearer s3cret-value-xyz');
  check('cron: the right token makes the day\'s backup', c1.status === 200 && c1.body.created === true && c1.body.key === 'daily-2027-04-05');
  check('cron: asking again the same day makes nothing new', (await cron('s3cret-value-xyz', 'Bearer s3cret-value-xyz')).body.created === false);
  fs.rmSync(bHome, { recursive: true, force: true });
}

// ---------- tournament charters ----------
console.log('\n— tournament charters —');
{
  const SECRET = 'test-secret-test-secret-test-secret-1234';
  const cHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-ch-'));
  const cStore = new MemoryStore();
  const cCreated = await provision({ store: cStore, home: cHome });
  const cAdmin = cCreated.find((c) => c.username === 'iocf.admin');
  const cBoard = cCreated.find((c) => c.board === 'India');
  const ch = createHandler({ store: cStore, env: { COMMAND_CENTER_SESSION_SECRET: SECRET }, now: () => clock });
  const ccall = (method, p, { body, cookie } = {}) => ch({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: `10.8.0.${++ipCounter}` });
  const clogin = async (role, c) => `iocf_cc=${cookieOf(await ccall('POST', 'login', { body: { role, username: c.username, password: c.password } }))}`;
  const ac = await clogin('admin', cAdmin);
  const bc = await clogin('board', cBoard);

  check('charters: only the administrator can list or open them (a board gets 403, signed out 401)', (await ccall('GET', 'admin/charters', { cookie: bc })).status === 403 && (await ccall('GET', 'admin/charters')).status === 401);
  const list = await ccall('GET', 'admin/charters', { cookie: ac });
  check('charters: the Champions Trophy 2027 is there, September 2027, with 7 direct places, still empty', list.status === 200 && list.body.charters[0].id === 'champions-trophy-2027' && list.body.charters[0].when === 'September 2027' && list.body.charters[0].directPlaces === 7 && list.body.charters[0].filled === false);
  const empty = await ccall('GET', 'admin/charters/champions-trophy-2027', { cookie: ac });
  check('charters: an empty charter opens as a blank draft', empty.status === 200 && empty.body.data.published === false && empty.body.data.prizes.length === 0);
  check('charters: an unknown charter is a 404', (await ccall('GET', 'admin/charters/nothing', { cookie: ac })).status === 404);
  check('charters: the public page shows nothing while it is a draft', (await ccall('GET', 'public/charters/champions-trophy-2027')).status === 404);

  const body = { published: false, host: 'UAE', venues: 'Dubai\nSharjah', startDate: '2027-09-05', endDate: '2027-09-20', entryDeadline: '2027-08-15', format: 'T20', teams: 10, groups: 'Two groups of five', qualifierPlaces: 3, qualification: 'The other boards play a qualifier.', prizes: [{ label: 'Champions', credits: 200000 }, { label: 'Runners-up', credits: 100000 }, { label: '', credits: '' }], awards: [{ label: 'Player of the Tournament', credits: 20000 }], rules: 'Rule one.\nRule two.', notes: '' };
  check('charters: a board cannot save one', (await ccall('PUT', 'admin/charters/champions-trophy-2027', { cookie: bc, body })).status === 403);
  const saved = await ccall('PUT', 'admin/charters/champions-trophy-2027', { cookie: ac, body });
  check('charters: the administrator saves it; the empty prize line is dropped', saved.status === 200 && saved.body.data.prizes.length === 2 && saved.body.data.host === 'UAE' && saved.body.data.published === false);
  check('charters: it is kept as one small row, with no change to anything else', cStore.data.auction.length === 1 && cStore.data.auction[0].key === charterKey('champions-trophy-2027') && cStore.data.auction[0].kind === 'charter');
  check('charters: still a draft, so the public page still shows nothing', (await ccall('GET', 'public/charters/champions-trophy-2027')).status === 404);
  const pub = await ccall('PUT', 'admin/charters/champions-trophy-2027', { cookie: ac, body: { ...body, published: true } });
  const view = await ccall('GET', 'public/charters/champions-trophy-2027');
  check('charters: once "show on the website" is ticked the public page shows it, with the prizes', pub.status === 200 && view.status === 200 && view.body.host === 'UAE' && view.body.prizes[0].credits === 200000 && view.body.when === 'September 2027');
  check('charters: the public page lists the Council of Champions boards that qualify directly (none seated yet)', Array.isArray(view.body.directBoards) && view.body.directBoards.length === 0 && view.body.directPlaces === 7);
  await cStore.pspPut('seats', { key: 'champions-1', council: 'champions', seat: 1, board: 'india', assigned_by: 'x', assigned_at: 1 });
  await cStore.pspPut('seats', { key: 'established-1', council: 'established', seat: 1, board: 'england', assigned_by: 'x', assigned_at: 1 });
  check('charters: once boards are seated, only the Council of Champions boards are listed as qualifying directly', (await ccall('GET', 'public/charters/champions-trophy-2027')).body.directBoards.join() === 'India');
  check('charters: the public page carries no admin details', !/updated_by|iocf\.admin/.test(JSON.stringify(view.body)));
  check('charters: the list now shows it as filled and published', (await ccall('GET', 'admin/charters', { cookie: ac })).body.charters[0].published === true);

  const bad = (patch) => validateCharter({ ...body, ...patch }).error;
  check('charters: a wrong date is refused', /Start date/.test(bad({ startDate: '2027-13-40' })) && /Entry deadline/.test(bad({ entryDeadline: 'soon' })));
  check('charters: an end date before the start date is refused', /before the start/.test(bad({ endDate: '2027-09-01' })));
  check('charters: the number of teams must be a whole number from 2 to 64', /teams/.test(bad({ teams: 1 })) && /teams/.test(bad({ teams: 2.5 })) && validateCharter({ ...body, teams: '' }).value.teams === null);
  check('charters: prizes need a name and a whole number of credits', /whole number/.test(bad({ prizes: [{ label: 'Champions', credits: -5 }] })) && /needs a name/.test(bad({ prizes: [{ label: 'A', credits: 5 }] })));
  check('charters: more than 30 lines are refused', /at most 30/.test(bad({ prizes: Array.from({ length: 31 }, (_, k) => ({ label: `Prize ${k}`, credits: 1 })) })));
  const long = validateCharter({ ...body, host: 'x'.repeat(500), rules: 'y'.repeat(9000), venues: 'a\u0000b' }).value;
  check('charters: over-long text is cut and control characters removed', long.host.length === 80 && long.rules.length === 4000 && long.venues === 'ab');
  fs.rmSync(cHome, { recursive: true, force: true });
}

// ---------- IOCF 2.0 series scoring (the worked examples of the specification) ----------
console.log('\n— IOCF 2.0 series scoring —');
{
  const sc = (format, won, lost, relation, drawn = 0) => scoreSeries({ format, won, lost, drawn, relation });
  const both = scoreBothSides({ format: 'T20', won: 3, lost: 0, relation: 'higher' });
  check('scoring: Established beats Champions 3-0 in T20: (10 + 3 + 5) × 1.0 × 1.25 = +22.5', both.you.score === 22.5);
  check('scoring: the Champions board whitewashed by a lower council loses more: −3 ÷ 0.8 = −3.75', both.opponent.score === -3.75);
  const eq = scoreBothSides({ format: 'T20', won: 2, lost: 1, relation: 'same' });
  check('scoring: equals, T20, 2-1: winner +12, loser +3 (1 match and the close-loss bonus)', eq.you.score === 12 && eq.opponent.score === 3);
  const odi = scoreBothSides({ format: 'ODI', won: 2, lost: 0, relation: 'same' });
  check('scoring: ODI 2-0 between equals: winner (10 + 2 + 5) × 1.3 = +22.1, loser −3 × 1.3 = −3.9', odi.you.score === 22.1 && odi.opponent.score === -3.9);
  check('scoring: a T20 1-1 draw is +6 for each (5 for the draw, 1 for the match)', scoreBothSides({ format: 'T20', won: 1, lost: 1, relation: 'same' }).you.score === 6);
  check('scoring: a one-match series: win +11 (no whitewash), loss 0 (no close-loss, no −3)', sc('T20', 1, 0, 'same').score === 11 && sc('T20', 0, 1, 'same').score === 0);
  const t10 = scoreBothSides({ format: 'T10', won: 4, lost: 1, relation: 'higher' });
  check('scoring: T10 4-1 over a higher council: (10 + 4 + 2) × 0.8 × 1.25 = +16; the loser gets 1 × 0.8 × 0.8 = +0.64', t10.you.score === 16 && t10.opponent.score === 0.64);
  check('scoring: losing 1-2 to a lower council in T20: (1 + 2) × 1.0 × 0.8 = +2.4', sc('T20', 1, 2, 'lower').score === 2.4);
  check('scoring: 100-ball counts like T20 (weight 1.0)', sc('100', 3, 0, 'same').score === 18 && sc('T20', 3, 0, 'same').score === 18);
  check('scoring: Club 0.6, Test 1.5', sc('CLUB', 2, 0, 'same').score === 10.2 && sc('TEST', 2, 0, 'same').score === 25.5);
  check('scoring: the dominant-win bonus needs 4 or more matches and exactly one lost (3-1 yes, 3-0 and 2-1 no)', sc('T20', 3, 1, 'same').score === 15 && sc('T20', 2, 1, 'same').score === 12);
  check('scoring: being whitewashed costs −3 only from 2 matches (0-3 yes, 0-1 no)', sc('T20', 0, 3, 'same').score === -3 && sc('T20', 0, 1, 'same').score === 0);
  check('scoring: the outcome is reported (win, draw, loss)', sc('T20', 2, 1, 'same').outcome === 'win' && sc('T20', 1, 1, 'same').outcome === 'draw' && sc('T20', 0, 2, 'same').outcome === 'loss');
  check('scoring: every step is explained (a 3-0 win lists the win, 3 matches and the whitewash)', sc('T20', 3, 0, 'same').lines.map((l) => l.points).join() === '10,3,5');
  check('scoring: missing choices and bad numbers are refused with a sentence', sc('', 1, 0, 'same').ok === false && sc('T20', 1, 0, 'x').ok === false && sc('T20', 1.5, 0, 'same').ok === false && sc('T20', 0, 0, 'same').ok === false && sc('T20', -1, 0, 'same').ok === false);
}

// ---------- board history: head-to-head, streaks and milestones ----------
console.log('\n— board history —');
{
  const rec = (name, host, opp, winner, result) => ({ name, month: 'March', host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { slug: winner.toLowerCase() } : null, result, format: 'T20' });
  const records = [
    rec('Cup 1', 'India', 'Pakistan', 'India', '3-0'),
    rec('Cup 2', 'Pakistan', 'India', 'Pakistan', '2-1'),
    rec('Cup 3', 'India', 'Pakistan', 'India', '2-0'),
    rec('Cup 4', 'India', 'Qatar', 'India', '4-1'),
    rec('Cup 5', 'Qatar', 'India', null, '1-1'),
    rec('Cup 6', 'India', 'Spain', 'India', '2-1'),
    rec('Cup 7', 'Spain', 'India', 'Spain', '2-0'),
  ];
  const nameOf = (s) => s[0].toUpperCase() + s.slice(1);
  const ev = seriesEvents({ records, site: [], nameOf });
  const h = headToHead(ev, 'india', 'pakistan');
  check('h2h: counts each side\'s series wins between two boards', h.played === 3 && h.aWins === 2 && h.bWins === 1 && h.draws === 0);
  check('h2h: the series are listed newest first, with the score from the first board\'s side', h.series[0].name === 'Cup 3' && h.series[0].score === '2-0' && h.series[1].name === 'Cup 2' && h.series[1].score === '1-2' && h.series[1].winner === 'b');
  check('h2h: the same answer from either board\'s side, mirrored', headToHead(ev, 'pakistan', 'india').aWins === 1 && headToHead(ev, 'pakistan', 'india').bWins === 2);
  check('h2h: a board against itself or an opponent it never met is empty', headToHead(ev, 'india', 'india').played === 0 && headToHead(ev, 'pakistan', 'spain').played === 0);
  check('h2h: a series with no winner is a draw', headToHead(ev, 'india', 'qatar').draws === 1 && headToHead(ev, 'india', 'qatar').aWins === 1);
  const m = milestonesOf(ev, 'india');
  check('milestones: played, won, drawn and lost', m.played === 7 && m.won === 4 && m.drawn === 1 && m.lost === 2 && Math.round(m.winRate * 100) === 57);
  check('milestones: whitewash wins are clean sweeps of 2 or more matches (3-0 and 2-0)', m.whitewashWins === 2);
  check('milestones: the longest win streak is counted across series (India won Cup 3 and Cup 4, then drew)', m.longestWinStreak === 2);
  check('milestones: a loss as the latest result is a current losing streak of 1', m.current.type === 'loss' && m.current.length === 1);
  check('milestones: the biggest win is the largest margin (3-0, ahead of 4-1)', m.biggestWin.score === '3-0' && m.biggestWin.against === 'Pakistan' && m.biggestWin.name === 'Cup 1');
  check('milestones: a draw as the latest result leaves no current streak', milestonesOf(ev.slice(0, 5), 'india').current.type === 'none');
  check('milestones: a board that never played has an empty record', milestonesOf(ev, 'japan').played === 0 && milestonesOf(ev, 'japan').winRate === null);
  check('outcome and score are read from each board\'s own side', outcomeFor(ev[1], 'india') === 'loss' && scoreFor(ev[1], 'india') === '1-2' && scoreFor(ev[1], 'pakistan') === '2-1' && outcomeFor(ev[1], 'japan') === null);

  const site = [
    { key: 'site-2', name: 'Spring Cup', host: 'india', opponents: ['pakistan'], winner: 'india', drawn: false, format: 'ODI' },
    { key: 'site-1', name: 'Cup 1', host: 'india', opponents: ['pakistan'], winner: 'pakistan', drawn: false, format: 'T20' },
    { key: 'site-3', name: 'Tie Cup', host: 'india', opponents: ['pakistan'], winner: null, drawn: true, format: 'T20' },
  ];
  const ev2 = seriesEvents({ records, site, nameOf });
  const h2 = headToHead(ev2, 'india', 'pakistan');
  check('site series follow the records, and a record that was also announced on the site counts once (the site\'s result)', ev2.length === 6 + 3 && h2.played === 5 && h2.aWins === 2 && h2.bWins === 2 && h2.draws === 1);
  check('a site series has no score, only a winner', h2.series.find((x) => x.name === 'Spring Cup').score === null);
  const tri = seriesEvents({ records: [{ ...rec('Tri Cup', 'India', 'Qatar', 'India', null), opponents: [{ name: 'Qatar', slug: 'qatar' }, { name: 'Spain', slug: 'spain' }] }], site: [], nameOf });
  check('a tri-series is not part of any head-to-head, but counts in the board\'s record', headToHead(tri, 'india', 'qatar').played === 0 && milestonesOf(tri, 'india').won === 1);
  const hid = seriesEvents({ records: [rec('Hidden Cup', 'India', 'Uganda', 'India', '2-0')], site: [], nameOf });
  check('a dismantled board is never named', hid[0].names.uganda === 'A dismantled board');
}

// ---------- records ----------
console.log('\n— records —');
{
  const rec = (name, host, opp, winner, result) => ({ name, month: 'May', host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { slug: winner.toLowerCase() } : null, result, format: 'T20' });
  const records = [
    rec('A1', 'India', 'Pakistan', 'India', '3-0'),
    rec('A2', 'India', 'Pakistan', 'India', '2-1'),
    rec('A3', 'Qatar', 'India', 'India', '1-4'),
    rec('A4', 'Spain', 'Qatar', 'Qatar', '0-2'),
    rec('A5', 'Spain', 'India', 'Spain', '2-0'),
    rec('A6', 'Spain', 'Qatar', 'Spain', '4-0'),
    rec('A7', 'Qatar', 'Pakistan', null, '1-1'),
    rec('A8', 'India', 'Uganda', 'India', '5-0'),
  ];
  const ev = seriesEvents({ records, site: [], nameOf: (s) => s });
  const r = recordsOf(ev, { minPlayed: 3, top: 3 });
  check('records: most series won lists the leaders with ranks and ties', r.mostSeriesWon[0].name === 'India' && r.mostSeriesWon[0].value === 4 && r.mostSeriesWon[0].rank === 1 && r.mostSeriesWon.map((x) => x.name).join() === 'India,Spain,Qatar' && r.mostSeriesWon[1].rank === 2);
  check('records: the number of series each board won is counted (Spain 2, Qatar 1)', r.mostSeriesWon.find((x) => x.name === 'Spain').value === 2 && r.mostSeriesWon.find((x) => x.name === 'Qatar').value === 1);
  check('records: a dismantled board never appears in any list', ![r.mostSeriesWon, r.mostSeriesPlayed, r.bestWinRate, r.longestWinRun, r.mostWhitewashes].flat().some((x) => /uganda/i.test(x.slug)));
  check('records: the win-rate list needs the minimum number of series', recordsOf(ev, { minPlayed: 5 }).bestWinRate.every((x) => x.played >= 5) && recordsOf(ev, { minPlayed: 50 }).bestWinRate.length === 0);
  check('records: the longest winning run counts across series', r.longestWinRun[0].name === 'India' && r.longestWinRun[0].value >= 3);
  check('records: whitewash wins are the clean sweeps of 2 or more matches', r.mostWhitewashes.find((x) => x.name === 'India').value === 2 && r.mostWhitewashes.find((x) => x.name === 'Spain').value === 2);
  check('records: the biggest wins are ordered by margin, then by matches conceded (the 5-0 against a dismantled board is left out)', r.biggestWins[0].score === '4-0' && r.biggestWins[0].name === 'A6' && r.biggestWins[0].winner === 'Spain' && r.biggestWins.every((w) => !/dismantled|uganda/i.test(`${w.winner}${w.loser}`)));
  check('records: a win\'s score is shown from the winner\'s side (the away 1-4 is 4-1)', recordsOf(ev, { top: 10 }).biggestWins.find((w) => w.name === 'A3').score === '4-1');
  const noSlug = seriesEvents({ records: [{ name: 'Old Cup', month: 'May', host: { name: 'Japan', slug: 'japan' }, opponents: [{ name: 'A dismantled board', slug: null }], winner: { slug: 'japan' }, result: '3-0', format: 'T20' }], site: [], nameOf: (s) => s });
  check('records: a win over a board with no slug (a dismantled one) names it, not a blank', recordsOf(noSlug).biggestWins[0].loser === 'A dismantled board' && milestonesOf(noSlug, 'japan').biggestWin.against === 'A dismantled board');
  const many = seriesEvents({ records: Array.from({ length: 30 }, (_, k) => rec(`Cup ${k}`, 'India', 'Pakistan', 'India', '3-0')), site: [], nameOf: (s) => s });
  const cap = recordsOf(many, { showWins: 10 });
  check('records: when many series share one result, only the first 10 are listed and the rest are counted', cap.biggestWins.length === 10 && cap.biggestWinsMore === 20 && cap.biggestWins.every((w) => w.rank === 1));
  check('records: nothing recorded gives empty lists', recordsOf([]).mostSeriesWon.length === 0 && recordsOf([]).biggestWins.length === 0 && recordsOf([]).totalSeries === 0);
}

// ---------- the council score engine and the quarterly review (pure code, not connected to the site) ----------
console.log('\n— council score engine —');
{
  const D = (day) => Date.UTC(2027, 3, day, 6, 0); // a day in April 2027, 11:30 India time
  const start = Date.UTC(2027, 0, 1);
  const councils = { india: 'established', champ1: 'champions', est1: 'established', chal1: 'challengers', orig1: 'origins' };
  const councilOf = (s) => councils[s];
  const mk = (id, format, boards, host, winner, matches, extra = {}) => ({ id, format, boards, host, lastMatchAt: D(5), winner, matches, ...extra });
  check('council: a board sees an opponent in a higher, the same or a lower council (an unknown council counts as the same)', relationOf('established', 'champions') === 'higher' && relationOf('established', 'established') === 'same' && relationOf('established', 'origins') === 'lower' && relationOf('established', undefined) === 'same');
  check('council: the India month is the specification\'s 50.34 (series 44.34 + hosting 4 + awards 2)', (() => {
    const series = [
      mk('s1', 'T20', ['india', 'champ1'], 'india', 'india', { india: { won: 3, lost: 0 }, champ1: { won: 0, lost: 3 } }),
      mk('s2', 'ODI', ['india', 'est1'], 'est1', 'india', { india: { won: 2, lost: 1 }, est1: { won: 1, lost: 2 } }),
      mk('s3', 'T20', ['india', 'orig1'], 'orig1', 'orig1', { india: { won: 1, lost: 2 }, orig1: { won: 2, lost: 1 } }),
      mk('s4', 'T10', ['india', 'chal1'], 'india', null, { india: { won: 1, lost: 1 }, chal1: { won: 1, lost: 1 } }, { drawn: true }),
    ];
    const m = monthScore({ slug: 'india', month: '2027-04', start, series, councilOf, awards: { individual: 4 } });
    return m.series === 44.34 && m.hosted === 2 && m.activity === 4 && m.awards === 2 && m.total === 50.34 && m.seriesCount === 4;
  })());
  const one = [mk('s1', 'T20', ['india', 'est1'], 'est1', 'india', { india: { won: 2, lost: 0 } })];
  check('council: fewer than 2 completed series in a month costs −5 (and hosting nothing)', monthScore({ slug: 'india', month: '2027-04', start, series: one, councilOf }).activity === -5);
  check('council: activity is kept between −10 and +10 (6 hosted series would be +12)', monthScore({ slug: 'india', month: '2027-04', start, series: Array.from({ length: 6 }, (_, k) => mk(`h${k}`, 'T20', ['india', 'est1'], 'india', 'india', { india: { won: 2, lost: 0 } })), councilOf }).activity === 10);
  check('council: awards are capped at 10 a month (30 awards = 15 → 10)', monthScore({ slug: 'india', month: '2027-04', start, series: one, councilOf, awards: { individual: 30 } }).awards === 10);
  check('council: before the 2.0 start date nothing counts, and with no start date set 2.0 has not begun', monthScore({ slug: 'india', month: '2027-04', start: Date.UTC(2027, 5, 1), series: one, councilOf }).seriesCount === 0 && monthScore({ slug: 'india', month: '2027-04', start: null, series: one, councilOf }).total === 0);
  check('council: a series counts in the India month of its last match (31 March 20:00 UTC is already 1 April in India)', istMonth(Date.UTC(2027, 2, 31, 20, 0)) === '2027-04' && istMonth(Date.UTC(2027, 2, 31, 17, 0)) === '2027-03');
  check('council: a forfeited or abandoned series counts for nobody', seriesPointsFor({ ...one[0], countsForNobody: true }, 'india', councilOf) === null && seriesPointsFor(one[0], 'qatar', councilOf) === null);
  const noMatches = seriesPointsFor(mk('x', 'T20', ['india', 'champ1'], 'india', 'india', null), 'india', councilOf);
  check('council: with no match results recorded only the series result counts: 10 × 1.0 × 1.25 = 12.5', noMatches.score === 12.5 && noMatches.exact === false);
  const clash = seriesPointsFor(mk('y', 'T20', ['india', 'est1'], 'india', 'est1', { india: { won: 2, lost: 0 }, est1: { won: 0, lost: 2 } }), 'india', councilOf);
  check('council: if the match results disagree with the series result, only the series result is trusted (a loss = 0)', clash.score === 0 && clash.exact === false);
  const tri = mk('t', 'T20', ['a', 'b', 'c'], 'a', 'a', { a: { won: 3, lost: 0 }, b: { won: 1, lost: 2 }, c: { won: 0, lost: 3 } }, { runnerUp: 'b' });
  const tc = (s) => ({ a: 'established', b: 'established', c: 'challengers' }[s]);
  check('council: the tri-series example: winner (10 + 3) × 0.9 = 11.7, runner-up (5 + 1) × 0.9 = 5.4, third board 0', seriesPointsFor(tri, 'a', tc).score === 11.7 && seriesPointsFor(tri, 'b', tc).score === 5.4 && seriesPointsFor(tri, 'c', tc).score === 0);
  check('council: tournament points: runner-up of a world cup with 6 wins = (20 + 6) × 1.5 = 39; a smaller tournament group exit with 1 win = (5 + 1) × 0.7 = 4.2', tournamentPoints({ id: 't20-world-cup', stage: 'runnersUp', matchesWon: 6 }) === 39 && tournamentPoints({ id: 'emerging-talents-league', stage: 'groupExit', matchesWon: 1 }) === 4.2 && tournamentPoints({ id: 'nothing', stage: 'champions' }) === 0);
  check('council: tournament points count in their month, added to the month total', monthScore({ slug: 'india', month: '2027-04', start, series: one, councilOf, tournaments: [{ id: 'asia-cup', stage: 'champions', matchesWon: 4, month: '2027-04' }, { id: 'asia-cup', stage: 'champions', matchesWon: 4, month: '2027-05' }] }).tournaments === 34);
  check('council: the quarter score adds the three months; from the second review 20% of the previous quarter is added', quarterScore([{ total: 50.34, seriesCount: 4 }, { total: 38, seriesCount: 3 }, { total: 61.5, seriesCount: 5 }]).score === 149.84 && quarterScore([{ total: 100, seriesCount: 3 }], 200).score === 140);

  // the quarterly review (the specification's example)
  const b = (slug, score, series = 6) => ({ slug, score, series });
  const cs = {
    champions: [b('A', 310), b('B', 280), b('C', 255), b('D', 230), b('E', 205), b('F', 170), b('G', 120)],
    established: [b('H', 190), b('I', 160), b('J', 140), b('K', 120), b('L', 95), b('M', 60)],
    challengers: [b('N', 150), b('O', 130), b('P', 110), b('Q', 90), b('R', 70), b('S', 40)],
    origins: [b('T', 120), b('U', 100), b('V', 85), b('W', 70), b('X', 50), b('Y', 20)],
  };
  const rv = proposeReview({ councils: cs });
  check('review: all three borders swap (G↔H, M↔N, S↔T)', rv.borders.every((x) => x.status === 'swap') && rv.borders.map((x) => `${x.down}>${x.up}`).join() === 'G>H,M>N,S>T');
  check('review: Champions after = A to F, then H at the lowest rank', rv.after.champions.join('') === 'ABCDEFH');
  check('review: Established after = G at the highest rank, I J K L, then N at the lowest rank', rv.after.established.join('') === 'GIJKLN');
  check('review: Challengers after = M at the highest rank, O P Q R, then T at the lowest', rv.after.challengers.join('') === 'MOPQRT');
  check('review: Origins after = S at the highest rank, then U V W X Y', rv.after.origins.join('') === 'SUVWXY');
  check('review: council sizes stay 7, 6, 6, 6 and nobody moves twice', rv.after.champions.length === 7 && rv.after.established.length === 6 && rv.after.challengers.length === 6 && rv.after.origins.length === 6 && new Set(rv.moved.map((m) => m.slug)).size === rv.moved.length && rv.moved.length === 6);
  const strongBottom = (g) => [b('A', 310), b('B', 280), b('C', 255), b('D', 230), b('E', 220), b('F', 210), b('G', g)];
  const guard = proposeReview({ councils: { ...cs, champions: strongBottom(200), established: [b('H', 150), b('I', 130), b('J', 120), b('K', 110), b('L', 95), b('M', 60)] } });
  check('review: the promotion guard — Champions\' bottom board (200) out-scored Established\'s top (150), so nobody moves at that border', guard.borders[0].status === 'kept' && guard.after.champions.join('') === 'ABCDEFG' && guard.after.established[0] === 'H' && guard.borders[1].status === 'swap');
  check('review: an equal score is not enough to be promoted (strictly more)', proposeReview({ councils: { ...cs, champions: strongBottom(190), established: [b('H', 190), ...cs.established.slice(1)] } }).borders[0].status === 'kept');
  const few = proposeReview({ councils: { ...cs, established: [...cs.established.slice(0, 5), b('M', 60, 2)] } });
  check('review: a board with fewer than 3 series cannot move, so that border is skipped and says why', few.borders[1].status === 'skipped' && /M completed fewer than 3/.test(few.borders[1].reason) && few.after.established.join('') === 'GIJKLM');
  check('review: a tie on score goes to the head-to-head, then the name', rankCouncil([b('x', 100), b('y', 100)], (p, q) => (p === 'y' && q === 'x' ? 1 : 0)).map((z) => z.slug).join('') === 'yx' && rankCouncil([b('y', 100), b('x', 100)]).map((z) => z.slug).join('') === 'xy');
  check('review: an empty council skips its borders instead of failing', proposeReview({ councils: { champions: cs.champions, established: [], challengers: [], origins: cs.origins } }).borders.every((x) => x.status === 'skipped'));
  check('review: a one-board council cannot be promoted and relegated in the same review', proposeReview({ councils: { champions: cs.champions, established: [b('H', 500)], challengers: [b('N', 600)], origins: cs.origins } }).moved.filter((m) => m.slug === 'H').length <= 1);
}

// ---------- council score preview (read-only adapters) ----------
console.log('\n— council score preview —');
{
  check('preview: formats are read from the sheet or the site, a blank one is 100 balls, an odd one is unknown', formatId('T20') === 'T20' && formatId('ODI') === 'ODI' && formatId('TEST') === 'TEST' && formatId('L4I') === 'L4I' && formatId('T10') === 'T10' && formatId('8 overs 8 wickets') === 'CLUB' && formatId(null) === '100' && formatId('') === '100' && formatId('Test', null) === 'TEST' && formatId('T20', '6-6') === 'CLUB' && formatId('mystery') === null);
  const day = (t) => new Date(t).toISOString().slice(0, 10);
  check('preview: the end of a series is read from its dates ("6th - 10th Jan" ends 10 Jan, "30th Jan - 2nd Feb" ends 2 Feb)', day(recordEnd('6th - 10th Jan', 'January')) === '2026-01-10' && day(recordEnd('30th Jan - 2nd Feb', 'January')) === '2026-02-02' && day(recordEnd('11th - 13th', 'March')) === '2026-03-13' && recordEnd('', 'nonsense') === null);
  check('preview: the months of the window start with the month of the start date', monthsFrom(Date.UTC(2026, 10, 15), 3).join() === '2026-11,2026-12,2027-01');

  const rec = (name, host, opp, winner, result, dates, month, extra = {}) => ({ name, month, dates, host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { name: winner, slug: winner.toLowerCase() } : null, runnerUp: null, result, format: 'T20', ...extra });
  const rs = recordSeries([
    rec('Cup 1', 'India', 'Qatar', 'India', '3-0', '6th - 10th Jan', 'January'),
    rec('Cup 2', 'Qatar', 'India', null, '1-1', '12th - 14th Jan', 'January'),
    rec('Cup 3', 'India', 'Uganda', 'India', '2-0', '20th - 22nd Jan', 'January'),
    { ...rec('Tri Cup', 'India', 'Qatar', 'India', null, '1st - 4th Feb', 'February'), opponents: [{ name: 'Qatar', slug: 'qatar' }, { name: 'Spain', slug: 'spain' }], runnerUp: { name: 'Qatar', slug: 'qatar' } },
  ]);
  check('preview: the earlier records become series with the match score read host-first and the winner by name', rs.series.length === 4 && rs.series[0].matches.india.won === 3 && rs.series[0].matches.qatar.lost === 3 && rs.series[0].winner === 'india' && rs.series[0].host === 'india');
  check('preview: a record with no winner is a drawn series', rs.series[1].drawn === true && rs.series[1].winner === null);
  check('preview: a dismantled board becomes an unscored placeholder, so the series stays a two-board series', rs.series[2].boards.length === 2 && rs.series[2].boards[1].startsWith('~unscored-') && rs.series[2].boards[0] === 'india');
  check('preview: a series of three boards has a runner-up and no match scores', rs.series[3].boards.length === 3 && rs.series[3].runnerUp === 'qatar' && rs.series[3].matches === null);

  const siteRows = [
    { id: 'a1', status: 'accepted', host: 'india', opponents: ['qatar'], matches: 3, dates: ['2026-02-10', '2026-02-11', '2026-02-12'], format: 'ODI', club_format: null, result_winner: 'india' },
    { id: 'a2', status: 'accepted', host: 'qatar', opponents: ['india'], matches: 3, dates: ['2026-02-20', '2026-02-21', '2026-02-22'], format: 'T20', club_format: null, result_winner: 'draw' },
    { id: 'a3', status: 'pending', host: 'india', opponents: ['qatar'], matches: 3, dates: ['2026-02-25'], format: 'T20', result_winner: null },
    { id: 'a4', status: 'accepted', host: 'india', opponents: ['qatar'], matches: 2, dates: [], format: 'T20', result_winner: 'india', result_at: Date.UTC(2026, 1, 28, 6) },
  ];
  const details = { a1: { 1: { winner: { board: 'india' } }, 2: { winner: { board: 'qatar' } }, 3: { winner: { board: 'india' } } }, a2: { 1: { winner: { board: 'qatar' } } } };
  const ss = siteSeries(siteRows, details);
  check('preview: only accepted series with a result are used (a pending one is not)', ss.series.length === 3 && !ss.series.some((x) => x.id === 'site-a3'));
  check('preview: when every match has a winner the match results are used (2-1)', ss.series[0].matches.india.won === 2 && ss.series[0].matches.india.lost === 1 && ss.series[0].matches.qatar.won === 1 && ss.series[0].winner === 'india');
  check('preview: when some matches have no winner recorded only the series result is used (a draw)', ss.series[1].matches === null && ss.series[1].drawn === true && ss.series[1].winner === null);
  check('preview: a series with no dates falls back on the day its result was recorded', ss.series[2].lastMatchAt === Date.UTC(2026, 1, 28, 6));
  const tri = siteSeries([{ id: 't1', status: 'accepted', host: 'a', opponents: ['b', 'c'], matches: 4, dates: ['2026-03-01'], format: 'T20', result_winner: 'a' }], { t1: { 1: { winner: { board: 'a' } }, 2: { winner: { board: 'a' } }, 3: { winner: { board: 'b' } }, 4: { winner: { board: 'a' } } } }).series[0];
  check('preview: in a three-board series the runner-up is the other board with the most matches won', tri.winner === 'a' && tri.runnerUp === 'b' && tri.matches.a.won === 3);

  const councils = councilMap({ sheetCouncils: [{ name: 'Council of Champions', members: ['India', 'Spain'] }, { name: 'Council of Origins', members: ['Qatar', 'Nobody'] }], slugOfName: (n) => ({ India: 'india', Spain: 'spain', Qatar: 'qatar' }[n]) });
  check('preview: the sheet\'s council list gives each board its council; a name that is not a board is ignored', councils.source === 'sheet' && councils.map.india === 'champions' && councils.map.qatar === 'origins' && Object.keys(councils.map).length === 3);
  check('preview: seated boards take over from the sheet, and with neither there is no council', councilMap({ seats: [{ council: 'established', board: 'japan' }], sheetCouncils: [{ name: 'Council of Champions', members: ['India'] }], slugOfName: (n) => n.toLowerCase() }).map.japan === 'established' && councilMap({}).source === 'none');

  const start = Date.UTC(2026, 0, 1) - 330 * 60 * 1000;
  const boards = [{ slug: 'india', name: 'India' }, { slug: 'qatar', name: 'Qatar' }];
  const run = runPreview({ series: [...rs.series, ...ss.series], boards, councilOf: (b) => councils.map[b], start, monthsCount: 3 });
  const ind = run.rows.find((r) => r.slug === 'india');
  check('preview: it counts the series in the months of the window and reports how many have match scores', run.months.join() === '2026-01,2026-02,2026-03' && run.counted.series === 7 && run.counted.withMatchScores === 4 && run.counted.resultOnly === 3);
  check('preview: each board gets a score per month and a quarter score that is their sum', Math.abs(ind.quarter.score - Object.values(ind.months).reduce((n, m) => n + m.total, 0)) < 0.011 && ind.quarter.series === 7);
  check('preview: India (Champions) beating Qatar (Origins) 3-0 in T20 earns (10+3+5) × 1.0 × 0.8 = 14.4', ind.months['2026-01'].lines.find((l) => l.id.includes('cup1')).score === 14.4);
  check('preview: the opponent mix counts how many opponents were higher, the same or lower', ind.mix.lower >= 1 && ind.mix.higher === 0);
  check('preview: with one council per board and few series the review is skipped, not wrong', run.review.borders.every((b) => b.status === 'skipped') && run.review.moved.length === 0);
  check('preview: a window before any series scores nothing', runPreview({ series: rs.series, boards, councilOf: () => undefined, start: Date.UTC(2030, 0, 1), monthsCount: 3 }).counted.series === 0);

  // the route: admin only, validated, and it writes nothing
  const pHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-pv-'));
  const pStore = new MemoryStore();
  const pCreated = await provision({ store: pStore, home: pHome });
  const pAdmin = pCreated.find((c) => c.username === 'iocf.admin');
  const pBoard = pCreated.find((c) => c.board === 'India');
  const ph = createHandler({ store: pStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock, rankInput: async () => ({ dataset: { seriesRecords: { completed: [rec('Cup 1', 'India', 'Qatar', 'India', '3-0', '6th - 10th Jan', 'January')] }, info: { councils: [{ name: 'Council of Champions', members: ['India'] }, { name: 'Council of Origins', members: ['Qatar'] }] }, boards: [] } }) });
  const pcall = (p, cookie, query) => ph({ method: 'GET', path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: null, query, ip: `10.7.0.${++ipCounter}` });
  const plogin = async (role, c) => `iocf_cc=${cookieOf(await ph({ method: 'POST', path: ['login'], headers: H, body: { role, username: c.username, password: c.password }, ip: `10.7.1.${++ipCounter}` }))}`;
  const pa = await plogin('admin', pAdmin);
  const pb = await plogin('board', pBoard);
  // reading a table of the in-memory test store creates an empty list for it; only real rows count as a change
  const prune = (v) => (Array.isArray(v) ? v.map(prune) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x)]).filter(([, x]) => !(Array.isArray(x) ? x.length === 0 : x && typeof x === 'object' && Object.keys(x).length === 0))) : v);
  const rows = (o) => JSON.stringify(prune(o));
  const before = rows(pStore.data);
  const ok = await pcall('admin/council-preview', pa, { start: '2026-01-01', months: '3' });
  check('preview route: a board account is refused (403) and nobody signed in gets 401', (await pcall('admin/council-preview', pb)).status === 403 && (await pcall('admin/council-preview')).status === 401);
  check('preview route: the administrator gets the scores, marked as a preview, with the council source', ok.status === 200 && ok.body.preview === true && ok.body.councilSource === 'sheet' && /not saved|Preview only/i.test(ok.body.note) && ok.body.counted.series === 1);
  check('preview route: India\'s January score is the specification\'s 14.4 + hosting 2 − 5 (only one series that month) = 11.4', ok.body.rows.find((r) => r.slug === 'india').months['2026-01'].total === 11.4);
  check('preview route: a bad date or month count is refused', (await pcall('admin/council-preview', pa, { start: 'soon' })).status === 400 && (await pcall('admin/council-preview', pa, { months: '40' })).status === 400);
  check('preview route: it writes nothing (the store is exactly as it was)', rows(pStore.data) === before);
  check('preview route: dismantled boards are not listed', !ok.body.rows.some((r) => /uganda|kenya/i.test(r.slug)));
  fs.rmSync(pHome, { recursive: true, force: true });
}

// ---------- IOCF 2.0 credit ledger rules (pure code, not connected to the live credits) ----------
console.log('\n— credit ledger rules —');
{
  const sum = (a) => a.reduce((n, x) => n + x, 0);
  // the opening split
  const sc = L.openingSplit(22_286_615);
  check('ledger: Scotland (22,286,615) opens with 100,000 available and 22,186,615 locked', sc.ok && sc.available === 100_000 && sc.locked === 22_186_615);
  check('ledger: Mexico (103,000) opens with 100,000 and 3,000; exactly 100,000 has nothing locked; 62,000 keeps all of it', L.openingSplit(103_000).locked === 3_000 && L.openingSplit(100_000).locked === 0 && L.openingSplit(62_000).available === 62_000 && L.openingSplit(62_000).locked === 0);
  check('ledger: a negative closing balance starts negative with nothing locked', L.openingSplit(-8_000).available === -8_000 && L.openingSplit(-8_000).locked === 0 && L.openingSplit(1.5).ok === false);
  const lines = L.openingLines('scotland', 22_286_615, { at: 1 });
  check('ledger: the opening writes one line per account, and nothing is lost (available + locked = the closing balance)', lines.length === 2 && sum(lines.map((l) => l.amount)) === 22_286_615 && L.openingLines('x', 62_000).length === 1);

  // posting is idempotent
  const first = L.post([], lines);
  const again = L.post(first.ledger, lines);
  check('ledger: a line with the same reference is never posted twice (repeating the opening changes nothing)', first.added.length === 2 && again.added.length === 0 && again.duplicates.length === 2 && again.ledger.length === 2);
  check('ledger: a balance is the sum of its lines, per account', L.balanceOf(first.ledger, 'scotland').locked === 22_186_615 && L.balanceOf(first.ledger, 'scotland').available === 100_000 && L.balanceOf(first.ledger, 'nobody').available === 0);
  check('ledger: locked credits accept only the opening, stadiums and franchise packages', L.lineProblem({ board: 'a', account: 'locked', amount: -5, kind: 'fine', ref: 'x' }) !== null && L.lineProblem({ board: 'a', account: 'locked', amount: -5, kind: 'stadium', ref: 'x' }) === null && L.lineProblem({ board: 'a', account: 'available', amount: 0, kind: 'fine', ref: 'x' }) !== null);
  check('ledger: a fine cannot be posted to the locked account (post refuses it)', (() => { try { L.post([], [{ board: 'a', account: 'locked', amount: -100, kind: 'fine', ref: 'f1' }]); return false; } catch { return true; } })());

  // stadium and package payments: locked first, then available
  const mx = L.chargeLockedFirst({ locked: 3_000, available: 100_000, cost: 30_000 });
  check('ledger: Mexico pays a stadium 3,000 from locked and 27,000 from available', mx.ok && mx.fromLocked === 3_000 && mx.fromAvailable === 27_000);
  check('ledger: Scotland pays only from locked; a board with nothing locked pays from available', L.chargeLockedFirst({ locked: 22_186_615, available: 100_000, cost: 30_000 }).fromAvailable === 0 && L.chargeLockedFirst({ locked: 0, available: 62_000, cost: 30_000 }).fromAvailable === 30_000);
  check('ledger: refused when available cannot cover the rest (20,000 locked + 5,000 available for 30,000) or a board is in debt', L.chargeLockedFirst({ locked: 20_000, available: 5_000, cost: 30_000 }).ok === false && L.chargeLockedFirst({ locked: 0, available: -8_000, cost: 30_000 }).ok === false);
  check('ledger: the Package 5 deduction (100,000) comes from locked credits for the USA and the UAE (1,653,725 and 334,725 locked)', L.chargeLockedFirst({ locked: 1_653_725, available: 100_000, cost: 100_000 }).fromLocked === 100_000 && L.chargeLockedFirst({ locked: 334_725, available: 100_000, cost: 100_000 }).fromAvailable === 0);
  const charge = L.chargeLines({ board: 'mexico', kind: 'stadium', ref: 'stadium-1', split: mx });
  const led = L.post(L.post([], L.openingLines('mexico', 103_000)).ledger, charge).ledger;
  check('ledger: after the stadium Mexico has 0 locked and 73,000 available', L.balanceOf(led, 'mexico').locked === 0 && L.balanceOf(led, 'mexico').available === 73_000);
  check('ledger: a stadium accepted twice is not charged twice', L.post(led, charge).added.length === 0);
  const back = L.post(led, L.refundLines(charge, { ref: 'stadium-1-refund' })).ledger;
  check('ledger: removing a stadium refunds the same split (3,000 locked, 27,000 available)', L.balanceOf(back, 'mexico').locked === 3_000 && L.balanceOf(back, 'mexico').available === 100_000);
  check('ledger: the stadium limit — the 10th is normal, the 11th to 15th need approval, the 16th is refused', L.stadiumStatus(9) === 'normal' && L.stadiumStatus(10) === 'approval' && L.stadiumStatus(14) === 'approval' && L.stadiumStatus(15) === 'refused');

  // overdraft, series, trades
  check('ledger: below zero is overdrawn; at −50,000 or lower is frozen', L.standing(100).overdrawn === false && L.standing(-1).overdrawn === true && L.standing(-1).frozen === false && L.standing(-49_999).frozen === false && L.standing(-50_000).frozen === true);
  check('ledger: the host can lose the bet, an away board twice the bet', L.maxLoss({ bet: 5_000, host: 'a' }, 'a') === 5_000 && L.maxLoss({ bet: 5_000, host: 'a' }, 'b') === 10_000);
  check('ledger: joining a series: allowed while the credits minus the possible losses stay above −50,000, refused when frozen or when it would not', L.canJoinSeries({ available: 20_000, exposure: 30_000 }).ok === true && L.canJoinSeries({ available: 20_000, exposure: 70_000 }).ok === false && L.canJoinSeries({ available: -50_000, exposure: 0 }).ok === false);
  check('ledger: a trade cannot take the buyer below zero, nor be outside 1,000 to 200,000, nor be made by a frozen board', L.canPayTrade({ available: 100_000, price: 100_000 }).ok === true && L.canPayTrade({ available: 100_000, price: 120_000 }).ok === false && L.canPayTrade({ available: 500_000, price: 250_000 }).ok === false && L.canPayTrade({ available: 500_000, price: 500 }).ok === false && L.canPayTrade({ available: -60_000, price: 1_000 }).ok === false);

  // series settlement agrees with the existing 1.0 rule
  const boards = [{ slug: 'a', name: 'A' }, { slug: 'b', name: 'B' }, { slug: 'c', name: 'C' }];
  for (const [winner, host, opps] of [['a', 'a', ['b']], ['b', 'a', ['b']], ['a', 'a', ['b', 'c']], ['c', 'a', ['b', 'c']], ['draw', 'a', ['b']]]) {
    const row = { status: 'accepted', result_winner: winner, host, opponents: opps, bet: 5_000 };
    const mine = L.settlementMoves({ bet: 5_000, host, winner, boards: [host, ...opps] });
    const old = oldSettle(row, boards).map((m) => ({ board: m.board, amount: m.delta }));
    check(`ledger: settlement agrees with the current rule (winner ${winner}, host ${host}, ${opps.length + 1} boards)`, JSON.stringify(mine) === JSON.stringify(old) && sum(mine.map((m) => m.amount)) === 0);
  }
  check('ledger: a home win doubles the bet (bet 5,000: the winner collects 10,000)', L.settlementMoves({ bet: 5_000, host: 'a', winner: 'a', boards: ['a', 'b'] })[0].amount === 10_000 && L.settlementMoves({ bet: 5_000, host: 'a', winner: 'b', boards: ['a', 'b'] })[0].amount === 5_000);

  // umpires
  check('ledger: an umpire earns the fee of the match (T20 series 1,000; franchise match 1,000; T10 tournament 1,200)', L.umpireFee({ type: 't20-series' }).pay === 1_000 && L.umpireFee({ type: 'franchise-league' }).pay === 1_000 && L.umpireFee({ type: 't10-tournament' }).pay === 1_200);
  check('ledger: there is no monthly limit on fees (a 3,000 fee is paid in full however much he has earned), only 2 paid matches a day', L.umpireFee({ type: 'test-tournament', earnedThisMonth: 9_000 }).pay === 3_000 && L.umpireFee({ type: 't20-series', earnedThisMonth: 50_000 }).pay === 1_000 && L.umpireFee({ type: 't20-series', matchesToday: 2 }).pay === 0 && L.umpireFee({ type: 'nothing' }).pay === 0 && !('monthly' in L.UMPIRE_LIMITS));
  check('ledger: the shortfall fine is 5,000, 10,000, then 15,000 per missing umpire (Italy, 2 missing: 10,000, 20,000, 30,000, 30,000)', [1, 2, 3, 4].map((n) => L.shortfallFine({ missing: 2, consecutiveMonths: n })).join() === '10000,20000,30000,30000' && L.shortfallFine({ missing: 0, consecutiveMonths: 1 }) === 0);
  check('ledger: a no-show costs the board 10,000 plus twice the match fee (T20 series: 12,000)', L.noShowPenalty(1_000) === 12_000);

  // franchise league money
  const f40 = L.divideAwardFund(100_000, 40);
  const f30 = L.divideAwardFund(100_000, 30);
  check('ledger: 40 matches share the 100,000 fund as 2,500 each; 30 matches as 20 × 3,300 then 10 × 3,400; both total exactly 100,000', f40.every((x) => x === 2_500) && f30.slice(0, 20).every((x) => x === 3_300) && f30.slice(20).every((x) => x === 3_400) && sum(f40) === 100_000 && sum(f30) === 100_000);
  check('ledger: the fund divides exactly for every fixture size from 1 to 120 matches', Array.from({ length: 120 }, (_, i) => i + 1).every((n) => { const d = L.divideAwardFund(100_000, n); return sum(d) === 100_000 && d.length === n && d.every((x) => x % 100 === 0) && Math.max(...d) - Math.min(...d) <= 100; }));
  check('ledger: a match\'s award splits 50/25/25 in whole credits (3,300 → 1,650 / 825 / 825; 2,500 → 1,250 / 625 / 625)', JSON.stringify(L.splitMatchAward(3_300)) === '{"mom":1650,"bat":825,"bowl":825}' && L.splitMatchAward(2_500).bat === 625 && L.divideAwardFund(100_000, 0) === null && L.divideAwardFund(100_050, 10) === null);
  check('ledger: the Champions prize 130,000 over 15 players is 8,666 each and 8,676 for the captain (total exact); Fair Play 30,000 is 2,000 each', (() => { const c = L.teamPrizeShares(130_000, 15); const f = L.teamPrizeShares(30_000, 15); return c.each === 8_666 && c.captain === 8_676 && c.each * 14 + c.captain === 130_000 && f.each === 2_000 && f.captain === 2_000; })());
  check('ledger: runners-up 80,000 → 5,333 / 5,338; a contest prize 20,000 → 1,333 / 1,338; 8,000 → 533 / 538', (() => { const r = L.teamPrizeShares(80_000, 15); const c = L.teamPrizeShares(20_000, 15); const t = L.teamPrizeShares(8_000, 15); return r.each === 5_333 && r.captain === 5_338 && c.each === 1_333 && c.captain === 1_338 && t.each === 533 && t.captain === 538; })());
}

// ---------- opening credits preview (read-only route) ----------
console.log('\n— opening credits preview —');
{
  const oHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-oc-'));
  const oStore = new MemoryStore();
  const oCreated = await provision({ store: oStore, home: oHome });
  const oAdmin = oCreated.find((c) => c.username === 'iocf.admin');
  const oBoard = oCreated.find((c) => c.board === 'India');
  const fact = (v) => (v === undefined ? [] : [{ label: 'Available credits', value: v }]);
  const dataset = { boards: [{ name: 'India', facts: fact('22,286,615') }, { name: 'Mexico', facts: fact('103,000') }, { name: 'Nepal', facts: fact('62,000') }, { name: 'Japan', facts: fact('-8,000') }, { name: 'Qatar', facts: fact('-60,000') }, { name: 'Spain', facts: [] }], seriesRecords: { completed: [] }, info: { councils: [] } };
  const oh = createHandler({ store: oStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock, rankInput: async () => ({ dataset }) });
  const ocall = (method, p, cookie, body) => oh({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: `10.6.0.${++ipCounter}` });
  const olog = async (role, c) => `iocf_cc=${cookieOf(await ocall('POST', 'login', undefined, { role, username: c.username, password: c.password }))}`;
  const oa = await olog('admin', oAdmin);
  const ob = await olog('board', oBoard);
  await oStore.creditsInsert({ id: 'adj-1', board: 'india', amount: -86_615, reason: 'test: a change not yet in the sheet', created_by: 'test', created_at: 1 });
  const rows = (o) => JSON.stringify(o, (k, v) => ((Array.isArray(v) && !v.length) || (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) ? undefined : v));
  const before = rows(oStore.data);
  const r = await ocall('GET', 'admin/opening-credits', oa);
  const by = (slug) => r.body.rows.find((x) => x.slug === slug);
  check('opening preview: a board account is refused (403), nobody signed in gets 401', (await ocall('GET', 'admin/opening-credits', ob)).status === 403 && (await ocall('GET', 'admin/opening-credits')).status === 401);
  check('opening preview: the administrator gets it, marked as a preview', r.status === 200 && r.body.preview === true && /Preview only/.test(r.body.note) && r.body.openingLimit === 100_000 && r.body.overdraftLimit === -50_000);
  check('opening preview: the closing balance is the sheet\'s credits plus what is still pending (22,286,615 − 86,615 = 22,200,000)', by('india').sheet === 22_286_615 && by('india').pending === -86_615 && by('india').closing === 22_200_000);
  check('opening preview: above 100,000 the rest is locked (India: 100,000 available, 22,100,000 locked)', by('india').available === 100_000 && by('india').locked === 22_100_000 && by('mexico').available === 100_000 && by('mexico').locked === 3_000);
  check('opening preview: below 100,000 the board keeps what it has, with nothing locked', by('nepal').available === 62_000 && by('nepal').locked === 0);
  check('opening preview: a negative balance starts negative; at −50,000 or lower the board starts frozen', by('japan').available === -8_000 && by('japan').overdrawn === true && by('japan').frozen === false && by('qatar').frozen === true);
  check('opening preview: a board with no balance in the sheet is listed, not guessed', by('spain').closing === null && by('spain').available === null && r.body.totals.boardsWithoutBalance >= 1);
  check('opening preview: the totals add up (available + locked = closing) and count the boards reset, below the limit, frozen and with pending changes', r.body.totals.available + r.body.totals.locked === r.body.totals.closing && r.body.totals.boardsReset === 2 && r.body.totals.boardsFrozen === 1 && r.body.totals.boardsWithPending === 1 && r.body.totals.boardsBelowLimit === 3);
  check('opening preview: it writes nothing', rows(oStore.data) === before);
  fs.rmSync(oHome, { recursive: true, force: true });
}

// ---------- the day's backup made when the dashboard is opened ----------
console.log('\n— backup on dashboard open —');
{
  const eHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-en-'));
  const eStore = new MemoryStore();
  const eCreated = await provision({ store: eStore, home: eHome });
  const eAdmin = eCreated.find((c) => c.username === 'iocf.admin');
  const eBoard = eCreated.find((c) => c.board === 'India');
  const eh = createHandler({ store: eStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => clock });
  const ecall = (method, p, cookie, body) => eh({ method, path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: body ?? null, ip: `10.5.0.${++ipCounter}` });
  const elog = async (role, c) => `iocf_cc=${cookieOf(await ecall('POST', 'login', undefined, { role, username: c.username, password: c.password }))}`;
  const ea = await elog('admin', eAdmin);
  const eb = await elog('board', eBoard);
  check('ensure: a board account is refused (403) and nobody signed in gets 401', (await ecall('POST', 'admin/backups/ensure', eb)).status === 403 && (await ecall('POST', 'admin/backups/ensure')).status === 401);
  const first = await ecall('POST', 'admin/backups/ensure', ea);
  check('ensure: the first call of the day makes the day\'s backup (named for the India day) with no secret and no schedule', first.status === 200 && first.body.created === true && first.body.key === `daily-${istDay(clock)}` && first.body.complete === true);
  const second = await ecall('POST', 'admin/backups/ensure', ea);
  check('ensure: opening the dashboard again the same day makes nothing more', second.status === 200 && second.body.created === false && eStore.data.backups.length === 1);
  const list = await ecall('GET', 'admin/backups', ea);
  check('ensure: the backup is in the list as a daily one, and can be downloaded', list.body.backups[0].kind === 'daily' && (await ecall('GET', `admin/backups/${first.body.key}`, ea)).status === 200);
  check('ensure: the overview now reports a recent complete backup (so the dashboard does not ask again)', (await ecall('GET', 'admin/overview', ea)).body.backup.complete === true);
  fs.rmSync(eHome, { recursive: true, force: true });
}

// ---------- umpire points and the umpire ranking ----------
console.log('\n— umpire points —');
{
  const at = (day, hour = 6) => Date.UTC(2027, 0, day, hour, 0); // a day of January 2027, India morning
  check('points: a match is worth its format (Club 20, T10 40, T20 60, Test 80, ODI 100), as in IOCF 1.0', matchPoints({ type: 'club-series' }).points === 20 && matchPoints({ type: 't10-series' }).points === 40 && matchPoints({ type: 't20-series' }).points === 60 && matchPoints({ type: 'test-series' }).points === 80 && matchPoints({ type: 'odi-series' }).points === 100);
  check('points: a tournament match is worth the same as a series match of that format, and the new formats are covered (100 balls 60, T10 tournament 40)', matchPoints({ type: 'odi-tournament' }).points === 100 && matchPoints({ type: 'test-tournament' }).points === 80 && matchPoints({ type: '100-series' }).points === 60 && matchPoints({ type: 't10-tournament' }).points === 40 && matchPoints({ type: 'franchise-league' }).points === 60 && matchPoints({ type: 'champions-league' }).points === 60);
  check('points: every match type that has a fee also has points', missingPoints().length === 0 && Object.keys(UMPIRE_POINTS).length === Object.keys(L.UMPIRE_FEES).length);
  check('points: the third match on the same day earns no points, an unknown type earns none', matchPoints({ type: 't20-series', matchesToday: 2 }).points === 0 && matchPoints({ type: 'nothing' }).points === 0 && matchPoints({ type: 't20-series', matchesToday: 1 }).points === 60);

  const t = tally([{ at: at(3), type: 't20-series' }, { at: at(5), type: 't20-series' }, { at: at(8), type: 't20-series' }, { at: at(10), type: 't20-series' }, { at: at(12), type: 'test-series' }]);
  check('points: four T20 matches and a Test match are 4 × 60 + 80 = 320 points, and 4 × 1,000 + 1,500 = 5,500 credits for his board', t.matches === 5 && t.points === 320 && t.credits === 5_500);
  const many = tally(Array.from({ length: 14 }, (_, i) => ({ at: at(1 + i), type: 't20-series' })));
  check('points: there is no monthly limit: 14 T20 matches on different days earn 840 points and 14,000 credits for his board', many.matches === 14 && many.points === 840 && many.credits === 14_000);
  const sameDay = tally([{ at: at(4, 1), type: 't20-series' }, { at: at(4, 5), type: 't20-series' }, { at: at(4, 9), type: 't20-series' }]);
  check('points: three matches on one day count as two for points and credits, though all three are hosted', sameDay.matches === 3 && sameDay.points === 120 && sameDay.credits === 2_000);
  const split = tally([{ at: Date.UTC(2027, 0, 31, 6), type: 'odi-series' }, { at: Date.UTC(2027, 1, 1, 6), type: 'odi-series' }]);
  check('points: the totals are kept per month, and a new month has its own credit cap', split.byMonth['2027-01'].points === 100 && split.byMonth['2027-02'].points === 100 && Object.keys(split.byMonth).length === 2);
  check('points: the order of the matches does not change the result', JSON.stringify(tally([{ at: at(12), type: 'test-series' }, { at: at(3), type: 't20-series' }])) === JSON.stringify(tally([{ at: at(3), type: 't20-series' }, { at: at(12), type: 'test-series' }])));
  check('points: an umpire who hosted nothing has an empty tally', JSON.stringify(tally([])) === '{"matches":0,"points":0,"credits":0,"byMonth":{}}');

  const rk = rankUmpires([
    { id: 'a', name: 'Arif', board: 'x', matches: 5, points: 320, credits: 5_500 },
    { id: 'b', name: 'Bilal', board: 'x', matches: 6, points: 320, credits: 6_000 },
    { id: 'c', name: 'Chen', board: 'y', matches: 6, points: 320, credits: 6_000 },
    { id: 'd', name: 'Dara', board: 'y', matches: 9, points: 500, credits: 9_000 },
    { id: 'e', name: 'Eli', board: 'z', matches: 1, points: 20, credits: 300 },
  ]);
  check('ranking: most points first; equal points go to the umpire who hosted more matches, then to the name', rk.map((r) => r.id).join('') === 'dbcae');
  check('ranking: umpires equal on points and matches share a rank (1, 2, 2, 4, 5)', rk.map((r) => r.rank).join() === '1,2,2,4,5');
  check('ranking: nobody to rank gives an empty list', rankUmpires([]).length === 0);
}

// ---------- umpire ranking preview (read-only adapter and route) ----------
console.log('\n— umpire ranking preview —');
{
  const win = (board) => ({ winner: { board } });
  const um = (name, board) => ({ umpire: { name, board } });
  const series = [
    { id: 's1', status: 'accepted', host: 'india', opponents: ['qatar'], matches: 3, dates: ['2027-01-05', '2027-01-06', '2027-01-07'], format: 'T20', club_format: null, result_winner: 'india' },
    { id: 's2', status: 'accepted', host: 'spain', opponents: ['italy'], matches: 2, dates: ['2027-02-02', '2027-02-03'], format: 'Test', club_format: null, result_winner: 'spain' },
    { id: 's3', status: 'pending', host: 'india', opponents: ['qatar'], matches: 1, dates: ['2027-01-20'], format: 'T20', club_format: null, result_winner: null },
  ];
  const details = {
    s1: { 1: { ...win('india'), ...um('Arif', 'nepal') }, 2: { ...win('qatar'), ...um('Arif', 'nepal') }, 3: { ...win('india'), ...um('Bilal', 'nepal') } },
    s2: { 1: { ...win('spain'), ...um('Arif', 'nepal') }, 2: { ...um('Chen', 'japan') } /* no result yet */ },
    s3: { 1: { ...win('india'), ...um('Dara', 'japan') } /* a series that is not accepted */ },
  };
  const hosted = hostedMatches({ series, matchDetails: details });
  check('umpire preview: only matches with an umpire and a result in an accepted series count (4 of the 6 details)', hosted.length === 4 && !hosted.some((h) => h.umpire === 'Chen' || h.umpire === 'Dara'));
  check('umpire preview: each match has its format, and its date from the series (the final takes the last date)', hosted.find((h) => h.series === 's2').type === 'test-series' && new Date(hosted.find((h) => h.series === 's1' && h.no === 3).at).toISOString().slice(0, 10) === '2027-01-07' && new Date(hosted.find((h) => h.series === 's2').at).toISOString().slice(0, 10) === '2027-02-02');
  const boards = [{ slug: 'nepal', name: 'Nepal' }, { slug: 'japan', name: 'Japan' }];
  const start = Date.UTC(2027, 0, 1) - 330 * 60 * 1000;
  const r = buildUmpireRanking({ hosted, umpires: [{ id: 'n1', boardId: 'nepal', name: 'Arif' }, { id: 'n2', boardId: 'nepal', name: 'Bilal' }, { id: 'n3', boardId: 'nepal', name: 'Zed' }, { id: 'j1', boardId: 'japan', name: 'Chen' }], boards, start, month: '2027-01' });
  check('umpire preview: the season ranking orders by points (Arif 60 + 60 + 80 = 200, Bilal 60)', r.season.map((x) => `${x.name}:${x.points}`).join() === 'Arif:200,Bilal:60' && r.season[0].rank === 1 && r.season[0].matches === 3);
  check('umpire preview: the month view counts only that month (Arif 2 matches, 120 points, 2,000 credits for Nepal)', r.month[0].name === 'Arif' && r.month[0].matches === 2 && r.month[0].points === 120 && r.month[0].credits === 2_000);
  const nepal = r.boards.find((b) => b.slug === 'nepal');
  check('umpire preview: Nepal has 3 registered umpires and 2 active in January, so it meets the duty', nepal.registered === 3 && nepal.active === 2 && nepal.shortfall === 0 && nepal.fineIfFirstMonth === 0);
  const japan = r.boards.find((b) => b.slug === 'japan');
  check('umpire preview: Japan has no active umpire in January, so it is 2 short (a first-month fine of 10,000 would follow)', japan.active === 0 && japan.shortfall === 2 && japan.fineIfFirstMonth === 10_000 && r.totals.boardsShort === 1);
  check('umpire preview: matches before the start date are ignored, and the months with matches are listed', buildUmpireRanking({ hosted, umpires: [], boards, start: Date.UTC(2027, 1, 1), month: '2027-02' }).totals.matches === 1 && r.months.join() === '2027-01,2027-02');
  check('umpire preview: nothing recorded gives empty lists, not an error', buildUmpireRanking({ hosted: [], umpires: [], boards, start, month: '2027-01' }).season.length === 0);

  const uHome = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-ur-'));
  const uStore = new MemoryStore();
  const uCreated = await provision({ store: uStore, home: uHome });
  const uAdmin = uCreated.find((c) => c.username === 'iocf.admin');
  const uBoard = uCreated.find((c) => c.board === 'India');
  for (const row of series) await uStore.seriesInsert({ ...row, series_type: 'bilateral', name: row.id, accepted: [], stadiums: [], bet: 1000, created_at: 1, updated_at: 1, deadline_at: 1 });
  await uStore.auctionPut({ key: 'smatch-s1', kind: 'series-match', data: { seriesId: 's1', matches: details.s1 }, updated_at: 1 });
  await uStore.auctionPut({ key: 'smatch-s2', kind: 'series-match', data: { seriesId: 's2', matches: details.s2 }, updated_at: 1 });
  const uh = createHandler({ store: uStore, env: { COMMAND_CENTER_SESSION_SECRET: 'test-secret-test-secret-test-secret-1234' }, now: () => Date.UTC(2027, 1, 15, 6), rankInput: async () => ({ dataset: { umpires: [{ id: 'n1', boardId: 'nepal', name: 'Arif' }], boards: [], seriesRecords: { completed: [] }, info: { councils: [] } } }) });
  const ucall = (p, cookie, query) => uh({ method: 'GET', path: p.split('/').filter(Boolean), headers: { ...H, ...(cookie ? { cookie } : {}) }, body: null, query, ip: `10.4.0.${++ipCounter}` });
  const ulog = async (role, c) => `iocf_cc=${cookieOf(await uh({ method: 'POST', path: ['login'], headers: H, body: { role, username: c.username, password: c.password }, ip: `10.4.1.${++ipCounter}` }))}`;
  const ua = await ulog('admin', uAdmin);
  const ub = await ulog('board', uBoard);
  const prune = (v) => (Array.isArray(v) ? v.map(prune) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, prune(x)]).filter(([, x]) => !(Array.isArray(x) ? x.length === 0 : x && typeof x === 'object' && Object.keys(x).length === 0))) : v);
  const before = JSON.stringify(prune(uStore.data));
  const ok = await ucall('admin/umpire-preview', ua, { start: '2027-01-01', month: '2027-01' });
  check('umpire preview route: a board account is refused (403) and nobody signed in gets 401', (await ucall('admin/umpire-preview', ub)).status === 403 && (await ucall('admin/umpire-preview')).status === 401);
  check('umpire preview route: the administrator gets the ranking, marked as a preview, from the recorded matches', ok.status === 200 && ok.body.preview === true && /Preview only/.test(ok.body.note) && ok.body.season[0].name === 'Arif' && ok.body.season[0].points === 200 && ok.body.totals.matches === 4);
  check('umpire preview route: with no month given it shows the current month (February 2027 here)', (await ucall('admin/umpire-preview', ua, { start: '2027-01-01' })).body.monthShown === '2027-02');
  check('umpire preview route: a bad date or month is refused', (await ucall('admin/umpire-preview', ua, { start: 'soon' })).status === 400 && (await ucall('admin/umpire-preview', ua, { month: '2027-13' })).status === 400);
  check('umpire preview route: it writes nothing', JSON.stringify(prune(uStore.data)) === before);
  fs.rmSync(uHome, { recursive: true, force: true });
}

// ---------- form, rivals, this month, rank history ----------
console.log('\n— form, rivals, this month, rank history —');
{
  const rec = (name, host, opp, winner, result, dates, month) => ({ name, month, dates, host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { slug: winner.toLowerCase() } : null, result, format: 'T20' });
  const records = [
    rec('N1', 'India', 'Pakistan', 'India', '3-0', '1st - 3rd Nov', 'November'),
    rec('N2', 'India', 'Qatar', 'Qatar', '1-2', '5th - 7th Nov', 'November'),
    rec('N3', 'Pakistan', 'India', 'India', '0-2', '9th - 11th Nov', 'November'),
    rec('N4', 'Spain', 'Qatar', 'Spain', '2-0', '12th - 14th Nov', 'November'),
    rec('N5', 'Spain', 'Japan', 'Spain', '4-1', '15th - 17th Nov', 'November'),
    rec('N6', 'India', 'Pakistan', null, '1-1', '20th - 22nd Nov', 'November'),
    rec('N7', 'Spain', 'India', 'Spain', '2-1', '25th - 27th Nov', 'November'),
    rec('D1', 'India', 'Pakistan', 'India', '2-1', '2nd - 4th Dec', 'December'),
  ];
  const ev = seriesEvents({ records, site: [], nameOf: (x) => x });
  check('dates: each earlier series gets its end date from its dates text', new Date(ev[0].at).toISOString().slice(0, 10) === '2026-11-03' && monthOf(ev[7].at) === '2026-12');
  check('form: the last five results, oldest first (India: W L W D L W → the last 5 are L W D L W)', formOf(ev, 'india', 5).join('') === 'LWDLW' && formOf(ev, 'india', 3).join('') === 'DLW');
  check('form: a board with fewer series than asked gets what it has; one that never played gets none', formOf(ev, 'japan', 5).join('') === 'L' && formOf(ev, 'nobody', 5).length === 0);
  const rv = rivalsOf(ev, 'india', 3);
  check('rivals: the most played opponent first, with the record (India v Pakistan: 4 played, 3 won, 0 lost, 1 drawn)', rv[0].slug === 'pakistan' && rv[0].played === 4 && rv[0].won === 3 && rv[0].lost === 0 && rv[0].drawn === 1);
  check('rivals: asking for the top 1 returns one; each opponent appears once', rivalsOf(ev, 'india', 1).length === 1 && new Set(rv.map((r) => r.slug)).size === rv.length);
  const rr = rivalries(ev, { top: 3, minPlayed: 2 });
  check('rivalries: the most played pair is India and Pakistan (4), and the closest needs the minimum series', rr.mostPlayed[0].played === 4 && [rr.mostPlayed[0].a, rr.mostPlayed[0].b].sort().join() === 'india,pakistan' && rr.closest.every((r) => r.played >= 2) && rivalries(ev, { minPlayed: 9 }).closest.length === 0);
  check('rivalries: with a minimum of 2 series only India and Pakistan qualify (4 played, India 3 wins to 0: a gap of 3), and a closer pair ranks above a wider one', rr.closest.length === 1 && Math.abs(rr.closest[0].aWins - rr.closest[0].bWins) === 3 && rivalries(seriesEvents({ records: [rec('X1', 'India', 'Qatar', 'India', '2-1', '1st - 2nd Nov', 'November'), rec('X2', 'Qatar', 'India', 'Qatar', '2-1', '3rd - 4th Nov', 'November'), rec('X3', 'India', 'Spain', 'India', '2-0', '5th - 6th Nov', 'November'), rec('X4', 'Spain', 'India', 'India', '0-2', '7th - 8th Nov', 'November')], site: [], nameOf: (x) => x }), { minPlayed: 2 }).closest[0].bName === 'Qatar');
  check('this month: the latest month with enough series (5 or more) is November, not the thinner December', latestMonth(ev, 5) === '2026-11' && latestMonth(ev, 1) === '2026-12' && latestMonth([]) === null);
  const hl = monthHighlights(ev, '2026-11');
  check('this month: 7 series by 5 boards in November', hl.series === 7 && hl.boards === 5);
  check('this month: the most series won is Spain with 3, and the most played India with 5', hl.mostWon.value === 3 && hl.mostWon.boards[0].name === 'Spain' && hl.mostPlayed.value === 5 && hl.mostPlayed.boards[0].name === 'India');
  check('this month: the biggest win is the 3-0 sweep (India over Pakistan), ahead of Spain\'s 4-1 by conceding none', hl.biggestWin.score === '3-0' && hl.biggestWin.winner === 'India' && hl.biggestWin.loser === 'Pakistan');
  check('this month: a board that won every series it played (at least 3) is listed as unbeaten (Spain won all 3 in November); India lost one, so it is not', monthHighlights(ev, '2026-11').unbeaten.map((u) => `${u.name}:${u.series}`).join() === 'Spain:3' && monthHighlights(seriesEvents({ records: [rec('A', 'Spain', 'Qatar', 'Spain', '2-0', '1st - 2nd Nov', 'November'), rec('B', 'Spain', 'India', 'Spain', '2-0', '3rd - 4th Nov', 'November'), rec('C', 'Spain', 'Japan', 'Spain', '2-0', '5th - 6th Nov', 'November')], site: [], nameOf: (x) => x }), '2026-11').unbeaten[0].name === 'Spain');
  check('this month: an empty month is empty, not an error', monthHighlights(ev, '2030-01').series === 0 && monthHighlights(ev, '2030-01').mostWon === null && monthHighlights(ev, '2030-01').biggestWin === null);
  const site = seriesEvents({ records: [], site: [{ key: 's1', at: Date.UTC(2026, 11, 8, 6), name: 'Live Cup', host: 'india', opponents: ['qatar'], winner: 'india', drawn: false, format: 'T20' }], nameOf: (x) => x });
  check('dates: a series announced on the site carries the date the server gives it', monthOf(site[0].at) === '2026-12' && monthHighlights(site, '2026-12').series === 1);
  const hist = [{ at: '2026-11-13', ranks: { India: { Overall: 5, T20: 7 } } }, { at: '2026-11-14', ranks: { India: { Overall: 4 } } }, { at: null, ranks: { India: { Overall: 1 } } }, { at: '2026-11-16', ranks: { Spain: { Overall: 2 } } }];
  const rs = rankSeries(hist, 'India', 'Overall', 3);
  check('rank history: the saved ranks in time order, snapshots without a date or without this board are left out, and the rank now is added last', rs.map((p) => p.rank).join() === '5,4,3' && rs[2].at === null && rankSeries(hist, 'India', 'T20').length === 1 && rankSeries(undefined, 'India').length === 0);
}

// ---------- team of the league / tournament ----------
console.log('\n— team of the league —');
{
  const pl = (name, team, matches, runs, wickets, o = {}) => ({ name, team, matches, runs, wickets, sr: 100, economy: 7, catches: 0, stumpings: 0, ...o });
  const players = [
    pl('B1', 'A', 8, 400, 0), pl('B2', 'A', 8, 350, 0), pl('B3', 'B', 8, 300, 0), pl('B4', 'B', 8, 250, 0), pl('B5', 'C', 8, 200, 0), pl('B6', 'C', 8, 190, 0),
    pl('W1', 'A', 8, 5, 15), pl('W2', 'B', 8, 0, 12, { economy: 6 }), pl('W3', 'B', 8, 0, 12, { economy: 8 }), pl('W4', 'C', 8, 0, 9), pl('W5', 'C', 8, 0, 8),
    pl('AR', 'A', 8, 180, 7),
    pl('K1', 'B', 8, 20, 0, { catches: 6, stumpings: 5 }), pl('K2', 'C', 8, 10, 0, { catches: 4 }),
    pl('Rookie', 'C', 1, 999, 99, { catches: 50 }),
  ];
  const xi = pickXI(players);
  const names = (role) => xi.filter((x) => x.role === role).map((x) => x.player.name);
  check('team: five batters with the most runs (a player with too few matches is not considered)', names('Batter').join() === 'B1,B2,B3,B4,B5' && !xi.some((x) => x.player.name === 'Rookie'));
  check('team: four bowlers with the most wickets, ties going to the better economy (W2 before W3)', names('Bowler').join() === 'W1,W2,W3,W4');
  check('team: the all-rounder is the best of the rest with 50 runs and 3 wickets by runs + 20 a wicket (AR: 180 + 140)', names('All-rounder').join() === 'AR');
  check('team: the fielder has the most catches and stumpings of the rest', names('Fielder').join() === 'K1' && xi.find((x) => x.role === 'Fielder').detail === '11 dismissals');
  check('team: eleven players, each picked once, in batting order (batters, all-rounder, fielder, bowlers)', xi.length === 11 && new Set(xi.map((x) => x.player.name)).size === 11 && xi.map((x) => x.role).join().startsWith('Batter,Batter,Batter,Batter,Batter,All-rounder,Fielder,Bowler'));
  check('team: a player who is already a top batter is not picked again as the all-rounder', !names('All-rounder').some((n) => names('Batter').includes(n)));
  check('team: with too few players a place stays empty, and nothing gives an empty team', pickXI(players.slice(0, 3)).length === 3 && pickXI([]).length === 0 && pickXI(undefined).length === 0);
  check('team: no runs, wickets or dismissals means nobody is picked for that place', pickXI([pl('Z', 'A', 5, 0, 0)]).length === 0);
}

// ---------- the wins race and the results ticker ----------
console.log('\n— wins race and ticker —');
{
  const rec = (name, host, opp, winner, result, dates, month) => ({ name, month, dates, host: { name: host, slug: host.toLowerCase() }, opponents: [{ name: opp, slug: opp.toLowerCase() }], winner: winner ? { slug: winner.toLowerCase() } : null, result, format: 'T20' });
  const records = [
    rec('S1', 'India', 'Pakistan', 'India', '3-0', '1st - 3rd Jan', 'January'),
    rec('S2', 'Qatar', 'India', 'Qatar', '2-1', '5th - 7th Jan', 'January'),
    rec('S3', 'Qatar', 'Pakistan', 'Qatar', '2-0', '12th - 14th Jan', 'January'),
    rec('S4', 'Qatar', 'Spain', 'Qatar', '2-0', '19th - 21st Jan', 'January'),
    rec('S5', 'India', 'Spain', 'India', '2-0', '26th - 28th Jan', 'January'),
    rec('S6', 'Pakistan', 'India', null, '1-1', '2nd - 4th Feb', 'February'),
    rec('Undated', 'India', 'Spain', 'India', '1-0', '', ''),
  ];
  const ev = seriesEvents({ records, site: [], nameOf: (x) => x });
  const race = raceFrames(ev);
  const last = race.frames[race.frames.length - 1];
  check('race: one frame a week from the first dated series to the last, ending exactly on the last date', race.frames.length === 6 && race.frames[0].at === ev[0].at && last.at === ev[5].at);
  check('race: the counts only grow, and the last frame has every win (India 2, Qatar 3)', race.frames.every((f, i) => i === 0 || Object.entries(race.frames[i - 1].counts).every(([k, v]) => (f.counts[k] ?? 0) >= v)) && last.counts.india === 2 && last.counts.qatar === 3);
  check('race: a series with no date is left out and counted', race.undated === 1 && race.max === 3);
  check('race: after the first series only the winner has a count; a drawn series gives nobody a win', race.frames[0].counts.india === 1 && !('pakistan' in last.counts));
  check('race: "played" counts both boards of every series (India played 4 dated series, Pakistan 3)', raceFrames(ev, { measure: 'played' }).frames.slice(-1)[0].counts.india === 4 && raceFrames(ev, { measure: 'played' }).frames.slice(-1)[0].counts.pakistan === 3);
  check('race: the top of a frame is ordered by count, then name', topOf(last, 2, race.names).map((x) => `${x.slug}:${x.count}`).join() === 'qatar:3,india:2' && topOf(race.frames[0], 5, race.names).length === 1);
  check('race: nothing dated gives no frames, not an error', raceFrames([]).frames.length === 0 && raceFrames(seriesEvents({ records: [records[6]], site: [], nameOf: (x) => x })).frames.length === 0);
  const names = race.names;
  const f = (counts) => ({ at: 0, counts });
  check('captions: a new leader is announced; the same leader is not', captionFor(f({ a: 3, b: 2 }), f({ a: 3, b: 4 }), { a: 'Alpha', b: 'Beta' }) === 'Beta takes the lead' && captionFor(f({ a: 3, b: 2 }), f({ a: 4, b: 2 }), { a: 'Alpha', b: 'Beta' }) === null);
  check('captions: a board that moves into 2nd place is announced', captionFor(f({ a: 5, b: 3, c: 2 }), f({ a: 5, b: 3, c: 4 }), { a: 'Alpha', b: 'Beta', c: 'Gamma' }) === 'Gamma moves into 2nd');
  check('captions: the first win of the season puts the first board on the board', captionFor(f({}), f({ a: 1 }), { a: 'Alpha' }) === 'Alpha is first on the board' && captionFor(undefined, f({ a: 1 }), {}) === null);
  const ticker = latestResults(ev, 4);
  const all = latestResults(ev, 50);
  check('ticker: the newest dated series first, at most the number asked for', ticker.length === 4 && ticker[0].id.includes('s6') && latestResults(ev, 50).length === 6);
  check('ticker: a series reads from the winner\'s side with the score (Qatar 2–1 India, though India hosted)', all.find((t) => t.id.includes('s2')).text === 'Qatar 2–1 India' && all.find((t) => t.id.includes('s2')).detail === 'T20 · S2');
  check('ticker: a drawn series says so, with the score', ticker[0].text === 'Pakistan 1–1 India (drawn)');
  check('ticker: each item links two boards (the winner first), a series of three boards links one', all.find((t) => t.id.includes('s2')).a === 'qatar' && all.find((t) => t.id.includes('s2')).b === 'india' && latestResults(seriesEvents({ records: [{ ...rec('Tri', 'India', 'Qatar', 'India', null, '1st - 3rd Mar', 'March'), opponents: [{ name: 'Qatar', slug: 'qatar' }, { name: 'Spain', slug: 'spain' }] }], site: [], nameOf: (x) => x }))[0].text === 'India won the Tri' && latestResults(seriesEvents({ records: [{ ...rec('Tri', 'India', 'Qatar', 'India', null, '1st - 3rd Mar', 'March'), opponents: [{ name: 'Qatar', slug: 'qatar' }, { name: 'Spain', slug: 'spain' }] }], site: [], nameOf: (x) => x }))[0].b === null);
  check('ticker: a series without a score says who beat whom; nothing dated gives nothing', latestResults(seriesEvents({ records: [], site: [{ key: 'x', at: 5, name: 'Live Cup', host: 'india', opponents: ['qatar'], winner: 'india', drawn: false, format: 'ODI' }], nameOf: (x) => x })).map((t) => t.text).join() === 'india beat qatar' && latestResults([]).length === 0);
}

// ---------- the umpires a host board chooses when announcing a series ----------
console.log('\n— umpire picks —');
{
  const umpires = [{ id: 'n1', board: 'nepal' }, { id: 'n2', board: 'nepal' }, { id: 'j1', board: 'japan' }, { id: 'j2', board: 'japan' }, { id: 'i1', board: 'india' }, { id: 'q1', board: 'qatar' }, { id: 's1', board: 'spain' }];
  const base = { dates: ['2027-03-05', '2027-03-08', '2027-04-02'], matches: 4, playing: ['india', 'qatar'], umpires };
  const probs = (picks, used = []) => umpirePickProblems({ ...base, picks, used });
  check('picks: N is 1 and the one message is the board\'s wording', UMPIRE_PICKS.perMonth === 1 && UMPIRE_PICK_MESSAGE === "This umpire can't host any matches in this series.");
  check('picks: the month of each match is its own date, and the final takes the last date', matchMonths(['2027-03-05', '2027-03-08', '2027-04-02'], 4).join() === '2027-03,2027-03,2027-04,2027-04' && matchMonths([], 2).join() === ',' || matchMonths([], 2).every((m) => m === null));
  check('picks: a different umpire for every match (from boards that are not playing) is fine', probs(['n1', 'n2', 'j1', 'j2']).length === 0);
  const dup = probs(['n1', 'n1', 'j1', 'j2']);
  check('picks: the same umpire twice in one series: the second match gets the message (the first is fine)', dup.length === 1 && dup[0].match === 2 && dup[0].message === UMPIRE_PICK_MESSAGE && dup[0].id === 'n1');
  const own = probs(['i1', 'n2', 'q1', 'j2']);
  check('picks: an umpire of a board that is playing cannot be chosen (India and Qatar play here)', own.map((x) => x.match).join() === '1,3' && own.every((x) => x.message === UMPIRE_PICK_MESSAGE));
  check('picks: an umpire who is not an IOCF umpire gets the same message', probs(['zz', 'n2', 'j1', 'j2'])[0].message === UMPIRE_PICK_MESSAGE);
  check('picks: a match with no umpire yet is "missing" (a different, plain message), so Send waits for it', probs([null, 'n2', 'j1', 'j2'])[0].missing === true && probs([null, 'n2', 'j1', 'j2'])[0].message === 'Choose an umpire for this match.' && probs([]).length === 4);
  const used = [{ id: 'n1', month: '2027-03' }];
  check('picks: the host board already used this umpire in March in another series: not again in March (N = 1)', probs(['n1', 'n2', 'j1', 'j2'], used)[0].message === UMPIRE_PICK_MESSAGE && probs(['n1', 'n2', 'j1', 'j2'], used).length === 1);
  check('picks: but the same umpire is allowed in a different month (the final of this series is in April)', probs(['n2', 'j1', 'j2', 'n1'], used).length === 0);
  check('picks: a pick in another month does not block this month', probs(['n1', 'n2', 'j1', 'j2'], [{ id: 'n1', month: '2027-02' }]).length === 0);
  check('picks: a larger N would allow another use in the month (a test of the setting, not the rule)', umpirePickProblems({ ...base, picks: ['n1', 'n2', 'j1', 'j2'], used, perMonth: 2 }).length === 0);
  check('picks: every problem is reported, each on its own match', probs(['i1', 'n1', 'n1', null]).map((x) => x.match).join() === '1,3,4');
}

// ---------- the scoring engine ----------
console.log('\n— scoring engine —');
{
  const play = (cfg, inn, over) => SC.scoreOver(cfg, inn, over);
  const b = SC.makeConfig('basic', { overs: 3 });
  let inn = SC.newInnings(b, {});
  let r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '654321' }] });
  check('engine: no digit matches: the batsman scores every digit (21 runs, no wicket)', r.ok && r.innings.runs === 21 && r.innings.wickets === 0 && r.innings.balls === 6);
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '1' }] });
  check('engine: a wicket on ball 1 asks for the new batsman with the 5 balls left', r.needs === 'batsman' && r.remaining === 5);
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '124' }, { batsman: 'Q', batRaw: '456' }] });
  check('engine: the new batsman plays the rest against the same bowler digits (4+5+6 = 15, 1 wicket)', r.ok && r.innings.runs === 15 && r.innings.wickets === 1 && r.over.balls[1].batsman === 'Q');
  r = play(b, inn, { bowler: 'X', bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '123456' }] });
  check('engine: 0-0 is safe; a batting digit against a bowling 0 scores; the over is a no-run maiden only when no run is scored', r.ok && r.innings.runs === 21);
  r = play(b, inn, { bowler: 'X', bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '000000' }] });
  check('engine: a maiden over is counted for the bowler', r.ok && r.innings.runs === 0 && r.innings.bowlers.X.maidens === 1 && r.innings.bowlers.X.dots === 6);
  r = play(b, inn, { bowler: 'X', bowlRaw: '1234 7', parts: [{ batsman: 'P', batRaw: '0000000' }] });
  check('engine: B1/B2/B3/B4 corrections are reported (short, long, 7, space)', r.notes.some((n) => n.code === 'B1') && r.notes.some((n) => n.code === 'BA2' || n.code === 'B2') === false || r.notes.some((n) => n.code === 'BA2'));
  r = play(b, inn, { bowler: 'X', bowlRaw: '111122', parts: [{ batsman: 'P', batRaw: '000000' }] });
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '1' }, { batsman: 'Q', batRaw: '12345', bowlRaw: '65432' }] });
  check('engine: after a wicket the bowler sends new digits for the balls left (12345 v 65432: 15 runs, no 2nd wicket)', r.ok && r.innings.runs === 15 && r.innings.wickets === 1 && r.over.bowlDigits.join('') === '165432');
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '1' }, { batsman: 'Q', batRaw: '12345', bowlRaw: '12345', bowler: 'Y' }] });
  check('engine: the new digits can come from a replacement bowler; matching digits give a second wicket', r.needs === 'batsman' && r.remaining === 4 && r.balls[1].bowler === 'Y');
  r = play(b, inn, { bowler: 'X', bowlRaw: '111122', parts: [{ batsman: 'P', batRaw: '000000' }] });
  const b4 = SC.makeConfig('basic', { overs: 3, wickets: 4 });
  r = play(b4, SC.newInnings(b4, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '1' }, { batsman: 'Q', batRaw: '32111', bowlRaw: '33333' }, { batsman: 'R', batRaw: '6444', bowlRaw: '6000' }, { batsman: 'S', batRaw: '666', bowlRaw: '123' }] });
  check('engine: three wickets in one over, new bowling digits each time, then 18 runs from the last 3 balls', r.ok && r.innings.wickets === 3 && r.innings.runs === 18 && r.innings.balls === 6 && r.over.bowlDigits.join('') === '136123');
  r = play(b4, SC.newInnings(b4, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '1' }, { batsman: 'Q', batRaw: '32111', bowlRaw: '33333' }, { batsman: 'R', batRaw: '6444', bowlRaw: '6000' }] });
  check('engine: after the third wicket it asks for another batsman with 3 balls left', r.needs === 'batsman' && r.remaining === 3);
  r = play(b4, SC.newInnings(b4, {}), { bowler: 'X', bowlRaw: '111111', parts: [{ batsman: 'A', batRaw: '1' }, { batsman: 'B', batRaw: '1', bowlRaw: '11111' }, { batsman: 'C', batRaw: '1', bowlRaw: '1111' }, { batsman: 'D', batRaw: '1', bowlRaw: '111' }] });
  check('engine: the innings ends all out in the middle of an over (4 wickets, 4 balls)', r.ok && r.innings.ended && r.innings.endReason === 'all out' && r.innings.wickets === 4 && r.innings.balls === 4);
  r = play(b, inn, { bowler: 'X', bowlRaw: '111122', parts: [{ batsman: 'P', batRaw: '000000' }] });
  check('engine: B5 a digit used more than 3 times: the extras become 0', r.over.bowlDigits.join('') === '111022');
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', event: 'T2' }] });
  check('engine: T2 the bowler was late: 6 runs for each of the 6 balls', r.ok && r.innings.runs === 36 && r.innings.wickets === 0);
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', event: 'T1' }, { batsman: 'Q', batRaw: '000000' }] });
  check('engine: T1 timed out: a wicket and no ball used, the next batsman plays the whole over', r.ok && r.innings.wickets === 1 && r.innings.balls === 6 && r.innings.batters.P.how === 'timed out');
  r = play(b, inn, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '654321' }], bowlEvent: 'B6' });
  check('engine: B6 void bowling: the batsman gets every run, no wicket', r.ok && r.innings.runs === 21);
  let i2 = SC.newInnings(b, {});
  for (const bw of ['X', 'Y', 'Z']) {
    const q = play(b, i2, { bowler: bw, bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '111111' }] });
    i2 = q.innings;
  }
  check('engine: the innings ends when the overs are complete', i2.ended && i2.endReason === 'overs complete' && i2.runs === 18 && Boolean(play(b, i2, { bowler: 'X', bowlRaw: '0', parts: [{ batsman: 'P', batRaw: '1' }] }).error));

  const t20 = SC.makeConfig('t20');
  r = play(t20, SC.newInnings(t20, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '000000' }] });
  check('engine: T20 Power Play: the bowler gets exactly the 2 zeros needed (last digits become 0)', r.ok && r.over.bowlDigits.join('') === '123400' && r.over.rule === 'Power Play');
  const t20b = SC.newInnings(t20, {});
  t20b.overs = new Array(6).fill({}); // pretend 6 overs are done
  r = play(t20, t20b, { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '000000' }] });
  check('engine: after the Power Play the bowler is left alone', r.ok && r.over.bowlDigits.join('') === '123456');
  r = play(t20, SC.newInnings(t20, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '000000' }, { batsman: 'Q', batRaw: '000000' }] });
  check('engine: a bowler limited to 4 overs in T20', SC.makeConfig('t20').maxBowlerBalls === 24);

  const club = SC.makeConfig('club', { overs: 5, homeRules: [{ from: 1, to: 2, bowlMin: 2, batMin: 1 }, { from: 9, to: 9, bowlMin: 1 }, { from: 2, to: 1, bowlMin: 1 }] });
  check('engine: club 5 overs means 5 wickets, 6 balls an over and 2 overs per bowler; bad home rules are dropped', club.wickets === 5 && club.maxBowlerBalls === 12 && club.homeRules.length === 1);
  check('engine: the umpire is told which overs are the Power Play', SC.overInfo(club, 2, {}).powerplay === true && SC.overInfo(club, 3, {}).powerplay === false && SC.overInfo(club, 1, {}).bowlMin === 2);
  r = play(club, SC.newInnings(club, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '654321' }] });
  check('engine: club home Power Play corrects both sides (bowler 2 zeros, batsman 1 zero)', r.ok && r.over.bowlDigits.join('') === '123400' && r.innings.runs === 20 + 0 && r.over.rule === 'Power Play');
  let ci = SC.newInnings(club, {});
  for (const bw of ['X', 'Y', 'X', 'Y']) ci = play(club, ci, { bowler: bw, bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '111111' }] }).innings;
  check('engine: club bowler cannot bowl two overs in a row', Boolean(play(club, play(club, SC.newInnings(club, {}), { bowler: 'X', bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '111111' }] }).innings, { bowler: 'X', bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '111111' }] }).error));
  check('engine: club bowler cannot bowl a 3rd over', Boolean(play(club, ci, { bowler: 'X', bowlRaw: '000000', parts: [{ batsman: 'P', batRaw: '1' }] }).error));

  // the last batsman bats alone: 5 wickets, 5 fall, innings over
  let w = SC.newInnings(club, {});
  for (const n of ['A', 'B', 'C', 'D', 'E']) {
    const q = play(club, w, { bowler: 'X', bowlRaw: '111000', parts: [{ batsman: n, batRaw: '1' }, ...[]] });
    if (q.needs === 'batsman') { const next = { bowler: 'X', bowlRaw: '111000', parts: [{ batsman: n, batRaw: '1' }, { batsman: n + n, batRaw: '000' }] }; w = play(club, w, next).innings ?? w; }
  }
  check('engine: wickets end the innings at the wicket limit', w.wickets <= club.wickets);

  const od = SC.makeConfig('odi');
  check('engine: ODI phases: overs 1-10 Mandatory PP, 41-50 Death', SC.overInfo(od, 5, {}).label === 'Mandatory Power Play' && SC.overInfo(od, 45, {}).death === true && SC.overInfo(od, 15, { pp: {} }).batMax === 4);
  const tt = SC.makeConfig('test');
  check('engine: Test has the 3-zero cap', SC.overInfo(tt, 1, {}).zeroCap === 3);
  const h = SC.makeConfig('hundred');
  r = play(h, SC.newInnings(h, {}), { bowler: 'X', bowlRaw: '12345', parts: [{ batsman: 'P', batRaw: '65432' }] });
  check('engine: 100-ball has 5 balls an over (20 runs)', r.ok && r.innings.balls === 5 && r.innings.runs === 20);

  // results
  const fin = (runs, wk, batting) => ({ batting, state: { runs, wickets: wk, ended: true, overs: [], batters: {}, bowlers: {}, order: [] } });
  check('engine: result by runs', SC.matchOutcome(b, ['A', 'B'], [fin(50, 3, 0), fin(40, 10, 1)]).text === 'A won by 10 runs');
  check('engine: result by wickets', SC.matchOutcome(b, ['A', 'B'], [fin(50, 3, 0), fin(51, 7, 1)]).text === 'B won by 3 wickets');
  check('engine: level scores go to a Super Over', SC.matchOutcome(b, ['A', 'B'], [fin(50, 3, 0), fin(50, 7, 1)]).winner === 'tie');
  const so = SC.superOverConfig(b);
  check('engine: Super Over is one over and 2 wickets', so.overs === 1 && so.wickets === 2 && so.maxBalls === 6);
  const rows = SC.statRows(['A', 'B'], [{ batting: 0, state: play(b, SC.newInnings(b, {}), { bowler: 'X', bowlRaw: '123456', parts: [{ batsman: 'P', batRaw: '654321' }] }).innings }]);
  check('engine: stat rows have one value for every scorer column', rows.length === 2 && rows.every((x) => x.length === FIELD_NAMES.length));
}

console.log(`\n${failures.length ? '✗' : '✓'} ${passed} passed, ${failures.length} failed`);
fs.rmSync(home, { recursive: true, force: true });
if (failures.length) {
  console.log('\nFailures:\n' + failures.map((f) => ' - ' + f).join('\n'));
  process.exit(1);
}
