'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import s from './Ghumti.module.css';
import {
  GHUMTI_API, GHUMTI_AREAS, GHUMTI_KINDS, GHUMTI_AI_NAME, areaLabel, kindMeta, photoUrl, timeAgo,
  type GhumtiBulletin, type GhumtiReport,
} from '@/lib/ghumti';
import { statusMeta, formatDay, type RoadEntry } from '@/lib/roadStatus';

const GhumtiMap = dynamic(() => import('./GhumtiMap'), {
  ssr: false,
  loading: () => <div style={{ height: 380, borderRadius: 12, background: '#e7e3da' }} />,
});

interface Props {
  initialReports: GhumtiReport[];
  bulletins: GhumtiBulletin[];
  verified: RoadEntry[];
}

export default function GhumtiClient({ initialReports, bulletins, verified }: Props) {
  const [area, setArea] = useState('all');
  const [reports, setReports] = useState(initialReports);
  const [selected, setSelected] = useState<string | null>(null);
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [now, setNow] = useState<number | null>(null);

  // Times are filled in after mount so server and browser HTML match.
  useEffect(() => {
    const first = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  // Fresh reports as soon as the page opens (the server copy can be a few
  // seconds old, and someone who just posted should see their report), then
  // every 2 minutes while the page is open.
  useEffect(() => {
    const load = () =>
      fetch(GHUMTI_API + '/ghumti/reports', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d) return;
          setReports(d.documents || []);
          const id = window.location.hash.startsWith('#report-') ? window.location.hash.slice(8) : '';
          if (id) setTimeout(() => { setSelected(id); document.getElementById('report-' + id)?.scrollIntoView({ block: 'center' }); }, 50);
        })
        .catch(() => {});
    const first = setTimeout(load, 0);
    const t = setInterval(load, 120_000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, []);

  const view = GHUMTI_AREAS.find((a) => a.key === area) || GHUMTI_AREAS[0];
  const shown = useMemo(() => (area === 'all' ? reports : reports.filter((r) => r.area === area)), [reports, area]);
  const shownBulletins = area === 'all' ? bulletins.filter((b) => b.reportCount > 0) : bulletins.filter((b) => b.area === area);
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: reports.length };
    for (const r of reports) c[r.area] = (c[r.area] || 0) + 1;
    return c;
  }, [reports]);

  async function flag(id: string) {
    if (flagged[id]) return;
    setFlagged((f) => ({ ...f, [id]: true }));
    await fetch(GHUMTI_API + '/ghumti/reports/' + id + '/flag', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => {});
  }

  function choose(id: string) {
    setSelected(id);
    document.getElementById('report-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <>
      <div className={s.tabs} role="tablist" aria-label="Choose an area">
        {GHUMTI_AREAS.map((a) => (
          <button key={a.key} role="tab" aria-selected={area === a.key} className={area === a.key ? `${s.tab} ${s.tabOn}` : s.tab} onClick={() => { setArea(a.key); setSelected(null); }}>
            {a.label}
            {counts[a.key] ? <span className={s.count}>{counts[a.key]}</span> : null}
          </button>
        ))}
      </div>

      <div className={s.grid}>
        <div>
          <div className={s.card}>
            <GhumtiMap center={view.center} zoom={view.zoom} reports={shown} onSelect={choose} />
            <div className={s.legend}>
              {GHUMTI_KINDS.map((k) => (
                <span key={k.key}><span className={s.dot} style={{ background: k.color }} />{k.label}</span>
              ))}
            </div>
            <p className={s.mapNote}>Pins show reader reports from the last 48 hours. Reports without a pin are listed below.</p>
          </div>

          <div className={s.card}>
            <h2 className={s.cardTitle}>
              <span>Reader reports {area !== 'all' ? '· ' + view.label : ''}</span>
              <Link href={'/ghumti/report' + (area !== 'all' ? '?area=' + area : '')} className={s.reportBtnSmall}>+ Report</Link>
            </h2>
            {shown.length === 0 ? (
              <p className={s.empty}>No reader reports {area !== 'all' ? 'from ' + view.label + ' ' : ''}in the last 48 hours.<br />Seen something on the road? Be the first to tell everyone.</p>
            ) : (
              shown.map((r) => {
                const k = kindMeta(r.kind);
                return (
                  <article key={r.$id} id={'report-' + r.$id} className={selected === r.$id ? `${s.report} ${s.reportSel}` : s.report}>
                    <div className={s.reportHead}>
                      <span className={s.kind} style={{ background: k.color }}>{k.emoji} {k.label}</span>
                      <span className={s.road}>{r.road}</span>
                    </div>
                    <p className={s.desc}>{r.description}</p>
                    {r.photoKey && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={photoUrl(r.photoKey)} alt={'Reader photo: ' + r.road} className={s.photo} loading="lazy" />
                    )}
                    <div className={s.reportMeta}>
                      <span>
                        <span className={s.unverified}>Reader report, not verified</span>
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
              })
            )}
          </div>
        </div>

        <div>
          <div className={s.aiCard}>
            <div className={s.aiHead}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ghumti/icon-192.png" alt="" className={s.aiAvatar} />
              <div>
                <p className={s.aiName}>{GHUMTI_AI_NAME} bulletin</p>
                <span className={s.aiBadge}>Written by AI from reader reports</span>
              </div>
            </div>
            {shownBulletins.length === 0 ? (
              <p className={s.empty}>{area === 'all' ? 'No reader reports in the last day, so nothing to summarise yet.' : 'No bulletin for ' + view.label + ' yet.'} {GHUMTI_AI_NAME} writes a new bulletin every 6 hours.</p>
            ) : (
              shownBulletins.map((b) => (
                <div key={b.area} className={s.bulletin}>
                  <div className={s.bulletinArea}>{areaLabel(b.area)}</div>
                  <h3 className={s.bulletinHead}>{b.headline}</h3>
                  <p className={s.bulletinBody}>{b.body}</p>
                  <p className={s.bulletinMeta}>{now ? 'Written ' + timeAgo(b.createdAt, now) : ''}{b.reportCount ? ` · from ${b.reportCount} reader report${b.reportCount === 1 ? '' : 's'}` : ''}</p>
                </div>
              ))
            )}
          </div>

          <AskGhumti />

          <div className={s.card}>
            <h2 className={s.cardTitle}><span>✔ Verified by Khabar Darjeeling</span></h2>
            {verified.length === 0 ? (
              <p className={s.empty}>No verified road alerts right now.</p>
            ) : (
              verified.map((v) => {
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
              })
            )}
          </div>
        </div>
      </div>
    </>
  );
}

