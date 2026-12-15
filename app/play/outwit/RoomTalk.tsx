'use client';

// Chat and voice for OUTWIT friend rooms. The room's normal 2-second poll
// carries the talk too (query() adds the cursors, absorb() takes the reply),
// so a room costs no extra requests while nobody is talking.

import { useCallback, useEffect, useRef, useState } from 'react';
import styles from './outwit.module.css';
import { VoiceMesh, voiceSupported, type Signal, type VoiceUI } from '@/lib/outwitVoice';
import type { Seat } from '@/lib/traitorsTable';

type Lang = 'en' | 'hi';
const L = (lang: Lang, en: string, hi: string) => (lang === 'en' ? en : hi);

export interface ChatLine { id: number; seat: number; text: string; at: number }
export interface TalkReply { chat?: ChatLine[]; voice?: number[]; signals?: Signal[]; sigCursor?: number }
interface Auth { code: string; token: string; seat: number }

const IDLE: VoiceUI = { on: false, starting: false, muted: false, peers: {}, error: '' };

async function postJson<T>(url: string, body: unknown, keepalive = false): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Network error');
  return data as T;
}

export function useRoomTalk(auth: Auth | null, apiBase: string) {
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [voiceSeats, setVoiceSeats] = useState<number[]>([]);
  const [voice, setVoice] = useState<VoiceUI>(IDLE);
  const [chatError, setChatError] = useState('');
  const room = useRef<string | null>(null);
  const chatCursor = useRef<number | null>(null);
  const sigCursor = useRef<number | null>(null);
  const mesh = useRef<VoiceMesh | null>(null);

  const query = useCallback(() => {
    let q = '&talk=1';
    if (auth && room.current === auth.code) {
      if (chatCursor.current !== null) q += `&chat=${chatCursor.current}`;
      if (sigCursor.current !== null) q += `&sig=${sigCursor.current}`;
    }
    if (mesh.current?.on) q += '&voice=1';
    return q;
  }, [auth]);

  const absorb = useCallback((r: TalkReply) => {
    if (!auth || !r.chat) return; // an older Worker without room talk
    if (room.current !== auth.code) {
      room.current = auth.code;
      chatCursor.current = null;
      setChat([]);
    }
    if (r.chat.length) {
      chatCursor.current = r.chat[r.chat.length - 1].id;
      setChat((old) => {
        const seen = new Set(old.map((m) => m.id));
        return [...old, ...r.chat!.filter((m) => !seen.has(m.id))].sort((x, y) => x.id - y.id).slice(-80);
      });
    } else if (chatCursor.current === null) {
      chatCursor.current = 0;
    }
    if (typeof r.sigCursor === 'number') sigCursor.current = r.sigCursor;
    const seats = r.voice ?? [];
    setVoiceSeats((old) => (old.join() === seats.join() ? old : seats));
    mesh.current?.sync(seats, r.signals ?? []);
  }, [auth]);

  const sendChat = useCallback(async (text: string) => {
    if (!auth) return false;
    setChatError('');
    try {
      const line = await postJson<ChatLine>(`${apiBase}/rooms/${auth.code}/chat`, { token: auth.token, text });
      setChat((old) => (old.some((m) => m.id === line.id) ? old : [...old, line].sort((x, y) => x.id - y.id).slice(-80)));
      return true;
    } catch (e) {
      setChatError((e as Error).message);
      return false;
    }
  }, [auth, apiBase]);

  const startVoice = useCallback(async () => {
    if (!auth || mesh.current?.on) return;
    const m = new VoiceMesh(
      auth.seat,
      async (to, kind, data) => { await postJson(`${apiBase}/rooms/${auth.code}/signal`, { token: auth.token, to, kind, data }); },
      setVoice,
    );
    mesh.current = m;
    if (await m.start()) {
      await postJson(`${apiBase}/rooms/${auth.code}/voice`, { token: auth.token, on: true }).catch(() => {});
    } else {
      mesh.current = null;
    }
  }, [auth, apiBase]);

  const stopVoice = useCallback(() => {
    const m = mesh.current;
    if (!m) return;
    mesh.current = null;
    m.stop();
    if (auth) void postJson(`${apiBase}/rooms/${auth.code}/voice`, { token: auth.token, on: false }, true).catch(() => {});
  }, [auth, apiBase]);

  const setMuted = useCallback((muted: boolean) => mesh.current?.setMuted(muted), []);

  // Hang up when leaving the room or closing the page.
  useEffect(() => {
    const bye = () => stopVoice();
    window.addEventListener('pagehide', bye);
    return () => { window.removeEventListener('pagehide', bye); bye(); };
  }, [stopVoice]);

  return { chat, chatError, voiceSeats, voice, query, absorb, sendChat, startVoice, stopVoice, setMuted };
}

