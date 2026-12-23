import { Hono } from 'hono';
import { verifyUser, isAdmin, isReporterOrAdmin, type AppUser } from '../lib/auth';
import { logModeration } from '../lib/moderation';

// News trackers: one running story followed over days (see
// db/migrations/2026-12-09-news-trackers.sql).
//
//  GET    /trackers/home                    live trackers for the home page
//  GET    /trackers/for-article/:id         trackers an article belongs to (by match terms)
//  GET    /trackers/:slug                   tracker page: timeline + linked articles
//  GET    /trackers/admin/all               staff: every tracker
//  POST   /trackers/admin                   admin: create
//  PATCH  /trackers/admin/:id               admin: edit / end / reopen
//  POST   /trackers/admin/:id/updates       reporter or admin: add a timeline entry
//  PATCH  /trackers/admin/updates/:uid      reporter or admin: edit an entry
//  DELETE /trackers/admin/updates/:uid      admin: remove an entry (soft delete)
//  POST   /trackers/admin/:id/run           admin: run the auto-update now
//
// Auto-update (runTrackerAutoUpdate, every 3 hours from src/index.ts):
//  1. Any new published Khabar Darjeeling article containing a match term
//     becomes an entry (its own title and deck, linked).
//  2. The tracker's Google News search is read; Workers AI only decides
//     which headlines are really about this story. Entries use the outlet's
//     own headline word for word, credited and linked -- the AI never
//     writes the news itself, so it cannot invent a fact.
//  Auto entries are marked as such on the site; an admin can remove any of
//  them and the job will not add it again.
//
// The "Day N" counter follows today's date (India time) while the tracker is
// live and its newest entry is at most FRESH_DAYS old. If nobody has reported
// on it for longer than that, the counter stops at the newest entry: the page
// must not claim a strike or closure is still going on when nobody has
// reported on it for days.

export type TrackerBindings = {
  DB: D1Database; AUTH_JWT_SECRET: string; AI: Ai;
  // "1" = no Workers AI: a headline counts as relevant if it contains a match term. Local tests only.
  TRACKER_AI_MOCK?: string;
};
type Bindings = TrackerBindings;
type Row = Record<string, any>;
export const trackers = new Hono<{ Bindings: Bindings }>();

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,12}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

