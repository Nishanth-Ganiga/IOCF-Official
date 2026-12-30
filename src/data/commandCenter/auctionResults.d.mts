export const RESULT_RULES: { squadSize: number; squadMax: number; auctionPicks: number; auctionMax: number; auctionPurse: number; basePrice: number; preAuction: { captain: number; direct: number; marquee: number }; packageDeduction: number };
export const PRE_AUCTION_TOTAL: number;
export const SALE_STATUSES: string[];
export function saleProblem(x: { team: { slot: number; name: string } | undefined; sales: { slot: number; playerKey: string; playerBoard: string; price: number; status: string }[]; player: { key: string; board: string } | undefined; price: number; placed: Set<string>; pool: Set<string> }): string | null;
export const EXTRA_SIGNING: { league: string; perTeam: number; credits: number };
export function extraProblem(a: { league: string; team?: { name: string }; extras: number; sold: number; spent?: number; player?: { key: string; board: string }; placed: Set<string>; pool: Set<string>; taken: Set<string> }): string | null;
export function extraWindow(regState: string, auctionDate: string | null | undefined, t: number): { open: boolean; state: 'before' | 'open' | 'ended'; notice: string | null };
export function teamFigures(sales: { price: number }[], extras?: number): { picks: number; spent: number; left: number; placesLeft: number; canBuy: number };
export function earnedCredits<T extends { board: string; amount: number }>(lines: T[]): { board: string; amount: number; lines: T[] }[];
