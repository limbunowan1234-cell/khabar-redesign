import { unstable_cache } from 'next/cache';

// Cached reads from the Worker for server pages.
//
// Vercel bills an ISR write only when a rebuilt page or cached value differs from the stored one.
// A story's view count goes up with every reader, so leaving it in made almost every rebuild
// "new". Everything cached here has `views` removed; pages that show counts get them in the browser.

export const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

// Publishing or editing calls /api/revalidate, which expires these tags straight away. The times
// below are only the fallback for when that call does not happen.
export const FEED_TAG = 'feed';
export const articleTag = (idOrSlug: string) => 'article:' + idOrSlug;

export const LIST_SECONDS = 900;
// A day: the Worker asks for a rebuild as soon as a story changes, so this is only the fallback.
export const ARTICLE_SECONDS = 86400;

export function stripViews<T extends Record<string, any>>(a: T): T {
  const rest = { ...a };
  delete rest.views;
  return rest;
}

// null means "no such thing". A server or network failure throws instead, so it is never cached
// and Vercel keeps serving the last good copy of the page.
export async function getWorkerJson(path: string): Promise<any | null> {
  const res = await fetch(WORKER_URL + path, { cache: 'no-store' });
  if (res.status === 429 || res.status >= 500) throw new Error('Worker returned ' + res.status + ' for ' + path);
  return res.ok ? res.json() : null;
}

// A Worker hiccup during `next build` must not fail the deploy. At run time the error goes up.
export async function orEmptyAtBuild<T>(value: Promise<T>, empty: T): Promise<T> {
  try {
    return await value;
  } catch (e) {
    if (process.env.NEXT_PHASE === 'phase-production-build') return empty;
    throw e;
  }
}

// One /articles query: card fields (body cut to an excerpt, plus wordCount) and no view counts.
export function getFeed(query: string, revalidate = LIST_SECONDS, tag = FEED_TAG): Promise<{ documents: any[]; total: number }> {
  const read = unstable_cache(
    async () => {
      const data = await getWorkerJson('/articles?' + query + '&fields=card');
      const documents: any[] = (data?.documents || []).map(stripViews);
      return { documents, total: Number(data?.total) || documents.length };
    },
    ['feed', tag, query],
    { revalidate, tags: [tag] },
  );
  return orEmptyAtBuild(read(), { documents: [], total: 0 });
}

// One story with its full text, by id or slug.
export async function getArticle(idOrSlug: string): Promise<any | null> {
  const path = '/articles/' + encodeURIComponent(idOrSlug);
  const tags = [articleTag(idOrSlug)];
  const cached = await unstable_cache(
    async () => {
      const a = await getWorkerJson(path);
      return a ? stripViews(a) : null;
    },
    ['article', idOrSlug],
    { revalidate: ARTICLE_SECONDS, tags },
  )();
  if (cached) return cached;
  // "Not found" may only mean "not approved yet", so ask again on a 5-minute clock, not an hourly one.
  const res = await fetch(WORKER_URL + path, { next: { revalidate: 300, tags } });
  return res.ok ? stripViews(await res.json()) : null;
}
