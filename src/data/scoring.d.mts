export type SeriesFormat = 'TEST' | 'L4I' | 'ODI' | 'T20' | '100' | 'T10' | 'CLUB';
export type Relation = 'higher' | 'same' | 'lower';
export const FORMAT_WEIGHTS: Record<string, number>;
export const FORMAT_CHOICES: { id: SeriesFormat; label: string }[];
export const OPPONENT_FACTORS: Record<Relation, number>;
export const OPPONENT_CHOICES: { id: Relation; label: string }[];
export function flipRelation(relation: Relation): Relation;

export type ScoreLine = { points: number; why: string };
export type SeriesScore =
  | { ok: true; outcome: 'win' | 'draw' | 'loss'; score: number; positive: number; negative: number; weight: number; factor: number; matches: number | null; lines: ScoreLine[] }
  | { ok: false; problem: string };
export function scoreSeries(input: { format: string; won: number; lost: number; drawn?: number; relation: Relation | string }): SeriesScore;
export function scoreBothSides(input: { format: string; won: number; lost: number; drawn?: number; relation: Relation }): { you: SeriesScore; opponent: SeriesScore };
export function scoreResultOnly(input: { format: string; outcome: 'win' | 'draw' | 'loss'; relation: Relation | string }): SeriesScore;
export function scoreMultiSeries(input: { format: string; role: 'winner' | 'runnerUp' | 'other'; matchesWon?: number | null; factors: number[] }): SeriesScore;