export type RoomTalkState = ReturnType<typeof useRoomTalk>;
type TalkGame = 'traitor' | 'auction' | 'walls';

const PHRASES: Record<TalkGame | 'lobby', [string, string][]> = {
  lobby: [['Hi 👋', 'नमस्ते 👋'], ['Ready ✅', 'तैयार ✅'], ['Start the game!', 'खेल शुरू करो!'], ['Wait for me ⏳', 'रुको ⏳']],
  traitor: [['Trust me 🤝', 'मुझ पर भरोसा करो 🤝'], ['Let’s team up', 'साथ खेलें'], ['You lied! 😠', 'तुमने झूठ बोला! 😠'], ['I’ll betray you 😈', 'मैं धोखा दूँगा 😈'], ['GG 👏', 'GG 👏']],
  auction: [['Going all in 💰', 'सब दाँव पर 💰'], ['Too rich for me', 'मेरे बस का नहीं'], ['You’ll go broke 😈', 'तुम कंगाल हो जाओगे 😈'], ['Nice steal!', 'बढ़िया!'], ['GG 👏', 'GG 👏']],
  walls: [['Nice wall 🧱', 'अच्छी दीवार 🧱'], ['You’re trapped 😈', 'तुम फँस गए 😈'], ['Hurry up ⏳', 'जल्दी करो ⏳'], ['Good move!', 'अच्छी चाल!'], ['GG 👏', 'GG 👏']],
};

