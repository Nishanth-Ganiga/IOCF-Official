// Storage for the Command Center: accounts, per-board module switches, the audit log and login rate limits.
//
// Three interchangeable stores with the same methods:
//   MemoryStore    — tests
//   FileStore      — local development (a JSON file under .cc-data/, ignored by git)
//   SupabaseStore  — production (Postgres through Supabase's REST API with the service-role key; see schema.sql)
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const nowIso = () => new Date().toISOString();

export class MemoryStore {
  constructor(data) {
    this.data = data ?? { accounts: [], moduleOverrides: [], audit: [], rateLimits: {} };
  }
  async persist() {}

  async seriesList() {
    return (this.data.series ??= []).map((x) => ({ ...x }));
  }
  async seriesGet(id) {
    const r = (this.data.series ??= []).find((x) => x.id === id);
    return r ? { ...r } : null;
  }
  async seriesInsert(row) {
    (this.data.series ??= []).push({ ...row });
    await this.persist();
    return { ...row };
  }
  async seriesUpdate(id, patch) {
    const r = (this.data.series ??= []).find((x) => x.id === id);
    if (!r) return null;
    Object.assign(r, patch);
    await this.persist();
    return { ...r };
  }
  async statsList({ summary = false } = {}) {
    return (this.data.stats ??= []).map((x) => (summary ? { ...x, rows: undefined, fields: undefined } : { ...x }));
  }
  async statsGet(key) {
    const r = (this.data.stats ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async statsPut(row) {
    const list = (this.data.stats ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async statsDelete(key) {
    const list = (this.data.stats ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  async metaList() {
    return (this.data.meta ??= []).map((x) => ({ ...x }));
  }
  /** The salary program's tables (see psp.sql): rows are keyed by `key` inside each table. */
  async pspList(table) {
    return ((this.data.psp ??= {})[table] ??= []).map((x) => ({ ...x }));
  }
  async pspGet(table, key) {
    const r = ((this.data.psp ??= {})[table] ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async pspPut(table, row) {
    const list = ((this.data.psp ??= {})[table] ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  /** Adds rows whose key does not exist yet; an existing row is never overwritten. */
  async pspInsertMany(table, rows) {
    const list = ((this.data.psp ??= {})[table] ??= []);
    for (const row of rows) if (!list.some((x) => x.key === row.key)) list.push({ ...row });
    await this.persist();
  }
  async pspDelete(table, key) {
    const list = ((this.data.psp ??= {})[table] ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  /** Daily backups (see backups.sql): { key, kind, created_at, size_bytes, sha256, counts, complete, errors, skipped, data }. `summary` leaves the file out. */
  async backupsList({ summary = false } = {}) {
    return (this.data.backups ??= []).map(({ data, ...rest }) => (summary ? { ...rest } : { ...rest, data }));
  }
  async backupsGet(key) {
    const r = (this.data.backups ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async backupsPut(row) {
    const list = (this.data.backups ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async backupsDelete(key) {
    const list = (this.data.backups ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  /** The Major League Cricket 2027 auction (see auction.sql): keyed rows { key, kind, data, updated_at, updated_by }. */
  async auctionList({ all = false } = {}) {
    return (this.data.auction ??= []).filter((x) => all || x.kind !== 'trade-photo').map((x) => ({ ...x })); // (the new players' full pictures are left out unless `all`: read them one at a time with auctionGet)
  }
  async auctionGet(key) {
    const r = (this.data.auction ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async auctionPut(row) {
    const list = (this.data.auction ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async auctionDelete(key) {
    const list = (this.data.auction ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  /** Website scoring (see scoring.sql): keyed rows { key, kind, data, updated_at, updated_by } for umpire accounts, scored matches, availability. */
  async scoreList({ kind = null } = {}) {
    return (this.data.score ??= []).filter((x) => !kind || x.kind === kind).map((x) => ({ ...x }));
  }
  async scoreGet(key) {
    const r = (this.data.score ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async scorePut(row) {
    const list = (this.data.score ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async scoreDelete(key) {
    const list = (this.data.score ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  async stadiumList() {
    return (this.data.stadiums ??= []).map((x) => ({ ...x }));
  }
  async stadiumGet(key) {
    const r = (this.data.stadiums ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async stadiumPut(row) {
    const list = (this.data.stadiums ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async stadiumDelete(key) {
    const list = (this.data.stadiums ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  async rankList() {
    return (this.data.rank ??= []).map((x) => ({ ...x }));
  }
  async rankGet(key) {
    const r = (this.data.rank ??= []).find((x) => x.key === key);
    return r ? { ...r } : null;
  }
  async rankPutMany(rows) {
    const list = (this.data.rank ??= []);
    for (const row of rows) {
      const i = list.findIndex((x) => x.key === row.key);
      if (i >= 0) list[i] = { ...row };
      else list.push({ ...row });
    }
    await this.persist();
  }
  async metaPut(row) {
    const list = (this.data.meta ??= []);
    const i = list.findIndex((x) => x.key === row.key);
    if (i >= 0) list[i] = { ...row };
    else list.push({ ...row });
    await this.persist();
    return { ...row };
  }
  async metaDelete(key) {
    const list = (this.data.meta ??= []);
    const i = list.findIndex((x) => x.key === key);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  async creditsList() {
    return (this.data.credits ??= []).map((x) => ({ ...x }));
  }
  async creditsInsert(row) {
    (this.data.credits ??= []).push({ ...row });
    await this.persist();
    return { ...row };
  }
  async creditsUpdate(id, patch) {
    const r = (this.data.credits ??= []).find((x) => x.id === id);
    if (!r) return null;
    Object.assign(r, patch);
    await this.persist();
    return { ...r };
  }
  async creditsDelete(id) {
    const list = (this.data.credits ??= []);
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }
  /** Returns true if a series was removed. */
  async seriesDelete(id) {
    const list = (this.data.series ??= []);
    const i = list.findIndex((x) => x.id === id);
    if (i < 0) return false;
    list.splice(i, 1);
    await this.persist();
    return true;
  }

  async findByUsername(username) {
    const u = String(username ?? '').trim().toLowerCase();
    return this.data.accounts.find((a) => a.username === u) ?? null;
  }
  async findById(id) {
    return this.data.accounts.find((a) => a.id === id) ?? null;
  }
  async list() {
    return [...this.data.accounts].sort((a, b) => a.account_id.localeCompare(b.account_id));
  }
  async create(rec) {
    const t = nowIso();
    const row = { id: randomUUID(), session_version: 1, failed_logins: 0, locked_until: null, last_login_at: null, created_at: t, updated_at: t, status: 'active', ...rec };
    if (this.data.accounts.some((a) => a.username === row.username || a.account_id === row.account_id)) throw new Error('Account already exists');
    this.data.accounts.push(row);
    await this.persist();
    return row;
  }
  async update(id, patch) {
    const row = this.data.accounts.find((a) => a.id === id);
    if (!row) return null;
    Object.assign(row, patch, { updated_at: nowIso() });
    await this.persist();
    return row;
  }
  async moduleOverrides(boardSlug) {
    return this.data.moduleOverrides.filter((m) => !boardSlug || m.board_slug === boardSlug);
  }
  async setModuleOverride(boardSlug, moduleId, enabled) {
    const row = this.data.moduleOverrides.find((m) => m.board_slug === boardSlug && m.module_id === moduleId);
    if (row) Object.assign(row, { enabled, updated_at: nowIso() });
    else this.data.moduleOverrides.push({ board_slug: boardSlug, module_id: moduleId, enabled, updated_at: nowIso() });
    await this.persist();
  }
  async addAudit(entry) {
    this.data.audit.push({ id: randomUUID(), at: nowIso(), ...entry });
    if (this.data.audit.length > 5000) this.data.audit.splice(0, this.data.audit.length - 5000);
    await this.persist();
  }
  async listAudit(limit = 20) {
    return this.data.audit.slice(-limit).reverse();
  }
  /** Failed-attempt counter for a key within a time window. */
  async getRate(key, now) {
    const r = this.data.rateLimits[key];
    return r && r.reset_at > now ? r : { count: 0, reset_at: 0 };
  }
  async bumpRate(key, windowMs, now) {
    const cur = await this.getRate(key, now);
    const next = { count: cur.count + 1, reset_at: cur.count ? cur.reset_at : now + windowMs };
    this.data.rateLimits[key] = next;
    await this.persist();
    return next;
  }
  async clearRate(key) {
    delete this.data.rateLimits[key];
    await this.persist();
  }
}

export class FileStore extends MemoryStore {
  constructor(file) {
    let data;
    try {
      data = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      data = undefined;
    }
    super(data);
    this.file = file;
  }
  async persist() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}

/** The series table (command_series, see series.sql) through Supabase REST. Shared by the full store and the single-table store. */
export class SeriesRest {
  constructor({ url, serviceKey, fetchImpl = fetch, table = 'command_series' }) {
    this.url = `${url.replace(/\/$/, '')}/rest/v1/${table}`;
    this.headers = { apikey: serviceKey, ...(serviceKey.startsWith('sb_') ? {} : { authorization: `Bearer ${serviceKey}` }), 'content-type': 'application/json' };
    this.fetch = fetchImpl;
  }
  async req(method, query, body, extra = {}) {
    const res = await this.fetch(`${this.url}${query}`, { method, headers: { ...this.headers, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 404) throw Object.assign(new Error('The series table does not exist yet.'), { code: 'series_missing' });
    if (!res.ok) {
      // a column the code needs is missing: the series SQL in Supabase is out of date
      if (res.status === 400 && /PGRST204|column/i.test(await res.text().catch(() => ''))) throw Object.assign(new Error('The series table is out of date.'), { code: 'series_outdated' });
      throw new Error(`Database request failed (${res.status})`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  /** Only series that changed since the last read are downloaded (the cheap id + updated_at index is read, the rest come from memory). */
  async seriesList() {
    const have = this.cache;
    if (!have || !have.size) {
      const rows = (await this.req('GET', '?select=*&order=created_at.desc')) ?? [];
      this.cache = new Map(rows.map((r) => [r.id, r]));
      return rows;
    }
    const index = (await this.req('GET', '?select=id,updated_at&order=created_at.desc')) ?? [];
    const next = new Map();
    const stale = [];
    for (const i of index) {
      const row = have.get(i.id);
      if (row && row.updated_at === i.updated_at) next.set(i.id, row);
      else stale.push(i.id);
    }
    for (let at = 0; at < stale.length; at += 40) {
      const rows = (await this.req('GET', `?select=*&id=in.(${stale.slice(at, at + 40).map(encodeURIComponent).join(',')})`)) ?? [];
      for (const r of rows) next.set(r.id, r);
    }
    const out = index.map((i) => next.get(i.id)).filter(Boolean);
    this.cache = new Map(out.map((r) => [r.id, r]));
    return out;
  }
  async seriesGet(id) {
    return (await this.req('GET', `?select=*&id=eq.${encodeURIComponent(id)}&limit=1`))?.[0] ?? null;
  }
  async seriesInsert(row) {
    return (await this.req('POST', '', row, { prefer: 'return=representation' }))[0];
  }
  async seriesUpdate(id, patch) {
    return (await this.req('PATCH', `?id=eq.${encodeURIComponent(id)}`, patch, { prefer: 'return=representation' }))?.[0] ?? null;
  }
  async seriesDelete(id) {
    return ((await this.req('DELETE', `?id=eq.${encodeURIComponent(id)}`, undefined, { prefer: 'return=representation' })) ?? []).length > 0;
  }
}

/** Two small tables keyed by text: series player statistics (command_series_stats) and the formats given to earlier series (command_series_meta). */
export class KeyedRest {
  constructor({ url, serviceKey, fetchImpl = fetch, table, missing, code = 'stats_missing', stamp = null }) {
    this.url = `${url.replace(/\/$/, '')}/rest/v1/${table}`;
    this.headers = { apikey: serviceKey, ...(serviceKey.startsWith('sb_') ? {} : { authorization: `Bearer ${serviceKey}` }), 'content-type': 'application/json' };
    this.fetch = fetchImpl;
    this.missing = missing;
    this.code = code;
    this.stamp = stamp; // a column every write changes (uploaded_at / updated_at): lets list() download only the rows that changed
    this.cache = new Map(); // extra filter -> Map(key -> row)
  }
  /** Every row, but only rows that changed since the last read are downloaded: the cheap key+stamp index is read, unchanged rows come from memory. */
  async listChanged(extra = '') {
    const have = this.cache.get(extra);
    if (!have || !have.size) {
      const rows = await this.listAll('*', extra);
      this.cache.set(extra, new Map(rows.map((r) => [r.key, r])));
      return rows;
    }
    const index = await this.listAll(`key,${this.stamp}`, extra);
    const next = new Map();
    const stale = [];
    for (const i of index) {
      const row = have.get(i.key);
      if (row && row[this.stamp] === i[this.stamp]) next.set(i.key, row);
      else stale.push(i.key);
    }
    for (let at = 0; at < stale.length; at += 40) {
      const part = stale.slice(at, at + 40);
      const list = part.map((k) => `"${String(k).replace(/"/g, '\\"')}"`).join(',');
      const rows = (await this.req('GET', `?select=*&key=in.(${encodeURIComponent(list)})&order=key.asc`)) ?? [];
      for (const r of rows) next.set(r.key, r);
    }
    const out = index.map((i) => next.get(i.key)).filter(Boolean);
    this.cache.set(extra, new Map(out.map((r) => [r.key, r])));
    return out;
  }
  async req(method, query, body, extra = {}) {
    const res = await this.fetch(`${this.url}${query}`, { method, headers: { ...this.headers, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 404) throw Object.assign(new Error(`The ${this.missing} table does not exist yet.`), { code: this.code });
    if (!res.ok) throw new Error(`Database request failed (${res.status})`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  /** Every row. Supabase returns at most 1000 rows a request, so a long table is read page by page. */
  async list(select = '*', extra = '') {
    return this.stamp && select === '*' ? this.listChanged(extra) : this.listAll(select, extra);
  }
  async listAll(select = '*', extra = '') {
    const PAGE = 1000;
    const out = [];
    for (let offset = 0; ; offset += PAGE) {
      const page = (await this.req('GET', `?select=${select}&order=key.asc${extra}&limit=${PAGE}&offset=${offset}`)) ?? [];
      out.push(...page);
      if (page.length < PAGE) return out;
    }
  }
  /** Adds rows that do not exist yet, in one request; a row whose key exists is left exactly as it is (never overwritten). */
  async insertMany(rows) {
    if (rows.length) await this.req('POST', '?on_conflict=key', rows, { prefer: 'resolution=ignore-duplicates,return=minimal' });
  }
  async get(key) {
    return (await this.req('GET', `?select=*&key=eq.${encodeURIComponent(key)}&limit=1`))?.[0] ?? null;
  }
  async put(row) {
    return (await this.req('POST', '?on_conflict=key', row, { prefer: 'resolution=merge-duplicates,return=representation' }))[0];
  }
  async putMany(rows) {
    if (rows.length) await this.req('POST', '?on_conflict=key', rows, { prefer: 'resolution=merge-duplicates,return=minimal' });
  }
  async delete(key) {
    return ((await this.req('DELETE', `?key=eq.${encodeURIComponent(key)}`, undefined, { prefer: 'return=representation' })) ?? []).length > 0;
  }
}

/** Binds the two keyed tables to the store method names used by the handler. */
export function keyedMethods(url, serviceKey, fetchImpl) {
  const stats = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_series_stats', missing: 'series statistics', stamp: 'uploaded_at' });
  const meta = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_series_meta', missing: 'series details', stamp: 'updated_at' });
  const rank = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_rank_state', missing: 'rankings', stamp: 'updated_at' });
  const stadiums = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_stadiums', missing: 'stadium requests', code: 'stadiums_missing' });
  const auction = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_auction', missing: 'auction', code: 'auction_missing', stamp: 'updated_at' });
  const score = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_score', missing: 'scoring', code: 'score_missing', stamp: 'updated_at' });
  const backups = new KeyedRest({ url, serviceKey, fetchImpl, table: 'command_backups', missing: 'backups', code: 'backups_missing' });
  const psp = {};
  const pspTable = (t) => (psp[t] ??= new KeyedRest({ url, serviceKey, fetchImpl, table: `command_psp_${t}`, missing: 'salary program', code: 'psp_missing' }));
  return {
    statsList: ({ summary = false } = {}) => stats.list(summary ? 'key,kind,name,title,tour,players,uploaded_at,uploaded_by' : '*'),
    statsGet: (key) => stats.get(key),
    statsPut: (row) => stats.put(row),
    statsDelete: (key) => stats.delete(key),
    metaList: () => meta.list(),
    metaPut: (row) => meta.put(row),
    metaDelete: (key) => meta.delete(key),
    rankList: () => rank.list(),
    rankGet: (key) => rank.get(key),
    rankPutMany: (rows) => rank.putMany(rows),
    pspList: (t) => pspTable(t).list(),
    pspGet: (t, key) => pspTable(t).get(key),
    pspPut: (t, row) => pspTable(t).put(row),
    pspInsertMany: (t, rows) => pspTable(t).insertMany(rows),
    pspDelete: (t, key) => pspTable(t).delete(key),
    backupsList: ({ summary = false } = {}) => backups.list(summary ? 'key,kind,created_at,created_by,size_bytes,sha256,counts,complete,errors,skipped' : '*'),
    backupsGet: (key) => backups.get(key),
    // putMany asks Supabase to return nothing: a backup row is the whole file, and sending it back would double the transfer
    backupsPut: (row) => backups.putMany([row]),
    backupsDelete: (key) => backups.delete(key),
    auctionList: ({ all = false } = {}) => auction.list('*', all ? '' : '&kind=not.eq.trade-photo'), // (the new players' full pictures are left out unless `all`: read one at a time with auctionGet)
    auctionGet: (key) => auction.get(key),
    auctionPut: (row) => auction.put(row),
    auctionDelete: (key) => auction.delete(key),
    scoreList: ({ kind = null } = {}) => score.list('*', kind ? `&kind=eq.${encodeURIComponent(kind)}` : ''), // (a kind at a time: notifications and availability are small, matches are not)
    scoreGet: (key) => score.get(key),
    scorePut: (row) => score.put(row),
    scoreDelete: (key) => score.delete(key),
    stadiumList: () => stadiums.list(),
    stadiumGet: (key) => stadiums.get(key),
    stadiumPut: (row) => stadiums.put(row),
    stadiumDelete: (key) => stadiums.delete(key),
  };
}

/** The manual credit adjustments table (command_credit_adjustments, see credits.sql). */
export class CreditsRest {
  constructor({ url, serviceKey, fetchImpl = fetch, table = 'command_credit_adjustments' }) {
    this.url = `${url.replace(/\/$/, '')}/rest/v1/${table}`;
    this.headers = { apikey: serviceKey, ...(serviceKey.startsWith('sb_') ? {} : { authorization: `Bearer ${serviceKey}` }), 'content-type': 'application/json' };
    this.fetch = fetchImpl;
  }
  async req(method, query, body, extra = {}) {
    const res = await this.fetch(`${this.url}${query}`, { method, headers: { ...this.headers, ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
    if (res.status === 404) throw Object.assign(new Error('The credits table does not exist yet.'), { code: 'credits_missing' });
    if (!res.ok) {
      if (res.status === 400 && /PGRST204|column/i.test(await res.text().catch(() => ''))) throw Object.assign(new Error('The credits table is out of date.'), { code: 'credits_outdated' });
      throw new Error(`Database request failed (${res.status})`);
    }
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  async creditsList() {
    return (await this.req('GET', '?select=*&order=created_at.desc')) ?? [];
  }
  async creditsInsert(row) {
    return (await this.req('POST', '', row, { prefer: 'return=representation' }))[0];
  }
  async creditsUpdate(id, patch) {
    return (await this.req('PATCH', `?id=eq.${encodeURIComponent(id)}`, patch, { prefer: 'return=representation' }))?.[0] ?? null;
  }
  async creditsDelete(id) {
    return ((await this.req('DELETE', `?id=eq.${encodeURIComponent(id)}`, undefined, { prefer: 'return=representation' })) ?? []).length > 0;
  }
}

/** Postgres via Supabase REST. Only the server holds the service-role key; the tables allow no other access (schema.sql). */
export class SupabaseStore {
  constructor({ url, serviceKey, fetchImpl = fetch }) {
    this.base = `${url.replace(/\/$/, '')}/rest/v1`;
    // Supabase's newer keys (sb_secret_…) are not JWTs and go in the apikey header alone; the older service_role JWT goes in both
    this.headers = { apikey: serviceKey, ...(serviceKey.startsWith('sb_') ? {} : { authorization: `Bearer ${serviceKey}` }), 'content-type': 'application/json' };
    this.fetch = fetchImpl;
    this.seriesRest = new SeriesRest({ url, serviceKey, fetchImpl });
    this.creditsRest = new CreditsRest({ url, serviceKey, fetchImpl });
    Object.assign(this, keyedMethods(url, serviceKey, fetchImpl));
  }
  creditsList() { return this.creditsRest.creditsList(); }
  creditsInsert(row) { return this.creditsRest.creditsInsert(row); }
  creditsUpdate(id, patch) { return this.creditsRest.creditsUpdate(id, patch); }
  creditsDelete(id) { return this.creditsRest.creditsDelete(id); }
  seriesList() { return this.seriesRest.seriesList(); }
  seriesGet(id) { return this.seriesRest.seriesGet(id); }
  seriesInsert(row) { return this.seriesRest.seriesInsert(row); }
  seriesUpdate(id, patch) { return this.seriesRest.seriesUpdate(id, patch); }
  seriesDelete(id) { return this.seriesRest.seriesDelete(id); }
  async req(method, pathAndQuery, body, extra = {}) {
    const res = await this.fetch(`${this.base}/${pathAndQuery}`, {
      method,
      headers: { ...this.headers, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error(`Database request failed (${res.status})`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  async findByUsername(username) {
    const u = encodeURIComponent(String(username ?? '').trim().toLowerCase());
    return (await this.req('GET', `command_accounts?username=eq.${u}&limit=1`))?.[0] ?? null;
  }
  async findById(id) {
    return (await this.req('GET', `command_accounts?id=eq.${encodeURIComponent(id)}&limit=1`))?.[0] ?? null;
  }
  async list() {
    return this.req('GET', 'command_accounts?order=account_id.asc');
  }
  async create(rec) {
    return (await this.req('POST', 'command_accounts', rec, { prefer: 'return=representation' }))[0];
  }
  async update(id, patch) {
    return (await this.req('PATCH', `command_accounts?id=eq.${encodeURIComponent(id)}`, { ...patch, updated_at: nowIso() }, { prefer: 'return=representation' }))?.[0] ?? null;
  }
  async moduleOverrides(boardSlug) {
    return this.req('GET', `command_board_modules${boardSlug ? `?board_slug=eq.${encodeURIComponent(boardSlug)}` : ''}`);
  }
  async setModuleOverride(boardSlug, moduleId, enabled) {
    await this.req('POST', 'command_board_modules?on_conflict=board_slug,module_id', { board_slug: boardSlug, module_id: moduleId, enabled, updated_at: nowIso() }, { prefer: 'resolution=merge-duplicates' });
  }
  async addAudit(entry) {
    await this.req('POST', 'command_audit_log', entry);
  }
  async listAudit(limit = 20) {
    return this.req('GET', `command_audit_log?order=at.desc&limit=${Number(limit) || 20}`);
  }
  async getRate(key, now) {
    const r = (await this.req('GET', `command_rate_limits?key=eq.${encodeURIComponent(key)}&limit=1`))?.[0];
    return r && Number(r.reset_at) > now ? { count: r.count, reset_at: Number(r.reset_at) } : { count: 0, reset_at: 0 };
  }
  async bumpRate(key, windowMs, now) {
    const cur = await this.getRate(key, now);
    const next = { key, count: cur.count + 1, reset_at: cur.count ? cur.reset_at : now + windowMs };
    await this.req('POST', 'command_rate_limits?on_conflict=key', next, { prefer: 'resolution=merge-duplicates' });
    return next;
  }
  async clearRate(key) {
    await this.req('DELETE', `command_rate_limits?key=eq.${encodeURIComponent(key)}`);
  }
}

/** The store the environment asks for, or null if none is configured (the API then answers 503). */
export function storeFromEnv(env = process.env, root = process.cwd()) {
  if (env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY) return new SupabaseStore({ url: env.SUPABASE_URL, serviceKey: env.SUPABASE_SERVICE_ROLE_KEY });
  if (env.COMMAND_CENTER_STORE === 'file') return new FileStore(path.join(root, '.cc-data', 'store.json'));
  return null;
}
