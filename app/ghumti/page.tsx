import type { Metadata } from 'next';
import Link from 'next/link';
import s from './Ghumti.module.css';
import GhumtiClient from './GhumtiClient';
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
  title: 'Ghumti: Live Hill Road Status, Reports and Map',
  description: 'Ghumti (' + GHUMTI_TAGLINE + '): live road status for Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim. Verified closures, reader reports on a map, and Ghumti AI bulletins every 6 hours.',
  alternates: { canonical: SITE + '/ghumti' },
  openGraph: {
    title: 'Ghumti: ' + GHUMTI_TAGLINE,
    description: 'Live hill road status, reader reports on a map, and Ghumti AI bulletins.',
    url: SITE + '/ghumti',
    siteName: 'Khabar Darjeeling',
    type: 'website',
  },
};

export default async function GhumtiPage() {
  const [reports, bulletins, roads] = await Promise.all([
    getJson<{ documents: GhumtiReport[] }>('/ghumti/reports', 300),
    getJson<{ documents: GhumtiBulletin[] }>('/ghumti/bulletins', 900),
    getJson<{ documents: RoadEntry[] }>('/roads', 300),
  ]);

  return (
    <div className={s.page}>
      <header className={s.top}>
        <div className={s.topInner}>
          <div className={s.topBar}>
            <Link href="/" className={s.home}>&larr; Khabar Darjeeling</Link>
          </div>
          <div>
          <div className={s.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/ghumti/icon-192.png" alt="" className={s.logo} />
            <div>
              <h1 className={s.title}>Ghumti</h1>
              <p className={s.tagline}>{GHUMTI_TAGLINE}</p>
            </div>
          </div>
          <p className={s.meaning}>
            <span className={s.acronym}><b>G</b>round-level <b>H</b>ill <b>U</b>pdates from <b>M</b>any <b>T</b>ravellers, <b>I</b>nstantly.</span>{' '}
            Live road status for Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim: verified alerts from our newsroom, reports from people on the road, and a Ghumti AI bulletin every 6 hours.
          </p>
          <div style={{ marginTop: 16 }}>
            <Link href="/ghumti/report" className={s.reportBtn}>🚧 Report a road problem</Link>
          </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ghumti/mascot.png" alt="Ghumti AI, the road assistant, wearing a Dhaka topi" className={s.mascot} />
        </div>
      </header>

      <main className={s.main}>
        <div className={s.warn}>
          <span className={s.warnIcon} aria-hidden="true">⚠</span>
          <span>Road conditions in the hills change within hours. Reader reports are not verified. Before you set out, confirm with local traffic police or the road authority.</span>
        </div>
        <GhumtiClient initialReports={reports?.documents || []} bulletins={bulletins?.documents || []} verified={roads?.documents || []} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''} />
      </main>
    </div>
  );
}
