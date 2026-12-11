import { api } from './commandApi';

type SiteResults = Awaited<ReturnType<typeof api.seriesResults>>;

/**
 * The series announced on the site that have a result. Several cards on one page need this (the trophy cabinet, the streaks, the head to head),
 * so it is fetched once and shared for a minute (the server caches it for a minute as well). If the Command Center cannot be reached (for
 * example in the apps) the answer is empty and only the earlier IOCF records are used.
 */
const TTL = 60_000;
let cached: { at: number; promise: Promise<SiteResults> } | null = null;

export function loadSiteSeries(): Promise<SiteResults> {
  const now = Date.now();
  if (!cached || now - cached.at > TTL) {
    cached = { at: now, promise: api.seriesResults().catch(() => ({ series: [], meta: {} }) as SiteResults) };
  }
  return cached.promise;
}
