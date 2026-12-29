import type { Metadata } from 'next';
import PulseApp from './PulseApp';
import { GHUMTI_API, GHUMTI_TAGLINE, type GhumtiBulletin, type GhumtiReport } from '@/lib/ghumti';
import type { RoadEntry } from '@/lib/roadStatus';

const SITE = 'https://khabardarjeeling.in';

// The browser reloads reports as soon as the page opens, so the server copy can be a few minutes old.
async function getJson<T>(path: string, seconds: number): Promise<T | null> {
  try {
    const res = await fetch(GHUMTI_API + path, { next: { revalidate: seconds, tags: ['roads'] } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const metadata: Metadata = {
  title: 'Pulse: Live Traffic and Road Status for the Darjeeling Hills',
  description: 'Pulse (' + GHUMTI_TAGLINE + '): a live traffic map for Darjeeling, Ghoom, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim. Junction traffic from people on the road, verified closures, weather, and Pulse AI.',
  alternates: { canonical: SITE + '/pulse' },
  openGraph: {
    title: 'Pulse: ' + GHUMTI_TAGLINE,
    description: 'Live traffic map, reader road reports and Pulse AI for the Darjeeling hills.',
    url: SITE + '/pulse',
    siteName: 'Khabar Darjeeling',
    type: 'website',
    images: [{ url: SITE + '/pulse/icon-512.png', width: 512, height: 512 }],
  },
};

export default async function PulsePage() {
  const [reports, bulletins, roads] = await Promise.all([
    getJson<{ documents: GhumtiReport[] }>('/ghumti/reports', 300),
    getJson<{ documents: GhumtiBulletin[] }>('/ghumti/bulletins', 900),
    getJson<{ documents: RoadEntry[] }>('/roads', 300),
  ]);

  return (
    <PulseApp
      initialReports={reports?.documents || []}
      bulletins={bulletins?.documents || []}
      verified={roads?.documents || []}
      siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''}
    />
  );
}
