import { useCallback, useEffect, useState } from 'react';
import { api, type DirectSigning as Signing, type DirectView } from '../../data/commandApi';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { Badge, Confirm, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp } from './Iocf2Ui';

const tone = (s: string) => (s === 'accepted' ? 'approved' : s === 'rejected' ? 'rejected' : s === 'pending' ? 'submitted' : 'draft');
const label = (s: string) => (s === 'accepted' ? 'Signed' : s === 'rejected' ? 'Rejected' : s === 'pending' ? 'Waiting for the board' : 'Withdrawn');

/**
 * Direct Signing (the host board of a league): every team that has been filled in (Teams details update) may sign ONE player from any other
 * board. Choose the team, the board the player belongs to, and the player; the request goes to that board, which must accept it.
 */
export function HostDirect({ theme, league, leagueName }: { theme: BoardTheme; league: string; leagueName: string }) {
  const pal = paletteOf(theme);
  const [view, setView] = useState<DirectView | null>(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api.directView(theme.slug, league).then((v) => { setView(v); setError(''); }, (e) => setError(errText(e))), [theme.slug, league]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error) return <div className="mt-4"><Note tone="error">{error}</Note></div>;
  if (!view) return <p className="mt-4 text-sm text-smoke" aria-busy="true">Loading…</p>;
  return (
    <div className="mt-5 space-y-4">
      <Note>
        Each team of {leagueName} can sign <b>one player directly</b> from any other board. Choose the team, the board the player belongs to and the player: the request is sent to that board, and the signing is approved only when that board accepts it. The IOCF administrator sees every request.
      </Note>
      {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      {!view.teams.length ? (
        <Note tone="warn">No team is shown yet. A team appears here once you have filled it in under <b>Teams details update</b>.</Note>
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {view.teams.map((t) => (
            <li key={t.slot}>
              <TeamSigning slug={theme.slug} league={league} team={t} frozen={view.frozen} freezeNotice={view.freezeNotice} boards={view.boards} accent={pal.highlight} reload={load} onFlash={setFlash} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TeamSigning({ slug, league, team, frozen, freezeNotice, boards, accent, reload, onFlash }: { slug: string; league: string; team: DirectView['teams'][number]; frozen?: boolean; freezeNotice?: string; boards: DirectView['boards']; accent: string; reload: () => Promise<void>; onFlash: (f: { ok: boolean; text: string } | null) => void }) {
  const s = team.signing;
  const open = !s || s.status === 'rejected' || s.status === 'cancelled'; // a new request can be made
  const [board, setBoard] = useState('');
  const [players, setPlayers] = useState<{ key: string; name: string; reason: string | null }[] | null>(null);
  const [player, setPlayer] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [cancel, setCancel] = useState(false);

  useEffect(() => {
    setPlayer('');
    setPlayers(null);
    if (board) api.directPlayers(slug, league, board).then((r) => setPlayers(r.players), (e) => onFlash({ ok: false, text: errText(e) }));
  }, [board, slug, league]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<unknown>, done: string) => {
    setBusy(true);
    onFlash(null);
    try {
      await fn();
      onFlash({ ok: true, text: done });
      setBoard('');
      await reload();
    } catch (e) {
      onFlash({ ok: false, text: errText(e) });
    }
    setConfirm(false);
    setCancel(false);
    setBusy(false);
  };
  const chosen = players?.find((p) => p.key === player);
  const boardName = boards.find((b) => b.slug === board)?.name ?? '';

  return (
    <Panel title={`TEAM ${team.slot} · ${team.name.toUpperCase()}`} accent={accent} right={<Badge status={s ? tone(s.status) : 'draft'} label={s ? label(s.status) : 'No signing yet'} />}>
      <div className="flex items-center gap-3">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-white/15 bg-ink">{team.logo ? <img src={team.logo} alt={`${team.name} logo`} className="h-full w-full object-contain" /> : <span className="text-[9px] text-smoke">NO LOGO</span>}</span>
        <div className="text-sm text-mist">
          {s?.status === 'accepted' && <p><b className="text-bone">{s.playerName}</b> ({s.playerBoardName}) is signed. {s.playerBoardName} accepted {stamp(s.decidedAt)}.</p>}
          {s?.status === 'pending' && <p>Request sent {stamp(s.requestedAt)}: waiting for <b className="text-bone">{s.playerBoardName}</b> to accept <b className="text-bone">{s.playerName}</b>.</p>}
          {s?.status === 'rejected' && <p><b className="text-bone">{s.playerBoardName}</b> rejected {s.playerName}{s.reason ? `: “${s.reason}”` : ''}. You can ask for another player.</p>}
          {s?.status === 'cancelled' && <p>The request for {s.playerName} was withdrawn. You can ask for another player.</p>}
          {!s && <p>This team has not signed its direct signing player yet.</p>}
        </div>
      </div>

      {s?.status === 'pending' && (
        <div className="mt-3">
          <button type="button" disabled={busy} onClick={() => setCancel(true)} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-[#d9534f]">WITHDRAW THE REQUEST</button>
          {cancel && <Confirm danger text={`Withdraw the request to ${s.playerBoardName} for ${s.playerName}?`} yes="WITHDRAW" busy={busy} onYes={() => void run(() => api.directCancel(slug, league, team.slot), 'The request was withdrawn.')} onNo={() => setCancel(false)} />}
        </div>
      )}

      {s?.status === 'accepted' && (
        <div className="mt-3">
          {frozen ? <p className="text-xs text-smoke">{freezeNotice}</p> : <>
            <button type="button" disabled={busy} onClick={() => setCancel(true)} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-[#d9534f]">CHANGE THE SIGNING</button>
            {cancel && <Confirm danger text={`Cancel the signing of ${s.playerName}? ${s.playerBoardName} will no longer earn the 10,000 credits and you can ask another player (until registration starts).`} yes="CANCEL SIGNING" busy={busy} onYes={() => void run(() => api.directCancel(slug, league, team.slot), 'The signing was cancelled. You can ask another player.')} onNo={() => setCancel(false)} />}
          </>}
        </div>
      )}

      {open && (
        <div className="mt-4 space-y-3">
          <p className="text-[11px] font-semibold tracking-[0.18em] text-smoke">SIGN A PLAYER</p>
          <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">BOARD THE PLAYER BELONGS TO
            <select value={board} onChange={(e) => setBoard(e.target.value)} className={field}>
              <option value="">Select a board</option>
              {boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}
            </select>
          </label>
          {board && (
            <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">PLAYER
              <select value={player} onChange={(e) => setPlayer(e.target.value)} disabled={!players} className={field}>
                <option value="">{players ? 'Choose a player…' : 'Loading…'}</option>
                {(players ?? []).map((p) => <option key={p.key} value={p.key} disabled={Boolean(p.reason)}>{p.name}{p.reason ? ` — ${p.reason}` : ''}</option>)}
              </select>
            </label>
          )}
          <button type="button" disabled={busy || !board || !player} onClick={() => setConfirm(true)} className={btn} style={btnGold}>REQUEST THE SIGNING FROM {boardName ? boardName.toUpperCase() : 'THE BOARD'}</button>
          {confirm && chosen && (
            <Confirm text={`Ask ${boardName} to sign ${chosen.name} for ${team.name}? ${boardName} must accept before the signing is approved.`} yes="SEND THE REQUEST" busy={busy} onYes={() => void run(() => api.directRequest(slug, league, team.slot, board, player), `Request sent to ${boardName}.`)} onNo={() => setConfirm(false)} />
          )}
        </div>
      )}
      {(s?.history ?? []).length > 0 && (
        <details className="mt-3 text-xs text-smoke"><summary className="cursor-pointer">Earlier requests ({s!.history.length})</summary>
          <ul className="mt-1 space-y-0.5">{s!.history.map((h, i) => <li key={i}>{h.player} ({h.boardName}) — {label(h.status)}{h.reason ? `: ${h.reason}` : ''}</li>)}</ul>
        </details>
      )}
    </Panel>
  );
}

/** For every board: the Direct Signing requests other boards have sent for its players. It accepts or rejects each. */
export function IncomingRequests({ theme, onChange }: { theme: BoardTheme; onChange?: () => void }) {
  const pal = paletteOf(theme);
  const [rows, setRows] = useState<Signing[] | null>(null);
  const [error, setError] = useState('');
  const [rejecting, setRejecting] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api.directIncoming(theme.slug).then((r) => { setRows(r.requests); setError(''); }, (e) => setError(errText(e))), [theme.slug]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error) return <Note tone="error">{error}</Note>;
  if (!rows || !rows.length) return null;
  const k = (r: Signing) => `${r.league}-${r.slot}`;
  const decide = async (r: Signing, action: 'accept' | 'reject') => {
    setBusy(k(r));
    setFlash(null);
    try {
      await api.directDecide(theme.slug, r.league, r.slot, action, reason);
      setFlash({ ok: true, text: action === 'accept' ? `You accepted: ${r.playerName} signs for ${r.teamName}.` : `You rejected the request for ${r.playerName}.` });
      setRejecting('');
      setReason('');
      await load();
      onChange?.();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
      await load();
    }
    setBusy('');
  };
  const pending = rows.filter((r) => r.status === 'pending');
  return (
    <Panel title={`DIRECT SIGNING REQUESTS${pending.length ? ` · ${pending.length} WAITING` : ''}`} accent={pal.highlight}>
      <p className="mb-3 text-sm text-mist">A team has asked for one of your players as its Direct Signing. The signing is approved only if you accept.</p>
      {flash && <div className="mb-3"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={k(r)} className="rounded-xl border border-white/10 bg-black/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-bone"><b>{r.playerName}</b> <span className="text-mist">for {r.teamName} · {r.leagueName}</span></p>
              <Badge status={tone(r.status)} label={label(r.status).replace('Waiting for the board', 'Waiting for you')} />
            </div>
            <p className="mt-1 text-xs text-smoke">Asked by {r.hostBoardName} {stamp(r.requestedAt)}{r.status === 'accepted' || r.status === 'rejected' ? ` · ${r.status} ${stamp(r.decidedAt)} by ${r.decidedBy}` : ''}{r.reason ? ` · “${r.reason}”` : ''}</p>
            {r.status === 'pending' && (
              rejecting === k(r) ? (
                <div className="mt-3 space-y-2">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional)" aria-label="Reason for rejecting" className={field} />
                  <div className="flex gap-3">
                    <button type="button" disabled={busy === k(r)} onClick={() => void decide(r, 'reject')} className={btn} style={{ background: '#d9534f', color: '#fff' }}>YES, REJECT</button>
                    <button type="button" onClick={() => setRejecting('')} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">CANCEL</button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" disabled={busy === k(r)} onClick={() => void decide(r, 'accept')} className={btn} style={btnGold}>{busy === k(r) ? 'WORKING…' : 'ACCEPT'}</button>
                  <button type="button" disabled={busy === k(r)} onClick={() => { setRejecting(k(r)); setReason(''); }} className={btnGhost}>REJECT</button>
                </div>
              )
            )}
          </li>
        ))}
      </ul>
    </Panel>
  );
}
