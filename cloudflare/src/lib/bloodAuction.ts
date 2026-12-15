// Blood Auction rules (Outwit arcade), shared by the website (solo games
// run in the browser) and the Worker (friend rooms run on the server). The two
// copies -- cloudflare/src/lib/bloodAuction.ts and lib/bloodAuction.ts -- must
// stay identical; they are separate files only because the Worker and the
// Next.js app are separate TypeScript projects.
//
// Five seats, eight lots (2, 3, 5, 8, 13, 21 and two cursed −8), each seat
// starts with 100 chips. Sealed bids. Normal lot: the top bid wins the points,
// and the winner and the runner-up both pay; a tie at the top means nobody
// wins and the tied bidders still pay. Cursed lot: everyone pays and the
// lowest bidder takes the curse. Empty seats are filled by bots. Pure
// functions with an injected rng.

import { HUMAN_EMOJI, cleanName, type Rng, type Seat } from './traitorsTable';

export const AUCTION_SEATS = 5;
export const START_CHIPS = 100;
export const BID_TIMEOUT_MS = 60_000; // friend rooms: a missing bid counts as 0

export interface Lot { v: number; cursed: boolean }
export type Persona = 'bull' | 'hoarder' | 'fox' | 'mouse';
export const AUCTION_BOTS: { p: Persona; name: string; emoji: string; desc: string }[] = [
  { p: 'bull', name: 'Vikram', emoji: '🐂', desc: 'The Bull — spends hard and early' },
  { p: 'hoarder', name: 'Meera', emoji: '🐉', desc: 'The Dragon — hoards for the biggest lots' },
  { p: 'fox', name: 'Tashi', emoji: '🦊', desc: 'The Fox — reads past bids, bids just enough' },
  { p: 'mouse', name: 'Nima', emoji: '🐭', desc: 'The Mouse — cheap, steady, hard to shake' },
];

export interface LotResult { lot: Lot; index: number; bids: number[]; winner: number | null; payers: number[]; cursed: number[] }
export interface AuctionState {
  game: 'auction';
  phase: 'lobby' | 'play' | 'done';
  index: number; // current lot, 0-based
  seats: Seat[]; // bot = index into AUCTION_BOTS, null = human
  lots: Lot[];
  chips: number[];
  pts: number[];
  history: number[][]; // bids on each normal lot so far ([] for cursed lots)
  pending: Record<string, number>; // human bids this lot, by seat
  roundStartedAt: number;
  last: LotResult | null;
}

function shuffled<T>(a: T[], rng: Rng): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const randInt = (n: number, rng: Rng) => Math.floor(rng() * n);

export const makeLots = (rng: Rng): Lot[] =>
  shuffled([...[2, 3, 5, 8, 13, 21].map((v) => ({ v, cursed: false })), { v: -8, cursed: true }, { v: -8, cursed: true }], rng);

export function botBid(p: Persona, s: AuctionState, seat: number, rng: Rng): number {
  const chips = s.chips[seat];
  const lot = s.lots[s.index];
  if (chips <= 0) return 0;
  const rest = s.lots.slice(s.index);
  if (lot.cursed) {
    const base = { bull: 4, hoarder: 2, fox: 5, mouse: 3 }[p];
    return Math.min(chips, base + randInt(5, rng));
  }
  const cursesAhead = rest.filter((l) => l.cursed).length;
  const budget = Math.max(0, chips - Math.min(chips, cursesAhead * 5));
  const posLeft = rest.filter((l) => !l.cursed).reduce((a, l) => a + l.v, 0);
  if (posLeft === lot.v) return budget; // last real lot: all in
  const share = lot.v / posLeft;
  const biggest = Math.max(...rest.filter((l) => !l.cursed).map((l) => l.v));
  if (p === 'fox') {
    // Fox estimates the field from past winning bids, scaled by value.
    const past = s.history.filter((h) => h.length).map((h) => Math.max(...h));
    const avgWin = past.length ? past.reduce((a, b) => a + b, 0) / past.length : 18;
    return Math.max(0, Math.min(budget, Math.round(avgWin * (lot.v / 8)) + 1 + randInt(4, rng)));
  }
  let mult = 1;
  if (p === 'bull') mult = Math.max(1, 1.9 - s.index * 0.15);
  if (p === 'hoarder') mult = lot.v === biggest ? 1.6 : lot.v >= 13 ? 1.2 : 0.3;
  if (p === 'mouse') mult = 0.85;
  const bid = Math.round(budget * share * mult * (0.75 + rng() * 0.5));
  return Math.max(0, Math.min(budget, bid));
}

export function newAuctionLobby(hostName: string): AuctionState {
  return {
    game: 'auction', phase: 'lobby', index: 0, seats: [{ name: cleanName(hostName), emoji: HUMAN_EMOJI[0], bot: null }],
    lots: [], chips: [], pts: [], history: [], pending: {}, roundStartedAt: 0, last: null,
  };
}

export function addAuctionHuman(s: AuctionState, name: string): number | null {
  if (s.phase !== 'lobby' || s.seats.length >= AUCTION_SEATS) return null;
  s.seats.push({ name: cleanName(name), emoji: HUMAN_EMOJI[s.seats.length], bot: null });
  return s.seats.length - 1;
}

