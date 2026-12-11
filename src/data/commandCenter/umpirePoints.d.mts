export const UMPIRE_POINTS: Record<string, number>;
export function matchPoints(input: { type: string; matchesToday?: number }): { points: number; reason: string };
export type UmpireTally = { matches: number; points: number; credits: number; byMonth: Record<string, { matches: number; points: number; credits: number }> };
export function tally(hosted: { at: number; type: string }[]): UmpireTally;
export type UmpireRow = { id: string; name: string; board: string; matches: number; points: number; credits: number };
export function rankUmpires(rows: UmpireRow[]): (UmpireRow & { rank: number })[];
export function missingPoints(): string[];
