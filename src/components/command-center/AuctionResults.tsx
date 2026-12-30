import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { api, type ResultsAdminView, type ResultsEarned, type ResultsHostView } from '../../data/commandApi';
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
  const [quick, setQuick] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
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
  const lastPending = view.teams.flatMap((t) => t.sales.filter((x) => x.status === 'pending').map((x) => ({ ...x, team: t.name }))).sort((x, y) => y.enteredAt - x.enteredAt)[0];
  const unsoldList = view.players.filter((p) => p.unsold);
  const markUnsold = async (p: { board: string; key: string }, on: boolean) => {
    setBusy(true);
    try {
      await api.resultsUnsold(theme.slug, league, p.board, p.key, on);
      setPick('');
      await load();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setBusy(false);
  };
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
      if (quick) searchRef.current?.focus();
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
        Enter every player a team of {leagueName} buys at the auction, with the price. The lowest price is <b>{fmt(view.rules.basePrice)}</b> credits, each team has an auction purse of <b>{fmt(view.rules.auctionPurse)}</b> credits for <b>{view.rules.auctionPicks} to {view.rules.auctionMax}</b> players (a squad of {view.rules.squadSize} to {view.rules.squadMax}, the team&apos;s wish),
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
                {t.complete ? '✓ ' : ''}{t.slot}. {t.name.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs text-mist">
            <span>{view.teams.filter((t) => t.complete).length} of {view.teams.length} teams complete (3 pre-auction signings + at least {view.rules.auctionPicks} auction players; up to {view.rules.auctionMax} allowed).</span>
            {lastPending && !view.locked && <button type="button" disabled={busy} onClick={() => void withdraw(lastPending.playerBoard, lastPending.playerKey)} className="font-semibold tracking-[0.14em] text-[#ff8a85] hover:underline">UNDO THE LAST SALE ({lastPending.playerName}, {lastPending.team})</button>}
            <label className="ml-auto flex cursor-pointer items-center gap-2 font-semibold tracking-[0.14em]"><input type="checkbox" checked={quick} onChange={(e) => setQuick(e.target.checked)} /> QUICK MODE (ENTER SENDS, NO QUESTION)</label>
          </div>
          {team && team.missing.length > 0 && <p className="text-xs text-smoke">{team.name} still needs: {team.missing.join(' · ')}.</p>}
          {team && (
            <Panel title={`${team.name.toUpperCase()} · AUCTION PURSE`} accent={pal.highlight} right={<Badge status={team.figures.picks >= view.rules.auctionPicks ? 'approved' : 'draft'} label={`${team.figures.picks} of ${view.rules.auctionPicks}–${view.rules.auctionMax} players`} />}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="font-display text-3xl text-bone">{fmt(team.figures.left)}<span className="ml-1.5 text-xs text-smoke">credits left of {fmt(view.rules.auctionPurse)}</span></p>
                <p className="text-xs text-mist">Spent {fmt(team.figures.spent)} · {team.figures.placesLeft > 0 ? `${team.figures.placesLeft} place${team.figures.placesLeft === 1 ? '' : 's'} left to reach ${view.rules.auctionPicks}` : `minimum reached · ${team.figures.canBuy} extra allowed`}</p>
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

              {!view.locked && team.figures.canBuy > 0 && (
                <div className="mt-5 space-y-3 rounded-xl border border-white/10 bg-ink p-4">
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">ENTER A SALE · {view.players.length} REGISTERED PLAYERS NOT SOLD YET</p>
                  <input ref={searchRef} autoFocus={quick} value={q} onChange={(e) => { setQ(e.target.value); setPick(''); }} onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) { e.preventDefault(); setPick(`${matches[0].board}/${matches[0].key}`); document.getElementById('sale-price')?.focus(); } }} placeholder="Search a player or a board, then Enter" aria-label="Search a player" className={field} />
                  <select value={pick} onChange={(e) => { setPick(e.target.value); setConfirm(false); }} aria-label="Player" className={field} size={Math.min(8, Math.max(3, matches.length))}>
                    {!matches.length && <option value="" disabled>No player found</option>}
                    {matches.map((p) => <option key={`${p.board}/${p.key}`} value={`${p.board}/${p.key}`}>{p.name} · {p.boardName}{p.unsold ? ' (unsold)' : ''}</option>)}
                  </select>
                  <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">PRICE (CREDITS, FROM {fmt(view.rules.basePrice)})
                    <input id="sale-price" value={price} onChange={(e) => { setPrice(e.target.value.replace(/[^0-9]/g, '')); setConfirm(false); }} onKeyDown={(e) => { if (e.key === 'Enter' && chosen && amount >= view.rules.basePrice) { e.preventDefault(); if (quick) void send(); else setConfirm(true); } }} inputMode="numeric" placeholder={String(view.rules.basePrice)} className={field} />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={busy || !chosen || !(amount >= view.rules.basePrice)} onClick={() => (quick ? void send() : setConfirm(true))} className={btn} style={btnGold}>ENTER THE SALE</button>
                    <button type="button" disabled={busy || !chosen} onClick={() => chosen && void markUnsold(chosen, true)} className={btnGhost}>MARK UNSOLD</button>
                  </div>
                  {confirm && chosen && <Confirm text={`${team.name} buys ${chosen.name} (${chosen.boardName}) for ${fmt(amount)} credits? ${chosen.boardName} will earn ${fmt(amount)} credits (IOCF 2.0) once the administrator approves.`} yes="ENTER" busy={busy} onYes={() => void send()} onNo={() => setConfirm(false)} />}
                </div>
              )}
              {unsoldList.length > 0 && (
                <div className="mt-4 text-xs text-mist">
                  <p className="font-semibold tracking-[0.16em] text-smoke">UNSOLD SO FAR ({unsoldList.length})</p>
                  <ul className="mt-1 flex flex-wrap gap-2">{unsoldList.map((p) => <li key={`${p.board}/${p.key}`} className="rounded-full border border-white/15 px-3 py-1">{p.name} · {p.boardName} {!view.locked && <button type="button" disabled={busy} onClick={() => void markUnsold(p, false)} className="ml-1 font-semibold text-[#c9a24b] hover:underline">PUT BACK</button>}</li>)}</ul>
                </div>
              )}
            </Panel>
          )}
        </>
      )}
      {view.extra && team && <ExtraSignings theme={theme} league={league} view={view} team={team} reload={load} onFlash={setFlash} />}
    </div>
  );
}

