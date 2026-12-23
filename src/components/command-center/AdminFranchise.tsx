import { useCallback, useEffect, useState } from 'react';
import { api, type FranchiseAdmin } from '../../data/commandApi';
import { registrationNotice, registrationState } from '../../data/commandCenter/franchiseLeagues.mjs';
import { Badge, Confirm, GOLD, Note, Panel, Tile, errText, stamp } from './Iocf2Ui';
import { AdminResults } from './AuctionResults';

type Nav = (...parts: string[]) => void;

/** Administrator: Franchise League Details. For Major League Cricket 2027 and Emirates Elite League 2027, every board's registration list. */
export default function AdminFranchise({ nav, league }: { nav: Nav; league?: string }) {
  const [data, setData] = useState<FranchiseAdmin | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState('');
  const [reopen, setReopen] = useState('');
  const [remove, setRemove] = useState('');
  const [resetKey, setResetKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.adminFranchise());
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const current = data?.leagues.find((l) => l.id === league) ?? data?.leagues[0];
  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← BACK TO ADMIN DASHBOARD</button>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>ADMINISTRATOR</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">FRANCHISE LEAGUE DETAILS</h1>
      <p className="mt-2 max-w-3xl text-sm text-mist">The player lists boards send for each franchise league appear here as soon as they are sent.</p>
      <div className="mt-4"><Note>{registrationNotice(registrationState(Date.now()))} Boards cannot register outside these dates; you can always act for a board.</Note></div>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {!data && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading…</p>}
      {data && current && (
        <>
          <nav aria-label="Franchise leagues" className="mt-5 flex flex-wrap gap-2">
            {data.leagues.map((l) => (
              <button key={l.id} type="button" aria-pressed={l.id === current.id} onClick={() => { nav('franchise', l.id); setOpen(''); setFlash(null); }} className="rounded-full border px-4 py-1.5 text-xs font-semibold tracking-[0.14em]" style={l.id === current.id ? { background: GOLD, color: '#0b0b0f', borderColor: GOLD } : { borderColor: 'rgba(255,255,255,0.15)', color: '#c9c8d0' }}>
                {l.name.toUpperCase()}{l.submittedBoards ? ` · ${l.submittedBoards}` : ''}
              </button>
            ))}
          </nav>
          {flash && <div className="mt-4"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Boards that sent a list" value={`${current.submittedBoards} / ${data.totalBoards}`} sub={current.hostBoard ? `${current.hostBoard.name} hosts: teams first, then its remaining players` : undefined} color={GOLD} />
            <Tile label="Players registered" value={current.totalPlayers} />
            <Tile label="Boards not sent" value={current.notSent.length} />
            <Tile label="Drafts in progress" value={current.notSent.filter((x) => x.draft).length} />
          </div>

          <div className="mt-5 space-y-5">
            {current.teams && (
              <Panel title={`TEAMS DETAILS · FILLED IN BY THE ${current.hostBoard?.name.toUpperCase()} BOARD`} accent={GOLD}>
                {!current.teams.length ? <p className="text-sm text-mist">The {current.hostBoard?.name} board has not added any team yet.</p> : (
                  <ul className="grid gap-3 md:grid-cols-2">
                    {current.teams.map((t) => (
                      <li key={t.slot} className="flex items-center gap-3 rounded-xl border border-white/10 bg-ink p-3">
                        <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/10">{t.logo ? <img src={t.logo} alt={`${t.name} logo`} className="h-full w-full object-contain" /> : <span className="text-[9px] text-smoke">NO LOGO</span>}</span>
                        <span className="min-w-0 text-sm">
                          <span className="block font-display text-lg tracking-wide text-bone">{t.slot}. {t.name.toUpperCase()}</span>
                          <span className="block text-mist">Captain: <b className="text-bone">{t.captainName ?? '—'}</b></span>
                          <span className="block text-mist">Marquee: <b className="text-bone">{t.marqueeName ?? '—'}</b></span>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs text-smoke">{current.teams.length} of 8 teams added.</p>
              </Panel>
            )}
            {current.direct && (
              <Panel title={`DIRECT SIGNINGS · ${current.name.toUpperCase()}`} accent={GOLD}>
                <p className="mb-3 text-sm text-mist">Each team can sign one player from another board. The request goes to that player&apos;s board, which must accept before the signing is approved. Every request and answer is listed here.</p>
                {!current.direct.length ? <p className="text-sm text-mist">No direct signing request has been made yet.</p> : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead><tr><th className="px-3 py-2 text-left text-[10px] font-semibold tracking-[0.14em] text-smoke">TEAM</th><th className="px-3 py-2 text-left text-[10px] font-semibold tracking-[0.14em] text-smoke">PLAYER</th><th className="px-3 py-2 text-left text-[10px] font-semibold tracking-[0.14em] text-smoke">FROM → TO</th><th className="px-3 py-2 text-left text-[10px] font-semibold tracking-[0.14em] text-smoke">STATUS</th><th className="px-3 py-2" /></tr></thead>
                      <tbody className="divide-y divide-white/5">
                        {current.direct.map((r) => (
                          <tr key={r.slot} className="align-top">
                            <td className="px-3 py-2.5 text-sm text-bone">{r.slot}. {r.teamName}</td>
                            <td className="px-3 py-2.5 text-sm text-bone">{r.playerName}</td>
                            <td className="px-3 py-2.5 text-sm text-mist">{r.hostBoardName} → {r.playerBoardName}<span className="block text-[11px] text-smoke">Asked {stamp(r.requestedAt)} by {r.requestedBy}</span></td>
                            <td className="px-3 py-2.5 text-sm"><Badge status={r.status === 'accepted' ? 'approved' : r.status === 'rejected' ? 'rejected' : r.status === 'pending' ? 'submitted' : 'draft'} label={r.status === 'accepted' ? 'Signed' : r.status === 'pending' ? 'Waiting' : r.status === 'rejected' ? 'Rejected' : 'Withdrawn'} />{r.decidedAt ? <span className="mt-1 block text-[11px] text-smoke">{stamp(r.decidedAt)} · {r.decidedBy}{r.reason ? ` · “${r.reason}”` : ''}</span> : null}</td>
                            <td className="px-3 py-2.5 text-right"><button type="button" onClick={() => setResetKey(`${current.id}/${r.slot}`)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">RESET</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {resetKey.startsWith(`${current.id}/`) && (
                  <Confirm danger text="Reset this team's direct signing? The request is removed and the team can ask again." yes="RESET" busy={busy} onNo={() => setResetKey('')} onYes={async () => {
                    setBusy(true);
                    try { await api.adminDirectReset(current.id, Number(resetKey.split('/')[1])); await load(); setFlash({ ok: true, text: 'The direct signing was reset.' }); } catch (e) { setFlash({ ok: false, text: errText(e) }); }
                    setResetKey('');
                    setBusy(false);
                  }} />
                )}
              </Panel>
            )}
            {current.direct && <AdminResults league={current.id} leagueName={current.name} />}
            <Panel title={`${current.name.toUpperCase()} · LISTS RECEIVED`} accent={GOLD}>
              {!current.boards.filter((b) => b.status === 'submitted').length ? <p className="text-sm text-mist">No board has sent its list yet.</p> : (
                <ul className="space-y-3">
                  {current.boards.filter((b) => b.status === 'submitted').map((b) => (
                    <li key={b.slug} className="rounded-xl border border-white/10 bg-ink p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="font-display text-xl tracking-wide text-bone">{b.name.toUpperCase()} <span className="ml-2 text-sm text-mist">{b.players.length} player{b.players.length === 1 ? '' : 's'}</span></p>
                          <p className="text-xs text-smoke">Sent {stamp(b.submittedAt)} by {b.submittedBy}</p>
                        </div>
                        <div className="flex items-center gap-3">
                          <Badge status="submitted" label="Received" />
                          <button type="button" aria-expanded={open === b.slug} onClick={() => setOpen(open === b.slug ? '' : b.slug)} className="text-xs font-semibold tracking-[0.16em]" style={{ color: GOLD }}>{open === b.slug ? 'HIDE PLAYERS ▲' : 'VIEW PLAYERS ▼'}</button>
                          <button type="button" onClick={() => { setReopen(b.slug); setRemove(''); }} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">REOPEN</button>
                          <button type="button" onClick={() => { setRemove(b.slug); setReopen(''); }} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-[#d9534f]">DELETE</button>
                        </div>
                      </div>
                      {open === b.slug && <ol className="mt-3 grid gap-1.5 text-sm text-bone sm:grid-cols-2 lg:grid-cols-3">{b.players.map((p, i) => <li key={p.key}><span className="mr-2 text-smoke">{i + 1}.</span>{p.name}</li>)}</ol>}
                      {remove === b.slug && (
                        <Confirm danger text={`Delete ${b.name}'s ${current.short} list (${b.players.length} players)? The board will have to add and send it again.`} yes="DELETE THE LIST" busy={busy} onNo={() => setRemove('')} onYes={async () => {
                          setBusy(true);
                          try { await api.franchiseDelete(current.id, b.slug); await load(); setFlash({ ok: true, text: `${b.name}'s list was deleted. The board can send it again.` }); } catch (e) { setFlash({ ok: false, text: errText(e) }); }
                          setRemove('');
                          setBusy(false);
                        }} />
                      )}
                      {reopen === b.slug && (
                        <Confirm text={`Reopen ${b.name}'s list so the board can change it? It will have to send it again.`} yes="REOPEN" busy={busy} onNo={() => setReopen('')} onYes={async () => {
                          setBusy(true);
                          try { await api.franchiseReopen(current.id, b.slug); await load(); setFlash({ ok: true, text: `${b.name}'s list was reopened.` }); } catch (e) { setFlash({ ok: false, text: errText(e) }); }
                          setReopen('');
                          setBusy(false);
                        }} />
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="BOARDS THAT HAVE NOT SENT A LIST">
              {!current.notSent.length ? <p className="text-sm text-mist">Every board has sent its list.</p> : (
                <ul className="flex flex-wrap gap-2 text-sm">{current.notSent.map((b) => <li key={b.slug} className="rounded-full border border-white/15 px-3 py-1 text-mist">{b.name}{b.draft ? ' · draft' : ''}</li>)}</ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
