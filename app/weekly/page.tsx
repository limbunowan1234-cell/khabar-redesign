import type { Metadata } from 'next';
import { Suspense } from 'react';
import WeeklyClient from './WeeklyClient';
import { unstable_cache } from 'next/cache';
import { FEED_TAG, LIST_SECONDS, getWorkerJson, orEmptyAtBuild, stripViews } from '@/lib/feed';

const SITE = 'https://khabardarjeeling.in';
export const revalidate = 900;

// weeklyIssue is a string (weekly_issue is a TEXT column in D1) -- typed
// that way here, matching WeeklyClient.tsx's props.
// Only the current issue is cached: the 500 full stories it is picked from are too big to cache.
const readWeekly = unstable_cache(
  async () => {
    const data = await getWorkerJson('/articles?limit=500');
    const docs = ((data?.documents || []) as any[]).filter((d) => d.weeklyLive);

    const allIssues = Array.from(new Set(docs.map((d: any) => d.weeklyIssue).filter(Boolean))).sort((a: any, b: any) => Number(b) - Number(a)) as string[];
    const currentIssue = allIssues[0] || null;
    const articles = docs.filter((d: any) => d.weeklyIssue === currentIssue).map(stripViews);

    return { articles, allIssues, currentIssue };
  },
  ['weekly'],
  { revalidate: LIST_SECONDS, tags: [FEED_TAG] },
);
const fetchWeeklyData = () => orEmptyAtBuild(readWeekly(), { articles: [] as any[], allIssues: [] as string[], currentIssue: null as string | null });

export async function generateMetadata(): Promise<Metadata> {
  const { currentIssue } = await fetchWeeklyData();
  const title = currentIssue
    ? 'Khabar Darjeeling Weekly - Issue ' + String(currentIssue).padStart(2, '0')
    : 'Khabar Darjeeling Weekly';
  const description = 'Khabar Darjeeling Weekly - the digital newspaper edition featuring the best stories from Darjeeling, Kalimpong, Kurseong and the Gorkha community, published every Sunday.';
  return {
    title,
    description,
    alternates: { canonical: SITE + '/weekly' },
    // a re-packaging of stories that have their own pages; the reader is drawn in the browser
    robots: { index: false, follow: true },
    openGraph: { title, description, url: SITE + '/weekly', siteName: 'Khabar Darjeeling' },
  };
}

export default async function Page() {
  const { articles, allIssues, currentIssue } = await fetchWeeklyData();
  return (
    <Suspense fallback={<div />}>
      <WeeklyClient initialArticles={articles} initialAllIssues={allIssues} initialCurrentIssue={currentIssue} />
    </Suspense>
  );
}
