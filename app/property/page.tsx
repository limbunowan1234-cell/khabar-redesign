import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import { PROPERTIES, PROPERTIES_CHECKED } from '@/lib/property';
import PropertyClient from './PropertyClient';
import styles from './Property.module.css';

const URL = 'https://khabardarjeeling.in/property';
const DESCRIPTION = 'Houses, flats, hotels and commercial buildings for sale in Darjeeling, Kurseong, Kalimpong, Mirik and Sonada, with prices and links to the original adverts.';

export const metadata: Metadata = {
  title: 'Darjeeling Property - Buildings for Sale in the Hills',
  description: DESCRIPTION,
  alternates: { canonical: URL },
  openGraph: {
    title: 'Darjeeling Property - Buildings for Sale in the Hills',
    description: DESCRIPTION,
    url: URL,
    siteName: 'Khabar Darjeeling',
    type: 'website',
    images: [{ url: '/assets/logo.png', alt: 'Khabar Darjeeling' }],
  },
};

export default function PropertyPage() {
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <div className={styles.barInner}>
          <Link href="/" className={styles.brand}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/logo.png" alt="" width={36} height={36} />
            <span>Khabar Darjeeling</span>
          </Link>
          <Link href="/" className={styles.home}>Home</Link>
        </div>
      </header>

      <main className={styles.wrap}>
        <h1 className={styles.h1}>Darjeeling Property</h1>
        <p className={styles.lead}>Houses, flats, hotels and commercial buildings for sale across the hills. Every listing links to its original advert.</p>

        <PropertyClient listings={PROPERTIES} checked={PROPERTIES_CHECKED} />

        <section className={styles.panel}>
          <h2>Selling a building, or want a listing removed?</h2>
          <p>Email the location, type, price, photos and the phone number you want shown. To change or remove a listing, tell us which one.</p>
          <a className={styles.btn} href="mailto:contact@khabardarjeeling.in?subject=Darjeeling%20Property%20listing">Email contact@khabardarjeeling.in</a>
        </section>
        <section className={styles.panel}>
          <h2>Before you pay anyone</h2>
          <p>These are other people&apos;s adverts. We have not checked ownership, price or whether a building is still available. Visit in person, and have a lawyer check the title deed, land category and any restriction on transfer before paying an advance.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
