import { Hono } from 'hono';
import {
  MAX_HUMANS, MOVE_TIMEOUT_MS, addHuman, humans, newLobby, resolveRound, startTable, submitMove, viewFor, waitingOn,
  type Move, type TableState,
} from '../lib/traitorsTable';
import {
  AUCTION_SEATS, BID_TIMEOUT_MS, addAuctionHuman, auctionHumans, auctionView, bidsWaiting, newAuctionLobby, resolveLot,
  startAuction, submitBid, type AuctionState,
} from '../lib/bloodAuction';
import {
  addWallHuman, newWallLobby, settleWalls, startWalls, submitWallMove, type Action as WallAction, type WallRoom,
} from '../lib/wallSiege';
import { cleanChat } from '../lib/chatFilter';

type Bindings = { DB: D1Database; AUTH_JWT_SECRET: string };

export const ashylum = new Hono<{ Bindings: Bindings }>();

// Friend rooms for the Ashylum practice games at /play/ashylum: Traitor's
// Table (state without a `game` field, from before Blood Auction rooms
// existed), Blood Auction (`game: 'auction'`) and Wall Siege (`game: 'walls'`). No login: each browser gets a random seat token. Clients
// poll GET /rooms/:code every couple of seconds; a round resolves as soon as
// every paired human has moved, or lazily on the next request once
// MOVE_TIMEOUT_MS has passed (missing moves count as Trust).

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_ROOMS_PER_DAY = 40;

interface Row { code: string; state: string; tokens: string; version: number }
// Wall Siege rooms (`game: 'walls'`) are two friends, no bots, nothing hidden.
type AnyState = TableState | AuctionState | WallRoom;
const isAuction = (s: AnyState): s is AuctionState => (s as AuctionState).game === 'auction';
const isWalls = (s: AnyState): s is WallRoom => (s as WallRoom).game === 'walls';
const view = (s: AnyState, seat: number) => (isWalls(s) ? s : isAuction(s) ? auctionView(s, seat) : viewFor(s, seat));
const seatLimit = (s: AnyState) => (isWalls(s) ? 2 : isAuction(s) ? AUCTION_SEATS : MAX_HUMANS);
const humanCount = (s: AnyState) => (isWalls(s) ? s.seats.length : (isAuction(s) ? auctionHumans(s) : humans(s)).length);
const roundOf = (s: AnyState) => (isWalls(s) ? s.moves : isAuction(s) ? s.index : s.round);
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

async function takeLimit(env: Bindings, ip: string | null, kind = '', max = MAX_ROOMS_PER_DAY): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const key = await sha256((ip || 'unknown') + '|ashylum' + kind + '|' + env.AUTH_JWT_SECRET);
  const used = await env.DB.prepare('SELECT count FROM ashylum_limits WHERE ip_hash = ? AND day = ?').bind(key, day).first<{ count: number }>();
  if ((used?.count || 0) >= max) return false;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO ashylum_limits (ip_hash, day, count) VALUES (?, ?, 1) ON CONFLICT (ip_hash, day) DO UPDATE SET count = count + 1').bind(key, day),
    env.DB.prepare("DELETE FROM ashylum_limits WHERE day < date('now', '-3 days')"),
    env.DB.prepare("DELETE FROM ashylum_rooms WHERE updated_at < datetime('now', '-2 days')"),
  ]);
  if (kind === '') await sweepTalk(env).catch(() => {});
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
  if (isWalls(s)) return settleWalls(s, now, rng);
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
  const state: AnyState = body.game === 'walls' ? newWallLobby(body.name ?? '') : body.game === 'auction' ? newAuctionLobby(body.name ?? '') : newLobby(body.name ?? '');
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
    seat = isWalls(s) ? addWallHuman(s, body.name ?? '') : isAuction(s) ? addAuctionHuman(s, body.name ?? '') : addHuman(s, body.name ?? '');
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
    if (isWalls(s)) startWalls(s, Date.now());
    else if (isAuction(s)) startAuction(s, rng, Date.now());
    else startTable(s, rng, Date.now());
    return true;
  });
  if (!r.ok) return c.json({ error: r.error }, r.status);
  return c.json({ view: view(r.state, 0) });
});

