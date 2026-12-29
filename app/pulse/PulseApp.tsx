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

const Pulse3D = dynamic(() => import('./Pulse3D'), {
  ssr: false,
  loading: () => <div style={{ position: 'absolute', inset: 0, background: '#0d171b' }} />,
});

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
  const [lastJunction, setLastJunction] = useState('chowk-bazaar'); // what the Report button opens on
  // Pulse opens on the 3D hills view, like Darjeeling Pulse. Someone who
  // switches to the flat map gets the flat map next time too.
  const [three, setThreeState] = useState(true);
  const setThree = useCallback((on: boolean) => {
    setThreeState(on);
    try { localStorage.setItem('pulse-view', on ? '3d' : '2d'); } catch {}
  }, []);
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
    const t = setTimeout(() => {
      let saved = '';
      try { saved = localStorage.getItem('pulse-view') || ''; } catch {}
      // A linked report (#report-…) is easiest to see on the flat map.
      if (saved === '2d' || window.location.hash.startsWith('#report-')) setThreeState(false);
    }, 0);
    return () => clearTimeout(t);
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
  const updatesOpen = panel === 'traffic' || panel === 'reports' || panel === 'alerts';
  const darj = weather?.find((w) => w.area === 'darjeeling');
  const openJunction = useCallback((key: string) => { setLastJunction(key); setPanel({ junction: key }); }, []);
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
        setLastJunction(junction.key);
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
    panel === 'traffic' || panel === 'reports' || panel === 'alerts' ? 'Updates' + (area !== 'all' ? ' · ' + areaView.label : '')
    : panel === 'weather' ? 'Weather now'
    : panel && 'update' in panel ? 'Update traffic'
    : junctionKey ? junctionByKey(junctionKey)?.name || ''
    : '';

  const tab = (t: 'traffic' | 'reports' | 'alerts', label: string, n: number) => (
    <button type="button" role="tab" aria-selected={panel === t} className={panel === t ? `${s.seg} ${s.segOn}` : s.seg} onClick={() => setPanel(t)}>
      {label}{n > 0 && <b className={s.segCount}>{n}</b>}
    </button>
  );

  return (
    <div className={s.app}>
      <header className={s.bar}>
        <Link href="/" className={s.barIcon} aria-label="Khabar Darjeeling home">←</Link>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pulse/icon-192.png" alt="" className={s.barLogo} />
        <h1 className={s.barTitle}>Pulse<span className={s.srOnly}>: live road traffic and status for the Darjeeling hills</span></h1>
        <span style={{ flex: 1 }} />
        {darj && (
          <button type="button" className={s.chipDark} onClick={() => setPanel(panel === 'weather' ? null : 'weather')} aria-label="Weather now">
            {weatherWords(darj.code).emoji} {darj.temp}°C{cautions > 0 && <b className={s.chipWarn}>!</b>}
          </button>
        )}
        <button type="button" className={s.aiOpenBtn} onClick={() => setAiOpen(true)}>Ask AI</button>
      </header>

      <div className={s.body}>
        <div className={s.mapArea}>
          {three ? (
            <Pulse3D onFail={() => setThreeState(false)} statuses={statuses} foggy={(weather || []).some((w) => w.code === 45 || w.code === 48)} onJunction={openJunction} />
          ) : (
            <PulseMap
              center={view.center} zoom={view.zoom} height="100%" rounded={false}
              reports={shown} onSelect={openReport} statuses={statuses} onJunction={openJunction} base={base} me={me}
            />
          )}

          <div className={three ? `${s.tools} ${s.tools3d}` : s.tools}>
            <button type="button" className={three ? `${s.tool} ${s.toolText} ${s.toolOn}` : `${s.tool} ${s.toolText}`} onClick={() => setThree(!three)} aria-pressed={three} title={three ? 'Back to the map' : '3D hills view'} aria-label={three ? 'Back to the map' : 'Show the 3D hills view'}>
              {three ? '2D' : '3D'}
            </button>
            {!three && (
            <button type="button" className={s.tool} onClick={() => setBase((b) => (b === 'street' ? 'terrain' : 'street'))} aria-pressed={base === 'terrain'} title={base === 'street' ? 'Terrain map' : 'Street map'} aria-label={base === 'street' ? 'Show terrain map' : 'Show street map'}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5Zm-7.6 8.4L2 12.6l10 5 10-5-2.4-1.2L12 15.2l-7.6-3.8Zm0 4L2 16.6l10 5 10-5-2.4-1.2L12 19.2l-7.6-3.8Z" fill="currentColor" /></svg>
            </button>
            )}
            <button type="button" className={s.tool} onClick={() => { setThree(false); nearMe(); }} title="Near me" aria-label="Show traffic near me">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 2a1 1 0 0 1 1 1v1.06A8 8 0 0 1 19.94 11H21a1 1 0 1 1 0 2h-1.06A8 8 0 0 1 13 19.94V21a1 1 0 1 1-2 0v-1.06A8 8 0 0 1 4.06 13H3a1 1 0 1 1 0-2h1.06A8 8 0 0 1 11 4.06V3a1 1 0 0 1 1-1Zm0 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12Zm0 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" fill="currentColor" /></svg>
            </button>
          </div>

          {!three && (
          <div className={s.areas} role="tablist" aria-label="Choose an area">
            {GHUMTI_AREAS.map((a) => (
              <button key={a.key} role="tab" aria-selected={area === a.key} className={area === a.key ? `${s.seg} ${s.segOn}` : s.seg} onClick={() => pickArea(a.key)}>
                {a.key === 'all' ? 'All' : a.label}
              </button>
            ))}
          </div>
          )}

          <div className={s.legendFloat} aria-label="Map key">
            {TRAFFIC_LEVELS.map((l) => <span key={l.key}><i style={{ background: l.color }} />{l.key === 'jam' ? 'Jam' : l.label}</span>)}
          </div>

          {note && <p className={s.toast} role="status">{note}</p>}

          {panel && (
            <section className={s.sheet} aria-label={panelTitle}>
              <div className={s.sheetHead}>
                <h2 className={s.sheetTitle}>{panelTitle}</h2>
                <button type="button" className={s.sheetClose} onClick={() => setPanel(null)} aria-label="Close">✕</button>
              </div>
              {updatesOpen && (
                <div className={s.tabs3} role="tablist" aria-label="Updates">
                  {tab('traffic', 'Traffic', trouble)}
                  {tab('reports', 'Reports', shown.length)}
                  {tab('alerts', 'Alerts', verified.length)}
                </div>
              )}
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

          <div className={s.actions}>
            <button type="button" className={updatesOpen ? `${s.pill} ${s.pillOn}` : s.pill} onClick={() => setPanel(updatesOpen ? null : 'traffic')}>
              Updates <b className={s.pillCount}>{trouble + verified.length}</b>
            </button>
            <button type="button" className={`${s.pill} ${s.pillLight}`} onClick={() => setPanel({ update: lastJunction })}>
              <span aria-hidden="true">📍</span> Report Jam
            </button>
          </div>
        </div>

        <aside className={aiOpen ? `${s.aiSide} ${s.aiSideOpen}` : s.aiSide} aria-label={GHUMTI_AI_NAME}>
          <button type="button" className={s.aiSideClose} onClick={() => setAiOpen(false)} aria-label={'Close ' + GHUMTI_AI_NAME}>✕</button>
          <PulseChat side />
        </aside>
      </div>
    </div>
  );
}