export function startAuction(s: AuctionState, rng: Rng, now: number) {
  const bots = shuffled(AUCTION_BOTS.map((_, i) => i), rng).slice(0, AUCTION_SEATS - s.seats.length);
  for (const b of bots) s.seats.push({ name: AUCTION_BOTS[b].name, emoji: AUCTION_BOTS[b].emoji, bot: b });
  s.phase = 'play';
  s.lots = makeLots(rng);
  s.index = 0;
  s.chips = s.seats.map(() => START_CHIPS);
  s.pts = s.seats.map(() => 0);
  s.history = [];
  s.pending = {};
  s.roundStartedAt = now;
}

export function soloAuction(name: string, rng: Rng, now: number): AuctionState {
  const s = newAuctionLobby(name);
  startAuction(s, rng, now);
  return s;
}

export const auctionHumans = (s: Pick<AuctionState, 'seats'>) => s.seats.map((x, i) => (x.bot === null ? i : -1)).filter((i) => i >= 0);
export const bidsWaiting = (s: AuctionState) => (s.phase === 'play' ? auctionHumans(s).filter((h) => s.pending[h] === undefined) : []);

export function submitBid(s: AuctionState, seat: number, bid: number): boolean {
  if (s.phase !== 'play' || s.seats[seat]?.bot !== null || s.pending[seat] !== undefined) return false;
  if (!Number.isInteger(bid) || bid < 0) return false;
  s.pending[seat] = Math.min(bid, s.chips[seat]);
  return true;
}

// Opens the sealed bids for the current lot and moves on.
export function resolveLot(s: AuctionState, rng: Rng, now: number) {
  if (s.phase !== 'play') return;
  const lot = s.lots[s.index];
  const bids = s.seats.map((seat, i) => {
    const b = seat.bot === null ? (s.pending[i] ?? 0) : botBid(AUCTION_BOTS[seat.bot].p, s, i, rng);
    return Math.max(0, Math.min(s.chips[i], b));
  });
  let winner: number | null = null;
  let payers: number[] = [];
  let cursed: number[] = [];
  const who = (v: number) => bids.map((b, i) => (b === v ? i : -1)).filter((i) => i >= 0);
  if (lot.cursed) {
    payers = bids.map((_, i) => i);
    cursed = who(Math.min(...bids));
    for (const i of cursed) s.pts[i] += lot.v;
  } else {
    const levels = [...new Set(bids)].sort((a, b) => b - a);
    const top = levels[0];
    if (top > 0) {
      const tops = who(top);
      if (tops.length === 1) {
        winner = tops[0];
        s.pts[winner] += lot.v;
        const second = levels[1] ?? 0;
        payers = [winner, ...(second > 0 ? who(second) : [])];
      } else {
        payers = tops;
      }
    }
  }
  for (const i of payers) s.chips[i] -= bids[i];
  s.history.push(lot.cursed ? [] : bids);
  s.last = { lot, index: s.index, bids, winner, payers, cursed };
  s.pending = {};
  if (s.index >= s.lots.length - 1) {
    s.phase = 'done';
  } else {
    s.index += 1;
    s.roundStartedAt = now;
  }
}

// Best first: points, then chips left, then bots ahead of humans on a full tie.
export function auctionStandings(s: Pick<AuctionState, 'seats' | 'pts' | 'chips'>): number[] {
  return s.seats
    .map((_, i) => i)
    .sort((a, b) => s.pts[b] - s.pts[a] || s.chips[b] - s.chips[a] || (s.seats[a].bot === null ? 1 : 0) - (s.seats[b].bot === null ? 1 : 0) || a - b);
}

export function auctionTier(s: Pick<AuctionState, 'seats' | 'pts' | 'chips'>, seat: number): 'leader' | 'survived' | 'ashylum' | 'out' {
  const rank = auctionStandings(s).indexOf(seat) + 1;
  return rank === 1 ? 'leader' : rank === 2 ? 'survived' : rank === 3 ? 'ashylum' : 'out';
}

// What one player may see: the current lot, the lots still to come (sorted,
// so the order stays secret), and which humans have bid -- never their bids.
// Rivals' points stay hidden (sent as 0, with ptsHidden) until the auction
// ends: players must remember who won what.
export interface AuctionView extends Omit<AuctionState, 'lots' | 'pending'> {
  lot: Lot | null;
  upcoming: Lot[];
  totalLots: number;
  moved: number[];
  myBid: number | null;
  ptsHidden?: boolean;
}
export function auctionView(s: AuctionState, seat: number): AuctionView {
  const { lots, pending, ...rest } = s;
  return {
    ...rest,
    pts: s.phase === 'done' ? s.pts : s.pts.map((p, i) => (i === seat ? p : 0)),
    ptsHidden: s.phase !== 'done',
    lot: s.phase === 'play' ? lots[s.index] : null,
    upcoming: s.phase === 'play' ? [...lots.slice(s.index + 1)].sort((a, b) => b.v - a.v) : [],
    totalLots: lots.length,
    moved: Object.keys(pending).map(Number),
    myBid: pending[seat] ?? null,
  };
}
