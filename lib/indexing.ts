// Which pages we ask search engines to index.
//
// AdSense rejected the site for "Low-value content" (December 2026). Thin pages stay readable and
// linked on the site, but get "noindex, follow", are left out of the sitemaps and carry no ads.
// Pages and sitemaps must use the same rule from this file so they never contradict each other.

export const MIN_ARTICLE_WORDS = 150;
export const MIN_PHOTO_STORY_WORDS = 50;
export const MIN_SECTION_ARTICLES = 5; // region and genre listing pages
export const MIN_CAPTION_CHARS = 100; // photo pages

export function wordCount(text: unknown): number {
  return String(text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*_>`|~-]+/g, ' ')
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

export function isThinArticle(a: any): boolean {
  if (!a) return true;
  if (a.kind === 'flash') return true; // flash posts are a few lines by design
  if (a.genre === 'Poetry') return false; // a short poem is complete, original work
  const words = wordCount(a.content || a.summary);
  // photo stories carry their value in the pictures, but still need some telling
  if ((a.galleryImageIds?.length || 0) >= 3 && words >= MIN_PHOTO_STORY_WORDS) return false;
  return words < MIN_ARTICLE_WORDS;
}

export function isThinPhoto(p: any): boolean {
  return String(p?.caption || '').trim().length < MIN_CAPTION_CHARS;
}

export const NOINDEX = { index: false, follow: true } as const;