/** Signings before the auction, from the registered players: MLC two Extra Direct Signings (5,000), EEL a Wildcard Player (6,500, another board) and a Rookie (1,000, UAE only). Paid from the team's auction purse. */
function ExtraSignings({ theme, league, view, team, reload, onFlash }: { theme: BoardTheme; league: string; view: ResultsHostView; team: ResultsHostView['teams'][number]; reload: () => Promise<unknown>; onFlash: (f: { ok: boolean; text: string } | null) => void }) {
  const pal = paletteOf(theme);
  const ex = view.extra!;
  const [cat, setCat] = useState('');
  const [pick, setPick] = useState('');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const room = ex.categories.filter((c) => team.extras.filter((x) => x.category === c.id).length < c.max);
  const chosen = room.find((c) => c.id === cat) ?? room[0];
  const total = ex.categories.reduce((n, c) => n + c.max, 0);
  const rule = (c: { boards: string }) => (c.boards === 'other' ? 'a player of another board' : c.boards === 'host' ? `a player of the ${ex.hostBoard.toUpperCase()} board only` : 'a registered player of any board');
  const list = view.players.filter((p) => (!chosen || chosen.boards === 'any' || (chosen.boards === 'host') === (p.board === ex.hostBoard)) && (!q.trim() || `${p.name} ${p.boardName}`.toLowerCase().includes(q.trim().toLowerCase()))).slice(0, 80);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    onFlash(null);
    try { await fn(); onFlash({ ok: true, text: ok }); setPick(''); setQ(''); await reload(); } catch (e) { onFlash({ ok: false, text: errText(e) }); }
    setBusy(false);
  };
  return (
    <Panel title={`${team.name.toUpperCase()} · ${league === 'eel-2027' ? 'WILDCARD AND ROOKIE' : 'EXTRA DIRECT SIGNINGS'}`} accent={pal.highlight} right={<Badge status={team.extras.length >= total ? 'approved' : 'draft'} label={`${team.extras.length} of ${total}`} />}>
      <p className="text-sm text-mist">
        Before the auction, once player registration is completed, each team signs straight from the registered players:{' '}
        {ex.categories.map((c, i) => <span key={c.id}>{i ? ' and ' : ''}{c.max > 1 ? `${c.max} × ` : ''}<b className="text-bone">{c.label}</b> ({fmt(c.credits)} credits, {rule(c)})</span>)}.
        Each signing earns the player&apos;s board its credits (IOCF 2.0) and is <b className="text-bone">paid from the team&apos;s auction purse</b>. No board or administrator needs to accept. The squad stays within {view.rules.squadMax} players.
      </p>
      {ex.notice && <div className="mt-3"><Note tone={ex.open ? 'info' : 'warn'}>{ex.open ? '' : '🔒 '}{ex.notice}</Note></div>}
      <ul className="mt-3 space-y-2">
        {team.extras.map((x) => (
          <li key={`${x.playerBoard}/${x.playerKey}`} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm">
            <span className="text-bone"><b>{x.label}</b>: {x.playerName} <span className="text-smoke">({x.playerBoardName}) · {fmt(x.credits)} credits</span></span>
            {!view.locked && ex.open && <button type="button" disabled={busy} onClick={() => void run(() => api.extraRemove(theme.slug, league, x.playerBoard, x.playerKey), 'The signing was removed.')} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>}
          </li>
        ))}
        {team.extras.length === 0 && <li className="text-sm text-smoke">No signing yet.</li>}
      </ul>
      {ex.open && !view.locked && chosen && (
        <div className="mt-4 space-y-3">
          {room.length > 1 && (
            <select value={chosen.id} onChange={(e) => { setCat(e.target.value); setPick(''); }} className={field} aria-label="Which signing">
              {room.map((c) => <option key={c.id} value={c.id}>{c.label} · {fmt(c.credits)} credits</option>)}
            </select>
          )}
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a registered player or board…" className={field} />
          <select value={pick} onChange={(e) => setPick(e.target.value)} className={field}>
            <option value="">Choose the {chosen.label}…</option>
            {list.map((p) => <option key={`${p.board}/${p.key}`} value={`${p.board}/${p.key}`}>{p.name} ({p.boardName})</option>)}
          </select>
          <button type="button" disabled={busy || !pick} onClick={() => { const [b, k] = pick.split('/'); void run(() => api.extraAdd(theme.slug, league, team.slot, b, k, chosen.id), `The ${chosen.label} was signed for ${team.name}.`); }} className={btn} style={btnGold}>{busy ? 'SAVING…' : `SIGN THE ${chosen.label.toUpperCase()}`}</button>
        </div>
      )}
    </Panel>
  );
}

