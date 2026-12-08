import type { Metadata } from 'next';
import AshylumArcade from './AshylumArcade';

const URL = 'https://khabardarjeeling.in/play/ashylum';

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
  },
};

export default function AshylumPage() {
  return <AshylumArcade />;
}
