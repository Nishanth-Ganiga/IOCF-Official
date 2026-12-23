import { useCallback, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { api, type ResultsAdminView, type ResultsHostView } from '../../data/commandApi';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { Badge, Confirm, GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp, td, th } from './Iocf2Ui';

const fmt = (n: number) => n.toLocaleString('en-US');
const tone = (s: string) => (s === 'approved' ? 'approved' : s === 'rejected' ? 'rejected' : 'submitted');
const label = (s: string) => (s === 'approved' ? 'Approved' : s === 'rejected' ? 'Rejected' : 'Waiting for the administrator');

/** The purse of a team as a bar that fills as credits are spent. */
function Purse({ spent, total, accent }: { spent: number; total: number; accent: string }) {
  const pct = Math.min(100, Math.round((spent / total) * 100));
  return (
    <div role="img" aria-label={`${fmt(spent)} of ${fmt(total)} credits spent`} className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.8, ease: 'easeOut' }} className="h-full rounded-full" style={{ background: accent }} />
    </div>
  );
}

/**
 * Auction Results (the host board of a league): for each team, enter the players it bought at the auction and the price. Every sale waits for the
 * IOCF administrator. The lowest price is 100 credits; a team has a 70,500 credit auction purse and 12 auction places.
 */
export function HostResults({ theme, league, leagueName }: { theme: BoardTheme; league: string; leagueName: string }) {
  const pal = paletteOf(theme);
  const [view, setView] = useState<ResultsHostView | null>(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [slot, setSlot] = useState(0);
  const [q, setQ] = useState('');
  const [pick, setPick] = useState('');
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const load = useCallback(() => api.resultsView(theme.slug, league).then((v) => { setView(v); setError(''); setSlot((s) => s || v.teams[0]?.slot || 0); }, (e) => setError(errText(e))), [theme.slug, league]);
  useEffect(() => {
    void load();
  }, [load]);
  const team = view?.teams.find((t) => t.slot === slot);
  const matches = useMemo(() => (view?.players ?? []).filter((p) => !q.trim() || `${p.name} ${p.boardName}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 80), [view, q]);
  if (error) return <div className="mt-4"><Note tone="error">{error}</Note></div>;
  if (!view) return <p className="mt-4 text-sm text-smoke" aria-busy="true">Loading…</p>;
  const chosen = view.players.find((p) => `${p.board}/${p.key}` === pick);
  const amount = Number(price);
  const send = async () => {
    if (!team || !chosen) return;
    setBusy(true);
    setFlash(null);
    try {
      await api.resultsSell(theme.slug, league, team.slot, chosen.board, chosen.key, amount);
      setFlash({ ok: true, text: `${chosen.name} was entered for ${team.name} at ${fmt(amount)} credits. It counts after the administrator approves it.` });
      setPick('');
      setPrice('');
      setQ('');
      await load();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setConfirm(false);
    setBusy(false);
  };
  const withdraw = async (board: string, player: string) => {
    setBusy(true);
    try {
      await api.resultsWithdraw(theme.slug, league, board, player);
      setFlash({ ok: true, text: 'The sale was withdrawn.' });
      await load();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setBusy(false);
  };
  return (
    <div className="mt-5 space-y-4">
      <Note>
        Enter every player a team of {leagueName} buys at the auction, with the price. The lowest price is <b>{fmt(view.rules.basePrice)}</b> credits, each team has an auction purse of <b>{fmt(view.rules.auctionPurse)}</b> credits for <b>{view.rules.auctionPicks}</b> players,
        and each sale counts only after the IOCF administrator approves it. The credits go to the player&apos;s own board (as IOCF 2.0 credits).
      </Note>
      {view.locked && <Note tone="warn">The IOCF administrator has locked the results: sales can no longer be entered or withdrawn.</Note>}
      {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      {!view.teams.length ? (
        <Note tone="warn">No team is shown yet. A team appears here once you have filled it in under <b>Teams details update</b>.</Note>
      ) : (
        <>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Teams">
            {view.teams.map((t) => (
              <button key={t.slot} type="button" role="tab" aria-selected={slot === t.slot} onClick={() => { setSlot(t.slot); setPick(''); setConfirm(false); }} className="rounded-full border px-3.5 py-1.5 text-xs font-semibold tracking-[0.1em] transition" style={slot === t.slot ? { background: pal.highlight, borderColor: pal.highlight, color: '#0b0b0f' } : { borderColor: 'rgba(255,255,255,0.2)', color: '#cfcfd6' }}>
                {t.slot}. {t.name.toUpperCase()}
              </button>
            ))}
          </div>
          {team && (
            <Panel title={`${team.name.toUpperCase()} · AUCTION PURSE`} accent={pal.highlight} right={<Badge status={team.figures.picks >= view.rules.auctionPicks ? 'approved' : 'draft'} label={`${team.figures.picks} of ${view.rules.auctionPicks} players`} />}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="font-display text-3xl text-bone">{fmt(team.figures.left)}<span className="ml-1.5 text-xs text-smoke">credits left of {fmt(view.rules.auctionPurse)}</span></p>
                <p className="text-xs text-mist">Spent {fmt(team.figures.spent)} · {team.figures.placesLeft} place{team.figures.placesLeft === 1 ? '' : 's'} left</p>
              </div>
              <div className="mt-2"><Purse spent={team.figures.spent} total={view.rules.auctionPurse} accent={pal.highlight} /></div>
              {team.pre.length > 0 && <p className="mt-3 text-xs text-smoke">Before the auction: {team.pre.map((p) => `${p.label}: ${p.player ?? '—'}`).join(' · ')}</p>}

              {team.sales.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full">
                    <thead><tr><th className={th}>PLAYER</th><th className={th}>BOARD</th><th className={`${th} text-right`}>PRICE</th><th className={th}>STATUS</th><th className={th} /></tr></thead>
                    <tbody className="divide-y divide-white/5">
                      {team.sales.map((s) => (
                        <tr key={`${s.playerBoard}/${s.playerKey}`} className="align-top">
                          <td className={td}>{s.playerName}</td><td className={td}>{s.playerBoardName}</td><td className={`${td} text-right`}>{fmt(s.price)}</td>
                          <td className={td}><Badge status={tone(s.status)} label={label(s.status)} /><span className="mt-0.5 block text-[11px] text-smoke">{stamp(s.enteredAt)}</span></td>
                          <td className={`${td} text-right`}>{s.status === 'pending' && !view.locked && <button type="button" disabled={busy} onClick={() => void withdraw(s.playerBoard, s.playerKey)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">WITHDRAW</button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {view.rejected.filter((r) => r.slot === team.slot).map((r) => <p key={r.playerKey} className="mt-2 text-xs text-[#ff8a85]">Rejected: {r.playerName} at {fmt(r.price)}{r.reason ? ` (“${r.reason}”)` : ''}. He can be entered again.</p>)}

              {!view.locked && team.figures.placesLeft > 0 && (
                <div className="mt-5 space-y-3 rounded-xl border border-white/10 bg-ink p-4">
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">ENTER A SALE · {view.players.length} REGISTERED PLAYERS NOT SOLD YET</p>
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a player or a board" aria-label="Search a player" className={field} />
                  <select value={pick} onChange={(e) => { setPick(e.target.value); setConfirm(false); }} aria-label="Player" className={field} size={Math.min(8, Math.max(3, matches.length))}>
                    {!matches.length && <option value="" disabled>No player found</option>}
                    {matches.map((p) => <option key={`${p.board}/${p.key}`} value={`${p.board}/${p.key}`}>{p.name} · {p.boardName}</option>)}
                  </select>
                  <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">PRICE (CREDITS, FROM {fmt(view.rules.basePrice)})
                    <input value={price} onChange={(e) => { setPrice(e.target.value.replace(/[^0-9]/g, '')); setConfirm(false); }} inputMode="numeric" placeholder={String(view.rules.basePrice)} className={field} />
                  </label>
                  <button type="button" disabled={busy || !chosen || !(amount >= view.rules.basePrice)} onClick={() => setConfirm(true)} className={btn} style={btnGold}>ENTER THE SALE</button>
                  {confirm && chosen && <Confirm text={`${team.name} buys ${chosen.name} (${chosen.boardName}) for ${fmt(amount)} credits? ${chosen.boardName} will earn ${fmt(amount)} credits (IOCF 2.0) once the administrator approves.`} yes="ENTER" busy={busy} onYes={() => void send()} onNo={() => setConfirm(false)} />}
                </div>
              )}
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

/** Administrator: every sale of a host league to approve, the 2.0 credits each board earns, and the controls to lock the results and confirm the pre-auction signings. */
export function AdminResults({ league, leagueName }: { league: string; leagueName: string }) {
  const [view, setView] = useState<ResultsAdminView | null>(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState('');
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState('');
  const load = useCallback(() => api.adminResults(league).then((v) => { setView(v); setError(''); }, (e) => setError(errText(e))), [league]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error) return <Note tone="error">{error}</Note>;
  if (!view) return <p className="text-sm text-smoke" aria-busy="true">Loading…</p>;
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setFlash(null);
    try {
      await fn();
      setFlash({ ok: true, text: ok });
      await load();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setRejecting('');
    setReason('');
    setRemoving('');
    setBusy(false);
  };
  const waiting = view.sales.filter((s) => s.status === 'pending');
  const total = view.earned.reduce((n, x) => n + x.amount, 0);
  const preTotal = view.teams.reduce((n, t) => n + t.pre.reduce((m, p) => m + p.credits, 0), 0);
  return (
    <Panel title={`AUCTION RESULTS · ${leagueName.toUpperCase()}`} accent={GOLD} right={<Badge status={waiting.length ? 'submitted' : 'approved'} label={waiting.length ? `${waiting.length} to approve` : 'Nothing waiting'} />}>
      <p className="mb-3 text-sm text-mist">The host board enters each sale; it counts only when you approve it. Credits go to the player&apos;s board as IOCF 2.0 credits (they are not added to the 1.0 credits).</p>
      {flash && <div className="mb-3"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsPre(league, !view.preConfirmed), view.preConfirmed ? 'The pre-auction credits were taken back.' : 'The pre-auction signings are confirmed: their credits now count.')} className={btnGhost}>{view.preConfirmed ? 'UNDO: PRE-AUCTION SIGNINGS CONFIRMED' : `CONFIRM THE PRE-AUCTION SIGNINGS (${fmt(preTotal)} CREDITS)`}</button>
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsLock(league, !view.locked), view.locked ? 'The host board can enter sales again.' : 'The results are locked for the host board.')} className={btnGhost}>{view.locked ? 'UNLOCK THE RESULTS' : 'LOCK THE RESULTS'}</button>
      </div>

      {!view.sales.length ? <p className="text-sm text-mist">No sale has been entered yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className={th}>TEAM</th><th className={th}>PLAYER</th><th className={th}>BOARD EARNS</th><th className={`${th} text-right`}>PRICE</th><th className={th}>STATUS</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-white/5">
              {view.sales.map((s) => {
                const k = `${s.playerBoard}/${s.playerKey}`;
                return (
                  <tr key={k} className="align-top">
                    <td className={td}>{s.slot}. {s.teamName}</td><td className={td}>{s.playerName}</td><td className={td}>{s.playerBoardName}</td><td className={`${td} text-right`}>{fmt(s.price)}</td>
                    <td className={td}><Badge status={tone(s.status)} label={label(s.status)} /><span className="mt-0.5 block text-[11px] text-smoke">{stamp(s.enteredAt)} · {s.enteredBy}{s.reason ? ` · “${s.reason}”` : ''}</span></td>
                    <td className={`${td} whitespace-nowrap text-right`}>
                      {s.status === 'pending' && <>
                        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultDecide(league, s.playerBoard, s.playerKey, 'approve'), `${s.playerName} was approved.`)} className="mr-3 text-xs font-semibold tracking-[0.14em] text-[#6fcf8e] hover:underline">APPROVE</button>
                        <button type="button" disabled={busy} onClick={() => setRejecting(k)} className="mr-3 text-xs font-semibold tracking-[0.14em] text-[#ff8a85] hover:underline">REJECT</button>
                      </>}
                      <button type="button" disabled={busy} onClick={() => setRemoving(k)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {rejecting && (
        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-ink p-3">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" aria-label="Reason" className={field} />
          <Confirm text="Reject this sale? The player becomes free to be entered again." yes="REJECT" danger busy={busy} onNo={() => setRejecting('')} onYes={() => { const [b, ...p] = rejecting.split('/'); void act(() => api.adminResultDecide(league, b, p.join('/'), 'reject', reason), 'The sale was rejected.'); }} />
        </div>
      )}
      {removing && <div className="mt-3"><Confirm danger text="Remove this sale completely? If it was approved, its credits are taken back." yes="REMOVE" busy={busy} onNo={() => setRemoving('')} onYes={() => { const [b, ...p] = removing.split('/'); void act(() => api.adminResultRemove(league, b, p.join('/')), 'The sale was removed.'); }} /></div>}

      <h3 className="mb-2 mt-6 text-[11px] font-semibold tracking-[0.2em] text-smoke">IOCF 2.0 CREDITS EARNED BY BOARDS · {fmt(total)} IN ALL</h3>
      {!view.earned.length ? <p className="text-sm text-mist">Nothing yet: credits count once the pre-auction signings are confirmed and a sale is approved.</p> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {view.earned.map((e) => (
            <li key={e.board} className="rounded-xl border border-white/10 bg-ink p-3">
              <p className="flex items-baseline justify-between"><span className="font-display text-lg text-bone">{e.boardName.toUpperCase()}</span><span className="font-display text-xl" style={{ color: GOLD }}>{fmt(e.amount)}</span></p>
              <details className="mt-1 text-xs text-smoke"><summary className="cursor-pointer">{e.lines.length} line{e.lines.length === 1 ? '' : 's'}</summary>
                <ul className="mt-1 space-y-0.5">{e.lines.map((l, i) => <li key={i}>{l.what}: {l.player ?? '—'} ({l.team}) · {fmt(l.amount)}</li>)}</ul>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
