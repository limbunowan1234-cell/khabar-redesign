'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { PLAY_URL, TESTER_GROUP_URL, TESTER_OPTIN_URL } from '@/lib/appLink';

// "Wanted: app testers" banner for the home page while the Android app is in
// Google Play's closed test. Google wants 12+ testers opted in for 14 days in
// a row before it opens production, so this asks readers to join in three
// steps. Hidden inside the app (those readers already have it). A reader who
// closes it sees it again after 3 days.
//
// Since app 1.4.3 (Dec 2026) it also announces the 7-day tester challenge:
// signed-in testers get one small task a day; finishing all 7 earns the gold
// Tester badge and a thank-you gift. The gift is for testing only, never for
// Play ratings or reviews. The storage key changed with this news so readers
// who closed the old banner see it once more.

const KEY = 'kdTesterDriveClosedAt2';
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
const noop = () => () => {};

export default function TesterDrive({ isMobile }: { isMobile: boolean }) {
  // Browser-only state is read after hydration, so server and client agree.
  const mounted = useSyncExternalStore(noop, () => true, () => false);
  const [closedNow, setClosedNow] = useState(false);

  if (!mounted || closedNow) return null;
  const inApp =
    /KhabarDarjeelingApp/i.test(navigator.userAgent) ||
    document.referrer.startsWith('android-app://');
  if (inApp) return null;
  try {
    const at = Number(localStorage.getItem(KEY) || 0);
    if (at && Date.now() - at < SNOOZE_MS) return null;
  } catch {}

  const close = () => {
    try { localStorage.setItem(KEY, String(Date.now())); } catch {}
    setClosedNow(true);
  };

  return (
    <div style={{ padding: isMobile ? '12px 12px 0' : '16px 20px 0', maxWidth: '1280px', margin: '0 auto' }}>
      <style>{css}</style>
      <section className="kd-td" aria-labelledby="kd-td-title">
        <div className="kd-td-sign">
          <span className="kd-td-sign-ne">परीक्षक चाहियो</span>
          <span className="kd-td-sign-en">Wanted: app testers</span>
        </div>
        <h2 id="kd-td-title" className="kd-td-title">Help put Khabar Darjeeling on Google Play</h2>
        <p className="kd-td-sub">
          Our Android app is in its final test. Google needs readers like you to try it for 14 days before everyone can download it.
          It's free and takes two minutes. <span lang="ne">हाम्रो एप परीक्षण गर्न सहयोग गर्नुहोस्।</span>
        </p>
        <div className="kd-td-news">
          <span className="kd-td-news-tag">🎁 New · 7-day challenge</span>
          <p className="kd-td-news-text">
            <b>Already a tester?</b> Update the app and <b>sign in</b>. You get one small task a day, like reading or liking a story.
            Finish all 7 and win the gold <b>Tester badge</b> plus a <b>thank-you gift</b> from Khabar Darjeeling.{' '}
            <span lang="ne">७ दिन, ७ सजिलो काम, अन्त्यमा उपहार!</span>
          </p>
        </div>
        <ol className="kd-td-steps">
          <li>
            <span className="kd-td-num">1</span>
            <span className="kd-td-step-text">Join the tester group</span>
            <a className="kd-td-btn" href={TESTER_GROUP_URL} target="_blank" rel="noopener noreferrer">Join group</a>
          </li>
          <li>
            <span className="kd-td-num">2</span>
            <span className="kd-td-step-text">Opt in on Google Play</span>
            <a className="kd-td-btn" href={TESTER_OPTIN_URL} target="_blank" rel="noopener noreferrer">Become a tester</a>
          </li>
          <li>
            <span className="kd-td-num">3</span>
            <span className="kd-td-step-text">Install, sign in, do the daily task</span>
            <a className="kd-td-btn kd-td-btn-red" href={PLAY_URL} target="_blank" rel="noopener noreferrer">Install</a>
          </li>
        </ol>
        <p className="kd-td-note">
          Use the same Google account for all three steps. <Link href="/tester">The 7 tasks, the prize and how to join →</Link>
        </p>
        <div className="kd-td-track" aria-hidden="true" />
        <button onClick={close} className="kd-td-close" aria-label="Close">×</button>
      </section>
    </div>
  );
}

