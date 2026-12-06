import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, type AuctionManage } from '../../data/commandApi';
import { BOARD_THEMES } from '../../data/commandCenter/boardConfig';
import { MLC, PLAYER_ROLES, PLAYER_STATUSES, SIGNINGS, STATUSES, TOTALS, credits, signingProblem, statusLabel } from '../../data/commandCenter/auction.mjs';
import { Badge, Confirm, GOLD, Note, Panel, Tile, btn, btnGhost, btnGold, errText, field, stamp, td, th } from './Iocf2Ui';

const TABS = [
  { id: 'overview', label: 'Status & Overview' },
  { id: 'franchises', label: 'Franchises' },
  { id: 'players', label: 'Auction Players' },
  { id: 'signings', label: 'Pre-Auction Signings' },
  { id: 'selections', label: 'Auction Selections' },
  { id: 'squads', label: 'Squads & Purses' },
  { id: 'news', label: 'Announcements' },
] as const;
type Tab = (typeof TABS)[number]['id'];

const boards = [...BOARD_THEMES].sort((a, b) => a.name.localeCompare(b.name));
const label = 'block text-[11px] font-semibold tracking-[0.16em] text-smoke';

/**
 * Major League Cricket 2027 – the auction, managed. Shown to the IOCF administrator (full control) and to the USA Board's own account
 * (this league only). It is the only place the auction is edited; the public Auction page just displays it. The server decides who may do
 * what: this page being visible is never the permission.
 */
export default function MlcAuctionManager({ actor }: { actor: string }) {
  const [data, setData] = useState<AuctionManage | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('overview');
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await api.auctionManage());
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  /** Sends a change; the server answers with the whole new state. */
  const act = async (method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, done: string): Promise<boolean> => {
    setBusy(true);
    setFlash(null);
    try {
      setData(await api.auctionChange(method, path, body));
      setFlash({ ok: true, text: done });
      setBusy(false);
      return true;
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
      setBusy(false);
      return false;
    }
  };

  if (error) return <Note tone="error">{error}</Note>;
  if (!data) return <p className="text-sm text-smoke" aria-busy="true">Loading…</p>;
  const ctx = { data, act, busy };

  return (
    <div>
      <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MAJOR LEAGUE CRICKET 2027 · AUCTION</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">MANAGE THE AUCTION</h1>
      <p className="mt-2 max-w-3xl text-sm text-mist">
        Signed in as <b className="text-bone">{actor}</b>. Everything you change here appears on the public Auction page. {MLC.name} is hosted by the {MLC.hostName}; only the IOCF administrator and the {MLC.hostName} can manage it.
      </p>
      <nav aria-label="Auction sections" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-pressed={tab === t.id} onClick={() => { setTab(t.id); setFlash(null); }} className="rounded-full border px-4 py-1.5 text-xs font-semibold tracking-[0.14em] transition" style={tab === t.id ? { background: GOLD, color: '#0b0b0f', borderColor: GOLD } : { borderColor: 'rgba(255,255,255,0.15)', color: '#c9c8d0' }}>
            {t.label.toUpperCase()}
          </button>
        ))}
      </nav>
      {flash && <div className="mt-4"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
      <div className="mt-5 space-y-5">
        {tab === 'overview' && <Overview {...ctx} />}
        {tab === 'franchises' && <Franchises {...ctx} />}
        {tab === 'players' && <Players {...ctx} />}
        {tab === 'signings' && <Signings {...ctx} />}
        {tab === 'selections' && <Selections {...ctx} />}
        {tab === 'squads' && <Squads {...ctx} />}
        {tab === 'news' && <News {...ctx} />}
      </div>
    </div>
  );
}

type Act = (method: 'POST' | 'PUT' | 'DELETE', path: string, body: unknown, done: string) => Promise<boolean>;
type Ctx = { data: AuctionManage; act: Act; busy: boolean };

