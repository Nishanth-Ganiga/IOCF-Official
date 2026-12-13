export const UMPIRE_PICKS: { perMonth: number };
export const UMPIRE_PICK_MESSAGE: string;
export function matchMonths(dates: (string | undefined)[] | undefined, matches: number): (string | null)[];
export type PickProblem = { match: number; id: string | null; message: string; missing: boolean };
export function umpirePickProblems(input: {
  picks: (string | null | undefined)[] | undefined;
  dates: (string | undefined)[] | undefined;
  matches: number;
  playing: string[];
  used?: { id: string; month: string | null }[];
  umpires: { id: string; board: string }[];
  perMonth?: number;
}): PickProblem[];
