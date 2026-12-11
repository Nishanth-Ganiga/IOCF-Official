export type HistoryEvent = {
  id: string;
  name: string;
  month: string | null;
  format: string | null;
  boards: string[];
  names: Record<string, string>;
  allNames: string[];
  winner: string | null;
  bilateral: boolean;
  hostScore: number | null;
  otherScore: number | null;
  host: string | null;
  source: 'record' | 'site';
};
export function seriesEvents(input: {
  records?: { name: string; month: string | null; host: { name: string; slug: string | null; was?: string }; opponents: { name: string; slug: string | null; was?: string }[]; winner: { slug: string | null } | null; result: string | null; format: string | null }[];
  site?: { key?: string; name: string; host: string; opponents: string[]; winner: string | null; drawn?: boolean; format?: string | null }[];
  nameOf?: (slug: string) => string;
}): HistoryEvent[];
export function outcomeFor(e: HistoryEvent, slug: string): 'win' | 'draw' | 'loss' | null;
export function scoreFor(e: HistoryEvent, slug: string): string | null;
export type HeadToHead = {
  played: number;
  aWins: number;
  bWins: number;
  draws: number;
  series: { id: string; name: string; month: string | null; format: string | null; winner: 'a' | 'b' | null; score: string | null; source: 'record' | 'site' }[];
};
export function headToHead(events: HistoryEvent[], a: string, b: string): HeadToHead;
export type Milestones = {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  winRate: number | null;
  whitewashWins: number;
  longestWinStreak: number;
  current: { type: 'win' | 'loss' | 'none'; length: number };
  biggestWin: { name: string; score: string; against: string } | null;
};
export function milestonesOf(events: HistoryEvent[], slug: string): Milestones;
export type RecordRow = { rank: number; slug: string; name: string; value: number; played: number };
export type BiggestWin = { rank: number; name: string; month: string | null; format: string | null; score: string; winner: string; loser: string };
export type Records = {
  mostSeriesWon: RecordRow[];
  mostSeriesPlayed: RecordRow[];
  bestWinRate: RecordRow[];
  longestWinRun: RecordRow[];
  longestCurrentRun: RecordRow[];
  mostWhitewashes: RecordRow[];
  biggestWins: BiggestWin[];
  biggestWinsMore: number;
  totalSeries: number;
};
export function recordsOf(events: HistoryEvent[], options?: { minPlayed?: number; top?: number; showWins?: number }): Records;