function Overview({ data, act, busy }: Ctx) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Tile label="Franchises" value={`${data.franchises.length} / ${MLC.franchises}`} color={GOLD} />
        <Tile label="Pre-auction signings" value={`${data.totals.signed} / ${TOTALS.preAuctionSignings}`} />
        <Tile label="Auction selections" value={`${data.totals.picked} / ${TOTALS.auctionSelections}`} />
        <Tile label="Squad places filled" value={`${data.totals.squad} / ${TOTALS.squadPlaces}`} />
      </div>
      <Panel title="AUCTION STATUS" accent={GOLD}>
        <p className="mb-3 text-sm text-mist">Shown on the public page. Current status: <b className="text-bone">{statusLabel(data.status)}</b>.</p>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s) => (
            <button key={s.id} type="button" disabled={busy || s.id === data.status} onClick={() => void act('PUT', 'status', { status: s.id }, `Status set to “${s.label}”.`)} className="rounded-full border px-4 py-1.5 text-xs font-semibold tracking-[0.14em] disabled:opacity-60" style={s.id === data.status ? { background: GOLD, color: '#0b0b0f', borderColor: GOLD } : { borderColor: 'rgba(255,255,255,0.2)', color: '#e8e6e1' }}>
              {s.label.toUpperCase()}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title="STRUCTURE (FIXED)">
        <ul className="grid gap-2 text-sm text-mist sm:grid-cols-2">
          <li>{MLC.franchises} franchises · {MLC.squadSize} players each · {TOTALS.squadPlaces} places</li>
          <li>{MLC.preAuctionSigningsEach} pre-auction signings + {MLC.auctionSelectionsEach} auction selections per franchise</li>
          <li>Pre-auction: {SIGNINGS.map((s) => `${s.label} ${credits(s.credits)}`).join(' · ')} = {credits(TOTALS.preAuctionCredits)}</li>
          <li>Purse per franchise: {credits(MLC.recruitmentPurse)} (auction purse {credits(TOTALS.auctionPurse)})</li>
        </ul>
      </Panel>
    </>
  );
}

function Franchises({ data, act, busy }: Ctx) {
  const [form, setForm] = useState({ id: '', name: '', homeBoard: '', color: '#c9a24b' });
  const [removing, setRemoving] = useState('');
  const reset = () => setForm({ id: '', name: '', homeBoard: '', color: '#c9a24b' });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act(form.id ? 'PUT' : 'POST', form.id ? `franchises/${form.id}` : 'franchises', { name: form.name, homeBoard: form.homeBoard, color: form.color }, form.id ? 'Franchise updated.' : 'Franchise added.');
    if (ok) reset();
  };
  return (
    <>
      <Panel title={`PARTICIPATING FRANCHISES (${data.franchises.length} / ${MLC.franchises})`}>
        {!data.franchises.length ? <p className="text-sm text-mist">No franchise has been added yet.</p> : (
          <table className="w-full"><thead><tr><th className={th}>FRANCHISE</th><th className={th}>HOME BOARD</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-white/5">
              {data.franchises.map((f) => (
                <tr key={f.id}>
                  <td className={td}><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: f.color ?? GOLD }} />{f.name}</td>
                  <td className={td}>{f.homeBoardName}</td>
                  <td className={`${td} text-right`}>
                    <button type="button" onClick={() => setForm({ id: f.id, name: f.name, homeBoard: f.homeBoard, color: f.color ?? '#c9a24b' })} className="mr-3 text-xs font-semibold tracking-[0.14em] text-mist hover:text-bone">EDIT</button>
                    <button type="button" onClick={() => setRemoving(f.id)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>
                  </td>
                </tr>
              ))}
            </tbody></table>
        )}
        {removing && <Confirm danger text={`Remove ${data.franchises.find((f) => f.id === removing)?.name}? A franchise with signed or selected players cannot be removed.`} yes="REMOVE" busy={busy} onYes={async () => { await act('DELETE', `franchises/${removing}`, undefined, 'Franchise removed.'); setRemoving(''); }} onNo={() => setRemoving('')} />}
      </Panel>
      <Panel title={form.id ? 'EDIT FRANCHISE' : 'ADD A FRANCHISE'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <label className={label}>FRANCHISE NAME<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={60} className={field} /></label>
          <label className={label}>HOME BOARD<select value={form.homeBoard} onChange={(e) => setForm({ ...form, homeBoard: e.target.value })} className={field}><option value="">Select a board</option>{boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>
          <label className={label}>COLOUR<input type="color" value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} className={`${field} h-[42px] p-1`} /></label>
          <div className="flex gap-3 sm:col-span-3">
            <button type="submit" disabled={busy || (!form.id && data.franchises.length >= MLC.franchises)} className={btn} style={btnGold}>{form.id ? 'SAVE FRANCHISE' : 'ADD FRANCHISE'}</button>
            {form.id && <button type="button" onClick={reset} className={btnGhost}>CANCEL</button>}
          </div>
        </form>
      </Panel>
    </>
  );
}

