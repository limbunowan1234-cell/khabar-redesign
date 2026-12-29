'use client';

// Pieces of the Pulse map screen (merged in from the Darjeeling Pulse app):
// corridor traffic meters, weather, a junction's details, and the one-tap
// traffic report. Every status comes from the same live reader reports as
// the rest of Pulse, so a quick report also shows on the map, in the report
// list, to Pulse AI and in the bulletins.

import Link from 'next/link';
import Script from 'next/script';
import { useEffect, useRef, useState } from 'react';
import s from './Pulse.module.css';
import { GHUMTI_API, timeAgo, type GhumtiReport } from '@/lib/ghumti';
import {
  CORRIDORS, JUNCTIONS, PULSE_WINDOW_HOURS, QUICK_REASONS, TRAFFIC_LEVELS,
  corridorStatus, junctionByKey, trafficMeta, type JunctionStatus, type TrafficLevel,
} from '@/lib/ghumtiPulse';

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } }
}

// ---------------------------------------------------------------- weather

export const WEATHER_PLACES = [
  { name: 'Darjeeling', area: 'darjeeling', lat: 27.041, lng: 88.2663 },
  { name: 'Kurseong', area: 'kurseong', lat: 26.8804, lng: 88.2803 },
  { name: 'Mirik', area: 'mirik', lat: 26.8874, lng: 88.1826 },
  { name: 'Siliguri', area: 'siliguri', lat: 26.7271, lng: 88.3953 },
];

export interface Weather { name: string; area: string; temp: number; code: number }

// WMO weather codes from Open-Meteo, in words a driver needs.
export function weatherWords(code: number): { emoji: string; text: string; caution?: string } {
  if (code === 45 || code === 48) return { emoji: '🌫️', text: 'Fog', caution: 'fog, drive slowly with lights on' };
  if (code >= 95) return { emoji: '⛈️', text: 'Thunderstorm', caution: 'storm, watch for falling rocks' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { emoji: '❄️', text: 'Snow', caution: 'snow, roads may be icy' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { emoji: '🌧️', text: 'Rain', caution: 'rain, landslide risk on slopes' };
  if (code === 0) return { emoji: '☀️', text: 'Clear sky' };
  if (code <= 2) return { emoji: '🌤️', text: 'Partly cloudy' };
  return { emoji: '☁️', text: 'Cloudy' };
}

export function useWeather(): Weather[] | null {
  const [weather, setWeather] = useState<Weather[] | null>(null);
  useEffect(() => {
    const url = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&timezone=Asia%2FKolkata'
      + '&latitude=' + WEATHER_PLACES.map((p) => p.lat).join(',')
      + '&longitude=' + WEATHER_PLACES.map((p) => p.lng).join(',');
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : data ? [data] : [];
        if (list.length !== WEATHER_PLACES.length) return;
        setWeather(list.map((d, i) => ({ ...WEATHER_PLACES[i], temp: Math.round(d.current.temperature_2m), code: d.current.weather_code })));
      })
      .catch(() => {});
  }, []);
  return weather;
}

