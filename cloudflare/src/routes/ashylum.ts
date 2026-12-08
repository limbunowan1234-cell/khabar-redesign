import { Hono } from 'hono';
import {
  MAX_HUMANS, MOVE_TIMEOUT_MS, addHuman, humans, newLobby, resolveRound, startTable, submitMove, viewFor, waitingOn,
  type Move, type TableState,
} from '../lib/traitorsTable';
import {
  AUCTION_SEATS, BID_TIMEOUT_MS, addAuctionHuman, auctionHumans, auctionView, bidsWaiting, newAuctionLobby, resolveLot,
  startAuction, submitBid, type AuctionState,
} from '../lib/bloodAuction';

type Bindings = { DB: D1Database; AUTH_JWT_SECRET: string };

export const ashylum = new Hono<{ Bindings: Bindings }>();

// Friend rooms for the Ashylum practice games at /play/ashylum: Traitor's
// Table (state without a `game` field, from before Blood Auction rooms
// existed) and Blood Auction (`game: 'auction'`). No login: each browser gets a random seat token. Clients
// poll GET /rooms/:code every couple of seconds; a round resolves as soon as
// every paired human has moved, or lazily on the next request once
// MOVE_TIMEOUT_MS has passed (missing moves count as Trust).

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_ROOMS_PER_DAY = 40;

interface Row { code: string; state: string; tokens: string; version: number }
type AnyState = TableState | AuctionState;
const isAuction = (s: AnyState): s is AuctionState => (s as AuctionState).game === 'auction';
const view = (s: AnyState, seat: number) => (isAuction(s) ? auctionView(s, seat) : viewFor(s, seat));
const seatLimit = (s: AnyState) => (isAuction(s) ? AUCTION_SEATS : MAX_HUMANS);
const humanCount = (s: AnyState) => (isAuction(s) ? auctionHumans(s) : humans(s)).length;
const roundOf = (s: AnyState) => (isAuction(s) ? s.index : s.round);
type Tokens = Record<string, number>;

const rng = () => Math.random();
function randomString(len: number, alphabet: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
}
const newToken = () => randomString(32, 'abcdefghijklmnopqrstuvwxyz0123456789');
const isCode = (c: string) => /^[A-Z0-9]{6}$/.test(c);

async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function takeLimit(env: Bindings, ip: string | null): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const key = await sha256((ip || 'unknown') + '|ashylum|' + env.AUTH_JWT_SECRET);
  const used = await env.DB.prepare('SELECT count FROM ashylum_limits WHERE ip_hash = ? AND day = ?').bind(key, day).first<{ count: number }>();
  if ((used?.count || 0) >= MAX_ROOMS_PER_DAY) return false;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO ashylum_limits (ip_hash, day, count) VALUES (?, ?, 1) ON CONFLICT (ip_hash, day) DO UPDATE SET count = count + 1').bind(key, day),
    env.DB.prepare("DELETE FROM ashylum_limits WHERE day < date('now', '-3 days')"),
    env.DB.prepare("DELETE FROM ashylum_rooms WHERE updated_at < datetime('now', '-2 days')"),
  ]);
  return true;
}

async function load(env: Bindings, code: string): Promise<Row | null> {
  return env.DB.prepare('SELECT code, state, tokens, version FROM ashylum_rooms WHERE code = ?').bind(code).first<Row>();
}

// Read-modify-write with an optimistic version check, retried on conflict.
// `change` returns false to leave the row untouched.
async function mutate(
  env: Bindings,
  code: string,
  change: (s: AnyState, t: Tokens) => boolean | string,
): Promise<{ ok: true; state: AnyState; tokens: Tokens } | { ok: false; error: string; status: 400 | 403 | 404 | 409 }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await load(env, code);
    if (!row) return { ok: false, error: 'Room not found', status: 404 };
    const state = JSON.parse(row.state) as AnyState;
    const tokens = JSON.parse(row.tokens) as Tokens;
    const res = change(state, tokens);
    if (typeof res === 'string') return { ok: false, error: res, status: 400 };
    if (!res) return { ok: true, state, tokens };
    const upd = await env.DB.prepare(
      "UPDATE ashylum_rooms SET state = ?, tokens = ?, version = version + 1, updated_at = datetime('now') WHERE code = ? AND version = ?",
    ).bind(JSON.stringify(state), JSON.stringify(tokens), code, row.version).run();
    if (upd.meta.changes === 1) return { ok: true, state, tokens };
  }
  return { ok: false, error: 'Busy, try again', status: 409 };
}

