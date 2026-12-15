// Wall Siege (Outwit arcade): an original walls-and-territory duel.
//
// 7x7 board, two players with two pieces each. On your turn you move one of
// your pieces 0-2 steps (orthogonal, may turn, never through a wall or a
// piece), then build a wall on one side of the square it ended on. Once per
// game you may Breach instead: knock down one wall next to that square.
// The game ends when no walled-off region holds pieces of both players, or
// after TURN_LIMIT turns each. Every region that holds only your pieces is
// your land; your score is its size. Pure functions with an injected rng.

export const N = 7;
export const TURN_LIMIT = 24; // per player
export type Side = 0 | 1; // 0 = you, 1 = the bot
export type Dir = 'up' | 'down' | 'left' | 'right';
export interface Piece { side: Side; r: number; c: number }
export interface WallState {
  pieces: Piece[];
  h: boolean[][]; // h[r][c]: wall between (r,c) and (r+1,c); r < N-1
  v: boolean[][]; // v[r][c]: wall between (r,c) and (r,c+1); c < N-1
  turn: Side;
  turns: [number, number];
  breach: [boolean, boolean]; // still available
  over: boolean;
  lastWall: { r: number; c: number; dir: Dir } | null;
}
export interface Action { piece: number; r: number; c: number; dir: Dir; breach?: boolean }
type Rng = () => number;

export function newWallGame(): WallState {
  return {
    pieces: [
      { side: 0, r: 1, c: 1 }, { side: 0, r: 5, c: 5 },
      { side: 1, r: 1, c: 5 }, { side: 1, r: 5, c: 1 },
    ],
    h: Array.from({ length: N - 1 }, () => Array(N).fill(false)),
    v: Array.from({ length: N }, () => Array(N - 1).fill(false)),
    turn: 0,
    turns: [0, 0],
    breach: [true, true],
    over: false,
    lastWall: null,
  };
}

const STEP: Record<Dir, [number, number]> = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
export const DIRS: Dir[] = ['up', 'down', 'left', 'right'];

/** Is there a wall (or the board edge) on side `d` of square (r,c)? */
export function blocked(s: Pick<WallState, 'h' | 'v'>, r: number, c: number, d: Dir): boolean {
  if (d === 'up') return r === 0 || s.h[r - 1][c];
  if (d === 'down') return r === N - 1 || s.h[r][c];
  if (d === 'left') return c === 0 || s.v[r][c - 1];
  return c === N - 1 || s.v[r][c];
}
const isEdge = (r: number, c: number, d: Dir) => (d === 'up' && r === 0) || (d === 'down' && r === N - 1) || (d === 'left' && c === 0) || (d === 'right' && c === N - 1);

function setWall(s: WallState, r: number, c: number, d: Dir, on: boolean) {
  if (d === 'up') s.h[r - 1][c] = on;
  else if (d === 'down') s.h[r][c] = on;
  else if (d === 'left') s.v[r][c - 1] = on;
  else s.v[r][c] = on;
}

/** Squares piece `i` can reach this turn (including staying put). */
export function reach(s: WallState, i: number): [number, number][] {
  const p = s.pieces[i];
  const occ = new Set(s.pieces.map((q, k) => (k === i ? -1 : q.r * N + q.c)));
  const seen = new Set([p.r * N + p.c]);
  let frontier: [number, number][] = [[p.r, p.c]];
  const out: [number, number][] = [[p.r, p.c]];
  for (let step = 0; step < 2; step++) {
    const next: [number, number][] = [];
    for (const [r, c] of frontier) {
      for (const d of DIRS) {
        if (blocked(s, r, c, d)) continue;
        const nr = r + STEP[d][0];
        const nc = c + STEP[d][1];
        const k = nr * N + nc;
        if (seen.has(k) || occ.has(k)) continue;
        seen.add(k);
        next.push([nr, nc]);
        out.push([nr, nc]);
      }
    }
    frontier = next;
  }
  return out;
}

/** Sides of (r,c) where a wall can be built (or, for a breach, knocked down). */
export function wallOptions(s: WallState, r: number, c: number, breach = false): Dir[] {
  return DIRS.filter((d) => !isEdge(r, c, d) && (breach ? blocked(s, r, c, d) : !blocked(s, r, c, d)));
}

