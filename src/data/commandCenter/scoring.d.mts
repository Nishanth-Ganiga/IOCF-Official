export type Note = { code: string; text: string };
export function normalizeBowling(raw: string, n?: number, opts?: { minZeros?: number }): { digits: number[]; notes: Note[]; violation: boolean };
export function normalizeBatting(raw: string, n?: number, opts?: { minZeros?: number }): { digits: number[]; notes: Note[]; violation: boolean };
