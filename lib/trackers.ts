// News trackers (cloudflare/src/routes/trackers.ts): shared types and helpers
// for the home page card, the /track/<slug> page and the article banner.

export const TRACKER_API = process.env.NEXT_PUBLIC_WORKER_API || 'https://khabar-worker.limbunowan1234.workers.dev';

export interface TrackerUpdate {
  id: string; happenedOn: string; headline: string; body: string | null; sources: string | null;
  articleId: string | null; articleSlug: string | null; day: number | null;
  origin: 'staff' | 'auto_article' | 'auto_news'; sourceUrl: string | null;
}
export interface TrackerArticle { id: string; slug: string; title: string; sideHeader: string | null; publishedAt: string; imageFileId: string | null; district: string | null; genre: string | null }
export interface Tracker {
  id: string; slug: string; title: string; summary: string | null; status: 'live' | 'ended';
  startedOn: string | null; endedOn: string | null; counterLabel: string | null; matchTerms: string[];
  imageFileId: string | null; showOnHome: boolean; autoUpdate: boolean; newsQuery: string | null; lastAutoRun: string | null;
  day: number | null; dayAsOf: string | null; latest: TrackerUpdate | null; articleCount?: number;
  updates?: TrackerUpdate[]; recent?: TrackerUpdate[]; articles?: TrackerArticle[];
}

export async function fetchTracker(path: string, revalidate = 600): Promise<any | null> {
  try {
    const res = await fetch(TRACKER_API + '/trackers' + path, { next: { revalidate, tags: ['trackers'] } });
    return res.ok ? res.json() : null;
  } catch {
    return null;
  }
}

export const trackerPath = (slug: string) => '/track/' + slug;

// "Day 9 of the hunger strike" -- counted only to the newest entry.
export function dayText(t: Pick<Tracker, 'day' | 'counterLabel'>): string | null {
  return t.day ? `Day ${t.day}${t.counterLabel ? ' ' + t.counterLabel : ''}` : null;
}

export function fmtDay(d: string | null | undefined, withYear = false): string {
  if (!d) return '';
  const x = new Date(d + 'T00:00:00Z');
  return isNaN(x.getTime()) ? d : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' });
}

export const ORIGIN_LABEL: Record<string, string> = {
  staff: 'Khabar Darjeeling desk',
  auto_article: 'Our report',
  auto_news: 'Auto-update · outside report',
};
