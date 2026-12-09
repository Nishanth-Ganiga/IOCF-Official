import { useCallback, useEffect, useState } from 'react';
import { api, type TodayMatches } from '../../data/commandApi';
import { GOLD, Note, Panel, Tile, btnGhost, cr, errText } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
const shift = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const long = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const TYPE: Record<string, string> = { bilateral: 'Bilateral', trilateral: 'Trilateral', quadrilateral: 'Quadrilateral' };

/** Administrator: Today's Matches. Every match scheduled on the day (today by default, India time), with the details that help on the day. */
export default function AdminToday({ nav, date }: { nav: Nav; date?: string }) {
  const [data, setData] = useState<TodayMatches | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setData(null);
      setData(await api.adminToday(date));
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, [date]);
  useEffect(() => {
    void load();
  }, [load]);

  const shown = data?.date ?? date;
  const isToday = data ? data.date === data.today : !date;
  const total = data ? data.series.length + data.leagues.length : 0;

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← BACK TO ADMIN DASHBOARD</button>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>ADMINISTRATOR</p>
      <h1 className="mt-1 font-display text-4xl tracking-wide text-bone">{isToday ? "TODAY'S MATCHES" : 'MATCHES ON ' + (shown ? short(shown).toUpperCase() : '')}</h1>
      {shown && <p className="mt-1 text-sm text-mist">{long(shown)} (India time)</p>}
      {data && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => nav('today', shift(data.date, -1))} className={btnGhost}>← PREVIOUS DAY</button>
          {!isToday && <button type="button" onClick={() => nav('today')} className={btnGhost}>TODAY</button>}
          <button type="button" onClick={() => nav('today', shift(data.date, 1))} className={btnGhost}>NEXT DAY →</button>
        </div>
      )}
      {error && <div className="mt-4"><Note tone="error">{error}</Note></div>}
      {!data && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading the matches…</p>}
      {data && (
        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <Tile label="Matches" value={total} color={GOLD} />
            <Tile label="Series matches" value={data.series.length} />
            <Tile label="Franchise league matches" value={data.leagues.length} />
          </div>

          <Panel title={`SERIES MATCHES (${data.series.length})`} accent={GOLD}>
            {!data.series.length ? <p className="text-sm text-mist">No confirmed series match is scheduled on this day.</p> : (
              <ul className="space-y-3">
                {data.series.map((m) => (
                  <li key={`${m.seriesId}-${m.no}`} className="rounded-xl border border-white/10 bg-ink p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-display text-2xl tracking-wide text-bone">{m.home.name.toUpperCase()} <span className="text-mist">vs</span> {m.away.name.toUpperCase()}</p>
                      <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.16em] text-mist">{m.format.toUpperCase()}</span>
                    </div>
                    <p className="text-xs text-smoke">{m.series} · match {m.no} of {m.of} · {TYPE[m.type] ?? m.type} series</p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-4">
                      {[
                        ['Host board (series)', m.hostBoard], ['Home team', m.home.name], ['Away team', m.away.name], ['Stadium', m.stadium ?? '—'],
                        ['Format', m.format], ['Bet amount', `${cr(m.bet)} credits`], ['Series dates', m.seriesDates.length ? m.seriesDates.map(short).join(' – ') : '—'], ['Matches a day', String(m.perDay)],
                        ['Squads announced', `${m.home.name}: ${m.home.squad || 'no'} · ${m.away.name}: ${m.away.squad || 'no'}`], ['Umpire', m.umpire ?? 'Not set yet'], ['Winner', m.winner ?? 'Not entered'], ['Series result', m.resultRecorded ? 'Recorded' : 'Not recorded'],
                      ].map(([k, v]) => (
                        <div key={k}><dt className="text-[10px] font-semibold tracking-[0.16em] text-smoke">{k.toUpperCase()}</dt><dd className="text-bone">{v}</dd></div>
                      ))}
                    </dl>
                    <button type="button" onClick={() => nav('series')} className="mt-3 text-xs font-semibold tracking-[0.16em]" style={{ color: GOLD }}>OPEN THE SERIES PAGE (UMPIRE, WINNER, AWARDS) →</button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={`FRANCHISE LEAGUE MATCHES (${data.leagues.length})`} accent={GOLD}>
            {!data.leagues.length ? <p className="text-sm text-mist">No franchise league match is scheduled on this day.</p> : (
              <ul className="space-y-3">
                {data.leagues.map((m) => (
                  <li key={`${m.league}-${m.no}`} className="rounded-xl border border-white/10 bg-ink p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <p className="font-display text-2xl tracking-wide text-bone">{m.teams[0].toUpperCase()} <span className="text-mist">vs</span> {m.teams[1].toUpperCase()}</p>
                      <span className="rounded-full border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.16em] text-mist">T20</span>
                    </div>
                    <p className="text-xs text-smoke">{m.league} · match {m.no} of {m.of}{m.stage ? ` · ${m.stage}` : ''}</p>
                    <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-4">
                      {[['Stadium / country', m.venue ?? '—'], ['League status', m.leagueStatus], ['Umpire', m.umpire ?? 'Not set yet'], ['Winner', m.winner ?? (m.played ? '—' : 'Not played yet')]].map(([k, v]) => (
                        <div key={k}><dt className="text-[10px] font-semibold tracking-[0.16em] text-smoke">{k.toUpperCase()}</dt><dd className="text-bone">{v}</dd></div>
                      ))}
                    </dl>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}
    </div>
  );
}
