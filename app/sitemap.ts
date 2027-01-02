import { isThinArticle, isThinPhoto, MIN_SECTION_ARTICLES } from '@/lib/indexing';
import type { MetadataRoute } from 'next';
import { TOPICS } from '@/lib/topics';
import { allMonths, ymSlug } from '@/lib/patro/data';
import { REGIONS as STAY_REGIONS } from '@/lib/stays';
const SITE = 'https://khabardarjeeling.in';
// Week 6+43 of the Cloudflare migration (see cloudflare/README.md).
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';
// Keep in sync with GENRES in app/genre/[name]/page.tsx and REGIONS in
// app/region/[name]/page.tsx (same slug rule as their slugify()).
const GENRES = ['Voice of People', 'Poetry', 'Editorial', 'Tourism', 'Politics', 'Culture', 'Health', 'Education', 'Technology', 'Sports', 'Business'];
const REGIONS = ['Darjeeling', 'Kalimpong', 'Kurseong', 'Mirik', 'Siliguri', 'West Bengal', 'Sikkim', 'National', 'World'];
const slugify = (name: string) => name.toLowerCase().replace(/\s+/g, '-');
async function getArticles(): Promise<any[]> {
  try {
    const res = await fetch(WORKER_URL + '/articles?limit=1000', { next: { revalidate: 3600 } });
    if (!res.ok) { console.error('sitemap: articles fetch returned', res.status); return []; }
    const data = await res.json();
    return data.documents || [];
  } catch (err) {
    console.error('sitemap: articles fetch failed:', err);
    return [];
  }
}
async function getPhotos(): Promise<any[]> {
  try {
    const res = await fetch(WORKER_URL + '/photography?limit=200', { next: { revalidate: 3600 } });
    if (!res.ok) { console.error('sitemap: photography fetch returned', res.status); return []; }
    const data = await res.json();
    return data.documents || [];
  } catch (err) {
    console.error('sitemap: photography fetch failed:', err);
    return [];
  }
}
// Each tournament page plus every match that has been played or is live.
async function sportsUrls(): Promise<MetadataRoute.Sitemap> {
  try {
    const res = await fetch(WORKER_URL + '/sports', { next: { revalidate: 3600 } });
    if (!res.ok) return [];
    const { tournaments = [] } = await res.json();
    const out: MetadataRoute.Sitemap = [];
    for (const t of tournaments) {
      out.push({ url: SITE + '/sports/' + t.slug, lastModified: new Date(t.updatedAt || Date.now()), changeFrequency: 'daily', priority: 0.7 });
      const r = await fetch(WORKER_URL + '/sports/' + encodeURIComponent(t.slug), { next: { revalidate: 3600 } });
      if (!r.ok) continue;
      const d = await r.json();
      for (const m of d.matches || []) {
        if (m.status !== 'ft' && m.status !== 'live') continue;
        out.push({ url: SITE + '/sports/' + t.slug + '/match/' + m.matchNo, lastModified: new Date(m.updatedAt || Date.now()), changeFrequency: 'weekly', priority: 0.5 });
      }
    }
    return out;
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [articles, photos] = await Promise.all([getArticles(), getPhotos()]);
  const articleUrls: MetadataRoute.Sitemap = articles.filter((a: any) => !isThinArticle(a)).map((a: any) => ({
    url: SITE + '/article/' + (a.slug || a.$id),
    lastModified: new Date(a.$updatedAt || a.publishedAt || a.$createdAt || Date.now()),
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }));
  const photoUrls: MetadataRoute.Sitemap = photos.filter((p: any) => !isThinPhoto(p)).map((p: any) => ({
    url: SITE + '/hills-in-frame/' + p.$id,
    lastModified: new Date(p.$updatedAt || p.$createdAt || Date.now()),
    changeFrequency: 'weekly' as const,
    priority: 0.5,
  }));
  const staticUrls: MetadataRoute.Sitemap = [
    { url: SITE, lastModified: new Date(), changeFrequency: 'hourly' as const, priority: 1 },
    { url: SITE + '/contest', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.6 },
    { url: SITE + '/nepali-bhasa-diwas', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.7 },
    { url: SITE + '/hills-in-frame', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.6 },
    { url: SITE + '/stays', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.6 },
    ...STAY_REGIONS.map((r) => ({ url: SITE + '/stays/' + r.id, lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.5 })),
    { url: SITE + '/property', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.6 },
    { url: SITE + '/service-desk', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.7 },
    { url: SITE + '/markets', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.6 },
    { url: SITE + '/calendar/converter', lastModified: new Date(), changeFrequency: 'monthly' as const, priority: 0.5 },
    { url: SITE + '/calendar', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.6 },
    ...allMonths().map((m) => ({ url: SITE + '/calendar/' + ymSlug(m.year, m.month), lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.5 })),
    { url: SITE + '/ghumti', lastModified: new Date(), changeFrequency: 'hourly' as const, priority: 0.7 },
    { url: SITE + '/ghumti/privacy', lastModified: new Date(), changeFrequency: 'yearly' as const, priority: 0.2 },
    { url: SITE + '/sports', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.7 },
    { url: SITE + '/apps', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.5 },
    { url: SITE + '/bring-anmol-home', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.7 },
    { url: SITE + '/play/simon-speed', lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.5 },
    { url: SITE + '/play/outwit', lastModified: new Date(), changeFrequency: 'weekly' as const, priority: 0.5 },
    { url: SITE + '/about', lastModified: new Date(), changeFrequency: 'monthly' as const, priority: 0.4 },
    { url: SITE + '/contact', lastModified: new Date(), changeFrequency: 'monthly' as const, priority: 0.3 },
  ];
  const sectionUrls: MetadataRoute.Sitemap = [
    ...REGIONS.filter((r) => articles.filter((a: any) => a.locationDistrict === r).length >= MIN_SECTION_ARTICLES).map((r) => ({ url: SITE + '/region/' + slugify(r), lastModified: new Date(), changeFrequency: 'hourly' as const, priority: 0.8 })),
    ...GENRES.filter((g) => articles.filter((a: any) => a.genre === g).length >= MIN_SECTION_ARTICLES).map((g) => ({ url: SITE + '/genre/' + slugify(g), lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.7 })),
    ...TOPICS.map((t) => ({ url: SITE + '/topic/' + t.slug, lastModified: new Date(), changeFrequency: 'daily' as const, priority: 0.7 })),
  ];
  return [...staticUrls, ...sectionUrls, ...(await sportsUrls()), ...articleUrls, ...photoUrls];
}