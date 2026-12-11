export type CouncilId = 'champions' | 'established' | 'challengers' | 'origins';
export const COUNCIL_ORDER: CouncilId[];
export const TOURNAMENT_STAGE_POINTS: Record<string, number>;
export const TOURNAMENT_LEVELS: Record<string, number>;
export const RULES: { hostingPoints: number; inactivityPenalty: number; minMonthlySeries: number; activityCap: number; awardsCap: number; awardPoint: number; trophyPoints: number; carryOver: number; minReviewSeries: number };
export const istMonth: (t: number) => string;
export function relationOf(mine: string | undefined, theirs: string | undefined): 'higher' | 'same' | 'lower';

export type CouncilSeries = {
  id: string;
  format: string;
  boards: string[];
  host: string | null;
  lastMatchAt: number;
  winner: string | null;
  drawn?: boolean;
  runnerUp?: string | null;
  countsForNobody?: boolean;
  matches?: Record<string, { won: number; lost: number; drawn?: number }> | null;
};
export function seriesPointsFor(series: CouncilSeries, slug: string, councilOf: (slug: string) => string | undefined): { score: number; outcome: string; lines: { points: number; why: string }[]; exact: boolean } | null;
export function tournamentPoints(entry: { id: string; stage: string; matchesWon?: number }): number;
export type MonthScore = { total: number; series: number; tournaments: number; awards: number; activity: number; seriesCount: number; hosted: number; lines: { kind: string; id: string; score: number; outcome: string; exact: boolean }[] };
export function monthScore(input: {
  slug: string;
  month: string;
  start: number | null;
  series?: CouncilSeries[];
  councilOf: (slug: string) => string | undefined;
  tournaments?: { id: string; stage: string; matchesWon?: number; month: string }[];
  awards?: { individual?: number; trophies?: number };
}): MonthScore;
export function quarterScore(months: { total: number; seriesCount: number }[], previous?: number | null): { score: number; series: number };
export type CouncilBoard = { slug: string; score: number; series: number };
export function rankCouncil(boards: CouncilBoard[], h2h?: (a: string, b: string) => number): CouncilBoard[];
export type BorderResult = { border: string; status: 'swap' | 'kept' | 'skipped'; up: string | null; down: string | null; reason: string };
export function proposeReview(input: { councils: Partial<Record<CouncilId, CouncilBoard[]>>; h2h?: (a: string, b: string) => number; minSeries?: number }): {
  borders: BorderResult[];
  after: Record<CouncilId, string[]>;
  moved: { slug: string; from: string; to: string }[];
};
