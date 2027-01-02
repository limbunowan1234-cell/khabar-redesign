'use client';

import { useState } from 'react';
import s from '@/app/sports/Sports.module.css';

// WhatsApp first (that's where hill news travels), then the phone's own
// share sheet, a copy-link fallback and, for matches, the poster download.
export default function ShareButtons({ url, text, cardUrl, cardName }: { url: string; text: string; cardUrl?: string; cardName?: string }) {
  const [copied, setCopied] = useState(false);
  const wa = 'https://wa.me/?text=' + encodeURIComponent(text + '\n' + url);
  const fb = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(url);

  async function native() {
    try {
      if (navigator.share) { await navigator.share({ title: text, text, url }); return; }
    } catch { return; }
    copy();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }

  return (
    <div className={s.share}>
      <a className={`${s.btn} ${s.btnWa}`} href={wa} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
      {cardUrl && <a className={`${s.btn} ${s.btnNeon}`} href={cardUrl} rel="nofollow" download={cardName || 'khabar-sports.png'}>Download poster</a>}
      <a className={s.btn} href={fb} target="_blank" rel="noopener noreferrer">Facebook</a>
      <button type="button" className={s.btn} onClick={native}>{copied ? 'Link copied' : 'Share…'}</button>
    </div>
  );
}
