import { useState } from 'react';
import { api, type UmpireAccount, type UmpireOption } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp, td, th, useLoad } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;

const credentialsText = (c: { username: string; password: string }) => `IOCF UMPIRE CREDENTIALS\nUsername: ${c.username}\nPassword: ${c.password}`;

/** Administrator: the umpire logins for website scoring. A temporary password is shown once, when an account is created or reset. */
export default function AdminUmpires({ nav }: { nav: Nav }) {
  const { data, error, reload } = useLoad(() => api.umpireAccounts(), []);
  const options = useLoad(() => api.umpireOptions(), []);
  const stats = useLoad(() => api.adminUmpireStats(), []);
  const [boardFilter, setBoardFilter] = useState('');
  const [find, setFind] = useState('');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [board, setBoard] = useState('');
  const [iocf, setIocf] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [shown, setShown] = useState<{ username: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!shown) return;
    try {
      await navigator.clipboard.writeText(credentialsText(shown));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setMsg({ tone: 'error', text: 'Could not copy automatically. Select the text and copy it.' });
    }
  };

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    setCopied(false);
    try {
      await f();
      await reload();
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
    setBusy(false);
  };
  const pick = (o: UmpireOption) => {
    setName(o.name);
    setIocf(o.name);
    setBoard(o.board);
    setUsername(o.name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 40));
  };
  const boards = [...new Map((options.data ?? []).map((o) => [o.board, o.boardName])).entries()].sort((x, y) => x[1].localeCompare(y[1]));
  const shownOptions = (options.data ?? []).filter((o) => (!boardFilter || o.board === boardFilter) && (!find.trim() || o.name.toLowerCase().includes(find.trim().toLowerCase()))).slice(0, 60);
  const create = () =>
    run(async () => {
      const r = await api.umpireCreate({ username, name, board: board.trim() || null, iocfUmpire: iocf.trim() || null });
      setShown({ username: r.umpire.username, password: r.password });
      setUsername('');
      setName('');
      setBoard('');
      setIocf('');
    });
  const reset = (u: UmpireAccount) =>
    run(async () => {
      const r = await api.umpireReset(u.username);
      setShown({ username: r.umpire.username, password: r.password });
    });
  const toggle = (u: UmpireAccount) => run(async () => void (await api.umpireStatus(u.username, u.status === 'active' ? 'inactive' : 'active')));

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← BACK TO ADMIN DASHBOARD</button>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>ADMINISTRATOR</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">UMPIRE ACCOUNTS</h1>
      <p className="mt-1 max-w-2xl text-sm text-mist">Umpires sign in with “Umpire Login” and can only score the matches you assign to them.</p>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {msg && <div className="mt-4"><Note tone={msg.tone}>{msg.text}</Note></div>}
      {shown && (
        <div className="mt-4 rounded-xl border border-[#2f9e6b]/50 bg-[#2f9e6b]/10 p-4">
          <p className="text-xs text-mist">The password is shown only now. Copy this message and send it to the umpire.</p>
          <pre className="mt-2 select-all whitespace-pre-wrap rounded-lg border border-white/10 bg-ink p-3 font-mono text-sm text-bone">{credentialsText(shown)}</pre>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => void copy()} className={btn} style={btnGold}>COPY</button>
            <button type="button" onClick={() => setShown(null)} className={btnGhost}>HIDE</button>
            {copied && <span className="text-sm text-[#2f9e6b]">Copied</span>}
          </div>
        </div>
      )}
      <div className="mt-5 space-y-5">
        <Panel title="NEW UMPIRE ACCOUNT" accent={GOLD}>
          <p className="mb-2 text-xs text-smoke">Pick the umpire from the IOCF umpire list (all boards); the details below fill in by themselves.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <select className={field} value={boardFilter} onChange={(e) => setBoardFilter(e.target.value)} aria-label="Board">
              <option value="">All boards</option>
              {boards.map(([slug, label]) => <option key={slug} value={slug}>{label}</option>)}
            </select>
            <input className={field} placeholder="Search by name" value={find} onChange={(e) => setFind(e.target.value)} />
          </div>
          <ul className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-white/10 bg-ink">
            {options.data === null ? <li className="px-3 py-2 text-sm text-smoke">Loading the umpires…</li> : !shownOptions.length ? <li className="px-3 py-2 text-sm text-mist">No umpire matches.</li> : shownOptions.map((o) => (
              <li key={`${o.board}|${o.name}`}>
                <button type="button" disabled={o.hasAccount} onClick={() => pick(o)} className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-white/5 disabled:opacity-50 ${iocf === o.name ? 'bg-[#c9a24b]/15 text-[#c9a24b]' : 'text-bone'}`}>
                  <span>{o.name}</span>
                  <span className="text-[11px] text-smoke">{o.boardName}{o.hasAccount ? ' · has an account' : ''}</span>
                </button>
              </li>
            ))}
          </ul>
          <div className="mt-4" />
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-smoke">Username (letters, numbers, . _ -)
              <input className={`${field} mt-1`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
            </label>
            <label className="text-xs text-smoke">Name
              <input className={`${field} mt-1`} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
            </label>
            <label className="text-xs text-smoke">IOCF umpire name (as in the umpire list, for the umpire ranking — optional)
              <input className={`${field} mt-1`} value={iocf} onChange={(e) => setIocf(e.target.value)} autoComplete="off" />
            </label>
            <label className="text-xs text-smoke">Home board (board slug, e.g. india — optional)
              <input className={`${field} mt-1`} value={board} onChange={(e) => setBoard(e.target.value)} autoComplete="off" />
            </label>
          </div>
          <button type="button" disabled={busy || !username.trim() || !name.trim()} onClick={() => void create()} className={`${btn} mt-4`} style={btnGold}>CREATE ACCOUNT</button>
        </Panel>
        <Panel title={`UMPIRES (${data?.length ?? 0})`}>
          {!data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !data.length ? <p className="text-sm text-mist">No umpire account yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className={th}>USERNAME</th>
                    <th className={th}>NAME</th>
                    <th className={th}>BOARD</th>
                    <th className={th}>STATUS</th>
                    <th className={th}>MATCHES</th>
                    <th className={th}>LAST LOGIN</th>
                    <th className={th} />
                  </tr>
                </thead>
                <tbody>
                  {data.map((u) => (
                    <tr key={u.username} className="border-b border-white/5">
                      <td className={td}>{u.username}</td>
                      <td className={td}>{u.name}{u.iocfUmpire ? <span className="block text-[11px] text-smoke">IOCF: {u.iocfUmpire}</span> : null}</td>
                      <td className={`${td} text-mist`}>{u.board ?? '—'}</td>
                      <td className={td}>{u.status === 'active' ? 'Active' : 'Inactive'}</td>
                      <td className={`${td} text-mist`}>{(() => { const st = stats.data?.find((x) => x.username === u.username); return st ? `${st.finished}/${st.assigned} finished · ${st.corrections} corrections` : '—'; })()}</td>
                      <td className={`${td} text-mist`}>{stamp(u.lastLoginAt)}</td>
                      <td className={`${td} whitespace-nowrap text-right`}>
                        <button type="button" disabled={busy} onClick={() => void reset(u)} className={`${btnGhost} mr-2 !px-3 !py-1.5`}>NEW PASSWORD</button>
                        <button type="button" disabled={busy} onClick={() => void toggle(u)} className={`${btnGhost} !px-3 !py-1.5`}>{u.status === 'active' ? 'SWITCH OFF' : 'SWITCH ON'}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
