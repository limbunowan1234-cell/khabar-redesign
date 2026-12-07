'use client';

// "Report a road problem" -- anyone, no login. Sends a multipart POST to the
// Worker's /ghumti/reports, which checks Cloudflare Turnstile, a hidden
// honeypot field and a per-IP daily limit, then shows the report on /ghumti
// at once as an unverified reader report.

import dynamic from 'next/dynamic';
import Link from 'next/link';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import s from '../Ghumti.module.css';
import { GHUMTI_API, GHUMTI_AREAS, GHUMTI_KINDS } from '@/lib/ghumti';

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } }
}

const GhumtiMap = dynamic(() => import('../GhumtiMap'), {
  ssr: false,
  loading: () => <div style={{ height: 300, borderRadius: 12, background: '#e7e3da' }} />,
});

const AREA_OPTIONS = GHUMTI_AREAS.filter((a) => a.key !== 'all');

export default function ReportForm({ siteKey, initialArea }: { siteKey: string; initialArea: string }) {
  const [area, setArea] = useState(AREA_OPTIONS.some((a) => a.key === initialArea) ? initialArea : '');
  const [kind, setKind] = useState('');
  const [road, setRoad] = useState('');
  const [description, setDescription] = useState('');
  const [name, setName] = useState('');
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [gpsNote, setGpsNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [doneId, setDoneId] = useState('');
  const [ready, setReady] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready || !box.current || !window.turnstile || widget.current) return;
    widget.current = window.turnstile.render(box.current, { sitekey: siteKey, theme: 'light' });
  }, [ready, siteKey]);

  const view = AREA_OPTIONS.find((a) => a.key === area) || GHUMTI_AREAS[0];

  function useMyLocation() {
    if (!navigator.geolocation) { setGpsNote('Your browser cannot share location. Tap the map instead.'); return; }
    setGpsNote('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setPin({ lat: p.coords.latitude, lng: p.coords.longitude }); setGpsNote('Pinned your current location. You can tap the map to move it.'); },
      () => setGpsNote('Could not get your location. Tap the map to drop a pin instead.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!area) return setError('Please choose an area.');
    if (!kind) return setError('Please choose what kind of problem it is.');
    if (road.trim().length < 3) return setError('Please name the road or place.');
    if (description.trim().length < 10) return setError('Please describe what you saw (at least 10 characters).');
    const fd = new FormData();
    fd.set('area', area);
    fd.set('kind', kind);
    fd.set('road', road);
    fd.set('description', description);
    fd.set('name', name);
    fd.set('website', honeypot.current?.value || '');
    if (pin) { fd.set('lat', String(pin.lat)); fd.set('lng', String(pin.lng)); }
    if (photo) fd.set('photo', photo);
    const token = (box.current?.querySelector('input[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value || '';
    fd.set('cf-turnstile-response', token);
    setBusy(true);
    try {
      const res = await fetch(GHUMTI_API + '/ghumti/reports', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not send your report. Please try again.');
        if (widget.current) window.turnstile?.reset(widget.current);
      } else {
        setDoneId(data.id || 'ok');
      }
    } catch {
      setError('Could not reach Ghumti. Check your connection and try again.');
    }
    setBusy(false);
  }

  if (doneId) {
    return (
      <div className={`${s.card} ${s.done}`}>
        <div style={{ fontSize: 44 }}>🙏</div>
        <p className={s.doneTitle}>Thank you! Your report is live on Ghumti.</p>
        <p style={{ color: '#4b5563', margin: '0 0 18px' }}>It is shown as an unverified reader report for 48 hours, and Ghumti AI will include it in the next bulletin.</p>
        <div className={s.row} style={{ justifyContent: 'center' }}>
          <Link href={'/ghumti' + (doneId !== 'ok' ? '#report-' + doneId : '')} className={s.reportBtn}>See it on the map</Link>
          {/* A full reload gives the new report a fresh security check. */}
          <a href={'/ghumti/report' + (area ? '?area=' + area : '')} className={s.ghost} style={{ textDecoration: 'none' }}>Report something else</a>
        </div>
      </div>
    );
  }

  if (!siteKey) {
    return <div className={s.card}><p className={s.empty}>Reporting is not available right now. Please try again later.</p></div>;
  }

  return (
    <form className={`${s.card} ${s.form}`} onSubmit={submit} noValidate>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} />

      <div>
        <label className={s.label} htmlFor="g-area">Area</label>
        <select id="g-area" className={s.select} value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">Choose an area…</option>
          {AREA_OPTIONS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}
        </select>
      </div>

      <div>
        <span className={s.label}>What is happening?</span>
        <div className={s.kinds}>
          {GHUMTI_KINDS.map((k) => (
            <button type="button" key={k.key} className={kind === k.key ? `${s.kindOpt} ${s.kindOptOn}` : s.kindOpt} onClick={() => setKind(k.key)} aria-pressed={kind === k.key}>
              {k.emoji} {k.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className={s.label} htmlFor="g-road">Road or place</label>
        <input id="g-road" className={s.input} value={road} onChange={(e) => setRoad(e.target.value)} maxLength={160} placeholder="e.g. NH-10 near Teesta Bazaar, Hill Cart Road at Sonada" />
      </div>

      <div>
        <label className={s.label} htmlFor="g-desc">What did you see? <span className={s.hint}>(when, how bad, is any lane open, how long is the queue)</span></label>
        <textarea id="g-desc" className={s.textarea} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={800} placeholder="e.g. Small landslide at 10 am, one lane open, police managing traffic. Expect 30 min wait." />
      </div>

      <div>
        <span className={s.label}>Where exactly? <span className={s.hint}>(optional: tap the map to drop a pin)</span></span>
        <GhumtiMap center={pin ? [pin.lat, pin.lng] : view.center} zoom={pin ? 14 : view.zoom} pick={pin} onPick={(lat, lng) => setPin({ lat, lng })} height={300} />
        <div className={s.row} style={{ marginTop: 8 }}>
          <button type="button" className={s.ghost} onClick={useMyLocation}>📍 Use my location</button>
          {pin && <button type="button" className={s.ghost} onClick={() => setPin(null)}>Remove pin</button>}
          {gpsNote && <span className={s.hint} style={{ fontSize: 12 }}>{gpsNote}</span>}
        </div>
      </div>

      <div>
        <label className={s.label} htmlFor="g-photo">Photo <span className={s.hint}>(optional, up to 8 MB. Please avoid people&apos;s faces and number plates.)</span></label>
        <input id="g-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] || null)} />
      </div>

      <div>
        <label className={s.label} htmlFor="g-name">Your name <span className={s.hint}>(optional, shown with your report)</span></label>
        <input id="g-name" className={s.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="Leave empty to post anonymously" />
      </div>

      <div className={s.honeypot} aria-hidden="true">
        <label>Website<input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      <div ref={box} />

      {error && <p className={s.error} role="alert">{error}</p>}

      <button className={s.submit} disabled={busy}>{busy ? 'Sending…' : 'Post my road report'}</button>
      <p className={s.bulletinMeta}>Your report appears on Ghumti straight away, marked as an unverified reader report, and is removed after 48 hours. Please report only what you have seen yourself. False or abusive reports are removed.</p>
    </form>
  );
}