const blankPlayer = { id: '', name: '', board: '', role: '', basePrice: '', notes: '', status: 'approved' };
function Players({ data, act, busy }: Ctx) {
  const [form, setForm] = useState(blankPlayer);
  const [filter, setFilter] = useState('all');
  const [removing, setRemoving] = useState('');
  const shown = data.players.filter((p) => filter === 'all' || p.status === filter);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act(form.id ? 'PUT' : 'POST', form.id ? `players/${form.id}` : 'players', { name: form.name, board: form.board, role: form.role || null, basePrice: form.basePrice === '' ? null : Number(form.basePrice), notes: form.notes, status: form.status }, form.id ? 'Player profile updated.' : 'Player added.');
    if (ok) setForm(blankPlayer);
  };
  const setStatus = (p: (typeof data.players)[number], status: string) => act('PUT', `players/${p.id}`, { name: p.name, board: p.board, role: p.role, basePrice: p.basePrice, notes: p.notes, status }, `${p.name}: ${status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'set to pending'}.`);
  return (
    <>
      <Panel title={`REGISTERED AUCTION PLAYERS (${data.players.length})`} right={
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by profile status" className={`${field} !w-auto`}><option value="all">All profiles</option>{PLAYER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
      }>
        {!shown.length ? <p className="text-sm text-mist">No player profiles here yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className={th}>PLAYER</th><th className={th}>BOARD</th><th className={th}>ROLE</th><th className={th}>BASE</th><th className={th}>PROFILE</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-white/5">
              {shown.map((p) => (
                <tr key={p.id}>
                  <td className={td}>{p.name}</td><td className={td}>{p.boardName}</td><td className={td}>{p.role ?? '—'}</td><td className={td}>{p.basePrice === null ? '—' : credits(p.basePrice)}</td>
                  <td className={td}><Badge status={p.status === 'approved' ? 'approved' : p.status === 'rejected' ? 'rejected' : 'submitted'} label={PLAYER_STATUSES.find((s) => s.id === p.status)?.label} /></td>
                  <td className={`${td} whitespace-nowrap text-right`}>
                    {p.status !== 'approved' && <button type="button" disabled={busy} onClick={() => void setStatus(p, 'approved')} className="mr-3 text-xs font-semibold tracking-[0.14em] text-[#6fcf8e] hover:brightness-125">APPROVE</button>}
                    {p.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => void setStatus(p, 'rejected')} className="mr-3 text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REJECT</button>}
                    <button type="button" onClick={() => setForm({ id: p.id, name: p.name, board: p.board, role: p.role ?? '', basePrice: p.basePrice === null ? '' : String(p.basePrice), notes: p.notes, status: p.status })} className="mr-3 text-xs font-semibold tracking-[0.14em] text-mist hover:text-bone">EDIT</button>
                    <button type="button" onClick={() => setRemoving(p.id)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button>
                  </td>
                </tr>
              ))}
            </tbody></table></div>
        )}
        {removing && <Confirm danger text={`Remove ${data.players.find((p) => p.id === removing)?.name}? A player in a franchise squad cannot be removed.`} yes="REMOVE" busy={busy} onYes={async () => { await act('DELETE', `players/${removing}`, undefined, 'Player removed.'); setRemoving(''); }} onNo={() => setRemoving('')} />}
      </Panel>
      <Panel title={form.id ? 'EDIT PLAYER PROFILE' : 'ADD A PLAYER'}>
        <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
          <label className={label}>PLAYER NAME<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} className={field} /></label>
          <label className={label}>BOARD<select value={form.board} onChange={(e) => setForm({ ...form, board: e.target.value })} className={field}><option value="">Select a board</option>{boards.map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}</select></label>
          <label className={label}>ROLE<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={field}><option value="">—</option>{PLAYER_ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
          <label className={label}>BASE PRICE (CREDITS, OPTIONAL)<input inputMode="numeric" value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value.replace(/\D/g, '') })} className={field} /></label>
          <label className={label}>PROFILE<select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className={field}>{PLAYER_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
          <label className={`${label} sm:col-span-3`}>NOTES (SHOWN ONLY HERE)<textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={600} rows={2} className={field} /></label>
          <div className="flex gap-3 sm:col-span-3">
            <button type="submit" disabled={busy} className={btn} style={btnGold}>{form.id ? 'SAVE PROFILE' : 'ADD PLAYER'}</button>
            {form.id && <button type="button" onClick={() => setForm(blankPlayer)} className={btnGhost}>CANCEL</button>}
          </div>
        </form>
      </Panel>
    </>
  );
}

