'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { getWorkerAuthToken } from '@/lib/appwrite';

// The Android app's 7-day tester challenge (closed test on Google Play).
// Every signed-in tester gets one small task a day in the app; this page
// shows who opened the app and who did their task on each day, who has
// finished all 7, and lets the admin mark a finisher's prize as sent.
// Data: Worker /tester-tasks (cloudflare/src/routes/testerTasks.ts).

const ADMIN_EMAIL = 'nowanad@gmail.com';
const endpoint = 'https://api.khabardarjeeling.in';
const DAYS = 14;

const TASK_LABELS: Record<string, string> = {
  like: 'Like a story',
  read: 'Read to the end',
  save: 'Save a story',
  station: 'Visit a station',
  flash: 'Swipe 5 Flash',
  share: 'Share a story',
  comment: 'Comment',
};

type DayRow = { user_id: string; day: string; opened_at: string | null; task_id: string | null; done_at: string | null; app_version: string | null; name: string | null; email: string | null };
type Person = { user_id: string; name: string | null; email: string | null; done: number; first_day: string; last_done_at: string | null; prize_sent_at: string | null; prize_note: string | null };

type AppError = { fingerprint: string; kind: string; message: string; stack: string | null; component_stack: string | null; screen: string | null; app_version: string | null; android: string | null; device: string | null; count: number; first_at: string; last_at: string };

function dayList(today: string, n: number) {
  const out: string[] = [];
  const t = new Date(today + 'T00:00:00Z').getTime();
  for (let i = n - 1; i >= 0; i--) out.push(new Date(t - i * 86400000).toISOString().slice(0, 10));
  return out;
}

