'use client';

// Admin view of what readers ask Ghumti AI about: anonymous daily counts of
// the area, topic and script of each chat message. No chat text is stored
// (see cloudflare/src/lib/chatTopics.ts).

import { useEffect, useState } from 'react';
import { getWorkerAuthToken } from '@/lib/appwrite';
import { GHUMTI_API, areaLabel } from '@/lib/ghumti';

type Row = { day: string; area: string; topic: string; script: string; messages: number; new_chats: number };

function totals(rows: Row[], key: (r: Row) => string) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) || 0) + r.messages);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

function Bars({ title, items, label = (k: string) => k }: { title: string; items: [string, number][]; label?: (k: string) => string }) {
  const max = Math.max(1, ...items.map(([, n]) => n));
  return (
    <div style={{ background: 'white', borderRadius: 12, padding: '12px 14px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', flex: '1 1 260px', minWidth: 0 }}>
      <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8 }}>{title}</div>
      {items.length === 0 ? <div style={{ fontSize: 12, color: '#9ca3af' }}>No messages yet.</div> : items.map(([k, n]) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: '130px 1fr 34px', alignItems: 'center', gap: 8, fontSize: 12, margin: '5px 0' }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label(k)}</span>
          <span style={{ background: '#eef2ff', borderRadius: 4, height: 10 }}>
            <span style={{ display: 'block', width: (n / max) * 100 + '%', minWidth: 3, height: 10, borderRadius: 4, background: '#173a9a' }} />
          </span>
          <span style={{ textAlign: 'right', fontWeight: 700 }}>{n}</span>
        </div>
      ))}
    </div>
  );
}

export default function GhumtiChatTopics() {
  const [rows, setRows] = useState<Row[]>([]);
  const [days, setDays] = useState(30);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const token = await getWorkerAuthToken();
        if (!token) throw new Error('no token');
        const res = await fetch(GHUMTI_API + '/ghumti/admin/chat-topics?days=' + days, { headers: { Authorization: 'Bearer ' + token } });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (live) { setRows(data.rows || []); setMsg(''); }
      } catch { if (live) setMsg('Could not load chat topics.'); }
    })();
    return () => { live = false; };
  }, [days]);

  const messages = rows.reduce((n, r) => n + r.messages, 0);
  const chats = rows.reduce((n, r) => n + r.new_chats, 0);
  const byDay = totals(rows, (r) => r.day).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const areaName = (k: string) => (k === 'not named' ? 'No area named' : areaLabel(k));

  return (
    <section style={{ marginTop: 36 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 8 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 800 }}>What readers ask Ghumti AI</h2>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ padding: '6px 10px', borderRadius: 6, fontSize: 13 }}>
          <option value={7}>Last 7 days</option>
          <option value={30}>Last 30 days</option>
          <option value={90}>Last 90 days</option>
          <option value={180}>Last 180 days</option>
        </select>
      </div>
      <p style={{ margin: '0 0 12px', fontSize: 12, color: '#6b7280' }}>
        Anonymous counts only. Each message is sorted by keywords into an area and a topic; the chat text and the reader are never stored. Counts start from the day this was switched on.
      </p>
      {msg && <p style={{ margin: '0 0 12px', fontSize: 13, fontWeight: 700, color: '#c41e3a' }}>{msg}</p>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
        {[['Messages', messages], ['Conversations started', chats], ['Messages per conversation', chats ? (messages / chats).toFixed(1) : '–']].map(([k, v]) => (
          <div key={k} style={{ background: 'white', borderRadius: 12, padding: '10px 14px', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', flex: '1 1 150px' }}>
            <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase' }}>{k}</div>
            <div style={{ fontSize: 24, fontWeight: 900, color: '#10286e' }}>{v}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Bars title="Topics" items={totals(rows, (r) => r.topic)} />
        <Bars title="Areas" items={totals(rows, (r) => r.area)} label={areaName} />
        <Bars title="Script" items={totals(rows, (r) => r.script)} />
        <Bars title="Messages by day" items={byDay} />
      </div>
    </section>
  );
}
