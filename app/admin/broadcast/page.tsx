'use client';

// Send one message to every installed Android app (all phones on the
// "breaking" topic). Each message key can go out only once; the Worker
// refuses a second send, so a double tap can't ping everyone twice.

import { useState } from 'react';
import Link from 'next/link';
import { getWorkerAuthToken } from '@/lib/appwrite';

const WORKER_URL = 'https://khabar-worker.limbunowan1234.workers.dev';

export default function BroadcastPage() {
  const [key, setKey] = useState('new-year-2027');
  const [title, setTitle] = useState('नयाँ वर्ष २०२७ को शुभकामना 🎉');
  const [body, setBody] = useState('Happy New Year from Khabar Darjeeling! Thank you for reading, sharing and writing with us. Here’s to another year of news from the hills.');
  const [imageUrl, setImageUrl] = useState('https://khabardarjeeling.in/assets/new-year-2027-push.jpg');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!confirm('Send this notification to EVERY phone with the Khabar Darjeeling app? It can only be sent once.')) return;
    setBusy(true); setMsg('Sending…');
    try {
      const token = await getWorkerAuthToken();
      if (!token) throw new Error('Please log in as admin first.');
      const res = await fetch(WORKER_URL + '/device-tokens/admin/broadcast', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, title, body, imageUrl }),
      });
      const data = await res.json().catch(() => ({}));
      setMsg(res.ok ? `Sent ✓ to the app topic (${data.devices} subscribed phones on record).` : data.error || 'Failed (' + res.status + ').');
    } catch (e) { setMsg(String((e as Error).message || e)); }
    setBusy(false);
  }

  const field = { width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #cbd5e1', fontSize: 15, fontFamily: 'inherit', boxSizing: 'border-box' } as const;
  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: '32px 16px', fontFamily: 'system-ui, sans-serif' }}>
      <Link href="/admin" style={{ color: '#173a9a', fontSize: 14 }}>← Admin</Link>
      <h1 style={{ fontSize: 24, margin: '12px 0 6px' }}>📣 Message every app</h1>
      <p style={{ color: '#64748b', fontSize: 14, margin: '0 0 20px' }}>Sends one notification to every phone with the Khabar Darjeeling Android app. Use it for festival greetings, not news (breaking stories send their own). Each message key can be sent only once.</p>
      <label style={{ fontWeight: 700, fontSize: 13 }}>Message key (letters, numbers, dashes)</label>
      <input value={key} onChange={(e) => setKey(e.target.value)} style={{ ...field, margin: '4px 0 14px' }} />
      <label style={{ fontWeight: 700, fontSize: 13 }}>Title</label>
      <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} style={{ ...field, margin: '4px 0 14px' }} />
      <label style={{ fontWeight: 700, fontSize: 13 }}>Message</label>
      <textarea value={body} maxLength={240} rows={4} onChange={(e) => setBody(e.target.value)} style={{ ...field, margin: '4px 0 14px' }} />
      <label style={{ fontWeight: 700, fontSize: 13 }}>Picture link (optional)</label>
      <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} style={{ ...field, margin: '4px 0 8px' }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {imageUrl && <img src={imageUrl} alt="" style={{ width: '100%', borderRadius: 10, margin: '6px 0 16px' }} />}
      <button onClick={send} disabled={busy} style={{ padding: '12px 22px', borderRadius: 10, border: 'none', background: '#c41e3a', color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer' }}>Send to every app</button>
      {msg && <p style={{ marginTop: 14, fontWeight: 700, color: '#173a9a' }}>{msg}</p>}
    </main>
  );
}