// Resolves the round if everyone has moved or time ran out.
function settle(s: AnyState, now: number): boolean {
  if (s.phase !== 'play') return false;
  if (isAuction(s)) {
    if (bidsWaiting(s).length === 0 || now - s.roundStartedAt > BID_TIMEOUT_MS) {
      resolveLot(s, rng, now);
      return true;
    }
    return false;
  }
  if (waitingOn(s).length === 0 || now - s.roundStartedAt > MOVE_TIMEOUT_MS) {
    resolveRound(s, rng, now);
    return true;
  }
  return false;
}

const seatOf = (tokens: Tokens, token: unknown) => (typeof token === 'string' && token in tokens ? tokens[token] : null);

ashylum.post('/rooms', async (c) => {
  const body = await c.req.json<{ name?: string; game?: string }>().catch(() => ({}) as { name?: string; game?: string });
  if (!(await takeLimit(c.env, c.req.header('cf-connecting-ip') ?? null))) return c.json({ error: 'Too many rooms today' }, 429);
  const state: AnyState = body.game === 'auction' ? newAuctionLobby(body.name ?? '') : newLobby(body.name ?? '');
  const token = newToken();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomString(6, CODE_ALPHABET);
    const ins = await c.env.DB.prepare('INSERT OR IGNORE INTO ashylum_rooms (code, state, tokens) VALUES (?, ?, ?)')
      .bind(code, JSON.stringify(state), JSON.stringify({ [token]: 0 })).run();
    if (ins.meta.changes === 1) return c.json({ code, token, seat: 0, view: view(state, 0) });
  }
  return c.json({ error: 'Could not open a room' }, 500);
});

ashylum.post('/rooms/:code/join', async (c) => {
  const code = c.req.param('code').toUpperCase();
  if (!isCode(code)) return c.json({ error: 'Room not found' }, 404);
  const body = await c.req.json<{ name?: string }>().catch(() => ({}) as { name?: string });
  const token = newToken();
  let seat: number | null = null;
  const r = await mutate(c.env, code, (s, t) => {
    if (s.phase !== 'lobby') return 'This game has already started';
    if (s.seats.length >= seatLimit(s)) return 'This room is full';
    seat = isAuction(s) ? addAuctionHuman(s, body.name ?? '') : addHuman(s, body.name ?? '');
    if (seat === null) return 'This room is full';
    t[token] = seat;
    return true;
  });
  if (!r.ok) return c.json({ error: r.error }, r.status);
  return c.json({ code, token, seat, view: view(r.state, seat!) });
});

ashylum.post('/rooms/:code/start', async (c) => {
  const code = c.req.param('code').toUpperCase();
  const body = await c.req.json<{ token?: string }>().catch(() => ({}) as { token?: string });
  let seat: number | null = null;
  const r = await mutate(c.env, code, (s, t) => {
    seat = seatOf(t, body.token);
    if (seat !== 0) return 'Only the host can start';
    if (s.phase !== 'lobby') return false;
    if (humanCount(s) < 2) return 'Invite at least one friend first';
    if (isAuction(s)) startAuction(s, rng, Date.now());
    else startTable(s, rng, Date.now());
    return true;
  });
  if (!r.ok) return c.json({ error: r.error }, r.status);
  return c.json({ view: view(r.state, 0) });
});

ashylum.post('/rooms/:code/move', async (c) => {
  const code = c.req.param('code').toUpperCase();
  type MoveBody = { token?: string; move?: Move; bid?: number; round?: number };
  const body = await c.req.json<MoveBody>().catch(() => ({}) as MoveBody);
  let seat: number | null = null;
  const r = await mutate(c.env, code, (s, t) => {
    seat = seatOf(t, body.token);
    if (seat === null) return 'Not in this room';
    if (s.phase !== 'play' || body.round !== roundOf(s)) return settle(s, Date.now());
    const ok = isAuction(s) ? submitBid(s, seat, Number(body.bid)) : submitMove(s, seat, body.move as Move);
    if (!ok) return settle(s, Date.now());
    settle(s, Date.now());
    return true;
  });
  if (!r.ok) return c.json({ error: r.error }, r.status);
  return c.json({ view: view(r.state, seat!) });
});

ashylum.get('/rooms/:code', async (c) => {
  const code = c.req.param('code').toUpperCase();
  if (!isCode(code)) return c.json({ error: 'Room not found' }, 404);
  const token = c.req.query('token');
  let seat: number | null = null;
  const r = await mutate(c.env, code, (s, t) => {
    seat = seatOf(t, token);
    return settle(s, Date.now());
  });
  if (!r.ok) return c.json({ error: r.error }, r.status);
  // Spectators (no token) see the table from an empty seat.
  return c.json({ seat, view: view(r.state, seat ?? -1) });
});
