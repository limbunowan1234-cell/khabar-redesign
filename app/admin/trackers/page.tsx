'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { getCurrentUser, getWorkerAuthToken } from '@/lib/appwrite';
import { TRACKER_API, dayText, fmtDay, ORIGIN_LABEL, type Tracker, type TrackerUpdate } from '@/lib/trackers';
import s from '../reunion/Reunion.module.css';

// Newsroom page for news trackers (cloudflare/src/routes/trackers.ts).
// Admins create, edit, end and auto-run trackers; reporters add and fix
// timeline entries. The Worker enforces the same rules.

const ADMIN_EMAIL = 'nowanad@gmail.com';
type Views = { lifetime: number; today: number; daily: { day: string; views: number }[] };
type Full = Tracker & { views?: Views | null; updates: (TrackerUpdate & { createdByName?: string | null })[] };

// Reader views of /track/<slug>: lifetime, today, and the last 14 days.
function ViewStats({ v }: { v: Views }) {
  const max = Math.max(1, ...v.daily.map((d) => d.views));
  const n = (x: number) => x.toLocaleString('en-IN');
  const label = (day: string) => new Date(day + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'flex-end', marginTop: 14, padding: '12px 14px', border: '1px solid rgba(127,127,127,.25)', borderRadius: 12 }}>
      <div><div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1 }}>{n(v.lifetime)}</div><div className={s.small}>lifetime views</div></div>
      <div><div style={{ fontSize: 26, fontWeight: 800, lineHeight: 1 }}>{n(v.today)}</div><div className={s.small}>today</div></div>
      <div style={{ flex: '1 1 220px', minWidth: 0 }}>
        <div role="img" aria-label={'Daily views, last 14 days: ' + v.daily.map((d) => `${label(d.day)} ${d.views}`).join(', ')}
          style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 48 }}>
          {v.daily.map((d, i) => (
            <div key={d.day} title={`${label(d.day)}: ${n(d.views)} views`}
              style={{ flex: 1, minWidth: 4, height: `${Math.max(d.views ? 8 : 3, (d.views / max) * 100)}%`, borderRadius: 3,
                background: i === v.daily.length - 1 ? '#D62828' : d.views ? 'rgba(214,40,40,.45)' : 'rgba(127,127,127,.25)' }} />
          ))}
        </div>
        <div className={s.small} style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
          <span>{label(v.daily[0].day)}</span><span>daily views · last 14 days</span><span>today</span>
        </div>
      </div>
    </div>
  );
}

async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = await getWorkerAuthToken();
  const res = await fetch(TRACKER_API + '/trackers' + path, {
    method,
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export default function TrackersAdmin() {
  const [gate, setGate] = useState<'loading' | 'out' | 'denied' | 'ok'>('loading');
  const [list, setList] = useState<Full[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try { const r = await api<{ trackers: Full[]; canEditTrackers: boolean }>('/admin/all'); setList(r.trackers); setCanEdit(r.canEditTrackers); setError(''); }
    catch (e: any) { setError(e.message); }
  }, []);

  useEffect(() => {
    (async () => {
      const u: any = await getCurrentUser();
      if (!u) return setGate('out');
      const labels: string[] = u.labels || [];
      if (!(u.email?.toLowerCase() === ADMIN_EMAIL || labels.includes('admin') || labels.includes('reporter'))) return setGate('denied');
      setGate('ok'); load();
    })();
  }, [load]);

  const flash = (m: string) => { setMsg(m); setError(''); };
  const fail = (e: any) => { setError(e.message); setMsg(''); };

  return (
    <div className={s.shell}>
      <header className={s.top}>
        <div className={s.topIn}>
          <Link href="/admin/trackers" className={s.brand}><img src="/assets/logo.png" alt="" /><span><small>Newsroom</small><b>News Trackers</b></span></Link>
          <nav className={s.topLinks} aria-label="Admin"><Link href="/admin">Admin panel</Link><Link href="/">Site</Link></nav>
        </div>
      </header>
      {gate === 'loading' && <p className={s.gate}>Loading…</p>}
      {gate === 'out' && <div className={s.gate}><h1 className={s.h1}>Please log in</h1><p><Link className={`${s.btn} ${s.btnRed}`} href="/auth">Log in</Link></p></div>}
      {gate === 'denied' && <div className={s.gate}><h1 className={s.h1}>No access</h1><p className={s.sub}>News trackers are for reporters and admins.</p></div>}
      {gate === 'ok' && (
        <main className={s.wrap}>
          <div className={s.headRow}>
            <div>
              <h1 className={s.h1}>News trackers</h1>
              <p className={s.sub}>Follow a running story day by day. Live trackers show on the home page, on their own page, and on every article that mentions them.</p>
            </div>
            {canEdit && <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => setCreating(!creating)}>{creating ? 'Close' : '+ New tracker'}</button>}
          </div>
          {error && <p className={s.error}>{error}</p>}
          {msg && <p className={s.notice} role="status" style={{ marginTop: 10 }}>{msg}</p>}
          {creating && canEdit && <TrackerForm onDone={async (m) => { setCreating(false); flash(m); await load(); }} onError={fail} />}
          {list.length === 0 && !creating && <p className={s.sub} style={{ marginTop: 20 }}>No trackers yet.</p>}
          {list.map((t) => <TrackerCard key={t.id} t={t} canEdit={canEdit} reload={load} flash={flash} fail={fail} />)}
        </main>
      )}
    </div>
  );
}

