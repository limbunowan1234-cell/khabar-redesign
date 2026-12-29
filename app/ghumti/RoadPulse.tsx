'use client';

// Road Pulse, merged in from the Darjeeling Pulse app: corridor traffic
// meters, a live junction board, weather, "near me", and a one-tap traffic
// report. Everything here is worked out from the same live reader reports
// as the rest of Ghumti, so a quick report also shows on the map, in the
// report list, to Ghumti AI and in the bulletins.

import Script from 'next/script';
import { useEffect, useMemo, useRef, useState } from 'react';
import s from './Ghumti.module.css';
import { GHUMTI_API, timeAgo, type GhumtiReport } from '@/lib/ghumti';
import {
  CORRIDORS, JUNCTIONS, PULSE_WINDOW_HOURS, QUICK_REASONS, TRAFFIC_LEVELS,
  corridorStatus, junctionByKey, junctionStatuses, nearestJunction, trafficMeta, type TrafficLevel,
} from '@/lib/ghumtiPulse';

declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } }
}

const WEATHER_PLACES = [
  { name: 'Darjeeling', lat: 27.041, lng: 88.2663 },
  { name: 'Kurseong', lat: 26.8804, lng: 88.2803 },
  { name: 'Mirik', lat: 26.8874, lng: 88.1826 },
  { name: 'Siliguri', lat: 26.7271, lng: 88.3953 },
];

