import { useCallback, useEffect, useRef, useState } from 'react';
import { api, type TradeBoardView, type TradeRequest } from '../../data/commandApi';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { MAX_PHOTO_CHARS, MAX_THUMB_CHARS, TRADE, creditsProblem, typeLabel } from '../../data/commandCenter/tradeWindow.mjs';
import { shrinkImage } from './imageTools';
import { Badge, Confirm, Note, Panel, btn, btnGhost, btnGold, cr, errText, field, stamp } from './Iocf2Ui';

type Option = '' | 'sign' | 'from' | 'to' | 'release';
const OPTIONS: { id: Exclude<Option, ''>; blurb: string }[] = [
  { id: 'sign', blurb: 'Add a new player: his name and his picture in your board jersey. The IOCF administrator approves it.' },
  { id: 'from', blurb: 'Ask another board for one of its players, offering trade credits. The trade is done when that board accepts.' },
  { id: 'to', blurb: 'Offer one of your players to another board for trade credits. The trade is done when that board accepts.' },
  { id: 'release', blurb: `Release one of your players. The IOCF administrator approves it. It must be requested before ${TRADE.releaseLabel}.` },
];
const tone = (s: string) => (s === 'accepted' || s === 'approved' ? 'approved' : s === 'rejected' ? 'rejected' : s === 'pending' ? 'submitted' : 'draft');
const statusText = (r: TradeRequest, me: string) =>
  r.status === 'pending' ? (r.type === 'sign' || r.type === 'release' ? 'Waiting for the IOCF administrator' : r.other === me ? 'Waiting for you' : `Waiting for ${r.otherName}`) : r.status === 'accepted' ? 'Trade successful' : r.status === 'approved' ? 'Approved' : r.status === 'rejected' ? 'Rejected' : 'Withdrawn';

/**
 * The Trade Window (IOCF 2.0), in every board's profile: open 15–20 December 2026 (the fields are disabled outside it). Four options:
 * Sign New Player, Trade from Another Board, Trade to Another Board and Release Player. The server checks everything again.
 */
export default function TradeWindow({ theme }: { theme: BoardTheme }) {
  const pal = paletteOf(theme);
  const [view, setView] = useState<TradeBoardView | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Option>('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => api.tradeBoard(theme.slug).then((v) => { setView(v); setError(''); }, (e) => setError(errText(e))), [theme.slug]);
  useEffect(() => {
    void load();
  }, [load]);
  if (error) return <Note tone="error">{error}</Note>;
  if (!view) return <p className="text-sm text-smoke" aria-busy="true">Loading…</p>;
  const off = !view.canEdit;
  const sent = async (text: string) => {
    setFlash({ ok: true, text });
    setOpen('');
    await load();
  };

  return (
    <div className="space-y-5">
      <Note tone={off || view.window.state !== 'open' ? 'warn' : 'info'}>
        {off ? '🔒 ' : ''}{view.window.notice}{off ? ' Everything below is disabled until the window opens.' : view.window.state !== 'open' ? ' It is not open for boards, but as the IOCF administrator you can still act.' : ''}
      </Note>
      {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      <Incoming theme={theme} view={view} reload={load} onFlash={setFlash} />
      <Released theme={theme} view={view} />

      {!open ? (
        <ul className="grid gap-4 sm:grid-cols-2">
          {OPTIONS.map((o, i) => (
            <li key={o.id}>
              <button type="button" disabled={off} onClick={() => { setOpen(o.id); setFlash(null); }} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>OPTION {i + 1}</span>
                <span className="font-display text-2xl tracking-wide text-bone">{typeLabel(o.id).toUpperCase()}</span>
                <span className="text-sm text-mist">{o.blurb}</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em]" style={{ color: pal.highlight }}>{off ? '🔒 CLOSED' : o.id === 'release' && !view.window.release.open ? '🔒 CLOSED FOR RELEASES' : 'OPEN →'}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <button type="button" onClick={() => setOpen('')} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← TRADE WINDOW</button>
          <h2 className="mt-3 font-display text-3xl tracking-wide text-bone">{typeLabel(open).toUpperCase()}</h2>
          {open === 'sign' && <SignForm theme={theme} onDone={sent} />}
          {(open === 'from' || open === 'to') && <TradeForm theme={theme} kind={open} view={view} onDone={sent} />}
          {open === 'release' && <ReleaseForm theme={theme} view={view} onDone={sent} />}
        </div>
      )}

      <History theme={theme} view={view} reload={load} onFlash={setFlash} />
    </div>
  );
}

function SignForm({ theme, onDone }: { theme: BoardTheme; onDone: (text: string) => Promise<void> }) {
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState('');
  const [thumb, setThumb] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setErr('');
    try {
      const p = await shrinkImage(f, 640, 'image/jpeg', 0.82);
      const t = await shrinkImage(f, 96, 'image/jpeg', 0.7);
      if (p.length > MAX_PHOTO_CHARS || t.length > MAX_THUMB_CHARS) throw new Error('The picture is too large: choose a smaller image.');
      setPhoto(p);
      setThumb(t);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'The picture could not be read.');
    }
    if (file.current) file.current.value = '';
  };
  const save = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.tradeSign(theme.slug, name, photo, thumb);
      await onDone(`${name.trim()} was saved and sent to the IOCF administrator for approval.`);
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
    }
  };
  return (
    <Panel title="NEW PLAYER" accent={paletteOf(theme).highlight}>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">PLAYER NAME<input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className={field} /></label>
        <div>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-smoke">PLAYER PICTURE (IN YOUR BOARD JERSEY)</p>
          <div className="mt-1.5 flex items-center gap-3">
            <span className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-ink">{photo ? <img src={photo} alt="Player" className="h-full w-full object-cover" /> : <span className="px-1 text-center text-[10px] text-smoke">NO PICTURE</span>}</span>
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label="Player picture" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <button type="button" onClick={() => file.current?.click()} className={btnGhost}>{photo ? 'CHANGE PICTURE' : 'UPLOAD PICTURE'}</button>
          </div>
        </div>
      </div>
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-4"><button type="button" disabled={busy || name.trim().length < 2 || !photo} onClick={() => void save()} className={btn} style={btnGold}>{busy ? 'SAVING…' : 'SAVE'}</button></div>
      <p className="mt-2 text-xs text-smoke">Saving sends the player and his picture to the IOCF administrator, who approves or rejects it.</p>
    </Panel>
  );
}

