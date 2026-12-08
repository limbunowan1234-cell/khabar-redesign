// Traitor's Table rules (Ashylum practice), shared by the website (solo games
// run in the browser) and the Worker (friend rooms run on the server). The two
// copies -- cloudflare/src/lib/traitorsTable.ts and lib/traitorsTable.ts --
// must stay identical; they are separate files only because the Worker and
// the Next.js app are separate TypeScript projects.
//
// Seven seats, ten rounds. Each round the living seats are paired at random
// (one sits out while seven are alive) and both players secretly choose
// Trust or Betray. After round 5 the lowest player is cut. Empty seats are
// filled by bots with hidden personalities. Pure functions with an injected
// rng, so the same code drives both the local game and the server.

export type Move = 'T' | 'B';
export type Rng = () => number;

export const SEATS = 7;
export const ROUNDS = 10;
export const CUT_AFTER = 5;
export const MAX_HUMANS = 7;
export const MOVE_TIMEOUT_MS = 90_000; // friend rooms: a missing move counts as Trust
export const PAY: Record<string, [number, number]> = { TT: [3, 3], TB: [-2, 5], BT: [5, -2], BB: [-2, -2] };
export const HUMAN_EMOJI = ['🫵', '🦁', '🐯', '🦅', '🐺', '🐼', '🦉'];

// mem = what this opponent did to the bot; rep = everything the opponent did in public.
export interface Ctx { mem: Move[]; round: number; rep: Move[] }
export interface BotDef {
  name: string;
  emoji: string;
  persona: string;
  decide: (c: Ctx, rng: Rng) => Move;
  say: (c: Ctx) => [string, string];
}

export const betrayRate = (r: Move[]) => (r.length ? r.filter((m) => m === 'B').length / r.length : 0);

export const BOTS: BotDef[] = [
  {
    name: 'Pema', emoji: '🕊️', persona: 'The Saint — trusts until you betray her twice',
    decide: ({ mem }) => (mem.filter((m) => m === 'B').length >= 2 ? 'B' : 'T'),
    say: ({ mem }) => (mem.filter((m) => m === 'B').length >= 2 ? ['You had your chances.', 'तुम्हें मौके मिले थे।'] : ['I trust you. Truly.', 'मुझे तुम पर भरोसा है।']),
  },
  {
    name: 'Karan', emoji: '🪞', persona: 'The Mirror — copies whatever you did last, to anyone',
    decide: ({ rep }) => rep[rep.length - 1] ?? 'T',
    say: () => ['I’ll do exactly what you did last round.', 'तुमने पिछले राउंड जो किया, मैं वही करूँगा।'],
  },
  {
    name: 'Zoya', emoji: '🐍', persona: 'The Snake — sweet for six rounds, then strikes',
    decide: ({ round }) => (round <= 6 ? 'T' : 'B'),
    say: () => ['Trust me, friend. Always.', 'मुझ पर भरोसा करो, दोस्त। हमेशा।'],
  },
  {
    name: 'Omar', emoji: '🃏', persona: 'The Liar — promises trust, betrays two times in three',
    decide: (_c, rng) => (rng() < 0.65 ? 'B' : 'T'),
    say: () => ['I’ll trust you this time. Promise.', 'इस बार भरोसा करूँगा। वादा।'],
  },
  {
    name: 'Leela', emoji: '🐘', persona: 'The Grudger — never forgives a betrayal, and won’t trust a known traitor',
    decide: ({ mem, rep }) => (mem.includes('B') || betrayRate(rep) >= 0.5 ? 'B' : 'T'),
    say: ({ mem, rep }) =>
      mem.includes('B') ? ['I remember what you did.', 'मुझे याद है तुमने क्या किया।']
        : betrayRate(rep) >= 0.5 ? ['I’ve seen how you play.', 'मैंने देखा है तुम कैसे खेलते हो।']
          : ['Betray me once and I never forget.', 'एक बार धोखा दो, मैं कभी नहीं भूलूँगी।'],
  },
  {
    name: 'Arjun', emoji: '🕵️', persona: 'The Detective — tests you first, then exploits anyone who never hits back',
    decide: ({ mem, rep }) => (mem.length === 0 ? (betrayRate(rep) > 0.5 ? 'B' : rep.length >= 3 ? 'T' : 'B') : mem.includes('B') ? mem[mem.length - 1] : 'B'),
    say: () => ['Let’s see what you’re made of.', 'देखते हैं तुम किस मिट्टी के बने हो।'],
  },
];

