import { useEffect, useMemo, useState } from 'react';
import type { Board } from '../data/boards';
import type { api } from '../data/commandApi';
import { getTournaments } from '../data/iocfInfo';
import { keyOf, seriesRecords } from '../data/seriesRecords';
import { loadSiteSeries } from '../data/siteSeries';
import { store } from '../data/store';
import { seriesTrophies, tournamentCabinet, type SeriesTrophy } from '../data/trophies.mjs';
import { linkBtn } from './boardKit';
import { Card } from './IocfPlayers';

type SiteResults = Awaited<ReturnType<typeof api.seriesResults>>;
const slugOf = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** How many series trophies show before "Show all". */
const FIRST = 12;

function TrophyIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M7 3h10v2h3a1 1 0 0 1 1 1v1a5 5 0 0 1-4.2 4.93A5 5 0 0 1 13 14.9V17h3v2h1v2H7v-2h1v-2h3v-2.1a5 5 0 0 1-3.8-2.97A5 5 0 0 1 3 7V6a1 1 0 0 1 1-1h3V3Zm-2 4a3 3 0 0 0 2.1 2.85A8 8 0 0 1 7 7H5Zm14 0h-2a8 8 0 0 1-.1 1.85A3 3 0 0 0 19 7Z" />
    </svg>
  );
}

const Tile = ({ name, meta }: { name: string; meta?: string }) => (
  <li className="flex items-start gap-3 rounded-xl border border-[#c9a24b]/25 bg-gradient-to-b from-[#c9a24b]/10 to-transparent p-3">
    <TrophyIcon className="mt-0.5 h-6 w-6 shrink-0 text-[#c9a24b]" />
    <div className="min-w-0">
      <p className="break-words text-sm font-semibold text-bone">{name}</p>
      {meta && <p className="mt-0.5 text-[12px] leading-snug text-mist">{meta}</p>}
    </div>
  </li>
);

/** The shelf: a heading with the count, the trophies, and a gold rail under them. */
function Shelf({ title, count, empty, children }: { title: string; count: number; empty: string; children?: React.ReactNode }) {
  return (
    <div>
      <h3 className="mb-3 flex items-baseline gap-2 text-[10px] font-semibold tracking-[0.22em] text-smoke">
        {title}
        <span className="rounded-full bg-[#c9a24b]/15 px-2 py-0.5 text-[11px] tracking-normal text-[#c9a24b]">{count}</span>
      </h3>
      {count ? (
        <>
          {children}
          <div className="mt-3 h-1 rounded-full bg-gradient-to-r from-transparent via-[#c9a24b]/50 to-transparent" />
        </>
      ) : (
        <p className="text-sm text-smoke">{empty}</p>
      )}
    </div>
  );
}

const seriesMeta = (t: SeriesTrophy) =>
  [t.format, t.against.length ? `vs ${t.against.join(', ')}` : null, t.score ? `won ${t.score}` : null, t.month].filter(Boolean).join(' · ');

/** The board's two trophy cabinets: series won, and major tournaments won. */
export default function TrophyCabinet({ board, className = '' }: { board: Board; className?: string }) {
  const slug = slugOf(board.name);
  const [site, setSite] = useState<SiteResults>({ series: [], meta: {} });
  const [all, setAll] = useState(false);

  useEffect(() => {
    let live = true;
    void loadSiteSeries().then((r) => live && setSite(r));
    return () => {
      live = false;
    };
  }, []);

  const boardNameOf = (s: string) => store.boards.find((b) => slugOf(b.name) === s)?.name ?? s;

  const series = useMemo(
    () =>
      seriesTrophies({
        slug,
        // a format given on the site to an earlier series wins over the sheet's
        records: seriesRecords().completed.map((r) => ({ ...r, format: site.meta[keyOf(r)] ?? r.format })),
        site: [...site.series].reverse(),
        nameOf: boardNameOf,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [slug, site],
  );
  const cabinet = useMemo(() => tournamentCabinet({ boardName: board.name, tournaments: getTournaments() }), [board.name]);

  const shown = all ? series : series.slice(0, FIRST);
  return (
    <Card title="TROPHY CABINET" className={className}>
      <div className="space-y-8">
        <Shelf title="SERIES TROPHIES" count={series.length} empty="No series trophies yet: a trophy is added for every series this board wins.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((t) => (
              <Tile key={t.id} name={t.name} meta={seriesMeta(t)} />
            ))}
          </ul>
          {series.length > FIRST && (
            <button type="button" onClick={() => setAll((v) => !v)} className={`mt-4 ${linkBtn}`}>
              {all ? 'SHOW FEWER' : `SHOW ALL ${series.length} →`}
            </button>
          )}
        </Shelf>

        <Shelf title="MAJOR TOURNAMENT TROPHIES" count={cabinet.trophies.length} empty="No major tournament has been won yet.">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cabinet.trophies.map((t) => (
              <Tile key={t.tournament} name={t.tournament} meta={`Champions · ${t.kind}`} />
            ))}
          </ul>
        </Shelf>

        {cabinet.medals.length > 0 && (
          <div>
            <h3 className="mb-2 text-[10px] font-semibold tracking-[0.22em] text-smoke">MEDALS · RUNNERS-UP AND FAIR PLAY</h3>
            <ul className="flex flex-wrap gap-2">
              {cabinet.medals.map((m) => (
                <li key={`${m.tournament}-${m.result}`} className="rounded-full border border-white/15 px-3 py-1 text-[12px] text-mist">
                  {m.result} · <span className="text-bone">{m.tournament}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
