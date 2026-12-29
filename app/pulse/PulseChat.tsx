'use client';

// Chat with Pulse AI. The conversation lives in this browser tab
// (sessionStorage) and the last turns are sent with each message, so Pulse
// remembers what you said. Used in the side panel on /pulse and full-screen on
// /pulse/chat.

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import s from './Pulse.module.css';
import { GHUMTI_API, GHUMTI_AI_NAME } from '@/lib/ghumti';

type Msg = { role: 'user' | 'assistant'; content: string };

const STORE = 'ghumti-chat-v1';
const GREETING: Msg = {
  role: 'assistant',
  content: 'Namaste! 🙏 I\'m Pulse AI, your road buddy for the hills. Tell me where you\'re heading (Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri or Sikkim) and when, and I\'ll tell you what I know about the roads. Nepali ma pani sodhna saknuhunchha!',
};
const SUGGESTIONS = [
  'How is traffic at Ghoom right now?',
  'Is NH-10 to Gangtok open tonight?',
  'Going Siliguri to Darjeeling tomorrow morning. Any problems?',
  'Mirik jane bato kasto chha?',
  'Any landslides reported today?',
  'Tips for driving in the hills at night?',
];

export default function PulseChat({ full = false, side = false }: { full?: boolean; side?: boolean }) {
  const [msgs, setMsgs] = useState<Msg[]>([GREETING]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const scroller = useRef<HTMLDivElement>(null);
  const loaded = useRef(false);

  // Restore this tab's conversation.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(sessionStorage.getItem(STORE) || 'null');
        if (Array.isArray(saved) && saved.length) setMsgs(saved);
      } catch {}
      loaded.current = true;
    }, 0);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (loaded.current) {
      try { sessionStorage.setItem(STORE, JSON.stringify(msgs.slice(-30))); } catch {}
    }
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);

  async function send(text: string) {
    const content = text.trim().slice(0, 600);
    if (!content || busy) return;
    const next: Msg[] = [...msgs, { role: 'user', content }];
    setMsgs(next);
    setInput('');
    setError('');
    setBusy(true);
    try {
      // The opening greeting is ours, not the model's; send real turns only.
      const turns = next.filter((m, i) => !(i === 0 && m === GREETING)).slice(-12);
      const res = await fetch(GHUMTI_API + '/ghumti/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages: turns }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || 'Something went wrong. Please try again.');
      else setMsgs((m) => [...m, { role: 'assistant', content: data.answer || '…' }]);
    } catch {
      setError('Could not reach Pulse AI. Check your connection and try again.');
    }
    setBusy(false);
  }

  function reset() {
    setMsgs([GREETING]);
    setError('');
    try { sessionStorage.removeItem(STORE); } catch {}
  }

  const showSuggestions = msgs.length <= 1 && !busy;

  return (
    <div className={side ? `${s.chat} ${s.chatSide}` : full ? `${s.chat} ${s.chatFull}` : s.chat}>
      <div className={s.chatHead}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/pulse/icon-192.png" alt="" className={s.aiAvatar} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className={s.aiName}>{GHUMTI_AI_NAME}</p>
          <span className={s.chatStatus}><span className={s.onlineDot} /> Your road buddy · English &amp; Nepali</span>
        </div>
        {msgs.length > 1 && <button className={s.chatReset} onClick={reset} title="Start a new chat">New chat</button>}
        {!full && !side && <Link href="/pulse/chat" className={s.chatReset}>Full screen</Link>}
      </div>

      <div ref={scroller} className={s.chatLog} aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? s.rowMe : s.rowBot}>
            {m.role === 'assistant' && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src="/pulse/icon-192.png" alt="" className={s.bubbleAvatar} />
            )}
            <div className={m.role === 'user' ? s.bubbleMe : s.bubbleBot}>{m.content}</div>
          </div>
        ))}
        {busy && (
          <div className={s.rowBot}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/pulse/icon-192.png" alt="" className={s.bubbleAvatar} />
            <div className={s.bubbleBot}><span className={s.typing}><i /><i /><i /></span></div>
          </div>
        )}
        {showSuggestions && (
          <div className={s.chips}>
            {SUGGESTIONS.map((q) => <button key={q} className={s.chip} onClick={() => send(q)}>{q}</button>)}
          </div>
        )}
      </div>

      {error && <p className={s.error} style={{ margin: '8px 0 0' }}>{error}</p>}

      <form className={s.chatInputRow} onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input
          className={s.askInput}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={600}
          placeholder="Message Pulse AI…"
          aria-label="Message Pulse AI"
          disabled={busy}
        />
        <button className={s.askBtn} disabled={busy || !input.trim()} aria-label="Send">➤</button>
      </form>
      <p className={s.bulletinMeta}>{GHUMTI_AI_NAME} uses reader reports and our verified road alerts. It can be wrong, so check locally before you travel. In an emergency call 112.</p>
    </div>
  );
}
