// Local sports section (/sports). Data comes from the Worker's /sports
// routes (cloudflare/src/routes/sports.ts). Everything here is plain data
// and maths, safe to use on the server and in the browser.

export const SPORTS_API = (process.env.NEXT_PUBLIC_WORKER_API || 'https://khabar-worker.limbunowan1234.workers.dev') + '/sports';

export type TournamentStatus = 'upcoming' | 'live' | 'completed';
export type MatchStatus = 'scheduled' | 'live' | 'ft' | 'postponed' | 'cancelled';
export type EventKind = 'goal' | 'penalty' | 'own_goal' | 'yellow' | 'red';

export type Tournament = {
  id: string; slug: string; name: string; sport: string; teamSize: number; venue: string | null;
  description: string | null; logo: string | null; banner: string | null; articleUrl: string | null; status: TournamentStatus; startsOn: string | null; endsOn: string | null; updatedAt: string;
  teamCount?: number; matchCount?: number;
};
export type Team = { id: string; name: string; shortName: string | null; area: string | null; color: string | null; logo: string | null };
export type Player = { id: string; teamId: string; name: string; number: number | null; position: 'GK' | 'DEF' | 'MID' | 'FWD' | null; photo: string | null };
export type Match = {
  id: string; matchNo: number; round: string | null; groupName: string | null;
  homeTeamId: string | null; awayTeamId: string | null; homeLabel: string | null; awayLabel: string | null;
  kickoff: string | null; venue: string | null; status: MatchStatus;
  homeScore: number | null; awayScore: number | null; homePens: number | null; awayPens: number | null;
  potmPlayerId: string | null; potmName: string | null; report: string | null; updatedAt: string;
};
export type MatchEvent = { id: string; matchId: string; teamId: string; playerId: string | null; playerName: string | null; kind: EventKind; minute: number | null };
export type Lineup = { matchId: string; teamId: string; formation: string; starters: (string | null)[]; subs: string[] };

export type TournamentData = { tournament: Tournament; formations: string[]; teams: Team[]; players: Player[]; matches: Match[]; events: MatchEvent[] };
export type MatchData = { tournament: Tournament; match: Match; teams: Team[]; players: Player[]; events: MatchEvent[]; lineups: Lineup[] };

const WORKER = process.env.NEXT_PUBLIC_WORKER_API || 'https://khabar-worker.limbunowan1234.workers.dev';
export const SITE = 'https://khabardarjeeling.in';
// Player photos and team crests are uploaded with POST /cdn/articles.
export const imgUrl = (key: string | null | undefined) => (key ? WORKER + '/cdn/articles/' + key : '');
export const teamColor = (t: Team | undefined | null, fallback = '#c41e3a') => (t?.color && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : fallback);
// Readable text on a team colour: dark on light kits, white on dark ones.
export function inkOn(hex: string): string {
  const n = parseInt(hex.replace('#', ''), 16);
  if (Number.isNaN(n)) return '#fff';
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.62 ? '#0b0f14' : '#fff';
}
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

// Scores only move during a game, so pages rebuild often around kick-off and rarely otherwise.
const QUIET_SECONDS = 900;
const LIVE_SECONDS = 60;
const BEFORE_KICKOFF_MS = 20 * 60_000; // longer than QUIET_SECONDS, so the switch is in time
const AFTER_KICKOFF_MS = 3 * 3600_000;

// A match that is being played or about to be, or has just finished. Kick-off is India time.
export function isMatchOn(m: Pick<Match, 'status' | 'kickoff'>, now = Date.now()): boolean {
  if (m.status === 'live') return true;
  if (m.status === 'postponed' || m.status === 'cancelled' || !m.kickoff?.includes('T')) return false;
  const start = Date.parse(m.kickoff.slice(0, 16) + '+05:30');
  return now > start - BEFORE_KICKOFF_MS && now < start + AFTER_KICKOFF_MS;
}

// null = not found. A server failure throws, so it is not cached as "not found".
async function get<T>(path: string, revalidate = QUIET_SECONDS): Promise<T | null> {
  const res = await fetch(SPORTS_API + path, { next: { revalidate, tags: ['sports'] } });
  if (res.status === 429 || res.status >= 500) throw new Error('Sports data returned ' + res.status);
  return res.ok ? ((await res.json()) as T) : null;
}
export const fetchTournaments = () => get<{ tournaments: Tournament[] }>('').catch(() => null);

