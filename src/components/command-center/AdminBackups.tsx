import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, type BackupSummary } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, stamp, td, th } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;

const size = (n: number) => (n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const rowsOf = (b: BackupSummary) => Object.values(b.counts).reduce((n, x) => n + x, 0);
const STALE_MS = 26 * 3600_000;

/** Fetches a backup in parts, checks it against its checksum, and saves it as a file. */
async function saveBackup(key: string) {
  const first = await api.backupPart(key, 0);
  let b64 = first.data;
  for (let i = 1; i < first.parts; i++) b64 += (await api.backupPart(key, i)).data;
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  if (globalThis.crypto?.subtle) {
    const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
    const hex = [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (hex !== first.sha256) throw new Error('The downloaded file does not match its checksum, so it was not saved. Please try again.');
  }
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/gzip' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = first.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return first.name;
}

/** Administrator: the daily backup files. Download one and keep a copy somewhere safe: the database is the only copy of the site's data. */
export default function AdminBackups({ nav }: { nav: Nav }) {
  const [data, setData] = useState<{ keep: number; backups: BackupSummary[]; latestDailyAt: number | null } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.adminBackups());
      setError('');
    } catch (e) {
      setError(e instanceof ApiError && e.status === 503 ? e.message : errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const make = async () => {
    setBusy('make');
    setFlash(null);
    try {
      const { backup } = await api.makeBackup();
      await load();
      setFlash({ ok: backup.complete, text: backup.complete ? `Backup made (${size(backup.sizeBytes)}).` : `Backup made, but these tables could not be read: ${backup.failed.join(', ')}.` });
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setBusy('');
  };
  const download = async (key: string) => {
    setBusy(key);
    setFlash(null);
    try {
      const name = await saveBackup(key);
      setFlash({ ok: true, text: `Saved ${name}. Keep it somewhere safe.` });
    } catch (e) {
      setFlash({ ok: false, text: e instanceof Error && !(e instanceof ApiError) ? e.message : errText(e) });
    }
    setBusy('');
  };

  const latest = data?.backups[0];
  const stale = !!data && (!data.latestDailyAt || Date.now() - data.latestDailyAt > STALE_MS);

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO ADMIN DASHBOARD
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">DAILY BACKUPS</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">
          Once a day the site saves one file with everything it keeps (made automatically the first time you open the admin dashboard each day, and on a schedule too when one is switched on): series, credits, stadiums, trades, the salary program, the auction and the board accounts (without passwords). The last {data?.keep ?? 14} files are kept here.
          <b className="text-bone"> Download one regularly (once a week at least) and keep it on your own computer or drive:</b> a copy stored only here is lost if the database is.
        </p>
      </header>

      <div className="mt-6 space-y-4">
        {error && <Note tone="error">{error}</Note>}
        {data && stale && <Note tone="warn">{data.latestDailyAt ? `The last daily backup was made ${stamp(data.latestDailyAt)}, more than a day ago.` : 'No daily backup has been made yet.'} Press “Create backup now”. A backup is also made automatically when you open the admin dashboard.</Note>}
        {data && !stale && latest && !latest.complete && <Note tone="warn">The newest backup is incomplete: these tables could not be read: {latest.failed.join(', ')}.</Note>}
        {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      </div>

      <div className="mt-6">
        <Panel
          title={`STORED BACKUPS (${data?.backups.length ?? '…'})`}
          right={
            <button type="button" disabled={busy === 'make' || !data} onClick={() => void make()} className={btn} style={btnGold}>
              {busy === 'make' ? 'CREATING…' : 'CREATE BACKUP NOW'}
            </button>
          }
        >
          {!data ? (
            <p className="text-sm text-smoke" aria-busy="true">{error ? '' : 'Loading…'}</p>
          ) : !data.backups.length ? (
            <p className="py-8 text-center text-sm text-mist">No backup yet. Press “Create backup now” to make the first one.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className={th}>MADE (INDIA TIME)</th>
                    <th className={th}>TYPE</th>
                    <th className={th}>SIZE</th>
                    <th className={th}>ROWS</th>
                    <th className={th}>CHECK</th>
                    <th className={th} aria-label="Download" />
                  </tr>
                </thead>
                <tbody>
                  {data.backups.map((b) => (
                    <tr key={b.key} className="border-b border-white/5">
                      <td className={td}>{stamp(b.createdAt)}</td>
                      <td className={td}>{b.kind === 'daily' ? 'Daily' : `Manual${b.createdBy ? ` · ${b.createdBy}` : ''}`}</td>
                      <td className={td}>{size(b.sizeBytes)}</td>
                      <td className={td}>{rowsOf(b).toLocaleString('en-US')}</td>
                      <td className={td}>
                        {b.complete ? <span className="text-[#6fcf8e]">Complete</span> : <span className="text-[#d99a2b]" title={b.failed.join(', ')}>Incomplete ({b.failed.length})</span>}
                        <span className="ml-2 font-mono text-[10px] text-smoke" title={`SHA-256 ${b.sha256}`}>{b.sha256.slice(0, 8)}</span>
                      </td>
                      <td className={`${td} text-right`}>
                        <button type="button" disabled={busy === b.key} onClick={() => void download(b.key)} className={btnGhost}>
                          {busy === b.key ? 'PREPARING…' : 'DOWNLOAD'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-6">
        <Panel title="GOOD TO KNOW">
          <ul className="space-y-2 text-sm leading-relaxed text-mist">
            <li>The file is a compressed JSON file (<span className="font-mono text-xs">.json.gz</span>). Each download is checked against its checksum before it is saved.</li>
            <li>Passwords and password hashes are never in the file. Logins are rebuilt from the encrypted register (<span className="font-mono text-xs">npm run cc -- backup</span>), so keep that backup too.</li>
            <li>The audit log in the file holds the latest 1,000 entries.</li>
            <li>This page only makes and downloads backups. Restoring one is done by the developer, from a downloaded file.</li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}
