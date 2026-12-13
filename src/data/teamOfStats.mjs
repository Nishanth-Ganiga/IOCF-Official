// "Team of the League / Team of the Tournament": an eleven picked automatically from the player statistics, by a rule anyone can check.
//
//   5 batters      the most runs (ties: the higher strike rate)
//   4 bowlers      the most wickets (ties: the lower economy rate)
//   1 all-rounder  the best of the rest with at least 50 runs and 3 wickets, by runs + 20 for every wicket
//   1 fielder      the most dismissals in the field (catches + stumpings), of the rest
// A player is picked once. A player needs at least 2 matches. If the statistics do not have enough players for a place, it stays empty.
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/**
 * players: [{ name, team, matches, runs, sr, wickets, economy, catches, stumpings }]
 * Returns [{ role: 'Batter' | 'Bowler' | 'All-rounder' | 'Fielder', player, detail }] in batting order (batters, all-rounder, fielder, bowlers).
 */
export function pickXI(players, { minMatches = 2 } = {}) {
  const pool = (players ?? []).filter((p) => p && p.name && num(p.matches) >= minMatches);
  const used = new Set();
  const key = (p) => `${p.name}|${p.team}`;
  const take = (list, n, role, detail) => {
    const out = [];
    for (const p of list) {
      if (out.length >= n) break;
      if (used.has(key(p))) continue;
      used.add(key(p));
      out.push({ role, player: p, detail: detail(p) });
    }
    return out;
  };
  const dismissals = (p) => num(p.catches) + num(p.stumpings);
  const batters = take([...pool].filter((p) => num(p.runs) > 0).sort((a, b) => num(b.runs) - num(a.runs) || num(b.sr) - num(a.sr) || a.name.localeCompare(b.name)), 5, 'Batter', (p) => `${num(p.runs)} runs`);
  const bowlers = take([...pool].filter((p) => num(p.wickets) > 0).sort((a, b) => num(b.wickets) - num(a.wickets) || num(a.economy) - num(b.economy) || a.name.localeCompare(b.name)), 4, 'Bowler', (p) => `${num(p.wickets)} wickets`);
  const allRounder = take([...pool].filter((p) => num(p.runs) >= 50 && num(p.wickets) >= 3).sort((a, b) => num(b.runs) + 20 * num(b.wickets) - (num(a.runs) + 20 * num(a.wickets)) || a.name.localeCompare(b.name)), 1, 'All-rounder', (p) => `${num(p.runs)} runs, ${num(p.wickets)} wickets`);
  const fielder = take([...pool].filter((p) => dismissals(p) > 0).sort((a, b) => dismissals(b) - dismissals(a) || a.name.localeCompare(b.name)), 1, 'Fielder', (p) => `${dismissals(p)} dismissals`);
  return [...batters, ...allRounder, ...fielder, ...bowlers];
}