// Asking again with a shorter time is what shortens the page's own refresh while a game is on.
export async function fetchTournament(slug: string, liveSeconds = LIVE_SECONDS): Promise<TournamentData | null> {
  const path = '/' + encodeURIComponent(slug);
  const d = await get<TournamentData>(path);
  return d && d.matches.some((m) => isMatchOn(m)) ? get<TournamentData>(path, liveSeconds) : d;
}
export async function fetchMatch(slug: string, no: string | number): Promise<MatchData | null> {
  const path = '/' + encodeURIComponent(slug) + '/match/' + encodeURIComponent(String(no));
  const d = await get<MatchData>(path);
  return d && isMatchOn(d.match) ? get<MatchData>(path, LIVE_SECONDS) : d;
}

// ---------- display helpers ----------

export const STATUS_LABEL: Record<MatchStatus, string> = { scheduled: 'Upcoming', live: 'Live', ft: 'Full time', postponed: 'Postponed', cancelled: 'Cancelled' };
export const T_STATUS_LABEL: Record<TournamentStatus, string> = { upcoming: 'Upcoming', live: 'In progress', completed: 'Completed' };
export const hasScore = (m: Match) => m.status === 'live' || m.status === 'ft';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Today's date in India ("2026-12-20"): match days are India dates.
export const istDate = (plusDays = 0) => new Date(Date.now() + 5.5 * 3600_000 + plusDays * 86_400_000).toISOString().slice(0, 10);
// "Today" or "Tomorrow" for a match day close at hand, else null.
export function relDay(d: string): 'Today' | 'Tomorrow' | null {
  return d === istDate() ? 'Today' : d === istDate(1) ? 'Tomorrow' : null;
}
// Kick-off times are stored as India time ("2027-01-05T13:30") and shown as
// written, so a reader anywhere sees the local time printed on the poster.
// relative: say "Today"/"Tomorrow" instead of the weekday. Only for pages that
// are rebuilt often; never for share text or images, which get cached.
export function fmtKickoff(k: string | null, withDay = true, relative = false): string {
  if (!k) return 'Time to be announced';
  const [d, t] = k.split('T');
  const [y, mo, da] = d.split('-').map(Number);
  const wd = (relative && relDay(d)) || DAYS[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()];
  if (!t) return `${withDay ? wd + ', ' : ''}${da} ${MONTHS[mo - 1]} · Time TBA`;
  const [h24, mi] = (t || '00:00').split(':').map(Number);
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h = h24 % 12 || 12;
  return `${withDay ? wd + ', ' : ''}${da} ${MONTHS[mo - 1]} · ${h}:${String(mi).padStart(2, '0')} ${ap}`;
}
export function fmtDate(d: string | null): string {
  if (!d) return '';
  const [y, mo, da] = d.split('-').map(Number);
  return `${da} ${MONTHS[mo - 1]} ${y}`;
}
// Just the clock time for a match card ("2:00 PM"), or "TBA".
export const kickoffTime = (k: string | null) => (k && k.includes('T') ? fmtKickoff(k, false).split(' · ')[1] : 'TBA');
export const dayKey = (m: Match) => (m.kickoff ? m.kickoff.slice(0, 10) : 'tba');

export function teamName(teams: Map<string, Team>, id: string | null, label: string | null): string {
  return (id && teams.get(id)?.name) || label || 'To be decided';
}

// Which side won a finished match (penalties decide a draw), or null.
export function winnerSide(m: Match): 'home' | 'away' | null {
  if (m.status !== 'ft' || m.homeScore == null || m.awayScore == null) return null;
  if (m.homeScore !== m.awayScore) return m.homeScore > m.awayScore ? 'home' : 'away';
  if (m.homePens != null && m.awayPens != null && m.homePens !== m.awayPens) return m.homePens > m.awayPens ? 'home' : 'away';
  return null;
}

// ---------- tables, scorers, rounds ----------

export type Standing = { team: Team; p: number; w: number; d: number; l: number; gf: number; ga: number; gd: number; pts: number };