export interface Seat { name: string; emoji: string; bot: number | null } // bot = index into BOTS, null = human
export interface RoundResult { a: number; b: number; ma: Move; mb: Move }
export interface LastRound { round: number; results: RoundResult[]; bye: number | null; cut: number | null }
export interface TableState {
  phase: 'lobby' | 'play' | 'done';
  round: number;
  seats: Seat[];
  alive: number[];
  pts: number[];
  rep: Move[][]; // public moves per seat, in order
  mem: Move[][][]; // mem[a][b] = moves b has played against a
  pairs: [number, number][];
  bye: number | null;
  pending: Record<string, Move>; // human moves this round, by seat
  roundStartedAt: number;
  last: LastRound | null;
}

function shuffled<T>(a: T[], rng: Rng): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export const cleanName = (s: unknown) =>
  String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Player';

// The parts of a table every player can see (a TableView has these too).
export type PublicTable = Omit<TableState, 'pending' | 'mem'>;

export function newLobby(hostName: string): TableState {
  return {
    phase: 'lobby', round: 0, seats: [{ name: cleanName(hostName), emoji: HUMAN_EMOJI[0], bot: null }],
    alive: [], pts: [], rep: [], mem: [], pairs: [], bye: null, pending: {}, roundStartedAt: 0, last: null,
  };
}

export const humans = (s: Pick<TableState, 'seats'>) => s.seats.map((x, i) => (x.bot === null ? i : -1)).filter((i) => i >= 0);

// Adds a human to the lobby; returns the new seat, or null if full or started.
export function addHuman(s: TableState, name: string): number | null {
  if (s.phase !== 'lobby' || s.seats.length >= MAX_HUMANS) return null;
  s.seats.push({ name: cleanName(name), emoji: HUMAN_EMOJI[s.seats.length], bot: null });
  return s.seats.length - 1;
}

// Fills the empty seats with bots and deals round 1.
export function startTable(s: TableState, rng: Rng, now: number) {
  const bots = shuffled(BOTS.map((_, i) => i), rng).slice(0, SEATS - s.seats.length);
  for (const b of bots) s.seats.push({ name: BOTS[b].name, emoji: BOTS[b].emoji, bot: b });
  s.phase = 'play';
  s.alive = s.seats.map((_, i) => i);
  s.pts = s.seats.map(() => 0);
  s.rep = s.seats.map(() => []);
  s.mem = s.seats.map(() => s.seats.map(() => []));
  s.round = 0;
  deal(s, rng, now);
}

export function soloTable(name: string, rng: Rng, now: number): TableState {
  const s = newLobby(name);
  startTable(s, rng, now);
  return s;
}

function deal(s: TableState, rng: Rng, now: number) {
  const ids = shuffled(s.alive, rng);
  s.bye = ids.length % 2 ? ids.pop()! : null;
  s.pairs = [];
  for (let i = 0; i < ids.length; i += 2) s.pairs.push([ids[i], ids[i + 1]]);
  s.round += 1;
  s.pending = {};
  s.roundStartedAt = now;
}

export const opponentOf = (s: Pick<TableState, 'pairs'>, seat: number): number | null => {
  const p = s.pairs.find((x) => x.includes(seat));
  return p ? (p[0] === seat ? p[1] : p[0]) : null;
};

// Humans who still have to choose this round.
export const waitingOn = (s: TableState) =>
  s.phase === 'play' ? humans(s).filter((h) => opponentOf(s, h) !== null && !s.pending[h]) : [];

