import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { api, type AuctionPublic, type ResultsPublic } from '../data/commandApi';
import { MLC, PLAYER_ROLES, SIGNINGS, TOTALS, credits, statusLabel } from '../data/commandCenter/auction.mjs';

const GOLD = '#c9a24b';
const card = 'rounded-2xl border border-white/10 bg-ink-2 p-5';
const h2 = 'mb-3 text-[11px] font-semibold tracking-[0.24em]';
const th = 'px-3 py-2 text-left text-[10px] font-semibold tracking-[0.14em] text-smoke';
const td = 'px-3 py-2.5 text-sm text-bone';

const SECTIONS = [
  { id: 'overview', label: 'League Overview' },
  { id: 'structure', label: 'Squad Structure' },
  { id: 'signings', label: 'Pre-Auction Signing Structure' },
  { id: 'purse', label: 'Franchise Purse' },
  { id: 'rules', label: 'Auction Rules' },
  { id: 'status', label: 'Status & Announcements' },
  { id: 'results', label: 'Auction Results' },
  { id: 'players', label: 'Registered Players' },
];

/**
 * The public page of a franchise league auction (Major League Cricket 2027, Emirates Elite League 2027: the same format): read only, nothing
 * here edits anything (the host board and the administrator manage it in the Command Center).
 */
