'use client';

import { useEffect } from 'react';
import { isLikelyBotClient } from '@/lib/analyticsTracker';

// Counts one view of a tracker page: after the page has been open and
// visible for 3 seconds, once per browser per tracker per day (India time).
const KEY = 'kd_tracker_views';

export default function TrackerViewBeacon({ slug }: { slug: string }) {
  useEffect(() => {
    if (isLikelyBotClient()) return;
    const day = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    let seen: Record<string, string> = {};
    try { seen = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
    if (seen[slug] === day) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const send = () => {
      try { seen[slug] = day; localStorage.setItem(KEY, JSON.stringify(seen)); } catch {}
      fetch('/api/trackers/view', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug }), keepalive: true }).catch(() => {});
    };
    const arm = () => { if (!timer && document.visibilityState === 'visible') timer = setTimeout(() => { document.removeEventListener('visibilitychange', onVis); send(); }, 3000); };
    const onVis = () => { if (document.visibilityState === 'visible') arm(); else if (timer) { clearTimeout(timer); timer = null; } };
    document.addEventListener('visibilitychange', onVis);
    arm();
    return () => { document.removeEventListener('visibilitychange', onVis); if (timer) clearTimeout(timer); };
  }, [slug]);
  return null;
}
