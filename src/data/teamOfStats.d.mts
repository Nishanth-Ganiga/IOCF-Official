export type XiPlayer = { name: string; team: string; matches: number; runs: number; sr: number; wickets: number; economy: number; catches: number; stumpings: number };
export type XiPick = { role: 'Batter' | 'Bowler' | 'All-rounder' | 'Fielder'; player: XiPlayer; detail: string };
export function pickXI(players: XiPlayer[] | undefined | null, options?: { minMatches?: number }): XiPick[];