function TrackerCard({ t, canEdit, reload, flash, fail }: { t: Full; canEdit: boolean; reload: () => Promise<void>; flash: (m: string) => void; fail: (e: any) => void }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editEntry, setEditEntry] = useState<string | null>(null);
  const [busy, setBusy] = useState('');

  const run = async () => {
    setBusy('run');
    try { const r = await api<{ articles: number; news: number; error?: string }>(`/admin/${t.id}/run`, 'POST'); flash(`Auto-update ran: ${r.articles} new article${r.articles === 1 ? '' : 's'}, ${r.news} outside report${r.news === 1 ? '' : 's'} added.${r.error ? ' News search problem: ' + r.error : ''}`); await reload(); }
    catch (e) { fail(e); }
    setBusy('');
  };
  const setStatus = async (status: 'live' | 'ended') => {
    setBusy('status');
    try { await api(`/admin/${t.id}`, 'PATCH', status === 'ended' ? { status, endedOn: today() } : { status, endedOn: null }); flash(status === 'ended' ? 'Tracker ended. It leaves the home page and the auto-update stops.' : 'Tracker is live again.'); await reload(); }
    catch (e) { fail(e); }
    setBusy('');
  };
  const remove = async (u: TrackerUpdate) => {
    if (!confirm('Remove this entry from the timeline?' + (u.origin !== 'staff' ? ' The auto-update will not add it again.' : ''))) return;
    try { await api(`/admin/updates/${u.id}`, 'DELETE'); flash('Entry removed.'); await reload(); } catch (e) { fail(e); }
  };

  return (
    <section className={s.panel} style={{ marginTop: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 6 }}>
            <span className={`${s.pill} ${t.status === 'live' ? s.t_good : s.t_off}`}>{t.status === 'live' ? 'Live' : 'Ended'}</span>
            {t.showOnHome && t.status === 'live' && <span className={`${s.pill} ${s.t_public}`}>On home page</span>}
            <span className={`${s.pill} ${t.autoUpdate ? s.t_lead : s.t_off}`}>{t.autoUpdate ? 'AI auto-update on' : 'Auto-update off'}</span>
          </div>
          <h2 style={{ margin: 0, fontSize: 19 }}><a href={'/track/' + t.slug} target="_blank" rel="noopener noreferrer">{t.title}</a></h2>
          <p className={s.small} style={{ margin: '4px 0 0' }}>
            {[dayText(t) ? dayText(t) + (t.dayAsOf ? ` (as of ${fmtDay(t.dayAsOf)})` : '') : null, t.startedOn ? 'began ' + fmtDay(t.startedOn, true) : null, t.lastAutoRun ? 'last auto-run ' + new Date(t.lastAutoRun.replace(' ', 'T') + 'Z').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => setAdding(!adding)}>{adding ? 'Close' : '+ Add update'}</button>
          {canEdit && t.autoUpdate && t.status === 'live' && <button type="button" className={s.btn} disabled={!!busy} onClick={run}>{busy === 'run' ? 'Running…' : 'Run auto-update now'}</button>}
          {canEdit && <button type="button" className={s.btn} onClick={() => setEditing(!editing)}>{editing ? 'Close' : 'Edit tracker'}</button>}
          {canEdit && (t.status === 'live'
            ? <button type="button" className={s.btn} disabled={!!busy} onClick={() => confirm('End this tracker? It leaves the home page and stops auto-updating.') && setStatus('ended')}>End tracker</button>
            : <button type="button" className={s.btn} disabled={!!busy} onClick={() => setStatus('live')}>Reopen</button>)}
        </div>
      </div>

      {t.views && <ViewStats v={t.views} />}

      {editing && canEdit && <TrackerForm t={t} onDone={async (m) => { setEditing(false); flash(m); await reload(); }} onError={fail} />}
      {adding && <EntryForm trackerId={t.id} onDone={async (m) => { setAdding(false); flash(m); await reload(); }} onError={fail} />}

      <ol style={{ listStyle: 'none', margin: '16px 0 0', padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {t.updates.map((u) => (
          <li key={u.id} style={{ border: '1px solid var(--line)', borderRadius: 10, padding: '10px 12px' }}>
            {editEntry === u.id ? (
              <EntryForm trackerId={t.id} entry={u} onDone={async (m) => { setEditEntry(null); flash(m); await reload(); }} onError={fail} onCancel={() => setEditEntry(null)} />
            ) : (
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', justifyContent: 'space-between', flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0, flex: '1 1 320px' }}>
                  <div className={s.small}>{fmtDay(u.happenedOn, true)}{u.day ? ` · Day ${u.day}` : ''} · {ORIGIN_LABEL[u.origin] || u.origin}{u.sources ? ' · ' + u.sources : ''}</div>
                  <div style={{ fontWeight: 700, marginTop: 3 }}>{u.sourceUrl ? <a href={u.sourceUrl} target="_blank" rel="noopener noreferrer">{u.headline}</a> : u.headline}</div>
                  {u.body && <div className={s.small} style={{ marginTop: 3 }}>{u.body}</div>}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  {u.origin !== 'auto_news' && <button type="button" className={s.btn} onClick={() => setEditEntry(u.id)}>Edit</button>}
                  {canEdit && <button type="button" className={s.btn} onClick={() => remove(u)}>Remove</button>}
                </div>
              </div>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function TrackerForm({ t, onDone, onError }: { t?: Full; onDone: (m: string) => void; onError: (e: any) => void }) {
  const [f, setF] = useState({
    title: t?.title || '', slug: t?.slug || '', summary: t?.summary || '', startedOn: t?.startedOn || '', counterLabel: t?.counterLabel || '',
    matchTerms: (t?.matchTerms || []).join(', '), newsQuery: t?.newsQuery || '', showOnHome: t ? t.showOnHome : true, autoUpdate: t ? t.autoUpdate : true,
  });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    const body = { ...f, startedOn: f.startedOn || null, matchTerms: f.matchTerms.split(',').map((x) => x.trim()).filter(Boolean) };
    try {
      if (t) { const { slug: _slug, ...rest } = body; await api(`/admin/${t.id}`, 'PATCH', rest); onDone('Tracker saved.'); }
      else { await api('/admin', 'POST', body); onDone('Tracker created.'); }
    } catch (e) { onError(e); }
    setBusy(false);
  };
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  return (
    <div className={s.form} style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
      <label className={s.field}><span>Title *</span><input className={s.input} value={f.title} onChange={set('title')} maxLength={200} /></label>
      {!t && <label className={s.field}><span>Web address *</span><input className={s.input} value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="e.g. gta-election-2027" /><small>khabardarjeeling.in/track/{f.slug || '…'}</small></label>}
      <label className={s.field}><span>Summary</span><textarea className={s.textarea} rows={3} value={f.summary} onChange={set('summary')} maxLength={1500} /><small>Two or three neutral sentences: what is happening and why it matters.</small></label>
      <div className={s.formRow}>
        <label className={s.field}><span>Started on</span><input className={s.input} type="date" value={f.startedOn} onChange={set('startedOn')} /><small>Leave empty for no day counter.</small></label>
        <label className={s.field}><span>Counter wording</span><input className={s.input} value={f.counterLabel} onChange={set('counterLabel')} placeholder="of the hunger strike" /><small>Shown as “Day 6 of the hunger strike”.</small></label>
      </div>
      <label className={s.field}><span>Names and phrases to match</span><input className={s.input} value={f.matchTerms} onChange={set('matchTerms')} placeholder="Bikram Adi Rai, Bikramaditya Rai" /><small>Comma-separated. Any article containing one is linked to this tracker. Include every spelling.</small></label>
      <label className={s.field}><span>News search for the AI</span><input className={s.input} value={f.newsQuery} onChange={set('newsQuery')} placeholder='"Bikram Adi Rai" OR Gorkhaland' /><small>Google News search the auto-update reads. The AI only keeps headlines about this story.</small></label>
      <label className={s.check}><input type="checkbox" checked={f.showOnHome} onChange={set('showOnHome')} /> <span>Show on the home page while live</span></label>
      <label className={s.check}><input type="checkbox" checked={f.autoUpdate} onChange={set('autoUpdate')} /> <span>Let the AI auto-update this tracker every 3 hours</span></label>
      <div><button type="button" className={`${s.btn} ${s.btnRed}`} disabled={busy || !f.title.trim() || (!t && !f.slug)} onClick={save}>{busy ? 'Saving…' : t ? 'Save tracker' : 'Create tracker'}</button></div>
    </div>
  );
}

function EntryForm({ trackerId, entry, onDone, onError, onCancel }: { trackerId: string; entry?: TrackerUpdate; onDone: (m: string) => void; onError: (e: any) => void; onCancel?: () => void }) {
  const [f, setF] = useState({ happenedOn: entry?.happenedOn || today(), headline: entry?.headline || '', body: entry?.body || '', sources: entry?.sources || '', article: entry?.articleSlug || '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      if (entry) { await api(`/admin/updates/${entry.id}`, 'PATCH', f); onDone('Entry saved.'); }
      else { await api(`/admin/${trackerId}/updates`, 'POST', f); onDone('Update added to the timeline.'); }
    } catch (e) { onError(e); }
    setBusy(false);
  };
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
  return (
    <div className={s.form} style={{ marginTop: entry ? 0 : 16, paddingTop: entry ? 0 : 16, borderTop: entry ? 0 : '1px solid var(--line)' }}>
      <div className={s.formRow}>
        <label className={s.field}><span>Date it happened *</span><input className={s.input} type="date" value={f.happenedOn} onChange={set('happenedOn')} /></label>
        <label className={s.field}><span>Sources</span><input className={s.input} value={f.sources} onChange={set('sources')} placeholder="Our reporter; Sikkim Express" maxLength={300} /></label>
      </div>
      <label className={s.field}><span>What happened *</span><input className={s.input} value={f.headline} onChange={set('headline')} maxLength={240} placeholder="One clear line" /></label>
      <label className={s.field}><span>Details</span><textarea className={s.textarea} rows={3} value={f.body} onChange={set('body')} maxLength={3000} /></label>
      <label className={s.field}><span>Our article (optional)</span><input className={s.input} value={f.article} onChange={set('article')} placeholder="Paste the article link" /></label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className={`${s.btn} ${s.btnRed}`} disabled={busy || !f.headline.trim() || !f.happenedOn} onClick={save}>{busy ? 'Saving…' : entry ? 'Save entry' : 'Add update'}</button>
        {onCancel && <button type="button" className={s.btn} onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}
