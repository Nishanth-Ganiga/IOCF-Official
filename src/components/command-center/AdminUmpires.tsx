import { useState } from 'react';
import { api, type UmpireAccount } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp, td, th, useLoad } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;

/** Administrator: the umpire logins for website scoring. A temporary password is shown once, when an account is created or reset. */
export default function AdminUmpires({ nav }: { nav: Nav }) {
  const { data, error, reload } = useLoad(() => api.umpireAccounts(), []);
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [board, setBoard] = useState('');
  const [iocf, setIocf] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [shown, setShown] = useState<{ username: string; password: string } | null>(null);

  const run = async (f: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await f();
      await reload();
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
    setBusy(false);
  };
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
        <div className="mt-4">
          <Note tone="ok">
            Password for <b>{shown.username}</b>: <b className="select-all font-mono text-base">{shown.password}</b> — it is shown only now. Send it to the umpire and ask them to keep it private.
          </Note>
        </div>
      )}
      <div className="mt-5 space-y-5">
        <Panel title="NEW UMPIRE ACCOUNT" accent={GOLD}>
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
              <table className="w-full min-w-[680px] text-left">
                <thead>
                  <tr className="border-b border-white/10">
                    <th className={th}>USERNAME</th>
                    <th className={th}>NAME</th>
                    <th className={th}>BOARD</th>
                    <th className={th}>STATUS</th>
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
