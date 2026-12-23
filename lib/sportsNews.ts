// Sports stories for the sports pages. Server only (it uses next/cache), which is why it is not in
// lib/sports.ts: the live-scoring screen imports that one in the browser.
import { unstable_cache } from 'next/cache';
import { FEED_TAG, LIST_SECONDS, getFeed, getWorkerJson } from '@/lib/feed';
import { toNews, tournamentKey, type NewsItem } from '@/lib/sports';

// Latest stories filed under the Sports genre.
export async function fetchSportsNews(limit = 9): Promise<NewsItem[]> {
  try {
    return (await getFeed('genre=Sports&limit=' + limit)).documents.map(toNews);
  } catch {
    return [];
  }
}

export async function fetchTournamentNews(name: string, limit = 6): Promise<NewsItem[]> {
  const key = tournamentKey(name).toLowerCase();
  if (key.length < 4) return [];
  // Only the matches are cached: the 300 full stories are far too big to store on every refresh.
  const read = unstable_cache(
    async () => {
      const data = await getWorkerJson('/articles?limit=300');
      return ((data?.documents || []) as any[]).filter((a) => (String(a.title || '') + ' ' + String(a.content || '')).toLowerCase().includes(key)).slice(0, limit).map(toNews);
    },
    ['tournament-news', key, String(limit)],
    { revalidate: LIST_SECONDS, tags: [FEED_TAG] },
  );
  return read().catch(() => []);
}
