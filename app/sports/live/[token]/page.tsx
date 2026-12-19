import type { Metadata } from 'next';
import LiveClient from './LiveClient';

// A private link for people logging a match from the ground: keep it out of
// search results, and never cache it.
export const metadata: Metadata = {
  title: 'Live scoring',
  robots: { index: false, follow: false },
};

export default async function LiveScoringPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <LiveClient token={token} />;
}
