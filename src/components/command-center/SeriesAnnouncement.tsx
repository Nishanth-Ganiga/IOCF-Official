import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError, type Series, type SeriesInput, type SeriesOverview } from '../../data/commandApi';
import { BOARD_THEMES, paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import cfg from '../../data/commandCenter/series.json';
import { buildFixtures, dateProblem, stadiumBoards } from '../../data/commandCenter/fixtures.mjs';
import { umpirePickProblems } from '../../data/commandCenter/umpirePicks.mjs';
import SeriesDetails from './SeriesDetailsView';
import { limitsText, squadLimits, squadProblem } from '../../data/commandCenter/squads.mjs';
import SeriesHistory, { ItemCard, NO_EXTRAS, SourceNote, recordItems, type Extras } from './SeriesHistory';
import SeriesPlayerStats from './SeriesPlayerStats';

type Go = (sub?: string) => void;

const TYPES = cfg.types;
const money = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
const ist = (ms: number) => new Date(ms).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' });
const typeLabel = (id: string) => TYPES.find((t) => t.id === id)?.label ?? id;
const formatLabel = (s: Series) => (s.clubFormat ? `Club · ${s.clubFormat}` : s.format);

/** The match dates of a series: its own list, or (for a reply without one) the dates of its scheduled matches. */
const datesOf = (s: Series): string[] => s.dates ?? s.fixtures.filter((f) => !f.final).map((f) => f.date ?? '');
const EMPTY: SeriesInput = { name: '', type: '', opponents: [], matches: 0, stadiums: [], dates: [], bet: 0, format: '', squad: [] };

/** Today's date in India (YYYY-MM-DD): match dates cannot be earlier. */
const todayIst = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const nextDay = (d: string) => new Date(Date.parse(`${d}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
const lastDay = () => new Date(Date.now() + 330 * 60000 + 366 * 86400000).toISOString().slice(0, 10);
const day = (d: string | null) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : 'date to be confirmed');

/**
 * Series Announcement: three tiles — announce a series, accept the series, upcoming series. All rules (the 2-series limit, the
 * 11:59 PM IST deadline, editing until accepted) are enforced by the server; this screen only shows what it allows.
 */
export default function SeriesAnnouncement({ theme, sub, go }: { theme: BoardTheme; sub?: string; go: Go }) {
  const [data, setData] = useState<SeriesOverview | null>(null);
  const [error, setError] = useState('');
  const [extras, setExtras] = useState<Extras>(NO_EXTRAS);
  const load = useCallback(async () => {
    // formats and statistics added by the administrator; if their tables are not set up yet the page simply shows without them
    void Promise.allSettled([api.seriesMeta(), api.seriesStatsList()]).then(([m, s]) => setExtras({ meta: m.status === 'fulfilled' ? m.value.meta : {}, stats: s.status === 'fulfilled' ? s.value : [] }));
    try {
      setData(await api.series(theme.slug));
      setError('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Something went wrong.');
    }
  }, [theme.slug]);
  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  const pal = paletteOf(theme);
  if (error)
    return (
      <p role="alert" className="mt-8 rounded-xl border border-crimson/40 bg-black/70 px-5 py-4 text-sm text-mist">
        {error}{' '}
        <button type="button" onClick={() => void load()} className="font-semibold underline" style={{ color: pal.highlight }}>
          Try again
        </button>
      </p>
    );
  if (!data) return <p className="mt-8 text-sm text-smoke" aria-busy="true">Loading…</p>;

  const page = sub === 'announce' || sub === 'accept' || sub === 'upcoming' || sub === 'history' || sub === 'stats' ? sub : null;
  return (
    <div className="mt-8">
      {page && (
        <button type="button" onClick={() => go()} className="mb-5 text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
          ← BACK TO SERIES ANNOUNCEMENT
        </button>
      )}
      {!page && <Hub theme={theme} data={data} go={go} extras={extras} />}
      {page === 'announce' && <Announce theme={theme} data={data} reload={load} />}
      {page === 'accept' && <Accept theme={theme} data={data} reload={load} />}
      {page === 'upcoming' && <Upcoming theme={theme} data={data} extras={extras} />}
      {page === 'history' && <SeriesHistory theme={theme} data={data} extras={extras} />}
      {page === 'stats' && <SeriesPlayerStats theme={theme} />}
    </div>
  );
}

export function Hub({ theme, data, go, extras = NO_EXTRAS }: { theme: BoardTheme; data: SeriesOverview; go: Go; extras?: Extras }) {
  const pal = paletteOf(theme);
  const tiles = [
    { id: 'announce', title: 'Announce a Series', text: 'Set up a new series and send it to your opponent.', badge: `${data.announced.filter((x) => x.status !== 'declined').length} announced` },
    { id: 'accept', title: 'Accept the Series', text: 'Series other boards have announced to you.', badge: data.invitations.length ? `${data.invitations.length} waiting` : 'none waiting', hot: data.invitations.length > 0 },
    { id: 'upcoming', title: 'Upcoming Series', text: 'Every confirmed series across the federation.', badge: `${data.upcoming.length + recordItems('upcoming', data, extras.meta).length} upcoming` },
    { id: 'history', title: 'Series History', text: 'Every completed series: winners, results and bets.', badge: `${(data.completed ?? []).length + recordItems('completed', data, extras.meta).length} completed` },
    { id: 'stats', title: 'Player Stats', text: 'Every player\'s totals from the series statistics.', badge: `${extras.stats.length} series counted` },
  ];
  return (
    <>
      <p className="mb-4 text-xs tracking-[0.12em] text-mist">
        SERIES RUNNING OR UPCOMING: <span className="font-semibold text-bone">{data.active}</span> · UP TO {data.limit} CAN BE ON AT THE SAME TIME
      </p>
      <p className="mb-4 max-w-3xl text-sm leading-relaxed text-mist">
        <b className="text-bone">How it works:</b> use <b>Announce a Series</b> to propose a series to another board; the opponent confirms it under <b>Accept the Series</b> before 11:59 PM IST the same day; confirmed series are listed in <b>Upcoming Series</b>. Open each tile for step-by-step instructions.
      </p>
      <SourceNote hl={pal.highlight} />
      <ul className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {tiles.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => go(t.id)} className="group block h-full w-full rounded-2xl border bg-black/55 p-5 text-left backdrop-blur-sm transition hover:-translate-y-0.5" style={{ borderColor: `${pal.highlight}66` }}>
              <span className="rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em]" style={{ borderColor: t.hot ? pal.highlight : 'rgba(255,255,255,0.2)', color: t.hot ? pal.highlight : '#b4b3bb' }}>
                {t.badge.toUpperCase()}
              </span>
              <span className="mt-4 block font-display text-2xl tracking-wide text-bone">{t.title.toUpperCase()}</span>
              <span className="mt-1.5 block text-sm leading-relaxed text-mist">{t.text}</span>
              <span className="mt-4 block text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>
                OPEN →
              </span>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ---------- shared bits ---------- */

const card = 'rounded-2xl border border-white/10 bg-black/60 p-5 backdrop-blur-sm';
const field = 'mt-1.5 w-full rounded-lg border border-white/15 bg-ink px-3 py-2.5 text-sm text-bone outline-none placeholder:text-smoke focus:border-[var(--hl)]';

function Heading({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-3xl tracking-wide text-bone">{children}</h2>;
}

export function Facts({ s, you, full }: { s: Series; you: string; full?: boolean }) {
  const rows: [string, string][] = [
    ['Type', typeLabel(s.type)],
    ['Hosted by', s.host.name],
    [s.opponents.length > 1 ? 'Opponents' : 'Opponent', s.opponents.map((o) => (s.status !== 'accepted' && s.opponents.length > 1 ? `${o.name}${o.accepted ? ' ✓' : ''}` : o.name)).join(', ')],
    ['Matches', String(s.matches)],
    ...(s.perDay === 2 ? ([['Matches per day', '2 (a pair of matches each day)']] as [string, string][]) : []),
    ...Object.entries(s.squads ?? {}).map(([slug, list]): [string, string] => [`Squad · ${slug === s.host.slug ? s.host.name : (s.opponents.find((o) => o.slug === slug)?.name ?? slug)}`, `${list.length} players: ${[...list].sort((x, y) => x.name.localeCompare(y.name, 'en', { sensitivity: 'base' })).map((p) => p.name + (p.role === 'captain' ? ' (C)' : p.role === 'vice-captain' ? ' (VC)' : '')).join(', ')}`]),
    ['Bet amount', money(s.bet)],
    ['Format', formatLabel(s)],
    ...(s.result ? ([['Result', `${s.result.winner ? `${s.result.winner.name} won the series` : 'Series drawn'}${s.result.note ? ` · ${s.result.note}` : ''}`]] as [string, string][]) : []),
    ...(full ? ([['Announced', ist(s.createdAt)]] as [string, string][]) : []),
    ...(s.status === 'pending' || full ? ([['Deadline', `11:59 PM IST, ${ist(s.deadlineAt)}`]] as [string, string][]) : []),
  ];
  return (
    <dl className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-[auto_1fr]" aria-label={`Details of ${s.name} (${you})`}>
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-[11px] font-semibold tracking-[0.18em] text-smoke">{k.toUpperCase()}</dt>
          <dd className="text-bone">{v}</dd>
        </div>
      ))}
      {(
        <div className="contents">
          <dt className="text-[11px] font-semibold tracking-[0.18em] text-smoke">{s.type === 'bilateral' && s.matches === 1 ? 'MATCH' : 'SCHEDULE'}</dt>
          <dd>
            <ol className="space-y-1 text-bone">
              {s.fixtures.map((f) => (
                <li key={f.no}>
                  <span className="text-mist">Match {f.no}:</span> {f.final ? <span className="font-semibold">Final <span className="font-normal text-mist">· teams decided after the league matches</span></span> : <>{f.teams!.join(' vs ')} <span className="text-mist">· {f.stadium} · {day(f.date)}</span></>}
                </li>
              ))}
            </ol>
          </dd>
        </div>
      )}
    </dl>
  );
}

function Empty({ text }: { text: string }) {
  return <p className={`${card} mt-6 text-center text-sm text-mist`}>{text}</p>;
}

/* ---------- instructions shown to chairmen ---------- */

function Guide({ title, hl, steps, rules }: { title: string; hl: string; steps: ReactNode[]; rules: ReactNode[] }) {
  return (
    <details open className={`${card} mt-5`}>
      <summary className="cursor-pointer text-xs font-semibold tracking-[0.2em]" style={{ color: hl }}>
        {title.toUpperCase()}
      </summary>
      <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-bone/90 marker:font-semibold">
        {steps.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ol>
      <p className="mt-5 text-[11px] font-semibold tracking-[0.2em] text-mist">GOOD TO KNOW</p>
      <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-mist">
        {rules.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </details>
  );
}

/* ---------- upcoming ---------- */

export function Upcoming({ theme, data, extras = NO_EXTRAS }: { theme: BoardTheme; data: SeriesOverview; extras?: Extras }) {
  const pal = paletteOf(theme);
  const records = recordItems('upcoming', data, extras.meta);
  return (
    <div style={{ ['--hl' as string]: pal.highlight }}>
      <Heading>UPCOMING SERIES</Heading>
      <p className="mt-1 text-sm text-mist">Series that have been announced and accepted, across all boards.</p>
      <SourceNote hl={pal.highlight} />
      {!data.upcoming.length ? (
        <Empty text={records.length ? 'No series have been announced on the site yet.' : 'No upcoming series yet.'} />
      ) : (
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {data.upcoming.map((s) => (
            <li key={s.id} className={card}>
              <p className="font-display text-2xl tracking-wide text-bone">{s.name.toUpperCase()}</p>
              <p className="text-xs font-semibold tracking-[0.18em]" style={{ color: pal.highlight }}>
                {[s.host.name, ...s.opponents.map((o) => o.name)].join(' vs ').toUpperCase()}
              </p>
              <Facts s={s} you="upcoming" />
              <SeriesDetails s={s} details={data.matchDetails?.[s.id]} hl={pal.highlight} onFinal={s.host.slug === theme.slug && s.status === 'accepted' && s.type !== 'bilateral' ? (t) => api.seriesFinalSet(theme.slug, s.id, t) : undefined} />
            </li>
          ))}
        </ul>
      )}
      {records.length > 0 && (
        <>
          <h3 className="mt-10 text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>
            FROM THE IOCF RECORDS · ANNOUNCED MANUALLY
          </h3>
          <ul className="mt-3 grid gap-4 lg:grid-cols-2">
            {records.map((it) => (
              <ItemCard key={it.key} it={it} hl={pal.highlight} slug={theme.slug} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/* ---------- accept ---------- */

export function Accept({ theme, data, reload }: { theme: BoardTheme; data: SeriesOverview; reload: () => Promise<void> }) {
  const pal = paletteOf(theme);
  const [busy, setBusy] = useState('');
  const [declining, setDeclining] = useState('');
  const [squads, setSquads] = useState<Record<string, { keys: string[]; captain?: string; vice?: string }>>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const decline = async (s: Series) => {
    setBusy(s.id);
    setMsg(null);
    try {
      await api.declineSeries(theme.slug, s.id);
      setDeclining('');
      await reload();
      setMsg({ ok: true, text: `You declined “${s.name}”. ${s.host.name} has been told.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Something went wrong.' });
      await reload();
    }
    setBusy('');
  };
  const accept = async (s: Series) => {
    setBusy(s.id);
    setMsg(null);
    try {
      await api.acceptSeries(theme.slug, s.id, squads[s.id]?.keys ?? [], squads[s.id]?.captain, squads[s.id]?.vice);
      await reload();
      setMsg({ ok: true, text: `You accepted “${s.name}”. It is now confirmed.` });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Something went wrong.' });
      await reload();
    }
    setBusy('');
  };
  return (
    <div style={{ ['--hl' as string]: pal.highlight }}>
      <Heading>ACCEPT THE SERIES</Heading>
      <p className="mt-1 text-sm text-mist">Series other boards have announced to {theme.name}. Each must be accepted before 11:59 PM IST on the day it was announced, or it is declined.</p>
      <p role="status" aria-live="polite" className={`mt-3 min-h-[1.2rem] text-sm ${msg ? (msg.ok ? 'text-[#6fcf8e]' : 'text-crimson-2') : ''}`}>
        {msg?.text}
      </p>
      <Guide
        hl={pal.highlight}
        title="How to accept a series"
        steps={[
          <>Series that other boards have announced to <b>{theme.name}</b> are listed below. The Series Announcement page shows how many are waiting.</>,
          <>Read every detail: the type, the opponents, the number of matches, the schedule with each match’s stadium and date, the <b>bet amount</b> and the <b>format</b>.</>,
          <>Announce <b>your squad</b>: choose your players one by one from your registered players. The squad size depends on the format (Club 4–5 overs 7 to 8 players, Club 6–8 overs 9 to 10, T10 11 to 12, T20 13 to 15, ODI 15 to 18, Test and L4I 15 to 20). <b>Accept the Series</b> stays disabled until the squad is complete.</>,
          <>If you agree, press <b>Accept the Series</b>. The series is then confirmed and appears in Upcoming Series for all boards.</>,
          <>If you do not want it, press <b>Decline</b>. The hosting board is told straight away and can announce again. If you do nothing, it is declined automatically at the deadline.</>,
        ]}
        rules={[
          <>You must accept before <b>11:59 PM IST on the day the series was announced</b>. After that it can no longer be accepted.</>,
          <>Once you accept, the hosting board can no longer edit the series, and you can no longer decline it. Check the details first — accepting is final.</>,
          <>Declining a trilateral or quadrilateral series cancels it for everyone.</>,
          <>A board can be in at most <b>{data.limit} series at the same time</b> (you have {data.active} running or upcoming). You can accept a new series if fewer than {data.limit} of your series are on during its dates — so on the <b>last day</b> of a current series you can already accept one that <b>starts the next day or later</b>.</>,
          <>In a trilateral or quadrilateral series it is confirmed only when every invited board has accepted.</>,
        ]}
      />

      {!data.invitations.length ? (
        <Empty text="No series are waiting for your acceptance." />
      ) : (
        <ul className="mt-4 grid gap-4 lg:grid-cols-2">
          {data.invitations.map((s) => (
            <li key={s.id} className={card}>
              <p className="font-display text-2xl tracking-wide text-bone">{s.name.toUpperCase()}</p>
              <p className="text-xs font-semibold tracking-[0.18em]" style={{ color: pal.highlight }}>
                ANNOUNCED BY {s.host.name.toUpperCase()}
              </p>
              <Facts s={s} you="invitation" />
              <SeriesDetails s={s} details={data.matchDetails?.[s.id]} hl={pal.highlight} onFinal={s.host.slug === theme.slug && s.status === 'accepted' && s.type !== 'bilateral' ? (t) => api.seriesFinalSet(theme.slug, s.id, t) : undefined} />
              {data.canAct && declining !== s.id && <SquadPicker hl={pal.highlight} roster={data.roster} busy={busyOn(data.busy, s.dates ?? [], s.fixtures.filter((f) => !f.final).length)} value={squads[s.id]?.keys ?? []} captain={squads[s.id]?.captain} vice={squads[s.id]?.vice} onChange={(keys, captain, vice) => setSquads({ ...squads, [s.id]: { keys, captain, vice } })} format={s.format} clubFormat={s.clubFormat ? cfg.clubFormats.find((c) => c.label === s.clubFormat)?.id : undefined} label={`SQUAD ANNOUNCEMENT · ${theme.name.toUpperCase()}`} />}
              {data.canAct && (
                declining === s.id ? (
                  <div role="alertdialog" aria-label={`Decline ${s.name}`} className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-crimson/50 px-4 py-3">
                    <span className="text-sm text-bone">Decline “{s.name}”? {s.host.name} will see that you declined.</span>
                    <button type="button" onClick={() => void decline(s)} disabled={busy === s.id} className="rounded-lg bg-crimson px-4 py-2 text-xs font-bold tracking-[0.18em] text-white transition hover:brightness-110 disabled:opacity-50">
                      {busy === s.id ? 'DECLINING…' : 'YES, DECLINE'}
                    </button>
                    <button type="button" onClick={() => setDeclining('')} className="text-xs font-semibold tracking-[0.18em] text-mist hover:text-bone">
                      CANCEL
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => void accept(s)} disabled={busy === s.id || Boolean(squadProblem(squads[s.id]?.keys ?? [], data.roster, squadLimits(s.format, s.clubFormat ? cfg.clubFormats.find((c) => c.label === s.clubFormat)?.id : undefined)))} className="rounded-lg px-6 py-2.5 text-xs font-bold tracking-[0.2em] text-ink transition hover:brightness-110 disabled:opacity-50" style={{ background: pal.highlight }}>
                      {busy === s.id ? 'ACCEPTING…' : 'ACCEPT THE SERIES'}
                    </button>
                    <button type="button" onClick={() => setDeclining(s.id)} className="rounded-lg border border-white/25 px-5 py-2.5 text-xs font-bold tracking-[0.2em] text-mist transition hover:border-crimson/60 hover:text-crimson-2">
                      DECLINE
                    </button>
                  </div>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- announce / edit ---------- */

/** The busy players whose other series is on at the same time as `dates` (the dates of the series being announced): the others are free. With no dates yet, everyone busy counts. */
export function busyOn<B extends { from: string | null; to: string | null }>(busy: B[], dates: (string | undefined)[], expected?: number): B[] {
  const d = dates.filter(Boolean).sort() as string[];
  // until every match date is chosen the series' real dates are not known, so nobody who is busy in another series is offered (never shown and then refused)
  if (!d.length || (expected !== undefined && d.length < expected)) return busy;
  return busy.filter((b) => !b.from || !b.to || (b.from <= d[d.length - 1] && b.to >= d[0]));
}

/** Squad Announcement: the board names its squad one player at a time from its registered players; the size depends on the format. */
export function SquadPicker({ hl, roster, busy = [], value, captain, vice, onChange, format, clubFormat, label = 'SQUAD ANNOUNCEMENT' }: { hl: string; roster: { key: string; name: string }[]; /** Players already in another series squad: not offered. */ busy?: { key: string; seriesName: string }[]; value: string[]; /** Optional leaders (keys of squad players). */ captain?: string; vice?: string; onChange: (keys: string[], captain?: string, vice?: string) => void; format?: string; clubFormat?: string; label?: string }) {
  const limits = squadLimits(format, clubFormat);
  const problem = squadProblem(value, roster, limits);
  const byKey = new Map(roster.map((p) => [p.key, p.name]));
  const taken = new Map(busy.map((b) => [b.key, b.seriesName]));
  const left = roster.filter((p) => !value.includes(p.key) && !taken.has(p.key)).sort((a, b) => a.name.localeCompare(b.name));
  const away = roster.filter((p) => taken.has(p.key) && !value.includes(p.key));
  const full = limits !== null && value.length >= limits.max;
  return (
    <fieldset className="mt-6 rounded-2xl border border-white/10 p-4" style={{ ['--hl' as string]: hl }}>
      <legend className="px-2 text-[11px] font-semibold tracking-[0.2em] text-mist">{label}</legend>
      <p className="text-xs text-mist">
        {limits ? (
          <>
            {format === 'Club' ? `Club · ${cfg.clubFormats.find((c) => c.id === clubFormat)?.label}` : format} squad: <b className="text-bone">{limitsText(limits)}</b>. Choose the players one by one from your registered players.
          </>
        ) : (
          'Choose the format (and the club format for a Club series) first: the squad size depends on it.'
        )}
      </p>
      <p className="mt-2 text-sm" style={{ color: problem ? '#e9b44c' : '#6fcf8e' }}>
        {limits ? `${value.length} of ${limits.min}–${limits.max} players${problem ? ` · ${problem}` : ' · squad complete ✓'}` : ''}
      </p>
      {value.length > 0 && <p className="mt-2 text-xs text-smoke">Press <b>C</b> beside a player to make him captain and <b>VC</b> for vice-captain (optional). Captain: <b className="text-bone">{captain ? byKey.get(captain) : 'not chosen'}</b> · Vice-captain: <b className="text-bone">{vice ? byKey.get(vice) : 'not chosen'}</b></p>}
      {value.length > 0 && (
        <ol className="mt-3 grid gap-2 sm:grid-cols-2">
          {[...value].sort((x, y) => (byKey.get(x) ?? x).localeCompare(byKey.get(y) ?? y, 'en', { sensitivity: 'base' })).map((k, i) => (
            <li key={k} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-bone">
              <span>
                <span className="mr-2 text-smoke">{i + 1}.</span>
                {byKey.get(k) ?? k}
              </span>
              <span className="flex items-center gap-1.5">
                <button type="button" onClick={() => onChange(value, captain === k ? undefined : k, vice === k ? undefined : vice)} aria-pressed={captain === k} aria-label={`Make ${byKey.get(k) ?? k} captain`} title="Captain" className="rounded border px-1.5 py-0.5 text-[10px] font-bold" style={captain === k ? { background: hl, color: '#0b0b0f', borderColor: hl } : { borderColor: 'rgba(255,255,255,0.25)', color: '#a8a8b3' }}>C</button>
                <button type="button" onClick={() => onChange(value, captain === k ? undefined : captain, vice === k ? undefined : k)} aria-pressed={vice === k} aria-label={`Make ${byKey.get(k) ?? k} vice-captain`} title="Vice-captain" className="rounded border px-1.5 py-0.5 text-[10px] font-bold" style={vice === k ? { background: hl, color: '#0b0b0f', borderColor: hl } : { borderColor: 'rgba(255,255,255,0.25)', color: '#a8a8b3' }}>VC</button>
              <button type="button" onClick={() => onChange(value.filter((x) => x !== k), captain === k ? undefined : captain, vice === k ? undefined : vice)} aria-label={`Remove ${byKey.get(k) ?? k} from the squad`} className="text-xs font-semibold text-mist hover:text-crimson-2">
                ✕
              </button>
              </span>
            </li>
          ))}
        </ol>
      )}
      {limits && value.length + left.length < limits.min && <p className="mt-2 text-xs text-[#e9b44c]">Only {value.length + left.length} of your players are free for this series: the others are in the squad of another series on the same dates, and this format needs {limits.min}.</p>}
      {away.length > 0 && <p className="mt-2 text-xs text-smoke">{away.length} player{away.length === 1 ? ' is' : 's are'} in the squad of another series on the same dates and cannot be added here (choose the date of every match first; players of a series on other days are free): {away.map((p) => `${p.name} (${taken.get(p.key)})`).join(', ')}.</p>}
      <label className="mt-3 block max-w-md">
        <span className="text-[11px] font-semibold tracking-[0.16em] text-smoke">ADD A PLAYER</span>
        <select
          value=""
          disabled={!limits || full || !left.length}
          onChange={(e) => e.target.value && onChange([...value, e.target.value], captain, vice)}
          className={field}
          aria-label="Add a player to the squad"
        >
          <option value="">{!limits ? 'Choose the format first' : full ? 'The squad is full' : left.length ? 'Choose a player…' : 'No more registered players'}</option>
          {left.map((p) => (
            <option key={p.key} value={p.key}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
    </fieldset>
  );
}

function Pills<T extends string | number>({ label, value, options, onPick, show, hl }: { label: string; value: T | undefined; options: T[]; onPick: (v: T) => void; show?: (v: T) => string; hl: string }) {
return (
  <fieldset className="mt-5">
    <legend className="text-[11px] font-semibold tracking-[0.2em] text-mist">{label}</legend>
    <div className="mt-2 flex flex-wrap gap-2">
      {options.map((o) => (
        <button key={String(o)} type="button" aria-pressed={value === o} onClick={() => onPick(o)} className="rounded-full border px-4 py-2 text-sm font-semibold transition" style={value === o ? { borderColor: hl, background: `${hl}22`, color: hl } : { borderColor: 'rgba(255,255,255,0.15)', color: '#d9d8de' }}>
          {show ? show(o) : String(o)}
        </button>
      ))}
    </div>
  </fieldset>
);
}


export function Announce({ theme, data, reload }: { theme: BoardTheme; data: SeriesOverview; reload: () => Promise<void> }) {
  const pal = paletteOf(theme);
  const [form, setForm] = useState<SeriesInput>(EMPTY);
  const [editing, setEditing] = useState<Series | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const need = TYPES.find((t) => t.id === form.type)?.opponents ?? 0;
  const others = BOARD_THEMES.filter((b) => b.slug !== theme.slug).sort((a, b) => a.name.localeCompare(b.name));
  const set = (patch: Partial<SeriesInput>) => setForm((f) => ({ ...f, ...patch }));

  const matchOptions = TYPES.find((t) => t.id === form.type)?.matchOptions ?? [];
  // the match list: every opponent must be chosen first, because the teams in each match depend on them
  const teamsReady = need > 0 && form.opponents.length === need && form.opponents.every(Boolean);
  const nameOf = (slug: string) => BOARD_THEMES.find((b) => b.slug === slug)?.name ?? slug;
  const schedule = teamsReady && form.matches > 0 ? buildFixtures(form.type, [theme.slug, ...form.opponents], form.matches) : [];
  const scheduled = schedule.filter((f) => !f.final);
  const stadiumsFor = (f: (typeof schedule)[number]) => [...new Set(stadiumBoards(form.type, f, theme.slug).flatMap((b) => data.allStadiums[b] ?? []))];

  const perDay = form.type === 'quadrilateral' && form.perDay === 2 ? 2 : 1;
  const pickPerDay = (n: number) => set({ perDay: n, stadiums: form.stadiums, dates: scheduled.map((_, i) => (n === 2 ? (form.dates[i - (i % 2)] ?? '') : i % 2 === 1 ? '' : (form.dates[i] ?? ''))) });
  const pickType = (id: string) => {
    const t = TYPES.find((x) => x.id === id)!;
    set({ perDay: id === 'quadrilateral' ? form.perDay : 1, type: id, opponents: Array.from({ length: t.opponents }, (_, i) => form.opponents[i] ?? ''), matches: t.matchOptions.includes(form.matches) ? form.matches : 0, stadiums: [], dates: form.dates });
  };
  const pickOpponent = (i: number, slug: string) => set({ opponents: form.opponents.map((x, j) => (j === i ? slug : x)), stadiums: [] });
  const pickMatches = (n: number) => set({ matches: n });
  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
  };
  const startEdit = (s: Series) => {
    setEditing(s);
    setMsg(null);
    setForm({ umpirePicks: s.umpirePicks ?? [], squad: (s.squads?.[s.host.slug] ?? []).map((p) => p.key), captain: s.squads?.[s.host.slug]?.find((p) => p.role === 'captain')?.key, viceCaptain: s.squads?.[s.host.slug]?.find((p) => p.role === 'vice-captain')?.key, perDay: s.perDay ?? 1, name: s.name, type: s.type, opponents: s.opponents.map((o) => o.slug), matches: s.matches, stadiums: s.stadiums, dates: datesOf(s), bet: s.bet, format: s.format, clubFormat: cfg.clubFormats.find((c) => c.label === s.clubFormat)?.id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const startAgain = (s: Series) => {
    setEditing(null);
    setMsg(null);
    setForm({ squad: (s.squads?.[s.host.slug] ?? []).map((p) => p.key), captain: s.squads?.[s.host.slug]?.find((p) => p.role === 'captain')?.key, viceCaptain: s.squads?.[s.host.slug]?.find((p) => p.role === 'vice-captain')?.key, perDay: s.perDay ?? 1, name: s.name, type: s.type, opponents: s.opponents.map((o) => o.slug), matches: s.matches, stadiums: s.stadiums, dates: [], bet: s.bet, format: s.format, clubFormat: cfg.clubFormats.find((c) => c.label === s.clubFormat)?.id });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const send = async () => {
    setBusy(true);
    setMsg(null);
    const body: SeriesInput = { ...form, perDay, stadiums: scheduled.map((_, i) => form.stadiums[i] ?? ''), dates: scheduled.map((_, i) => form.dates[i] ?? ''), ...(form.format === 'Club' ? {} : { clubFormat: undefined }) };
    try {
      if (editing) await api.editSeries(theme.slug, editing.id, body);
      else await api.announceSeries(theme.slug, body);
      await reload();
      setMsg({ ok: true, text: editing ? 'Changes saved. The opponent now sees the updated series.' : 'Series sent. It is now waiting for your opponent to accept it.' });
      reset();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Something went wrong.' });
      if (e instanceof ApiError && (e.code === 'locked' || e.code === 'expired')) {
        reset();
        await reload();
      }
    }
    setBusy(false);
  };

  // everything still needed before Send can be pressed (shown under the button, so it is never a mystery why it is disabled)
  const dates = scheduled.map((_, i) => form.dates[i] ?? '');
  const squadIssue = squadProblem(form.squad ?? [], data.roster, squadLimits(form.format, form.clubFormat));
  // players in the squad of another series that is on at the same time as this one (a series on other days does not block them)
  const announceBusy = busyOn(data.busy.filter((b) => b.seriesId !== editing?.id), scheduled.map((_, i) => form.dates[i]), scheduled.length);
  const busyInSquad = announceBusy.filter((b) => (form.squad ?? []).includes(b.key));
  // IOCF 2.0: the umpire for every match (shown only when the administrator has switched it on)
  const pickCfg = data.umpirePicks;
  const pickProblems = pickCfg && teamsReady && form.matches > 0
    ? umpirePickProblems({ picks: form.umpirePicks ?? [], dates, matches: form.matches, playing: [theme.slug, ...form.opponents], used: pickCfg.used.filter((u) => u.seriesId !== editing?.id), umpires: pickCfg.umpires })
    : [];
  const missing = [
    form.name.trim().length < 3 && 'Enter the name of the series (at least 3 characters).',
    !form.type && 'Choose the series type.',
    form.type && !(form.opponents.length === need && form.opponents.every(Boolean)) && `Choose ${need === 1 ? 'the opponent board' : 'all the opponent boards'}.`,
    form.type && new Set(form.opponents).size !== need && form.opponents.every(Boolean) && 'Each opponent board can only be chosen once.',
    form.type && !(form.matches > 0) && 'Choose the number of matches.',
    teamsReady && form.matches > 0 && scheduled.some((_, i) => !form.stadiums[i]) && 'Choose the stadium of every match.',
    teamsReady && form.matches > 0 && scheduled.some((_, i) => !form.dates[i]) && 'Choose the date of every match.',
    teamsReady && form.matches > 0 && scheduled.every((_, i) => form.dates[i]) && scheduled.some((_, i) => form.dates[i] <= todayIst()) && 'Every match date must be after today.',
    teamsReady && form.matches > 0 && scheduled.every((_, i) => form.dates[i]) && dateProblem(scheduled, dates, perDay),
    !(form.bet > 0) && 'Choose the bet amount.',
    !form.format && 'Choose the format.',
    form.format === 'Club' && !form.clubFormat && 'Choose the club format.',
    form.format && (form.format !== 'Club' || form.clubFormat) && squadIssue && `Squad announcement: ${squadIssue}`,
    pickProblems.some((x) => x.missing) && 'Choose an umpire for every match.',
    pickProblems.some((x) => !x.missing) && "This umpire can't host any matches in this series.",
    busyInSquad.length > 0 && `Remove ${busyInSquad.map((b) => data.roster.find((p) => p.key === b.key)?.name ?? b.key).join(', ')} from the squad: already in another series squad on the same dates.`,
  ].filter(Boolean) as string[];
  const ready = missing.length === 0;

  return (
    <div style={{ ['--hl' as string]: pal.highlight }}>
      <Heading>ANNOUNCE A SERIES</Heading>
      <p className="mt-1 text-sm text-mist">
        You have {data.active} series running or upcoming; up to {data.limit} can be on at the same time. Once sent, the series waits in your opponent’s Accept tile until 11:59 PM IST today; if it is not accepted by then it is declined. You can edit it until it is accepted.
      </p>
      <p role="status" aria-live="polite" className={`mt-3 min-h-[1.2rem] text-sm ${msg ? (msg.ok ? 'text-[#6fcf8e]' : 'text-crimson-2') : ''}`}>
        {msg?.text}
      </p>

      <Guide
        hl={pal.highlight}
        title="How to announce a series"
        steps={[
          <><b>Name of the series</b> — type the name everyone will know it by, for example “Spring Cup”.</>,
          <><b>Series type</b> — choose Bilateral (you and one opponent), Trilateral (you and two opponents) or Quadrilateral (you and three opponents).</>,
          <><b>Opponent board(s)</b> — pick them from the list of the other 25 boards. A board can only be chosen once.</>,
          <><b>Number of matches</b> — Bilateral: 1, 3, 5 or 7. Trilateral: 4 or 7. Quadrilateral: 7 or 13.</>,
          <><b>Stadium and date for each match</b> — in a bilateral series choose your home stadium and the date for each match. In a trilateral or quadrilateral series the form lists every match (“Match 1: Team vs Team”); choose a stadium and a date for each one; the stadium is always one of your own (the hosting board’s) stadiums. A series cannot start on the day you announce it, so the first match must be on a later date. Each match needs its own date: two matches of the same series cannot be on the same day, and each match must be after the one before it. Dates cannot be more than a year away. The <b>last match is the final</b>: its teams are only known after the league matches, so it is not scheduled, so it has no stadium or date.</>,
          <><b>Matches per day</b> (quadrilateral only) — choose <b>1 game per day</b> (every match has its own date) or <b>2 games per day</b> (matches 1 and 2 share a date, then 3 and 4, and so on; the two matches of a day are always between four different teams, so no team plays twice on one day).</>,
          <><b>Bet amount</b> — choose one of ₹1,000 · 2,000 · 3,000 · 4,000 · 5,000 · 10,000 · 20,000 · 50,000.</>,
          <><b>Format</b> — Club, T10, T20, TEST, ODI or L4I. If you choose <b>Club</b>, also choose the club format: 4 overs 4 wickets up to 9 overs 9 wickets.</>,
          <><b>Squad announcement</b> — choose your squad one player at a time from your registered players. The size depends on the format: Club 4 or 5 overs 7 to 8 players, Club 6, 7 or 8 overs 9 to 10, T10 11 to 12, T20 13 to 15, ODI 15 to 18, Test and L4I 15 to 20. <b>Send</b> stays disabled until the squad is complete.</>,
          <>Press <b>Send</b>. The series goes straight to your opponent’s “Accept the Series” tile.</>,
        ]}
        rules={[
          <>Your opponent must accept before <b>11:59 PM IST on the day you announce</b>. If it is not accepted by then, the series is declined and disappears — nothing stays visible, and you can announce it again.</>,
          <>You can <b>edit</b> a series (button under “Your announced series”) until an opponent accepts it. Once accepted it is locked and cannot be changed. Editing does not extend the deadline.</>,
          <>A board can be in at most <b>{data.limit} series at the same time</b>. You have {data.active} running or upcoming. A new series is refused only if {data.limit} of your series (or of your opponent’s) are on during its dates, so you can announce one on the last day of a current series if it starts the next day or later. An opponent that already has {data.limit} series on those dates cannot be invited.</>,
          <>In a trilateral or quadrilateral series every opponent must accept before the series is confirmed.</>,
          <>Confirmed series appear in <b>Upcoming Series</b> for every board.</>,
        ]}
      />

      {!data.canAct ? (
        <Empty text="Only the board’s chairman can announce a series." />
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && !busy) void send();
          }}
          className={`${card} mt-4`}
          noValidate
        >
          {!data.stadiums.length && <p className="mb-3 text-sm text-crimson-2">No stadium is registered for your board yet. A series cannot be announced until one is added: only the hosting board’s own stadiums can be chosen.</p>}
          {editing && <p className="mb-3 text-xs font-semibold tracking-[0.2em]" style={{ color: pal.highlight }}>EDITING “{editing.name.toUpperCase()}”</p>}
          <label className="block text-[11px] font-semibold tracking-[0.2em] text-mist">
            NAME OF THE SERIES
            <input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={60} placeholder="e.g. Spring Cup" className={field} />
          </label>

          <Pills hl={pal.highlight} label="SERIES TYPE" value={form.type || undefined} options={TYPES.map((t) => t.id)} onPick={pickType} show={typeLabel} />

          {need > 0 && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {form.opponents.map((o, i) => (
                <label key={i} className="block text-[11px] font-semibold tracking-[0.2em] text-mist">
                  {need === 1 ? 'OPPONENT BOARD' : `OPPONENT BOARD ${i + 1}`}
                  <select value={o} onChange={(e) => pickOpponent(i, e.target.value)} className={field}>
                    <option value="">Select a board</option>
                    {others.map((b) => (
                      <option key={b.slug} value={b.slug} disabled={form.opponents.some((x, j) => j !== i && x === b.slug)}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          )}

          {form.type && <Pills hl={pal.highlight} label="HOW MANY MATCHES IN THE SERIES?" value={form.matches || undefined} options={matchOptions} onPick={pickMatches} />}
          {form.type === 'quadrilateral' && form.matches > 0 && (
            <Pills hl={pal.highlight} label="MATCHES PER DAY" value={perDay} options={[1, 2]} onPick={pickPerDay} show={(n) => (n === 1 ? '1 game per day' : '2 games per day')} />
          )}
          {form.type === 'quadrilateral' && perDay === 2 && <p className="mt-2 text-xs text-smoke">Two games a day: matches 1 and 2 are on the same day, then 3 and 4, and so on. The two matches of a day are always between four different teams, so no team plays twice on one day.</p>}
          {form.type && form.type !== 'bilateral' && <p className="mt-2 text-xs text-smoke">The last match is the final. Its teams are only known after the league matches, so it does not need a stadium or a schedule.</p>}

          {form.matches > 0 && !teamsReady && <p className="mt-5 text-sm text-mist">Choose {need === 1 ? 'the opponent board' : 'all the opponent boards'} to prepare the match schedule.</p>}
          {form.matches > 0 && teamsReady && (
            <div className="mt-5">
              <p className="text-[11px] font-semibold tracking-[0.2em] text-mist">{form.type === 'bilateral' ? (form.matches === 1 ? 'MATCH · HOME STADIUM AND DATE' : 'MATCHES · HOME STADIUM AND DATE FOR EACH') : 'MATCH SCHEDULE · STADIUM AND DATE FOR EACH MATCH'}</p>
              <ol className="mt-2 space-y-3">
                {schedule.map((f) => (
                  <li key={f.no} className="grid items-center gap-2 lg:grid-cols-[minmax(0,17rem)_1fr_11rem]">
                    <span className="text-sm text-bone">
                      <span className="text-mist">Match {f.no}:</span> {f.final ? <strong>Final</strong> : f.teams!.map(nameOf).join(' vs ')}
                    </span>
                    {f.final ? (
                      <span className="text-xs text-smoke lg:col-span-2">Teams decided after the league matches — no stadium or date needed.</span>
                    ) : (
                      <>
                        <label className="block">
                          <span className="sr-only">Stadium for match {f.no}</span>
                          <select value={form.stadiums[f.no - 1] ?? ''} onChange={(e) => set({ stadiums: scheduled.map((_, i) => (i === f.no - 1 ? e.target.value : (form.stadiums[i] ?? ''))) })} className={`${field} mt-0`}>
                            <option value="">Stadium:</option>
                            {stadiumsFor(f).map((x) => (
                              <option key={x} value={x}>
                                {x}
                              </option>
                            ))}
                          </select>
                        </label>
                        {perDay === 2 && f.no % 2 === 0 ? (
                          <span className="text-xs text-mist">Same day as match {f.no - 1}: {form.dates[f.no - 2] ? dayLabel(form.dates[f.no - 2]) : '—'}</span>
                        ) : (
                          <label className="block">
                            <span className="sr-only">Date of {perDay === 2 ? `matches ${f.no} and ${f.no + 1}` : `match ${f.no}`}</span>
                            <input type="date" value={form.dates[f.no - 1] ?? ''} min={f.no > 1 && form.dates[f.no - 2] && form.dates[f.no - 2] > todayIst() ? nextDay(form.dates[f.no - 2]) : nextDay(todayIst())} max={lastDay()} onChange={(e) => set({ dates: scheduled.map((_, i) => (i === f.no - 1 || (perDay === 2 && i === f.no) ? e.target.value : (form.dates[i] ?? ''))) })} className={`${field} mt-0`} />
                          </label>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}

          <Pills hl={pal.highlight} label="BET AMOUNT" value={form.bet || undefined} options={cfg.bets} onPick={(v) => set({ bet: v })} show={money} />
          <Pills hl={pal.highlight} label="FORMAT" value={form.format || undefined} options={cfg.formats} onPick={(v) => set({ format: v, ...(v === 'Club' ? {} : { clubFormat: undefined }) })} />
          {form.format === 'Club' && <Pills hl={pal.highlight} label="CLUB FORMAT" value={form.clubFormat} options={cfg.clubFormats.filter((c) => !(c as { retired?: boolean }).retired || c.id === form.clubFormat).map((c) => c.id)} onPick={(v) => set({ clubFormat: v })} show={(id) => cfg.clubFormats.find((c) => c.id === id)!.label} />}

          {pickCfg && teamsReady && form.matches > 0 && (
            <div className="mt-7">
              <p className="text-[11px] font-semibold tracking-[0.25em] text-smoke">UMPIRES (ONE FOR EVERY MATCH, A DIFFERENT ONE EACH TIME)</p>
              <ol className="mt-2 space-y-2">
                {Array.from({ length: form.matches }, (_, i) => {
                  const problem = pickProblems.find((x) => x.match === i + 1 && !x.missing);
                  return (
                    <li key={i} className="flex flex-wrap items-center gap-3">
                      <span className="w-20 text-xs text-mist">Match {i + 1}</span>
                      <select value={form.umpirePicks?.[i] ?? ''} onChange={(e) => set({ umpirePicks: Array.from({ length: form.matches }, (_, k) => (k === i ? e.target.value : form.umpirePicks?.[k] ?? '')) })}
                        className="min-w-[14rem] rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-bone" aria-label={`Umpire for match ${i + 1}`}>
                        <option value="">Choose an umpire</option>
                        {pickCfg.umpires.slice().sort((a, b) => a.name.localeCompare(b.name)).map((u) => <option key={u.id} value={u.id}>{u.name} ({nameOf(u.board)})</option>)}
                      </select>
                      {problem && <span role="alert" className="text-xs text-[#e07a7a]">This umpire can't host any matches in this series.</span>}
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <SquadPicker hl={pal.highlight} roster={data.roster} busy={announceBusy} value={form.squad ?? []} captain={form.captain} vice={form.viceCaptain} onChange={(squad, captain, viceCaptain) => set({ squad, captain, viceCaptain })} format={form.format} clubFormat={form.clubFormat} />

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="submit" disabled={!ready || busy} className="rounded-lg px-8 py-3 text-sm font-bold tracking-[0.2em] text-ink transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40" style={{ background: pal.highlight }}>
              {busy ? 'SENDING…' : editing ? 'SAVE CHANGES' : 'SEND'}
            </button>
            {editing && (
              <button type="button" onClick={reset} className="text-xs font-semibold tracking-[0.2em] text-mist hover:text-bone">
                CANCEL EDIT
              </button>
            )}
          </div>
          {!ready && (
            <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-[#e9b44c]" aria-label="What is still needed">
              {missing.map((m) => (
                <li key={m}>{m}</li>
              ))}
            </ul>
          )}
        </form>
      )}

      <h3 className="mt-10 text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>
        YOUR ANNOUNCED SERIES
      </h3>
      {!data.announced.length ? (
        <Empty text="You have not announced any series." />
      ) : (
        <ul className="mt-3 grid gap-4 lg:grid-cols-2">
          {data.announced.map((s) => (
            <li key={s.id} className={card}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-2xl tracking-wide text-bone">{s.name.toUpperCase()}</p>
                <span className="shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em]" style={{ borderColor: s.status === 'accepted' ? '#6fcf8e' : s.status === 'declined' ? '#e07a7a' : pal.highlight, color: s.status === 'accepted' ? '#6fcf8e' : s.status === 'declined' ? '#e07a7a' : pal.highlight }}>
                  {s.status === 'accepted' ? 'ACCEPTED' : s.status === 'declined' ? `DECLINED BY ${(s.declinedBy?.name ?? 'OPPONENT').toUpperCase()}` : 'WAITING FOR ACCEPTANCE'}
                </span>
              </div>
              <Facts s={s} you="announced" />
              <SeriesDetails s={s} details={data.matchDetails?.[s.id]} hl={pal.highlight} onFinal={s.host.slug === theme.slug && s.status === 'accepted' && s.type !== 'bilateral' ? (t) => api.seriesFinalSet(theme.slug, s.id, t) : undefined} />
              {data.canAct && s.status === 'declined' && (
                <p className="mt-4 flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => startAgain(s)} className="rounded-lg border px-5 py-2 text-xs font-bold tracking-[0.2em] transition hover:brightness-125" style={{ borderColor: pal.highlight, color: pal.highlight }}>
                    ANNOUNCE AGAIN
                  </button>
                  <span className="text-xs text-smoke">Declined by {s.declinedBy?.name ?? 'the opponent'} — it no longer counts toward your {data.limit} series. Change the details if you like and send it again.</span>
                </p>
              )}
              {data.canAct && s.status !== 'declined' && (
                <p className="mt-4">
                  {s.editable ? (
                    <button type="button" onClick={() => startEdit(s)} className="rounded-lg border px-5 py-2 text-xs font-bold tracking-[0.2em] transition hover:brightness-125" style={{ borderColor: pal.highlight, color: pal.highlight }}>
                      EDIT SERIES
                    </button>
                  ) : (
                    <span className="text-xs text-smoke">Locked — a series cannot be edited once an opponent has accepted it.</span>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