function TradeForm({ theme, kind, view, onDone }: { theme: BoardTheme; kind: 'from' | 'to'; view: TradeBoardView; onDone: (text: string) => Promise<void> }) {
  const [board, setBoard] = useState('');
  const [players, setPlayers] = useState<{ key: string; name: string; reason: string | null }[] | null>(null);
  const [player, setPlayer] = useState('');
  const [credits, setCredits] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const from = kind === 'from';
  useEffect(() => {
    setPlayer('');
    setPlayers(null);
    if (from && board) api.tradePlayers(theme.slug, board).then((r) => setPlayers(r.players), (e) => setErr(errText(e)));
  }, [board, from, theme.slug]);
  const list = from ? players : view.roster;
  const boardName = view.boards.find((b) => b.slug === board)?.name ?? '';
  const amount = Number(credits);
  const problem = credits === '' ? 'Enter the trade credits.' : creditsProblem(amount);
  const chosen = list?.find((p) => p.key === player);
  const send = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.tradeAsk(theme.slug, kind, board, player, amount);
      await onDone(`The request was sent to ${boardName}. The trade is done when ${boardName} accepts.`);
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <Panel title={from ? 'ASK ANOTHER BOARD FOR A PLAYER' : 'OFFER ONE OF YOUR PLAYERS TO ANOTHER BOARD'} accent={paletteOf(theme).highlight}>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">{from ? 'FROM WHICH BOARD' : 'TO WHICH BOARD'}
          <select value={board} onChange={(e) => setBoard(e.target.value)} className={field}><option value="">Select a board</option>{view.boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select>
        </label>
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">PLAYER{from && board ? ` OF ${boardName.toUpperCase()}` : from ? '' : ' OF YOUR BOARD'}
          <select value={player} onChange={(e) => setPlayer(e.target.value)} disabled={from ? !board || !players : false} className={field}>
            <option value="">{from && !board ? 'Select the board first' : list ? 'Choose a player…' : 'Loading…'}</option>
            {(list ?? []).map((p) => <option key={p.key} value={p.key} disabled={Boolean(p.reason)}>{p.name}{p.reason ? ` — ${p.reason}` : ''}</option>)}
          </select>
        </label>
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">TRADE CREDITS ({cr(TRADE.minCredits)} TO {cr(TRADE.maxCredits)})
          <input inputMode="numeric" value={credits} onChange={(e) => setCredits(e.target.value.replace(/\D/g, ''))} className={field} />
        </label>
      </div>
      <p className="mt-2 text-xs text-smoke">{from ? `You would pay these credits to ${boardName || 'the other board'}.` : `${boardName || 'The other board'} would pay these credits to you.`} The website records them; the IOCF administrator enters them in the IOCF sheet.</p>
      {credits !== '' && problem && <p className="mt-1 text-xs text-[#e9b44c]">{problem}</p>}
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-4"><button type="button" disabled={busy || !board || !player || Boolean(problem)} onClick={() => setConfirm(true)} className={btn} style={btnGold}>SEND REQUEST</button></div>
      {confirm && chosen && <Confirm text={from ? `Ask ${boardName} for ${chosen.name}, paying ${cr(amount)} credits?` : `Offer ${chosen.name} to ${boardName} for ${cr(amount)} credits?`} yes="SEND REQUEST" busy={busy} onYes={() => void send()} onNo={() => setConfirm(false)} />}
    </Panel>
  );
}