// WMO weather codes from Open-Meteo, in words a driver needs.
function weatherWords(code: number): { emoji: string; text: string; caution?: string } {
  if (code === 45 || code === 48) return { emoji: '🌫️', text: 'Fog', caution: 'Fog: drive slowly with lights on' };
  if (code >= 95) return { emoji: '⛈️', text: 'Thunderstorm', caution: 'Storm: watch for falling rocks' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { emoji: '❄️', text: 'Snow', caution: 'Snow: roads may be icy' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { emoji: '🌧️', text: 'Rain', caution: 'Rain: landslide risk on slopes' };
  if (code === 0) return { emoji: '☀️', text: 'Clear sky' };
  if (code <= 2) return { emoji: '🌤️', text: 'Partly cloudy' };
  return { emoji: '☁️', text: 'Cloudy' };
}

interface Weather { name: string; temp: number; code: number }

interface Props {
  reports: GhumtiReport[];
  now: number | null;
  siteKey: string;
  onReported: (report: GhumtiReport) => void;
}

export default function RoadPulse({ reports, now, siteKey, onReported }: Props) {
  const [weather, setWeather] = useState<Weather[] | null>(null);
  const [near, setNear] = useState<{ key: string; km: number } | null>(null);
  const [nearNote, setNearNote] = useState('');
  const [reporting, setReporting] = useState<string | null>(null); // junction key

  // Before the clock is known (first render) nothing counts as recent.
  const statuses = useMemo(() => (now ? junctionStatuses(reports, now) : junctionStatuses([], 0)), [reports, now]);
  const corridors = useMemo(() => CORRIDORS.map((c) => corridorStatus(c, statuses)), [statuses]);

  useEffect(() => {
    const url = 'https://api.open-meteo.com/v1/forecast?current=temperature_2m,weather_code&timezone=Asia%2FKolkata'
      + '&latitude=' + WEATHER_PLACES.map((p) => p.lat).join(',')
      + '&longitude=' + WEATHER_PLACES.map((p) => p.lng).join(',');
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const list = Array.isArray(data) ? data : data ? [data] : [];
        if (list.length !== WEATHER_PLACES.length) return;
        setWeather(list.map((d, i) => ({ name: WEATHER_PLACES[i].name, temp: Math.round(d.current.temperature_2m), code: d.current.weather_code })));
      })
      .catch(() => {});
  }, []);

  function findNearMe() {
    if (!navigator.geolocation) { setNearNote('Your browser cannot share location.'); return; }
    setNearNote('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const { junction, km } = nearestJunction({ lat: p.coords.latitude, lng: p.coords.longitude });
        setNear({ key: junction.key, km });
        setNearNote(km > 25 ? 'You seem to be outside the hills. The nearest junction we track is ' + junction.name + '.' : '');
        document.getElementById('junction-' + junction.key)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      },
      () => setNearNote('Could not get your location.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  const cautions = (weather || []).map((w) => ({ w, words: weatherWords(w.code) })).filter((x) => x.words.caution);

  return (
    <section className={s.pulse} aria-labelledby="pulse-title">
      <div className={s.pulseHead}>
        <div>
          <h2 id="pulse-title" className={s.pulseTitle}>Road Pulse</h2>
          <p className={s.pulseSub}>Live traffic from people on the road in the last {PULSE_WINDOW_HOURS} hours. Tap a junction to update it.</p>
        </div>
        <button type="button" className={s.ghost} onClick={findNearMe}>📍 Near me</button>
      </div>
      {nearNote && <p className={s.pulseNote}>{nearNote}</p>}

      {weather && (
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
      )}
      {cautions.length > 0 && (
        <p className={s.pulseCaution}>{cautions.map((c) => c.w.name + ': ' + c.words.caution).join(' · ')}</p>
      )}

      <div className={s.corridors}>
        {corridors.map(({ corridor, load, worst, known }) => {
          const color = worst ? trafficMeta(worst.level!).color : '#9aa7c2';
          return (
            <div key={corridor.key} className={s.corridor}>
              <div className={s.corridorTop}>
                <span className={s.corridorName}>{corridor.name}</span>
                <span className={s.corridorLoad} style={{ color }}>{load === null ? '—' : load + '%'}</span>
              </div>
              <div className={s.meter} aria-hidden="true"><span style={{ width: (load ?? 0) + '%', background: color }} /></div>
              <p className={s.corridorText}>
                {worst
                  ? <>{trafficMeta(worst.level!).label}{worst.level === 'clear' ? '' : ' at ' + worst.junction.name} · {known} of {corridor.junctions.length} points reported</>
                  : <>No reports on this route in the last {PULSE_WINDOW_HOURS} hours</>}
              </p>
              {worst && worst.level !== 'clear' && <p className={s.corridorBypass}>{corridor.bypass}</p>}
              <p className={s.corridorRoute}>{corridor.route}</p>
            </div>
          );
        })}
      </div>

      <h3 className={s.cardTitle} style={{ marginTop: 18 }}>Junctions</h3>
      <div className={s.junctions}>
        {JUNCTIONS.map((j) => {
          const st = statuses.get(j.key)!;
          const meta = st.level ? trafficMeta(st.level) : null;
          const isNear = near?.key === j.key;
          return (
            <div key={j.key} id={'junction-' + j.key} className={isNear ? `${s.junction} ${s.junctionNear}` : s.junction} style={{ borderLeftColor: meta ? meta.color : '#c9d3e6' }}>
              <div className={s.junctionTop}>
                <span className={s.junctionName}>{j.name}</span>
                {isNear && <span className={s.nearBadge}>{near!.km < 1 ? 'You are here' : near!.km.toFixed(1) + ' km away'}</span>}
              </div>
              <p className={s.junctionState} style={{ color: meta ? meta.color : '#7b88a6' }}>
                {meta ? meta.label : 'No recent report'}
                {st.report && now ? <span className={s.junctionAgo}> · {timeAgo(st.report.createdAt, now)}{st.count > 1 ? ' · ' + st.count + ' reports' : ''}</span> : null}
              </p>
              {meta && st.level !== 'clear' && <p className={s.junctionTip}>{j.tip}</p>}
              <button type="button" className={s.junctionBtn} onClick={() => setReporting(j.key)}>Update</button>
            </div>
          );
        })}
      </div>

      {reporting && (
        <QuickReport
          key={reporting}
          junctionKey={reporting}
          siteKey={siteKey}
          onClose={() => setReporting(null)}
          onReported={(r) => { onReported(r); }}
        />
      )}
    </section>
  );
}

function QuickReport({ junctionKey, siteKey, onClose, onReported }: { junctionKey: string; siteKey: string; onClose: () => void; onReported: (r: GhumtiReport) => void }) {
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
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => { panel.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, []);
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
        const label = trafficMeta(level).label;
        onReported({
          $id: data.id || 'local-' + Date.now(), area: j.area, kind: level === 'clear' ? 'cleared' : level === 'blocked' ? 'blocked' : 'jam',
          road: j.name, description: label + ' at ' + j.name + (reason ? ' (' + reason + ')' : '') + '.' + (note.trim() ? ' ' + note.trim() : ''),
          lat: j.lat, lng: j.lng, photoKey: null, reporterName: null, createdAt: new Date().toISOString(), junction: j.key, traffic: level,
        });
        setDone(true);
      }
    } catch {
      setError('Could not reach Ghumti. Check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    <div className={s.quick} ref={panel} role="dialog" aria-label={'Update ' + j.name}>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" onReady={() => setReady(true)} />
      <div className={s.quickHead}>
        <h3 className={s.quickTitle}>Update traffic</h3>
        <button type="button" className={s.quickClose} onClick={onClose} aria-label="Close">✕</button>
      </div>
      {done ? (
        <div className={s.quickDone}>
          <p>🙏 Thanks! <b>{j.name}</b> is updated for everyone.</p>
          <button type="button" className={s.ghost} onClick={onClose}>Done</button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <label htmlFor="quick-junction" className={s.quickLabel}>Junction</label>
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
          <p className={s.pulseNote}>Shown to everyone as an unverified reader report. Need to add a photo or describe a bigger problem? Use “Report a road problem”.</p>
        </form>
      )}
    </div>
  );
}
