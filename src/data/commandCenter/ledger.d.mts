export const OPENING_LIMIT: number;
export const OVERDRAFT_LIMIT: number;
export const STADIUM: { cost: number; normalMax: number; approvedMax: number };
export const TRADE: { min: number; max: number };
export const LOCKED_KINDS: string[];
export function openingSplit(closing: number): { ok: true; available: number; locked: number } | { ok: false; problem: string };

export type LedgerLine = { board: string; account: 'available' | 'locked'; amount: number; kind: string; ref: string; at?: number; by?: string; note?: string };
export function lineProblem(line: unknown): string | null;
export function post(ledger: LedgerLine[], newLines: LedgerLine[]): { ledger: LedgerLine[]; added: LedgerLine[]; duplicates: LedgerLine[] };
export function balanceOf(ledger: LedgerLine[], board: string): { available: number; locked: number };
export function openingLines(board: string, closing: number, opts?: { at?: number; by?: string }): LedgerLine[];

export type ChargeSplit = { ok: true; fromLocked: number; fromAvailable: number } | { ok: false; problem: string };
export function chargeLockedFirst(input: { locked: number; available: number; cost: number }): ChargeSplit;
export function chargeLines(input: { board: string; kind: string; ref: string; split: { fromLocked: number; fromAvailable: number }; at?: number; by?: string; note?: string }): LedgerLine[];
export function refundLines(lines: LedgerLine[], opts: { ref: string; at?: number; by?: string }): LedgerLine[];
export function stadiumStatus(count: number): 'normal' | 'approval' | 'refused';

export function standing(available: number): { overdrawn: boolean; frozen: boolean };
export function maxLoss(series: { bet: number; host: string }, slug: string): number;
export function canJoinSeries(input: { available: number; exposure: number }): { ok: boolean; problem?: string };
export function canPayTrade(input: { available: number; price: number }): { ok: boolean; problem?: string };
export function settlementMoves(input: { bet: number; host: string; winner: string | null; boards: string[] }): { board: string; amount: number }[];

export const UMPIRE_FEES: Record<string, number>;
export const UMPIRE_LIMITS: { monthly: number; matchesPerDay: number };
export const SHORTFALL_LADDER: number[];
export const NO_SHOW: { board: number; feeMultiple: number };
export function umpireFee(input: { type: string; earnedThisMonth?: number; matchesToday?: number }): { pay: number; reason: string };
export function shortfallFine(input: { missing: number; consecutiveMonths: number }): number;
export function noShowPenalty(fee: number): number;

export function divideAwardFund(fund: number, matches: number): number[] | null;
export function splitMatchAward(amount: number): { mom: number; bat: number; bowl: number };
export function teamPrizeShares(total: number, squadSize: number): { each: number; captain: number } | null;
