import { useEffect, useState } from 'react';
import { api, type PublicScoreItem, type ScoreMatchView } from '../data/commandApi';
import { Card } from './command-center/UmpireScoring';

const dateText = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }) : '');

/** Matches scored on the website: live ones first, then the latest results; tap one for the full scorecard (no digits are ever shown). Hidden when there are none. */
export default function LiveMatches() {
  const [list, setList] = useState<PublicScoreItem[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [card, setCard] = useState<ScoreMatchView | null>(null);

  useEffect(() => {
    let stop = false;
    const load = () => api.publicScoreMatches().then((l) => { if (!stop) setList(l); }, () => undefined);
    void load();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 20000);
    return () => { stop = true; window.clearInterval(id); };
  }, []);
  useEffect(() => {
    if (!open) { setCard(null); return; }
    let stop = false;
    const load = () => api.publicScoreMatch(open).then((m) => { if (!stop) setCard(m); }, () => undefined);
    void load();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 15000);
    return () => { stop = true; window.clearInterval(id); };
  }, [open]);

  const live = (list ?? []).filter((m) => m.status === 'live');
  const recent = (list ?? []).filter((m) => m.status !== 'live' && m.status !== 'scheduled' && m.status !== 'toss').slice(-4).reverse();
  const shown = [...live, ...recent];
  if (!shown.length) return null;
  return (
    <section aria-label="Live and latest matches" className="gutter pb-6">
      <h2 className="mb-4 text-[11px] font-semibold tracking-[0.24em] text-[#c9a24b]">{live.length ? 'LIVE NOW' : 'LATEST MATCHES'} · SCORED ON THE SITE</h2>
      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((m) => (
          <button key={m.id} type="button" onClick={() => setOpen(open === m.id ? null : m.id)} className="rounded-2xl border border-white/10 bg-ink-2 p-4 text-left transition hover:border-[#c9a24b]/60">
            <p className="flex items-center justify-between text-[11px] tracking-[0.14em] text-smoke">
              <span>{m.seriesName.toUpperCase()} · MATCH {m.no} · {m.format}</span>
              {m.status === 'live' ? <span className="rounded-full bg-[#d9534f] px-2 py-0.5 text-[10px] font-bold text-white">LIVE</span> : <span>{dateText(m.date)}</span>}
            </p>
            <p className="mt-1 text-lg font-semibold text-bone">{m.names[0]} v {m.names[1]}</p>
            <p className="mt-1 text-sm text-mist">{m.score.length ? m.score.join(' · ') : 'Starting soon'}{m.result ? ` — ${m.result}` : ''}</p>
          </button>
        ))}
      </div>
      {open && card && !card.error && (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {[...card.innings, ...card.superOvers.flat()].map((i, k) => <Card key={k} inn={i} per={card.cfg.ballsPerOver} squad={[]} />)}
          {card.result && <p className="text-sm font-semibold text-bone lg:col-span-2">{card.result.text}{card.mom ? ` · Man of the Match: ${card.mom}` : ''}</p>}
        </div>
      )}
    </section>
  );
}
