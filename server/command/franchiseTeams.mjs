// The teams of a host league (rows in command_auction), shared by the franchise routes and the direct signing routes.

/**
 * The teams of a host league as the host board filled them in. Major League Cricket 2027 keeps its rows as `team-<slot>` (kind 'mlc-team');
 * Emirates Elite League 2027 as `team-eel-2027-<slot>` (kind 'team-eel-2027').
 */
export const teamKind = (league) => (league === 'mlc-2027' ? 'mlc-team' : `team-${league}`);
export const teamKey = (league, slot) => (league === 'mlc-2027' ? `team-${slot}` : `team-${league}-${slot}`);
export const teamsOf = (rows, league) =>
  rows
    .filter((r) => r.kind === teamKind(league))
    .map((r) => ({ slot: r.data.slot, name: r.data.name, logo: r.data.logo ?? null, captain: r.data.captain ?? null, captainName: r.data.captainName ?? null, marquee: r.data.marquee ?? null, marqueeName: r.data.marqueeName ?? null, updatedAt: r.updated_at ?? null, updatedBy: r.updated_by ?? null }))
    .sort((a, b) => a.slot - b.slot);