export default function AdminTestersPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [today, setToday] = useState('');
  const [rows, setRows] = useState<DayRow[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [total, setTotal] = useState(7);
  const [errors, setErrors] = useState<AppError[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(endpoint + '/auth/me', { credentials: 'include' });
        if (!res.ok) return setAllowed(false);
        const data = await res.json();
        setAllowed(data.email?.toLowerCase() === ADMIN_EMAIL || (data.labels || []).includes('admin'));
      } catch {
        setAllowed(false);
      }
    })();
  }, []);

  const authed = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = await getWorkerAuthToken();
    const res = await fetch(endpoint + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + token, ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
    return data;
  }, []);

  const load = useCallback(async () => {
    try {
      const d = await authed('/tester-tasks/admin?days=' + DAYS);
      setToday(d.today);
      setRows(d.documents || []);
      setPeople(d.people || []);
      setTotal(d.total || 7);
      setErrors((await authed('/app-errors')).documents || []);
    } catch (e: any) {
      setMsg(e.message);
    }
  }, [authed]);

  useEffect(() => {
    if (allowed) load();
  }, [allowed, load]);

  const days = useMemo(() => (today ? dayList(today, DAYS) : []), [today]);
  const byUser = useMemo(() => {
    const m = new Map<string, Map<string, DayRow>>();
    for (const r of rows) {
      if (!m.has(r.user_id)) m.set(r.user_id, new Map());
      m.get(r.user_id)!.set(r.day, r);
    }
    return m;
  }, [rows]);

  const openedToday = rows.filter((r) => r.day === today && r.opened_at).length;
  const doneToday = rows.filter((r) => r.day === today && r.done_at).length;
  const finished = people.filter((p) => p.done >= total);
  const active3 = new Set(rows.filter((r) => days.slice(-3).includes(r.day)).map((r) => r.user_id)).size;

  async function setPrize(p: Person, sent: boolean) {
    let note: string | null = null;
    if (sent) {
      note = window.prompt(`What did you send ${p.name || 'this tester'}? (optional)`, p.prize_note || '');
      if (note === null) return;
    }
    setBusy(p.user_id);
    try {
      await authed('/tester-tasks/admin/prize', { method: 'POST', body: JSON.stringify({ userId: p.user_id, sent, note }) });
      await load();
    } catch (e: any) {
      setMsg(e.message);
    }
    setBusy(null);
  }

  if (allowed === null) return <div style={{ padding: 40, fontFamily: 'system-ui' }}>Loading…</div>;
  if (!allowed)
    return (
      <div style={{ padding: 40, fontFamily: 'system-ui' }}>
        Admins only. <Link href="/admin">Back to admin</Link>
      </div>
    );

  const stat = (label: string, value: number | string) => (
    <div style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 10, padding: '12px 16px', minWidth: 130 }}>
      <div style={{ fontSize: 24, fontWeight: 800, color: '#0d1b33' }}>{value}</div>
      <div style={{ fontSize: 12, color: '#6b7280' }}>{label}</div>
    </div>
  );

  return (
    <div style={{ minHeight: '100vh', background: '#f9fafb', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ background: '#0d1b33', color: 'white', padding: '14px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <strong style={{ fontSize: 18, color: '#f2c014' }}>🧪 App testers · 7-day challenge</strong>
        <Link href="/admin" style={{ color: 'white', fontWeight: 700, fontSize: 13 }}>← Admin</Link>
      </div>

      <main style={{ maxWidth: 1100, margin: '0 auto', padding: '24px 20px 60px' }}>
        <p style={{ margin: '0 0 16px', color: '#4b5563', fontSize: 14, maxWidth: '75ch' }}>
          Testers who are signed in to the app get one small task a day (like, read, save, station, Flash, share, comment). Missing a day
          doesn&apos;t reset it. After all {total}{' '}they get the gold tester badge on their profile, and you send the prize, then mark it here.
          Only signed-in testers show up; Google Play&apos;s own tester count is in Play Console.
        </p>
        {msg ? <p style={{ color: '#b3261e', fontWeight: 700 }}>{msg}</p> : null}

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 22 }}>
          {stat('opened the app today', openedToday)}
          {stat('did today’s task', doneToday)}
          {stat('active in the last 3 days', active3)}
          {stat('testers signed up', people.length)}
          {stat('finished all 7', finished.length)}
        </div>

        <h2 style={{ fontSize: 17, margin: '0 0 10px' }}>🎁 Finished: send their prize</h2>
        {finished.length === 0 ? (
          <p style={{ color: '#6b7280', fontSize: 14 }}>Nobody has finished yet.</p>
        ) : (
          <div style={{ display: 'grid', gap: 8, marginBottom: 26 }}>
            {finished.map((p) => (
              <div key={p.user_id} style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <strong>{p.name || 'Unknown'}</strong> <span style={{ color: '#6b7280', fontSize: 13 }}>{p.email}</span>
                  <div style={{ fontSize: 12, color: '#6b7280' }}>
                    Finished {p.last_done_at?.slice(0, 10)}
                    {p.prize_sent_at ? ` · prize sent ${p.prize_sent_at.slice(0, 10)}${p.prize_note ? ': ' + p.prize_note : ''}` : ''}
                  </div>
                </div>
                {p.prize_sent_at ? (
                  <button disabled={busy === p.user_id} onClick={() => setPrize(p, false)} style={{ padding: '7px 13px', borderRadius: 999, border: '1px solid #d1d5db', background: 'white', fontWeight: 700, fontSize: 12, cursor: 'pointer' }}>
                    ✓ Sent (undo)
                  </button>
                ) : (
                  <button disabled={busy === p.user_id} onClick={() => setPrize(p, true)} style={{ padding: '7px 13px', borderRadius: 999, border: 'none', background: '#f2c014', color: '#14161a', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>
                    Mark prize sent
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <h2 style={{ fontSize: 17, margin: '0 0 6px' }}>Last {DAYS} days</h2>
        <p style={{ margin: '0 0 10px', fontSize: 12, color: '#6b7280' }}>
          <span style={{ background: '#f2c014', padding: '1px 6px', borderRadius: 4, fontWeight: 800 }}>✓</span> did the task ·{' '}
          <span style={{ background: '#dbeafe', padding: '1px 6px', borderRadius: 4 }}>•</span> opened the app only · blank = not seen. Hover a cell for details.
        </p>
        <div style={{ overflowX: 'auto', background: 'white', border: '1px solid #e5e7eb', borderRadius: 10 }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 13, width: '100%' }}>
            <thead>
              <tr style={{ background: '#f3f4f6' }}>
                <th style={{ textAlign: 'left', padding: '8px 12px', position: 'sticky', left: 0, background: '#f3f4f6' }}>Tester</th>
                <th style={{ padding: '8px 6px' }}>Tasks</th>
                {days.map((d) => (
                  <th key={d} style={{ padding: '8px 4px', fontWeight: d === today ? 800 : 500, color: d === today ? '#0d1b33' : '#6b7280', whiteSpace: 'nowrap' }}>
                    {d.slice(8)}/{d.slice(5, 7)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {people.map((p) => {
                const mine = byUser.get(p.user_id);
                return (
                  <tr key={p.user_id} style={{ borderTop: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '7px 12px', position: 'sticky', left: 0, background: 'white', minWidth: 170 }}>
                      <div style={{ fontWeight: 700 }}>{p.name || 'Unknown'}</div>
                      <div style={{ fontSize: 11, color: '#9ca3af' }}>{p.email}</div>
                    </td>
                    <td style={{ padding: '7px 6px', textAlign: 'center', fontWeight: 800, color: p.done >= total ? '#15803d' : '#0d1b33' }}>
                      {Math.min(p.done, total)}/{total}
                    </td>
                    {days.map((d) => {
                      const r = mine?.get(d);
                      const tip = r
                        ? [r.done_at ? 'Did: ' + (TASK_LABELS[r.task_id || ''] || r.task_id) : 'Opened the app', r.app_version ? 'app ' + r.app_version : ''].filter(Boolean).join(' · ')
                        : '';
                      return (
                        <td key={d} title={tip} style={{ padding: 3, textAlign: 'center' }}>
                          {r ? (
                            <span style={{ display: 'inline-block', width: 24, height: 24, lineHeight: '24px', borderRadius: 5, fontWeight: 800, background: r.done_at ? '#f2c014' : '#dbeafe', color: '#14161a' }}>
                              {r.done_at ? '✓' : '•'}
                            </span>
                          ) : null}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
              {people.length === 0 ? (
                <tr>
                  <td colSpan={DAYS + 2} style={{ padding: 20, color: '#6b7280' }}>
                    No testers yet. They appear once they open app 1.4.2 or later while signed in.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <h2 style={{ fontSize: 17, margin: '28px 0 6px' }}>⚠️ App errors</h2>
        <p style={{ margin: '0 0 10px', fontSize: 12, color: '#6b7280' }}>
          Sent by app 1.4.4 and later when something breaks. No names or accounts are included. Times are UTC.
        </p>
        {errors.length === 0 ? <p style={{ color: '#6b7280', fontSize: 14 }}>No errors reported.</p> : null}
        <div style={{ display: 'grid', gap: 8 }}>
          {errors.map((e) => (
            <details key={e.fingerprint} style={{ background: 'white', border: '1px solid #e5e7eb', borderRadius: 10, padding: '10px 14px' }}>
              <summary style={{ cursor: 'pointer', overflowWrap: 'anywhere' }}>
                <strong>{e.message}</strong>
                <div style={{ fontSize: 12, color: '#6b7280' }}>
                  {e.count}× · app {e.app_version} · {e.device || 'unknown phone'} · Android API {e.android} · screen {e.screen || 'unknown'} · last {e.last_at}
                </div>
              </summary>
              <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: 11, margin: '10px 0 0' }}>
                {[e.kind, e.stack, e.component_stack].filter(Boolean).join('\n\n')}
              </pre>
            </details>
          ))}
        </div>
      </main>
    </div>
  );
}
