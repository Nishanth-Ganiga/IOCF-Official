import { useEffect, useState } from 'react';
import { api, type RegisteredView } from '../../data/commandApi';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { Note, btnGhost, errText, field, stamp } from './Iocf2Ui';

/** The hosting board sees which boards have sent their list for its league, and every registered player (read only). */
export default function HostRegistered({ theme, league, leagueName }: { theme: BoardTheme; league: string; leagueName: string }) {
  const pal = paletteOf(theme);
  const [view, setView] = useState<RegisteredView | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const load = () => api.registeredView(theme.slug, league).then(setView, (e) => setError(errText(e)));
  useEffect(() => { void load(); }, [theme.slug, league]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="mt-4"><Note tone="warn">{error}</Note></div>;
  if (!view) return <p className="mt-4 text-sm text-mist">Loading…</p>;
  const needle = q.trim().toLowerCase();
  const shown = view.boards.map((b) => ({ ...b, players: needle ? b.players.filter((p) => p.name.toLowerCase().includes(needle)) : b.players })).filter((b) => !needle || b.players.length);
  const csv = () => {
    const rows = [['Board', 'Player', 'Sent'], ...view.boards.flatMap((b) => b.players.map((p) => [b.name, p.name, b.submittedAt ? new Date(b.submittedAt).toISOString() : '']))];
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${league}-registered-players.csv`; a.click(); URL.revokeObjectURL(url);
  };
  return (
    <div className="mt-4">
      <p className="max-w-2xl text-sm text-mist">Players registered for {leagueName}. Only lists that a board has <b className="text-bone">sent</b> are shown; a draft is not a registration.</p>
      <p className="mt-3 text-sm text-bone"><b style={{ color: pal.highlight }}>{view.players}</b> players from <b style={{ color: pal.highlight }}>{view.boardsSent}</b> of {view.boardsTotal} boards.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a player…" className={`${field} max-w-xs`} />
        <button type="button" onClick={csv} className={btnGhost}>DOWNLOAD CSV</button>
        <button type="button" onClick={() => void load()} className={btnGhost}>REFRESH</button>
      </div>
      <ul className="mt-4 space-y-3">
        {shown.map((b) => (
          <li key={b.slug} className="rounded-xl border border-white/10 bg-black/40 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-display text-xl tracking-wide text-bone">{b.name}</span>
              <span className="text-xs text-smoke">{b.status === 'sent' ? `${b.players.length} players · sent ${stamp(b.submittedAt)}` : b.status === 'draft' ? 'draft only, not sent' : 'nothing yet'}</span>
            </div>
            {b.players.length > 0 && <p className="mt-2 text-sm leading-relaxed text-mist">{b.players.map((p) => p.name).join(' · ')}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