export function submitMove(s: TableState, seat: number, move: Move): boolean {
  if (s.phase !== 'play' || (move !== 'T' && move !== 'B') || opponentOf(s, seat) === null || s.pending[seat]) return false;
  s.pending[seat] = move;
  return true;
}

export const betrayals = (s: Pick<TableState, 'rep'>, seat: number) => s.rep[seat]?.filter((m) => m === 'B').length ?? 0;

// Living seats, best first. Ties go against whoever betrayed more, then against
// humans (the house is not kind), then by seat.
export function standings(s: PublicTable): number[] {
  return [...s.alive].sort(
    (x, y) =>
      s.pts[y] - s.pts[x] ||
      betrayals(s, x) - betrayals(s, y) ||
      (s.seats[x].bot === null ? 1 : 0) - (s.seats[y].bot === null ? 1 : 0) ||
      x - y,
  );
}

export function botLine(s: TableState, bot: number, toward: number): [string, string] | null {
  const b = s.seats[bot].bot;
  if (b === null) return null;
  return BOTS[b].say({ mem: [...s.mem[bot][toward]], round: s.round, rep: [...s.rep[toward]] });
}

// Plays out the round: missing human moves count as Trust, bots decide,
// points move, then the cut (after round 5), the end, or the next deal.
export function resolveRound(s: TableState, rng: Rng, now: number) {
  if (s.phase !== 'play') return;
  const decide = (a: number, b: number): Move => {
    const bot = s.seats[a].bot;
    if (bot === null) return s.pending[a] ?? 'T';
    return BOTS[bot].decide({ mem: [...s.mem[a][b]], round: s.round, rep: [...s.rep[b]] }, rng);
  };
  const moves = s.pairs.map(([a, b]) => ({ a, b, ma: decide(a, b), mb: decide(b, a) }));
  for (const { a, b, ma, mb } of moves) {
    const [pa, pb] = PAY[ma + mb];
    s.pts[a] += pa;
    s.pts[b] += pb;
    s.mem[a][b].push(mb);
    s.mem[b][a].push(ma);
    s.rep[a].push(ma);
    s.rep[b].push(mb);
  }
  let cut: number | null = null;
  if (s.round === CUT_AFTER) {
    const order = standings(s);
    cut = order[order.length - 1];
    s.alive = s.alive.filter((i) => i !== cut);
  }
  s.last = { round: s.round, results: moves, bye: s.bye, cut };
  if (s.round >= ROUNDS) {
    s.phase = 'done';
    s.pending = {};
    s.pairs = [];
    s.bye = null;
  } else {
    deal(s, rng, now);
  }
}

// Day Leader / Survived / Ashylum / Eliminated for a seat at the end.
export function tierOf(s: PublicTable, seat: number): 'leader' | 'survived' | 'ashylum' | 'out' {
  if (!s.alive.includes(seat)) return 'out';
  const rank = standings(s).indexOf(seat) + 1;
  return rank === 1 ? 'leader' : rank <= 3 ? 'survived' : rank === 4 ? 'ashylum' : 'out';
}

// What one player is allowed to see: other humans' pending moves become
// "has moved" flags, and bots' private memory is dropped.
export interface TableView extends Omit<TableState, 'pending' | 'mem'> {
  moved: number[];
  myMove: Move | null;
  lines: Record<string, [string, string]>; // bot seat -> what it says to you this round
}
export function viewFor(s: TableState, seat: number): TableView {
  const { pending, mem, ...rest } = s;
  void mem;
  const lines: Record<string, [string, string]> = {};
  const opp = s.phase === 'play' ? opponentOf(s, seat) : null;
  if (opp !== null) {
    const l = botLine(s, opp, seat);
    if (l) lines[opp] = l;
  }
  return { ...rest, moved: Object.keys(pending).map(Number), myMove: pending[seat] ?? null, lines };
}
