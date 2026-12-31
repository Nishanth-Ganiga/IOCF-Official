// Daily backups: one compressed file with every table the Command Center keeps, made once a day and kept for a while, so the administrator
// can download it. Free Supabase projects have no managed backups, so this is the safety copy.
//
//   • The file is JSON, gzip-compressed: { format, version, createdAt, counts, tables: { accounts, series, … } }.
//   • Password hashes are never written (the same rule as the private mirror sheet). Logins are rebuilt from the encrypted register
//     (`npm run cc -- backup`) and the accounts in the file.
//   • A backup is read back and checked against its checksum right after it is written; a damaged one is an error, never a silent copy.
//   • One scheduled ("daily") backup per India day; the last BACKUP_KEEP files (default 14) are kept, and the newest complete one is never removed.
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

export const BACKUP_FORMAT = 'iocf-backup';
export const PSP_TABLES = ['months', 'seats', 'rankings', 'config', 'submissions', 'records', 'transactions'];
/** A download is sent in parts of this many base64 characters (a multiple of 4), so no single response is too large for the host. */
export const PART_CHARS = 3_000_000;

const IST_MS = 330 * 60 * 1000;
/** The India calendar day (YYYY-MM-DD) of an epoch-millisecond time. */
export const istDay = (t) => new Date(t + IST_MS).toISOString().slice(0, 10);
export const istHour = (t) => new Date(t + IST_MS).getUTCHours();

/** How many backups are kept: BACKUP_KEEP, between 3 and 60 (default 14). */
export function keepOf(env = process.env) {
  const n = Number(env.BACKUP_KEEP);
  return Number.isInteger(n) && n >= 3 && n <= 60 ? n : 14;
}

const SECRET_FIELDS = ['password_hash', 'password', 'password_salt', 'salt'];
const scrubAccount = (a) => {
  const out = { ...a };
  for (const k of SECRET_FIELDS) delete out[k];
  return out;
};

/** Reads every table. A table that is not set up in this project is skipped; any other failure is recorded and the backup is "incomplete". */
export async function collect({ store }) {
  const tables = {};
  const errors = {};
  const skipped = [];
  const grab = async (name, read) => {
    try {
      tables[name] = (await read()) ?? [];
    } catch (err) {
      tables[name] = [];
      if (String(err?.code ?? '').endsWith('_missing')) skipped.push(name);
      else errors[name] = String(err?.message ?? err).slice(0, 200);
    }
  };
  await grab('accounts', async () => (await store.list()).map(scrubAccount));
  await grab('module_overrides', () => store.moduleOverrides());
  await grab('audit_latest_1000', () => store.listAudit(1000));
  await grab('series', () => store.seriesList());
  await grab('credit_adjustments', () => store.creditsList());
  await grab('series_stats', () => store.statsList());
  await grab('series_meta', () => store.metaList());
  await grab('rank_state', () => store.rankList());
  await grab('stadiums', () => store.stadiumList());
  await grab('auction', () => store.auctionList({ all: true })); // (including the new players' full pictures)
  await grab('score', () => store.scoreList());
  for (const t of PSP_TABLES) await grab(`psp_${t}`, () => store.pspList(t));
  return { tables, errors, skipped };
}

const sha = (buf) => createHash('sha256').update(buf).digest('hex');

/** What the list shows for a stored backup (never the file itself). */
export const summaryOf = (r) => ({
  key: r.key,
  kind: r.kind,
  createdAt: Number(r.created_at),
  createdBy: r.created_by ?? null,
  sizeBytes: Number(r.size_bytes),
  sha256: r.sha256,
  counts: r.counts ?? {},
  complete: Boolean(r.complete),
  failed: Object.keys(r.errors ?? {}),
  notSetUp: r.skipped ?? [],
});

/** Opens a stored backup and checks it. Returns { ok: true, file } or { ok: false, problem }. */
export function verifyRow(row) {
  try {
    if (!row?.data) return { ok: false, problem: 'The backup file is empty.' };
    const gz = Buffer.from(row.data, 'base64');
    if (sha(gz) !== row.sha256) return { ok: false, problem: 'The checksum does not match: the stored file is damaged.' };
    const file = JSON.parse(gunzipSync(gz).toString('utf8'));
    if (file.format !== BACKUP_FORMAT) return { ok: false, problem: 'This is not an IOCF backup file.' };
    for (const [name, n] of Object.entries(file.counts ?? {})) {
      if ((file.tables?.[name] ?? []).length !== n) return { ok: false, problem: `The row count of ${name} does not match.` };
    }
    return { ok: true, file };
  } catch {
    return { ok: false, problem: 'The file could not be opened.' };
  }
}

/** Newest first; keeps `keep` backups and never removes the newest complete one. */
export async function prune({ store, keep }) {
  const rows = (await store.backupsList({ summary: true })).sort((a, b) => Number(b.created_at) - Number(a.created_at));
  const protectedKey = rows.find((r) => r.complete)?.key;
  let removed = 0;
  for (const r of rows.slice(keep)) {
    if (r.key === protectedKey) continue;
    if (await store.backupsDelete(r.key)) removed++;
  }
  return removed;
}

/** Makes a backup now, stores it, reads it back to check it, and removes the old ones. Returns its summary. */
export async function createBackup({ store, now = Date.now(), kind = 'manual', by = null, env = process.env }) {
  const { tables, errors, skipped } = await collect({ store });
  const counts = Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, v.length]));
  const complete = Object.keys(errors).length === 0;
  const file = {
    format: BACKUP_FORMAT,
    version: 1,
    createdAt: new Date(now).toISOString(),
    createdBy: by,
    kind,
    complete,
    counts,
    failed: errors,
    notSetUp: skipped,
    note: 'Password hashes are not included. The audit log holds the latest 1,000 entries.',
    tables,
  };
  const gz = gzipSync(Buffer.from(JSON.stringify(file), 'utf8'), { level: 9 });
  const stamp = new Date(now).toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const row = {
    key: kind === 'daily' ? `daily-${istDay(now)}` : `manual-${stamp}`,
    kind,
    created_at: now,
    created_by: by,
    size_bytes: gz.length,
    sha256: sha(gz),
    counts,
    complete,
    errors,
    skipped,
    data: gz.toString('base64'),
  };
  await store.backupsPut(row);
  const check = verifyRow(await store.backupsGet(row.key));
  if (!check.ok) throw Object.assign(new Error(`The backup was written but could not be read back correctly: ${check.problem}`), { code: 'backup_unreadable' });
  await prune({ store, keep: keepOf(env) });
  return summaryOf(row);
}

/**
 * The scheduled backup: at most one per India day. With `onlyIfDue` (the server's hourly check) it makes one after 10 pm India time, or when the
 * newest backup is more than 30 hours old, so a day's changes are in the day's file and a missed night is caught up.
 * Returns { created, key, ... }.
 */
export async function runDailyBackup({ store, now = Date.now(), env = process.env, onlyIfDue = false }) {
  const rows = (await store.backupsList({ summary: true })).sort((a, b) => Number(b.created_at) - Number(a.created_at));
  const today = `daily-${istDay(now)}`;
  const existing = rows.find((r) => r.key === today);
  if (existing?.complete) return { created: false, key: today, reason: 'already made today' };
  if (onlyIfDue) {
    const age = rows[0] ? now - Number(rows[0].created_at) : Infinity;
    if (istHour(now) < 22 && age < 30 * 3600_000) return { created: false, key: today, reason: 'not due yet' };
  }
  return { created: true, ...(await createBackup({ store, now, kind: 'daily', by: 'scheduler', env })) };
}
