export type RecordBoardLike = { name: string; slug: string | null; was?: string };
export type RecordLike = {
  name: string;
  month: string | null;
  host: RecordBoardLike;
  opponents: RecordBoardLike[];
  winner: { slug: string | null } | null;
  result: string | null;
  format: string | null;
};
export type SiteSeriesLike = { key?: string; name: string; host: string; opponents: string[]; winner: string | null; drawn?: boolean; format?: string | null };

export type SeriesTrophy = { id: string; name: string; format: string | null; against: string[]; score: string | null; month: string | null; source: 'record' | 'site' };
export function seriesTrophies(input: { slug: string; records?: RecordLike[]; site?: SiteSeriesLike[]; nameOf?: (slug: string) => string }): SeriesTrophy[];

export type TournamentLike = { name: string; kind: string; champions?: string; runnersUp?: string; fairPlay?: string };
export type TournamentMedal = { tournament: string; kind: string; result: 'Runners-up' | 'Fair play' };
export function tournamentCabinet(input: { boardName: string; tournaments?: TournamentLike[] }): { trophies: { tournament: string; kind: string }[]; medals: TournamentMedal[] };
