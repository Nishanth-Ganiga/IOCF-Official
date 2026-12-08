export const FRANCHISE_LEAGUES: { id: string; name: string; short: string }[];
export const leagueOf: (id: string | undefined) => { id: string; name: string; short: string } | null;
export const REGISTRATION: { opens: string; closes: string; opensLabel: string; closesLabel: string };
export function registrationState(t: number): 'before' | 'open' | 'closed';
export const registrationNotice: (state: string) => string;
export function overlapProblem(keys: string[] | undefined, taken: Map<string, string>, names: Map<string, string>): string | null;
export const REG_STATUSES: { id: string; label: string }[];
export function registrationProblem(keys: string[] | undefined, roster: { key: string; name: string }[], opts?: { submitting?: boolean }): string | null;