/** Administrator: the auction date. The extra direct signings (MLC) end the day before it. */
function AuctionDateField({ league, current, busy, act }: { league: string; current: string | null; busy: boolean; act: (fn: () => Promise<unknown>, ok: string) => Promise<void> }) {
  const [date, setDate] = useState(current ?? '');
  return (
    <div className="mb-4 rounded-xl border border-white/10 bg-black/40 p-4">
      <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">AUCTION DATE · the signings before the auction end the day before it</p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Auction date" className={`${field} max-w-[14rem]`} />
        <button type="button" disabled={busy || date === (current ?? '')} onClick={() => void act(() => api.adminAuctionDate(league, date || null), date ? `The auction date is ${date}. Extra direct signings end the day before.` : 'The auction date was cleared: extra direct signings stay open.')} className={btnGhost}>SAVE DATE</button>
        <span className="text-xs text-mist">{current ? `Set: ${current}` : 'Not set: the signings stay open until you set it.'}</span>
      </div>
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
  const [editing, setEditing] = useState('');
  const [newPrice, setNewPrice] = useState('');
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
    setEditing('');
    setBusy(false);
  };
  const csv = () => {
    const rows = [['League', 'Board', 'Credits (IOCF 2.0)', 'What', 'Team', 'Player'], ...view.earned.flatMap((e) => e.lines.map((l) => [view.league.name, e.boardName, String(l.amount), l.what, l.team, l.player ?? ''])), ...view.charges.map((c) => [view.league.name, c.boardName, String(c.amount), c.what, '', `charged to ${c.from}`])];
    const text = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = `${view.league.id}-2.0-credits.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const waiting = view.sales.filter((s) => s.status === 'pending');
  const total = view.earned.reduce((n, x) => n + x.amount, 0);
  const preTotal = view.teams.reduce((n, t) => n + t.pre.filter((p) => p.category !== 'direct').reduce((m, p) => m + p.credits, 0), 0);
  const incomplete = view.teams.filter((t) => !t.complete);
  return (
    <Panel title={`AUCTION RESULTS · ${leagueName.toUpperCase()}`} accent={GOLD} right={<Badge status={waiting.length ? 'submitted' : 'approved'} label={waiting.length ? `${waiting.length} to approve` : 'Nothing waiting'} />}>
      <p className="mb-3 text-sm text-mist">A Direct Signing pays the player&apos;s board as soon as that board accepts. The Captain and Marquee credits count when you confirm them. Every team needs all 3 pre-auction signings (the whole 97,500 purse is used) and at least {view.rules.auctionPicks} auction players (up to {view.rules.auctionMax}) before the auction can be closed.</p>
      <div className="mb-4 rounded-xl border border-white/10 bg-ink p-3 text-sm text-mist">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">LEAGUE PACKAGE · {fmt(view.package.amount)} FROM THE {view.package.boardName.toUpperCase()} BOARD</p>
        <p className="mt-1">When you approve the package, {fmt(view.package.amount)} is charged to {view.package.boardName}&apos;s <b className="text-bone">locked-in credits</b> (the part of its IOCF 1.0 closing balance that is locked at the start of 2.0), as an IOCF 2.0 charge. It is kept here for the 2.0 ledger; nothing is added to the 1.0 credits or the sheet.</p>
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsPackage(league, !view.package.approved), view.package.approved ? 'The package was withdrawn and the charge removed.' : `The package is approved: ${fmt(view.package.amount)} will be charged to ${view.package.boardName}'s locked-in credits.`)} className={`${btnGhost} mt-2`}>{view.package.approved ? `PACKAGE APPROVED ${stamp(view.package.at)} · WITHDRAW IT` : `APPROVE THE PACKAGE (CHARGE ${fmt(view.package.amount)})`}</button>
      </div>
      {incomplete.length > 0 && <div className="mb-3 text-xs text-mist"><p className="font-semibold tracking-[0.16em] text-smoke">STILL TO COMPLETE</p><ul className="mt-1 space-y-0.5">{incomplete.map((t) => <li key={t.slot}>{t.slot}. {t.name}: {t.missing.join(' · ')}</li>)}</ul></div>}
      <p className="mb-3 text-sm text-mist">The host board enters each sale; it counts only when you approve it. Credits go to the player&apos;s board as IOCF 2.0 credits (they are not added to the 1.0 credits).</p>
      {flash && <div className="mb-3"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsPre(league, !view.preConfirmed), view.preConfirmed ? 'The Captain and Marquee credits were taken back.' : 'The Captain and Marquee Player credits are confirmed: they now count.')} className={btnGhost}>{view.preConfirmed ? 'UNDO: CAPTAIN AND MARQUEE CONFIRMED' : `CONFIRM THE CAPTAINS AND MARQUEE PLAYERS (${fmt(preTotal)} CREDITS)`}</button>
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsComplete(league, !view.complete, view.complete ? false : incomplete.length > 0), view.complete ? 'The auction is open again.' : 'The auction is closed.')} className={btnGhost}>{view.complete ? 'REOPEN THE AUCTION' : incomplete.length ? `CLOSE THE AUCTION ANYWAY (${incomplete.length} TEAM${incomplete.length === 1 ? '' : 'S'} INCOMPLETE)` : 'CLOSE THE AUCTION'}</button>
        <button type="button" disabled={busy} onClick={() => void act(() => api.adminResultsLock(league, !view.locked), view.locked ? 'The host board can enter sales again.' : 'The results are locked for the host board.')} className={btnGhost}>{view.locked ? 'UNLOCK THE RESULTS' : 'LOCK THE RESULTS'}</button>
      </div>

      {(league === 'mlc-2027' || league === 'eel-2027') && <AuctionDateField league={league} current={view.auctionDate} busy={busy} act={act} />}
      {(view.extras?.length ?? 0) > 0 && (
        <div className="rounded-xl border border-white/10 bg-black/40 p-4">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">SIGNINGS BEFORE THE AUCTION ({view.extras!.length}) · no approval needed, each earns the player&apos;s board its credits</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {view.extras!.map((x) => (
              <li key={`${x.playerBoard}/${x.playerKey}`} className="flex flex-wrap items-center justify-between gap-2"><span className="text-bone">{x.slot}. {x.teamName}: <b>{x.label}</b> {x.playerName} ({fmt(x.credits)}) <span className="text-smoke">({x.playerBoardName})</span></span><button type="button" disabled={busy} onClick={() => void act(() => api.adminExtraRemove(league, x.playerBoard, x.playerKey), `${x.playerName} was removed from the extra signings.`)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button></li>
            ))}
          </ul>
        </div>
      )}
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
                      {s.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => { setEditing(k); setNewPrice(String(s.price)); }} className="mr-3 text-xs font-semibold tracking-[0.14em] text-[#c9a24b] hover:underline">PRICE</button>}
                      <button type="button" disabled={busy} onClick={() => setRemoving(k)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-ink p-3">
          <input value={newPrice} onChange={(e) => setNewPrice(e.target.value.replace(/[^0-9]/g, ''))} inputMode="numeric" aria-label="New price" className={`${field} max-w-[10rem]`} />
          <button type="button" disabled={busy || !newPrice} onClick={() => { const [b, ...p] = editing.split('/'); void act(() => api.adminResultPrice(league, b, p.join('/'), Number(newPrice)), 'The price was changed.'); }} className={btn} style={btnGold}>SAVE THE PRICE</button>
          <button type="button" onClick={() => setEditing('')} className={btnGhost}>CANCEL</button>
        </div>
      )}
      {rejecting && (
        <div className="mt-3 space-y-2 rounded-xl border border-white/10 bg-ink p-3">
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (optional)" aria-label="Reason" className={field} />
          <Confirm text="Reject this sale? The player becomes free to be entered again." yes="REJECT" danger busy={busy} onNo={() => setRejecting('')} onYes={() => { const [b, ...p] = rejecting.split('/'); void act(() => api.adminResultDecide(league, b, p.join('/'), 'reject', reason), 'The sale was rejected.'); }} />
        </div>
      )}
      {removing && <div className="mt-3"><Confirm danger text="Remove this sale completely? If it was approved, its credits are taken back." yes="REMOVE" busy={busy} onNo={() => setRemoving('')} onYes={() => { const [b, ...p] = removing.split('/'); void act(() => api.adminResultRemove(league, b, p.join('/')), 'The sale was removed.'); }} /></div>}

      <div className="mb-2 mt-6 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[11px] font-semibold tracking-[0.2em] text-smoke">IOCF 2.0 CREDITS EARNED BY BOARDS · {fmt(total)} IN ALL</h3>
        {view.earned.length > 0 && <button type="button" onClick={csv} className="text-xs font-semibold tracking-[0.14em] text-[#c9a24b] hover:underline">DOWNLOAD AS CSV</button>}
      </div>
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