function terms(row: Row): string[] {
  try { const v = JSON.parse(row.match_terms || '[]'); return Array.isArray(v) ? v.map(String).filter((t) => t.trim().length >= 3) : []; } catch { return []; }
}
function dayNumber(start: string | null, on: string | null): number | null {
  if (!start || !on || !DATE.test(start) || !DATE.test(on)) return null;
  const d = Math.round((Date.parse(on + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400000) + 1;
  return d >= 1 ? d : null;
}
function updateOut(u: Row, t: Row) {
  return {
    id: u.id, happenedOn: u.happened_on, headline: u.headline, body: u.body, sources: u.sources,
    articleId: u.article_id, articleSlug: u.article_slug || null, day: dayNumber(t.started_on, u.happened_on),
    origin: u.origin || 'staff', sourceUrl: u.source_url || null,
  };
}
const FRESH_DAYS = 3;
function todayIST(): string {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}
function counterDate(t: Row, latest: Row | null): string | null {
  if (t.status === 'ended') return t.ended_on || latest?.happened_on || null;
  const last: string | null = latest?.happened_on || null;
  if (!last || !DATE.test(last)) return last;
  const today = todayIST();
  const gap = (Date.parse(today + 'T00:00:00Z') - Date.parse(last + 'T00:00:00Z')) / 86400000;
  return t.status === 'live' && gap >= 0 && gap <= FRESH_DAYS ? today : last;
}
function trackerOut(t: Row, latest: Row | null, articleCount?: number) {
  const lastOn = counterDate(t, latest);
  return {
    id: t.id, slug: t.slug, title: t.title, summary: t.summary, status: t.status,
    startedOn: t.started_on, endedOn: t.ended_on, counterLabel: t.counter_label,
    matchTerms: terms(t), imageFileId: t.image_file_id, showOnHome: !!t.show_on_home,
    autoUpdate: !!t.auto_update, newsQuery: t.news_query || null, lastAutoRun: t.last_auto_run || null,
    day: dayNumber(t.started_on, lastOn), dayAsOf: lastOn,
    latest: latest ? updateOut(latest, t) : null,
    ...(articleCount !== undefined ? { articleCount } : {}),
    updatedAt: t.updated_at,
  };
}
const latestSql = (join: string) => `SELECT u.*, a.slug AS article_slug FROM news_tracker_updates u LEFT JOIN articles a ON ${join}
  WHERE u.tracker_id = ? AND u.deleted_at IS NULL ORDER BY u.happened_on DESC, u.created_at DESC`;
// Public pages get an article slug only while that article is published (a
// slug carries the headline). The staff list keeps it either way, because the
// entry editor pre-fills its article field from it.
const LATEST_SQL = latestSql("a.id = u.article_id AND a.status = 'published'");
const STAFF_LATEST_SQL = latestSql('a.id = u.article_id');

// Published articles whose title, deck or body contain any match term.
async function linkedArticles(db: D1Database, t: Row, limit = 30): Promise<Row[]> {
  const ts = terms(t);
  if (!ts.length) return [];
  const like = ts.map(() => "(a.title LIKE ? ESCAPE '\\' OR a.side_header LIKE ? ESCAPE '\\' OR a.content LIKE ? ESCAPE '\\')").join(' OR ');
  const params = ts.flatMap((x) => { const p = '%' + x.replace(/[%_\\]/g, (m) => '\\' + m) + '%'; return [p, p, p]; });
  const { results } = await db
    .prepare(`SELECT a.id, a.slug, a.title, a.side_header, a.published_at, a.image_file_id, a.location_district, a.genre
              FROM articles a WHERE a.status = 'published' AND (${like}) ORDER BY a.published_at DESC LIMIT ?`)
    .bind(...params, limit)
    .all<Row>();
  return results;
}
const articleOut = (a: Row) => ({ id: a.id, slug: a.slug, title: a.title, sideHeader: a.side_header, publishedAt: a.published_at, imageFileId: a.image_file_id, district: a.location_district, genre: a.genre });

function cache(res: Response, seconds = 60) { res.headers.set('cache-control', `public, max-age=${seconds}`); return res; }

// ---- public -----------------------------------------------------------------

trackers.get('/home', async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM news_trackers WHERE status = 'live' AND show_on_home = 1 ORDER BY updated_at DESC LIMIT 3").all<Row>();
  const out = await Promise.all(results.map(async (t) => trackerOut(t, await c.env.DB.prepare(LATEST_SQL + ' LIMIT 1').bind(t.id).first<Row>())));
  return cache(c.json({ trackers: out }));
});

trackers.get('/for-article/:id', async (c) => {
  const id = c.req.param('id');
  const a = await c.env.DB.prepare("SELECT title, side_header, content FROM articles WHERE (id = ? OR slug = ?) AND status = 'published'").bind(id, id).first<Row>();
  if (!a) return cache(c.json({ trackers: [] }));
  const text = [a.title, a.side_header, a.content].join('\n').toLowerCase();
  const { results } = await c.env.DB.prepare('SELECT * FROM news_trackers ORDER BY updated_at DESC').all<Row>();
  const hits = results.filter((t) => terms(t).some((x) => text.includes(x.toLowerCase()))).slice(0, 2);
  const out = await Promise.all(hits.map(async (t) => {
    const { results: ups } = await c.env.DB.prepare(LATEST_SQL + ' LIMIT 4').bind(t.id).all<Row>();
    return { ...trackerOut(t, ups[0] || null), recent: ups.map((u) => updateOut(u, t)) };
  }));
  return cache(c.json({ trackers: out }));
});

// POST /trackers/:slug/view -- one page view of /track/<slug>. Public and
// anonymous, same trust model as PATCH /articles/:id/views; the site only
// calls it through app/api/trackers/view (bot filter) after the reader has
// had the page open for 3 s, once per browser per tracker per day.
trackers.post('/:slug/view', async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG.test(slug)) return c.json({ error: 'Bad slug' }, 400);
  const t = await c.env.DB.prepare('SELECT id FROM news_trackers WHERE slug = ?').bind(slug).first<Row>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.prepare('INSERT INTO news_tracker_views (tracker_id, day, views) VALUES (?, ?, 1) ON CONFLICT (tracker_id, day) DO UPDATE SET views = views + 1')
    .bind(t.id, todayIST()).run();
  return c.json({ ok: true });
});

