// Pulse (formerly Ghumti; the code keeps the GHUMTI_ names and the Worker
// keeps its /ghumti API paths, which the Ghumti Android app still uses).
// Originally: GHUMTI -- "Ground-level Hill Updates from Many Travellers, Instantly".
// Tagline: "Har ghumti ko khabar". Shared by /pulse, /pulse/report and the
// admin moderation list. Area and kind keys are also enforced by the Worker
// (cloudflare/src/routes/ghumti.ts AREAS / KINDS) -- change them in both places.

// NEXT_PUBLIC_GHUMTI_API lets local dev point at `wrangler dev` (http://localhost:8787).
export const GHUMTI_API = process.env.NEXT_PUBLIC_GHUMTI_API || 'https://khabar-worker.limbunowan1234.workers.dev';
export const GHUMTI_NAME = 'Pulse';
export const GHUMTI_AI_NAME = 'Pulse AI';
export const GHUMTI_TAGLINE = 'Har ghumti ko khabar';
export const GHUMTI_MEANING = 'Ground-level Hill Updates from Many Travellers, Instantly';

export interface GhumtiArea {
  key: string;
  label: string;
  center: [number, number];
  zoom: number;
}

// Map views. "all" shows the whole region.
export const GHUMTI_AREAS: GhumtiArea[] = [
  { key: 'all', label: 'All areas', center: [27.0, 88.42], zoom: 9 },
  { key: 'darjeeling', label: 'Darjeeling', center: [27.041, 88.2663], zoom: 12 },
  { key: 'kurseong', label: 'Kurseong', center: [26.8804, 88.2803], zoom: 13 },
  { key: 'mirik', label: 'Mirik', center: [26.8874, 88.1826], zoom: 13 },
  { key: 'kalimpong', label: 'Kalimpong', center: [27.06, 88.47], zoom: 12 },
  { key: 'siliguri', label: 'Siliguri', center: [26.7271, 88.3953], zoom: 12 },
  { key: 'sikkim', label: 'Sikkim', center: [27.33, 88.5], zoom: 9 },
];

export function areaLabel(key: string): string {
  return GHUMTI_AREAS.find((a) => a.key === key)?.label || key;
}

export const GHUMTI_KINDS = [
  { key: 'blocked', label: 'Road blocked', emoji: '⛔', color: '#e11d2e' },
  { key: 'landslide', label: 'Landslide', emoji: '🪨', color: '#e11d2e' },
  { key: 'bridge', label: 'Bridge damaged or closed', emoji: '🌉', color: '#ea580c' },
  { key: 'broken', label: 'Broken or damaged road', emoji: '🕳️', color: '#ea580c' },
  { key: 'jam', label: 'Heavy traffic / jam', emoji: '🚗', color: '#d99a00' },
  { key: 'snow', label: 'Snow or ice', emoji: '❄️', color: '#0ea5e9' },
  { key: 'construction', label: 'Construction or repair work', emoji: '🚧', color: '#1f5fe0' },
  { key: 'cleared', label: 'Cleared / reopened', emoji: '✅', color: '#1f8a4c' },
  { key: 'other', label: 'Other road update', emoji: 'ℹ️', color: '#4b5563' },
] as const;

export function kindMeta(key: string) {
  return GHUMTI_KINDS.find((k) => k.key === key) || GHUMTI_KINDS[GHUMTI_KINDS.length - 1];
}

export interface GhumtiReport {
  $id: string;
  area: string;
  kind: string;
  road: string;
  description: string;
  lat: number | null;
  lng: number | null;
  photoKey: string | null;
  reporterName: string | null;
  createdAt: string;
  // Road Pulse quick reports (lib/ghumtiPulse.ts); null on detailed reports.
  junction?: string | null;
  traffic?: string | null;
  // Admin list only:
  flags?: number;
  hidden?: boolean;
}

export interface GhumtiBulletin {
  area: string;
  headline: string;
  body: string;
  reportCount: number;
  createdAt: string;
}

export function photoUrl(key: string): string {
  return GHUMTI_API + '/cdn/ghumti/' + key;
}

// D1 timestamps are UTC without a zone marker ("2026-12-07 10:28:43").
export function toDate(ts: string): Date {
  return new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(ts) ? ts : ts.replace(' ', 'T') + 'Z');
}

export function timeAgo(ts: string, now: number = Date.now()): string {
  const mins = Math.max(0, Math.round((now - toDate(ts).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return mins + ' min ago';
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return hrs + (hrs === 1 ? ' hour ago' : ' hours ago');
  const days = Math.round(hrs / 24);
  return days + (days === 1 ? ' day ago' : ' days ago');
}