function ReleaseForm({ theme, view, onDone }: { theme: BoardTheme; view: TradeBoardView; onDone: (text: string) => Promise<void> }) {
  const [player, setPlayer] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [err, setErr] = useState('');
  const closed = !view.window.release.open;
  const chosen = view.roster.find((p) => p.key === player);
  const send = async () => {
    setBusy(true);
    setErr('');
    try {
      await api.tradeRelease(theme.slug, player);
      await onDone(`${chosen?.name} was sent to the IOCF administrator to release.`);
    } catch (e) {
      setErr(errText(e));
      setBusy(false);
      setConfirm(false);
    }
  };
  return (
    <Panel title="RELEASE A PLAYER" accent={paletteOf(theme).highlight}>
      <Note tone={closed ? 'warn' : 'info'}>{closed ? '🔒 ' : ''}{view.window.release.notice}</Note>
      <label className="mt-4 block max-w-md text-[11px] font-semibold tracking-[0.16em] text-smoke">PLAYER TO RELEASE
        <select value={player} onChange={(e) => setPlayer(e.target.value)} disabled={closed} className={field}>
          <option value="">Choose a player…</option>
          {view.roster.map((p) => <option key={p.key} value={p.key} disabled={Boolean(p.reason)}>{p.name}{p.reason ? ` — ${p.reason}` : ''}</option>)}
        </select>
      </label>
      {err && <div className="mt-3"><Note tone="error">{err}</Note></div>}
      <div className="mt-4"><button type="button" disabled={busy || closed || !player} onClick={() => setConfirm(true)} className={btn} style={btnGold}>SEND TO THE IOCF ADMINISTRATOR</button></div>
      {confirm && chosen && <Confirm danger text={`Release ${chosen.name}? The IOCF administrator will approve or reject it.`} yes="SEND" busy={busy} onYes={() => void send()} onNo={() => setConfirm(false)} />}
    </Panel>
  );
}