const VIEW_DAYS = 14;
async function viewStats(db: D1Database, trackerId: string) {
  const today = todayIST();
  const from = new Date(Date.parse(today + 'T00:00:00Z') - (VIEW_DAYS - 1) * 86400000).toISOString().slice(0, 10);
  const [tot, rows] = await Promise.all([
    db.prepare('SELECT COALESCE(SUM(views), 0) AS n FROM news_tracker_views WHERE tracker_id = ?').bind(trackerId).first<Row>(),
    db.prepare('SELECT day, views FROM news_tracker_views WHERE tracker_id = ? AND day >= ? ORDER BY day').bind(trackerId, from).all<Row>(),
  ]);
  const byDay = new Map((rows.results || []).map((r) => [r.day as string, Number(r.views) || 0]));
  const daily = Array.from({ length: VIEW_DAYS }, (_, i) => {
    const day = new Date(Date.parse(from + 'T00:00:00Z') + i * 86400000).toISOString().slice(0, 10);
    return { day, views: byDay.get(day) || 0 };
  });
  return { lifetime: Number(tot?.n) || 0, today: byDay.get(today) || 0, daily };
}

trackers.get('/admin/all', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isReporterOrAdmin(user)) return c.json({ error: 'Unauthorized' }, 401);
  const { results } = await c.env.DB.prepare('SELECT * FROM news_trackers ORDER BY status, updated_at DESC').all<Row>();
  const out = await Promise.all(results.map(async (t) => {
    const [{ results: ups }, views] = await Promise.all([
      c.env.DB.prepare(STAFF_LATEST_SQL).bind(t.id).all<Row>(),
      viewStats(c.env.DB, t.id).catch(() => null),
    ]);
    return { ...trackerOut(t, ups[0] || null), views, updates: ups.map((u) => ({ ...updateOut(u, t), createdByName: u.created_by_name })) };
  }));
  return c.json({ trackers: out, canEditTrackers: isAdmin(user) });
});

trackers.get('/:slug', async (c) => {
  const t = await c.env.DB.prepare('SELECT * FROM news_trackers WHERE slug = ?').bind(c.req.param('slug')).first<Row>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const [{ results: ups }, arts] = await Promise.all([c.env.DB.prepare(LATEST_SQL).bind(t.id).all<Row>(), linkedArticles(c.env.DB, t)]);
  return cache(c.json({ ...trackerOut(t, ups[0] || null, arts.length), updates: ups.map((u) => updateOut(u, t)), articles: arts.map(articleOut) }));
});

// ---- staff ----------------------------------------------------------------------

const s = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null;
  const x = String(v).trim();
  return x ? x.slice(0, max) : null;
};
function cleanTerms(v: unknown): string | null {
  if (!Array.isArray(v)) return null;
  const list = [...new Set(v.map((x) => String(x).trim()).filter((x) => x.length >= 3 && x.length <= 80))].slice(0, 12);
  return JSON.stringify(list);
}

async function staff(c: any, adminOnly: boolean): Promise<AppUser | Response> {
  const user = await verifyUser(c.req.raw, c.env);
  if (adminOnly ? !isAdmin(user) : !isReporterOrAdmin(user)) return c.json({ error: adminOnly ? 'Only admins can do this' : 'Unauthorized' }, adminOnly ? 403 : 401);
  return user as AppUser;
}

