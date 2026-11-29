import { Hono } from 'hono';
import { sniffImage } from './cdn';

// POST /partner-news/pahad -- automatic posting of community news from PAHAD (pahad.org).
//
// People send local news through pahad.org/submit-news. PAHAD's Website Administrator checks
// each story and approves it; on approval PAHAD POSTs it here and it is published on Khabar
// Darjeeling straight away (or held as pending_review when PAHAD_AUTO_PUBLISH = "false").
//
// Trust: the body must carry X-PAHAD-Signature: sha256=<hex HMAC-SHA256 of the raw body>,
// keyed with PAHAD_WEBHOOK_SECRET (the same value as NEWS_FEED_TOKEN on PAHAD's Vercel project).
// Nothing else is accepted. Contact details never arrive here -- PAHAD only sends the story, and
// the reporter's name only when they agreed to be credited.
//
// Idempotent: the article id is derived from PAHAD's submission id, so a retried or repeated
// delivery returns the existing article instead of creating a second one.

type Bindings = { DB: D1Database; IMAGES: R2Bucket; PAHAD_WEBHOOK_SECRET?: string; PAHAD_AUTO_PUBLISH?: string };

export const partnerNews = new Hono<{ Bindings: Bindings }>();

const SITE = 'https://khabardarjeeling.in';
const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const MAX_PHOTOS = 3;

// PAHAD's categories -> Khabar genres (app/post/page.tsx's list).
const GENRE: Record<string, string> = {
  'Local news': 'Voice of People', Community: 'Voice of People', Environment: 'Voice of People', 'Roads & infrastructure': 'Voice of People',
  'Culture & heritage': 'Culture', Events: 'Culture', Education: 'Education', Health: 'Health', Sports: 'Sports', Other: 'Voice of People',
};
// PAHAD's areas -> Khabar's locationDistrict values.
const DISTRICT: Record<string, string> = {
  Darjeeling: 'Darjeeling', Kalimpong: 'Kalimpong', Kurseong: 'Kurseong', Mirik: 'Mirik', Siliguri: 'Siliguri',
  Terai: 'West Bengal', Dooars: 'West Bengal', Sikkim: 'Sikkim',
};

