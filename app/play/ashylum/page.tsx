import type { Metadata } from 'next';
import AshylumArcade from './AshylumArcade';

const URL = 'https://khabardarjeeling.in/play/ashylum';
// Share card shown by WhatsApp, Facebook, X etc. instead of the site-wide logo.
const OG_IMAGE = '/assets/ashylum-og.png';

export const metadata: Metadata = {
  title: 'Ashylum - Free Survival, Logic & Betrayal Games',
  description:
    'Practise for Ashylum, the 5-day game of survival, logic and betrayal. Play Cipher Lock, Blood Auction and Traitor\'s Table free in your browser, or invite friends to a private table - no login needed. Made by Darjeeling Web Studio.',
  alternates: { canonical: URL },
  openGraph: {
    title: 'Ashylum - can you survive?',
    description: 'Three hard trials: Cipher Lock, Blood Auction and Traitor\'s Table. Invite friends. No votes. Only results.',
    url: URL,
    siteName: 'Khabar Darjeeling',
    type: 'website',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: 'Ashylum - free survival games: Cipher Lock, Blood Auction, Traitor\'s Table' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Ashylum - can you survive?',
    description: 'Three hard trials. Play free or invite your friends.',
    images: [OG_IMAGE],
  },
  icons: { icon: '/assets/ashylum-icon.png', apple: '/assets/ashylum-icon.png' },
};

export default function AshylumPage() {
  return <AshylumArcade />;
}
