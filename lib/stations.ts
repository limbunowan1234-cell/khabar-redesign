// The home page "line": one station per area in the articles' locationDistrict field
// (the same list as app/region/[name] and the post form).
export interface Station {
  name: string; // exact locationDistrict value
  ne: string; // Nepali name shown on the signboard
  note: string; // altitude for hill towns, otherwise what kind of area it is
}

export const STATIONS: Station[] = [
  { name: 'Siliguri', ne: 'सिलगढी', note: '122 m' },
  { name: 'Kurseong', ne: 'खरसाङ', note: '1,458 m' },
  { name: 'Darjeeling', ne: 'दार्जिलिङ', note: '2,042 m' },
  { name: 'Mirik', ne: 'मिरिक', note: '1,495 m' },
  { name: 'Kalimpong', ne: 'कालिम्पोङ', note: '1,247 m' },
  { name: 'Sikkim', ne: 'सिक्किम', note: 'State' },
  { name: 'West Bengal', ne: 'पश्चिम बंगाल', note: 'State' },
  { name: 'National', ne: 'राष्ट्रिय', note: 'India' },
  { name: 'World', ne: 'विश्व', note: 'Abroad' },
];

export const stationFor = (district?: string | null): Station | undefined =>
  STATIONS.find((s) => s.name.toLowerCase() === String(district || '').trim().toLowerCase());

export const regionPath = (name: string) => '/region/' + name.toLowerCase().replace(/\s+/g, '-');

/** the few fields a station card needs, so the page payload stays small */
export interface StationStory {
  id: string;
  slug: string;
  title: string;
  image: string;
  publishedAt: string;
  genre?: string;
}
export type StationData = Record<string, { total: number; stories: StationStory[] }>;

const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

export function storyImage(a: any): string {
  if (a?.youtube_id) return 'https://img.youtube.com/vi/' + a.youtube_id + '/hqdefault.jpg';
  const id = String(a?.imageFileId || '');
  if (!id || ['Text', 'null', 'undefined'].includes(id)) return '';
  return WORKER_URL + '/cdn/articles/' + id;
}

export const toStationStory = (a: any): StationStory => ({
  id: a.$id,
  slug: a.slug || a.$id,
  title: a.title || '',
  image: storyImage(a),
  publishedAt: a.publishedAt || a.$createdAt || '',
  genre: a.genre || '',
});

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
/** "27 NOV" in IST, computed arithmetically so server and browser agree */
export function boardDate(iso: string): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const d = new Date(t + 330 * 60000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