function AskGhumti() {
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (q.trim().length < 3 || busy) return;
    setBusy(true); setError(''); setAnswer('');
    try {
      const res = await fetch(GHUMTI_API + '/ghumti/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question: q }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || 'Something went wrong. Please try again.');
      else setAnswer(data.answer || '');
    } catch {
      setError('Could not reach Ghumti AI. Check your connection and try again.');
    }
    setBusy(false);
  }

  return (
    <div className={s.aiCard}>
      <div className={s.aiHead}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ghumti/icon-192.png" alt="" className={s.aiAvatar} />
        <div>
          <p className={s.aiName}>Ask {GHUMTI_AI_NAME}</p>
          <span className={s.aiBadge}>Namaste! Ask me about any hill road</span>
        </div>
      </div>
      <form className={s.ask} onSubmit={ask}>
        <input className={s.askInput} value={q} onChange={(e) => setQ(e.target.value)} maxLength={300} placeholder="e.g. Is NH-10 open to Gangtok today?" aria-label="Your question about a road" />
        <button className={s.askBtn} disabled={busy || q.trim().length < 3}>{busy ? '…' : 'Ask'}</button>
      </form>
      {answer && <p className={s.answer}>{answer}</p>}
      {error && <p className={s.error}>{error}</p>}
      <p className={s.bulletinMeta}>{GHUMTI_AI_NAME} answers only from reader reports and verified entries on this page. It can be wrong; check locally before you travel.</p>
    </div>
  );
}
