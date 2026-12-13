import type { HistoryEvent } from './boardHistory.mjs';
export type RaceFrame = { at: number; counts: Record<string, number> };
export function raceFrames(events: HistoryEvent[], options?: { measure?: 'won' | 'played'; stepDays?: number }): { frames: RaceFrame[]; names: Record<string, string>; undated: number; max: number };
export function topOf(frame: RaceFrame | undefined, n: number, names: Record<string, string>): { slug: string; name: string; count: number }[];
export function captionFor(prev: RaceFrame | undefined, cur: RaceFrame | undefined, names: Record<string, string>): string | null;
export function latestResults(events: HistoryEvent[], n?: number): { id: string; text: string; detail: string; a: string | null; b: string | null }[];
