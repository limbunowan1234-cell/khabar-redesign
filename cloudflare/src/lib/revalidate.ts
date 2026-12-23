import type { Context, Next } from 'hono';

// Tells the website to rebuild the affected pages as soon as something changes, instead of waiting
// for their timers (app/api/revalidate on the Next.js side). Off until the REVALIDATE_SECRET secret
// is set on both sides. A failed call is only logged: the pages still refresh on their timers.

const ENDPOINT = 'https://khabardarjeeling.in/api/revalidate';

export type Change = { kind: 'article' | 'sports' | 'trackers' | 'roads' | 'apps'; id?: string; slug?: string; removed?: boolean };

export async function notifySite(secret: string | undefined, change: Change): Promise<void> {
  if (!secret) return;
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-revalidate-secret': secret },
      body: JSON.stringify(change),
    });
    if (!res.ok) console.error('revalidate failed', change.kind, res.status);
  } catch (err) {
    console.error('revalidate failed', change.kind, err);
  }
}

// Writes that change a public page. Likes, views, comments, uploads and submissions still waiting
// for approval are left out on purpose.
const SECTIONS: [RegExp, Change['kind']][] = [
  [/^\/sports\/(?!admin\/(unlock|access|upload|staff)$)/, 'sports'],
  [/^\/trackers\/admin(\/|$)/, 'trackers'],
  [/^\/roads(\/|$)/, 'roads'],
  [/^\/ghumti\/admin\//, 'roads'],
  [/^\/downloads(\/(?!(upload|submit)$)[^/]+)?$/, 'apps'],
];

const STORY = /^\/(?:articles|reunion\/case-articles)\/([^/]+)(\/status)?$/;
const CONSENT = /^\/reunion\/consents\/([^/]+)\/withdraw$/;

type Story = { id: string; slug: string | null };

// The stories a request is about, or null if it is not about stories. Run before the handler:
// after a delete or a withdrawal there is nothing left to look up.
async function storiesFor(db: D1Database, method: string, path: string): Promise<Story[] | null> {
  if (path === '/articles') return method === 'POST' ? [] : null;

  const consent = CONSENT.exec(path);
  if (consent) {
    const { results } = await db
      .prepare("SELECT a.id, a.slug FROM articles a JOIN reunion_case_consents k ON k.case_id = a.reunion_case_id WHERE k.id = ? AND a.status = 'published'")
      .bind(decodeURIComponent(consent[1]))
      .all<Story>();
    return results;
  }

  const story = STORY.exec(path);
  if (!story) return null;
  const id = decodeURIComponent(story[1]);
  const row = await db.prepare('SELECT id, slug FROM articles WHERE id = ?').bind(id).first<Story>();
  return [row || { id, slug: null }];
}

export async function revalidateSite(c: Context<any>, next: Next) {
  const secret: string | undefined = c.env.REVALIDATE_SECRET;
  const method = c.req.method;
  if (!secret || method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return next();

  const path = new URL(c.req.url).pathname;
  // A failed lookup must never fail the write itself.
  const stories = await storiesFor(c.env.DB, method, path).catch(() => null);
  await next();
  if (!c.res.ok) return;

  let changes: Change[] = [];
  if (stories) {
    // Hono keeps the parsed body, so reading it again after the handler is safe.
    const body: any = method === 'DELETE' ? null : await c.req.json().catch(() => null);
    if (path === '/articles') {
      changes = [{ kind: 'article', id: body?.id, slug: body?.slug }];
    } else {
      // Deleted, withdrawn or moved out of "published": it has to leave other pages too.
      const removed = method === 'DELETE' || CONSENT.test(path) || (!!body?.status && body.status !== 'published');
      changes = stories.map((s) => ({ kind: 'article' as const, id: s.id, slug: s.slug || undefined, ...(removed && { removed }) }));
    }
  } else {
    const section = SECTIONS.find(([pattern]) => pattern.test(path));
    if (section) changes = [{ kind: section[1] }];
  }
  if (changes.length) c.executionCtx.waitUntil(Promise.all(changes.map((change) => notifySite(secret, change))));
}
