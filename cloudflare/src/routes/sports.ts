import { Hono } from 'hono';
import { verifyUser, isAdmin, isSuspended, type AppUser } from '../lib/auth';
import { readUploadedFile, sniffImage } from './cdn';
import { hashPassword, verifyPassword } from '../lib/password';

type Bindings = { DB: D1Database; AUTH_JWT_SECRET: string; IMAGES: R2Bucket };

export const sports = new Hono<{ Bindings: Bindings }>();

// Local sports section (/sports on the site). Public read; writes are for
// sports staff: site admins, users with the "sports" label, and anyone who
// unlocked the desk with the shared sports password (an X-Sports-Key header,
// see "Password access" below). Only site admins can hand out the label,
// set the password, or delete a tournament.
// Tables: db/migrations/2026-12-17-sports.sql.

export const FORMATIONS: Record<number, string[]> = {
  // Outfield lines from defence to attack. Each adds up to team_size - 1.
  5: ['2-2', '1-2-1', '2-1-1', '3-1', '1-3'],
  6: ['2-3', '3-2', '2-2-1', '2-1-2', '1-3-1', '3-1-1'],
  7: ['3-3', '2-3-1', '3-2-1', '2-2-2', '3-1-2', '2-1-3', '1-3-2', '1-2-3'],
  11: ['4-4-2', '4-3-3', '4-2-3-1', '3-5-2', '3-4-3', '5-3-2', '4-1-4-1', '4-5-1'],
};
const STATUSES = ['scheduled', 'live', 'ft', 'postponed', 'cancelled'];
const T_STATUSES = ['upcoming', 'live', 'completed'];
const KINDS = ['goal', 'penalty', 'own_goal', 'yellow', 'red'];
const GOAL_KINDS = ['goal', 'penalty', 'own_goal'];
const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'];

const isStaff = (u: AppUser | null) => !!u && (isAdmin(u) || (u.labels || []).includes('sports'));
const str = (x: unknown, max: number) => (typeof x === 'string' ? x.trim().slice(0, max) : '');
const optStr = (x: unknown, max: number) => (x === null ? null : str(x, max) || null);
const optInt = (x: unknown, min: number, max: number): number | null | undefined => {
  if (x === null || x === '') return null;
  const n = typeof x === 'number' ? x : Number(x);
  if (!Number.isInteger(n) || n < min || n > max) return undefined; // undefined = invalid
  return n;
};
const uid = () => crypto.randomUUID();
// A date with a time ("2027-01-05T14:00"), or a date alone when the time is not announced yet.
const KICKOFF_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const COLOR_RE = /^#[0-9a-fA-F]{6}$/;
// Photos are uploaded first with POST /cdn/articles, which returns this key.
const IMAGE_KEY_RE = /^[0-9a-f-]{36}\.(jpg|png|gif|webp|avif)$/;
function parseImage(v: Record<string, unknown>, col: string, x: unknown): string | undefined {
  if (x === null || x === '') { v[col] = null; return; }
  if (typeof x === 'string' && IMAGE_KEY_RE.test(x)) { v[col] = x; return; }
  return 'That photo upload was not recognised. Upload it again.';
}

function slugify(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'tournament';
}

// ---------- JSON shapes ----------

const tJson = (r: any) => ({
  id: r.id, slug: r.slug, name: r.name, sport: r.sport, teamSize: r.team_size, venue: r.venue,
  description: r.description, logo: r.logo || null, banner: r.banner || null, articleUrl: r.article_url || null, status: r.status, startsOn: r.starts_on, endsOn: r.ends_on, updatedAt: r.updated_at,
});
const teamJson = (r: any) => ({ id: r.id, name: r.name, shortName: r.short_name, area: r.area, color: r.color, logo: r.logo || null });
const playerJson = (r: any) => ({ id: r.id, teamId: r.team_id, name: r.name, number: r.number, position: r.position, photo: r.photo || null });
const matchJson = (r: any) => ({
  id: r.id, matchNo: r.match_no, round: r.round, groupName: r.group_name,
  homeTeamId: r.home_team_id, awayTeamId: r.away_team_id, homeLabel: r.home_label, awayLabel: r.away_label,
  kickoff: r.kickoff, venue: r.venue, status: r.status,
  homeScore: r.home_score, awayScore: r.away_score, homePens: r.home_pens, awayPens: r.away_pens,
  potmPlayerId: r.potm_player_id, potmName: r.potm_name, report: r.report, updatedAt: r.updated_at,
});
const eventJson = (r: any) => ({
  id: r.id, matchId: r.match_id, teamId: r.team_id, playerId: r.player_id, playerName: r.player_name, kind: r.kind, minute: r.minute,
});
const lineupJson = (r: any) => ({
  matchId: r.match_id, teamId: r.team_id, formation: r.formation,
  starters: safeArr(r.starters), subs: safeArr(r.subs),
});
function safeArr(s: string): (string | null)[] {
  try { const a = JSON.parse(s || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}

async function loadTournament(db: D1Database, slugOrId: string) {
  return db.prepare('SELECT * FROM sports_tournaments WHERE slug = ? OR id = ?').bind(slugOrId, slugOrId).first<any>();
}

// ---------- Password access ----------
// A site admin sets one shared password (sports_access, hashed like account
// passwords by lib/password.ts). POST /admin/unlock trades it, plus the person's name, for a signed
// 30-day key the browser sends back as X-Sports-Key. Keys carry the
// password's version, so changing the password signs everyone out.

const KEY_DAYS = 30;
const MAX_TRIES = 8; // wrong passwords per IP per 15 minutes
const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(t + '='.repeat((4 - (t.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
};

const ipHash = async (env: Bindings, ip: string) => b64u(await crypto.subtle.digest('SHA-256', enc.encode(ip + '|sports-unlock|' + env.AUTH_JWT_SECRET)));
const hmacKey = (env: Bindings) => crypto.subtle.importKey('raw', enc.encode(env.AUTH_JWT_SECRET + '|sports-key'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);

async function makeKey(env: Bindings, version: number, name: string): Promise<string> {
  const body = b64u(enc.encode(JSON.stringify({ v: version, n: name, e: Date.now() + KEY_DAYS * 86_400_000 })));
  return body + '.' + b64u(await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(body)));
}

// The person behind a valid X-Sports-Key, or null.
async function keyUser(c: any): Promise<AppUser | null> {
  const raw = c.req.header('X-Sports-Key');
  if (!raw || raw.length > 600) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmacKey(c.env), unb64u(sig), enc.encode(body)))) return null;
    const k = JSON.parse(new TextDecoder().decode(unb64u(body))) as { v: number; n: string; e: number };
    if (!(k.e > Date.now())) return null;
    const row = await c.env.DB.prepare('SELECT version FROM sports_access WHERE id = 1').first();
    if (!row || row.version !== k.v) return null;
    return { $id: 'sports-password', name: `${k.n} (password)`, email: '', labels: ['sports'] } as AppUser;
  } catch {
    return null;
  }
}

const cleanName = (x: unknown) => str(x, 40).replace(/[\u0000-\u001f<>]/g, '').trim();

// ---------- Staff gate ----------

async function staff(c: any): Promise<AppUser | Response> {
  const user = await verifyUser(c.req.raw, c.env);
  if (!user || !isStaff(user)) {
    const k = await keyUser(c);
    if (k) return k;
    if (!user) return c.json({ error: 'Please log in or enter the sports password.' }, 401);
    return c.json({ error: 'Sports admins only.' }, 403);
  }
  if (await isSuspended(c.env.DB, user.$id)) return c.json({ error: 'This account is suspended.' }, 403);
  return user;
}

// =====================================================================
// Admin routes (registered before /:slug so "admin" is never a slug)
// =====================================================================

sports.get('/admin/me', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  const key = isStaff(user) ? null : await keyUser(c);
  return c.json({ canManage: isStaff(user) || !!key, viaPassword: !!key, name: key?.name ?? user?.name ?? null, isSiteAdmin: isAdmin(user), formations: FORMATIONS });
});

