import type { Metadata } from 'next';
import Link from 'next/link';
import s from '../Pulse.module.css';
import ReportForm from './ReportForm';
import { GHUMTI_TAGLINE } from '@/lib/ghumti';

export const metadata: Metadata = {
  title: 'Report a road problem · Pulse',
  description: 'Tell everyone about a blocked road, landslide, broken bridge, road work or jam in Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri or Sikkim.',
  alternates: { canonical: 'https://khabardarjeeling.in/pulse/report' },
};

export default async function GhumtiReportPage({ searchParams }: { searchParams: Promise<{ area?: string }> }) {
  const { area } = await searchParams;
  return (
    <div className={s.page}>
      <header className={s.top}>
        <div className={s.topInner} style={{ paddingBottom: 18 }}>
          <div className={s.topBar}>
            <Link href="/pulse" className={s.home}>&larr; Back to Pulse</Link>
          </div>
          <div className={s.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pulse/icon-192.png" alt="" className={s.logo} />
            <div>
              <h1 className={s.title} style={{ fontSize: 26 }}>Report a road problem</h1>
              <p className={s.tagline}>{GHUMTI_TAGLINE}</p>
            </div>
          </div>
        </div>
      </header>
      <main className={s.main} style={{ maxWidth: 720 }}>
        <ReportForm siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''} initialArea={area || ''} />
      </main>
    </div>
  );
}