/** Every player a board has released (approved by the administrator): visible to all boards, so any board can sign him. */
function Released({ theme, view }: { theme: BoardTheme; view: TradeBoardView }) {
  const pal = paletteOf(theme);
  const [q, setQ] = useState('');
  const list = view.released.filter((r) => !q.trim() || `${r.playerName} ${r.boardName}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Panel title={`RELEASED PLAYERS · ${view.released.length}`} accent={pal.highlight} right={view.released.length > 5 ? <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a player or board" aria-label="Search the released players" className={`${field} !w-56`} /> : undefined}>
      <p className="mb-3 text-sm text-mist">Players the IOCF administrator has approved for release. Any board can sign one of them with <b className="text-bone">Sign New Player</b>.</p>
      {!list.length ? (
        <p className="text-sm text-smoke">{view.released.length ? 'No released player matches.' : 'No player has been released yet.'}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {list.map((r) => (
            <li key={r.id} className="rounded-lg border border-white/10 bg-black/30 px-3 py-2.5">
              <p className="text-sm font-semibold text-bone">{r.playerName}</p>
              <p className="text-xs text-mist">Released by {r.boardName}{r.board === theme.slug ? ' (your board)' : ''}</p>
              <p className="text-[11px] text-smoke">{stamp(r.releasedAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** Trades other boards sent to this board: accept or reject. */
function Incoming({ theme, view, reload, onFlash }: { theme: BoardTheme; view: TradeBoardView; reload: () => Promise<void>; onFlash: (f: { ok: boolean; text: string } | null) => void }) {
  const waiting = view.requests.filter((r) => (r.type === 'from' || r.type === 'to') && r.other === theme.slug && r.status === 'pending');
  const [rejecting, setRejecting] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  if (!waiting.length) return null;
  const answer = async (r: TradeRequest, action: 'accept' | 'reject') => {
    setBusy(r.id);
    onFlash(null);
    try {
      await api.tradeAnswer(theme.slug, r.id, action, reason);
      onFlash({ ok: true, text: action === 'accept' ? `Trade accepted: ${r.playerName}.` : 'Trade rejected.' });
      setRejecting('');
      setReason('');
    } catch (e) {
      onFlash({ ok: false, text: errText(e) });
    }
    await reload();
    setBusy('');
  };
  return (
    <Panel title={`TRADE REQUESTS FOR YOU · ${waiting.length} WAITING`} accent={paletteOf(theme).highlight}>
      <ul className="space-y-3">
        {waiting.map((r) => {
          const buying = r.buyer === theme.slug; // this board would receive the player
          return (
            <li key={r.id} className="rounded-xl border border-white/10 bg-black/40 p-4">
              <p className="text-sm text-bone"><b>{r.boardName}</b> {r.type === 'from' ? <>asks you for <b>{r.playerName}</b> and offers <b>{cr(r.credits)}</b> credits.</> : <>offers you <b>{r.playerName}</b> for <b>{cr(r.credits)}</b> credits.</>}</p>
              <p className="mt-1 text-xs text-smoke">{buying ? `If you accept, you get ${r.playerName} and pay ${cr(r.credits)} credits to ${r.sellerName}.` : `If you accept, ${r.playerName} leaves for ${r.buyerName} and you receive ${cr(r.credits)} credits.`} Sent {stamp(r.createdAt)}. Accepting moves the player between the two squads and the credits between the two boards straight away.</p>
              {rejecting === r.id ? (
                <div className="mt-3 space-y-2">
                  <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional)" aria-label="Reason for rejecting" className={field} />
                  <div className="flex gap-3"><button type="button" disabled={busy === r.id} onClick={() => void answer(r, 'reject')} className={btn} style={{ background: '#d9534f', color: '#fff' }}>YES, REJECT</button><button type="button" onClick={() => setRejecting('')} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">CANCEL</button></div>
                </div>
              ) : (
                <div className="mt-3 flex gap-3"><button type="button" disabled={busy === r.id} onClick={() => void answer(r, 'accept')} className={btn} style={btnGold}>{busy === r.id ? 'WORKING…' : 'ACCEPT'}</button><button type="button" disabled={busy === r.id} onClick={() => setRejecting(r.id)} className={btnGhost}>REJECT</button></div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Everything this board has sent or been asked, with its outcome. */
function History({ theme, view, reload, onFlash }: { theme: BoardTheme; view: TradeBoardView; reload: () => Promise<void>; onFlash: (f: { ok: boolean; text: string } | null) => void }) {
  const [busy, setBusy] = useState('');
  if (!view.requests.length) return null;
  const cancel = async (r: TradeRequest) => {
    setBusy(r.id);
    onFlash(null);
    try {
      await api.tradeCancel(theme.slug, r.id);
      onFlash({ ok: true, text: 'The request was withdrawn.' });
    } catch (e) {
      onFlash({ ok: false, text: errText(e) });
    }
    await reload();
    setBusy('');
  };
  return (
    <Panel title="YOUR TRADE WINDOW ACTIVITY" accent={paletteOf(theme).highlight}>
      <ul className="space-y-2">
        {view.requests.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/30 px-3 py-2.5">
            <div className="flex min-w-0 items-center gap-3">
              {r.type === 'sign' && r.thumb && <img src={r.thumb} alt={r.playerName} className="h-10 w-10 shrink-0 rounded object-cover" />}
              <p className="text-sm text-bone">
                <b>{typeLabel(r.type)}</b> · {r.playerName}
                {r.type === 'from' || r.type === 'to' ? <span className="text-mist"> · {r.board === theme.slug ? (r.type === 'from' ? `from ${r.otherName}` : `to ${r.otherName}`) : `${r.boardName} → you`} · {cr(r.credits)} credits</span> : null}
                <span className="block text-xs text-smoke">{stamp(r.createdAt)}{r.reason ? ` · “${r.reason}”` : ''}</span>
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Badge status={tone(r.status)} label={statusText(r, theme.slug)} />
              {r.status === 'pending' && r.board === theme.slug && <button type="button" disabled={busy === r.id} onClick={() => void cancel(r)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">WITHDRAW</button>}
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