// --- Password access ---
// POST /admin/unlock {password, name} -> {key, name}: anyone with the sports password.
sports.post('/admin/unlock', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const name = cleanName(body.name);
  const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
  if (name.length < 2) return c.json({ error: 'Type your name, so edits show who made them.' }, 400);
  if (!password) return c.json({ error: 'Type the sports password.' }, 400);
  const row = await c.env.DB.prepare('SELECT hash, version FROM sports_access WHERE id = 1').first<{ hash: string; version: number }>();
  if (!row) return c.json({ error: 'Password access is switched off. Ask the site admin.' }, 403);
  const ip = await ipHash(c.env, c.req.header('cf-connecting-ip') || 'unknown');
  const slot = new Date(Math.floor(Date.now() / 900_000) * 900_000).toISOString();
  const tries = await c.env.DB.prepare('SELECT count FROM sports_unlock_tries WHERE ip_hash = ? AND slot = ?').bind(ip, slot).first<{ count: number }>();
  if ((tries?.count ?? 0) >= MAX_TRIES) return c.json({ error: 'Too many wrong tries. Wait 15 minutes.' }, 429);
  if (!(await verifyPassword(password, row.hash))) {
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO sports_unlock_tries (ip_hash, slot, count) VALUES (?, ?, 1) ON CONFLICT (ip_hash, slot) DO UPDATE SET count = count + 1').bind(ip, slot),
      c.env.DB.prepare("DELETE FROM sports_unlock_tries WHERE slot < ?").bind(new Date(Date.now() - 86_400_000).toISOString()),
    ]);
    return c.json({ error: 'Wrong password.' }, 403);
  }
  return c.json({ key: await makeKey(c.env, row.version, name), name });
});

// GET /admin/access (site admins): is password access on, and when was it last set?
sports.get('/admin/access', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Site admins only.' }, 403);
  const row = await c.env.DB.prepare('SELECT updated_by, updated_at FROM sports_access WHERE id = 1').first<any>();
  return c.json({ enabled: !!row, updatedBy: row?.updated_by ?? null, updatedAt: row?.updated_at ?? null });
});