// Group tables from finished group-stage games: 3 points a win, 1 a draw.
// Sorted by points, goal difference, goals scored, then name.
export function groupTables(teams: Team[], matches: Match[]): { group: string; rows: Standing[] }[] {
  const byId = new Map(teams.map((t) => [t.id, t]));
  const groups = new Map<string, Map<string, Standing>>();
  const row = (g: Map<string, Standing>, id: string) => {
    if (!g.has(id)) g.set(id, { team: byId.get(id)!, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0 });
    return g.get(id)!;
  };
  for (const m of matches) {
    if (!m.groupName) continue;
    if (!groups.has(m.groupName)) groups.set(m.groupName, new Map());
    const g = groups.get(m.groupName)!;
    for (const id of [m.homeTeamId, m.awayTeamId]) if (id && byId.has(id)) row(g, id);
    if (m.status !== 'ft' || !m.homeTeamId || !m.awayTeamId || m.homeScore == null || m.awayScore == null) continue;
    if (!byId.has(m.homeTeamId) || !byId.has(m.awayTeamId)) continue;
    const h = row(g, m.homeTeamId), a = row(g, m.awayTeamId);
    h.p++; a.p++; h.gf += m.homeScore; h.ga += m.awayScore; a.gf += m.awayScore; a.ga += m.homeScore;
    if (m.homeScore > m.awayScore) { h.w++; a.l++; h.pts += 3; }
    else if (m.homeScore < m.awayScore) { a.w++; h.l++; a.pts += 3; }
    else { h.d++; a.d++; h.pts++; a.pts++; }
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([group, g]) => ({
    group,
    rows: [...g.values()].map((r) => ({ ...r, gd: r.gf - r.ga }))
      .sort((x, y) => y.pts - x.pts || y.gd - x.gd || y.gf - x.gf || x.team.name.localeCompare(y.team.name)),
  }));
}

export type Scorer = { key: string; name: string; teamId: string; goals: number };
// Goals and penalties count; own goals don't count for the player.
export function topScorers(events: MatchEvent[]): Scorer[] {
  const map = new Map<string, Scorer>();
  for (const e of events) {
    if (e.kind !== 'goal' && e.kind !== 'penalty') continue;
    const key = e.playerId || e.teamId + ':' + (e.playerName || '').toLowerCase();
    const s = map.get(key) || { key, name: e.playerName || 'Unknown', teamId: e.teamId, goals: 0 };
    s.goals++; map.set(key, s);
  }
  return [...map.values()].sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
}

// Knockout rounds in play order (by their lowest match number).
export function rounds(matches: Match[]): { round: string; matches: Match[] }[] {
  const map = new Map<string, Match[]>();
  for (const m of matches) {
    if (m.groupName) continue;
    const r = m.round || 'Matches';
    if (!map.has(r)) map.set(r, []);
    map.get(r)!.push(m);
  }
  return [...map.entries()].map(([round, ms]) => ({ round, matches: ms.sort((a, b) => a.matchNo - b.matchNo) }))
    .sort((a, b) => a.matches[0].matchNo - b.matches[0].matchNo);
}

// Goal tally for one side, for the match header ("Name 12', 30'").
export function scorersFor(events: MatchEvent[], m: Match, side: 'home' | 'away') {
  const sideTeam = side === 'home' ? m.homeTeamId : m.awayTeamId;
  const out = new Map<string, { name: string; marks: string[] }>();
  for (const e of events) {
    if (e.kind !== 'goal' && e.kind !== 'penalty' && e.kind !== 'own_goal') continue;
    const credited = e.kind === 'own_goal' ? e.teamId !== sideTeam : e.teamId === sideTeam;
    if (!credited) continue;
    const key = (e.playerId || e.playerName || '?') + e.kind.replace('penalty', 'goal');
    const r = out.get(key) || { name: (e.playerName || 'Unknown') + (e.kind === 'own_goal' ? ' (OG)' : ''), marks: [] };
    r.marks.push((e.minute != null ? e.minute + "'" : '') + (e.kind === 'penalty' ? ' (P)' : ''));
    out.set(key, r);
  }
  return [...out.values()];
}

// ---------- the pitch ----------

