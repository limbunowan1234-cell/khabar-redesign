import type { Metadata } from 'next';
import HomeClient from './HomeClient';
import OrgJsonLd from '@/components/OrgJsonLd';
import { truncateChars, truncateWords } from '@/lib/textPreview';
import { getFeed } from '@/lib/feed';
import type { BulletinVideo } from '@/components/GorkhaTVSection';
import { STATIONS, toStationStory, type StationData } from '@/lib/stations';
import type { HomeAppeal } from '@/components/HomeAppeals';
import { fetchTracker, type Tracker } from '@/lib/trackers';
import { fetchHomeSports } from '@/lib/sports';

const SITE = 'https://khabardarjeeling.in';
// Week 6 of the Cloudflare migration (see cloudflare/README.md).
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

// Served from Vercel's cache and regenerated in the background at most once
// every 15 minutes (publishing refreshes it sooner, see app/api/revalidate).
// No fetch below may use a shorter time, or it shortens the whole page's.
// Reading headers() (the old user-agent sniff) forced a full
// server render on every request -- ~2s TTFB, Cache-Control: no-store.
export const revalidate = 900;

export const metadata: Metadata = {
  // absolute: skips the layout's "%s | Khabar Darjeeling" template so the brand isn't repeated.
  title: { absolute: 'Darjeeling News Today: Kalimpong, Kurseong, Siliguri & Gorkha News | Khabar Darjeeling' },
  description: 'Latest news from Darjeeling, Kalimpong, Kurseong, Mirik, Siliguri and the Gorkha community - politics, sports, culture, tea gardens, tourism and more.',
  alternates: { canonical: SITE },
};

function clean(text: string, max = 160): string {
  if (!text) return '';
  return truncateChars(text.replace(/<[^>]*>/g, ' '), max);
}

// Only what the home page shows: the whole story body was most of the page's weight.
// The browser loads the full list itself once the page is open (app/HomeClient.tsx).
const toHomeCard = (a: any) => ({
  $id: a.$id,
  $createdAt: a.$createdAt,
  publishedAt: a.publishedAt,
  slug: a.slug,
  title: a.title,
  category: a.category,
  genre: a.genre,
  locationDistrict: a.locationDistrict,
  location: a.location,
  imageFileId: a.imageFileId,
  youtube_id: a.youtube_id,
  submitterName: a.submitterName,
  authorName: a.authorName,
  isBreaking: a.isBreaking,
  isFeatured: a.isFeatured,
  wordCount: a.wordCount,
  // the longest preview on the page is 65 words
  content: truncateWords(a.content || a.summary || '', 66),
});

async function fetchLatestArticles(): Promise<any[]> {
  const { documents } = await getFeed('limit=30');
  return documents.map(toHomeCard);
}

// GorkhaTV (gorkhatv.site) is the same publisher's YouTube discovery
// platform for Darjeeling-region creators. Its /api/genre/news endpoint
// has no CORS header, so this has to be a server-side fetch, not a
// client-side one from GorkhaTVSection.
async function fetchBulletinVideos(): Promise<BulletinVideo[]> {
  try {
    const res = await fetch('https://gorkhatv.site/api/genre/news', { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const data = await res.json();
    const trending = (data.trending || []).slice(0, 4);
    const latest = (data.latest || []).slice(0, 6);
    const seen = new Set<string>();
    const merged: any[] = [];
    for (const v of [...trending, ...latest]) {
      if (!v?.youtube_video_id || seen.has(v.youtube_video_id)) continue;
      seen.add(v.youtube_video_id);
      merged.push(v);
    }
    return merged.slice(0, 10).map((v: any) => ({
      id: v.id,
      youtubeId: v.youtube_video_id,
      title: v.title,
      channel: v.channel_name || 'GorkhaTV',
      location: v.location || '',
      thumbnail: v.thumbnail_url || ('https://i.ytimg.com/vi/' + v.youtube_video_id + '/hqdefault.jpg'),
      viewCount: v.view_count || 0,
    }));
  } catch {
    return [];
  }
}

// The home page "line" shows each area's own latest stories, including quiet areas that
// would never appear in the newest-30 list.
async function fetchStationData(): Promise<StationData> {
  const entries = await Promise.all(STATIONS.map(async (s) => {
    const { documents, total } = await getFeed('district=' + encodeURIComponent(s.name) + '&limit=8');
    return [s.name, { total, stories: documents.map(toStationStory) }] as const;
  }));
  return Object.fromEntries(entries);
}

// Open Family Reunion appeals (only cases switched public with consent).
async function fetchAppeals(): Promise<HomeAppeal[]> {
  try {
    const res = await fetch((process.env.NEXT_PUBLIC_WORKER_API || WORKER_URL) + '/reunion/public', { next: { revalidate: 900 } });
    if (!res.ok) return [];
    const data = await res.json();
    return data.appeals || [];
  } catch {
    return [];
  }
}

// Live news trackers (only ones an editor has switched on for the home page).
async function fetchTrackers(): Promise<Tracker[]> {
  const data = await fetchTracker('/home', 900);
  return data?.trackers || [];
}

export default async function Page() {
  const [articles, bulletinVideos, stationData, appeals, trackers, sports] = await Promise.all([fetchLatestArticles(), fetchBulletinVideos(), fetchStationData(), fetchAppeals(), fetchTrackers(), fetchHomeSports()]);

  const itemListJsonLd = articles.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    itemListElement: articles.slice(0, 20).map((a: any, i: number) => ({
      '@type': 'ListItem',
      position: i + 1,
      url: SITE + '/article/' + (a.slug || a.$id),
      name: a.title,
    })),
  } : null;

  return (
    <>
      <OrgJsonLd />
      {itemListJsonLd && (
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }} />
      )}

      {/* SEO content block - crawlable by search engines, visually hidden (content matches page purpose) */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: '1px', height: '1px', padding: 0, margin: '-1px', overflow: 'hidden', clip: 'rect(0,0,0,0)', whiteSpace: 'nowrap', border: 0 }} aria-hidden="false">
        <h1>Khabar Darjeeling - Latest News from Darjeeling and the Gorkha Community</h1>
        <p>Comprehensive news coverage of Darjeeling, Kalimpong, Kurseong, Mirik, Siliguri and West Bengal - politics, sports, culture, tea gardens, tourism and more.</p>
        <h2>Latest News</h2>
        <ul>
          {articles.map((a: any) => (
            <li key={a.$id}>
              <a href={SITE + '/article/' + (a.slug || a.$id)}>
                <h3>{a.title}</h3>
              </a>
              <p>{clean(a.content || a.summary || '')}</p>
              <span>{a.category || 'News'}</span>
            </li>
          ))}
        </ul>
      </div>

      <HomeClient initialArticles={articles} initialIsMobile={true} bulletinVideos={bulletinVideos} stationData={stationData} appeals={appeals} trackers={trackers} sports={sports} />
    </>
  );
}
