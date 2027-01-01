import { useState } from 'react';
import { ApiError, type Series, type SeriesMatchDetails } from '../../data/commandApi';

const day = (iso: string | null | undefined) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const label = 'text-[10px] font-semibold tracking-[0.16em] text-smoke';


/** The host board (or the administrator) chooses which two teams play the final of a trilateral / quadrilateral series. */
export function FinalTeams({ boards, current, save, hl }: { boards: { slug: string; name: string }[]; current: string[] | null; save: (teams: string[]) => Promise<unknown>; hl: string }) {
  const [a, setA] = useState(current?.[0] ?? '');
  const [b, setB] = useState(current?.[1] ?? '');
  const [shown, setShown] = useState<string[] | null>(current);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [edit, setEdit] = useState(!current);
  const nameOf = (slug: string) => boards.find((x) => x.slug === slug)?.name ?? slug;
  const go = async () => {
    setBusy(true);
    setMsg('');
    try {
      await save([a, b]);
      setShown([a, b]);
      setEdit(false);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Something went wrong. Please try again.');
    }
    setBusy(false);
  };
  const sel = 'rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-bone outline-none focus:border-[#c9a24b]';
  return (
    <div className="mt-2 rounded-lg border border-white/10 bg-black/30 p-3">
      {shown && !edit ? (
        <p className="text-sm text-bone">Final: <b>{nameOf(shown[0])} vs {nameOf(shown[1])}</b> <button type="button" onClick={() => setEdit(true)} className="ml-2 text-xs font-semibold" style={{ color: hl }}>CHANGE</button></p>
      ) : (
        <>
          <p className="text-[11px] font-semibold tracking-[0.16em] text-smoke">CHOOSE THE TWO TEAMS PLAYING THE FINAL</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select value={a} onChange={(e) => setA(e.target.value)} className={sel} aria-label="First finalist"><option value="">First team…</option>{boards.map((x) => <option key={x.slug} value={x.slug} disabled={x.slug === b}>{x.name}</option>)}</select>
            <span className="text-mist">vs</span>
            <select value={b} onChange={(e) => setB(e.target.value)} className={sel} aria-label="Second finalist"><option value="">Second team…</option>{boards.map((x) => <option key={x.slug} value={x.slug} disabled={x.slug === a}>{x.name}</option>)}</select>
            <button type="button" disabled={busy || !a || !b || a === b} onClick={() => void go()} className="rounded-lg px-4 py-2 text-xs font-bold tracking-[0.16em] disabled:opacity-50" style={{ background: hl, color: '#0b0b0f' }}>SAVE</button>
          </div>
          {msg && <p className="mt-2 text-xs text-[#d9534f]">{msg}</p>}
        </>
      )}
    </div>
  );
}

/**
 * "View series details" for every board: the series, its matches (teams, stadium, date and, once the administrator has entered them, the
 * winner, umpire, Man of the Match, Best Batsman and Best Bowler) and the squad every board has announced, player by player.
 */
export default function SeriesDetails({ s, details, hl, onFinal }: { s: Series; details?: SeriesMatchDetails; hl: string; /** Given to the host board (and the administrator) of an accepted trilateral / quadrilateral series: chooses the finalists. */ onFinal?: (teams: string[]) => Promise<unknown> }) {
  const [open, setOpen] = useState(false);
  const boards = [s.host, ...s.opponents].map((b) => ({ slug: b.slug, name: b.name, host: b.slug === s.host.slug, accepted: 'accepted' in b ? (b as { accepted: boolean }).accepted : true }));
  return (
    <div className="mt-4">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="rounded-lg border px-4 py-2 text-xs font-bold tracking-[0.18em] transition hover:brightness-125" style={{ borderColor: hl, color: hl }}>
        {open ? 'HIDE SERIES DETAILS ▲' : 'VIEW SERIES DETAILS ▼'}
      </button>
      {open && (
        <div className="mt-4 space-y-5 rounded-xl border border-white/10 bg-black/40 p-4">
          <section aria-label="Matches">
            <p className="mb-2 text-[11px] font-semibold tracking-[0.2em]" style={{ color: hl }}>MATCHES</p>
            <ul className="space-y-3">
              {s.fixtures.map((f) => {
                const d = details?.[String(f.no)];
                const rows: [string, string | undefined][] = [
                  ['Winner', d?.winner ? d.winner.name : undefined],
                  ['Umpire', d?.umpire?.name],
                  ['Man of the Match', d?.mom ? `${d.mom.name}` : undefined],
                  ['Best Batsman', d?.bat?.name],
                  ['Best Bowler', d?.bowl?.name],
                ];
                const any = rows.some(([, v]) => v);
                return (
                  <li key={f.no} className="rounded-lg border border-white/10 p-3 text-sm">
                    <p className="text-bone">
                      <b>Match {f.no}</b>
                      {f.final ? ' · Final' : ''} <span className="text-mist">{f.final ? (f.teams ? f.teams.join(' vs ') : 'teams decided after the league matches') : f.teams!.join(' vs ')}</span>
                    </p>
                    {f.final && onFinal && <FinalTeams boards={boards} current={s.finalTeams ?? null} save={onFinal} hl={hl} />}
                    {!f.final && <p className="text-xs text-smoke">{day(f.date)}{f.stadium ? ` · ${f.stadium}` : ''}</p>}
                    {any ? (
                      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 md:grid-cols-5">
                        {rows.map(([k, v]) => (
                          <div key={k}><dt className={label}>{k.toUpperCase()}</dt><dd className="text-bone">{v ?? '—'}</dd></div>
                        ))}
                      </dl>
                    ) : (
                      <p className="mt-1 text-xs text-smoke">Umpire, winner and awards appear here once the IOCF administrator has entered them.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          <section aria-label="Squads">
            <p className="mb-2 text-[11px] font-semibold tracking-[0.2em]" style={{ color: hl }}>PLAYERS PLAYING IN THIS SERIES</p>
            <div className="grid gap-3 md:grid-cols-2">
              {boards.map((b) => {
                const squad = [...(s.squads?.[b.slug] ?? [])].sort(byName);
                return (
                  <div key={b.slug} className="rounded-lg border border-white/10 p-3">
                    <p className="text-sm font-semibold text-bone">
                      {b.name}{b.host ? ' (host)' : ''} <span className="font-normal text-smoke">· {squad.length ? `${squad.length} players` : 'squad not announced yet'}</span>
                    </p>
                    {squad.length > 0 && (
                      <ol className="mt-2 grid gap-x-4 text-sm text-bone sm:grid-cols-2">
                        {squad.map((p, i) => (
                          <li key={p.key}>
                            <span className="mr-1.5 text-smoke">{i + 1}.</span>
                            {p.name}
                            {p.role === 'captain' && <b className="ml-1.5 text-[10px]" style={{ color: hl }}>(C)</b>}
                            {p.role === 'vice-captain' && <b className="ml-1.5 text-[10px]" style={{ color: hl }}>(VC)</b>}
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
