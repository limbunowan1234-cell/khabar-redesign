import type { Metadata } from 'next';
import ProfileClient from './ProfileClient';
import { unstable_cache } from 'next/cache';
import { getWorkerJson } from '@/lib/feed';

// Week 8 of the Cloudflare migration (see cloudflare/README.md).
// ProfileClient reloads the profile and stories in the browser, so this server copy can be a day old.
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

export const revalidate = 86400;
// Built on first visit, then served from the cache.
export function generateStaticParams() {
  return [];
}

// The two top-10 lists, worked out once a day for all profiles. Before this, every profile view
// downloaded every story (over 2 MB, too big for Next to cache) to work them out again.
const readRanks = unstable_cache(
  async () => {
    const data = await getWorkerJson('/articles?limit=1000&fields=min');
    const all: any[] = data?.documents || [];
    const totals: Record<string, number> = {};
    for (const a of all) if (a.submitterId) totals[a.submitterId] = (totals[a.submitterId] || 0) + (a.views || 0);
    return {
      writers: Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([id]) => id),
      contest: all.filter((a) => a.isContestEntry).sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10).map((a) => a.submitterId as string),
    };
  },
  ['writer-ranks'],
  { revalidate: 86400 },
);

async function fetchProfileData(userId: string): Promise<{ profile: any; articles: any[]; writerRank: number | null; contestRank: number | null }> {
  try {
    const profileRes = await fetch(WORKER_URL + '/profiles/' + encodeURIComponent(userId), { next: { revalidate: 86400 } });
    const profile = profileRes.ok ? await profileRes.json() : null;

    const articlesRes = await fetch(WORKER_URL + '/articles?submitterId=' + encodeURIComponent(userId) + '&limit=50&fields=card', { next: { revalidate: 86400 } });
    const articlesData = articlesRes.ok ? await articlesRes.json() : { documents: [] };
    const articles = articlesData.documents || [];

    let writerRank: number | null = null;
    let contestRank: number | null = null;
    try {
      const ranks = await readRanks();
      const wIdx = ranks.writers.indexOf(userId);
      if (wIdx !== -1) writerRank = wIdx + 1;
      const cIdx = ranks.contest.indexOf(userId);
      if (cIdx !== -1) contestRank = cIdx + 1;
    } catch {}

    return { profile, articles, writerRank, contestRank };
  } catch {
    return { profile: null, articles: [], writerRank: null, contestRank: null };
  }
}

export async function generateMetadata({ params }: { params: Promise<{ userId: string }> }): Promise<Metadata> {
  const { userId } = await params;
  const { profile, articles } = await fetchProfileData(userId);
  const name = profile?.displayName || articles[0]?.submitterName || 'Writer';
  const title = name + ' - Khabar Darjeeling';
  const description = 'Read articles and stories by ' + name + ' on Khabar Darjeeling, the digital home of Darjeeling news.';
  return {
    title,
    description,
    alternates: { canonical: 'https://khabardarjeeling.in/profile/' + userId },
    openGraph: {
      title,
      description,
      url: 'https://khabardarjeeling.in/profile/' + userId,
      siteName: 'Khabar Darjeeling',
      type: 'profile',
    },
  };
}

export default async function Page({ params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  const { profile, articles, writerRank, contestRank } = await fetchProfileData(userId);
  return <ProfileClient userId={userId} initialProfile={profile} initialArticles={articles} writerRank={writerRank} contestRank={contestRank} />;
}