ashylum.post('/rooms/:code/move', async (c) => {
  const code = c.req.param('code').toUpperCase();
  type MoveBody = { token?: string; move?: Move; bid?: number; action?: WallAction; round?: number };
  const body = await c.req.json<MoveBody>().catch(() => ({}) as MoveBody);
  let seat: number | null = null;
  const r = await mutate(c.env, code, (s, t) => {
    seat = seatOf(t, body.token);
    if (seat === null) return 'Not in this room';
    if (s.phase !== 'play' || body.round !== roundOf(s)) return settle(s, Date.now());
    const a = body.action;
    const ok = isWalls(s)
      ? !!a && typeof a === 'object' && submitWallMove(s, seat, { piece: Number(a.piece), r: Number(a.r), c: Number(a.c), dir: a.dir, breach: !!a.breach }, Date.now())
      : isAuction(s) ? submitBid(s, seat, Number(body.bid)) : submitMove(s, seat, body.move as Move);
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
  const out: Record<string, unknown> = { seat, view: view(r.state, seat ?? -1) };
  // Seated players also get the room's talk: new chat lines, who has voice on,
  // and voice-call signals addressed to them. Older clients don't send
  // `talk` and get the plain response.
  if (seat !== null && c.req.query('talk') === '1') {
    // A talk failure (e.g. the talk tables not migrated yet) must never break the game itself.
    try {
      Object.assign(out, await talkFor(c.env, code, seat, {
        chat: c.req.query('chat'), sig: c.req.query('sig'), voice: c.req.query('voice') === '1',
      }));
    } catch (e) {
      console.error('room talk', e);
    }
  }
  return c.json(out);
});

/* ─────────────── Room talk: chat and voice ─────────────── */

// Chat lines live in ashylum_chat; voice calls are direct phone-to-phone
// WebRTC audio, and the Worker only passes each pair of phones their offer and
// answer (ashylum_signals) and tracks whose mic is on (ashylum_voice).
const VOICE_ALIVE_MS = 12_000;
const SIGNAL_TTL_MS = 60_000;
const CHAT_PAGE = 40;
const CHAT_ROOM_CAP = 600;

async function sweepTalk(env: Bindings) {
  const old = Date.now() - 2 * 24 * 3600_000;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM ashylum_chat WHERE at < ?').bind(old),
    env.DB.prepare('DELETE FROM ashylum_voice WHERE at < ?').bind(Date.now() - 3600_000),
    env.DB.prepare('DELETE FROM ashylum_signals WHERE at < ?').bind(Date.now() - 600_000),
  ]);
}

const cursor = (v: string | undefined) => (v !== undefined && /^\d{1,15}$/.test(v) ? Number(v) : null);

