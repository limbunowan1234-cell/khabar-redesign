import { Hono } from 'hono';
import { verifyUser, isAdmin } from '../lib/auth';

type Bindings = { DB: D1Database; AUTH_JWT_SECRET: string };

export const appErrors = new Hono<{ Bindings: Bindings }>();

const KINDS = ['render', 'fatal', 'error'];
const MAX_NEW_PER_DAY = 200; // public endpoint: cap what strangers can add
const KEEP_DAYS = 90;        // the privacy page promises this

const text = (v: unknown, max: number) => (typeof v === 'string' && v ? v.slice(0, max) : null);

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// POST /app-errors -- public: the Android app reports an error, signed in or
// not. Google Play strips JavaScript error messages, so this is the only
// place they can be read. Nothing here identifies the reader.
appErrors.post('/', async (c) => {
  const body = await c.req.json().catch(() => null);
  const message = text(body?.message, 500);
  if (!message || !KINDS.includes(body?.kind)) return c.json({ error: 'message and kind are required' }, 400);
  const stack = text(body.stack, 4000);
  const version = text(body.appVersion, 20);
  const android = text(body.android, 10);
  const device = text(body.device, 60);
  const fingerprint = await sha256([version, device, android, message, (stack || '').split('\n').slice(0, 4).join('\n')].join('|'));

  const seen = await c.env.DB
    .prepare(`UPDATE app_errors SET count = count + 1, last_at = datetime('now') WHERE fingerprint = ?`)
    .bind(fingerprint)
    .run();
  if (seen.meta.changes) return c.json({ ok: true });

  const today = await c.env.DB.prepare(`SELECT COUNT(*) AS n FROM app_errors WHERE first_at >= datetime('now', '-1 day')`).first<{ n: number }>();
  if ((today?.n || 0) >= MAX_NEW_PER_DAY) return c.json({ error: 'Too many reports today' }, 429);

  await c.env.DB
    .prepare(
      `INSERT INTO app_errors (fingerprint, kind, message, stack, component_stack, screen, app_version, android, device)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(fingerprint) DO UPDATE SET count = count + 1, last_at = datetime('now')`
    )
    .bind(fingerprint, body.kind, message, stack, text(body.componentStack, 2000), text(body.screen, 60), version, android, device)
    .run();
  return c.json({ ok: true });
});

// Run by the 3-hourly cron in src/index.ts.
export async function deleteOldAppErrors(env: { DB: D1Database }) {
  await env.DB.prepare(`DELETE FROM app_errors WHERE last_at < datetime('now', ?)`).bind(`-${KEEP_DAYS} days`).run();
}

// GET /app-errors -- admin only, newest first.
appErrors.get('/', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Unauthorized' }, 401);
  const { results } = await c.env.DB.prepare('SELECT * FROM app_errors ORDER BY last_at DESC LIMIT 50').all();
  return c.json({ documents: results || [] });
});
