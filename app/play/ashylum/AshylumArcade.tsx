'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import styles from './ashylum.module.css';
import { bebas } from '@/lib/ashylumFont';
import {
  BOTS, CUT_AFTER, MOVE_TIMEOUT_MS, PAY, ROUNDS, opponentOf, resolveRound, soloTable, standings, submitMove, tierOf, viewFor,
  type Move, type TableState, type TableView,
} from '@/lib/traitorsTable';
import {
  AUCTION_BOTS, AUCTION_SEATS, BID_TIMEOUT_MS, auctionStandings, auctionTier, auctionView, resolveLot, soloAuction, submitBid,
  type AuctionState, type AuctionView, type Lot,
} from '@/lib/bloodAuction';

type GameId = 'cipher' | 'auction' | 'traitor';
type Lang = 'en' | 'hi';
type Tier = 'leader' | 'survived' | 'ashylum' | 'out';
interface Result { game: GameId; score: number; tier: Tier; detail: string; isBest: boolean }
type EndFn = (score: number, tier: Tier, detail: string) => void;

const BEST_KEY = 'ashylum-practice-best-v2';

// Randomness lives outside components so render stays pure.
const randInt = (n: number) => Math.floor(Math.random() * n);
const rand = () => Math.random();
function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const L = (lang: Lang, en: string, hi: string) => (lang === 'en' ? en : hi);

const T = {
  en: {
    tagline: 'A game of survival, logic & betrayal.',
    sub: 'Three hard trials. Free, no login, no votes — only results. Most players are eliminated on their first try.',
    choose: 'Choose your trial',
    best: 'Best',
    play: 'Enter',
    again: 'Play again',
    back: 'All games',
    share: 'Share result',
    rules: 'Rules',
    season: 'The full 5-day season is coming',
    seasonText: '24 players. A Main Match every day. The bottom fall into the Ashylum. The Day Leader brings one back. Practise now and be ready.',
    tiers: { leader: 'Day Leader', survived: 'Survived', ashylum: 'Into the Ashylum', out: 'Eliminated' } as Record<Tier, string>,
    newBest: 'New personal best',
  },
  hi: {
    tagline: 'अस्तित्व, तर्क और विश्वासघात का खेल।',
    sub: 'तीन कठिन परीक्षाएँ। मुफ़्त, न लॉगिन, न वोट — सिर्फ़ नतीजे। ज़्यादातर खिलाड़ी पहली बार में बाहर हो जाते हैं।',
    choose: 'अपनी परीक्षा चुनें',
    best: 'सर्वश्रेष्ठ',
    play: 'प्रवेश',
    again: 'फिर खेलें',
    back: 'सभी खेल',
    share: 'नतीजा साझा करें',
    rules: 'नियम',
    season: 'पूरा 5-दिन का सीज़न आ रहा है',
    seasonText: '24 खिलाड़ी। हर दिन मुख्य मुकाबला। नीचे वाले ऐशाइलम में गिरते हैं। दिन का नेता एक को वापस लाता है। अभी अभ्यास करें।',
    tiers: { leader: 'दिन का नेता', survived: 'बच गए', ashylum: 'ऐशाइलम में', out: 'बाहर' } as Record<Tier, string>,
    newBest: 'नया व्यक्तिगत रिकॉर्ड',
  },
};

const GAMES: {
  id: GameId; icon: string; name: string; dark?: boolean; unit: string;
  skill: { en: string; hi: string }; blurb: { en: string; hi: string };
  rules: { en: string[]; hi: string[] };
}[] = [
  {
    id: 'cipher',
    icon: '🔐',
    name: 'Cipher Lock',
    unit: 'pts',
    skill: { en: 'Logic · Hard', hi: 'तर्क · कठिन' },
    blurb: { en: 'Three locks, one clock. Deduce each hidden code from ● and ○ clues before time or tries run out.', hi: 'तीन ताले, एक घड़ी। ● और ○ संकेतों से छिपा कोड निकालें।' },
    rules: {
      en: [
        'Each lock hides a code of different digits (no repeats).',
        '● = right digit, right place. ○ = right digit, wrong place. You are not told which digit.',
        'Lock I: 4 digits from 1–6, 8 tries. Lock II: 4 from 1–7, 7 tries. Lock III: 5 from 1–8, 8 tries.',
        'One 5-minute clock for all three. Tap ✕ mode to cross out digits on the keypad.',
        '3 locks = Day Leader · 2 = Survived · 1 = Ashylum · 0 = Eliminated.',
      ],
      hi: [
        'हर ताले में अलग-अलग अंकों का कोड है (दोहराव नहीं)।',
        '● = सही अंक, सही जगह। ○ = सही अंक, ग़लत जगह।',
        'ताला I: 1–6 से 4 अंक, 8 प्रयास। II: 1–7 से 4, 7 प्रयास। III: 1–8 से 5, 8 प्रयास।',
        'तीनों के लिए एक 5 मिनट की घड़ी।',
        '3 ताले = दिन का नेता · 2 = बच गए · 1 = ऐशाइलम · 0 = बाहर।',
      ],
    },
  },
  {
    id: 'auction',
    icon: '🩸',
    name: 'Blood Auction',
    dark: true,
    unit: 'pts',
    skill: { en: 'Strategy · Brutal', hi: 'रणनीति · क्रूर' },
    blurb: { en: '100 chips, 8 lots, 4 rivals. The top two bidders both pay. Cursed lots punish the cheapest. Outbid without going broke.', hi: '100 चिप्स, 8 लॉट, 4 प्रतिद्वंद्वी। शीर्ष दो बोली लगाने वाले दोनों चुकाते हैं।' },
    rules: {
      en: [
        'Everyone starts with 100 chips. Leftover chips are worth nothing — only points count (chips break ties).',
        'Normal lot: highest sealed bid wins the points. The winner AND the runner-up both pay their bids.',
        'A tie for highest means nobody wins — and all tied bidders still pay.',
        '☠ Cursed lot (−8): everyone pays their bid, and the lowest bidder takes the curse.',
        'You see every lot left and every rival’s chips. Finish 1st to lead, 2nd survives, 3rd falls to the Ashylum.',
      ],
      hi: [
        'सबके पास 100 चिप्स। बची चिप्स का कोई मूल्य नहीं — सिर्फ़ अंक गिने जाते हैं।',
        'सामान्य लॉट: सबसे ऊँची बोली जीतती है। विजेता और दूसरे स्थान वाला दोनों भुगतान करते हैं।',
        'सबसे ऊँची बोली बराबर हो तो कोई नहीं जीतता — फिर भी सब भुगतान करते हैं।',
        '☠ शापित लॉट (−8): सब भुगतान करते हैं, सबसे कम बोली वाले को शाप मिलता है।',
        'पहला = नेता, दूसरा = बच गए, तीसरा = ऐशाइलम।',
      ],
    },
  },
  {
    id: 'traitor',
    icon: '🗡️',
    name: "Traitor's Table",
    unit: 'pts',
    skill: { en: 'Social · Ruthless', hi: 'सामाजिक · निर्मम' },
    blurb: { en: 'Seven players, ten rounds, one cut. Everyone talks. Some lie. Read the table before it reads you.', hi: 'सात खिलाड़ी, दस राउंड, एक कटौती। सब बोलते हैं। कुछ झूठ बोलते हैं।' },
    rules: {
      en: [
        'Each round you are paired with a rival. Both choose Trust or Betray in secret.',
        'Both trust: +3 each. Betray a truster: +5 for you, −2 for them. Both betray: −2 each.',
        'Before you choose, your rival tells you what they will do. Some are honest. Some are not.',
        'Every move is public. Each rival has a hidden personality — learn them.',
        'After round 5 the lowest player is cut. After round 10: 1st leads, 2nd–3rd survive, 4th falls to the Ashylum.',
      ],
      hi: [
        'हर राउंड आप एक प्रतिद्वंद्वी के साथ जोड़े जाते हैं। दोनों गुप्त रूप से भरोसा या धोखा चुनते हैं।',
        'दोनों भरोसा: +3। भरोसे वाले को धोखा: आपको +5, उन्हें −2। दोनों धोखा: −2।',
        'चुनने से पहले प्रतिद्वंद्वी बताता है कि वह क्या करेगा। कुछ सच बोलते हैं, कुछ नहीं।',
        'हर चाल सार्वजनिक है। हर प्रतिद्वंद्वी का छिपा व्यक्तित्व है।',
        'राउंड 5 के बाद सबसे नीचे वाला बाहर। अंत में: 1 = नेता, 2–3 = बच गए, 4 = ऐशाइलम।',
      ],
    },
  },
];