async function talkFor(env: Bindings, code: string, seat: number, q: { chat?: string; sig?: string; voice: boolean }) {
  const now = Date.now();
  const chatAfter = cursor(q.chat);
  const sigAfter = cursor(q.sig);
  if (q.voice) {
    // Heartbeat, written at most every 4 s per seat.
    await env.DB.prepare(
      'INSERT INTO ashylum_voice (code, seat, at) VALUES (?, ?, ?) ON CONFLICT (code, seat) DO UPDATE SET at = excluded.at WHERE ashylum_voice.at < excluded.at - 4000',
    ).bind(code, seat, now).run();
  }
  const [chat, voice, sig] = await env.DB.batch([
    chatAfter === null
      ? env.DB.prepare('SELECT id, seat, text, at FROM (SELECT id, seat, text, at FROM ashylum_chat WHERE code = ? ORDER BY id DESC LIMIT ?) ORDER BY id').bind(code, CHAT_PAGE)
      : env.DB.prepare('SELECT id, seat, text, at FROM ashylum_chat WHERE code = ? AND id > ? ORDER BY id LIMIT ?').bind(code, chatAfter, CHAT_PAGE),
    env.DB.prepare('SELECT seat FROM ashylum_voice WHERE code = ? AND at > ? ORDER BY seat').bind(code, now - VOICE_ALIVE_MS),
    sigAfter === null
      // First poll: start the cursor at the newest signal, so old ones are skipped.
      ? env.DB.prepare('SELECT COALESCE(MAX(id), 0) AS id FROM ashylum_signals')
      : env.DB.prepare('SELECT id, from_seat AS "from", kind, data FROM ashylum_signals WHERE code = ? AND to_seat = ? AND id > ? AND at > ? ORDER BY id LIMIT 20')
        .bind(code, seat, sigAfter, now - SIGNAL_TTL_MS),
  ]);
  const signals = sigAfter === null ? [] : (sig.results as { id: number; from: number; kind: string; data: string }[]);
  const sigCursor = sigAfter === null ? (sig.results[0] as { id: number }).id : signals.reduce((m, x) => Math.max(m, x.id), sigAfter);
  return {
    chat: chat.results,
    voice: (voice.results as { seat: number }[]).map((x) => x.seat),
    signals,
    sigCursor,
  };
}

// The seat behind a token, for talk routes (they never touch the game state).
async function seatFor(env: Bindings, code: string, token: unknown): Promise<{ seat: number; seats: number } | null> {
  if (!isCode(code)) return null;
  const row = await load(env, code);
  if (!row) return null;
  const seat = seatOf(JSON.parse(row.tokens) as Tokens, token);
  if (seat === null) return null;
  return { seat, seats: (JSON.parse(row.state) as AnyState).seats.length };
}

// POST /rooms/:code/chat {token, text}
ashylum.post('/rooms/:code/chat', async (c) => {
  const code = c.req.param('code').toUpperCase();
  const body = await c.req.json<{ token?: string; text?: string }>().catch(() => ({}) as { token?: string; text?: string });
  const who = await seatFor(c.env, code, body.token);
  if (!who) return c.json({ error: 'Not in this room' }, 403);
  const text = cleanChat(body.text);
  if (!text) return c.json({ error: 'Say something first' }, 400);
  const now = Date.now();
  const [last, count] = await c.env.DB.batch([
    c.env.DB.prepare('SELECT MAX(at) AS at FROM ashylum_chat WHERE code = ? AND seat = ?').bind(code, who.seat),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM ashylum_chat WHERE code = ?').bind(code),
  ]);
  if (now - ((last.results[0] as { at: number | null }).at ?? 0) < 900) return c.json({ error: 'Slow down a little' }, 429);
  if ((count.results[0] as { n: number }).n >= CHAT_ROOM_CAP) return c.json({ error: 'This room’s chat is full' }, 429);
  const ins = await c.env.DB.prepare('INSERT INTO ashylum_chat (code, seat, text, at) VALUES (?, ?, ?, ?)').bind(code, who.seat, text, now).run();
  return c.json({ id: ins.meta.last_row_id, seat: who.seat, text, at: now });
});

// POST /rooms/:code/voice {token, on} -> mic on (heartbeat) or off.
ashylum.post('/rooms/:code/voice', async (c) => {
  const code = c.req.param('code').toUpperCase();
  const body = await c.req.json<{ token?: string; on?: boolean }>().catch(() => ({}) as { token?: string; on?: boolean });
  const who = await seatFor(c.env, code, body.token);
  if (!who) return c.json({ error: 'Not in this room' }, 403);
  if (body.on) {
    await c.env.DB.prepare('INSERT INTO ashylum_voice (code, seat, at) VALUES (?, ?, ?) ON CONFLICT (code, seat) DO UPDATE SET at = excluded.at')
      .bind(code, who.seat, Date.now()).run();
  } else {
    await c.env.DB.prepare('DELETE FROM ashylum_voice WHERE code = ? AND seat = ?').bind(code, who.seat).run();
  }
  return c.json({ ok: true });
});

