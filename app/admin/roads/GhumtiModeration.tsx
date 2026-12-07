'use client';

// Admin list of Ghumti reader reports (hidden ones included): hide a false or
// abusive report, bring back a wrongly flagged one, or run Ghumti AI's
// bulletin job now instead of waiting for the 6-hourly schedule.

import { useEffect, useState } from 'react';
import { getWorkerAuthToken } from '@/lib/appwrite';
import { GHUMTI_API, areaLabel, kindMeta, photoUrl, timeAgo, type GhumtiReport } from '@/lib/ghumti';

export default function GhumtiModeration() {
  const [items, setItems] = useState<GhumtiReport[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function authed(path: string, init: RequestInit = {}) {
    const token = await getWorkerAuthToken();
    if (!token) throw new Error('Not authenticated');
    return fetch(GHUMTI_API + path, { ...init, headers: { ...(init.headers || {}), Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' } });
  }

  async function load() {
    try {
      const res = await authed('/ghumti/admin/reports');
      if (res.ok) setItems((await res.json()).documents || []);
    } catch { setMsg('Could not load reader reports.'); }
  }

  // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  async function setHidden(r: GhumtiReport, hidden: boolean) {
    const res = await authed('/ghumti/admin/reports/' + r.$id, { method: 'PATCH', body: JSON.stringify({ hidden }) }).catch(() => null);
    setMsg(res?.ok ? (hidden ? 'Report hidden.' : 'Report shown again.') : 'Update failed.');
    load();
  }

  async function runAi() {
    setBusy(true); setMsg('Ghumti AI is writing bulletins…');
    try {
      const res = await authed('/ghumti/admin/run-bulletins', { method: 'POST', body: '{}' });
      const data = await res.json().catch(() => ({}));
      setMsg(res.ok ? 'Done: ' + (data.results || []).map((x: { area: string; reports: number; ok: boolean }) => `${areaLabel(x.area)} ${x.reports}${x.ok ? '' : ' (AI failed)'}`).join(', ') : data.error || 'Failed.');
    } catch { setMsg('Failed.'); }
    setBusy(false);
  }

  const btn = { padding: '6px 12px', border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '12px', fontWeight: 700 } as const;

  return (
    <section style={{ marginTop: '36px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>Ghumti reader reports ({items.length})</h2>
        <button onClick={runAi} disabled={busy} style={{ ...btn, background: '#173a9a', color: 'white', padding: '8px 14px' }}>🤖 Run Ghumti AI bulletins now</button>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: '12px', color: '#6b7280' }}>
        Reports show on /ghumti for 48 hours as unverified. 3 flags from different people hide one automatically. Ghumti AI writes bulletins every 6 hours.
      </p>
      {msg && <p style={{ margin: '0 0 12px', fontSize: '13px', fontWeight: 700, color: '#173a9a' }}>{msg}</p>}
      {items.length === 0 ? (
        <div style={{ background: 'white', borderRadius: '12px', padding: '24px', textAlign: 'center', color: '#9ca3af' }}>No reader reports yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {items.map((r) => {
            const k = kindMeta(r.kind);
            return (
              <div key={r.$id} style={{ background: 'white', borderRadius: '12px', padding: '12px 14px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', borderLeft: '4px solid ' + k.color, opacity: r.hidden ? 0.55 : 1, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                {r.photoKey && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={photoUrl(r.photoKey)} target="_blank" rel="noopener noreferrer"><img src={photoUrl(r.photoKey)} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 8 }} /></a>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: '14px', overflowWrap: 'anywhere' }}>{k.emoji} {k.label} · {r.road}</div>
                  <div style={{ fontSize: '13px', color: '#374151', marginTop: 3, overflowWrap: 'anywhere' }}>{r.description}</div>
                  <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: 4 }}>
                    {areaLabel(r.area)} · {timeAgo(r.createdAt)}{r.reporterName ? ' · by ' + r.reporterName : ''} · {r.flags || 0} flag{r.flags === 1 ? '' : 's'}{r.hidden ? ' · HIDDEN' : ''}
                  </div>
                </div>
                <button onClick={() => setHidden(r, !r.hidden)} style={{ ...btn, background: r.hidden ? '#dcfce7' : '#ffebee', color: r.hidden ? '#166534' : '#c41e3a' }}>{r.hidden ? 'Show' : 'Hide'}</button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