// POST /admin/access {password} sets or changes it (signing out every old key); {password: null} turns it off.
sports.post('/admin/access', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Site admins only.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  if (body.password === null) {
    await c.env.DB.prepare('DELETE FROM sports_access WHERE id = 1').run();
    return c.json({ enabled: false });
  }
  const password = typeof body.password === 'string' ? body.password : '';
  if (password.length < 6 || password.length > 100) return c.json({ error: 'Use 6 to 100 characters.' }, 400);
  await c.env.DB.prepare(
    `INSERT INTO sports_access (id, hash, version, updated_by, updated_at) VALUES (1, ?, 1, ?, datetime('now'))
     ON CONFLICT (id) DO UPDATE SET hash = excluded.hash, version = sports_access.version + 1, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
  ).bind(await hashPassword(password), user!.name || user!.email).run();
  return c.json({ enabled: true });
});

// POST /admin/upload (multipart "file") -> {fileId}: photos and crests for sports staff,
// stored exactly like /cdn/articles uploads so the same public URLs serve them.
sports.post('/admin/upload', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const file = await readUploadedFile(c);
  if (!file) return c.json({ error: 'file is required (max 10MB)' }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (!kind) return c.json({ error: 'Only JPEG, PNG, WebP, GIF or AVIF images can be uploaded.' }, 415);
  const key = crypto.randomUUID() + '.' + kind.ext;
  await c.env.IMAGES.put(key, bytes, { httpMetadata: { contentType: kind.type } });
  return c.json({ fileId: key });
});

// --- Sports staff (site admins only) ---
sports.get('/admin/staff', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Site admins only.' }, 403);
  const { results } = await c.env.DB.prepare(`SELECT id, name, email FROM users WHERE labels LIKE '%"sports"%' ORDER BY name`).all();
  return c.json({ staff: results || [] });
});

sports.post('/admin/staff', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Site admins only.' }, 403);
  const body = await c.req.json().catch(() => ({}));
  const email = str(body.email, 200).toLowerCase();
  if (!email) return c.json({ error: 'Email is required.' }, 400);
  const row = await c.env.DB.prepare('SELECT id, name, email, labels FROM users WHERE lower(email) = ?').bind(email).first<any>();
  if (!row) return c.json({ error: 'No account with that email. Ask them to sign up on the site first.' }, 404);
  let labels: string[] = [];
  try { labels = JSON.parse(row.labels || '[]'); } catch {}
  labels = labels.filter((l) => l !== 'sports');
  if (body.grant !== false) labels.push('sports');
  await c.env.DB.prepare("UPDATE users SET labels = ?, updated_at = datetime('now') WHERE id = ?").bind(JSON.stringify(labels), row.id).run();
  return c.json({ ok: true, user: { id: row.id, name: row.name, email: row.email }, granted: body.grant !== false });
});

// --- Everything a staff member needs to edit one tournament, in one call ---
sports.get('/admin/tournaments', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const { results } = await c.env.DB.prepare('SELECT * FROM sports_tournaments ORDER BY COALESCE(starts_on, created_at) DESC').all();
  return c.json({ tournaments: (results || []).map(tJson) });
});

function parseTournament(body: any, creating: boolean): { v: Record<string, unknown>; error?: string } {
  const v: Record<string, unknown> = {};
  if (creating || 'name' in body) { const n = str(body.name, 120); if (!n) return { v, error: 'Name is required.' }; v.name = n; }
  if ('venue' in body) v.venue = optStr(body.venue, 200);
  if ('description' in body) v.description = optStr(body.description, 2000);
  if ('status' in body) { if (!T_STATUSES.includes(body.status)) return { v, error: 'Bad status.' }; v.status = body.status; }
  if ('logo' in body) { const e = parseImage(v, 'logo', body.logo); if (e) return { v, error: e }; }
  if ('banner' in body) { const e = parseImage(v, 'banner', body.banner); if (e) return { v, error: e }; }
  if ('articleUrl' in body) {
    const u = body.articleUrl === null ? '' : str(body.articleUrl, 500);
    if (!u) v.article_url = null;
    // A page on this site ("/article/...") or a full web link; nothing else.
    else if ((u.startsWith('/') && !u.startsWith('//')) || /^https?:\/\//i.test(u)) v.article_url = u;
    else return { v, error: 'Article link must start with /article/ or https://' };
  }
  for (const [k, col] of [['startsOn', 'starts_on'], ['endsOn', 'ends_on']] as const) {
    if (k in body) {
      if (body[k] === null || body[k] === '') v[col] = null;
      else if (DATE_RE.test(String(body[k]))) v[col] = String(body[k]);
      else return { v, error: k + ' must be YYYY-MM-DD.' };
    }
  }
  if (creating) {
    const size = optInt(body.teamSize ?? 7, 5, 11);
    if (!size || !FORMATIONS[size]) return { v, error: 'Team size must be 5, 6, 7 or 11.' };
    v.team_size = size;
    v.sport = 'football';
  }
  return { v };
}

sports.post('/admin/tournaments', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parseTournament(body, true);
  if (error) return c.json({ error }, 400);
  let slug = slugify(str(body.slug, 60) || String(v.name));
  for (let i = 2; await c.env.DB.prepare('SELECT 1 FROM sports_tournaments WHERE slug = ?').bind(slug).first(); i++) slug = slugify(String(v.name)) + '-' + i;
  const id = uid();
  const cols = ['id', 'slug', ...Object.keys(v)];
  await c.env.DB.prepare(`INSERT INTO sports_tournaments (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`)
    .bind(id, slug, ...Object.values(v)).run();
  return c.json({ tournament: tJson(await loadTournament(c.env.DB, id)) }, 201);
});

sports.patch('/admin/tournaments/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parseTournament(body, false);
  if (error) return c.json({ error }, 400);
  if (!Object.keys(v).length) return c.json({ error: 'Nothing to change.' }, 400);
  const sets = Object.keys(v).map((k) => k + ' = ?').join(', ');
  const r = await c.env.DB.prepare(`UPDATE sports_tournaments SET ${sets}, updated_at = datetime('now') WHERE id = ?`).bind(...Object.values(v), c.req.param('id')).run();
  if (!r.meta.changes) return c.json({ error: 'Tournament not found.' }, 404);
  return c.json({ tournament: tJson(await loadTournament(c.env.DB, c.req.param('id'))) });
});

sports.delete('/admin/tournaments/:id', async (c) => {
  const user = await verifyUser(c.req.raw, c.env);
  if (!isAdmin(user)) return c.json({ error: 'Only site admins can delete a tournament.' }, 403);
  const id = c.req.param('id');
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM sports_match_events WHERE match_id IN (SELECT id FROM sports_matches WHERE tournament_id = ?)').bind(id),
    db.prepare('DELETE FROM sports_lineups WHERE match_id IN (SELECT id FROM sports_matches WHERE tournament_id = ?)').bind(id),
    db.prepare('DELETE FROM sports_matches WHERE tournament_id = ?').bind(id),
    db.prepare('DELETE FROM sports_players WHERE team_id IN (SELECT id FROM sports_teams WHERE tournament_id = ?)').bind(id),
    db.prepare('DELETE FROM sports_teams WHERE tournament_id = ?').bind(id),
    db.prepare('DELETE FROM sports_live_links WHERE tournament_id = ?').bind(id),
    db.prepare('DELETE FROM sports_tournaments WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// --- Teams ---
function parseTeam(body: any, creating: boolean): { v: Record<string, unknown>; error?: string } {
  const v: Record<string, unknown> = {};
  if (creating || 'name' in body) { const n = str(body.name, 80); if (!n) return { v, error: 'Team name is required.' }; v.name = n; }
  if ('shortName' in body) v.short_name = optStr(body.shortName, 6)?.toUpperCase() ?? null;
  if ('area' in body) v.area = optStr(body.area, 80);
  if ('color' in body) {
    if (body.color === null || body.color === '') v.color = null;
    else if (COLOR_RE.test(body.color)) v.color = body.color;
    else return { v, error: 'Colour must look like #c41e3a.' };
  }
  if ('logo' in body) { const e = parseImage(v, 'logo', body.logo); if (e) return { v, error: e }; }
  return { v };
}

sports.post('/admin/tournaments/:id/teams', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const t = await loadTournament(c.env.DB, c.req.param('id'));
  if (!t) return c.json({ error: 'Tournament not found.' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parseTeam(body, true);
  if (error) return c.json({ error }, 400);
  const id = uid();
  const cols = ['id', 'tournament_id', ...Object.keys(v)];
  await c.env.DB.prepare(`INSERT INTO sports_teams (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(id, t.id, ...Object.values(v)).run();
  const row = await c.env.DB.prepare('SELECT * FROM sports_teams WHERE id = ?').bind(id).first();
  return c.json({ team: teamJson(row) }, 201);
});

sports.patch('/admin/teams/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parseTeam(body, false);
  if (error) return c.json({ error }, 400);
  if (!Object.keys(v).length) return c.json({ error: 'Nothing to change.' }, 400);
  const r = await c.env.DB.prepare(`UPDATE sports_teams SET ${Object.keys(v).map((k) => k + ' = ?').join(', ')} WHERE id = ?`).bind(...Object.values(v), c.req.param('id')).run();
  if (!r.meta.changes) return c.json({ error: 'Team not found.' }, 404);
  return c.json({ team: teamJson(await c.env.DB.prepare('SELECT * FROM sports_teams WHERE id = ?').bind(c.req.param('id')).first()) });
});

sports.delete('/admin/teams/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const id = c.req.param('id');
  const used = await c.env.DB.prepare('SELECT match_no FROM sports_matches WHERE home_team_id = ? OR away_team_id = ? LIMIT 1').bind(id, id).first<any>();
  if (used) return c.json({ error: `This team is in match ${used.match_no}. Remove it from its matches first.` }, 400);
  const db = c.env.DB;
  await db.batch([db.prepare('DELETE FROM sports_players WHERE team_id = ?').bind(id), db.prepare('DELETE FROM sports_teams WHERE id = ?').bind(id)]);
  return c.json({ ok: true });
});