// POST /rooms/:code/signal {token, to, kind, data} -> a WebRTC offer or answer for one seat.
ashylum.post('/rooms/:code/signal', async (c) => {
  const code = c.req.param('code').toUpperCase();
  type SigBody = { token?: string; to?: number; kind?: string; data?: string };
  const body = await c.req.json<SigBody>().catch(() => ({}) as SigBody);
  const who = await seatFor(c.env, code, body.token);
  if (!who) return c.json({ error: 'Not in this room' }, 403);
  const to = Number(body.to);
  if (!Number.isInteger(to) || to < 0 || to >= who.seats || to === who.seat) return c.json({ error: 'Bad seat' }, 400);
  if (body.kind !== 'offer' && body.kind !== 'answer') return c.json({ error: 'Bad signal' }, 400);
  if (typeof body.data !== 'string' || body.data.length > 16_000) return c.json({ error: 'Bad signal' }, 400);
  const now = Date.now();
  const recent = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM ashylum_signals WHERE code = ? AND from_seat = ? AND at > ?')
    .bind(code, who.seat, now - 60_000).first<{ n: number }>();
  if ((recent?.n ?? 0) >= 40) return c.json({ error: 'Slow down a little' }, 429);
  await c.env.DB.prepare('INSERT INTO ashylum_signals (code, from_seat, to_seat, kind, data, at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(code, who.seat, to, body.kind, body.data, now).run();
  return c.json({ ok: true });
});

/* ─────────────── Leaderboard: games played and today's top 10 ─────────────── */

const GAMES = ['cipher', 'knight', 'auction', 'walls', 'traitor'] as const;
type GameId = (typeof GAMES)[number];
const TIERS = ['leader', 'survived', 'ashylum', 'out'];
// Highest score each game can really produce; anything outside is rejected.
// knight: 10 per square + 200 and the seconds left for a full 8x8 tour (8 min clock).
const SCORE_RANGE: Record<GameId, [number, number]> = {
  cipher: [0, 1300], knight: [0, 64 * 10 + 200 + 480], auction: [-16, 52], walls: [0, 49], traitor: [-20, 50],
};
const MAX_SCORES_PER_DAY = 150;
const BOARD_SIZE = 10;

// The leaderboard day follows India time, so it turns over at midnight IST.
const indiaDay = (offsetDays = 0) => new Date(Date.now() + 5.5 * 3600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
const cleanNick = (v: unknown) =>
  String(v ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
const isPid = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]{12,40}$/.test(v);

interface BoardRow { name: string; score: number; tier: string; pid: string }

async function board(env: Bindings, game: GameId, day: string, limit = BOARD_SIZE) {
  // Each player's best score that day; earliest wins a tie.
  const r = await env.DB.prepare(
    `SELECT name, score, tier, pid FROM (
       SELECT name, score, tier, pid, created_at,
              ROW_NUMBER() OVER (PARTITION BY pid ORDER BY score DESC, created_at ASC) AS n
       FROM ashylum_scores WHERE day = ? AND game = ? AND name != ''
     ) WHERE n = 1 ORDER BY score DESC, created_at ASC LIMIT ?`,
  ).bind(day, game, limit).all<BoardRow>();
  return r.results;
}

// POST /scores { game, score, tier, mode, pid, name? } -> { id, claim, rank }
// Called once per finished game. Counts the play; with a name it also goes on the board.
ashylum.post('/scores', async (c) => {
  const b = await c.req.json<Record<string, unknown>>().catch(() => ({}) as Record<string, unknown>);
  const game = b.game as GameId;
  const score = Number(b.score);
  if (!GAMES.includes(game) || !Number.isInteger(score) || !isPid(b.pid) || !TIERS.includes(String(b.tier))) return c.json({ error: 'Bad score' }, 400);
  const [lo, hi] = SCORE_RANGE[game];
  if (score < lo || score > hi) return c.json({ error: 'Bad score' }, 400);
  if (!(await takeLimit(c.env, c.req.header('cf-connecting-ip') ?? null, '-scores', MAX_SCORES_PER_DAY))) return c.json({ error: 'Too many games today' }, 429);
  const day = indiaDay();
  const name = cleanNick(b.name);
  const claim = newToken();
  const mode = b.mode === 'friends' ? 'friends' : 'solo';
  const [ins] = await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO ashylum_scores (day, game, pid, name, score, tier, mode, claim) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(day, game, b.pid, name, score, String(b.tier), mode, claim),
    c.env.DB.prepare('INSERT INTO ashylum_plays (game, day, count) VALUES (?, ?, 1) ON CONFLICT (game, day) DO UPDATE SET count = count + 1').bind(game, day),
    c.env.DB.prepare("DELETE FROM ashylum_scores WHERE day < date('now', '-60 days')"),
  ]);
  const id = (ins.results[0] as { id: number }).id;
  return c.json({ id, claim, rank: name ? await rankOf(c.env, game, day, b.pid as string) : null });
});

