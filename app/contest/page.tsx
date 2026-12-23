import type { Metadata } from 'next';
import ContestClient from './ContestClient';
import { getFeed } from '@/lib/feed';

export const revalidate = 3600;

// First paint only: ContestClient loads the entries, votes and view counts itself.
async function fetchContestEntries(): Promise<any[]> {
  try {
    return (await getFeed('contest=1&limit=100', 3600)).documents;
  } catch {
    return [];
  }
}

export const metadata: Metadata = {
  title: 'Story Contest 2026',
  description: 'Enter the Khabar Darjeeling Story Contest 2026. Share your stories from Darjeeling and the Gorkha community for a chance to win prizes.',
  alternates: { canonical: 'https://khabardarjeeling.in/contest' },
  openGraph: {
    title: 'Story Contest 2026 | Khabar Darjeeling',
    description: 'Enter the Khabar Darjeeling Story Contest 2026. Share your stories from Darjeeling and the Gorkha community.',
    url: 'https://khabardarjeeling.in/contest',
    siteName: 'Khabar Darjeeling',
    type: 'website',
  },
};

export default async function Page() {
  const entries = await fetchContestEntries();
  return <ContestClient initialEntries={entries} />;
}
