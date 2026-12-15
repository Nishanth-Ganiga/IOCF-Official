import { useCallback, useEffect, useState } from 'react';
import { api, type TradeAdminView, type TradeRequest } from '../../data/commandApi';
import { typeLabel } from '../../data/commandCenter/tradeWindow.mjs';
import { Badge, Confirm, GOLD, Note, Panel, Tile, btn, btnGhost, btnGold, cr, errText, field, stamp } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
const TABS = [
  { id: 'sign', label: 'New Players' },
  { id: 'trades', label: 'Trades' },
  { id: 'release', label: 'Releases' },
] as const;
const tone = (s: string) => (s === 'accepted' || s === 'approved' ? 'approved' : s === 'rejected' ? 'rejected' : s === 'pending' ? 'submitted' : 'draft');
const word = (r: TradeRequest) => (r.status === 'accepted' ? 'Trade successful' : r.status === 'pending' ? 'Waiting' : r.status === 'approved' ? 'Approved' : r.status === 'rejected' ? 'Rejected' : 'Withdrawn');

/** Administrator: the Trade Window. New players and releases to approve or reject; every trade between boards, visible. */
export default function AdminTrade({ nav, tab }: { nav: Nav; tab?: string }) {
  const [data, setData] = useState<TradeAdminView | null>(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [photo, setPhoto] = useState<{ id: string; src: string | null } | null>(null);
  const [rejecting, setRejecting] = useState('');
  const [reason, setReason] = useState('');
  const [removing, setRemoving] = useState('');
  const [busy, setBusy] = useState('');
  const current = TABS.some((t) => t.id === tab) ? (tab as (typeof TABS)[number]['id']) : 'sign';

  const load = useCallback(async () => {
    try {
      setData(await api.adminTrade());
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(key);
    setFlash(null);
    try {
      await fn();
      setFlash({ ok: true, text: done });
      setRejecting('');
      setReason('');
      setRemoving('');
      await load();
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
      await load();
    }
    setBusy('');
  };
  const showPhoto = async (r: TradeRequest) => {
    if (photo?.id === r.id) return setPhoto(null);
    setPhoto({ id: r.id, src: null });
    try {
      setPhoto({ id: r.id, src: (await api.adminTradePhoto(r.id)).photo });
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
      setPhoto(null);
    }
  };

  const list = (data?.requests ?? []).filter((r) => (current === 'sign' ? r.type === 'sign' : current === 'release' ? r.type === 'release' : r.type === 'from' || r.type === 'to'));
  const decidable = current !== 'trades';

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← BACK TO ADMIN DASHBOARD</button>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>ADMINISTRATOR</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">TRADE WINDOW</h1>
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {!data && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading…</p>}
      {data && (
        <>
          <div className="mt-4"><Note>{data.window.notice} {data.window.release} Boards cannot act outside these dates; you always can. Approved new players and releases and accepted trades update the squads on the site by themselves, and an accepted trade charges the buying board and pays the selling board (pending credits: enter them in the IOCF sheet and mark them as entered under Credits).</Note></div>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="New players waiting" value={data.counts.signWaiting} color={GOLD} />
            <Tile label="Releases waiting" value={data.counts.releaseWaiting} />
            <Tile label="Trades waiting for a board" value={data.counts.tradesWaiting} />
            <Tile label="Trades successful" value={data.counts.tradesDone} />
          </div>
          <nav aria-label="Trade window sections" className="mt-5 flex flex-wrap gap-2">
            {TABS.map((t) => (
              <button key={t.id} type="button" aria-pressed={t.id === current} onClick={() => { nav('trade', t.id); setFlash(null); }} className="rounded-full border px-4 py-1.5 text-xs font-semibold tracking-[0.14em]" style={t.id === current ? { background: GOLD, color: '#0b0b0f', borderColor: GOLD } : { borderColor: 'rgba(255,255,255,0.15)', color: '#c9c8d0' }}>
                {t.label.toUpperCase()}
              </button>
            ))}
          </nav>
          {flash && <div className="mt-4"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
          <div className="mt-5">
            <Panel title={TABS.find((t) => t.id === current)!.label.toUpperCase()} accent={GOLD}>
              {!list.length ? <p className="text-sm text-mist">Nothing here yet.</p> : (
                <ul className="space-y-3">
                  {list.map((r) => (
                    <li key={r.id} className="rounded-xl border border-white/10 bg-ink p-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {r.type === 'sign' && r.thumb && <button type="button" onClick={() => void showPhoto(r)} aria-label={`View ${r.playerName}'s picture`}><img src={r.thumb} alt="" className="h-14 w-14 rounded-lg object-cover" /></button>}
                          <div>
                            <p className="text-sm text-bone"><b>{r.playerName}</b> <span className="text-mist">· {typeLabel(r.type)}</span></p>
                            <p className="text-xs text-mist">
                              {r.type === 'sign' && <>New player for {r.boardName}</>}
                              {r.type === 'release' && <>Released by {r.boardName}</>}
                              {(r.type === 'from' || r.type === 'to') && <>{r.sellerName} → {r.buyerName} · <b className="text-bone">{cr(r.credits)}</b> credits (paid by {r.buyerName} to {r.sellerName}) · asked by {r.boardName}, answer from {r.otherName}</>}
                            </p>
                            <p className="text-xs text-smoke">Sent {stamp(r.createdAt)} by {r.createdBy}{r.decidedAt ? ` · ${r.status} ${stamp(r.decidedAt)} by ${r.decidedBy}` : ''}{r.reason ? ` · “${r.reason}”` : ''}</p>
                          </div>
                        </div>
                        <Badge status={tone(r.status)} label={word(r)} />
                      </div>
                      {photo?.id === r.id && <div className="mt-3">{photo.src ? <img src={photo.src} alt={`${r.playerName} in the ${r.boardName} jersey`} className="max-h-96 rounded-xl border border-white/10" /> : <p className="text-xs text-smoke">Loading the picture…</p>}</div>}
                      <div className="mt-3 flex flex-wrap items-center gap-3">
                        {decidable && r.status === 'pending' && (
                          rejecting === r.id ? (
                            <div className="flex w-full flex-wrap items-center gap-3">
                              <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional)" aria-label="Reason for rejecting" className={`${field} max-w-sm`} />
                              <button type="button" disabled={busy === r.id} onClick={() => void run(r.id, () => api.adminTradeDecide(r.id, 'reject', reason), 'Rejected.')} className={btn} style={{ background: '#d9534f', color: '#fff' }}>YES, REJECT</button>
                              <button type="button" onClick={() => setRejecting('')} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">CANCEL</button>
                            </div>
                          ) : (
                            <>
                              <button type="button" disabled={busy === r.id} onClick={() => void run(r.id, () => api.adminTradeDecide(r.id, 'approve'), `${r.playerName}: approved.`)} className={btn} style={btnGold}>APPROVE</button>
                              <button type="button" disabled={busy === r.id} onClick={() => { setRejecting(r.id); setReason(''); }} className={btnGhost}>REJECT</button>
                            </>
                          )
                        )}
                        <button type="button" onClick={() => setRemoving(r.id)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>
                      </div>
                      {removing === r.id && <Confirm danger text={`Remove this request (${r.playerName})? It disappears for the board${r.type === 'from' || r.type === 'to' ? 's' : ''} too.`} yes="REMOVE" busy={busy === r.id} onNo={() => setRemoving('')} onYes={() => void run(r.id, () => api.adminTradeRemove(r.id), 'The request was removed.')} />}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