async function rankOf(env: Bindings, game: GameId, day: string, pid: string): Promise<number | null> {
  const rows = await board(env, game, day, 1000);
  const i = rows.findIndex((r) => r.pid === pid);
  return i < 0 ? null : i + 1;
}

// POST /scores/:id/name { claim, name } -> { rank }  (put an unnamed game on the board)
ashylum.post('/scores/:id/name', async (c) => {
  const b = await c.req.json<{ claim?: string; name?: string }>().catch(() => ({}) as { claim?: string; name?: string });
  const name = cleanNick(b.name);
  if (!name || typeof b.claim !== 'string') return c.json({ error: 'Pick a nickname' }, 400);
  const row = await c.env.DB.prepare("SELECT game, day, pid FROM ashylum_scores WHERE id = ? AND claim = ? AND name = ''")
    .bind(Number(c.req.param('id')), b.claim).first<{ game: GameId; day: string; pid: string }>();
  if (!row) return c.json({ error: 'Score not found' }, 404);
  await c.env.DB.prepare('UPDATE ashylum_scores SET name = ? WHERE id = ?').bind(name, Number(c.req.param('id'))).run();
  return c.json({ rank: await rankOf(c.env, row.game, row.day, row.pid) });
});

// GET /leaderboard?pid= -> per game: today's top 10, yesterday's Day Leader, games played.
ashylum.get('/leaderboard', async (c) => {
  const today = indiaDay();
  const yesterday = indiaDay(-1);
  const pid = c.req.query('pid');
  const plays = await c.env.DB.prepare(
    'SELECT game, SUM(CASE WHEN day = ? THEN count ELSE 0 END) AS today, SUM(count) AS total FROM ashylum_plays GROUP BY game',
  ).bind(today).all<{ game: GameId; today: number; total: number }>();
  const games = await Promise.all(
    GAMES.map(async (g) => {
      const top = await board(c.env, g, today);
      const prev = await board(c.env, g, yesterday, 1);
      const p = plays.results.find((r) => r.game === g);
      return {
        game: g,
        top: top.map((r) => ({ name: r.name, score: r.score, tier: r.tier, me: !!pid && r.pid === pid })),
        yesterday: prev[0] ? { name: prev[0].name, score: prev[0].score } : null,
        today: p?.today ?? 0,
        total: p?.total ?? 0,
      };
    }),
  );
  c.header('Cache-Control', 'no-store');
  return c.json({ day: today, games });
});