const css = `
.kd-td{position:relative;overflow:hidden;color:#fff;background:#123a73;border-radius:10px;padding:20px 48px 30px 22px;font-family:var(--font-sans,system-ui,sans-serif)}
.kd-td-sign{display:inline-flex;flex-direction:column;align-items:center;background:#f2c014;color:#14161a;border:3px solid #14161a;border-radius:6px;padding:3px 14px;line-height:1.15}
.kd-td-sign-ne{font-size:14px;font-weight:700}
.kd-td-sign-en{font-family:var(--font-slab),Georgia,serif;font-size:13px;font-weight:700;letter-spacing:.06em;text-transform:uppercase}
.kd-td-title{margin:12px 0 6px;font-family:var(--font-slab),Georgia,serif;font-size:26px;font-weight:700;line-height:1.15;color:#fff}
.kd-td-sub{margin:0;font-size:14.5px;line-height:1.5;color:rgba(255,255,255,.9);max-width:70ch}
.kd-td-news{margin:14px 0 0;background:#0d1b33;border:2px solid #f2c014;border-radius:8px;padding:12px 14px}
.kd-td-news-tag{display:inline-block;background:#f2c014;color:#14161a;border-radius:4px;padding:2px 8px;font-family:var(--font-mono),monospace;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase}
.kd-td-news-text{margin:8px 0 0;font-size:14px;line-height:1.5;color:#fff}
.kd-td-news-text b{color:#f2c014}
.kd-td-steps{list-style:none;margin:16px 0 0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.kd-td-steps li{display:flex;flex-direction:column;align-items:flex-start;gap:8px;background:#0d1b33;border:1px solid #2b3a57;border-radius:8px;padding:12px}
.kd-td-num{width:26px;height:26px;border-radius:50%;background:#f2c014;color:#14161a;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono),monospace;font-weight:700;font-size:13px}
.kd-td-step-text{font-weight:700;font-size:14px}
.kd-td-btn{display:inline-block;margin-top:auto;padding:9px 14px;border-radius:5px;background:#fff;color:#123a73!important;font-weight:800;font-size:13px;text-decoration:none;white-space:nowrap}
.kd-td-btn:hover{background:#fdf3cf}
.kd-td-btn-red{background:#b3261e;color:#fff!important}
.kd-td-btn-red:hover{background:#951f19}
.kd-td-note{margin:12px 0 0;font-size:12.5px;color:rgba(255,255,255,.8)}
.kd-td-note a{color:#f2c014;font-weight:700;text-decoration:none}
.kd-td-note a:hover{text-decoration:underline}
.kd-td-track{position:absolute;left:0;right:0;bottom:0;height:12px;background:linear-gradient(#f2c014,#f2c014) 0 3px/100% 2px no-repeat,linear-gradient(#f2c014,#f2c014) 0 8px/100% 2px no-repeat,repeating-linear-gradient(90deg,#7b8494 0 3px,transparent 3px 16px)}
.kd-td-close{position:absolute;top:10px;right:10px;width:30px;height:30px;border:none;border-radius:50%;background:rgba(255,255,255,.15);color:#fff;font-size:20px;line-height:1;cursor:pointer}
.kd-td-close:hover{background:rgba(255,255,255,.28)}
@media (max-width:767px){
.kd-td{padding:16px 16px 28px}
.kd-td-title{font-size:21px;padding-right:28px}
.kd-td-steps{grid-template-columns:minmax(0,1fr)}
.kd-td-steps li{flex-direction:row;align-items:center}
.kd-td-step-text{flex:1;font-size:13.5px}
.kd-td-btn{margin-top:0}
}
`;