export default function AuctionLeague({ name, hostName, route }: { name: string; hostName: string; route: string }) {
  const [data, setData] = useState<AuctionPublic | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setData(null);
    (route.endsWith('emirates-elite-league-2027') ? api.auctionEelPublic() : api.auctionPublic()).then(setData, () => setFailed(true));
  }, [route]);

  return (
    <div className="gutter pb-20">
      <nav aria-label="On this page" className="mb-6 flex flex-wrap gap-2">
        {SECTIONS.map((s) => (
          <a key={s.id} href={`#/auction/${route}`} onClick={(e) => { e.preventDefault(); document.getElementById(`mlc-${s.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="rounded-full border border-white/15 px-4 py-1.5 text-xs font-semibold tracking-[0.12em] text-mist transition hover:border-[#c9a24b] hover:text-[#c9a24b]">
            {s.label.toUpperCase()}
          </a>
        ))}
      </nav>

      <div className="space-y-8">
        <Fixed name={name} hostName={hostName} />
        {failed && <p role="alert" className={`${card} text-sm text-crimson-2`}>The live auction details could not be loaded. Please refresh the page to try again.</p>}
        {!failed && !data && <p className="text-sm text-smoke" aria-busy="true">Loading the auction…</p>}
        {data && !data.ready && <p className={`${card} text-sm text-mist`}>The auction details will appear here once the auction has been set up.</p>}
        {data?.ready && <Live data={data} />}
        <PublicResults league={route.endsWith('emirates-elite-league-2027') ? 'eel-2027' : 'mlc-2027'} />
      </div>
    </div>
  );
}

/** The approved auction results: each team's squad with prices and its purse, and the IOCF 2.0 credits boards earned. */
function PublicResults({ league }: { league: string }) {
  const [res, setRes] = useState<ResultsPublic | null>(null);
  const [open, setOpen] = useState(0);
  const [sold, setSold] = useState<ResultsPublic['recent'][number] | null>(null);
  const seen = useRef<string | null>(null);
  useEffect(() => {
    setRes(null);
    seen.current = null;
    let live = true;
    const pull = () => api.publicResults(league).then((r) => {
      if (!live) return;
      const last = r.recent[0];
      const id = last ? `${last.player}|${last.at}` : '';
      // the latest sale flashes up when it arrives while the page is open (not on the first load)
      if (seen.current !== null && id && id !== seen.current) { setSold(last); window.setTimeout(() => live && setSold(null), 7000); }
      seen.current = id;
      setRes(r);
    }, () => undefined);
    void pull();
    const timer = window.setInterval(() => { if (!document.hidden) void pull(); }, 20000);
    return () => { live = false; window.clearInterval(timer); };
  }, [league]);
  const card = (x: ResultsPublic['recent'][number]) => {
    const c = document.createElement('canvas');
    c.width = 1080; c.height = 1080;
    const g = c.getContext('2d');
    if (!g) return;
    g.fillStyle = '#0b0b0f'; g.fillRect(0, 0, 1080, 1080);
    const grad = g.createRadialGradient(240, 260, 40, 240, 260, 700); grad.addColorStop(0, 'rgba(63,174,122,0.35)'); grad.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = grad; g.fillRect(0, 0, 1080, 1080);
    g.strokeStyle = GOLD; g.lineWidth = 4; g.strokeRect(40, 40, 1000, 1000);
    g.textAlign = 'center'; g.fillStyle = GOLD; g.font = '600 34px sans-serif'; g.fillText('INTERNATIONAL ONLINE CRICKET FEDERATION', 540, 140);
    g.fillStyle = '#e8e6e1'; g.font = '700 120px sans-serif'; g.fillText('SOLD!', 540, 330);
    g.font = '700 84px sans-serif'; g.fillText(x.player.toUpperCase().slice(0, 22), 540, 520);
    g.fillStyle = '#9a9aa5'; g.font = '400 44px sans-serif'; g.fillText(x.boardName, 540, 590);
    g.fillStyle = GOLD; g.font = '700 150px sans-serif'; g.fillText(x.price.toLocaleString('en-US'), 540, 790);
    g.fillStyle = '#9a9aa5'; g.font = '400 40px sans-serif'; g.fillText('CREDITS', 540, 850);
    g.fillStyle = '#e8e6e1'; g.font = '600 56px sans-serif'; g.fillText(`to ${x.team}`, 540, 950);
    g.fillStyle = GOLD; g.font = '500 30px sans-serif'; g.fillText(league === 'eel-2027' ? 'EMIRATES ELITE LEAGUE 2027' : 'MAJOR LEAGUE CRICKET 2027', 540, 1000);
    const a = document.createElement('a');
    a.href = c.toDataURL('image/png');
    a.download = `sold-${x.player.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
    a.click();
  };
  const total = res?.teams.reduce((n, t) => n + t.picks, 0) ?? 0;
  return (
    <section id="mlc-results" className={`${card} scroll-mt-24`}>
      <h2 className={h2} style={{ color: GOLD }}>AUCTION RESULTS{res?.complete ? ' · AUCTION CLOSED' : ''}</h2>
      <AnimatePresence>
        {sold && (
          <motion.div key={`${sold.player}${sold.at}`} initial={{ opacity: 0, y: -16, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} role="status" className="mb-4 flex items-center gap-4 rounded-xl border border-[#c9a24b] bg-[#c9a24b]/10 p-4">
            <motion.span animate={{ rotate: [-6, 6, -6] }} transition={{ repeat: Infinity, duration: 0.6 }} className="font-display text-4xl" style={{ color: GOLD }}>SOLD!</motion.span>
            <span className="text-sm text-bone"><b>{sold.player}</b> ({sold.boardName}) to <b>{sold.team}</b> for <b style={{ color: GOLD }}>{credits(sold.price)}</b> credits</span>
          </motion.div>
        )}
      </AnimatePresence>
      {!res ? <p className="text-sm text-mist">No result has been published yet.</p> : (
        <>
          {(res.top || res.recent.length > 0) && (
            <div className="mb-5 grid gap-3 lg:grid-cols-3">
              {res.top && (
                <div className="rounded-xl border border-[#c9a24b]/50 bg-ink p-4">
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">MOST EXPENSIVE PLAYER</p>
                  <p className="mt-1 font-display text-2xl text-bone">{res.top.player}</p>
                  <p className="text-xs text-mist">{res.top.boardName} · {res.top.team}</p>
                  <p className="mt-1 font-display text-3xl" style={{ color: GOLD }}>{credits(res.top.price)}</p>
                </div>
              )}
              {res.recent.length > 0 && (
                <div className="rounded-xl border border-white/10 bg-ink p-4 lg:col-span-2">
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-smoke">LATEST SALES</p>
                  <ul className="mt-2 space-y-1.5">
                    {res.recent.slice(0, 5).map((x) => (
                      <motion.li key={`${x.player}${x.at}`} layout initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} className="flex items-center justify-between gap-3 text-sm">
                        <span className="text-bone">{x.player} <span className="text-smoke">· {x.boardName} → {x.team}</span></span>
                        <span className="flex items-center gap-3"><b style={{ color: GOLD }}>{credits(x.price)}</b><button type="button" onClick={() => card(x)} aria-label={`Download the sold card for ${x.player}`} className="text-[10px] font-semibold tracking-[0.14em] text-mist hover:text-bone">CARD ⬇</button></span>
                      </motion.li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          <p className="mb-4 text-sm text-mist">{total} auction players bought (each team needs {res.rules.auctionPicks}, up to {res.rules.auctionMax}) · each team has {credits(res.rules.auctionPurse)} credits, the lowest price is {credits(res.rules.basePrice)}.</p>
          {!res.teams.length ? <p className="text-sm text-mist">The teams will appear here once they are announced.</p> : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {res.teams.map((t) => {
                const pct = Math.min(100, Math.round((t.spent / res.rules.auctionPurse) * 100));
                const shown = open === t.slot;
                return (
                  <li key={t.slot} className="rounded-xl border border-white/10 bg-ink p-4">
                    <button type="button" onClick={() => setOpen(shown ? 0 : t.slot)} aria-expanded={shown} className="flex w-full items-center gap-3 text-left">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg">{t.logo ? <img src={t.logo} alt="" className="h-full w-full object-contain" /> : <span className="text-[10px] text-smoke">{t.slot}</span>}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-display text-xl tracking-wide text-bone">{t.name.toUpperCase()}</span>
                        <span className="block text-xs text-mist">{t.squad.length} of {res.rules.squadSize}–{res.rules.squadMax} players · {credits(t.left)} credits left{t.complete ? ' · complete' : ''}</span>
                      </span>
                      <span aria-hidden className="text-smoke">{shown ? '−' : '+'}</span>
                    </button>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"><motion.div initial={{ width: 0 }} whileInView={{ width: `${pct}%` }} viewport={{ once: true }} transition={{ duration: 0.9 }} className="h-full rounded-full" style={{ background: GOLD }} /></div>
                    {shown && (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full"><thead><tr><th className={th}>PLAYER</th><th className={th}>BOARD</th><th className={th}>HOW</th><th className={`${th} text-right`}>CREDITS</th></tr></thead>
                          <tbody className="divide-y divide-white/5">{t.squad.map((x, i) => <tr key={i}><td className={td}>{x.player ?? '—'}</td><td className={td}>{x.boardName}</td><td className={td}>{x.how}</td><td className={`${td} text-right`}>{credits(x.price)}</td></tr>)}</tbody></table>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {res.unsold.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-[11px] font-semibold tracking-[0.2em] text-smoke">UNSOLD ({res.unsold.length})</h3>
              <div className="flex flex-wrap gap-2">{res.unsold.map((u) => <span key={`${u.boardName}${u.player}`} className="rounded-full border border-white/15 px-3 py-1 text-xs text-mist">{u.player} <span className="text-smoke">· {u.boardName}</span></span>)}</div>
            </>
          )}
          {res.earned.length > 0 && (
            <>
              <h3 className="mb-2 mt-6 text-[11px] font-semibold tracking-[0.2em] text-smoke">IOCF 2.0 CREDITS EARNED BY BOARDS</h3>
              <div className="flex flex-wrap gap-2">{res.earned.map((e) => <span key={e.board} className="rounded-full border border-white/15 px-3 py-1 text-xs text-mist">{e.boardName} <b className="text-bone">{credits(e.amount)}</b></span>)}</div>
              <p className="mt-2 text-xs text-smoke">Credits go to the board of the player and count in IOCF 2.0.</p>
            </>
          )}
        </>
      )}
    </section>
  );
}

/** The fixed league facts, from the structure itself (never typed twice). */
function Fixed({ name, hostName }: { name: string; hostName: string }) {
  return (
    <>
      <section id="mlc-overview" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>LEAGUE OVERVIEW</h2>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[
            ['League', name], ['Hosted by', hostName], ['Format', `${MLC.format} Franchise League`],
            ['Participating franchises', String(MLC.franchises)], ['Players per franchise', '15 to 18 (the team\'s wish)'], ['Total player capacity', `${TOTALS.squadPlaces} to ${MLC.franchises * 18} players`],
          ].map(([k, v]) => (
            <div key={k}><dt className="text-[10px] font-semibold tracking-[0.18em] text-smoke">{k.toUpperCase()}</dt><dd className="mt-1 font-display text-2xl text-bone">{v}</dd></div>
          ))}
        </dl>
      </section>

      <section id="mlc-structure" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>SQUAD STRUCTURE</h2>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
          {[
            [`${MLC.preAuctionSigningsEach}`, 'Pre-auction signings per franchise'], ['12–15', 'Auction selections per franchise (at least 12)'],
            [`${TOTALS.preAuctionSignings}`, 'Total pre-auction signings'], [`${TOTALS.auctionSelections}`, 'Total auction selections'], [`${TOTALS.squadPlaces}`, 'Total squad positions'],
          ].map(([v, k]) => (
            <div key={k}><dd className="font-display text-3xl" style={{ color: GOLD }}>{v}</dd><dt className="mt-1 text-xs text-mist">{k}</dt></div>
          ))}
        </dl>
      </section>

      <section id="mlc-signings" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>PRE-AUCTION SIGNING STRUCTURE</h2>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead><tr><th className={th}>PLAYER CATEGORY</th><th className={`${th} text-right`}>CREDITS</th><th className={th}>ELIGIBILITY</th></tr></thead>
            <tbody className="divide-y divide-white/5">
              {SIGNINGS.map((s) => (
                <tr key={s.id}><td className={td}>{s.label}</td><td className={`${td} text-right`}>{credits(s.credits)}</td><td className={td}>{s.eligibilityLabel}</td></tr>
              ))}
              <tr className="font-semibold"><td className={td}>Total</td><td className={`${td} text-right`} style={{ color: GOLD }}>{credits(TOTALS.preAuctionCredits)}</td><td className={td}>{MLC.preAuctionSigningsEach} Players per Franchise</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section id="mlc-purse" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>FRANCHISE PURSE DETAILS</h2>
        <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {[
            ['Total recruitment purse per franchise', MLC.recruitmentPurse], ['Pre-auction allocation', TOTALS.preAuctionCredits], ['Remaining auction purse', TOTALS.auctionPurse],
            [`Total recruitment budget across ${MLC.franchises} franchises`, TOTALS.recruitmentBudget], [`Total auction purse across ${MLC.franchises} franchises`, TOTALS.totalAuctionPurse],
          ].map(([k, v]) => (
            <div key={String(k)}><dt className="text-xs text-mist">{k}</dt><dd className="mt-1 font-display text-3xl text-bone">{credits(Number(v))}<span className="ml-1.5 text-xs text-smoke">credits</span></dd></div>
          ))}
        </dl>
      </section>

      <section id="mlc-rules" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>AUCTION RULES</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-mist">
          <li>Every franchise builds a squad of 15 to 18 players, as the team wishes: {MLC.preAuctionSigningsEach} pre-auction signings and 12 to 15 auction selections.</li>
          <li>The Captain and the Marquee Player must be players of the franchise&apos;s home board. The Direct Signing must be a player from a different board.</li>
          <li>Pre-auction signings cost {SIGNINGS.map((s) => `${credits(s.credits)} (${s.label})`).join(', ')}: {credits(TOTALS.preAuctionCredits)} credits in all.</li>
          <li>Auction selections are bought from the remaining auction purse of {credits(TOTALS.auctionPurse)} credits; a franchise cannot bid more than it has left.</li>
          <li>A player can be in one franchise squad only, and only players with an approved auction profile can be signed or selected.</li>
        </ul>
        <p className="mt-3 text-xs text-smoke">Player categories: {PLAYER_ROLES.join(' · ')}.</p>
      </section>
    </>
  );
}

function Live({ data }: { data: AuctionPublic }) {
  const [q, setQ] = useState('');
  const [board, setBoard] = useState('');
  const boards = useMemo(() => [...new Map(data.players.map((p) => [p.board, p.boardName])).entries()].sort((a, b) => a[1].localeCompare(b[1])), [data.players]);
  const players = data.players.filter((p) => (!board || p.board === board) && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <section id="mlc-status" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>AUCTION STATUS</h2>
        <p className="font-display text-3xl text-bone">{statusLabel(data.status).toUpperCase()}</p>
        <p className="mt-1 text-sm text-mist">{data.totals.squad} of {TOTALS.squadPlaces} squad places filled · {data.totals.signed} of {TOTALS.preAuctionSignings} pre-auction signings · {data.totals.picked} of {TOTALS.auctionSelections} auction selections.</p>
        <h3 className="mb-2 mt-5 text-[11px] font-semibold tracking-[0.2em] text-smoke">OFFICIAL LEAGUE ANNOUNCEMENTS</h3>
        {!data.announcements.length ? <p className="text-sm text-mist">No announcement has been published yet.</p> : (
          <ul className="space-y-3">{data.announcements.map((a) => (
            <li key={a.id} className="rounded-xl border border-white/10 bg-ink p-4"><p className="font-semibold text-bone">{a.title}</p><p className="text-xs text-smoke">{new Date(a.at).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' })}</p><p className="mt-1 whitespace-pre-line text-sm text-mist">{a.text}</p></li>
          ))}</ul>
        )}
      </section>

      {data.teams.length > 0 && (
        <section id="mlc-teams" className={`${card} scroll-mt-24`}>
          <h2 className={h2} style={{ color: GOLD }}>THE TEAMS ({data.teams.length} OF {MLC.franchises})</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {data.teams.map((t) => (
              <li key={t.slot} className="flex flex-col items-center gap-2 rounded-xl border border-white/10 bg-ink p-4 text-center">
                <span className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-xl">{t.logo ? <img src={t.logo} alt={`${t.name} logo`} className="h-full w-full object-contain" /> : <span className="text-[10px] text-smoke">LOGO SOON</span>}</span>
                <span className="font-display text-xl tracking-wide text-bone">{t.name.toUpperCase()}</span>
                <span className="text-xs text-mist">Captain: <b className="text-bone">{t.captain ?? '—'}</b></span>
                <span className="text-xs text-mist">Marquee: <b className="text-bone">{t.marquee ?? '—'}</b></span>
                <span className="text-xs text-mist">Direct signing: <b className="text-bone">{t.directSigning ? `${t.directSigning.name} (${t.directSigning.board})` : '—'}</b></span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="mlc-players" className={`${card} scroll-mt-24`}>
        <h2 className={h2} style={{ color: GOLD }}>REGISTERED AUCTION PLAYERS ({data.players.length})</h2>
        <div className="mb-3 flex flex-wrap gap-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a player" aria-label="Search a player" className="rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-bone outline-none focus:border-[#c9a24b]" />
          <select value={board} onChange={(e) => setBoard(e.target.value)} aria-label="Filter by board" className="rounded-lg border border-white/15 bg-ink px-3 py-2 text-sm text-bone outline-none focus:border-[#c9a24b]"><option value="">All boards</option>{boards.map(([slug, name]) => <option key={slug} value={slug}>{name}</option>)}</select>
        </div>
        {!players.length ? <p className="text-sm text-mist">No players to show.</p> : (
          <div className="overflow-x-auto"><table className="w-full"><thead><tr><th className={th}>PLAYER</th><th className={th}>BOARD</th><th className={th}>CATEGORY</th><th className={th}>FRANCHISE</th></tr></thead>
            <tbody className="divide-y divide-white/5">{players.map((p) => {
              const f = data.franchises.find((x) => x.squad.some((s) => s.player.id === p.id));
              return <tr key={p.id}><td className={td}>{p.name}</td><td className={td}>{p.boardName}</td><td className={td}>{p.role ?? '—'}</td><td className={td}>{f ? f.name : <span className="text-smoke">Unsold</span>}</td></tr>;
            })}</tbody></table></div>
        )}
      </section>
    </>
  );
}
