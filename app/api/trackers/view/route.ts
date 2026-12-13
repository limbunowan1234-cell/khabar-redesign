import { NextRequest, NextResponse, userAgent } from 'next/server';
import { BOT_UA_PATTERN } from '@/lib/analyticsTracker';

// POST /api/trackers/view {slug} -- counts one reader view of /track/<slug>.
// Same real-person filter as /api/analytics/track: known bots, no
// user-agent or no Accept-Language are acknowledged but not counted.
// The Worker keeps one row per tracker per day (news_tracker_views).
const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+){0,12}$/;

export async function POST(req: NextRequest) {
  try {
    const ua = req.headers.get('user-agent') || '';
    if (!ua || userAgent(req).isBot || BOT_UA_PATTERN.test(ua) || !req.headers.get('accept-language')) {
      return NextResponse.json({ counted: false });
    }
    const body = await req.json().catch(() => null);
    const slug = typeof body?.slug === 'string' ? body.slug : '';
    if (!SLUG.test(slug)) return NextResponse.json({ error: 'Bad slug' }, { status: 400 });
    const res = await fetch(`${WORKER_URL}/trackers/${slug}/view`, { method: 'POST' });
    return NextResponse.json({ counted: res.ok });
  } catch {
    return NextResponse.json({ counted: false });
  }
}
