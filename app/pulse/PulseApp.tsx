'use client';

// The Pulse screen: a full-screen live map with a few options to tap, and
// Pulse AI in a side panel (a pull-up sheet on phones). Everything comes from
// the same reader reports, bulletins and verified entries as before.

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import s from './Pulse.module.css';
import PulseChat from './PulseChat';
import { CorridorList, JunctionDetail, QuickReport, WeatherRow, useWeather, weatherWords } from './PulseParts';
import {
  GHUMTI_API, GHUMTI_AREAS, GHUMTI_AI_NAME, areaLabel, kindMeta, photoUrl, timeAgo,
  type GhumtiBulletin, type GhumtiReport,
} from '@/lib/ghumti';
import { PULSE_WINDOW_HOURS, TRAFFIC_LEVELS, junctionByKey, junctionStatuses, nearestJunction } from '@/lib/ghumtiPulse';
import { statusMeta, formatDay, type RoadEntry } from '@/lib/roadStatus';
import type { BaseMap } from './PulseMap';

const PulseMap = dynamic(() => import('./PulseMap'), {
  ssr: false,
  loading: () => <div style={{ height: '100%', background: '#e8eee4' }} />,
});

interface Props {
  initialReports: GhumtiReport[];
  bulletins: GhumtiBulletin[];
  verified: RoadEntry[];
  siteKey: string;
}

type Panel = null | 'traffic' | 'reports' | 'alerts' | 'weather' | { junction: string } | { update: string };