/** Walled-off regions: region id per square. */
export function regions(s: Pick<WallState, 'h' | 'v'>): number[] {
  const id = Array(N * N).fill(-1);
  let n = 0;
  for (let k = 0; k < N * N; k++) {
    if (id[k] >= 0) continue;
    const stack = [k];
    id[k] = n;
    while (stack.length) {
      const x = stack.pop()!;
      const r = Math.floor(x / N);
      const c = x % N;
      for (const d of DIRS) {
        if (blocked(s, r, c, d)) continue;
        const y = (r + STEP[d][0]) * N + c + STEP[d][1];
        if (id[y] < 0) { id[y] = n; stack.push(y); }
      }
    }
    n++;
  }
  return id;
}

/** Land per side: regions that hold pieces of exactly one side. Also whether any region is still shared. */
export function territory(s: WallState): { land: [number, number]; owner: (Side | null)[]; contested: boolean } {
  const id = regions(s);
  const sides = new Map<number, Set<Side>>();
  for (const p of s.pieces) {
    const k = id[p.r * N + p.c];
    if (!sides.has(k)) sides.set(k, new Set());
    sides.get(k)!.add(p.side);
  }
  const owner = id.map((k) => {
    const set = sides.get(k);
    return set && set.size === 1 ? [...set][0] : null;
  });
  const land: [number, number] = [0, 0];
  for (const o of owner) if (o !== null) land[o]++;
  return { land, owner, contested: [...sides.values()].some((x) => x.size > 1) };
}

export function apply(s: WallState, a: Action): WallState {
  const t: WallState = structuredClone(s);
  const p = t.pieces[a.piece];
  p.r = a.r;
  p.c = a.c;
  if (a.breach) {
    setWall(t, a.r, a.c, a.dir, false);
    t.breach[t.turn] = false;
    t.lastWall = null;
  } else if (!blocked(t, a.r, a.c, a.dir)) {
    setWall(t, a.r, a.c, a.dir, true);
    t.lastWall = { r: a.r, c: a.c, dir: a.dir };
  }
  t.turns[t.turn]++;
  t.turn = (1 - t.turn) as Side;
  if (!territory(t).contested || (t.turns[0] >= TURN_LIMIT && t.turns[1] >= TURN_LIMIT)) t.over = true;
  return t;
}

/** Estimated land: settled regions count fully; in shared ones each square goes to the side whose piece is nearer (walls respected). */
export function estimate(s: WallState): { mine: number; theirs: number; near: (Side | null)[] } {
  const { owner } = territory(s);
  const dist: number[][] = [Array(N * N).fill(99), Array(N * N).fill(99)];
  for (const side of [0, 1] as Side[]) {
    const q: number[] = [];
    for (const p of s.pieces) if (p.side === side) { dist[side][p.r * N + p.c] = 0; q.push(p.r * N + p.c); }
    for (let h = 0; h < q.length; h++) {
      const x = q[h];
      const r = Math.floor(x / N);
      const c = x % N;
      for (const d of DIRS) {
        if (blocked(s, r, c, d)) continue;
        const y = (r + STEP[d][0]) * N + c + STEP[d][1];
        if (dist[side][y] > dist[side][x] + 1) { dist[side][y] = dist[side][x] + 1; q.push(y); }
      }
    }
  }
  const near = owner.map((o, k) => (o !== null ? o : dist[0][k] < dist[1][k] ? 0 : dist[1][k] < dist[0][k] ? 1 : null));
  return { mine: near.filter((x) => x === 0).length, theirs: near.filter((x) => x === 1).length, near };
}

export function legalActions(s: WallState): Action[] {
  const out: Action[] = [];
  s.pieces.forEach((p, i) => {
    if (p.side !== s.turn) return;
    for (const [r, c] of reach(s, i)) {
      for (const dir of wallOptions(s, r, c)) out.push({ piece: i, r, c, dir });
    }
  });
  return out;
}

/** The bot: tries every move, keeps the one with the best land estimate (from its side), a little noise to vary games. */
export function botAction(s: WallState, rng: Rng): Action | null {
  const acts = legalActions(s);
  if (!acts.length) return null;
  let best: Action = acts[0];
  let bestV = -Infinity;
  for (const a of acts) {
    const t = apply(s, a);
    const e = estimate(t);
    const tr = territory(t);
    let v = e.theirs - e.mine + rng() * 0.8;
    if (t.over) v += tr.land[1] > tr.land[0] ? 100 : tr.land[1] < tr.land[0] ? -100 : 0;
    if (v > bestV) { bestV = v; best = a; }
  }
  return best;
}

/** No legal move (every piece boxed in with no wall left to build): the turn passes. */
export function pass(s: WallState): WallState {
  const t: WallState = structuredClone(s);
  t.turns[t.turn]++;
  t.turn = (1 - t.turn) as Side;
  if (t.turns[0] >= TURN_LIMIT && t.turns[1] >= TURN_LIMIT) t.over = true;
  return t;
}
