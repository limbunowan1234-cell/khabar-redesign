import { ImageResponse } from 'next/og';
import { matchCard } from '@/components/sports/cardImage';
import { sportsFonts } from '@/components/sports/ogFonts';
import { fetchMatch, isMatchOn } from '@/lib/sports';

// GET /sports/<slug>/match/<no>/card -> a 1080x1350 poster (Instagram
// portrait size) to download and post. Same design as the link preview.
//
// Kept in Vercel's CDN cache, not in ISR: a poster is about 30 ISR write units, and every deployment
// wrote all of them again. The match page links here with ?v=<last change>, so a new score is a new
// address and the old picture is never shown.

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string; no: string }> }) {
  const { slug, no } = await params;
  const d = await fetchMatch(slug, no);
  if (!d) return new Response('Not found', { status: 404 });
  const img = new ImageResponse(matchCard(d, 1080, 1350), { width: 1080, height: 1350, fonts: await sportsFonts() });
  const headers = new Headers(img.headers);
  headers.set('Content-Disposition', `inline; filename="${slug}-match-${d.match.matchNo}.png"`);
  // ImageResponse says "keep for a year", which would hand a reader yesterday's score.
  headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  headers.set('Vercel-CDN-Cache-Control', isMatchOn(d.match) ? 'max-age=60' : 'max-age=86400');
  return new Response(img.body, { status: 200, headers });
}
