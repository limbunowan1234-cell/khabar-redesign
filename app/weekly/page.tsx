import type { Metadata } from 'next';
import { Suspense } from 'react';
import WeeklyClient from './WeeklyClient';

const SITE = 'https://khabardarjeeling.in';
// Week 5 of the Cloudflare migration (see cloudflare/README.md).
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

// weeklyIssue is a string (weekly_issue is a TEXT column in D1) -- typed
// that way here, matching WeeklyClient.tsx's props.
async function fetchWeeklyData(): Promise<{ articles: any[]; allIssues: string[]; currentIssue: string | null }> {
  try {
    const res = await fetch(WORKER_URL + '/articles?limit=500', { next: { revalidate: 300 } });
    if (!res.ok) return { articles: [], allIssues: [], currentIssue: null };
    const data = await res.json();
    const docs = (data.documents || []).filter((d: any) => d.weeklyLive);

    const issueNumbers = Array.from(new Set(docs.map((d: any) => d.weeklyIssue).filter(Boolean))).sort((a: any, b: any) => Number(b) - Number(a)) as string[];
    const currentIssue = issueNumbers[0] || null;
    const articles = docs.filter((d: any) => d.weeklyIssue === currentIssue);

    return { articles, allIssues: issueNumbers, currentIssue };
  } catch {
    return { articles: [], allIssues: [], currentIssue: null };
  }
}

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
