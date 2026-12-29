// Road Pulse: the junction board, corridor meters and one-tap traffic reports
// on /ghumti, merged in from the Darjeeling Pulse app. Junction keys, areas
// and coordinates are also enforced by the Worker (cloudflare/src/routes/
// ghumti.ts JUNCTIONS) -- change them in both places.
//
// Every status here comes from real reader reports. Nothing is estimated:
// a junction with no recent report says so.

import { toDate, type GhumtiReport } from '@/lib/ghumti';

export type TrafficLevel = 'clear' | 'slow' | 'jam' | 'blocked';

export const TRAFFIC_LEVELS: { key: TrafficLevel; label: string; color: string; load: number; rank: number }[] = [
  { key: 'clear', label: 'Clear', color: '#1f8a4c', load: 0, rank: 1 },
  { key: 'slow', label: 'Slow', color: '#d99a00', load: 45, rank: 2 },
  { key: 'jam', label: 'Heavy jam', color: '#ea580c', load: 75, rank: 3 },
  { key: 'blocked', label: 'Blocked', color: '#e11d2e', load: 100, rank: 4 },
];

export function trafficMeta(level: TrafficLevel) {
  return TRAFFIC_LEVELS.find((l) => l.key === level)!;
}

// Quick reasons a driver can tap, as in Darjeeling Pulse.
export const QUICK_REASONS = ['Fog', 'Landslide', 'Toy Train', 'Rush', 'Repair'] as const;

export interface Junction {
  key: string;
  name: string;
  area: string; // a GHUMTI_AREAS key
  lat: number;
  lng: number;
  tip: string; // a local bypass or caution, shown on the board
}

export const JUNCTIONS: Junction[] = [
  { key: 'chowk-bazaar', name: 'Chowk Bazaar', area: 'darjeeling', lat: 27.0439, lng: 88.266, tip: 'Take HD Lama Rd or Gandhi Rd to avoid the taxi stand.' },
  { key: 'clubside', name: 'Clubside Junction', area: 'darjeeling', lat: 27.0413, lng: 88.2683, tip: 'Use Judge Bazaar Rd toward Mall Road or Observatory Hill.' },
  { key: 'darjeeling-station', name: 'Darjeeling Station', area: 'darjeeling', lat: 27.0375, lng: 88.2627, tip: 'Use Laden La Rd during school dispersal hours.' },
  { key: 'kakjhora', name: 'Kakjhora Crossing', area: 'darjeeling', lat: 27.0308, lng: 88.2572, tip: 'Watch for short holds at the Toy Train crossing.' },
  { key: 'batasia-loop', name: 'Batasia Loop', area: 'darjeeling', lat: 27.0185, lng: 88.2484, tip: 'Tourist buses queue here; use the Jorebunglow upper lane.' },
  { key: 'ghoom', name: 'Ghoom / Jorebunglow', area: 'darjeeling', lat: 27.0086, lng: 88.2471, tip: 'Fog and crossing queues are common. Lebong Rd or the Sukhiapokhri link can help.' },
  { key: 'lebong', name: 'Lebong Cart Rd', area: 'darjeeling', lat: 27.0586, lng: 88.2692, tip: 'Narrow bends near St. Joseph’s.' },
  { key: 'sonada', name: 'Sonada Bazaar', area: 'darjeeling', lat: 26.9585, lng: 88.2647, tip: 'Light mist is common near the monastery curve.' },
  { key: 'kurseong', name: 'Kurseong Town', area: 'kurseong', lat: 26.8821, lng: 88.2789, tip: 'Rohini Rd or Pankhabari Rd bypass town traffic.' },
  { key: 'tindharia', name: 'Tindharia', area: 'kurseong', lat: 26.8543, lng: 88.334, tip: 'Hairpin bends on the way down to Sukna.' },
  { key: 'siliguri-njp', name: 'Siliguri / NJP', area: 'siliguri', lat: 26.7271, lng: 88.3953, tip: 'Usual flow toward Matigara and the Sukna checkpost.' },
  { key: 'mirik', name: 'Mirik Lake Rd', area: 'mirik', lat: 26.8906, lng: 88.187, tip: 'Scenic route to Darjeeling via Sukhiapokhri.' },
  { key: 'sukhiapokhri', name: 'Sukhiapokhri', area: 'mirik', lat: 27.0044, lng: 88.1656, tip: 'Keep fog lamps on near the upper ridge.' },
];

export function junctionByKey(key: string | null | undefined): Junction | undefined {
  return JUNCTIONS.find((j) => j.key === key);
}

export interface Corridor {
  key: string;
  name: string;
  route: string;
  junctions: string[]; // in travel order
  bypass: string;
}

