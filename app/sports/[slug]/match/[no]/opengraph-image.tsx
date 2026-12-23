import { ImageResponse } from 'next/og';
import { matchCard } from '@/components/sports/cardImage';
import { sportsFonts } from '@/components/sports/ogFonts';
import { fetchMatch } from '@/lib/sports';

// The scoreboard picture WhatsApp and Facebook show when a match link is shared.
export const alt = 'Match score card';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const revalidate = 900;
export function generateStaticParams() {
  return [];
}

export default async function Image({ params }: { params: Promise<{ slug: string; no: string }> }) {
  const { slug, no } = await params;
  const d = await fetchMatch(slug, no);
  if (!d) return new ImageResponse(<div style={{ display: 'flex', width: '100%', height: '100%', background: '#07090f' }} />, size);
  return new ImageResponse(matchCard(d, size.width, size.height), { ...size, fonts: await sportsFonts() });
}