export default function PulseApp({ initialReports, bulletins, verified, siteKey }: Props) {
  const [area, setArea] = useState('all');
  const [reports, setReports] = useState(initialReports);
  const [selected, setSelected] = useState<string | null>(null);
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState<number | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [base, setBase] = useState<BaseMap>('street');
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [focus, setFocus] = useState<{ center: [number, number]; zoom: number } | null>(null);
  const [note, setNote] = useState('');
  const [aiOpen, setAiOpen] = useState(false); // phones only; the side panel is always open on wide screens
  const weather = useWeather();

  // Times are filled in after mount so server and browser HTML match.
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  // Fresh reports as soon as the page opens, then every 2 minutes.
  useEffect(() => {
    const load = () =>
      fetch(GHUMTI_API + '/ghumti/reports', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setReports(d.documents || []);
          const id = window.location.hash.startsWith('#report-') ? window.location.hash.slice(8) : '';
          if (id) { setSelected(id); setPanel('reports'); setTimeout(() => document.getElementById('report-' + id)?.scrollIntoView({ block: 'center' }), 80); }
        })
        .catch(() => {});
    const first = setTimeout(load, 0);
    const t = setInterval(() => { if (!document.hidden) load(); }, 120_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setPanel(null); setAiOpen(false); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!note || note === 'Finding you…') return;
    const t = setTimeout(() => setNote(''), 6000);
    return () => clearTimeout(t);
  }, [note]);

  const areaView = GHUMTI_AREAS.find((a) => a.key === area) || GHUMTI_AREAS[0];
  // "All" opens on the hill roads Pulse tracks (Siliguri to Darjeeling and
  // Mirik); Kalimpong and Sikkim are a tap away.
  const view = focus || (area === 'all' ? { center: [26.9, 88.3] as [number, number], zoom: 11 } : { center: areaView.center, zoom: areaView.zoom });
  const shown = useMemo(() => (area === 'all' ? reports : reports.filter((r) => r.area === area)), [reports, area]);
  // Before the clock is known (first render) nothing counts as recent.
  const statuses = useMemo(() => junctionStatuses(now ? reports : [], now ?? 0), [reports, now]);
  const shownBulletins = area === 'all' ? bulletins.filter((b) => b.reportCount > 0) : bulletins.filter((b) => b.area === area);
  const trouble = [...statuses.values()].filter((x) => x.level && x.level !== 'clear').length;
  const cautions = (weather || []).filter((w) => weatherWords(w.code).caution).length;

  const pickArea = (key: string) => { setArea(key); setFocus(null); };
  const toggle = (p: 'traffic' | 'reports' | 'alerts' | 'weather') => setPanel((cur) => (cur === p ? null : p));
  const openJunction = useCallback((key: string) => setPanel({ junction: key }), []);
  const openReport = useCallback((id: string) => {
    setSelected(id);
    setPanel('reports');
    setTimeout(() => document.getElementById('report-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
  }, []);

  function nearMe() {
    if (!navigator.geolocation) { setNote('Your browser cannot share location.'); return; }
    setNote('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const here = { lat: p.coords.latitude, lng: p.coords.longitude };
        const { junction, km } = nearestJunction(here);
        setMe(here);
        setNote(km > 25 ? 'You seem to be outside the hills. Nearest junction: ' + junction.name + '.' : '');
        setFocus({ center: km > 25 ? [junction.lat, junction.lng] : [here.lat, here.lng], zoom: 15 });
        setPanel({ junction: junction.key });
      },
      () => setNote('Could not get your location.'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function flag(id: string) {
    if (flagged[id]) return;
    setFlagged((f) => ({ ...f, [id]: true }));
    await fetch(GHUMTI_API + '/ghumti/reports/' + id + '/flag', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  }

  const junctionKey = panel && typeof panel === 'object' ? ('junction' in panel ? panel.junction : panel.update) : null;
  const panelTitle =
    panel === 'traffic' ? 'Traffic on main routes'
    : panel === 'reports' ? 'Reader reports' + (area !== 'all' ? ' · ' + areaView.label : '')
    : panel === 'alerts' ? 'Alerts'
    : panel === 'weather' ? 'Weather now'
    : panel && 'update' in panel ? 'Update traffic'
    : junctionKey ? junctionByKey(junctionKey)?.name || ''
    : '';

  const opt = (on: boolean) => (on ? `${s.opt} ${s.optOn}` : s.opt);

  return (
    <div className={s.app}>
      <div className={s.mapArea}>
        <PulseMap
          center={view.center} zoom={view.zoom} height="100%" rounded={false}
          reports={shown} onSelect={openReport} statuses={statuses} onJunction={openJunction} base={base} me={me}
        />

        <header className={s.bar}>
          <Link href="/" className={s.barHome} aria-label="Khabar Darjeeling home">←</Link>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pulse/icon-192.png" alt="" className={s.barLogo} />
          <h1 className={s.barTitle}>Pulse<span className={s.srOnly}>: live road traffic and status for the Darjeeling hills</span></h1>
          <div className={s.areas} role="tablist" aria-label="Choose an area">
            {GHUMTI_AREAS.map((a) => (
              <button key={a.key} role="tab" aria-selected={area === a.key} className={area === a.key ? `${s.area} ${s.areaOn}` : s.area} onClick={() => pickArea(a.key)}>
                {a.key === 'all' ? 'All' : a.label}
              </button>
            ))}
          </div>
        </header>

        <div className={s.legendFloat} aria-label="Map key">
          {TRAFFIC_LEVELS.map((l) => <span key={l.key}><i style={{ background: l.color }} />{l.label}</span>)}
          <span><i className={s.legendNone} />No report</span>
        </div>

        {note && <p className={s.toast} role="status">{note}</p>}

        {panel && (
          <section className={s.sheet} aria-label={panelTitle}>
            <div className={s.sheetHead}>
              <h2 className={s.sheetTitle}>{panelTitle}</h2>
              <button type="button" className={s.sheetClose} onClick={() => setPanel(null)} aria-label="Close">✕</button>
            </div>
            <div className={s.sheetBody}>
              {panel === 'traffic' && (
                <>
                  <p className={s.pulseNote} style={{ marginTop: 0 }}>From people on the road in the last {PULSE_WINDOW_HOURS} hours. Tap a dot on the map to see or update a junction.</p>
                  <CorridorList statuses={statuses} />
                </>
              )}

              {panel === 'weather' && (weather ? (
                <>
                  <WeatherRow weather={weather} />
                  {weather.filter((w) => weatherWords(w.code).caution).map((w) => (
                    <p key={w.name} className={s.pulseCaution}>{w.name}: {weatherWords(w.code).caution}</p>
                  ))}
                  <p className={s.pulseNote}>Weather from Open-Meteo.</p>
                </>
              ) : <p className={s.empty}>Loading weather…</p>)}

              {junctionKey && panel && typeof panel === 'object' && 'junction' in panel && (
                <JunctionDetail status={statuses.get(junctionKey)!} now={now} onUpdate={() => setPanel({ update: junctionKey })} />
              )}
              {junctionKey && panel && typeof panel === 'object' && 'update' in panel && (
                <QuickReport key={junctionKey} junctionKey={junctionKey} siteKey={siteKey} onDone={() => setPanel(null)} onReported={(r) => setReports((prev) => [r, ...prev])} />
              )}

              {panel === 'reports' && (shown.length === 0 ? (
                <p className={s.empty}>No reader reports {area !== 'all' ? 'from ' + areaView.label + ' ' : ''}in the last 48 hours.</p>
              ) : shown.map((r) => {
                const k = kindMeta(r.kind);
                // A quick traffic report shows its own level ("Slow"), not the kind it is stored as.
                const t = r.traffic && TRAFFIC_LEVELS.find((l) => l.key === r.traffic);
                const badge = t ? { color: t.color, text: '🚦 ' + t.label } : { color: k.color, text: k.emoji + ' ' + k.label };
                return (
                  <article key={r.$id} id={'report-' + r.$id} className={selected === r.$id ? `${s.report} ${s.reportSel}` : s.report}>
                    <div className={s.reportHead}>
                      <span className={s.kind} style={{ background: badge.color }}>{badge.text}</span>
                      <span className={s.road}>{r.road}</span>
                    </div>
                    <p className={s.desc}>{r.description}</p>
                    {r.photoKey && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoUrl(r.photoKey)} alt={'Reader photo: ' + r.road} className={s.photo} loading="lazy" />
                    )}
                    <div className={s.reportMeta}>
                      <span>
                        <span className={s.unverified}>Not verified</span>
                        {' · '}{areaLabel(r.area)}
                        {now ? ' · ' + timeAgo(r.createdAt, now) : ''}
                        {r.reporterName ? ' · by ' + r.reporterName : ''}
                      </span>
                      <button className={s.flag} onClick={() => flag(r.$id)} disabled={!!flagged[r.$id]}>
                        {flagged[r.$id] ? 'Thanks, flagged' : 'Wrong or spam?'}
                      </button>
                    </div>
                  </article>
                );
              }))}

              {panel === 'alerts' && (
                <>
                  <h3 className={s.cardTitle}>✔ Verified by Khabar Darjeeling</h3>
                  {verified.length === 0 ? <p className={s.empty}>No verified road alerts right now.</p> : verified.map((v) => {
                    const m = statusMeta(v.status);
                    return (
                      <div key={v.$id} className={s.verified} style={{ borderLeftColor: m.color }}>
                        <span className={s.pill} style={{ background: m.bg, color: m.color }}>{m.label}</span>
                        <span className={s.verifiedName}>{v.name}</span>
                        <p className={s.verifiedSummary}>{v.summary}</p>
                        {v.diversion && <p className={s.verifiedSummary}><b>Diversion:</b> {v.diversion}</p>}
                        {v.nextDate && <p className={s.verifiedSummary}><b>Next:</b> {v.nextDate}</p>}
                        <p className={s.bulletinMeta}>
                          Updated {formatDay(v.updatedAt)}{v.source ? ' · ' + v.source : ''}
                          {v.linkUrl && (<> · <a href={v.linkUrl} style={{ color: '#c41e3a', fontWeight: 700 }}>Full details</a></>)}
                        </p>
                      </div>
                    );
                  })}
                  <h3 className={s.cardTitle} style={{ marginTop: 18 }}>{GHUMTI_AI_NAME} bulletin</h3>
                  {shownBulletins.length === 0 ? (
                    <p className={s.empty}>{area === 'all' ? 'No reader reports in the last day, so nothing to summarise yet.' : 'No bulletin for ' + areaView.label + ' yet.'} A new bulletin is written every 6 hours.</p>
                  ) : shownBulletins.map((b) => (
                    <div key={b.area} className={s.bulletin}>
                      <div className={s.bulletinArea}>{areaLabel(b.area)}</div>
                      <h4 className={s.bulletinHead}>{b.headline}</h4>
                      <p className={s.bulletinBody}>{b.body}</p>
                      <p className={s.bulletinMeta}>{now ? 'Written ' + timeAgo(b.createdAt, now) : ''}{b.reportCount ? ` · from ${b.reportCount} reader report${b.reportCount === 1 ? '' : 's'}` : ''} · written by AI</p>
                    </div>
                  ))}
                  <p className={s.pulseNote}>Hill roads change within hours and reader reports are not verified. Check with local traffic police before you set out. Emergency: 112.</p>
                </>
              )}
            </div>
          </section>
        )}

        <nav className={s.dock} aria-label="Pulse options">
          <button type="button" className={opt(panel === 'traffic')} onClick={() => toggle('traffic')}>
            <span aria-hidden="true">🚦</span>Traffic{trouble > 0 && <b className={s.optBadge}>{trouble}</b>}
          </button>
          <button type="button" className={opt(panel === 'reports')} onClick={() => toggle('reports')}>
            <span aria-hidden="true">📋</span>Reports{shown.length > 0 && <b className={s.optBadge}>{shown.length}</b>}
          </button>
          <button type="button" className={opt(panel === 'alerts')} onClick={() => toggle('alerts')}>
            <span aria-hidden="true">⚠️</span>Alerts{verified.length > 0 && <b className={s.optBadge}>{verified.length}</b>}
          </button>
          <button type="button" className={opt(panel === 'weather')} onClick={() => toggle('weather')}>
            <span aria-hidden="true">🌤️</span>Weather{cautions > 0 && <b className={s.optBadge}>!</b>}
          </button>
          <button type="button" className={s.opt} onClick={nearMe}><span aria-hidden="true">📍</span>Near me</button>
          <button type="button" className={s.opt} onClick={() => setBase((b) => (b === 'street' ? 'terrain' : 'street'))} aria-pressed={base === 'terrain'}>
            <span aria-hidden="true">{base === 'street' ? '⛰️' : '🗺️'}</span>{base === 'street' ? 'Terrain' : 'Street'}
          </button>
          <Link href={'/pulse/report' + (area !== 'all' ? '?area=' + area : '')} className={`${s.opt} ${s.optReport}`}>
            <span aria-hidden="true">＋</span>Report
          </Link>
        </nav>

        <button type="button" className={s.aiFab} onClick={() => setAiOpen(true)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/pulse/icon-192.png" alt="" />Ask {GHUMTI_AI_NAME}
        </button>
      </div>

      <aside className={aiOpen ? `${s.aiSide} ${s.aiSideOpen}` : s.aiSide} aria-label={GHUMTI_AI_NAME}>
        <button type="button" className={s.aiSideClose} onClick={() => setAiOpen(false)} aria-label={'Close ' + GHUMTI_AI_NAME}>✕</button>
        <PulseChat side />
      </aside>
    </div>
  );
}
