import type { Metadata } from 'next';
import OutwitArcade from './OutwitArcade';

const URL = 'https://khabardarjeeling.in/play/outwit';
// Share card shown by WhatsApp, Facebook, X etc. instead of the site-wide logo.
const OG_IMAGE = '/assets/outwit-og-v2.png';

export const metadata: Metadata = {
  title: 'Outwit - Free Logic, Strategy & Betrayal Games',
  description:
    'Outwit: the game for the smartest minds in Darjeeling. Play Cipher Lock, Knight\'s Tour, Blood Auction, Wall Siege and Traitor\'s Table free, climb today\'s leaderboard and become the Day Leader. Or invite friends to a private room - no login needed. Made by Darjeeling Web Studio.',
  alternates: { canonical: URL },
  openGraph: {
    title: 'Outwit - are you the smartest in the room?',
    description: 'Five hard trials: Cipher Lock, Knight\'s Tour, Blood Auction, Wall Siege and Traitor\'s Table. Invite friends. No votes. Only results.',
    url: URL,
    siteName: 'Khabar Darjeeling',
    type: 'website',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: 'Outwit - free brain games: Cipher Lock, Knight\'s Tour, Blood Auction, Wall Siege, Traitor\'s Table' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Outwit - are you the smartest in the room?',
    description: 'Five hard trials. Play free or invite your friends.',
    images: [OG_IMAGE],
  },
  icons: { icon: '/assets/outwit-icon.png', apple: '/assets/outwit-icon.png' },
};

export default function OutwitPage() {
  return <OutwitArcade />;
}
