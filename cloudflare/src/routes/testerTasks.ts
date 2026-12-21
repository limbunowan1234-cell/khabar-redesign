import { Hono } from 'hono';
import { verifyUser, isAdmin } from '../lib/auth';

type Bindings = { DB: D1Database; AUTH_JWT_SECRET: string };

export const testerTasks = new Hono<{ Bindings: Bindings }>();

// The 7-day tester challenge for the Android app's closed test. Each
// signed-in tester does one small task a day, in this order (the app's
// src/testerTasks.js has the same list). Missing a day doesn't reset it:
// the next task simply waits. After all 7 they get the gold tester badge
// on their profile, and the admin sends a prize by hand (/admin/testers).
export const TASK_IDS = ['like', 'read', 'save', 'station', 'flash', 'share', 'comment'];

// YYYY-MM-DD in India time, `offset` days from today.
export function istDay(offset = 0): string {
  return new Date(Date.now() + 5.5 * 3600 * 1000 + offset * 86400 * 1000).toISOString().slice(0, 10);
}

// The phone sends its own day; accept today or yesterday (a task done just
// before midnight that reaches us after it), nothing else.
function okDay(day: unknown): day is string {
  return typeof day === 'string' && (day === istDay(0) || day === istDay(-1));
}

const version = (v: unknown) => (typeof v === 'string' ? v.slice(0, 20) : null);

// POST /tester-tasks/checkin { day, appVersion } -- the app was opened.
testerTasks.post('/checkin', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = await c.req.json().catch(() => null);
  if (!okDay(body?.day)) return c.json({ error: 'Bad day' }, 400);
  await c.env.DB
    .prepare(
      `INSERT INTO tester_days (user_id, day, opened_at, app_version) VALUES (?, ?, datetime('now'), ?)
       ON CONFLICT (user_id, day) DO UPDATE SET app_version = excluded.app_version,
         opened_at = COALESCE(tester_days.opened_at, excluded.opened_at)`
    )
    .bind(user.$id, body.day, version(body.appVersion))
    .run();
  return c.json({ ok: true });
});

// POST /tester-tasks/done { day, taskId, appVersion } -- that day's task is done.
testerTasks.post('/done', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const body = await c.req.json().catch(() => null);
  if (!okDay(body?.day) || !TASK_IDS.includes(body?.taskId)) return c.json({ error: 'Bad day or task' }, 400);
  // One task a day, and only the tester's next one.
  const st = await c.env.DB
    .prepare(`SELECT COUNT(*) AS done, SUM(CASE WHEN day = ? THEN 1 ELSE 0 END) AS today
                FROM tester_days WHERE user_id = ? AND done_at IS NOT NULL`)
    .bind(body.day, user.$id)
    .first<{ done: number; today: number }>();
  const done = st?.done || 0;
  if (st?.today) return c.json({ ok: true, already: true, done });
  if (done >= TASK_IDS.length || TASK_IDS[done] !== body.taskId) return c.json({ error: 'Not your task for today' }, 409);
  await c.env.DB
    .prepare(
      `INSERT INTO tester_days (user_id, day, opened_at, task_id, done_at, app_version)
       VALUES (?, ?, datetime('now'), ?, datetime('now'), ?)
       ON CONFLICT (user_id, day) DO UPDATE SET
         task_id = COALESCE(tester_days.task_id, excluded.task_id),
         done_at = COALESCE(tester_days.done_at, excluded.done_at),
         opened_at = COALESCE(tester_days.opened_at, excluded.opened_at),
         app_version = excluded.app_version`
    )
    .bind(user.$id, body.day, body.taskId, version(body.appVersion))
    .run();
  return c.json({ ok: true, done: done + 1 });
});

// GET /tester-tasks/me -- the signed-in tester's challenge: which tasks are
// done (and on which day), so the app's card shows the right one.
testerTasks.get('/me', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!user) return c.json({ error: 'Unauthorized' }, 401);
  const { results } = await c.env.DB
    .prepare(`SELECT day, task_id, done_at FROM tester_days WHERE user_id = ? AND done_at IS NOT NULL ORDER BY day`)
    .bind(user.$id)
    .all();
  const prize = await c.env.DB.prepare('SELECT sent_at FROM tester_prizes WHERE user_id = ?').bind(user.$id).first<any>();
  return c.json({ today: istDay(0), done: results || [], total: TASK_IDS.length, prizeSentAt: prize?.sent_at || null });
});

// GET /tester-tasks/admin?days=14 -- admin only. Every tester's days in
// the window, plus everyone's challenge progress and prize status.
testerTasks.get('/admin', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Unauthorized' }, 401);
  const days = Math.min(Math.max(parseInt(c.req.query('days') || '14', 10) || 14, 1), 60);
  const from = istDay(-(days - 1));
  const { results } = await c.env.DB
    .prepare(
      `SELECT t.user_id, t.day, t.opened_at, t.task_id, t.done_at, t.app_version, u.name, u.email
         FROM tester_days t LEFT JOIN users u ON u.id = t.user_id
        WHERE t.day >= ? ORDER BY t.day`
    )
    .bind(from)
    .all();
  const { results: people } = await c.env.DB
    .prepare(
      `SELECT t.user_id, u.name, u.email, COUNT(t.done_at) AS done, MIN(t.day) AS first_day,
              MAX(t.done_at) AS last_done_at, p.sent_at AS prize_sent_at, p.note AS prize_note
         FROM tester_days t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN tester_prizes p ON p.user_id = t.user_id
        GROUP BY t.user_id ORDER BY done DESC, last_done_at DESC`
    )
    .all();
  return c.json({ today: istDay(0), from, total: TASK_IDS.length, documents: results || [], people: people || [] });
});

// POST /tester-tasks/admin/prize { userId, sent: boolean, note? } -- admin
// only. Marks a finisher's prize as sent (or not).
testerTasks.post('/admin/prize', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Unauthorized' }, 401);
  const body = await c.req.json().catch(() => null);
  const userId = typeof body?.userId === 'string' ? body.userId : '';
  if (!userId) return c.json({ error: 'userId is required' }, 400);
  if (body.sent) {
    const note = typeof body.note === 'string' ? body.note.slice(0, 300) : null;
    await c.env.DB
      .prepare(`INSERT INTO tester_prizes (user_id, note) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET note = excluded.note`)
      .bind(userId, note)
      .run();
  } else {
    await c.env.DB.prepare('DELETE FROM tester_prizes WHERE user_id = ?').bind(userId).run();
  }
  return c.json({ ok: true });
});
