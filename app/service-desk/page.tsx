import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import ServiceDeskClient from './ServiceDeskClient';
import { SERVICES, SERVICES_CHECKED } from '@/lib/serviceDesk';

const SITE = 'https://khabardarjeeling.in';

export const metadata: Metadata = {
  title: 'Hills Service Desk: Emergency Numbers, Hospitals, Permits and Schemes for Darjeeling, Kalimpong, Siliguri and Sikkim',
  description:
    'Emergency helplines, government hospitals, Sikkim and Sandakphu permits, West Bengal schemes and government office contacts for Darjeeling, Kurseong, Kalimpong, Mirik, Siliguri and Sikkim. Every entry is checked against the official source, with the date.',
  alternates: { canonical: SITE + '/service-desk' },
  openGraph: {
    title: 'Hills Service Desk | Khabar Darjeeling',
    description: 'Emergency numbers, hospitals, permits, schemes and office contacts for the Darjeeling hills, Siliguri and Sikkim, checked against official sources.',
    url: SITE + '/service-desk',
    siteName: 'Khabar Darjeeling',
    type: 'website',
  },
};

export default function ServiceDeskPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--color-bg)', fontFamily: 'var(--font-sans)', color: 'var(--color-text)' }}>
      <div style={{ background: 'var(--color-primary)', color: '#fff', padding: '12px 16px' }}>
        <div style={{ maxWidth: '1180px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#fff', textDecoration: 'none', fontWeight: 800, fontSize: '18px' }}>
            <img src="/assets/logo.png" alt="" width={36} height={36} style={{ borderRadius: '50%', objectFit: 'cover', border: '2px solid rgba(255,255,255,0.4)' }} />
            <span>Khabar Darjeeling</span>
          </Link>
          <Link href="/" style={{ background: '#fff', color: 'var(--color-primary)', padding: '7px 16px', borderRadius: '20px', textDecoration: 'none', fontWeight: 700, fontSize: '13px' }}>Home</Link>
        </div>
      </div>
      <ServiceDeskClient services={SERVICES} checked={SERVICES_CHECKED} />
      <SiteFooter />
    </div>
  );
}
