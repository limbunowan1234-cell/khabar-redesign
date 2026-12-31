'use client';

// A one-off New Year greeting. Each visitor sees it once (remembered in
// localStorage), and only on 1 January 2027 in India: from midnight IST
// (31 Dec 18:30 UTC) to the next midnight. After that it renders nothing,
// so it can stay in the layout until someone removes it.

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

const START = Date.UTC(2026, 11, 31, 18, 30);
const END = Date.UTC(2027, 0, 1, 18, 30);
const SEEN_KEY = 'kd-new-year-2027-seen';

export default function NewYearGreeting() {
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const now = Date.now();
    if (now < START || now >= END) return;
    if (pathname.startsWith('/admin') || pathname.startsWith('/embed')) return;
    try {
      if (localStorage.getItem(SEEN_KEY)) return;
      localStorage.setItem(SEEN_KEY, '1');
    } catch { return; }
    const t = setTimeout(() => setOpen(true), 1200);
    return () => clearTimeout(t);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!open) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label="Happy New Year 2027 from Khabar Darjeeling" onClick={() => setOpen(false)}
      style={{ position: 'fixed', inset: 0, zIndex: 10000, background: 'rgba(4,10,34,.78)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative', maxWidth: 'min(420px, 92vw)', width: '100%' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/assets/new-year-2027.jpg" alt="Happy New Year 2027. नयाँ वर्षको हार्दिक मङ्गलमय शुभकामना. Thank you for reading, sharing and writing with us. From Khabar Darjeeling."
          style={{ display: 'block', width: '100%', maxHeight: '82vh', objectFit: 'contain', borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,.6)' }} />
        <button onClick={() => setOpen(false)} aria-label="Close"
          style={{ position: 'absolute', top: 10, right: 10, width: 40, height: 40, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,.55)', color: '#fff', fontSize: 22, cursor: 'pointer', lineHeight: 1 }}>×</button>
        <button onClick={() => setOpen(false)}
          style={{ display: 'block', margin: '12px auto 0', padding: '10px 26px', borderRadius: 999, border: 'none', background: '#f5c518', color: '#10286e', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>
          धन्यवाद · Read today&apos;s news
        </button>
      </div>
    </div>
  );
}
