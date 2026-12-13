import { useMemo } from 'react';
import { pickXI, type XiPlayer } from '../data/teamOfStats.mjs';
import { Card } from './IocfPlayers';

const ROLE_COLOUR: Record<string, string> = { Batter: '#c9a24b', Bowler: '#4fae8a', 'All-rounder': '#6b8cff', Fielder: '#d99a2b' };

/** An eleven picked from the player statistics by a fixed rule (shown on the card). */
export default function TeamOfStats({ title, players, teamLabel = (t) => t, className = '' }: { title: string; players: XiPlayer[] | undefined; teamLabel?: (team: string) => string; className?: string }) {
  const xi = useMemo(() => pickXI(players), [players]);
  if (xi.length < 5) return null;
  return (
    <Card title={title} className={className}>
      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {xi.map((x, i) => (
          <li key={`${x.player.name}-${x.player.team}`} className="flex items-start gap-3 rounded-xl border border-white/10 bg-ink-3 px-4 py-3">
            <span className="mt-0.5 w-5 text-right font-display text-xl text-smoke">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-bone">{x.player.name}</span>
              <span className="block truncate text-[12px] text-mist">{teamLabel(x.player.team)}</span>
              <span className="mt-1 flex items-center gap-2 text-[11px]">
                <span className="rounded-full px-2 py-0.5 font-semibold text-ink" style={{ background: ROLE_COLOUR[x.role] }}>{x.role.toUpperCase()}</span>
                <span className="text-smoke">{x.detail}</span>
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-[11px] leading-relaxed text-smoke">
        Picked automatically from the statistics: the 5 players with the most runs, the 4 with the most wickets, the best all-rounder (50 runs and 3 wickets or more, by runs plus 20 for every wicket) and the player with the most catches and stumpings. A player is picked once and needs at least 2 matches.
      </p>
    </Card>
  );
}