function Signings({ data, act, busy }: Ctx) {
  if (!data.franchises.length) return <Note>Add the franchises first (Franchises tab).</Note>;
  const taken = new Set([...data.signingRows.map((s) => s.playerId), ...data.selectionRows.map((s) => s.playerId)]);
  return (
    <>
      <Note>Captain {credits(SIGNINGS[0].credits)} and Marquee Player {credits(SIGNINGS[2].credits)}: a player of the franchise&apos;s home board. Direct Signing {credits(SIGNINGS[1].credits)}: a player of a different board. Only approved profiles can be signed.</Note>
      {data.franchises.map((f) => (
        <Panel key={f.id} title={`${f.name.toUpperCase()} · HOME BOARD ${f.homeBoardName.toUpperCase()}`}>
          <div className="grid gap-4 md:grid-cols-3">
            {SIGNINGS.map((s) => {
              const current = data.signingRows.find((r) => r.franchiseId === f.id && r.category === s.id);
              const options = data.players.filter((p) => !signingProblem(s.id, { ...p, status: p.status }, { id: f.id, name: f.name, homeBoard: f.homeBoard }) && (!taken.has(p.id) || p.id === current?.playerId));
              return (
                <div key={s.id} className="rounded-xl border border-white/10 bg-ink p-4">
                  <p className="text-[11px] font-semibold tracking-[0.18em]" style={{ color: GOLD }}>{s.label.toUpperCase()} · {credits(s.credits)}</p>
                  <p className="text-xs text-smoke">{s.eligibilityLabel}</p>
                  <select aria-label={`${s.label} for ${f.name}`} value={current?.playerId ?? ''} disabled={busy} onChange={(e) => e.target.value && void act('PUT', 'signings', { franchiseId: f.id, category: s.id, playerId: e.target.value }, `${s.label} set for ${f.name}.`)} className={`${field} mt-2`}>
                    <option value="">{options.length ? 'Choose a player…' : 'No eligible player'}</option>
                    {options.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.boardName})</option>)}
                  </select>
                  {current && <button type="button" disabled={busy} onClick={() => void act('DELETE', `signings/${f.id}/${s.id}`, undefined, `${s.label} removed from ${f.name}.`)} className="mt-2 text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE SIGNING</button>}
                </div>
              );
            })}
          </div>
        </Panel>
      ))}
    </>
  );
}

function Selections({ data, act, busy }: Ctx) {
  const [form, setForm] = useState({ franchiseId: '', playerId: '', price: '' });
  const taken = new Set([...data.signingRows.map((s) => s.playerId), ...data.selectionRows.map((s) => s.playerId)]);
  const free = data.players.filter((p) => p.status === 'approved' && !taken.has(p.id));
  const nameOf = (id: string) => data.players.find((p) => p.id === id)?.name ?? id;
  const franchise = (id: string) => data.franchises.find((f) => f.id === id);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act('POST', 'selections', { franchiseId: form.franchiseId, playerId: form.playerId, price: Number(form.price) }, 'Selection recorded.');
    if (ok) setForm({ ...form, playerId: '', price: '' });
  };
  return (
    <>
      <Panel title={`AUCTION SELECTIONS (${data.selectionRows.length} / ${TOTALS.auctionSelections})`}>
        {!data.selectionRows.length ? <p className="text-sm text-mist">No selection has been recorded yet.</p> : (
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className={th}>PLAYER</th><th className={th}>FRANCHISE</th><th className={th}>WINNING BID</th><th className={th} /></tr></thead>
            <tbody className="divide-y divide-white/5">
              {data.selectionRows.map((s) => (
                <tr key={s.id}><td className={td}>{nameOf(s.playerId)}</td><td className={td}>{franchise(s.franchiseId)?.name}</td><td className={td}>{credits(s.price)}</td>
                  <td className={`${td} text-right`}><button type="button" disabled={busy} onClick={() => void act('DELETE', `selections/${s.id}`, undefined, 'Selection removed.')} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button></td></tr>
              ))}
            </tbody></table></div>
        )}
      </Panel>
      <Panel title="RECORD A SELECTION">
        {!data.franchises.length ? <p className="text-sm text-mist">Add the franchises first.</p> : (
          <form onSubmit={submit} className="grid gap-4 sm:grid-cols-3">
            <label className={label}>FRANCHISE<select value={form.franchiseId} onChange={(e) => setForm({ ...form, franchiseId: e.target.value })} className={field}><option value="">Select</option>{data.franchises.map((f) => <option key={f.id} value={f.id}>{f.name} — {credits(f.auctionPurseLeft)} left · {f.pickCount}/{MLC.auctionSelectionsEach}</option>)}</select></label>
            <label className={label}>PLAYER<select value={form.playerId} onChange={(e) => setForm({ ...form, playerId: e.target.value })} className={field}><option value="">Select</option>{free.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.boardName})</option>)}</select></label>
            <label className={label}>WINNING BID (CREDITS)<input inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value.replace(/\D/g, '') })} className={field} /></label>
            <div className="sm:col-span-3"><button type="submit" disabled={busy || !form.franchiseId || !form.playerId || form.price === ''} className={btn} style={btnGold}>RECORD SELECTION</button></div>
          </form>
        )}
      </Panel>
    </>
  );
}