/** Every board: the IOCF 2.0 credits its players earned in the franchise leagues (and what is still waiting). */
export function BoardEarned({ theme }: { theme: BoardTheme }) {
  const pal = paletteOf(theme);
  const [d, setD] = useState<ResultsEarned | null>(null);
  useEffect(() => {
    api.boardEarned(theme.slug).then(setD, () => undefined);
  }, [theme.slug]);
  if (!d || (!d.lines.length && !d.waiting.length && !d.charges.length)) return null;
  return (
    <Panel title="IOCF 2.0 CREDITS FROM THE FRANCHISE LEAGUES" accent={pal.highlight} right={<span className="font-display text-2xl" style={{ color: pal.highlight }}>{fmt(d.total)}</span>}>
      <p className="mb-3 text-sm text-mist">Credits your players earned (Captain, Marquee Player, Direct Signing, auction). They count in IOCF 2.0, not in the current credits.</p>
      <ul className="space-y-1.5 text-sm">
        {d.lines.map((l, i) => <li key={`c${i}`} className="flex justify-between gap-3 text-bone"><span>{l.player ?? '—'} <span className="text-smoke">· {l.what} · {l.team} ({l.leagueName})</span></span><b>{fmt(l.amount)}</b></li>)}
        {d.charges.map((l, i) => <li key={`h${i}`} className="flex justify-between gap-3 text-[#ff8a85]"><span>{l.what} <span className="text-smoke">· {l.leagueName} · charged to your {l.from}</span></span><b>{fmt(l.amount)}</b></li>)}
        {d.waiting.map((l, i) => <li key={`w${i}`} className="flex justify-between gap-3 text-mist"><span>{l.player ?? '—'} <span className="text-smoke">· {l.what} · {l.team} · {l.why}</span></span><b>{fmt(l.amount)}</b></li>)}
      </ul>
    </Panel>
  );
}
