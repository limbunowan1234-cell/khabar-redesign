import type { Metadata } from 'next';
import AshylumArcade from './AshylumArcade';

const URL = 'https://khabardarjeeling.in/play/ashylum';

export const metadata: Metadata = {
  title: 'Ashylum - Free Survival, Memory & Friendship Games',
  description:
    'Practise for Ashylum, the 5-day game of survival, memory and friendship. Play Memory Vault, Last Light and Trust Ledger free in your browser - no login needed. Made by Darjeeling Web Studio.',
  alternates: { canonical: URL },
  openGraph: {
    title: 'Ashylum - can you survive?',
    description: 'Three free practice games: Memory Vault, Last Light and Trust Ledger. No votes. Only results.',
    url: URL,
    siteName: 'Khabar Darjeeling',
    type: 'website',
  },
};

export default function AshylumPage() {
  return <AshylumArcade />;
}