// --- Players ---
function parsePlayer(body: any, creating: boolean): { v: Record<string, unknown>; error?: string } {
  const v: Record<string, unknown> = {};
  if (creating || 'name' in body) { const n = str(body.name, 80); if (!n) return { v, error: 'Player name is required.' }; v.name = n; }
  if ('number' in body) { const n = optInt(body.number, 0, 99); if (n === undefined) return { v, error: 'Shirt number must be 0 to 99.' }; v.number = n; }
  if ('position' in body) {
    if (body.position === null || body.position === '') v.position = null;
    else if (POSITIONS.includes(body.position)) v.position = body.position;
    else return { v, error: 'Position must be GK, DEF, MID or FWD.' };
  }
  if ('photo' in body) { const e = parseImage(v, 'photo', body.photo); if (e) return { v, error: e }; }
  return { v };
}

sports.post('/admin/teams/:id/players', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const team = await c.env.DB.prepare('SELECT id FROM sports_teams WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!team) return c.json({ error: 'Team not found.' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parsePlayer(body, true);
  if (error) return c.json({ error }, 400);
  const id = uid();
  const cols = ['id', 'team_id', ...Object.keys(v)];
  await c.env.DB.prepare(`INSERT INTO sports_players (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(id, team.id, ...Object.values(v)).run();
  return c.json({ player: playerJson(await c.env.DB.prepare('SELECT * FROM sports_players WHERE id = ?').bind(id).first()) }, 201);
});

sports.patch('/admin/players/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = parsePlayer(body, false);
  if (error) return c.json({ error }, 400);
  if (!Object.keys(v).length) return c.json({ error: 'Nothing to change.' }, 400);
  const r = await c.env.DB.prepare(`UPDATE sports_players SET ${Object.keys(v).map((k) => k + ' = ?').join(', ')} WHERE id = ?`).bind(...Object.values(v), c.req.param('id')).run();
  if (!r.meta.changes) return c.json({ error: 'Player not found.' }, 404);
  return c.json({ player: playerJson(await c.env.DB.prepare('SELECT * FROM sports_players WHERE id = ?').bind(c.req.param('id')).first()) });
});

sports.delete('/admin/players/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  // Goals and cards keep the player's name (player_name), so results stay readable.
  await c.env.DB.prepare('DELETE FROM sports_players WHERE id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

// --- Winners move on by themselves. A later match whose slot is labelled
// "Winner M1" (also "W1", "Winner of Match 1") gets Match 1's winner as soon
// as Match 1 is full time, and follows any later correction: a changed score,
// penalties or team swaps the winner; reopening the result takes them out.
// Changes then carry on down the bracket if that next match was played too.
const WINNER_LABEL = /^\s*(?:winner|w)\s*(?:of\s*)?(?:m(?:atch)?\.?\s*)?(\d+)\s*$/i;
function winnerOf(m: any): string | null {
  if (!m || m.status !== 'ft' || m.home_score == null || m.away_score == null || !m.home_team_id || !m.away_team_id) return null;
  if (m.home_score !== m.away_score) return m.home_score > m.away_score ? m.home_team_id : m.away_team_id;
  if (m.home_pens != null && m.away_pens != null && m.home_pens !== m.away_pens) return m.home_pens > m.away_pens ? m.home_team_id : m.away_team_id;
  return null;
}
async function advanceWinner(db: D1Database, matchId: string, before?: any, depth = 0): Promise<void> {
  if (depth > 6) return;
  const m = await db.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(matchId).first<any>();
  if (!m) return;
  const winner = winnerOf(m);
  // Teams this match could have sent on before the change, so a stale one can be taken back out.
  const mine = new Set([m.home_team_id, m.away_team_id, before?.home_team_id, before?.away_team_id].filter(Boolean));
  const { results } = await db.prepare(
    'SELECT * FROM sports_matches WHERE tournament_id = ? AND id <> ? AND (home_label IS NOT NULL OR away_label IS NOT NULL)',
  ).bind(m.tournament_id, m.id).all<any>();
  for (const t of results || []) {
    const v: Record<string, string | null> = {};
    for (const side of ['home', 'away'] as const) {
      const hit = WINNER_LABEL.exec(t[side + '_label'] || '');
      if (!hit || Number(hit[1]) !== m.match_no) continue;
      const cur = t[side + '_team_id'];
      const other = t[(side === 'home' ? 'away' : 'home') + '_team_id'];
      if (winner && winner !== cur && winner !== other) v[side + '_team_id'] = winner;
      else if (!winner && cur && mine.has(cur)) v[side + '_team_id'] = null;
    }
    const cols = Object.keys(v);
    if (!cols.length) continue;
    await db.prepare(`UPDATE sports_matches SET ${cols.map((k) => k + ' = ?').join(', ')}, updated_at = datetime('now') WHERE id = ?`)
      .bind(...cols.map((k) => v[k]), t.id).run();
    await advanceWinner(db, t.id, t, depth + 1);
  }
}

// --- Matches ---
async function parseMatch(db: D1Database, tournamentId: string, body: any, creating: boolean): Promise<{ v: Record<string, unknown>; error?: string }> {
  const v: Record<string, unknown> = {};
  if (creating || 'matchNo' in body) { const n = optInt(body.matchNo, 1, 999); if (!n) return { v, error: 'Match number is required (1 to 999).' }; v.match_no = n; }
  if ('round' in body) v.round = optStr(body.round, 60);
  if ('groupName' in body) v.group_name = optStr(body.groupName, 30);
  if ('homeLabel' in body) v.home_label = optStr(body.homeLabel, 60);
  if ('awayLabel' in body) v.away_label = optStr(body.awayLabel, 60);
  if ('venue' in body) v.venue = optStr(body.venue, 200);
  if ('report' in body) v.report = optStr(body.report, 8000);
  for (const [k, col] of [['homeTeamId', 'home_team_id'], ['awayTeamId', 'away_team_id']] as const) {
    if (k in body) {
      if (!body[k]) { v[col] = null; continue; }
      const ok = await db.prepare('SELECT 1 FROM sports_teams WHERE id = ? AND tournament_id = ?').bind(body[k], tournamentId).first();
      if (!ok) return { v, error: 'That team is not in this tournament.' };
      v[col] = body[k];
    }
  }
  if (v.home_team_id && v.home_team_id === v.away_team_id) return { v, error: 'A team cannot play itself.' };
  if ('kickoff' in body) {
    if (!body.kickoff) v.kickoff = null;
    else if (KICKOFF_RE.test(body.kickoff)) v.kickoff = body.kickoff;
    else return { v, error: 'Kick-off must be a date (and optionally a time).' };
  }
  if ('status' in body) { if (!STATUSES.includes(body.status)) return { v, error: 'Bad match status.' }; v.status = body.status; }
  for (const [k, col] of [['homeScore', 'home_score'], ['awayScore', 'away_score'], ['homePens', 'home_pens'], ['awayPens', 'away_pens']] as const) {
    if (k in body) { const n = optInt(body[k], 0, 99); if (n === undefined) return { v, error: 'Scores must be 0 to 99.' }; v[col] = n; }
  }
  if ('potmPlayerId' in body) {
    if (!body.potmPlayerId) { v.potm_player_id = null; }
    else {
      const p = await db.prepare(`SELECT p.name FROM sports_players p JOIN sports_teams t ON t.id = p.team_id WHERE p.id = ? AND t.tournament_id = ?`).bind(body.potmPlayerId, tournamentId).first<any>();
      if (!p) return { v, error: 'Player of the match must be a player in this tournament.' };
      v.potm_player_id = body.potmPlayerId; v.potm_name = p.name;
    }
  }
  if ('potmName' in body && !('potmPlayerId' in body && body.potmPlayerId)) v.potm_name = optStr(body.potmName, 80);
  return { v };
}

sports.post('/admin/tournaments/:id/matches', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const t = await loadTournament(c.env.DB, c.req.param('id'));
  if (!t) return c.json({ error: 'Tournament not found.' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = await parseMatch(c.env.DB, t.id, body, true);
  if (error) return c.json({ error }, 400);
  if (await c.env.DB.prepare('SELECT 1 FROM sports_matches WHERE tournament_id = ? AND match_no = ?').bind(t.id, v.match_no).first())
    return c.json({ error: `Match ${v.match_no} already exists.` }, 400);
  const id = uid();
  const cols = ['id', 'tournament_id', 'updated_by', ...Object.keys(v)];
  await c.env.DB.prepare(`INSERT INTO sports_matches (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`).bind(id, t.id, u.name || u.email, ...Object.values(v)).run();
  return c.json({ match: matchJson(await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(id).first()) }, 201);
});

sports.patch('/admin/matches/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!m) return c.json({ error: 'Match not found.' }, 404);
  const body = await c.req.json().catch(() => ({}));
  const { v, error } = await parseMatch(c.env.DB, m.tournament_id, body, false);
  if (error) return c.json({ error }, 400);
  if (!Object.keys(v).length) return c.json({ error: 'Nothing to change.' }, 400);
  const home = 'home_team_id' in v ? v.home_team_id : m.home_team_id;
  const away = 'away_team_id' in v ? v.away_team_id : m.away_team_id;
  if (home && home === away) return c.json({ error: 'A team cannot play itself.' }, 400);
  if ('match_no' in v && v.match_no !== m.match_no &&
    await c.env.DB.prepare('SELECT 1 FROM sports_matches WHERE tournament_id = ? AND match_no = ?').bind(m.tournament_id, v.match_no).first())
    return c.json({ error: `Match ${v.match_no} already exists.` }, 400);
  await c.env.DB.prepare(`UPDATE sports_matches SET ${Object.keys(v).map((k) => k + ' = ?').join(', ')}, updated_by = ?, updated_at = datetime('now') WHERE id = ?`)
    .bind(...Object.values(v), u.name || u.email, m.id).run();
  await advanceWinner(c.env.DB, m.id, m);
  return c.json({ match: matchJson(await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(m.id).first()) });
});

sports.delete('/admin/matches/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const id = c.req.param('id');
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM sports_match_events WHERE match_id = ?').bind(id),
    db.prepare('DELETE FROM sports_lineups WHERE match_id = ?').bind(id),
    db.prepare('DELETE FROM sports_matches WHERE id = ?').bind(id),
  ]);
  return c.json({ ok: true });
});

// --- Goals and cards. Adding or removing a goal also moves the score. ---
function scoreDelta(m: any, teamId: string, kind: string): { col: 'home_score' | 'away_score' } | null {
  if (!GOAL_KINDS.includes(kind)) return null;
  const forHome = kind === 'own_goal' ? teamId === m.away_team_id : teamId === m.home_team_id;
  return { col: forHome ? 'home_score' : 'away_score' };
}

sports.post('/admin/matches/:id/events', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!m) return c.json({ error: 'Match not found.' }, 404);
  const body = await c.req.json().catch(() => ({}));
  if (!KINDS.includes(body.kind)) return c.json({ error: 'Kind must be goal, penalty, own_goal, yellow or red.' }, 400);
  if (!body.teamId || (body.teamId !== m.home_team_id && body.teamId !== m.away_team_id)) return c.json({ error: 'Pick one of the two teams in this match.' }, 400);
  const minute = optInt(body.minute, 0, 150);
  if (minute === undefined) return c.json({ error: 'Minute must be 0 to 150.' }, 400);
  let playerName = str(body.playerName, 80) || null;
  let playerId: string | null = null;
  if (body.playerId) {
    const p = await c.env.DB.prepare('SELECT id, name FROM sports_players WHERE id = ? AND team_id = ?').bind(body.playerId, body.teamId).first<any>();
    if (!p) return c.json({ error: 'That player is not in this team.' }, 400);
    playerId = p.id; playerName = p.name;
  }
  if (!playerName) return c.json({ error: 'Pick a player or type a name.' }, 400);
  const id = uid();
  const stmts = [c.env.DB.prepare('INSERT INTO sports_match_events (id, match_id, team_id, player_id, player_name, kind, minute) VALUES (?,?,?,?,?,?,?)')
    .bind(id, m.id, body.teamId, playerId, playerName, body.kind, minute)];
  const d = scoreDelta(m, body.teamId, body.kind);
  if (d) stmts.push(c.env.DB.prepare(`UPDATE sports_matches SET ${d.col} = COALESCE(${d.col}, 0) + 1, updated_by = ?, updated_at = datetime('now') WHERE id = ?`).bind(u.name || u.email, m.id));
  await c.env.DB.batch(stmts);
  if (d) await advanceWinner(c.env.DB, m.id, m);
  const match = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(m.id).first();
  return c.json({ event: eventJson(await c.env.DB.prepare('SELECT * FROM sports_match_events WHERE id = ?').bind(id).first()), match: matchJson(match) }, 201);
});

sports.delete('/admin/events/:id', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const ev = await c.env.DB.prepare('SELECT * FROM sports_match_events WHERE id = ?').bind(c.req.param('id')).first<any>();
  if (!ev) return c.json({ error: 'Not found.' }, 404);
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(ev.match_id).first<any>();
  const stmts = [c.env.DB.prepare('DELETE FROM sports_match_events WHERE id = ?').bind(ev.id)];
  const d = m && scoreDelta(m, ev.team_id, ev.kind);
  if (d) stmts.push(c.env.DB.prepare(`UPDATE sports_matches SET ${d.col} = MAX(COALESCE(${d.col}, 0) - 1, 0), updated_at = datetime('now') WHERE id = ?`).bind(m.id));
  await c.env.DB.batch(stmts);
  if (d) await advanceWinner(c.env.DB, m.id, m);
  const match = m ? await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(m.id).first() : null;
  return c.json({ ok: true, match: match ? matchJson(match) : null });
});

// --- Line-ups: a formation plus the starting players, GK first. ---
sports.put('/admin/matches/:id/lineups/:teamId', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const m = await c.env.DB.prepare('SELECT m.*, t.team_size FROM sports_matches m JOIN sports_tournaments t ON t.id = m.tournament_id WHERE m.id = ?').bind(c.req.param('id')).first<any>();
  if (!m) return c.json({ error: 'Match not found.' }, 404);
  const teamId = c.req.param('teamId');
  if (teamId !== m.home_team_id && teamId !== m.away_team_id) return c.json({ error: 'That team is not playing this match.' }, 400);
  const body = await c.req.json().catch(() => ({}));
  if (!(FORMATIONS[m.team_size] || []).includes(body.formation)) return c.json({ error: 'Pick one of the listed formations.' }, 400);
  const starters: (string | null)[] = Array.isArray(body.starters) ? body.starters.slice(0, m.team_size).map((x: any) => (x ? String(x) : null)) : [];
  while (starters.length < m.team_size) starters.push(null);
  const subs: string[] = Array.isArray(body.subs) ? body.subs.filter(Boolean).map(String).slice(0, 15) : [];
  const ids = [...starters.filter(Boolean) as string[], ...subs];
  if (new Set(ids).size !== ids.length) return c.json({ error: 'A player is picked twice.' }, 400);
  if (ids.length) {
    const { results } = await c.env.DB.prepare(`SELECT id FROM sports_players WHERE team_id = ? AND id IN (${ids.map(() => '?').join(',')})`).bind(teamId, ...ids).all();
    if ((results || []).length !== ids.length) return c.json({ error: 'Every player must be in this team\'s squad.' }, 400);
  }
  await c.env.DB.prepare(`INSERT INTO sports_lineups (match_id, team_id, formation, starters, subs, updated_at) VALUES (?,?,?,?,?, datetime('now'))
    ON CONFLICT (match_id, team_id) DO UPDATE SET formation = excluded.formation, starters = excluded.starters, subs = excluded.subs, updated_at = excluded.updated_at`)
    .bind(m.id, teamId, body.formation, JSON.stringify(starters), JSON.stringify(subs)).run();
  return c.json({ lineup: lineupJson(await c.env.DB.prepare('SELECT * FROM sports_lineups WHERE match_id = ? AND team_id = ?').bind(m.id, teamId).first()) });
});

sports.delete('/admin/matches/:id/lineups/:teamId', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  await c.env.DB.prepare('DELETE FROM sports_lineups WHERE match_id = ? AND team_id = ?').bind(c.req.param('id'), c.req.param('teamId')).run();
  return c.json({ ok: true });
});

// --- Secret live-scoring link ---
// Staff make one link per tournament. Anyone with it (no login) can log goals
// and the Man of the Match at /sports/live/<token>. Making a new link replaces
// the old one; turning it off stops it working.
const newToken = () => b64u(crypto.getRandomValues(new Uint8Array(24)));

sports.get('/admin/tournaments/:id/live-link', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const t = await loadTournament(c.env.DB, c.req.param('id'));
  if (!t) return c.json({ error: 'Tournament not found.' }, 404);
  const row = await c.env.DB.prepare('SELECT token, created_by, created_at FROM sports_live_links WHERE tournament_id = ?').bind(t.id).first<any>();
  return c.json({ token: row?.token ?? null, createdBy: row?.created_by ?? null, createdAt: row?.created_at ?? null });
});

// POST makes the link, or replaces it with a fresh one (the old link stops working).
sports.post('/admin/tournaments/:id/live-link', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  const t = await loadTournament(c.env.DB, c.req.param('id'));
  if (!t) return c.json({ error: 'Tournament not found.' }, 404);
  const token = newToken();
  await c.env.DB.prepare(
    `INSERT INTO sports_live_links (tournament_id, token, created_by, created_at) VALUES (?, ?, ?, datetime('now'))
     ON CONFLICT (tournament_id) DO UPDATE SET token = excluded.token, created_by = excluded.created_by, created_at = excluded.created_at`,
  ).bind(t.id, token, u.name || u.email).run();
  return c.json({ token });
});

sports.delete('/admin/tournaments/:id/live-link', async (c) => {
  const u = await staff(c); if (u instanceof Response) return u;
  await c.env.DB.prepare('DELETE FROM sports_live_links WHERE tournament_id = ?').bind(c.req.param('id')).run();
  return c.json({ ok: true });
});

// ---------- Live link routes (no login: the token is the key) ----------

const LIVE_UNDO_HOURS = 3;     // how long a logged goal can be undone from the link
const LIVE_MAX_WRITES = 40;    // writes per IP per 10 minutes
const LIVE_MAX_GOALS = 40;     // sanity cap on one side's score

async function liveTournament(c: any): Promise<any | Response> {
  const token = c.req.param('token') || '';
  if (!/^[A-Za-z0-9_-]{20,64}$/.test(token)) return c.json({ error: 'This link is not active.' }, 404);
  const t = await c.env.DB.prepare('SELECT t.* FROM sports_live_links l JOIN sports_tournaments t ON t.id = l.tournament_id WHERE l.token = ?').bind(token).first() as any;
  if (!t) return c.json({ error: 'This link is not active. Ask the sports desk for the new one.' }, 404);
  return t;
}

// Counts a write for this IP; returns a 429 response once over the limit.
async function liveThrottle(c: any): Promise<Response | null> {
  const ip = b64u(await crypto.subtle.digest('SHA-256', enc.encode((c.req.header('cf-connecting-ip') || 'unknown') + '|sports-live|' + c.env.AUTH_JWT_SECRET)));
  const slot = new Date(Math.floor(Date.now() / 600_000) * 600_000).toISOString();
  const row = await c.env.DB.prepare('SELECT count FROM sports_live_tries WHERE ip_hash = ? AND slot = ?').bind(ip, slot).first() as { count: number } | null;
  if ((row?.count ?? 0) >= LIVE_MAX_WRITES) return c.json({ error: 'Too many updates from this phone. Wait a few minutes.' }, 429);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO sports_live_tries (ip_hash, slot, count) VALUES (?, ?, 1) ON CONFLICT (ip_hash, slot) DO UPDATE SET count = count + 1').bind(ip, slot),
    c.env.DB.prepare('DELETE FROM sports_live_tries WHERE slot < ?').bind(new Date(Date.now() - 86_400_000).toISOString()),
  ]);
  return null;
}

const liveEventJson = (r: any) => ({ ...eventJson(r), viaLink: !!r.added_by });

// GET /live/:token -> everything the scorer page needs
sports.get('/live/:token', async (c) => {
  const t = await liveTournament(c); if (t instanceof Response) return t;
  const db = c.env.DB;
  const [teams, players, matches, events] = await db.batch([
    db.prepare('SELECT * FROM sports_teams WHERE tournament_id = ? ORDER BY name').bind(t.id),
    db.prepare('SELECT p.* FROM sports_players p JOIN sports_teams tm ON tm.id = p.team_id WHERE tm.tournament_id = ? ORDER BY p.number IS NULL, p.number, p.name').bind(t.id),
    db.prepare('SELECT * FROM sports_matches WHERE tournament_id = ? ORDER BY match_no').bind(t.id),
    db.prepare('SELECT e.* FROM sports_match_events e JOIN sports_matches m ON m.id = e.match_id WHERE m.tournament_id = ? ORDER BY e.minute IS NULL, e.minute, e.created_at').bind(t.id),
  ]);
  c.header('Cache-Control', 'no-store');
  return c.json({
    tournament: { name: t.name, slug: t.slug, teamSize: t.team_size, venue: t.venue },
    undoHours: LIVE_UNDO_HOURS,
    teams: (teams.results || []).map(teamJson),
    players: (players.results || []).map(playerJson),
    matches: (matches.results || []).map(matchJson),
    events: (events.results || []).map(liveEventJson),
  });
});

async function liveMatch(c: any, t: any): Promise<any | Response> {
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE tournament_id = ? AND match_no = ?').bind(t.id, Number(c.req.param('no'))).first() as any;
  if (!m) return c.json({ error: 'Match not found.' }, 404);
  if (!m.home_team_id || !m.away_team_id) return c.json({ error: 'The teams for this match are not set yet.' }, 400);
  if (m.status === 'cancelled' || m.status === 'postponed') return c.json({ error: 'This match is ' + m.status + '.' }, 400);
  return m;
}

// Picks a squad player if given, else a typed name.
async function livePlayer(c: any, teamId: string, body: any): Promise<{ id: string | null; name: string } | string> {
  if (body.playerId) {
    const p = await c.env.DB.prepare('SELECT id, name FROM sports_players WHERE id = ? AND team_id = ?').bind(body.playerId, teamId).first() as any;
    if (!p) return 'That player is not in this team.';
    return { id: p.id, name: p.name };
  }
  const name = cleanName(body.playerName);
  if (name.length < 2) return 'Type the player\'s name.';
  return { id: null, name };
}

// POST /live/:token/matches/:no/goals {teamId, playerId|playerName, minute?, kind?, by}
sports.post('/live/:token/matches/:no/goals', async (c) => {
  const t = await liveTournament(c); if (t instanceof Response) return t;
  const m = await liveMatch(c, t); if (m instanceof Response) return m;
  const body = await c.req.json().catch(() => ({}));
  const by = cleanName(body.by);
  if (by.length < 2) return c.json({ error: 'Type your name first, so we know who logged this.' }, 400);
  const kind = body.kind || 'goal';
  if (!GOAL_KINDS.includes(kind)) return c.json({ error: 'Kind must be goal, penalty or own_goal.' }, 400);
  if (body.teamId !== m.home_team_id && body.teamId !== m.away_team_id) return c.json({ error: 'Pick one of the two teams in this match.' }, 400);
  if (m.status === 'ft') return c.json({ error: 'This match has finished. Ask the sports desk to correct it.' }, 400);
  const minute = optInt(body.minute ?? null, 0, 150); // the minute is optional
  if (minute === undefined) return c.json({ error: 'Minute must be 0 to 150.' }, 400);
  const p = await livePlayer(c, body.teamId, body); if (typeof p === 'string') return c.json({ error: p }, 400);
  const d = scoreDelta(m, body.teamId, kind)!;
  if ((m[d.col] ?? 0) >= LIVE_MAX_GOALS) return c.json({ error: 'That score looks too high. Ask the sports desk.' }, 400);
  const limited = await liveThrottle(c); if (limited) return limited;

  const id = uid();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO sports_match_events (id, match_id, team_id, player_id, player_name, kind, minute, added_by) VALUES (?,?,?,?,?,?,?,?)')
      .bind(id, m.id, body.teamId, p.id, p.name, kind, minute, by),
    // The first goal puts the match live; the other side's score starts at 0.
    c.env.DB.prepare(`UPDATE sports_matches SET
        home_score = COALESCE(home_score, 0) + ?, away_score = COALESCE(away_score, 0) + ?,
        status = CASE WHEN status = 'scheduled' THEN 'live' ELSE status END,
        updated_by = ?, updated_at = datetime('now') WHERE id = ?`).bind(d.col === 'home_score' ? 1 : 0, d.col === 'away_score' ? 1 : 0, by + ' (live link)', m.id),
  ]);
  const match = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(m.id).first();
  return c.json({ event: liveEventJson(await c.env.DB.prepare('SELECT * FROM sports_match_events WHERE id = ?').bind(id).first()), match: matchJson(match) }, 201);
});

// DELETE /live/:token/events/:id -> undo a goal logged through the link (recent ones only)
sports.delete('/live/:token/events/:id', async (c) => {
  const t = await liveTournament(c); if (t instanceof Response) return t;
  const ev = await c.env.DB.prepare(
    `SELECT e.* FROM sports_match_events e JOIN sports_matches m ON m.id = e.match_id
     WHERE e.id = ? AND m.tournament_id = ? AND e.added_by IS NOT NULL AND e.created_at > datetime('now', ?)`,
  ).bind(c.req.param('id'), t.id, `-${LIVE_UNDO_HOURS} hours`).first<any>();
  if (!ev) return c.json({ error: 'That goal can no longer be undone here. Ask the sports desk.' }, 404);
  const limited = await liveThrottle(c); if (limited) return limited;
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(ev.match_id).first<any>();
  const stmts = [c.env.DB.prepare('DELETE FROM sports_match_events WHERE id = ?').bind(ev.id)];
  const d = m && scoreDelta(m, ev.team_id, ev.kind);
  if (d) stmts.push(c.env.DB.prepare(`UPDATE sports_matches SET ${d.col} = MAX(COALESCE(${d.col}, 0) - 1, 0), updated_at = datetime('now') WHERE id = ?`).bind(m.id));
  await c.env.DB.batch(stmts);
  if (d) await advanceWinner(c.env.DB, m.id, m);
  const match = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(ev.match_id).first();
  return c.json({ ok: true, match: match ? matchJson(match) : null });
});

// POST /live/:token/matches/:no/potm {teamId, playerId|playerName, by}
// Naming the Man of the Match also marks the match full time.
sports.post('/live/:token/matches/:no/potm', async (c) => {
  const t = await liveTournament(c); if (t instanceof Response) return t;
  const m = await liveMatch(c, t); if (m instanceof Response) return m;
  const body = await c.req.json().catch(() => ({}));
  const by = cleanName(body.by);
  if (by.length < 2) return c.json({ error: 'Type your name first, so we know who logged this.' }, 400);
  if (body.teamId !== m.home_team_id && body.teamId !== m.away_team_id) return c.json({ error: 'Pick the team this player plays for.' }, 400);
  const p = await livePlayer(c, body.teamId, body); if (typeof p === 'string') return c.json({ error: p }, 400);
  const limited = await liveThrottle(c); if (limited) return limited;
  await c.env.DB.prepare(
    `UPDATE sports_matches SET potm_player_id = ?, potm_name = ?,
       home_score = COALESCE(home_score, 0), away_score = COALESCE(away_score, 0),
       status = CASE WHEN status IN ('scheduled', 'live') THEN 'ft' ELSE status END,
       updated_by = ?, updated_at = datetime('now') WHERE id = ?`,
  ).bind(p.id, p.name, by + ' (live link)', m.id).run();
  await advanceWinner(c.env.DB, m.id, m);
  const match = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE id = ?').bind(m.id).first();
  return c.json({ match: matchJson(match) });
});

// =====================================================================
// Public routes
// =====================================================================

// GET /sports -> every tournament, newest first
sports.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT t.*,
      (SELECT COUNT(*) FROM sports_teams WHERE tournament_id = t.id) AS team_count,
      (SELECT COUNT(*) FROM sports_matches WHERE tournament_id = t.id) AS match_count
    FROM sports_tournaments t ORDER BY CASE t.status WHEN 'live' THEN 0 WHEN 'upcoming' THEN 1 ELSE 2 END, COALESCE(t.starts_on, t.created_at) DESC`).all();
  return c.json({ tournaments: (results || []).map((r: any) => ({ ...tJson(r), teamCount: r.team_count, matchCount: r.match_count })) });
});

// GET /sports/:slug -> tournament, teams with squads, matches, all goals/cards
sports.get('/:slug', async (c) => {
  const t = await loadTournament(c.env.DB, c.req.param('slug'));
  if (!t) return c.json({ error: 'Not found' }, 404);
  const db = c.env.DB;
  const [teams, players, matches, events] = await db.batch([
    db.prepare('SELECT * FROM sports_teams WHERE tournament_id = ? ORDER BY name').bind(t.id),
    db.prepare('SELECT p.* FROM sports_players p JOIN sports_teams tm ON tm.id = p.team_id WHERE tm.tournament_id = ? ORDER BY p.number IS NULL, p.number, p.name').bind(t.id),
    db.prepare('SELECT * FROM sports_matches WHERE tournament_id = ? ORDER BY match_no').bind(t.id),
    db.prepare('SELECT e.* FROM sports_match_events e JOIN sports_matches m ON m.id = e.match_id WHERE m.tournament_id = ? ORDER BY e.minute IS NULL, e.minute, e.created_at').bind(t.id),
  ]);
  return c.json({
    tournament: tJson(t),
    formations: FORMATIONS[t.team_size] || [],
    teams: (teams.results || []).map(teamJson),
    players: (players.results || []).map(playerJson),
    matches: (matches.results || []).map(matchJson),
    events: (events.results || []).map(eventJson),
  });
});

// GET /sports/:slug/match/:no -> one match with line-ups
sports.get('/:slug/match/:no', async (c) => {
  const t = await loadTournament(c.env.DB, c.req.param('slug'));
  if (!t) return c.json({ error: 'Not found' }, 404);
  const m = await c.env.DB.prepare('SELECT * FROM sports_matches WHERE tournament_id = ? AND match_no = ?').bind(t.id, Number(c.req.param('no'))).first<any>();
  if (!m) return c.json({ error: 'Not found' }, 404);
  const db = c.env.DB;
  const teamIds = [m.home_team_id, m.away_team_id].filter(Boolean);
  const [teams, players, events, lineups] = await db.batch([
    db.prepare(`SELECT * FROM sports_teams WHERE id IN (?, ?)`).bind(teamIds[0] || '', teamIds[1] || ''),
    db.prepare(`SELECT * FROM sports_players WHERE team_id IN (?, ?) ORDER BY number IS NULL, number, name`).bind(teamIds[0] || '', teamIds[1] || ''),
    db.prepare('SELECT * FROM sports_match_events WHERE match_id = ? ORDER BY minute IS NULL, minute, created_at').bind(m.id),
    db.prepare('SELECT * FROM sports_lineups WHERE match_id = ?').bind(m.id),
  ]);
  return c.json({
    tournament: tJson(t),
    match: matchJson(m),
    teams: (teams.results || []).map(teamJson),
    players: (players.results || []).map(playerJson),
    events: (events.results || []).map(eventJson),
    lineups: (lineups.results || []).map(lineupJson),
  });
});