function buzz(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
}

export default function AshylumArcade() {
  const [lang, setLang] = useState<Lang>('en');
  const [view, setView] = useState<'menu' | 'friends' | GameId>('menu');
  const [roomCode, setRoomCode] = useState('');
  const [friendsGame, setFriendsGame] = useState<FriendsGame>('traitor');
  const [best, setBest] = useState<Record<GameId, number>>({ cipher: 0, auction: 0, traitor: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0); // remount key so "Play again" starts fresh
  const [showRules, setShowRules] = useState(true);
  const t = T[lang];

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const room = new URLSearchParams(window.location.search).get('room');
        if (room && /^[A-Za-z0-9]{6}$/.test(room)) {
          setRoomCode(room.toUpperCase());
          setView('friends');
        }
        const saved = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
        setBest((b) => ({ ...b, ...saved }));
      } catch {
        /* private mode: bests just aren't remembered */
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const finish = useCallback(
    (game: GameId, score: number, tier: Tier, detail: string) => {
      const isBest = score > (best[game] || 0);
      if (isBest) {
        const next = { ...best, [game]: score };
        setBest(next);
        try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      }
      buzz(tier === 'leader' || tier === 'survived' ? [30, 40, 30] : [120]);
      setResult({ game, score, tier, detail, isBest });
    },
    [best],
  );

  const open = (g: GameId, rules = true) => {
    setResult(null);
    setShowRules(rules);
    setRound((r) => r + 1);
    setView(g);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const share = async (r: Result) => {
    const game = GAMES.find((g) => g.id === r.game)!;
    const text = `${game.name}: ${T.en.tiers[r.tier]} with ${r.score} ${game.unit}. Can you survive the Ashylum?`;
    const url = 'https://khabardarjeeling.in/play/ashylum';
    if (navigator.share) {
      try { await navigator.share({ title: 'Ashylum', text, url }); return; } catch { /* cancelled */ }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener');
  };

  const game = view === 'menu' ? null : GAMES.find((g) => g.id === (view === 'friends' ? friendsGame : view))!;
  const end = (g: GameId): EndFn => (s, tier, d) => finish(g, s, tier, d);

  return (
    <div className={`${styles.root} ${bebas.variable}`}>
      <div className={styles.topbar}>
        <Link href="/apps" className={styles.brand}>← Khabar Apps</Link>
        <div className={styles.topLinks}>
          <button className={styles.pill} onClick={() => setLang(lang === 'en' ? 'hi' : 'en')} aria-label="Switch language">
            {lang === 'en' ? 'हिंदी' : 'English'}
          </button>
          <Link href="/" className={styles.pill}>Home</Link>
        </div>
      </div>

      <div className={styles.shell}>
        {view === 'menu' ? (
          <>
            <header className={styles.hero}>
              <p className={styles.eyebrow}>Free practice · Season 01</p>
              <h1 className={styles.title}>
                <span className={styles.gold}>ASHY</span>
                <span className={styles.red}>LUM</span>
              </h1>
              <p className={styles.tagline}>{t.tagline}</p>
              <p className={styles.sub}>{t.sub}</p>
            </header>

            <h2 className={styles.section}>{t.choose}</h2>
            <div className={styles.cards}>
              {GAMES.map((g) => (
                <button key={g.id} className={`${styles.card} ${g.dark ? styles.cardDark : ''}`} onClick={() => open(g.id)}>
                  <span className={styles.cardIcon} aria-hidden="true">{g.icon}</span>
                  <span className={styles.cardSkill}>{g.skill[lang]}</span>
                  <span className={styles.cardName}>{g.name}</span>
                  <span className={styles.cardBlurb}>{g.blurb[lang]}</span>
                  <span className={styles.cardFoot}>
                    <span className={styles.cardBest}>{best[g.id] ? `${t.best}: ${best[g.id]} ${g.unit}` : '—'}</span>
                    <span className={styles.cardPlay}>{t.play} →</span>
                  </span>
                </button>
              ))}
            </div>

            <button className={styles.friendsCta} onClick={() => { setRoomCode(''); setView('friends'); }}>
              <span aria-hidden="true">👥</span>
              <span>
                <b>{L(lang, 'Play with friends', 'दोस्तों के साथ खेलें')}</b>
                <small>{L(lang, "Blood Auction or Traitor's Table. Make a room, share the link on WhatsApp.", 'ब्लड ऑक्शन या ट्रेटर्स टेबल। कमरा बनाएँ, WhatsApp पर लिंक भेजें।')}</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <section className={styles.season}>
              <h2 className={styles.seasonTitle}>{t.season}</h2>
              <p className={styles.seasonText}>{t.seasonText}</p>
              <ol className={styles.steps}>
                <li><b>Main Match</b> — strategy, logic, memory and risk.</li>
                <li><b>The Ashylum</b> — the bottom group fights to come back.</li>
                <li><b>Day Leader</b> — must bring one player back, marked.</li>
              </ol>
            </section>
          </>
        ) : (
          <div className={styles.stage}>
            <div className={styles.stageHead}>
              <button className={styles.backBtn} onClick={() => setView('menu')}>← {t.back}</button>
              <div className={styles.stageTitle}>
                <span aria-hidden="true">{game!.icon}</span> {game!.name}
              </div>
              <div className={styles.stageBest}>{view === 'friends' ? L(lang, 'Friends', 'दोस्त') : `${t.best}: ${best[game!.id] || 0}`}</div>
            </div>

            {result ? (
              <div className={`${styles.result} ${styles['tier_' + result.tier]}`}>
                <p className={styles.resultKicker}>{game!.name}</p>
                <div className={styles.resultTier}>{t.tiers[result.tier]}</div>
                <div className={styles.resultScore}>
                  {result.score} <small>{game!.unit}</small>
                </div>
                <p className={styles.resultDetail}>{result.detail}</p>
                {result.isBest && <p className={styles.newBest}>★ {t.newBest}</p>}
                <div className={styles.resultActions}>
                  <button className={styles.btnGold} onClick={() => open(result.game, false)}>{t.again}</button>
                  <button className={styles.btnGhost} onClick={() => share(result)}>{t.share}</button>
                  <button className={styles.btnGhost} onClick={() => setView('menu')}>{t.back}</button>
                </div>
              </div>
            ) : view === 'friends' ? (
              <FriendsRoom key={roomCode || 'new'} lang={lang} game={friendsGame} onGame={setFriendsGame} initialCode={roomCode} onLeave={() => { setRoomCode(''); setView('menu'); }} />
            ) : showRules ? (
              <div className={`${styles.game} ${game!.dark ? styles.gameDark : ''}`}>
                <h3 className={styles.ledgerTitle}>{t.rules}</h3>
                <ol className={styles.rulesList}>
                  {game!.rules[lang].map((r) => <li key={r}>{r}</li>)}
                </ol>
                <button className={game!.dark ? styles.btnRed : styles.btnGold} onClick={() => setShowRules(false)}>
                  {view === 'traitor' || view === 'auction' ? L(lang, 'Play solo vs bots', 'बॉट्स के ख़िलाफ़ अकेले खेलें') : L(lang, 'I understand — begin', 'समझ गया — शुरू करें')}
                </button>
                {(view === 'traitor' || view === 'auction') && (
                  <button className={styles.btnGhost} onClick={() => { setFriendsGame(view); setRoomCode(''); setView('friends'); }}>
                    👥 {L(lang, 'Play with friends', 'दोस्तों के साथ खेलें')}
                  </button>
                )}
              </div>
            ) : view === 'cipher' ? (
              <CipherLock key={round} lang={lang} onEnd={end('cipher')} />
            ) : view === 'auction' ? (
              <BloodAuction key={round} lang={lang} onEnd={end('auction')} />
            ) : (
              <TraitorsTable key={round} lang={lang} onEnd={end('traitor')} />
            )}
          </div>
        )}

        <p className={styles.fine}>
          Practice scores are saved only on this device. Made by Darjeeling Web Studio for Khabar Darjeeling.
        </p>
      </div>
    </div>
  );
}

/* ─────────────────────────── Cipher Lock (logic) ─────────────────────────── */

const LOCKS = [
  { len: 4, max: 6, tries: 8 },
  { len: 4, max: 7, tries: 7 },
  { len: 5, max: 8, tries: 8 },
];
const CIPHER_TIME = 300;
const makeCode = (len: number, max: number) => shuffle(Array.from({ length: max }, (_, i) => i + 1)).slice(0, len);
function grade(guess: number[], code: number[]) {
  const exact = guess.filter((d, i) => code[i] === d).length;
  const common = guess.filter((d) => code.includes(d)).length;
  return { exact, partial: common - exact };
}
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function CipherLock({ lang, onEnd }: { lang: Lang; onEnd: EndFn }) {
  const [lock, setLock] = useState(0);
  const cfg = LOCKS[lock];
  const [code, setCode] = useState<number[]>(() => makeCode(LOCKS[0].len, LOCKS[0].max));
  const [rows, setRows] = useState<{ g: number[]; exact: number; partial: number }[]>([]);
  const [entry, setEntry] = useState<number[]>([]);
  const [crossed, setCrossed] = useState<number[]>([]);
  const [crossMode, setCrossMode] = useState(false);
  const [time, setTime] = useState(CIPHER_TIME);
  const [phase, setPhase] = useState<'play' | 'cracked' | 'failed'>('play');
  const [score, setScore] = useState(0);
  const [shake, setShake] = useState(false);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => setTime((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const timeUp = time === 0 && phase === 'play';
  const status = timeUp ? 'failed' : phase;

  const press = (d: number) => {
    if (status !== 'play') return;
    if (crossMode) {
      setCrossed((c) => (c.includes(d) ? c.filter((x) => x !== d) : [...c, d]));
      return;
    }
    if (entry.includes(d) || entry.length >= cfg.len) return;
    setEntry([...entry, d]);
  };

  const submit = () => {
    if (entry.length !== cfg.len || status !== 'play') return;
    const g = grade(entry, code);
    const next = [...rows, { g: entry, ...g }];
    setRows(next);
    setEntry([]);
    if (g.exact === cfg.len) {
      buzz([30, 30, 60]);
      const left = cfg.tries - next.length;
      setScore((s) => s + 100 + left * 15 + (lock === 2 ? time * 2 : 0));
      setPhase('cracked');
    } else if (next.length >= cfg.tries) {
      buzz(200);
      setPhase('failed');
    } else {
      buzz(15);
      setShake(true);
      window.setTimeout(() => setShake(false), 350);
    }
  };

  const nextLock = () => {
    const n = lock + 1;
    setLock(n);
    setCode(makeCode(LOCKS[n].len, LOCKS[n].max));
    setRows([]);
    setEntry([]);
    setCrossed([]);
    setCrossMode(false);
    setPhase('play');
  };

  const cleared = lock + (phase === 'cracked' ? 1 : 0);
  const done = status === 'failed' || (phase === 'cracked' && lock === 2);
  const endGame = () =>
    onEnd(
      score,
      (['out', 'ashylum', 'survived', 'leader'] as Tier[])[cleared],
      cleared === 3
        ? `All three locks cracked with ${fmt(time)} left on the clock.`
        : `You cracked ${cleared} of 3 locks. Lock ${['I', 'II', 'III'][lock]} was ${code.join(' ')}.`,
    );

  return (
    <div className={styles.game}>
      <div className={styles.hud}>
        <span>{L(lang, 'Lock', 'ताला')} <b>{['I', 'II', 'III'][lock]}</b>/III</span>
        <span className={`${styles.hudMid} ${time <= 30 ? styles.hudAlarm : ''}`}>⏱ {fmt(time)}</span>
        <span className={styles.hudRight}>{L(lang, 'Tries', 'प्रयास')} <b>{cfg.tries - rows.length}</b></span>
      </div>

      <div className={styles.slots}>
        {Array.from({ length: cfg.len }, (_, i) => (
          <span key={i} className={`${styles.slot} ${status !== 'play' ? styles.slotReveal : ''} ${shake ? styles.slotShake : ''}`}>
            {status !== 'play' ? code[i] : entry[i] ?? ''}
          </span>
        ))}
      </div>

      {status === 'play' && (
        <>
          <div className={styles.keypad} style={{ gridTemplateColumns: `repeat(${cfg.max <= 6 ? 3 : 4}, 1fr)` }}>
            {Array.from({ length: cfg.max }, (_, i) => i + 1).map((d) => (
              <button
                key={d}
                className={`${styles.key} ${crossed.includes(d) ? styles.keyCrossed : ''} ${entry.includes(d) ? styles.keyUsed : ''}`}
                onClick={() => press(d)}
                aria-label={`Digit ${d}${crossed.includes(d) ? ', crossed out' : ''}`}
              >
                {d}
              </button>
            ))}
          </div>
          <div className={styles.keyRow}>
            <button className={`${styles.btnGhost} ${crossMode ? styles.modeOn : ''}`} onClick={() => setCrossMode(!crossMode)} aria-pressed={crossMode}>
              ✕ {L(lang, 'mode', 'मोड')}
            </button>
            <button className={styles.btnGhost} onClick={() => setEntry(entry.slice(0, -1))} disabled={!entry.length} aria-label="Delete">⌫</button>
            <button className={styles.btnGold} onClick={submit} disabled={entry.length !== cfg.len}>
              {L(lang, 'Try', 'आज़माएँ')}
            </button>
          </div>
        </>
      )}

      {status === 'cracked' && (
        <>
          <p className={styles.outcome}>🔓 {L(lang, 'Lock cracked', 'ताला खुला')} · {score} pts</p>
          <button className={styles.btnGold} onClick={done ? endGame : nextLock}>
            {done ? L(lang, 'See your verdict', 'अपना फ़ैसला देखें') : L(lang, 'Next lock →', 'अगला ताला →')}
          </button>
        </>
      )}
      {status === 'failed' && (
        <>
          <p className={`${styles.outcome} ${styles.outcomeBad}`}>
            {timeUp ? L(lang, '⏱ Time is up', '⏱ समय समाप्त') : L(lang, '🔒 Out of tries', '🔒 प्रयास समाप्त')}
          </p>
          <button className={styles.btnRed} onClick={endGame}>{L(lang, 'See your verdict', 'अपना फ़ैसला देखें')}</button>
        </>
      )}

      {rows.length > 0 && (
        <ol className={styles.history}>
          {[...rows].reverse().map((r, i) => (
            <li key={rows.length - i}>
              <span className={styles.histNum}>{rows.length - i}</span>
              <span className={styles.histGuess}>{r.g.join(' ')}</span>
              <span className={styles.pegs} aria-label={`${r.exact} exact, ${r.partial} misplaced`}>
                {'●'.repeat(r.exact)}
                <span className={styles.pegHollow}>{'○'.repeat(r.partial)}</span>
                {r.exact + r.partial === 0 && <span className={styles.pegNone}>—</span>}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/* ─────────────────────────── Blood Auction (strategy) ─────────────────────────── */
// Rules live in lib/bloodAuction.ts, shared with the Worker that runs friend rooms.

function BloodAuction({ lang, onEnd }: { lang: Lang; onEnd: EndFn }) {
  const [s, setS] = useState<AuctionState>(() => soloAuction('You', rand, 0));
  const bid = (n: number) => {
    const next: AuctionState = structuredClone(s);
    submitBid(next, 0, n);
    resolveLot(next, rand, 0);
    const r = next.last!;
    buzz(r.winner === 0 ? [30, 30, 30] : r.cursed.includes(0) ? [150] : 20);
    setS(next);
  };
  const finish = () => {
    const rank = auctionStandings(s).indexOf(0) + 1;
    onEnd(s.pts[0], auctionTier(s, 0), `You finished #${rank} of 5 with ${s.pts[0]} points and ${s.chips[0]} chips unspent.`);
  };
  return <AuctionBoard view={auctionView(s, 0)} me={0} lang={lang} solo onBid={bid} onFinish={finish} />;
}

function AuctionBoard({
  view, me, lang, solo, busy, onBid, onFinish,
}: {
  view: AuctionView; me: number; lang: Lang; solo?: boolean; busy?: boolean;
  onBid: (n: number) => void; onFinish?: () => void;
}) {
  const [seen, setSeen] = useState(0); // lots whose results this player has looked at
  const [bid, setBid] = useState(0);
  const [now, setNow] = useState(0);
  const order = auctionStandings(view);
  const myRank = order.indexOf(me) + 1;
  const name = (i: number) => (i === me ? L(lang, 'You', 'आप') : view.seats[i].name);
  const isHuman = (i: number) => view.seats[i].bot === null;

  useEffect(() => {
    if (solo || view.phase !== 'play') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [solo, view.phase]);

  const last = view.last;
  const reveal = last && last.index >= seen ? last : null;
  const maxBid = view.chips[me] ?? 0;
  const step = (d: number) => setBid((b) => Math.max(0, Math.min(maxBid, b + d)));

  const table = (
    <table className={styles.table}>
      <thead>
        <tr>
          <th>{L(lang, 'Player', 'खिलाड़ी')}</th>
          <th>{L(lang, 'Pts', 'अंक')}</th>
          <th>{L(lang, 'Chips', 'चिप्स')}</th>
          <th>{reveal ? L(lang, 'Bid', 'बोली') : ''}</th>
        </tr>
      </thead>
      <tbody>
        {order.map((i) => (
          <tr key={i} className={i === me ? styles.trMe : ''}>
            <td>
              {view.seats[i].emoji} {name(i)}
              {isHuman(i) && i !== me && <small className={styles.tdDesc}>{L(lang, 'friend', 'दोस्त')}{!solo && view.phase === 'play' && !reveal && view.moved.includes(i) ? ' · ✓ ' + L(lang, 'sealed', 'लगाई') : ''}</small>}
              {view.phase === 'done' && !isHuman(i) && <small className={styles.tdDesc}>{AUCTION_BOTS[view.seats[i].bot!].desc}</small>}
            </td>
            <td>{view.pts[i]}</td>
            <td>{view.chips[i]}</td>
            <td className={reveal?.payers.includes(i) ? styles.tdPaid : ''}>
              {reveal ? `${reveal.bids[i]}${reveal.payers.includes(i) ? ' 🩸' : ''}` : ''}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );

  const lotCard = (lot: Lot) => (
    <div className={`${styles.lot} ${lot.cursed ? styles.lotCursed : ''}`}>
      <span className={styles.lotLabel}>{lot.cursed ? L(lang, '☠ Cursed lot', '☠ शापित लॉट') : L(lang, 'Lot value', 'लॉट मूल्य')}</span>
      <span className={styles.lotValue}>{lot.v > 0 ? '+' : ''}{lot.v}</span>
      <span className={styles.lotRule}>
        {lot.cursed
          ? L(lang, 'Everyone pays. Lowest bid takes the curse.', 'सब चुकाते हैं। सबसे कम बोली को शाप।')
          : L(lang, 'Top bid wins. Top two both pay.', 'सबसे ऊँची बोली जीतती है। शीर्ष दो चुकाते हैं।')}
      </span>
    </div>
  );

  const hud = (lotNo: number, extra?: string) => (
    <div className={styles.hud}>
      <span>{L(lang, 'Lot', 'लॉट')} <b>{lotNo}/{view.totalLots}</b></span>
      <span className={styles.hudMid}>{extra ?? `#${myRank}`}</span>
      <span className={styles.hudRight}><b>{view.chips[me]}</b> {L(lang, 'chips', 'चिप्स')}</span>
    </div>
  );

  // 1. Results of the lot that just closed.
  if (reveal) {
    const lot = reveal.lot;
    let outcome: string;
    let bad = false;
    if (lot.cursed) {
      bad = reveal.cursed.includes(me);
      outcome = bad
        ? L(lang, `☠ You take the curse (${lot.v})`, `☠ आपको शाप मिला (${lot.v})`)
        : `☠ ${reveal.cursed.map(name).join(', ')} ${L(lang, reveal.cursed.length === 1 ? 'takes the curse' : 'take the curse', 'को शाप मिला')}`;
    } else if (reveal.winner === null) {
      bad = reveal.payers.includes(me);
      outcome = reveal.payers.length ? L(lang, 'Tie at the top — nobody wins, they still pay', 'बराबरी — कोई नहीं जीता') : L(lang, 'No bids', 'कोई बोली नहीं');
    } else if (reveal.winner === me) {
      outcome = L(lang, `You win +${lot.v}`, `आप जीते +${lot.v}`);
    } else {
      bad = reveal.payers.includes(me);
      outcome = `${view.seats[reveal.winner].emoji} ${name(reveal.winner)} ${L(lang, 'wins', 'जीता')} +${lot.v}${bad ? L(lang, ' — you paid as runner-up', ' — आपने दूसरे स्थान पर चुकाया') : ''}`;
    }
    const ended = view.phase === 'done';
    return (
      <div className={`${styles.game} ${styles.gameDark}`}>
        {hud(reveal.index + 1, L(lang, 'Bids open', 'बोलियाँ खुलीं'))}
        {lotCard(lot)}
        <p className={`${styles.outcome} ${bad ? styles.outcomeBad : ''}`}>{outcome}</p>
        <button
          className={styles.btnGold}
          onClick={() => {
            setBid(0);
            setSeen(reveal.index + 1);
          }}
        >
          {ended ? L(lang, 'Final standings', 'अंतिम स्थिति') : L(lang, 'Next lot', 'अगला लॉट')}
        </button>
        {table}
      </div>
    );
  }

  // 2. Final standings.
  if (view.phase === 'done') {
    const tier = auctionTier(view, me);
    return (
      <div className={`${styles.game} ${styles.gameDark}`}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Final standings', 'अंतिम स्थिति')}</h3>
        {table}
        <p className={styles.note}>{L(lang, '1st leads · 2nd survives · 3rd falls to the Ashylum · 4th and 5th are out.', '1 = नेता · 2 = बच गए · 3 = ऐशाइलम · 4, 5 = बाहर।')}</p>
        {onFinish ? (
          <button className={styles.btnGold} onClick={onFinish}>{L(lang, 'See your verdict', 'अपना फ़ैसला देखें')}</button>
        ) : (
          <p className={`${styles.outcome} ${tier === 'out' || tier === 'ashylum' ? styles.outcomeBad : ''}`}>{T[lang].tiers[tier]}</p>
        )}
      </div>
    );
  }

  if (!view.lot) return null;
  const left = Math.max(0, Math.ceil((view.roundStartedAt + BID_TIMEOUT_MS - now) / 1000));
  const waitingFor = view.seats.map((_, i) => i).filter((i) => isHuman(i) && i !== me && !view.moved.includes(i));

  // 3. Bid on the current lot.
  return (
    <div className={`${styles.game} ${styles.gameDark}`}>
      {hud(view.index + 1, !solo && now > 0 ? `⏱ ${left}s` : undefined)}
      {lotCard(view.lot)}
      <div className={styles.lotsLeft} aria-label="Lots still to come">
        {view.upcoming.map((l, i) => (
          <span key={i} className={`${styles.lotChip} ${l.cursed ? styles.lotChipCursed : ''}`}>{l.cursed ? '☠' : l.v}</span>
        ))}
        {view.upcoming.length === 0 && <span className={styles.note}>{L(lang, 'Final lot', 'अंतिम लॉट')}</span>}
      </div>

      {view.myBid !== null ? (
        <p className={styles.note}>
          🩸 {L(lang, `Bid sealed: ${view.myBid}.`, `बोली लगाई: ${view.myBid}।`)}{' '}
          {waitingFor.length ? L(lang, `Waiting for ${waitingFor.map(name).join(', ')}…`, `${waitingFor.map(name).join(', ')} का इंतज़ार…`) : L(lang, 'Opening bids…', 'बोलियाँ खुल रही हैं…')}
        </p>
      ) : (
        <>
          <div className={styles.bidBox}>
            <button className={styles.stepBtn} onClick={() => step(-5)} aria-label="Minus 5">−5</button>
            <button className={styles.stepBtn} onClick={() => step(-1)} aria-label="Minus 1">−1</button>
            <span className={styles.bidValue}>{Math.min(bid, maxBid)}</span>
            <button className={styles.stepBtn} onClick={() => step(1)} aria-label="Plus 1">+1</button>
            <button className={styles.stepBtn} onClick={() => step(5)} aria-label="Plus 5">+5</button>
          </div>
          <input
            type="range"
            min={0}
            max={maxBid}
            value={Math.min(bid, maxBid)}
            onChange={(e) => setBid(Number(e.target.value))}
            className={styles.range}
            aria-label="Your bid"
          />
          <button className={styles.btnRed} disabled={busy} onClick={() => onBid(Math.min(bid, maxBid))}>{L(lang, 'Seal bid', 'बोली लगाएँ')}</button>
        </>
      )}
      {table}
    </div>
  );
}

/* ─────────────────────────── Traitor's Table (social) ─────────────────────────── */
// Rules live in lib/traitorsTable.ts, shared with the Worker that runs friend rooms.

const ME = 0; // in a solo game you are seat 0
const API = process.env.NEXT_PUBLIC_ASHYLUM_API || 'https://khabar-worker.limbunowan1234.workers.dev/ashylum';
const ROOM_KEY = 'ashylum-room';
const sign = (n: number) => (n > 0 ? '+' : '') + n;

function TraitorsTable({ lang, onEnd }: { lang: Lang; onEnd: EndFn }) {
  const [s, setS] = useState<TableState>(() => soloTable('You', rand, 0));
  const move = (m: Move | null) => {
    const next: TableState = structuredClone(s);
    if (m) submitMove(next, ME, m);
    resolveRound(next, rand, 0);
    buzz(m === 'B' ? [40, 30, 40] : 25);
    setS(next);
  };
  const finish = () => {
    const rank = standings(s).indexOf(ME) + 1;
    const tier = tierOf(s, ME);
    onEnd(
      s.pts[ME],
      tier,
      !s.alive.includes(ME)
        ? `You were cut after round ${CUT_AFTER} with ${s.pts[ME]} points. The table decided you were the weakest.`
        : `You finished #${rank} of 6 with ${s.pts[ME]} points, trusting ${trustPct(s.rep[ME])}% of the time.`,
    );
  };
  return <TableBoard view={viewFor(s, ME)} me={ME} lang={lang} solo onMove={move} onFinish={finish} />;
}

const trustPct = (r: Move[]) => (r.length ? Math.round((r.filter((x) => x === 'T').length / r.length) * 100) : 0);

function TableBoard({
  view, me, lang, solo, onMove, onFinish, busy,
}: {
  view: TableView; me: number; lang: Lang; solo?: boolean; busy?: boolean;
  onMove: (m: Move | null) => void; onFinish?: () => void;
}) {
  const [seen, setSeen] = useState(0);
  const [now, setNow] = useState(0);
  const stand = standings(view);
  const seat = (i: number) => view.seats[i];
  const name = (i: number) => (i === me ? L(lang, 'You', 'आप') : seat(i).name);
  const emoji = (i: number) => seat(i).emoji;
  const isHuman = (i: number) => seat(i).bot === null;
  const opp = view.phase === 'play' ? opponentOf(view, me) : null;
  const alive = view.alive.includes(me);

  useEffect(() => {
    if (solo || view.phase !== 'play') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [solo, view.phase]);

  const mini = (
    <div className={styles.mini}>
      {stand.map((i, k) => (
        <span key={i} className={`${styles.miniItem} ${i === me ? styles.me : ''} ${k >= stand.length - (view.round <= CUT_AFTER && view.phase === 'play' ? 1 : 2) ? styles.danger : ''}`}>
          {emoji(i)} {view.pts[i]}
        </span>
      ))}
    </div>
  );
  const moveIcon = (m: Move) => (m === 'T' ? '🤝' : '🗡');

  // 1. Results of the round that just finished.
  const last = view.last;
  if (last && last.round > seen) {
    const mine = last.results.find((r) => r.a === me || r.b === me);
    const my = mine ? (mine.a === me ? { m: mine.ma, o: mine.b, om: mine.mb } : { m: mine.mb, o: mine.a, om: mine.ma }) : null;
    const gain = my ? PAY[my.m + my.om] : null;
    const cutMe = last.cut === me;
    return (
      <div className={`${styles.game} ${last.cut !== null ? styles.gameDark : ''}`}>
        <div className={styles.hud}>
          <span>{L(lang, 'Round', 'राउंड')} <b>{last.round}/{ROUNDS}</b></span>
          <span className={styles.hudMid}>{L(lang, 'Results', 'नतीजे')}</span>
          <span className={styles.hudRight}><b>{view.pts[me] ?? 0}</b> pts</span>
        </div>
        {my && gain && (
          <>
            <div className={styles.faceoff}>
              <div className={styles.face}>
                <span className={styles.faceEmoji}>{emoji(me)}</span>
                <span>{name(me)}</span>
                <span className={my.m === 'T' ? styles.moveT : styles.moveB}>{moveIcon(my.m)} {my.m === 'T' ? 'Trust' : 'Betray'}</span>
              </div>
              <span className={styles.vs}>VS</span>
              <div className={styles.face}>
                <span className={styles.faceEmoji}>{emoji(my.o)}</span>
                <span>{name(my.o)}</span>
                <span className={my.om === 'T' ? styles.moveT : styles.moveB}>{moveIcon(my.om)} {my.om === 'T' ? 'Trust' : 'Betray'}</span>
              </div>
            </div>
            <p className={`${styles.outcome} ${gain[0] < 0 ? styles.outcomeBad : ''}`}>
              {sign(gain[0])} {L(lang, 'for you', 'आपको')} · {sign(gain[1])} {name(my.o)}
            </p>
          </>
        )}
        <ul className={styles.others}>
          {last.results.filter((r) => r !== mine).map((r) => (
            <li key={r.a}>{emoji(r.a)} {name(r.a)} {moveIcon(r.ma)} · {moveIcon(r.mb)} {name(r.b)} {emoji(r.b)}</li>
          ))}
          {last.bye !== null && <li>{emoji(last.bye)} {name(last.bye)} {L(lang, 'sat out', 'बाहर बैठे')}</li>}
        </ul>
        {last.cut !== null && (
          <div className={styles.cutCard}>
            <span className={styles.lotLabel}>{L(lang, 'The Cut', 'कटौती')}</span>
            <span className={styles.faceEmoji}>{emoji(last.cut)}</span>
            <strong>{name(last.cut)}</strong>
            <span className={styles.rep}>{view.pts[last.cut]} pts · {L(lang, 'eliminated', 'बाहर')}</span>
          </div>
        )}
        <button
          className={cutMe ? styles.btnRed : styles.btnGold}
          onClick={() => (cutMe && solo && onFinish ? onFinish() : setSeen(last.round))}
        >
          {cutMe && solo ? L(lang, 'See your verdict', 'अपना फ़ैसला देखें') : view.phase === 'done' ? L(lang, 'Final table', 'अंतिम तालिका') : L(lang, 'Next round', 'अगला राउंड')}
        </button>
        {mini}
      </div>
    );
  }

  // 2. Final table.
  if (view.phase === 'done') {
    const tier = !alive ? 'out' : (['leader', 'survived', 'survived', 'ashylum'] as Tier[])[stand.indexOf(me)] ?? 'out';
    return (
      <div className={styles.game}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Final table', 'अंतिम तालिका')}</h3>
        <ol className={styles.ledger}>
          {stand.map((i, k) => (
            <li key={i} className={`${i === me ? styles.me : ''} ${k >= 4 ? styles.outRow : ''}`}>
              <span className={styles.lRank}>{k + 1}</span>
              <span className={styles.lName}>{emoji(i)} {name(i)}</span>
              <span className={styles.lPersona}>
                {isHuman(i) ? `${trustPct(view.rep[i])}% ${L(lang, 'trust', 'भरोसा')}` : BOTS[seat(i).bot!].persona}
              </span>
              <span className={styles.lPts}>{view.pts[i]}</span>
            </li>
          ))}
        </ol>
        <p className={styles.note}>{L(lang, 'Personalities revealed. 5th and 6th are eliminated.', 'व्यक्तित्व उजागर। 5वें और 6वें बाहर।')}</p>
        {onFinish ? (
          <button className={styles.btnGold} onClick={onFinish}>{L(lang, 'See your verdict', 'अपना फ़ैसला देखें')}</button>
        ) : (
          <p className={`${styles.outcome} ${tier === 'out' || tier === 'ashylum' ? styles.outcomeBad : ''}`}>{T[lang].tiers[tier]}</p>
        )}
      </div>
    );
  }

  // 3. Cut, now watching.
  if (!alive) {
    return (
      <div className={`${styles.game} ${styles.gameDark}`}>
        <p className={`${styles.outcome} ${styles.outcomeBad}`}>{L(lang, 'You were cut. Watching the table…', 'आप बाहर हैं। तालिका देख रहे हैं…')}</p>
        <p className={styles.note}>{L(lang, 'Round', 'राउंड')} {view.round}/{ROUNDS}</p>
        {mini}
      </div>
    );
  }

  const left = Math.max(0, Math.ceil((view.roundStartedAt + MOVE_TIMEOUT_MS - now) / 1000));
  const waitingFor = view.seats.map((_, i) => i).filter((i) => isHuman(i) && i !== me && opponentOf(view, i) !== null && !view.moved.includes(i));
  const line = opp !== null ? view.lines[opp] : null;

  // 4. Choose.
  return (
    <div className={styles.game}>
      <div className={styles.hud}>
        <span>{L(lang, 'Round', 'राउंड')} <b>{view.round}/{ROUNDS}</b></span>
        <span className={styles.hudMid}>
          {!solo && now > 0 ? `⏱ ${left}s` : view.round <= CUT_AFTER ? L(lang, `Cut after ${CUT_AFTER}`, `${CUT_AFTER} के बाद कटौती`) : L(lang, 'Final stretch', 'अंतिम दौर')}
        </span>
        <span className={styles.hudRight}><b>{view.pts[me]}</b> pts · #{stand.indexOf(me) + 1}</span>
      </div>

      {opp === null ? (
        <>
          <p className={styles.outcome}>{L(lang, 'You sit out this round. Watch the table.', 'इस राउंड आप बाहर बैठे हैं। तालिका देखें।')}</p>
          {solo ? (
            <button className={styles.btnGold} onClick={() => onMove(null)}>{L(lang, 'Run the round', 'राउंड चलाएँ')}</button>
          ) : (
            <p className={styles.note}>{L(lang, 'Waiting for the others to choose…', 'बाकी के चुनने का इंतज़ार…')}</p>
          )}
        </>
      ) : (
        <>
          <div className={styles.faceoff}>
            <div className={styles.face}>
              <span className={styles.faceEmoji}>{emoji(me)}</span>
              <span>{name(me)}</span>
              {view.myMove && <span className={view.myMove === 'T' ? styles.moveT : styles.moveB}>{moveIcon(view.myMove)} {L(lang, 'locked in', 'तय')}</span>}
            </div>
            <span className={styles.vs}>VS</span>
            <div className={styles.face}>
              <span className={styles.faceEmoji}>{emoji(opp)}</span>
              <span>{name(opp)}{isHuman(opp) && <small className={styles.tdDesc}>{L(lang, 'friend', 'दोस्त')}</small>}</span>
              <span className={styles.repIcons} aria-label="Last public moves">
                {view.rep[opp].length ? view.rep[opp].slice(-5).map((x, i) => <span key={i}>{moveIcon(x)}</span>) : L(lang, 'no record', 'कोई रिकॉर्ड नहीं')}
              </span>
            </div>
          </div>
          {!view.myMove && (
            <p className={styles.bubble}>
              {line
                ? `“${lang === 'en' ? line[0] : line[1]}”`
                : L(lang, 'A real friend. Message them, make a deal — or don’t.', 'असली दोस्त। संदेश भेजें, सौदा करें — या नहीं।')}
            </p>
          )}
          {view.myMove ? (
            <p className={styles.note}>
              {waitingFor.length
                ? L(lang, `Waiting for ${waitingFor.map(name).join(', ')}…`, `${waitingFor.map(name).join(', ')} का इंतज़ार…`)
                : L(lang, 'Revealing…', 'खुल रहा है…')}
            </p>
          ) : (
            <>
              <p className={styles.note}>
                {L(lang, 'Both trust +3 · Betray a truster +5 / −2 · Both betray −2', 'दोनों भरोसा +3 · धोखा +5 / −2 · दोनों धोखा −2')}
              </p>
              <div className={styles.choiceRow}>
                <button className={styles.btnTrust} onClick={() => onMove('T')} disabled={busy}>🤝 {L(lang, 'Trust', 'भरोसा')}</button>
                <button className={styles.btnBetray} onClick={() => onMove('B')} disabled={busy}>🗡 {L(lang, 'Betray', 'धोखा')}</button>
              </div>
            </>
          )}
        </>
      )}
      {mini}
    </div>
  );
}


/* ─────────────────────────── Friend rooms ─────────────────────────── */

interface RoomAuth { code: string; token: string; seat: number }
type FriendsGame = 'traitor' | 'auction';
type RoomView = TableView | AuctionView;
const isAuctionView = (v: RoomView): v is AuctionView => (v as AuctionView).game === 'auction';

async function api<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(API + path, {
    method: init?.method ?? 'GET',
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || 'Network error');
  return data as T;
}

const roomLink = (code: string) => `https://khabardarjeeling.in/play/ashylum?room=${code}`;

function FriendsRoom({
  lang, game: initialGame, onGame, initialCode, onLeave,
}: { lang: Lang; game: FriendsGame; onGame: (g: FriendsGame) => void; initialCode: string; onLeave: () => void }) {
  const [game, setGame] = useState<FriendsGame>(initialGame);
  const [auth, setAuth] = useState<RoomAuth | null>(null);
  const [view, setView] = useState<RoomView | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  // Rejoin a room this browser already has a seat in.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null') as RoomAuth | null;
        if (saved && (!initialCode || saved.code === initialCode)) setAuth(saved);
        const savedName = localStorage.getItem(ROOM_KEY + '-name') || '';
        setName((n) => n || savedName); // never overwrite what was already typed
      } catch { /* ignore */ }
    });
    return () => cancelAnimationFrame(id);
  }, [initialCode]);

  // Keep the page title in step with the room's game (a joined link can be either).
  const roomGame: FriendsGame | null = view ? (isAuctionView(view) ? 'auction' : 'traitor') : null;
  useEffect(() => {
    if (roomGame) onGame(roomGame);
  }, [roomGame, onGame]);

  // Poll the room.
  useEffect(() => {
    if (!auth) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ seat: number | null; view: RoomView }>(`/rooms/${auth.code}?token=${auth.token}`);
        if (!stop) setView(r.view);
      } catch (e) {
        if (!stop && (e as Error).message === 'Room not found') {
          localStorage.removeItem(ROOM_KEY);
          setAuth(null);
          setError(L(lang, 'That room has closed.', 'वह कमरा बंद हो गया।'));
        }
      }
    };
    tick();
    const id = window.setInterval(() => document.visibilityState === 'visible' && tick(), 2000);
    return () => { stop = true; clearInterval(id); };
  }, [auth, lang]);

  const enter = async (path: string) => {
    setBusy(true);
    setError('');
    try {
      localStorage.setItem(ROOM_KEY + '-name', name);
      const r = await api<RoomAuth & { view: RoomView }>(path, { method: 'POST', body: { name, game } });
      const a = { code: r.code, token: r.token, seat: r.seat };
      localStorage.setItem(ROOM_KEY, JSON.stringify(a));
      window.history.replaceState(null, '', `?room=${r.code}`);
      setAuth(a);
      setView(r.view);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const post = async (path: string, body: Record<string, unknown>) => {
    if (!auth) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ view: RoomView }>(`/rooms/${auth.code}/${path}`, { method: 'POST', body: { token: auth.token, ...body } });
      setView(r.view);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const leave = () => {
    localStorage.removeItem(ROOM_KEY);
    window.history.replaceState(null, '', window.location.pathname);
    onLeave();
  };

  const invite = async () => {
    if (!auth) return;
    const text = view && isAuctionView(view)
      ? `Join my Ashylum Blood Auction. 100 chips each — try to outbid me. Room ${auth.code}`
      : `Join my Ashylum table — Traitor's Table. Trust me… or don't. Room ${auth.code}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Ashylum', text, url: roomLink(auth.code) }); return; } catch { /* cancelled */ }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + roomLink(auth.code)), '_blank', 'noopener');
  };
  const copy = async () => {
    if (!auth) return;
    try { await navigator.clipboard.writeText(roomLink(auth.code)); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const err = error && <p className={`${styles.note} ${styles.outcomeBad}`}>{error}</p>;

  // Not in a room yet: create or join.
  if (!auth) {
    return (
      <div className={styles.game}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Play with friends', 'दोस्तों के साथ खेलें')}</h3>
        {!initialCode && (
          <div className={styles.keyRow} style={{ gridTemplateColumns: '1fr 1fr' }} role="radiogroup" aria-label="Game">
            {(['auction', 'traitor'] as FriendsGame[]).map((g) => (
              <button key={g} role="radio" aria-checked={game === g} className={`${styles.btnGhost} ${game === g ? styles.modeOn : ''}`} onClick={() => { setGame(g); onGame(g); }}>
                {g === 'auction' ? '🩸 Blood Auction' : "🗡️ Traitor's Table"}
              </button>
            ))}
          </div>
        )}
        <p className={styles.note}>
          {initialCode
            ? L(lang, 'Your friend invited you. Pick a nickname — no login.', 'आपके दोस्त ने बुलाया है। उपनाम चुनें — कोई लॉगिन नहीं।')
            : game === 'auction'
              ? L(lang, 'Up to 5 players, each on their own phone. Empty seats are filled by bots. No login.', '5 खिलाड़ी तक, हर कोई अपने फ़ोन पर। खाली सीटों पर बॉट। कोई लॉगिन नहीं।')
              : L(lang, 'Up to 7 players, each on their own phone. Empty seats are filled by bots. No login.', '7 खिलाड़ी तक, हर कोई अपने फ़ोन पर। खाली सीटों पर बॉट। कोई लॉगिन नहीं।')}
        </p>
        <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder={L(lang, 'Your nickname', 'आपका उपनाम')} aria-label="Your nickname" />
        {initialCode ? (
          <button className={styles.btnGold} disabled={busy || !name.trim()} onClick={() => enter(`/rooms/${initialCode}/join`)}>
            {L(lang, `Join room ${initialCode}`, `कमरा ${initialCode} में जुड़ें`)}
          </button>
        ) : (
          <>
            <button className={styles.btnGold} disabled={busy || !name.trim()} onClick={() => enter('/rooms')}>
              {L(lang, 'Create a room', 'कमरा बनाएँ')}
            </button>
            <div className={styles.joinRow}>
              <input className={styles.input} value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder={L(lang, 'Room code', 'कमरा कोड')} aria-label="Room code" />
              <button className={styles.btnGhost} disabled={busy || !name.trim() || code.length !== 6} onClick={() => enter(`/rooms/${code}/join`)}>
                {L(lang, 'Join', 'जुड़ें')}
              </button>
            </div>
          </>
        )}
        {err}
      </div>
    );
  }

  if (!view) return <div className={styles.game}><p className={styles.note}>{L(lang, 'Connecting…', 'जुड़ रहे हैं…')}</p>{err}</div>;

  // Lobby.
  if (view.phase === 'lobby') {
    const host = auth.seat === 0;
    const seats = isAuctionView(view) ? AUCTION_SEATS : 7;
    return (
      <div className={styles.game}>
        <p className={styles.lotLabel} style={{ textAlign: 'center' }}>
          {isAuctionView(view) ? '🩸 Blood Auction' : "🗡️ Traitor's Table"} · {L(lang, 'Room code', 'कमरा कोड')}
        </p>
        <div className={styles.roomCode}>{auth.code}</div>
        <div className={styles.keyRow} style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button className={styles.btnGold} onClick={invite}>📲 {L(lang, 'Invite friends', 'दोस्तों को बुलाएँ')}</button>
          <button className={styles.btnGhost} onClick={copy}>{copied ? '✓' : '🔗'} {L(lang, 'Copy link', 'लिंक कॉपी')}</button>
        </div>
        <ol className={styles.ledger}>
          {Array.from({ length: seats }, (_, i) => view.seats[i]).map((p, i) => (
            <li key={i} className={i === auth.seat ? styles.me : ''}>
              <span className={styles.lRank}>{i + 1}</span>
              <span className={styles.lName}>{p ? `${p.emoji} ${p.name}` : L(lang, '— open seat —', '— खाली सीट —')}</span>
              <span className={styles.lPersona}>{p ? (i === 0 ? L(lang, 'host', 'होस्ट') : L(lang, 'friend', 'दोस्त')) : L(lang, 'a bot if nobody joins', 'कोई न जुड़े तो बॉट')}</span>
              <span className={styles.lPts} />
            </li>
          ))}
        </ol>
        {host ? (
          <button className={styles.btnRed} disabled={busy || view.seats.length < 2} onClick={() => post('start', {})}>
            {view.seats.length < 2 ? L(lang, 'Waiting for a friend to join…', 'किसी दोस्त के जुड़ने का इंतज़ार…') : L(lang, `Start with ${view.seats.length} players + ${seats - view.seats.length} bots`, `${view.seats.length} खिलाड़ी + ${seats - view.seats.length} बॉट के साथ शुरू`)}
          </button>
        ) : (
          <p className={styles.note}>{L(lang, 'Waiting for the host to start…', 'होस्ट के शुरू करने का इंतज़ार…')}</p>
        )}
        {err}
        <button className={styles.backBtn} onClick={leave}>{L(lang, 'Leave room', 'कमरा छोड़ें')}</button>
      </div>
    );
  }

  return (
    <>
      <p className={styles.note} style={{ marginBottom: 10 }}>{L(lang, 'Room', 'कमरा')} <b>{auth.code}</b></p>
      {isAuctionView(view) ? (
        <AuctionBoard view={view} me={auth.seat} lang={lang} busy={busy} onBid={(n) => post('move', { bid: n, round: view.index })} />
      ) : (
        <TableBoard view={view} me={auth.seat} lang={lang} busy={busy} onMove={(m) => m && post('move', { move: m, round: view.round })} />
      )}
      {err}
      {view.phase === 'done' && (
        <div className={styles.resultActions}>
          <button className={styles.btnGhost} onClick={leave}>{L(lang, 'Leave room', 'कमरा छोड़ें')}</button>
        </div>
      )}
    </>
  );
}
