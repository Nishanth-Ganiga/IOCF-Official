import { useState } from 'react';
import type { Series, SeriesMatchDetails } from '../../data/commandApi';

const day = (iso: string | null | undefined) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' });
const label = 'text-[10px] font-semibold tracking-[0.16em] text-smoke';

/**
 * "View series details" for every board: the series, its matches (teams, stadium, date and, once the administrator has entered them, the
 * winner, umpire, Man of the Match, Best Batsman and Best Bowler) and the squad every board has announced, player by player.
 */
export default function SeriesDetails({ s, details, hl }: { s: Series; details?: SeriesMatchDetails; hl: string }) {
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
                      {f.final ? ' · Final' : ''} <span className="text-mist">{f.final ? 'teams decided after the league matches' : f.teams!.join(' vs ')}</span>
                    </p>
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