function Squads({ data }: Ctx) {
  if (!data.franchises.length) return <Note>No franchise has been added yet.</Note>;
  return (
    <>
      {data.franchises.map((f) => (
        <Panel key={f.id} title={`${f.name.toUpperCase()} · ${f.squadCount} / ${MLC.squadSize} PLAYERS`}>
          <p className="mb-3 text-sm text-mist">Purse left <b className="text-bone">{credits(f.purseLeft)}</b> of {credits(MLC.recruitmentPurse)} · auction purse left <b className="text-bone">{credits(f.auctionPurseLeft)}</b> of {credits(TOTALS.auctionPurse)} · {f.placesLeft} places left</p>
          {!f.squad.length ? <p className="text-sm text-smoke">No player yet.</p> : (
            <ol className="grid gap-1.5 text-sm text-bone sm:grid-cols-2">{f.squad.map((x, i) => <li key={x.player.id}><span className="mr-2 text-smoke">{i + 1}.</span>{x.player.name} <span className="text-smoke">· {x.how} · {credits(x.price)}</span></li>)}</ol>
          )}
        </Panel>
      ))}
    </>
  );
}

function News({ data, act, busy }: Ctx) {
  const [form, setForm] = useState({ id: '', title: '', text: '' });
  const [removing, setRemoving] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const ok = await act(form.id ? 'PUT' : 'POST', form.id ? `announcements/${form.id}` : 'announcements', { title: form.title, text: form.text }, form.id ? 'Announcement updated.' : 'Announcement published.');
    if (ok) setForm({ id: '', title: '', text: '' });
  };
  return (
    <>
      <Panel title="PUBLISHED ANNOUNCEMENTS">
        {!data.announcements.length ? <p className="text-sm text-mist">Nothing published yet.</p> : (
          <ul className="space-y-3">{data.announcements.map((a) => (
            <li key={a.id} className="rounded-xl border border-white/10 bg-ink p-4"><p className="font-semibold text-bone">{a.title}</p><p className="text-xs text-smoke">{stamp(a.at)}</p><p className="mt-1 whitespace-pre-line text-sm text-mist">{a.text}</p>
              <div className="mt-2"><button type="button" onClick={() => setForm({ id: a.id, title: a.title, text: a.text })} className="mr-3 text-xs font-semibold tracking-[0.14em] text-mist hover:text-bone">EDIT</button><button type="button" onClick={() => setRemoving(a.id)} className="text-xs font-semibold tracking-[0.14em] text-mist hover:text-[#d9534f]">REMOVE</button></div></li>
          ))}</ul>
        )}
        {removing && <Confirm danger text="Remove this announcement?" yes="REMOVE" busy={busy} onYes={async () => { await act('DELETE', `announcements/${removing}`, undefined, 'Announcement removed.'); setRemoving(''); }} onNo={() => setRemoving('')} />}
      </Panel>
      <Panel title={form.id ? 'EDIT ANNOUNCEMENT' : 'NEW ANNOUNCEMENT'}>
        <form onSubmit={submit} className="grid gap-4">
          <label className={label}>TITLE<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} className={field} /></label>
          <label className={label}>TEXT<textarea value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} rows={4} maxLength={2000} className={field} /></label>
          <div className="flex gap-3"><button type="submit" disabled={busy} className={btn} style={btnGold}>{form.id ? 'SAVE' : 'PUBLISH'}</button>{form.id && <button type="button" onClick={() => setForm({ id: '', title: '', text: '' })} className={btnGhost}>CANCEL</button>}</div>
        </form>
      </Panel>
    </>
  );
}
