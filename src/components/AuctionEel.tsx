import { useEffect, useState } from 'react';
import { api, type AuctionTeam } from '../data/commandApi';

const GOLD = '#c9a24b';

/** The public Emirates Elite League 2027 page (hosted by the UAE Board): read only. Shows the teams the UAE Board has filled in. */
export default function AuctionEel() {
  const [teams, setTeams] = useState<AuctionTeam[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    api.auctionEelPublic().then((r) => setTeams(r.teams), () => setFailed(true));
  }, []);
  return (
    <section aria-label="Emirates Elite League 2027" className="gutter pb-20">
      <div className="rounded-2xl border border-white/10 bg-ink-2 p-5">
        <h2 className="mb-1 text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>LEAGUE OVERVIEW</h2>
        <p className="text-sm text-mist">Emirates Elite League 2027 is hosted by the UAE Board.</p>
      </div>
      <div className="mt-6 rounded-2xl border border-white/10 bg-ink-2 p-5">
        <h2 className="mb-3 text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>THE TEAMS{teams ? ` (${teams.length})` : ''}</h2>
        {failed && <p role="alert" className="text-sm text-crimson-2">The teams could not be loaded. Please refresh the page to try again.</p>}
        {!failed && !teams && <p className="text-sm text-smoke" aria-busy="true">Loading…</p>}
        {teams && !teams.length && <p className="text-sm text-mist">The teams will be announced here.</p>}
        {teams && teams.length > 0 && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {teams.map((t) => (
              <li key={t.slot} className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-ink p-4 text-center">
                <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl">{t.logo ? <img src={t.logo} alt={`${t.name} logo`} className="h-full w-full object-contain" /> : <span className="text-[10px] text-smoke">LOGO SOON</span>}</span>
                <span className="font-display text-xl tracking-wide text-bone">{t.name.toUpperCase()}</span>
                <span className="text-xs text-mist">Captain: <b className="text-bone">{t.captain ?? '—'}</b></span>
                <span className="text-xs text-mist">Marquee: <b className="text-bone">{t.marquee ?? '—'}</b></span>
                <span className="text-xs text-mist">Direct signing: <b className="text-bone">{t.directSigning ? `${t.directSigning.name} (${t.directSigning.board})` : '—'}</b></span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