// Positions (0-100) for a formation like "2-3-1", attacking upwards: the
// keeper at the bottom, each line spread evenly left to right.
export function formationSpots(formation: string): { x: number; y: number }[] {
  const lines = formation.split('-').map(Number).filter((n) => n > 0);
  const spots = [{ x: 50, y: 90 }];
  const top = 16, bottom = 70;
  lines.forEach((count, i) => {
    const y = lines.length === 1 ? (top + bottom) / 2 : bottom - (i * (bottom - top)) / (lines.length - 1);
    for (let k = 0; k < count; k++) spots.push({ x: ((k + 1) * 100) / (count + 1), y });
  });
  return spots;
}

// ---------- sports news (articles from the newsroom) ----------

export type NewsItem = { id: string; href: string; title: string; deck: string; image: string; publishedAt: string | null };

export function toNews(a: any): NewsItem {
  const img = a?.youtube_id ? `https://img.youtube.com/vi/${a.youtube_id}/hqdefault.jpg`
    : a?.imageFileId && !['Text', 'null', 'undefined', ''].includes(String(a.imageFileId)) ? WORKER + '/cdn/articles/' + a.imageFileId : '';
  const text = String(a.sideHeader || a.content || '').replace(/\[\[image:\d+\]\]/g, '').replace(/[#>*|_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return { id: a.$id, href: '/article/' + (a.slug || a.$id), title: a.title, deck: text.length > 140 ? text.slice(0, 137).trimEnd() + '…' : text, image: img, publishedAt: a.publishedAt || a.$createdAt || null };
}


// The words a story about this tournament would use: "Pradhan Cup Season 2"
// matches any story mentioning "Pradhan Cup", whatever its genre.
export function tournamentKey(name: string): string {
  return name.replace(/\(.*?\)/g, ' ').replace(/\b(season|edition|s)\s*\d+\b/gi, ' ').replace(/\b(19|20)\d{2}\b/g, ' ').replace(/\s+/g, ' ').trim();
}

export function fmtNewsDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

// ---------- homepage strip ----------

export type HomeMatch = Match & { tSlug: string; tName: string };
export type HomeSports = { tournaments: Tournament[]; teams: Team[]; live: HomeMatch[]; next: HomeMatch[]; results: HomeMatch[] } | null;

// The homepage sports box: matches from every running or upcoming tournament
// (anything live, the next fixtures with at least one from each tournament,
// and the latest results), then the tournaments themselves.
export async function fetchHomeSports(): Promise<HomeSports> {
  const list = await fetchTournaments();
  const active = (list?.tournaments || [])
    .filter((x) => x.status === 'live' || x.status === 'upcoming')
    .sort((a, b) => (a.status === b.status ? 0 : a.status === 'live' ? -1 : 1) || (a.startsOn || '9').localeCompare(b.startsOn || '9'));
  if (!active.length) return null;
  const data = (await Promise.all(active.map((t) => fetchTournament(t.slug, 120).catch(() => null)))).filter(Boolean) as TournamentData[];
  const all: HomeMatch[] = data.flatMap((d) => d.matches.map((m) => ({ ...m, tSlug: d.tournament.slug, tName: d.tournament.name })));
  const byKick = (a: Match, b: Match) => (a.kickoff || '9').localeCompare(b.kickoff || '9') || a.matchNo - b.matchNo;
  const today = istDate();
  const live = all.filter((m) => m.status === 'live').sort(byKick);
  // Fixtures from today on; past ones still waiting for a result are left out.
  const upcoming = all.filter((m) => m.status === 'scheduled' && (!m.kickoff || m.kickoff.slice(0, 10) >= today)).sort(byKick);
  const next: HomeMatch[] = [];
  for (const d of data) { const m = upcoming.find((x) => x.tSlug === d.tournament.slug); if (m) next.push(m); }
  const cap = Math.max(4, next.length);
  for (const m of upcoming) { if (next.length >= cap) break; if (!next.includes(m)) next.push(m); }
  next.sort(byKick);
  const results = all.filter((m) => m.status === 'ft').sort((a, b) => byKick(b, a)).slice(0, 2);
  const used = new Set([...live, ...next, ...results].flatMap((m) => [m.homeTeamId, m.awayTeamId]).filter(Boolean) as string[]);
  const teams = data.flatMap((d) => d.teams).filter((x) => used.has(x.id));
  return { tournaments: active, teams, live: live.slice(0, 3), next, results };
}
