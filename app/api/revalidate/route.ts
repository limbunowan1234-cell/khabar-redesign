import { createHash, timingSafeEqual } from 'node:crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';
import { FEED_TAG, articleTag } from '@/lib/feed';

// POST /api/revalidate  -- rebuild the pages affected by a change, straight away.
//
//   header  x-revalidate-secret: <REVALIDATE_SECRET>
//   body    {"kind":"article","id":"...","slug":"..."}   published or edited a story
//           ...plus "removed": true when it was deleted or unpublished
//           {"kind":"sports" | "trackers" | "roads" | "apps"}
//
// Meant to be called by the Cloudflare Worker after a successful write. Without the
// REVALIDATE_SECRET environment variable the route stays off and pages refresh on their timers.

const KINDS = ['article', 'sports', 'trackers', 'roads', 'apps'] as const;

const digest = (s: string) => createHash('sha256').update(s).digest();

export async function POST(req: Request) {
  const secret = process.env.REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ error: 'Revalidation is not set up' }, { status: 503 });
  if (!timingSafeEqual(digest(req.headers.get('x-revalidate-secret') || ''), digest(secret))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const kind = KINDS.find((k) => k === body?.kind);
  if (!kind) return NextResponse.json({ error: 'Unknown kind' }, { status: 400 });

  const tags: string[] = kind === 'article' ? [FEED_TAG] : [kind];
  if (kind === 'article') {
    for (const ref of [body.id, body.slug]) if (typeof ref === 'string' && ref) tags.push(articleTag(ref));
    revalidatePath('/sitemap.xml');
    // A story taken down must also leave the related cards on other articles.
    if (body.removed === true) tags.push('related');
  }
  // expire: 0 -- the next visitor gets the new page, not the old one one more time.
  for (const tag of tags) revalidateTag(tag, { expire: 0 });

  return NextResponse.json({ revalidated: tags });
}
