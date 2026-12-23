'use client';

import { useSyncExternalStore } from 'react';

// "3h ago" depends on the moment it is worked out, so a server-rendered copy changed every hour,
// and each change is billed as a new ISR write. The server writes the plain date; the browser
// swaps in "3h ago", which is also accurate to the reader's clock rather than the last rebuild.

const subscribe = () => () => {};

function shortDate(iso: string): string {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? '' : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' });
}

export default function RelativeTime({ iso, format }: { iso: string; format: (iso: string) => string }) {
  return <>{useSyncExternalStore(subscribe, () => format(iso), () => shortDate(iso))}</>;
}