trackers.post('/admin', async (c) => {
  const user = await staff(c, true); if (user instanceof Response) return user;
  const b = (await c.req.json().catch(() => ({}))) as Row;
  const slug = s(b.slug, 80)?.toLowerCase();
  const title = s(b.title, 200);
  if (!title || !slug || !SLUG.test(slug)) return c.json({ error: 'A title and a web address (lowercase words joined by hyphens) are required' }, 400);
  if (b.startedOn && !DATE.test(b.startedOn)) return c.json({ error: 'Start date must be YYYY-MM-DD' }, 400);
  if (await c.env.DB.prepare('SELECT 1 FROM news_trackers WHERE slug = ?').bind(slug).first()) return c.json({ error: 'That web address is already used' }, 409);
  const id = crypto.randomUUID();
  await c.env.DB.prepare(
    'INSERT INTO news_trackers (id, slug, title, summary, started_on, counter_label, match_terms, image_file_id, show_on_home, auto_update, news_query, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, slug, title, s(b.summary, 1500), b.startedOn || null, s(b.counterLabel, 80), cleanTerms(b.matchTerms) || '[]', s(b.imageFileId, 200), b.showOnHome === false ? 0 : 1, b.autoUpdate === false ? 0 : 1, s(b.newsQuery, 300), user.$id).run();
  await logModeration(c.env.DB, user, 'tracker_create', 'tracker', id, title);
  return c.json({ id, slug });
});

trackers.patch('/admin/:id', async (c) => {
  const user = await staff(c, true); if (user instanceof Response) return user;
  const t = await c.env.DB.prepare('SELECT * FROM news_trackers WHERE id = ?').bind(c.req.param('id')).first<Row>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const b = (await c.req.json().catch(() => ({}))) as Row;
  const sets: string[] = []; const vals: unknown[] = [];
  const set = (col: string, v: unknown) => { sets.push(col + ' = ?'); vals.push(v); };
  if ('title' in b) { const v = s(b.title, 200); if (!v) return c.json({ error: 'Title is required' }, 400); set('title', v); }
  if ('summary' in b) set('summary', s(b.summary, 1500));
  if ('counterLabel' in b) set('counter_label', s(b.counterLabel, 80));
  if ('imageFileId' in b) set('image_file_id', s(b.imageFileId, 200));
  if ('showOnHome' in b) set('show_on_home', b.showOnHome ? 1 : 0);
  if ('autoUpdate' in b) set('auto_update', b.autoUpdate ? 1 : 0);
  if ('newsQuery' in b) set('news_query', s(b.newsQuery, 300));
  if ('matchTerms' in b) { const v = cleanTerms(b.matchTerms); if (v === null) return c.json({ error: 'matchTerms must be a list' }, 400); set('match_terms', v); }
  for (const [k, col] of [['startedOn', 'started_on'], ['endedOn', 'ended_on']] as const) {
    if (k in b) { if (b[k] && !DATE.test(b[k])) return c.json({ error: 'Dates must be YYYY-MM-DD' }, 400); set(col, b[k] || null); }
  }
  if ('status' in b) { if (!['live', 'ended'].includes(b.status)) return c.json({ error: 'status must be live or ended' }, 400); set('status', b.status); }
  if (!sets.length) return c.json({ ok: true });
  sets.push("updated_at = datetime('now')");
  await c.env.DB.prepare(`UPDATE news_trackers SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, t.id).run();
  if ('status' in b && b.status !== t.status) await logModeration(c.env.DB, user, b.status === 'ended' ? 'tracker_end' : 'tracker_reopen', 'tracker', t.id, t.title);
  return c.json({ ok: true });
});

async function articleIdFor(db: D1Database, v: unknown): Promise<string | null | false> {
  const ref = s(v, 200);
  if (!ref) return null;
  const key = ref.replace(/^https?:\/\/[^/]+\/article\//, '').replace(/[?#].*$/, '');
  const a = await db.prepare("SELECT id FROM articles WHERE (id = ? OR slug = ?) AND status = 'published'").bind(key, key).first<Row>();
  return a ? a.id : false;
}

trackers.post('/admin/:id/updates', async (c) => {
  const user = await staff(c, false); if (user instanceof Response) return user;
  const t = await c.env.DB.prepare('SELECT * FROM news_trackers WHERE id = ?').bind(c.req.param('id')).first<Row>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  const b = (await c.req.json().catch(() => ({}))) as Row;
  const headline = s(b.headline, 240);
  if (!headline || !b.happenedOn || !DATE.test(b.happenedOn)) return c.json({ error: 'A date (YYYY-MM-DD) and a headline are required' }, 400);
  const articleId = await articleIdFor(c.env.DB, b.article);
  if (articleId === false) return c.json({ error: 'That article link was not found among published articles' }, 400);
  const id = crypto.randomUUID();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO news_tracker_updates (id, tracker_id, happened_on, headline, body, sources, article_id, created_by, created_by_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, t.id, b.happenedOn, headline, s(b.body, 3000), s(b.sources, 300), articleId, user.$id, user.name || null),
    c.env.DB.prepare("UPDATE news_trackers SET updated_at = datetime('now') WHERE id = ?").bind(t.id),
  ]);
  return c.json({ id });
});

trackers.patch('/admin/updates/:uid', async (c) => {
  const user = await staff(c, false); if (user instanceof Response) return user;
  const u = await c.env.DB.prepare('SELECT * FROM news_tracker_updates WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('uid')).first<Row>();
  if (!u) return c.json({ error: 'Not found' }, 404);
  const b = (await c.req.json().catch(() => ({}))) as Row;
  const headline = 'headline' in b ? s(b.headline, 240) : u.headline;
  const happenedOn = 'happenedOn' in b ? b.happenedOn : u.happened_on;
  if (!headline || !DATE.test(happenedOn || '')) return c.json({ error: 'A date (YYYY-MM-DD) and a headline are required' }, 400);
  let articleId = u.article_id;
  if ('article' in b) { const r = await articleIdFor(c.env.DB, b.article); if (r === false) return c.json({ error: 'That article link was not found among published articles' }, 400); articleId = r; }
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE news_tracker_updates SET happened_on = ?, headline = ?, body = ?, sources = ?, article_id = ? WHERE id = ?')
      .bind(happenedOn, headline, 'body' in b ? s(b.body, 3000) : u.body, 'sources' in b ? s(b.sources, 300) : u.sources, articleId, u.id),
    c.env.DB.prepare("UPDATE news_trackers SET updated_at = datetime('now') WHERE id = ?").bind(u.tracker_id),
  ]);
  return c.json({ ok: true });
});

trackers.delete('/admin/updates/:uid', async (c) => {
  const user = await staff(c, true); if (user instanceof Response) return user;
  const u = await c.env.DB.prepare('SELECT * FROM news_tracker_updates WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('uid')).first<Row>();
  if (!u) return c.json({ error: 'Not found' }, 404);
  await c.env.DB.prepare("UPDATE news_tracker_updates SET deleted_at = datetime('now') WHERE id = ?").bind(u.id).run();
  await logModeration(c.env.DB, user, 'tracker_update_delete', 'tracker_update', u.id, u.headline);
  return c.json({ ok: true });
});

trackers.post('/admin/:id/run', async (c) => {
  const user = await staff(c, true); if (user instanceof Response) return user;
  const t = await c.env.DB.prepare('SELECT * FROM news_trackers WHERE id = ?').bind(c.req.param('id')).first<Row>();
  if (!t) return c.json({ error: 'Not found' }, 404);
  return c.json(await autoUpdateOne(c.env, t));
});

// ---- auto-update ------------------------------------------------------------

const MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const istDate = (d: string | number | Date) => new Date(new Date(d).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const unescape = (x: string) => x.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();

interface NewsItem { title: string; source: string; url: string; on: string }

async function fetchNews(query: string): Promise<NewsItem[]> {
  const url = 'https://news.google.com/rss/search?q=' + encodeURIComponent(query + ' when:14d') + '&hl=en-IN&gl=IN&ceid=IN:en';
  const res = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; KhabarDarjeelingTracker/1.0)' } });
  if (!res.ok) throw new Error('news feed ' + res.status);
  const xml = await res.text();
  const out: NewsItem[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const get = (tag: string) => { const r = m[1].match(new RegExp('<' + tag + '[^>]*>([\\s\\S]*?)</' + tag + '>')); return r ? unescape(r[1]) : ''; };
    const source = get('source');
    let title = get('title');
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    const link = get('link'); const pub = get('pubDate');
    if (!title || !link || !pub || isNaN(Date.parse(pub))) continue;
    out.push({ title: title.slice(0, 240), source: source.slice(0, 80) || 'News report', url: link.slice(0, 600), on: istDate(pub) });
  }
  return out;
}

// Which headlines are about this story? Returns indexes into items.
async function pickRelevant(env: Bindings, t: Row, items: NewsItem[]): Promise<number[]> {
  if (env.TRACKER_AI_MOCK === '1') {
    const ts = terms(t).map((x) => x.toLowerCase());
    return items.map((it, i) => (ts.some((x) => it.title.toLowerCase().includes(x)) ? i : -1)).filter((i) => i >= 0);
  }
  const list = items.map((it, i) => `${i + 1}. [${it.source}, ${it.on}] ${it.title}`).join('\n');
  const result = (await env.AI.run(MODEL as any, {
    messages: [
      { role: 'system', content: 'You sort news headlines for a newsroom story tracker. A headline is RELEVANT only if it is clearly a report about the tracked story itself (its events, the people in it, reactions to it). Headlines that only share a place, a party or a general topic are NOT relevant. When unsure, say not relevant. Reply with JSON only: {"relevant":[numbers]}.' },
      { role: 'user', content: `Tracked story: ${t.title}\nAbout it: ${t.summary || ''}\nKey names: ${terms(t).join(', ')}\n\nHeadlines:\n${list}` },
    ],
    temperature: 0,
    max_tokens: 200,
  })) as any;
  // Workers AI may answer as { response: string | object } or in the
  // chat-completion shape { choices: [{ message: { content } }] }.
  const raw = typeof result?.response === 'string' ? result.response
    : result?.response && typeof result.response === 'object' ? JSON.stringify(result.response)
    : typeof result?.choices?.[0]?.message?.content === 'string' ? result.choices[0].message.content
    : typeof result === 'string' ? result : '';
  if (!raw) console.error('tracker AI: no text in reply', JSON.stringify(result).slice(0, 300));
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return [];
  try {
    const nums = (JSON.parse(m[0]).relevant || []) as unknown[];
    return [...new Set(nums.map((n) => Number(n) - 1).filter((n) => Number.isInteger(n) && n >= 0 && n < items.length))];
  } catch { return []; }
}

async function autoUpdateOne(env: Bindings, t: Row): Promise<{ articles: number; news: number; checked?: number; error?: string }> {
  const db = env.DB;
  const since = t.started_on && DATE.test(t.started_on) ? new Date(Date.parse(t.started_on) - 2 * 86400_000).toISOString().slice(0, 10) : '0000-00-00';
  let articles = 0, news = 0, checked = 0, error: string | undefined;

  // 1. Our own articles.
  const own = (await linkedArticles(db, t, 20)).filter((a) => a.published_at && istDate(a.published_at) >= since);
  for (const a of own.reverse()) {
    const r = await db.prepare(
      `INSERT OR IGNORE INTO news_tracker_updates (id, tracker_id, happened_on, headline, body, sources, article_id, origin, created_by_name)
       VALUES (?, ?, ?, ?, ?, 'Khabar Darjeeling', ?, 'auto_article', 'Auto-update')`
    ).bind(crypto.randomUUID(), t.id, istDate(a.published_at), String(a.title).slice(0, 240), a.side_header ? String(a.side_header).slice(0, 3000) : null, a.id).run();
    articles += r.meta.changes || 0;
  }

  // 2. Other outlets, picked by the AI.
  if (t.news_query) {
    try {
      const { results: seen } = await db.prepare('SELECT source_url FROM news_tracker_updates WHERE tracker_id = ? AND source_url IS NOT NULL').bind(t.id).all<Row>();
      const known = new Set(seen.map((r) => r.source_url));
      const fresh = (await fetchNews(t.news_query))
        .filter((it) => it.on >= since && !known.has(it.url) && !/khabar\s*darjeeling/i.test(it.source))
        .slice(0, 20);
      checked = fresh.length;
      if (fresh.length) {
        for (const i of await pickRelevant(env, t, fresh)) {
          const it = fresh[i];
          const r = await db.prepare(
            `INSERT OR IGNORE INTO news_tracker_updates (id, tracker_id, happened_on, headline, sources, source_url, origin, created_by_name)
             VALUES (?, ?, ?, ?, ?, ?, 'auto_news', 'Auto-update')`
          ).bind(crypto.randomUUID(), t.id, it.on, it.title, it.source, it.url).run();
          news += r.meta.changes || 0;
        }
      }
    } catch (e) {
      error = String((e as Error)?.message || e);
      console.error('tracker auto-update news', t.slug, error);
    }
  }
  await db.prepare(`UPDATE news_trackers SET last_auto_run = datetime('now')${articles + news ? ", updated_at = datetime('now')" : ''} WHERE id = ?`).bind(t.id).run();
  return { articles, news, checked, ...(error ? { error } : {}) };
}

export async function runTrackerAutoUpdate(env: Bindings): Promise<void> {
  const { results } = await env.DB.prepare("SELECT * FROM news_trackers WHERE status = 'live' AND auto_update = 1").all<Row>();
  for (const t of results) {
    try { console.log('tracker auto-update', t.slug, JSON.stringify(await autoUpdateOne(env, t))); }
    catch (e) { console.error('tracker auto-update failed', t.slug, e); }
  }
}