type Item = {
  id: string; headline: string; story: string; place?: string; district?: string; happenedOn?: string | null;
  category?: string; photos?: string[]; video?: string | null; credit?: string | null;
};

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function validSignature(secret: string, body: string, header: string | null): Promise<boolean> {
  if (!header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const want = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const got = header.slice(7).toLowerCase();
  if (got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}

const text = (v: unknown, max: number) => String(v ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);

function slugFor(title: string): string {
  const base = title.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '').trim()
    .replace(/\s+/g, '-').replace(/-+/g, '-').slice(0, 60).replace(/^-+|-+$/g, '');
  return (base ? base + '-' : 'news-') + Date.now().toString(36);
}

/** YouTube id from a link, so a YouTube video shows in the article's own player. */
function youTubeId(url: string | null | undefined): string | null {
  const m = String(url || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/);
  return m ? m[1] : null;
}

/** Copies one photo from PAHAD into Khabar's image bucket. Returns the file id, or null if it isn't a usable image. */
async function copyPhoto(bucket: R2Bucket, url: string): Promise<string | null> {
  if (!/^https:\/\//.test(url)) return null;
  try {
    const res = await fetch(url, { headers: { 'User-Agent': 'khabar-worker (partner news)' }, signal: AbortSignal.timeout(10_000) });
    if (!res.ok) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return null;
    const kind = sniffImage(bytes);
    if (!kind) return null;
    const key = crypto.randomUUID() + '.' + kind.ext;
    await bucket.put(key, bytes, { httpMetadata: { contentType: kind.type } });
    return key;
  } catch {
    return null;
  }
}

partnerNews.post('/pahad', async (c) => {
  const secret = c.env.PAHAD_WEBHOOK_SECRET;
  if (!secret) return c.json({ error: 'PAHAD posting is not set up (PAHAD_WEBHOOK_SECRET).' }, 503);
  const raw = await c.req.text();
  if (raw.length > 100_000) return c.json({ error: 'Too large' }, 413);
  if (!(await validSignature(secret, raw, c.req.header('X-PAHAD-Signature') ?? null))) return c.json({ error: 'Unauthorized' }, 401);

  let payload: { event?: string; item?: Item };
  try {
    payload = JSON.parse(raw);
  } catch {
    return c.json({ error: 'Invalid JSON' }, 400);
  }
  const item = payload.item;
  if (payload.event !== 'news.approved' || !item?.id || !item.headline || !item.story) return c.json({ error: 'Expected a news.approved item' }, 400);
  const sourceId = text(item.id, 80).replace(/[^\w-]/g, '');
  if (!sourceId) return c.json({ error: 'Bad id' }, 400);
  const id = 'pahad-' + sourceId;

  // Already posted? Return it.
  const existing = await c.env.DB.prepare('SELECT id, slug, status FROM articles WHERE id = ?').bind(id).first<{ id: string; slug: string; status: string }>();
  if (existing) return c.json({ ok: true, duplicate: true, id: existing.id, status: existing.status, url: `${SITE}/article/${existing.slug || existing.id}` });

  const title = text(item.headline, 200);
  const place = text(item.place, 120);
  const credit = text(item.credit, 120);
  const dateLine = item.happenedOn && /^\d{4}-\d{2}-\d{2}$/.test(item.happenedOn) ? item.happenedOn : '';
  const byline = credit ? `Reported by ${credit} via PAHAD` : 'Community news via PAHAD (pahad.org)';
  const content = [text(item.story, 8000), '', `*${byline}*`].join('\n');

  const photoUrls = (Array.isArray(item.photos) ? item.photos : []).filter((p) => typeof p === 'string').slice(0, MAX_PHOTOS);
  const fileIds: string[] = [];
  for (const url of photoUrls) {
    const fid = await copyPhoto(c.env.IMAGES, url);
    if (fid) fileIds.push(fid);
  }

  const status = c.env.PAHAD_AUTO_PUBLISH === 'false' ? 'pending_review' : 'published';
  const now = new Date().toISOString();
  const slug = slugFor(title);

  await c.env.DB.prepare(
    `INSERT OR IGNORE INTO articles (
      id, slug, title, side_header, content, genre, category, status,
      location_district, location_area, location, image_file_id, image_caption, youtube_id,
      submitter_id, submitter_name, submitter_email, submitter_avatar, author_name, author_email,
      views, is_breaking, is_featured, is_contest_entry, tracker_data,
      submitted_at, published_at, kind, related_article_id, tags
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, ?, ?, ?, 'story', NULL, ?)`
  ).bind(
    id, slug, title, dateLine ? `${place ? place + ' · ' : ''}${dateLine}` : place || null, content,
    GENRE[text(item.category, 40)] || 'Voice of People', text(item.category, 40) || null, status,
    DISTRICT[text(item.district, 40)] || 'Darjeeling', place || null, place || null,
    fileIds[0] || null, fileIds[0] ? (credit ? `Photo: ${credit}` : 'Photo: via PAHAD') : null, youTubeId(item.video),
    'pahad', 'PAHAD', null, null, credit || 'PAHAD Community Desk', null,
    JSON.stringify({ source: 'pahad', sourceId, video: item.video || null }),
    now, status === 'published' ? now : null, JSON.stringify(['pahad', 'community news'])
  ).run();

  for (let i = 1; i < fileIds.length; i++) {
    await c.env.DB.prepare('INSERT INTO article_supporting_images (article_id, file_id, caption, sort_order) VALUES (?, ?, ?, ?)')
      .bind(id, fileIds[i], credit ? `Photo: ${credit}` : 'Photo: via PAHAD', i - 1).run();
  }

  return c.json({ ok: true, id, slug, status, url: `${SITE}/article/${slug}` });
});