export const CORRIDORS: Corridor[] = [
  { key: 'nh110', name: 'Siliguri ↔ Darjeeling', route: 'NH-110 · Hill Cart Rd', junctions: ['siliguri-njp', 'tindharia', 'kurseong', 'sonada', 'ghoom', 'batasia-loop', 'kakjhora', 'darjeeling-station'], bypass: 'If Kurseong or Ghoom is jammed, Rohini Rd and Sukhiapokhri are the usual alternatives.' },
  { key: 'rohini', name: 'Siliguri ↔ Kurseong', route: 'Rohini / Pankhabari', junctions: ['siliguri-njp', 'kurseong'], bypass: 'Rohini Rd is wider and usually faster than Pankhabari.' },
  { key: 'mirik', name: 'Mirik ↔ Darjeeling', route: 'Via Sukhiapokhri', junctions: ['mirik', 'sukhiapokhri', 'ghoom'], bypass: 'A good alternative when NH-110 has long tourist queues.' },
  { key: 'town', name: 'Darjeeling town loop', route: 'Lebong ↔ Chowk ↔ Ghoom', junctions: ['lebong', 'chowk-bazaar', 'clubside', 'darjeeling-station', 'ghoom'], bypass: 'HD Lama Rd and Gandhi Rd skip Chowk Bazaar.' },
];

// A junction's colour comes from reports this recent. Hill traffic changes
// fast, so anything older is not trusted for the board (it still shows in
// the 48-hour report list and on the map).
export const PULSE_WINDOW_HOURS = 3;
// A detailed report with a map pin this close to a junction counts for it.
const NEAR_KM = 0.6;

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

export function nearestJunction(at: { lat: number; lng: number }): { junction: Junction; km: number } {
  let best = { junction: JUNCTIONS[0], km: Infinity };
  for (const j of JUNCTIONS) {
    const km = distanceKm(at, j);
    if (km < best.km) best = { junction: j, km };
  }
  return best;
}

// The traffic level a report stands for: the level a quick report gave, or
// one read from a detailed report's kind. "Other" updates don't count.
export function levelOf(r: Pick<GhumtiReport, 'kind'> & { traffic?: string | null }): TrafficLevel | null {
  if (r.traffic && TRAFFIC_LEVELS.some((l) => l.key === r.traffic)) return r.traffic as TrafficLevel;
  switch (r.kind) {
    case 'blocked': case 'landslide': case 'bridge': return 'blocked';
    case 'jam': return 'jam';
    case 'broken': case 'construction': case 'snow': return 'slow';
    case 'cleared': return 'clear';
    default: return null;
  }
}

export interface JunctionStatus {
  junction: Junction;
  level: TrafficLevel | null; // null = no recent report
  report: GhumtiReport | null; // the report the level comes from
  count: number; // recent reports for this junction
}

function belongsTo(r: GhumtiReport, j: Junction): boolean {
  if (r.junction) return r.junction === j.key;
  return r.lat !== null && r.lng !== null && distanceKm({ lat: r.lat, lng: r.lng }, j) <= NEAR_KM;
}

// The newest recent report decides a junction's level, so "Clear" after a
// jam reopens it.
export function junctionStatuses(reports: GhumtiReport[], now: number): Map<string, JunctionStatus> {
  const since = now - PULSE_WINDOW_HOURS * 3600_000;
  const recent = reports
    .filter((r) => toDate(r.createdAt).getTime() >= since && levelOf(r))
    .sort((a, b) => toDate(b.createdAt).getTime() - toDate(a.createdAt).getTime());
  const out = new Map<string, JunctionStatus>();
  for (const j of JUNCTIONS) {
    const mine = recent.filter((r) => belongsTo(r, j));
    out.set(j.key, { junction: j, level: mine[0] ? levelOf(mine[0]) : null, report: mine[0] || null, count: mine.length });
  }
  return out;
}

export interface CorridorStatus {
  corridor: Corridor;
  load: number | null; // 0-100 across junctions with recent reports, null if none
  worst: JunctionStatus | null; // the worst junction on the route
  known: number; // junctions with a recent report
}

export function corridorStatus(corridor: Corridor, statuses: Map<string, JunctionStatus>): CorridorStatus {
  const points = corridor.junctions.map((k) => statuses.get(k)!).filter((s) => s && s.level);
  if (points.length === 0) return { corridor, load: null, worst: null, known: 0 };
  const worst = points.reduce((a, b) => (trafficMeta(b.level!).rank > trafficMeta(a.level!).rank ? b : a));
  // One blocked point blocks the whole route.
  const load = worst.level === 'blocked'
    ? 100
    : Math.round(points.reduce((sum, p) => sum + trafficMeta(p.level!).load, 0) / points.length);
  return { corridor, load, worst, known: points.length };
}
