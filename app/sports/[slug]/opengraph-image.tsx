import { ImageResponse } from 'next/og';
import { tournamentCard } from '@/components/sports/cardImage';
import { sportsFonts } from '@/components/sports/ogFonts';
import { fetchTournament } from '@/lib/sports';

export const alt = 'Tournament card';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 900;
export function generateStaticParams() {
  return [];
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = await fetchTournament(slug);
  if (!d) return new ImageResponse(<div style={{ display: 'flex', width: '100%', height: '100%', background: '#07090f' }} />, size);
  return new ImageResponse(tournamentCard(d, size.width, size.height), { ...size, fonts: await sportsFonts() });
}