export function WeatherRow({ weather }: { weather: Weather[] }) {
  return (
    <div className={s.weatherRow} aria-label="Weather now">
      {weather.map((w) => {
        const words = weatherWords(w.code);
        return (
          <div key={w.name} className={s.weather}>
            <span aria-hidden="true">{words.emoji}</span>
            <span><b>{w.name}</b> {w.temp}°C · {words.text}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- corridors

export function CorridorList({ statuses }: { statuses: Map<string, JunctionStatus> }) {
  return (
    <div className={s.corridors}>
      {CORRIDORS.map((c) => {
        const { load, worst, known } = corridorStatus(c, statuses);
        const color = worst ? trafficMeta(worst.level!).color : '#9aa7a0';
        return (
          <div key={c.key} className={s.corridor}>
            <div className={s.corridorTop}>
              <span className={s.corridorName}>{c.name}</span>
              <span className={s.corridorLoad} style={{ color }}>{load === null ? '—' : load + '%'}</span>
            </div>
            <div className={s.meter} aria-hidden="true"><span style={{ width: (load ?? 0) + '%', background: color }} /></div>
            <p className={s.corridorText}>
              {worst
                ? <>{trafficMeta(worst.level!).label}{worst.level === 'clear' ? '' : ' at ' + worst.junction.name} · {known} of {c.junctions.length} points reported</>
                : <>No reports in the last {PULSE_WINDOW_HOURS} hours</>}
            </p>
            {worst && worst.level !== 'clear' && <p className={s.corridorBypass}>{c.bypass}</p>}
            <p className={s.corridorRoute}>{c.route}</p>
          </div>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------- junction

export function JunctionDetail({ status, now, onUpdate }: { status: JunctionStatus; now: number | null; onUpdate: () => void }) {
  const meta = status.level ? trafficMeta(status.level) : null;
  return (
    <div>
      <p className={s.junctionState} style={{ color: meta ? meta.color : '#6b7a72', fontSize: 18 }}>
        {meta ? meta.label : 'No recent report'}
        {status.report && now ? <span className={s.junctionAgo}> · {timeAgo(status.report.createdAt, now)}{status.count > 1 ? ' · ' + status.count + ' reports' : ''}</span> : null}
      </p>
      {status.report && <p className={s.desc} style={{ margin: '8px 0 0' }}>{status.report.description}</p>}
      {!status.report && <p className={s.pulseNote}>Nobody has reported this junction in the last {PULSE_WINDOW_HOURS} hours. Passing through? Tell everyone how it is.</p>}
      <p className={s.junctionTip} style={{ marginTop: 10 }}>💡 {status.junction.tip}</p>
      <button type="button" className={s.reportBtn} style={{ marginTop: 14 }} onClick={onUpdate}>Update {status.junction.name}</button>
    </div>
  );
}

// ---------------------------------------------------------------- quick report

export function QuickReport({ junctionKey, siteKey, onDone, onReported }: { junctionKey: string; siteKey: string; onDone: () => void; onReported: (r: GhumtiReport) => void }) {
  const [junction, setJunction] = useState(junctionKey);
  const [level, setLevel] = useState<TrafficLevel | ''>('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [ready, setReady] = useState(typeof window !== 'undefined' && !!window.turnstile);
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready || !box.current || !window.turnstile || widget.current || !siteKey) return;
    widget.current = window.turnstile.render(box.current, { sitekey: siteKey, theme: 'light' });
  }, [ready, siteKey]);

  const j = junctionByKey(junction)!;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!level) return setError('Choose how the traffic is.');
    const fd = new FormData();
    fd.set('junction', junction);
    fd.set('traffic', level);
    if (reason) fd.set('reason', reason);
    fd.set('description', note);
    fd.set('website', honeypot.current?.value || '');
    fd.set('cf-turnstile-response', (box.current?.querySelector('input[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value || '');
    setBusy(true);
    try {
      const res = await fetch(GHUMTI_API + '/ghumti/reports', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || 'Could not send your update. Please try again.');
        if (widget.current) window.turnstile?.reset(widget.current);
      } else {
        // Show it straight away; the next refresh brings the stored copy.
        onReported({
          $id: data.id || 'local-' + Date.now(), area: j.area, kind: level === 'clear' ? 'cleared' : level === 'blocked' ? 'blocked' : 'jam',
          road: j.name, description: trafficMeta(level).label + ' at ' + j.name + (reason ? ' (' + reason + ')' : '') + '.' + (note.trim() ? ' ' + note.trim() : ''),
          lat: j.lat, lng: j.lng, photoKey: null, reporterName: null, createdAt: new Date().toISOString(), junction: j.key, traffic: level,
        });
        setDone(true);
      }
    } catch {
      setError('Could not reach Pulse. Check your connection and try again.');
    }
    setBusy(false);
  }

  if (done) {
    return (
      <div className={s.quickDone}>
        <p>🙏 Thanks! <b>{j.name}</b> is updated for everyone.</p>
        <button type="button" className={s.ghost} onClick={onDone}>Back to the map</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} />
      <label htmlFor="quick-junction" className={s.quickLabel} style={{ marginTop: 0 }}>Junction</label>
      <select id="quick-junction" className={s.quickSelect} value={junction} onChange={(e) => setJunction(e.target.value)}>
        {JUNCTIONS.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}
      </select>

      <p className={s.quickLabel}>How is the traffic?</p>
      <div className={s.levels} role="radiogroup" aria-label="Traffic">
        {TRAFFIC_LEVELS.map((l) => (
          <button key={l.key} type="button" role="radio" aria-checked={level === l.key}
            className={level === l.key ? `${s.level} ${s.levelOn}` : s.level}
            style={level === l.key ? { background: l.color, borderColor: l.color } : { borderColor: l.color, color: l.color }}
            onClick={() => setLevel(l.key)}>{l.label}</button>
        ))}
      </div>

      <p className={s.quickLabel}>Reason (optional)</p>
      <div className={s.reasons}>
        {QUICK_REASONS.map((r) => (
          <button key={r} type="button" aria-pressed={reason === r} className={reason === r ? `${s.reason} ${s.reasonOn}` : s.reason} onClick={() => setReason(reason === r ? '' : r)}>{r}</button>
        ))}
      </div>

      <label htmlFor="quick-note" className={s.quickLabel}>Short note (optional)</label>
      <input id="quick-note" className={s.quickSelect} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Queue from Batasia to Ghoom station" />
      <input ref={honeypot} name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1 }} />

      {siteKey ? <div ref={box} className={s.quickCaptcha} /> : <p className={s.pulseNote}>Reporting is not set up on this copy of the site.</p>}
      {error && <p className={s.quickError} role="alert">{error}</p>}
      <button type="submit" className={s.reportBtn} disabled={busy || !siteKey}>{busy ? 'Sending…' : 'Publish update'}</button>
      <p className={s.pulseNote}>Shown to everyone as an unverified reader report. A landslide, a photo or a bigger problem? <Link href="/pulse/report">Send a detailed report</Link>.</p>
    </form>
  );
}