export function RoomTalk({
  talk, seats, me, lang, game, lobby,
}: { talk: RoomTalkState; seats: Seat[]; me: number; lang: Lang; game: TalkGame; lobby: boolean }) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [hidden, setHidden] = useState<number[]>([]);
  const listRef = useRef<HTMLDivElement>(null);
  const supported = voiceSupported();
  const who = (seat: number) => (seat === me ? L(lang, 'You', 'आप') : seats[seat] ? `${seats[seat].emoji} ${seats[seat].name}` : `#${seat + 1}`);

  const lines = talk.chat.filter((m) => !hidden.includes(m.seat));
  const last = lines.length ? lines[lines.length - 1].id : 0;
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  const send = async (t: string) => {
    if (!t.trim() || sending) return;
    setSending(true);
    if (await talk.sendChat(t)) setText('');
    setSending(false);
  };

  const hide = (seat: number) => {
    if (seat === me || hidden.includes(seat)) return;
    if (window.confirm(L(lang, `Hide messages from ${seats[seat]?.name ?? 'this player'}?`, `${seats[seat]?.name ?? 'इस खिलाड़ी'} के संदेश छिपाएँ?`))) setHidden((h) => [...h, seat]);
  };

  const v = talk.voice;
  const others = talk.voiceSeats.filter((s) => s !== me);
  const failed = others.filter((s) => v.peers[s] === 'failed');

  return (
    <section className={styles.talk} aria-label={L(lang, 'Room chat and voice', 'कमरे की बातचीत')}>
      {supported && (
        <div className={styles.voiceBar}>
          {!v.on ? (
            <button className={styles.voiceJoin} disabled={v.starting} onClick={() => void talk.startVoice()}>
              🎙 {v.starting ? L(lang, 'Allow the mic…', 'माइक की अनुमति दें…') : L(lang, 'Join voice', 'वॉइस में जुड़ें')}
              {others.length > 0 && <small>{others.length === 1 ? L(lang, '1 friend talking', '1 दोस्त बोल रहा है') : L(lang, `${others.length} friends talking`, `${others.length} दोस्त बोल रहे हैं`)}</small>}
            </button>
          ) : (
            <>
              <button className={`${styles.voiceBtn} ${v.muted ? styles.voiceMuted : ''}`} onClick={() => talk.setMuted(!v.muted)} aria-pressed={v.muted}>
                {v.muted ? '🔇 ' + L(lang, 'Unmute', 'अनम्यूट') : '🎙 ' + L(lang, 'Mute', 'म्यूट')}
              </button>
              <div className={styles.voicePeople}>
                <span className={styles.voiceMe}>{L(lang, 'You', 'आप')}{v.muted ? ' 🔇' : ''}</span>
                {others.map((s) => (
                  <span key={s} className={`${styles.voicePeer} ${styles['vp_' + (v.peers[s] ?? 'connecting')]}`} title={v.peers[s] ?? 'connecting'}>
                    {seats[s]?.emoji} {seats[s]?.name ?? `#${s + 1}`}
                  </span>
                ))}
                {others.length === 0 && <span className={styles.voiceWait}>{L(lang, 'Waiting for friends to join voice…', 'दोस्तों के जुड़ने का इंतज़ार…')}</span>}
              </div>
              <button className={styles.voiceLeave} onClick={talk.stopVoice} aria-label={L(lang, 'Leave voice', 'वॉइस छोड़ें')}>✕</button>
            </>
          )}
        </div>
      )}
      {v.error === 'mic' && (
        <p className={styles.talkNote}>{L(lang, 'Microphone blocked. Allow the mic for this site in your browser settings, then try again.', 'माइक बंद है। ब्राउज़र सेटिंग में इस साइट को माइक की अनुमति दें।')}</p>
      )}
      {v.on && failed.length > 0 && (
        <p className={styles.talkNote}>
          {L(lang,
            `Can’t reach ${failed.map((s) => seats[s]?.name ?? '#' + (s + 1)).join(', ')} — some mobile networks block direct calls. Try Wi-Fi, or call on WhatsApp.`,
            `${failed.map((s) => seats[s]?.name ?? '#' + (s + 1)).join(', ')} से नहीं जुड़ पाए — कुछ मोबाइल नेटवर्क सीधी कॉल रोकते हैं। Wi-Fi या WhatsApp कॉल आज़माएँ।`)}
        </p>
      )}

      <div className={styles.chatList} ref={listRef} aria-live="polite">
        {lines.length === 0 ? (
          <p className={styles.chatEmpty}>{lobby ? L(lang, 'Say hi while you wait.', 'इंतज़ार में कुछ कहिए।') : L(lang, 'Talk, bluff, taunt. Only this room can see it.', 'बात करें, झाँसा दें। सिर्फ़ यह कमरा देख सकता है।')}</p>
        ) : (
          lines.map((m) => (
            <p key={m.id} className={`${styles.chatLine} ${m.seat === me ? styles.chatMine : ''}`}>
              <button className={styles.chatWho} onClick={() => hide(m.seat)} disabled={m.seat === me}>{who(m.seat)}</button>
              <span>{m.text}</span>
            </p>
          ))
        )}
      </div>
      <div className={styles.chatQuick}>
        {PHRASES[lobby ? 'lobby' : game].map(([en, hi]) => (
          <button key={en} className={styles.chatChip} disabled={sending} onClick={() => void send(L(lang, en, hi))}>{L(lang, en, hi)}</button>
        ))}
      </div>
      <form className={styles.chatForm} onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input className={styles.input} value={text} onChange={(e) => setText(e.target.value)} maxLength={120} placeholder={L(lang, 'Message the room…', 'कमरे को संदेश…')} aria-label={L(lang, 'Chat message', 'संदेश')} enterKeyHint="send" />
        <button className={styles.btnGhost} disabled={sending || !text.trim()}>{L(lang, 'Send', 'भेजें')}</button>
      </form>
      {talk.chatError && <p className={styles.talkNote}>{talk.chatError}</p>}
    </section>
  );
}
