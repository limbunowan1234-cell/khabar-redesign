'use client';

import { useCallback, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import Link from 'next/link';
import styles from './outwit.module.css';
import { bebas } from '@/lib/ashylumFont';
import { RoomTalk, useRoomTalk, type TalkReply } from './RoomTalk';
import {
  BOTS, CUT_AFTER, MOVE_TIMEOUT_MS, PAY, ROUNDS, opponentOf, resolveRound, soloTable, standings, submitMove, tierOf, viewFor,
  type Move, type TableState, type TableView,
} from '@/lib/traitorsTable';
import {
  AUCTION_BOTS, AUCTION_SEATS, BID_TIMEOUT_MS, auctionStandings, auctionTier, auctionView, resolveLot, soloAuction, submitBid,
  type AuctionState, type AuctionView, type Lot,
} from '@/lib/bloodAuction';
import {
  N as WN, TURN_LIMIT as WALL_TURNS, WALL_MOVE_TIMEOUT_MS, apply as applyWall, blocked as blockedW, botAction, estimate, newWallGame,
  pass as passWall, canAct, reach, territory, wallOptions, type Action as WallAction, type Dir as WDir, type Side, type WallRoom, type WallState,
} from '@/lib/wallSiege';

type GameId = 'cipher' | 'knight' | 'auction' | 'walls' | 'traitor';
type Lang = 'en' | 'hi';
type Tier = 'leader' | 'survived' | 'ashylum' | 'out';
interface Result { game: GameId; score: number; tier: Tier; detail: string; isBest: boolean; posted?: Posted | null }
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
    tagline: 'Outthink. Outplay. Outlast.',
    sub: 'Five hard trials. Free, no login, no votes — only results. Most players are eliminated on their first try.',
    choose: 'Choose your trial',
    best: 'Best',
    play: 'Enter',
    again: 'Play again',
    back: 'All games',
    share: 'Share result',
    rules: 'Rules',
    season: 'The full 5-day season is coming',
    seasonText: '24 players. A Main Match every day. The bottom fall into the Pit. The Day Leader brings one back. Practise now and be ready.',
    tiers: { leader: 'Day Leader', survived: 'Survived', ashylum: 'Into the Pit', out: 'Eliminated' } as Record<Tier, string>,
    newBest: 'New personal best',
  },
  hi: {
    tagline: 'सोचो तेज़। खेलो बेहतर। टिके रहो।',
    sub: 'पाँच कठिन परीक्षाएँ। मुफ़्त, न लॉगिन, न वोट — सिर्फ़ नतीजे। ज़्यादातर खिलाड़ी पहली बार में बाहर हो जाते हैं।',
    choose: 'अपनी परीक्षा चुनें',
    best: 'सर्वश्रेष्ठ',
    play: 'प्रवेश',
    again: 'फिर खेलें',
    back: 'सभी खेल',
    share: 'नतीजा साझा करें',
    rules: 'नियम',
    season: 'पूरा 5-दिन का सीज़न आ रहा है',
    seasonText: '24 खिलाड़ी। हर दिन मुख्य मुकाबला। नीचे वाले गड्ढे में गिरते हैं। दिन का नेता एक को वापस लाता है। अभी अभ्यास करें।',
    tiers: { leader: 'दिन का नेता', survived: 'बच गए', ashylum: 'गड्ढे में', out: 'बाहर' } as Record<Tier, string>,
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
        '3 locks = Day Leader · 2 = Survived · 1 = the Pit · 0 = Eliminated.',
      ],
      hi: [
        'हर ताले में अलग-अलग अंकों का कोड है (दोहराव नहीं)।',
        '● = सही अंक, सही जगह। ○ = सही अंक, ग़लत जगह।',
        'ताला I: 1–6 से 4 अंक, 8 प्रयास। II: 1–7 से 4, 7 प्रयास। III: 1–8 से 5, 8 प्रयास।',
        'तीनों के लिए एक 5 मिनट की घड़ी।',
        '3 ताले = दिन का नेता · 2 = बच गए · 1 = गड्ढा · 0 = बाहर।',
      ],
    },
  },
  {
    id: 'knight',
    icon: '♞',
    name: "Knight's Tour",
    unit: 'pts',
    skill: { en: 'Logic · Planning', hi: 'तर्क · योजना' },
    blurb: { en: 'Jump the knight to every square exactly once — 6×6, 7×7 or 8×8. One wrong jump and you are trapped.', hi: 'घोड़े को हर खाने पर सिर्फ़ एक बार ले जाएँ — 6×6, 7×7 या 8×8।' },
    rules: {
      en: [
        'Choose a board: 6×6, 7×7 or 8×8. Tap any square to place your knight.',
        'The knight moves in an L: two squares one way, one square to the side. Glowing dots show where it can jump.',
        'It can never land on a square it has already visited. Visit every square to finish the tour.',
        'If no jump is left, you are trapped. You have 3 undos and a clock (3, 5 or 8 minutes).',
        '10 points per square, +200 and your time left for a full tour. Full tour = Day Leader · 80% = Survived · 55% = the Pit.',
      ],
      hi: [
        'बोर्ड चुनें: 6×6, 7×7 या 8×8। घोड़ा रखने के लिए कोई खाना दबाएँ।',
        'घोड़ा L आकार में चलता है: दो खाने एक ओर, एक खाना बगल में।',
        'देखे हुए खाने पर दोबारा नहीं जा सकते। सब खाने देखें।',
        'चाल न बचे तो आप फँस गए। 3 बार वापस ले सकते हैं, और घड़ी चल रही है।',
        'हर खाना 10 अंक, पूरा दौरा +200। पूरा = नेता · 80% = बच गए · 55% = गड्ढा।',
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
        'You see every lot left and every rival’s chips — but rivals’ points stay hidden until the end. Finish 1st to lead, 2nd survives, 3rd falls into the Pit.',
      ],
      hi: [
        'सबके पास 100 चिप्स। बची चिप्स का कोई मूल्य नहीं — सिर्फ़ अंक गिने जाते हैं।',
        'सामान्य लॉट: सबसे ऊँची बोली जीतती है। विजेता और दूसरे स्थान वाला दोनों भुगतान करते हैं।',
        'सबसे ऊँची बोली बराबर हो तो कोई नहीं जीतता — फिर भी सब भुगतान करते हैं।',
        '☠ शापित लॉट (−8): सब भुगतान करते हैं, सबसे कम बोली वाले को शाप मिलता है।',
        'पहला = नेता, दूसरा = बच गए, तीसरा = गड्ढा।',
      ],
    },
  },
  {
    id: 'walls',
    icon: '🧱',
    name: 'Wall Siege',
    dark: false,
    unit: 'sq',
    skill: { en: 'Strategy · Territory', hi: 'रणनीति · क्षेत्र' },
    blurb: { en: 'Move, then build a wall. Box the bot out and claim the biggest land. One Breach hammer per game.', hi: 'चलें, फिर दीवार बनाएँ। बॉट को घेरें और सबसे बड़ी ज़मीन लें।' },
    rules: {
      en: [
        'A 7×7 field. You have two ◆ pieces, the bot has two ●.',
        'Your turn: move one piece up to 2 steps (it can turn, but not pass walls or pieces), then build a wall on one side of the square it stopped on.',
        'Once per game you can Breach: knock down a wall next to that square instead of building one.',
        'When no walled area holds pieces of both sides, the siege is sealed. Every area with only your pieces is your land.',
        'Most land wins. Win by 8+ = Day Leader · win or draw = Survived · lose by up to 6 = the Pit.',
      ],
      hi: [
        '7×7 मैदान। आपके दो ◆ मोहरे, बॉट के दो ●।',
        'आपकी चाल: एक मोहरा 2 कदम तक चलाएँ, फिर उस खाने की एक तरफ़ दीवार बनाएँ।',
        'खेल में एक बार दीवार तोड़ सकते हैं।',
        'जब कोई घिरा इलाका दोनों के मोहरे न रखे, खेल खत्म। आपके मोहरों वाला इलाका आपकी ज़मीन।',
        'ज़्यादा ज़मीन जीतती है। 8+ से जीत = नेता · जीत/बराबरी = बच गए · 6 तक हार = गड्ढा।',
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
        'After round 5 the lowest player is cut. After round 10: 1st leads, 2nd–3rd survive, 4th falls into the Pit.',
      ],
      hi: [
        'हर राउंड आप एक प्रतिद्वंद्वी के साथ जोड़े जाते हैं। दोनों गुप्त रूप से भरोसा या धोखा चुनते हैं।',
        'दोनों भरोसा: +3। भरोसे वाले को धोखा: आपको +5, उन्हें −2। दोनों धोखा: −2।',
        'चुनने से पहले प्रतिद्वंद्वी बताता है कि वह क्या करेगा। कुछ सच बोलते हैं, कुछ नहीं।',
        'हर चाल सार्वजनिक है। हर प्रतिद्वंद्वी का छिपा व्यक्तित्व है।',
        'राउंड 5 के बाद सबसे नीचे वाला बाहर। अंत में: 1 = नेता, 2–3 = बच गए, 4 = गड्ढा।',
      ],
    },
  },
];

function buzz(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
}

export default function OutwitArcade() {
  const [lang, setLang] = useState<Lang>('en');
  const [view, setView] = useState<'menu' | 'friends' | GameId>('menu');
  const [roomCode, setRoomCode] = useState('');
  const [friendsGame, setFriendsGame] = useState<FriendsGame>('traitor');
  const [best, setBest] = useState<Record<GameId, number>>({ cipher: 0, knight: 0, auction: 0, walls: 0, traitor: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0); // remount key so "Play again" starts fresh
  const [showRules, setShowRules] = useState(true);
  const [wallMode, setWallMode] = useState<WallMode>('solo');
  const t = T[lang];
  const { muted } = useVoice();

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
      say('tier-' + tier);
      setResult({ game, score, tier, detail, isBest });
      postScore(game, score, tier, 'solo').then((posted) =>
        setResult((r) => (r && r.game === game && r.score === score ? { ...r, posted } : r)),
      );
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
    const text = `${game.name}: ${T.en.tiers[r.tier]} with ${r.score} ${game.unit}. Can you outwit them?`;
    const url = 'https://khabardarjeeling.in/play/outwit';
    if (navigator.share) {
      try { await navigator.share({ title: 'Outwit', text, url }); return; } catch { /* cancelled */ }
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
          <button className={styles.pill} onClick={() => setMuted(!muted)} aria-label={muted ? 'Turn organiser voice on' : 'Mute organiser voice'} aria-pressed={!muted}>
            {muted ? '🔇' : '🔊'}
          </button>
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
                <span className={styles.gold}>OUT</span>
                <span className={styles.red}>WIT</span>
              </h1>
              <p className={styles.tagline}>{t.tagline}</p>
              <p className={styles.sub}>{t.sub}</p>
              <ListenButton clip="intro" lang={lang} label={L(lang, 'Hear the organiser', 'आयोजक को सुनें')} />
            </header>

            <h2 className={styles.section}>{t.choose}</h2>
            <div className={styles.cards}>
              {GAMES.map((g) => (
                <button key={g.id} className={`${styles.card} ${g.dark ? styles.cardDark : ''} ${styles['card_' + g.id]}`} onClick={() => open(g.id)}>
                  <span className={styles.cardArt} aria-hidden="true" />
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
                <small>{L(lang, "Blood Auction, Wall Siege or Traitor's Table. Make a room, share the link on WhatsApp.", 'ब्लड ऑक्शन, वॉल सीज या ट्रेटर्स टेबल। कमरा बनाएँ, WhatsApp पर लिंक भेजें।')}</small>
              </span>
              <span aria-hidden="true">→</span>
            </button>

            <Leaderboard lang={lang} />

            <section className={styles.season}>
              <h2 className={styles.seasonTitle}>{t.season}</h2>
              <p className={styles.seasonText}>{t.seasonText}</p>
              <ol className={styles.steps}>
                <li><b>Main Match</b> — strategy, logic, memory and risk.</li>
                <li><b>The Pit</b> — the bottom group fights to come back.</li>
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
                <BoardEntry
                  lang={lang} game={result.game} posted={result.posted}
                  onNamed={(rank) => setResult((r) => (r && r.posted ? { ...r, posted: { ...r.posted, rank, named: true } } : r))}
                />
                <div className={styles.resultActions}>
                  <button className={styles.btnGold} onClick={() => open(result.game, false)}>{t.again}</button>
                  <button className={styles.btnGhost} onClick={() => share(result)}>{t.share}</button>
                  <button className={styles.btnGhost} onClick={() => setView('menu')}>{t.back}</button>
                </div>
              </div>
            ) : view === 'friends' ? (
              <FriendsRoom key={roomCode || 'new'} lang={lang} game={friendsGame} onGame={setFriendsGame} initialCode={roomCode} onLeave={() => { setRoomCode(''); setView('menu'); }} />
            ) : showRules ? (
              <div className={`${styles.game} ${styles.rulesCard} ${game!.dark ? styles.gameDark : ''} ${styles['rules_' + game!.id]}`}>
                <div className={styles.emblem} aria-hidden="true"><span>{game!.icon}</span></div>
                <p className={styles.emblemSkill}>{game!.skill[lang]}</p>
                <h3 className={styles.ledgerTitle}>{t.rules}</h3>
                <ListenButton clip={game!.id + '-rules'} lang={lang} />
                <ol className={styles.rulesList}>
                  {game!.rules[lang].map((r) => <li key={r}>{r}</li>)}
                </ol>
                <button className={game!.dark ? styles.btnRed : styles.btnGold} onClick={() => { stopVoice(); setWallMode('solo'); setShowRules(false); }}>
                  {view === 'traitor' || view === 'auction' ? L(lang, 'Play solo vs bots', 'बॉट्स के ख़िलाफ़ अकेले खेलें') : view === 'walls' ? L(lang, 'Play vs the bot', 'बॉट के ख़िलाफ़ खेलें') : L(lang, 'I understand — begin', 'समझ गया — शुरू करें')}
                </button>
                {view === 'walls' && (
                  <button className={styles.btnGhost} onClick={() => { stopVoice(); setWallMode('local'); setShowRules(false); }}>
                    📱 {L(lang, 'Pass & play — 2 players, one phone', 'एक फ़ोन पर 2 खिलाड़ी')}
                  </button>
                )}
                {(view === 'traitor' || view === 'auction' || view === 'walls') && (
                  <button className={styles.btnGhost} onClick={() => { setFriendsGame(view); setRoomCode(''); setView('friends'); }}>
                    👥 {view === 'walls' ? L(lang, 'Invite a friend — online', 'दोस्त को बुलाएँ — ऑनलाइन') : L(lang, 'Play with friends', 'दोस्तों के साथ खेलें')}
                  </button>
                )}
              </div>
            ) : view === 'knight' ? (
              <KnightsTour key={round} lang={lang} onEnd={end('knight')} />
            ) : view === 'walls' ? (
              <WallSiege key={round + wallMode} lang={lang} mode={wallMode} onEnd={end('walls')} />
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
          Every finished game counts on the public leaderboard — nicknames only, no login. Organiser voice by Sarvam AI. Made by Darjeeling Web Studio for Khabar Darjeeling.
        </p>
      </div>
    </div>
  );
}

/* ─────────────────────────── Organiser voice ─────────────────────────── */
// Pre-recorded English lines (Sarvam bulbul, generated at build time) in
// public/assets/outwit/voice. One shared <audio>; a new line cuts off the last.

const MUTE_KEY = 'ashylum-mute';
let voiceEl: HTMLAudioElement | null = null;
let voiceLoaded = false;
let voiceSnap = { muted: false, playing: '' };
const voiceSubs = new Set<() => void>();
const voiceEmit = (next: Partial<typeof voiceSnap>) => {
  voiceSnap = { ...voiceSnap, ...next };
  voiceSubs.forEach((f) => f());
};
function voiceSubscribe(f: () => void) {
  voiceSubs.add(f);
  if (!voiceLoaded) {
    voiceLoaded = true;
    try { voiceEmit({ muted: localStorage.getItem(MUTE_KEY) === '1' }); } catch { /* ignore */ }
  }
  return () => { voiceSubs.delete(f); };
}
const SERVER_VOICE = { muted: true, playing: '' };
const useVoice = () => useSyncExternalStore(voiceSubscribe, () => voiceSnap, () => SERVER_VOICE);

function say(key: string, force = false) {
  if (typeof window === 'undefined' || (voiceSnap.muted && !force)) return;
  if (!voiceEl) {
    voiceEl = new Audio();
    voiceEl.onended = () => voiceEmit({ playing: '' });
  }
  voiceEl.pause();
  voiceEl.src = `/assets/outwit/voice/${key}.mp3`;
  voiceEmit({ playing: key });
  voiceEl.play().catch(() => voiceEmit({ playing: '' }));
}
function stopVoice() {
  voiceEl?.pause();
  voiceEmit({ playing: '' });
}
function setMuted(m: boolean) {
  try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
  if (m) stopVoice();
  voiceEmit({ muted: m });
}
/** Speak `key` whenever it changes (null = silence). */
function useCallout(key: string | null) {
  useEffect(() => {
    if (key) say(key.replace(/#.*$/, ''));
  }, [key]);
}

function ListenButton({ clip, lang, label }: { clip: string; lang: Lang; label?: string }) {
  const { playing } = useVoice();
  const on = playing === clip;
  return (
    <button className={`${styles.listen} ${on ? styles.listenOn : ''}`} onClick={() => (on ? stopVoice() : say(clip, true))}>
      <span className={styles.wave} aria-hidden="true"><i /><i /><i /><i /></span>
      {on ? L(lang, 'Stop', 'रोकें') : label ?? L(lang, 'Hear the organiser explain', 'आयोजक से नियम सुनें')}
      <small>EN</small>
    </button>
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
const ROMAN = ['I', 'II', 'III'];

// Static dial geometry (60 ticks, 3 bolts) so render does no maths per frame.
const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const a = (i / 60) * Math.PI * 2;
  const long = i % 5 === 0;
  return { x1: 70 + Math.cos(a) * 64, y1: 70 + Math.sin(a) * 64, x2: 70 + Math.cos(a) * (long ? 57 : 60), y2: 70 + Math.sin(a) * (long ? 57 : 60), long };
});
const BOLTS = [-90, 30, 150].map((deg) => ({ x: 70 + Math.cos((deg * Math.PI) / 180) * 38, y: 70 + Math.sin((deg * Math.PI) / 180) * 38 }));
const RING = 2 * Math.PI * 50;

function VaultDial({ time, lock, cleared, status }: { time: number; lock: number; cleared: number; status: 'play' | 'cracked' | 'failed' }) {
  const frac = time / CIPHER_TIME;
  return (
    <div className={`${styles.vault} ${status === 'cracked' ? styles.vaultOpen : ''} ${status === 'failed' ? styles.vaultFail : ''}`}>
      <svg viewBox="0 0 140 140" className={styles.dialSvg} aria-hidden="true">
        <defs>
          <radialGradient id="dialFace" cx="50%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#3a3a44" />
            <stop offset="60%" stopColor="#1a1a20" />
            <stop offset="100%" stopColor="#0b0b0e" />
          </radialGradient>
          <linearGradient id="dialRim" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f1d67a" />
            <stop offset="50%" stopColor="#7a5f14" />
            <stop offset="100%" stopColor="#d4af37" />
          </linearGradient>
        </defs>
        <circle cx="70" cy="70" r="68" fill="#08080a" stroke="url(#dialRim)" strokeWidth="2" />
        {DIAL_TICKS.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.long ? '#d4af37' : '#4a4a55'} strokeWidth={t.long ? 1.6 : 0.8} />
        ))}
        <circle cx="70" cy="70" r="50" fill="none" stroke="#1f1f27" strokeWidth="5" />
        <circle
          cx="70" cy="70" r="50" fill="none" stroke={time <= 30 ? '#e5383b' : '#d4af37'} strokeWidth="5" strokeLinecap="round"
          strokeDasharray={RING} strokeDashoffset={RING * (1 - frac)} transform="rotate(-90 70 70)" className={styles.dialRing}
        />
        <g className={styles.dialFace}>
          <circle cx="70" cy="70" r="44" fill="url(#dialFace)" stroke="#2c2c35" strokeWidth="1" />
          {BOLTS.map((b, i) => (
            <circle key={i} cx={b.x} cy={b.y} r="5" fill={i < cleared ? '#d4af37' : i === lock ? '#2a2a33' : '#16161b'} stroke={i === lock && status === 'play' ? '#f1d67a' : '#3a3a44'} strokeWidth="1.2" />
          ))}
        </g>
      </svg>
      <div className={styles.dialCenter}>
        <span className={styles.dialLock}>LOCK {ROMAN[lock]}</span>
        <span className={`${styles.dialTime} ${time <= 30 && status === 'play' ? styles.hudAlarm : ''}`}>{fmt(time)}</span>
      </div>
    </div>
  );
}

function Pegs({ exact, partial, len }: { exact: number; partial: number; len: number }) {
  return (
    <span className={styles.pegs} aria-label={`${exact} exact, ${partial} misplaced`}>
      {Array.from({ length: len }, (_, i) => (
        <i key={i} className={i < exact ? styles.pegGold : i < exact + partial ? styles.pegBlue : styles.pegOff} />
      ))}
    </span>
  );
}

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
  const cleared = lock + (phase === 'cracked' ? 1 : 0);
  const done = status === 'failed' || (phase === 'cracked' && lock === 2);

  useCallout(
    status === 'failed' ? 'cipher-fail'
      : status === 'cracked' ? (lock === 2 ? 'cipher-all' : 'cipher-cracked#' + lock)
        : time === 30 ? 'cipher-30'
          : lock === 0 && rows.length === 0 ? 'cipher-start' : null,
  );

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

  const endGame = () =>
    onEnd(
      score,
      (['out', 'ashylum', 'survived', 'leader'] as Tier[])[cleared],
      cleared === 3
        ? `All three locks cracked with ${fmt(time)} left on the clock.`
        : `You cracked ${cleared} of 3 locks. Lock ${ROMAN[lock]} was ${code.join(' ')}.`,
    );

  const triesLeft = cfg.tries - rows.length;

  return (
    <div className={`${styles.game} ${styles.gameVault}`}>
      <div className={styles.vaultTop}>
        <div className={styles.vaultSide}>
          <span className={styles.statLabel}>{L(lang, 'Digits', 'अंक')}</span>
          <b>1–{cfg.max}</b>
          <span className={styles.statLabel}>{L(lang, 'Score', 'स्कोर')}</span>
          <b>{score}</b>
        </div>
        <VaultDial time={time} lock={lock} cleared={cleared} status={status} />
        <div className={`${styles.vaultSide} ${styles.vaultSideR}`}>
          <span className={styles.statLabel}>{L(lang, 'Tries', 'प्रयास')}</span>
          <span className={styles.tryPips} aria-label={`${triesLeft} tries left`}>
            {Array.from({ length: cfg.tries }, (_, i) => <i key={i} className={i < triesLeft ? styles.pipOn : ''} />)}
          </span>
          <span className={styles.statLabel}>{L(lang, 'Locks', 'ताले')}</span>
          <b>{cleared}/3</b>
        </div>
      </div>

      <div className={`${styles.slots} ${shake ? styles.slotShake : ''}`}>
        {Array.from({ length: cfg.len }, (_, i) => (
          <span key={i} className={`${styles.slot} ${status !== 'play' ? styles.slotReveal : ''} ${status === 'failed' ? styles.slotFail : ''} ${entry[i] ? styles.slotFilled : ''}`}>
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
              ✕ {L(lang, 'Cross', 'काटें')}
            </button>
            <button className={styles.btnGhost} onClick={() => setEntry(entry.slice(0, -1))} disabled={!entry.length} aria-label="Delete">⌫</button>
            <button className={styles.btnGold} onClick={submit} disabled={entry.length !== cfg.len}>
              {L(lang, 'Try code', 'आज़माएँ')}
            </button>
          </div>
        </>
      )}

      {status === 'cracked' && (
        <>
          <p className={styles.outcome}>🔓 {L(lang, `Lock ${ROMAN[lock]} cracked`, `ताला ${ROMAN[lock]} खुला`)} · {score} pts</p>
          <button className={styles.btnGold} onClick={done ? endGame : nextLock}>
            {done ? L(lang, 'See your verdict', 'अपना फ़ैसला देखें') : L(lang, `Lock ${ROMAN[lock + 1]} →`, `ताला ${ROMAN[lock + 1]} →`)}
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

      {rows.length > 0 ? (
        <ol className={styles.history}>
          {[...rows].reverse().map((r, i) => (
            <li key={rows.length - i}>
              <span className={styles.histNum}>{rows.length - i}</span>
              <span className={styles.histGuess}>{r.g.map((d, k) => <i key={k}>{d}</i>)}</span>
              <Pegs exact={r.exact} partial={r.partial} len={cfg.len} />
            </li>
          ))}
        </ol>
      ) : (
        status === 'play' && (
          <p className={styles.legend}>
            <span><i className={styles.pegGold} /> {L(lang, 'right place', 'सही जगह')}</span>
            <span><i className={styles.pegBlue} /> {L(lang, 'wrong place', 'ग़लत जगह')}</span>
            <span><i className={styles.pegOff} /> {L(lang, 'not in code', 'कोड में नहीं')}</span>
          </p>
        )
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

function LotCard({ lot, no, total, lang }: { lot: Lot; no: number; total: number; lang: Lang }) {
  return (
    <div className={`${styles.lot} ${lot.cursed ? styles.lotCursed : ''}`}>
      <span className={styles.lotPlaque}>{L(lang, `Lot ${no} of ${total}`, `लॉट ${no} / ${total}`)}</span>
      <span className={styles.medal}>
        <span className={styles.medalIcon} aria-hidden="true">{lot.cursed ? '☠' : '🔨'}</span>
        <span className={styles.lotValue}>{lot.v > 0 ? '+' : ''}{lot.v}</span>
        <span className={styles.medalUnit}>{L(lang, 'points', 'अंक')}</span>
      </span>
      <span className={styles.lotRule}>
        {lot.cursed
          ? L(lang, 'Everyone pays. Lowest bid takes the curse.', 'सब चुकाते हैं। सबसे कम बोली को शाप।')
          : L(lang, 'Top bid wins. Top two both pay.', 'सबसे ऊँची बोली जीतती है। शीर्ष दो चुकाते हैं।')}
      </span>
    </div>
  );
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
  const name = (i: number) => (i === me ? L(lang, 'You', 'आप') : view.seats[i].name);
  const isHuman = (i: number) => view.seats[i].bot === null;
  const done = view.phase === 'done';

  useEffect(() => {
    if (solo || view.phase !== 'play') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [solo, view.phase]);

  const last = view.last;
  const reveal = last && last.index >= seen ? last : null;
  const maxBid = view.chips[me] ?? 0;
  const step = (d: number) => setBid((b) => Math.max(0, Math.min(maxBid, b + d)));
  const topBid = reveal ? Math.max(1, ...reveal.bids) : 1;

  useCallout(
    reveal
      ? reveal.lot.cursed ? 'auction-curse#' + reveal.index : reveal.winner === null && reveal.payers.length ? 'auction-tie#' + reveal.index : 'auction-sold#' + reveal.index
      : done ? 'auction-final'
        : view.lot ? (view.lot.cursed ? 'auction-lot-curse' : 'auction-lot-' + view.lot.v) + '#' + view.index : null,
  );

  // Bidders' paddles, always in seat order -- rivals' points stay hidden until the end.
  const paddles = (
    <div className={styles.paddles}>
      {view.seats.map((p, i) => {
        const won = reveal?.winner === i;
        const paid = reveal?.payers.includes(i);
        const cursed = reveal?.cursed.includes(i);
        const sealed = !solo && !reveal && view.phase === 'play' && (i === me ? view.myBid !== null : isHuman(i) && view.moved.includes(i));
        return (
          <div key={i} className={`${styles.paddle} ${i === me ? styles.paddleMe : ''} ${won ? styles.paddleWin : ''} ${cursed ? styles.paddleCursed : ''}`}>
            <span className={styles.paddleFace}>{p.emoji}{won && <em className={styles.crown}>🔨</em>}</span>
            <span className={styles.paddleName}>{name(i)}</span>
            <span className={styles.paddleChips}><i className={styles.chipIcon} />{view.chips[i]}</span>
            <span className={styles.paddlePts}>
              {i === me || done ? `${view.pts[i]} pts` : <span className={styles.hidden}>? pts</span>}
            </span>
            {reveal && (
              <span className={`${styles.paddleBid} ${paid ? styles.paddlePaid : ''}`}>
                <span className={styles.bidBar} style={{ height: `${Math.round((reveal.bids[i] / topBid) * 100)}%` }} />
                <b>{reveal.bids[i]}</b>{paid ? ' 🩸' : ''}
              </span>
            )}
            {sealed && <span className={styles.sealed}>✓ {L(lang, 'sealed', 'लगी')}</span>}
          </div>
        );
      })}
    </div>
  );

  const myStats = (lotNo: number, mid?: string) => (
    <div className={styles.purse}>
      <div><span className={styles.statLabel}>{L(lang, 'Your points', 'आपके अंक')}</span><b>{view.pts[me]}</b></div>
      <div className={styles.purseMid}>{mid ?? L(lang, `Lot ${lotNo}/${view.totalLots}`, `लॉट ${lotNo}/${view.totalLots}`)}</div>
      <div className={styles.purseR}><span className={styles.statLabel}>{L(lang, 'Your chips', 'आपकी चिप्स')}</span><b><i className={styles.chipIcon} />{view.chips[me]}</b></div>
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
      outcome = L(lang, `Sold to you · +${lot.v}`, `आपको बिका · +${lot.v}`);
    } else {
      bad = reveal.payers.includes(me);
      outcome = `${L(lang, 'Sold to', 'बिका:')} ${view.seats[reveal.winner].emoji} ${name(reveal.winner)}${bad ? L(lang, ' — you paid as runner-up', ' — आपने दूसरे स्थान पर चुकाया') : ''}`;
    }
    return (
      <div className={`${styles.game} ${styles.gameDark} ${styles.gameAuction}`}>
        {myStats(reveal.index + 1, L(lang, 'Bids open', 'बोलियाँ खुलीं'))}
        <div className={`${styles.verdictBanner} ${bad ? styles.verdictBad : ''}`}>
          <span className={styles.gavel} aria-hidden="true">{lot.cursed ? '☠' : '🔨'}</span>
          <span>
            <small>{lot.cursed ? L(lang, 'Cursed lot', 'शापित लॉट') : L(lang, `Lot ${reveal.index + 1} · ${lot.v} points`, `लॉट ${reveal.index + 1} · ${lot.v} अंक`)}</small>
            {outcome}
          </span>
        </div>
        {paddles}
        <button
          className={styles.btnGold}
          onClick={() => {
            setBid(0);
            setSeen(reveal.index + 1);
          }}
        >
          {done ? L(lang, 'Reveal the hidden scores', 'छिपे अंक दिखाएँ') : L(lang, 'Next lot', 'अगला लॉट')}
        </button>
      </div>
    );
  }

  // 2. Final standings -- the hidden scores come out.
  if (done) {
    const tier = auctionTier(view, me);
    const order = auctionStandings(view);
    return (
      <div className={`${styles.game} ${styles.gameDark} ${styles.gameAuction}`}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'The scores, revealed', 'अंक उजागर')}</h3>
        <ol className={styles.ledger}>
          {order.map((i, k) => (
            <li key={i} className={`${i === me ? styles.me : ''} ${k >= 3 ? styles.outRow : ''} ${styles.revealRow}`} style={{ animationDelay: `${(order.length - k) * 0.25}s` }}>
              <span className={styles.lRank}>{k + 1}</span>
              <span className={styles.lName}>{view.seats[i].emoji} {name(i)}</span>
              <span className={styles.lPersona}>
                {isHuman(i) ? `${view.chips[i]} ${L(lang, 'chips left', 'चिप्स बचीं')}` : AUCTION_BOTS[view.seats[i].bot!].desc}
              </span>
              <span className={styles.lPts}>{view.pts[i]}</span>
            </li>
          ))}
        </ol>
        <p className={styles.note}>{L(lang, '1st leads · 2nd survives · 3rd falls into the Pit · 4th and 5th are out.', '1 = नेता · 2 = बच गए · 3 = गड्ढा · 4, 5 = बाहर।')}</p>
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
  const shown = Math.min(bid, maxBid);

  // 3. Bid on the current lot.
  return (
    <div className={`${styles.game} ${styles.gameDark} ${styles.gameAuction}`}>
      {myStats(view.index + 1, !solo && now > 0 ? `⏱ ${left}s` : undefined)}
      <LotCard key={view.index} lot={view.lot} no={view.index + 1} total={view.totalLots} lang={lang} />
      <div className={styles.lotsLeft} aria-label="Lots still to come">
        <span className={styles.statLabel}>{view.upcoming.length ? L(lang, 'Still to come', 'आगे') : L(lang, 'Final lot', 'अंतिम लॉट')}</span>
        {view.upcoming.map((l, i) => (
          <span key={i} className={`${styles.lotChip} ${l.cursed ? styles.lotChipCursed : ''}`}>{l.cursed ? '☠' : l.v}</span>
        ))}
      </div>

      {view.myBid !== null ? (
        <p className={styles.note}>
          🩸 {L(lang, `Bid sealed: ${view.myBid}.`, `बोली लगाई: ${view.myBid}।`)}{' '}
          {waitingFor.length ? L(lang, `Waiting for ${waitingFor.map(name).join(', ')}…`, `${waitingFor.map(name).join(', ')} का इंतज़ार…`) : L(lang, 'Opening bids…', 'बोलियाँ खुल रही हैं…')}
        </p>
      ) : (
        <div className={styles.bidDesk}>
          <div className={styles.bidBox}>
            <button className={styles.stepBtn} onClick={() => step(-5)} aria-label="Minus 5">−5</button>
            <button className={styles.stepBtn} onClick={() => step(-1)} aria-label="Minus 1">−1</button>
            <span className={styles.pokerChip}><b>{shown}</b></span>
            <button className={styles.stepBtn} onClick={() => step(1)} aria-label="Plus 1">+1</button>
            <button className={styles.stepBtn} onClick={() => step(5)} aria-label="Plus 5">+5</button>
          </div>
          <input
            type="range"
            min={0}
            max={maxBid}
            value={shown}
            onChange={(e) => setBid(Number(e.target.value))}
            className={styles.range}
            aria-label="Your bid"
          />
          <button className={styles.btnRed} disabled={busy} onClick={() => onBid(shown)}>{L(lang, 'Seal bid', 'बोली लगाएँ')} · {shown}</button>
        </div>
      )}
      {paddles}
      <p className={styles.note}>{L(lang, 'Rivals’ points are hidden until the hammer falls on the last lot. Remember who wins.', 'प्रतिद्वंद्वियों के अंक अंत तक छिपे हैं। याद रखें कौन जीता।')}</p>
    </div>
  );
}

/* ─────────────────────────── Traitor's Table (social) ─────────────────────────── */
// Rules live in lib/traitorsTable.ts, shared with the Worker that runs friend rooms.

const ME = 0; // in a solo game you are seat 0
const API = process.env.NEXT_PUBLIC_ASHYLUM_API || 'https://khabar-worker.limbunowan1234.workers.dev/ashylum';
const ROOM_KEY = 'ashylum-room';
const NAME_KEY = ROOM_KEY + '-name';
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

// Seat positions round the table (percent of the box), with you at the bottom.
const seatPos = (i: number, me: number, n: number) => {
  const a = Math.PI / 2 + ((i - me + n) % n) * ((2 * Math.PI) / n);
  return { x: 50 + Math.cos(a) * 39, y: 50 + Math.sin(a) * 39 };
};

interface Link { a: number; b: number; kind: 'rival' | 'TT' | 'TB' | 'BB' }

function RoundTable({
  view, me, lang, links, delta, center, sub,
}: {
  view: TableView; me: number; lang: Lang; links: Link[]; delta?: Record<number, number>; center: string; sub?: string;
}) {
  const n = view.seats.length;
  const stand = standings(view);
  const dangerFrom = stand.length - (view.round <= CUT_AFTER && view.phase === 'play' ? 1 : 2);
  return (
    <div className={styles.roundTable}>
      <div className={styles.tableTop}>
        <span className={styles.tableRound}>{center}</span>
        {sub && <span className={styles.tableSub}>{sub}</span>}
      </div>
      <svg viewBox="0 0 100 100" className={styles.tableLinks} aria-hidden="true">
        {links.map((l, k) => {
          const p = seatPos(l.a, me, n);
          const q = seatPos(l.b, me, n);
          return <line key={k} x1={p.x} y1={p.y} x2={q.x} y2={q.y} className={styles['link' + l.kind]} />;
        })}
      </svg>
      {view.seats.map((s, i) => {
        const p = seatPos(i, me, n);
        const out = !view.alive.includes(i);
        const rank = stand.indexOf(i);
        const d = delta?.[i];
        return (
          <div
            key={i}
            className={`${styles.seat} ${i === me ? styles.seatMe : ''} ${out ? styles.seatOut : ''} ${!out && rank >= dangerFrom ? styles.seatDanger : ''} ${links.some((l) => l.kind === 'rival' && (l.a === i || l.b === i) && i !== me) ? styles.seatRival : ''}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            <span className={styles.seatFace}>{s.emoji}</span>
            <span className={styles.seatName}>{i === me ? L(lang, 'You', 'आप') : s.name}</span>
            <span className={styles.seatPts}>{out ? '✕' : view.pts[i]}</span>
            {d !== undefined && <span className={`${styles.seatDelta} ${d < 0 ? styles.seatDeltaBad : ''}`}>{sign(d)}</span>}
          </div>
        );
      })}
    </div>
  );
}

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

  const moveIcon = (m: Move) => (m === 'T' ? '🤝' : '🗡');
  const last = view.last;
  const showing = last && last.round > seen ? last : null;
  const mine = showing?.results.find((r) => r.a === me || r.b === me);
  const my = mine ? (mine.a === me ? { m: mine.ma, o: mine.b, om: mine.mb } : { m: mine.mb, o: mine.a, om: mine.ma }) : null;

  useCallout(
    showing
      ? showing.cut !== null ? 'traitor-cut#' + showing.round
        : my?.m === 'T' ? (my.om === 'B' ? 'traitor-betrayed#' : 'traitor-trust#') + showing.round : null
      : view.phase === 'done' ? 'traitor-final'
        : view.phase === 'play' && alive ? 'traitor-round-' + view.round : null,
  );

  // 1. Results of the round that just finished.
  if (showing) {
    const gain = my ? PAY[my.m + my.om] : null;
    const cutMe = showing.cut === me;
    const delta: Record<number, number> = {};
    const links: Link[] = showing.results.map((r) => {
      const [ga, gb] = PAY[r.ma + r.mb];
      delta[r.a] = ga;
      delta[r.b] = gb;
      return { a: r.a, b: r.b, kind: r.ma === 'T' && r.mb === 'T' ? 'TT' : r.ma === 'B' && r.mb === 'B' ? 'BB' : 'TB' };
    });
    return (
      <div className={`${styles.game} ${styles.gameTable} ${showing.cut !== null ? styles.gameDark : ''}`}>
        <RoundTable
          view={view} me={me} lang={lang} links={links} delta={delta}
          center={L(lang, `Round ${showing.round}`, `राउंड ${showing.round}`)}
          sub={gain ? `${sign(gain[0])} ${L(lang, 'for you', 'आपको')}` : L(lang, 'Results', 'नतीजे')}
        />
        {my && gain && (
          <div className={styles.flipRow}>
            <div className={`${styles.flipCard} ${my.m === 'T' ? styles.cardT : styles.cardB}`}>
              <span className={styles.flipIcon}>{moveIcon(my.m)}</span>
              <b>{name(me)}</b>
              <small>{my.m === 'T' ? L(lang, 'Trust', 'भरोसा') : L(lang, 'Betray', 'धोखा')}</small>
            </div>
            <span className={styles.vs}>VS</span>
            <div className={`${styles.flipCard} ${styles.flipLate} ${my.om === 'T' ? styles.cardT : styles.cardB}`}>
              <span className={styles.flipIcon}>{moveIcon(my.om)}</span>
              <b>{emoji(my.o)} {name(my.o)}</b>
              <small>{my.om === 'T' ? L(lang, 'Trust', 'भरोसा') : L(lang, 'Betray', 'धोखा')}</small>
            </div>
          </div>
        )}
        {my && gain && (
          <p className={`${styles.outcome} ${gain[0] < 0 ? styles.outcomeBad : ''}`}>
            {sign(gain[0])} {L(lang, 'for you', 'आपको')} · {sign(gain[1])} {name(my.o)}
          </p>
        )}
        <ul className={styles.others}>
          {showing.results.filter((r) => r !== mine).map((r) => (
            <li key={r.a}>{emoji(r.a)} {name(r.a)} {moveIcon(r.ma)} · {moveIcon(r.mb)} {name(r.b)} {emoji(r.b)}</li>
          ))}
          {showing.bye !== null && <li>{emoji(showing.bye)} {name(showing.bye)} {L(lang, 'sat out', 'बाहर बैठे')}</li>}
        </ul>
        {showing.cut !== null && (
          <div className={styles.cutCard}>
            <span className={styles.statLabel}>{L(lang, 'The Cut', 'कटौती')}</span>
            <span className={styles.faceEmoji}>{emoji(showing.cut)}</span>
            <strong>{name(showing.cut)}</strong>
            <span className={styles.rep}>{view.pts[showing.cut]} pts · {L(lang, 'eliminated', 'बाहर')}</span>
          </div>
        )}
        <button
          className={cutMe ? styles.btnRed : styles.btnGold}
          onClick={() => (cutMe && solo && onFinish ? onFinish() : setSeen(showing.round))}
        >
          {cutMe && solo ? L(lang, 'See your verdict', 'अपना फ़ैसला देखें') : view.phase === 'done' ? L(lang, 'Masks off', 'नक़ाब हटाएँ') : L(lang, 'Next round', 'अगला राउंड')}
        </button>
      </div>
    );
  }

  // 2. Final table.
  if (view.phase === 'done') {
    const tier = !alive ? 'out' : (['leader', 'survived', 'survived', 'ashylum'] as Tier[])[stand.indexOf(me)] ?? 'out';
    return (
      <div className={`${styles.game} ${styles.gameTable}`}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Masks off', 'नक़ाब हटे')}</h3>
        <ol className={styles.ledger}>
          {stand.map((i, k) => (
            <li key={i} className={`${i === me ? styles.me : ''} ${k >= 4 ? styles.outRow : ''} ${styles.revealRow}`} style={{ animationDelay: `${(stand.length - k) * 0.2}s` }}>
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
      <div className={`${styles.game} ${styles.gameTable} ${styles.gameDark}`}>
        <RoundTable view={view} me={me} lang={lang} links={[]} center={L(lang, `Round ${view.round}`, `राउंड ${view.round}`)} sub={L(lang, 'You were cut', 'आप बाहर')} />
        <p className={`${styles.outcome} ${styles.outcomeBad}`}>{L(lang, 'You were cut. Watching the table…', 'आप बाहर हैं। तालिका देख रहे हैं…')}</p>
      </div>
    );
  }

  const left = Math.max(0, Math.ceil((view.roundStartedAt + MOVE_TIMEOUT_MS - now) / 1000));
  const waitingFor = view.seats.map((_, i) => i).filter((i) => isHuman(i) && i !== me && opponentOf(view, i) !== null && !view.moved.includes(i));
  const line = opp !== null ? view.lines[opp] : null;

  // 4. Choose.
  return (
    <div className={`${styles.game} ${styles.gameTable}`}>
      <RoundTable
        view={view} me={me} lang={lang}
        links={opp !== null ? [{ a: me, b: opp, kind: 'rival' }] : []}
        center={L(lang, `Round ${view.round}/${ROUNDS}`, `राउंड ${view.round}/${ROUNDS}`)}
        sub={!solo && now > 0 ? `⏱ ${left}s` : view.round <= CUT_AFTER ? L(lang, `Cut after ${CUT_AFTER}`, `${CUT_AFTER} के बाद कटौती`) : L(lang, 'Final stretch', 'अंतिम दौर')}
      />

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
          <div className={styles.rivalCard}>
            <span className={styles.rivalFace}>{emoji(opp)}</span>
            <div className={styles.rivalBody}>
              <span className={styles.rivalName}>
                {name(opp)} {isHuman(opp) && <small className={styles.friendTag}>{L(lang, 'friend', 'दोस्त')}</small>}
              </span>
              <span className={styles.repIcons} aria-label="Last public moves">
                {view.rep[opp].length ? view.rep[opp].slice(-6).map((x, i) => <span key={i} className={x === 'T' ? styles.repT : styles.repB}>{moveIcon(x)}</span>) : L(lang, 'no record yet', 'अभी कोई रिकॉर्ड नहीं')}
              </span>
              {!view.myMove && (
                <p className={styles.bubble}>
                  {line
                    ? `“${lang === 'en' ? line[0] : line[1]}”`
                    : L(lang, 'A real friend. Message them, make a deal — or don’t.', 'असली दोस्त। संदेश भेजें, सौदा करें — या नहीं।')}
                </p>
              )}
            </div>
          </div>
          {view.myMove ? (
            <p className={styles.note}>
              {moveIcon(view.myMove)} {L(lang, 'Locked in.', 'तय।')}{' '}
              {waitingFor.length
                ? L(lang, `Waiting for ${waitingFor.map(name).join(', ')}…`, `${waitingFor.map(name).join(', ')} का इंतज़ार…`)
                : L(lang, 'Revealing…', 'खुल रहा है…')}
            </p>
          ) : (
            <>
              <div className={styles.choiceRow}>
                <button className={styles.btnTrust} onClick={() => onMove('T')} disabled={busy}>
                  <span className={styles.choiceIcon}>🤝</span>{L(lang, 'Trust', 'भरोसा')}<small>+3 / −2</small>
                </button>
                <button className={styles.btnBetray} onClick={() => onMove('B')} disabled={busy}>
                  <span className={styles.choiceIcon}>🗡</span>{L(lang, 'Betray', 'धोखा')}<small>+5 / −2</small>
                </button>
              </div>
              <p className={styles.note}>
                {L(lang, 'Both trust +3 · Betray a truster +5 / −2 · Both betray −2', 'दोनों भरोसा +3 · धोखा +5 / −2 · दोनों धोखा −2')}
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── Knight's Tour (logic) ─────────────────────────── */

const KNIGHT_SIZES = [
  { n: 6, time: 180 },
  { n: 7, time: 300 },
  { n: 8, time: 480 },
];
const KNIGHT_UNDOS = 3;
const JUMPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const knightMoves = (n: number, path: number[], from: number) => {
  const r = Math.floor(from / n);
  const c = from % n;
  return JUMPS.map(([dr, dc]) => [r + dr, c + dc]).filter(([y, x]) => y >= 0 && x >= 0 && y < n && x < n).map(([y, x]) => y * n + x).filter((k) => !path.includes(k));
};

function KnightsTour({ lang, onEnd }: { lang: Lang; onEnd: EndFn }) {
  const [size, setSize] = useState<number | null>(null);
  const [path, setPath] = useState<number[]>([]);
  const [undos, setUndos] = useState(KNIGHT_UNDOS);
  const [time, setTime] = useState(0);
  const [ended, setEnded] = useState(false);
  const cfg = KNIGHT_SIZES.find((k) => k.n === size);
  const n = size ?? 6;
  const total = n * n;
  const cur = path.length ? path[path.length - 1] : null;
  const moves = cur === null ? [] : knightMoves(n, path, cur);
  const full = path.length === total;
  const timeUp = !!cfg && path.length > 0 && time === 0;
  const stuck = cur !== null && !moves.length && !full;
  const done = ended || full || timeUp || (stuck && undos === 0);
  const started = path.length > 0;

  useEffect(() => {
    if (!cfg || !started || done) return;
    const id = window.setInterval(() => setTime((t) => Math.max(0, t - 1)), 1000);
    return () => clearInterval(id);
  }, [cfg, started, done]);

  useCallout(
    full ? 'knight-full' : stuck ? 'knight-dead#' + path.length : timeUp ? 'cipher-fail' : path.length === 1 ? 'knight-start' : null,
  );

  const pick = (n: number) => {
    setSize(n);
    setTime(KNIGHT_SIZES.find((k) => k.n === n)!.time);
  };
  const tap = (k: number) => {
    if (done) return;
    if (cur === null || moves.includes(k)) {
      buzz(12);
      setPath([...path, k]);
    }
  };
  const undo = () => {
    if (undos <= 0 || path.length < 2) return;
    setUndos(undos - 1);
    setPath(path.slice(0, -1));
  };
  const score = path.length * 10 + (full ? 200 + time : 0);
  const finish = () => {
    const share = path.length / total;
    const tier: Tier = full ? 'leader' : share >= 0.8 ? 'survived' : share >= 0.55 ? 'ashylum' : 'out';
    onEnd(score, tier, full
      ? `A perfect ${n}×${n} tour with ${fmt(time)} to spare.`
      : `Your knight visited ${path.length} of ${total} squares on the ${n}×${n} board.`);
  };

  if (!cfg) {
    return (
      <div className={`${styles.game} ${styles.gameKnight}`}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Choose your board', 'बोर्ड चुनें')}</h3>
        <div className={styles.sizePick}>
          {KNIGHT_SIZES.map((k) => (
            <button key={k.n} className={styles.sizeBtn} onClick={() => pick(k.n)}>
              <span className={styles.sizeGrid} style={{ gridTemplateColumns: `repeat(${k.n}, 1fr)` }} aria-hidden="true">
                {Array.from({ length: k.n * k.n }, (_, i) => <i key={i} className={(Math.floor(i / k.n) + (i % k.n)) % 2 ? styles.sqDark : ''} />)}
              </span>
              <b>{k.n}×{k.n}</b>
              <small>{k.n * k.n} {L(lang, 'squares', 'खाने')} · {fmt(k.time)}</small>
              <small>{['', '', '', '', '', '', L(lang, 'Hard', 'कठिन'), L(lang, 'Harder', 'और कठिन'), L(lang, 'Grandmaster', 'ग्रैंडमास्टर')][k.n]}</small>
            </button>
          ))}
        </div>
        <p className={styles.note}>{L(lang, 'Bigger boards take longer but score more.', 'बड़े बोर्ड में समय ज़्यादा, अंक भी ज़्यादा।')}</p>
      </div>
    );
  }

  return (
    <div className={`${styles.game} ${styles.gameKnight}`}>
      <div className={styles.purse}>
        <div><span className={styles.statLabel}>{L(lang, 'Visited', 'देखे')}</span><b>{path.length}/{total}</b></div>
        <div className={`${styles.purseMid} ${time <= 20 && path.length && !done ? styles.hudAlarm : ''}`}>⏱ {fmt(time)}</div>
        <div className={styles.purseR}><span className={styles.statLabel}>{L(lang, 'Undos', 'वापस')}</span><b>{undos}</b></div>
      </div>
      <div className={styles.progress} aria-hidden="true"><i style={{ width: `${(path.length / total) * 100}%` }} /></div>

      <div className={styles.chess} style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {Array.from({ length: total }, (_, k) => {
          const step = path.indexOf(k);
          const isCur = k === cur;
          const can = !done && (cur === null || moves.includes(k));
          const dark = (Math.floor(k / n) + (k % n)) % 2 === 1;
          return (
            <button
              key={k}
              className={`${styles.sq} ${dark ? styles.sqDark : ''} ${step >= 0 ? styles.sqVisited : ''} ${isCur ? styles.sqCur : ''} ${can ? styles.sqCan : ''}`}
              onClick={() => tap(k)}
              disabled={!can}
              aria-label={`Row ${Math.floor(k / n) + 1}, column ${(k % n) + 1}${step >= 0 ? `, step ${step + 1}` : ''}`}
            >
              {isCur ? <span className={styles.knightPiece}>♞</span> : step >= 0 ? step + 1 : can && cur !== null ? <i className={styles.sqDot} /> : ''}
            </button>
          );
        })}
      </div>

      {cur === null && <p className={styles.note}>{L(lang, 'Tap any square to place your knight.', 'घोड़ा रखने के लिए कोई खाना चुनें।')}</p>}
      {!done && stuck && (
        <>
          <p className={`${styles.outcome} ${styles.outcomeBad}`}>{L(lang, 'Trapped — no squares left to jump to.', 'फँस गए — कोई चाल नहीं।')}</p>
          <div className={styles.keyRow} style={{ gridTemplateColumns: '1fr 1fr' }}>
            <button className={styles.btnGold} onClick={undo}>↶ {L(lang, `Undo (${undos})`, `वापस (${undos})`)}</button>
            <button className={styles.btnGhost} onClick={() => setEnded(true)}>{L(lang, 'Stop here', 'यहीं रुकें')}</button>
          </div>
        </>
      )}
      {!done && !stuck && path.length > 1 && (
        <div className={styles.keyRow} style={{ gridTemplateColumns: '1fr 1fr' }}>
          <button className={styles.btnGhost} onClick={undo} disabled={undos === 0}>↶ {L(lang, `Undo (${undos})`, `वापस (${undos})`)}</button>
          <button className={styles.btnGhost} onClick={() => setEnded(true)}>{L(lang, 'Stop here', 'यहीं रुकें')}</button>
        </div>
      )}
      {done && (
        <>
          <p className={`${styles.outcome} ${full ? '' : styles.outcomeBad}`}>
            {full ? L(lang, `♞ Perfect tour · ${score} pts`, `♞ पूरा दौरा · ${score} अंक`) : timeUp ? L(lang, '⏱ Time is up', '⏱ समय समाप्त') : L(lang, `♞ ${path.length} squares · ${score} pts`, `♞ ${path.length} खाने · ${score} अंक`)}
          </p>
          <button className={full ? styles.btnGold : styles.btnRed} onClick={finish}>{L(lang, 'See your verdict', 'अपना फ़ैसला देखें')}</button>
        </>
      )}
    </div>
  );
}

/* ─────────────────────────── Wall Siege (strategy) ─────────────────────────── */
// Rules and the bot live in lib/wallSiege.ts.

const ARROW: Record<WDir, string> = { up: '↑', down: '↓', left: '←', right: '→' };

type WallMode = 'solo' | 'local';

/** Solo (vs the bot) or pass-and-play (two people, one phone). Online rooms use WallBoard via FriendsRoom. */
function WallSiege({ lang, onEnd, mode }: { lang: Lang; onEnd: EndFn; mode: WallMode }) {
  const [s, setS] = useState<WallState>(() => newWallGame());
  const [thinking, setThinking] = useState(false);

  // The bot answers after a short pause, so you can see its move land.
  useEffect(() => {
    if (mode !== 'solo' || s.over || s.turn !== 1) return;
    const t = window.setTimeout(() => setThinking(true), 0);
    const id = window.setTimeout(() => {
      const a = botAction(s, rand);
      setS(a ? applyWall(s, a) : passWall(s));
      setThinking(false);
    }, 700);
    return () => { clearTimeout(id); clearTimeout(t); };
  }, [s, mode]);

  // A side boxed in with nothing left to build or breach passes.
  const stuck = !s.over && (mode === 'local' || s.turn === 0) && !canAct(s);
  useEffect(() => {
    if (!stuck) return;
    const id = window.setTimeout(() => setS(passWall(s)), 600);
    return () => clearTimeout(id);
  }, [stuck, s]);

  const terr = territory(s);
  const finish = () => {
    const [me, bot] = terr.land;
    const margin = me - bot;
    const tier: Tier = margin >= 8 ? 'leader' : margin >= 0 ? 'survived' : margin >= -6 ? 'ashylum' : 'out';
    onEnd(me, tier, margin > 0 ? `You walled off ${me} squares to the bot's ${bot}.` : margin === 0 ? `A draw: ${me} squares each.` : `The bot took ${bot} squares to your ${me}.`);
  };
  const names: [string, string] = mode === 'local'
    ? [L(lang, 'Blue', 'नीला'), L(lang, 'Red', 'लाल')]
    : [L(lang, 'You', 'आप'), L(lang, 'Bot', 'बॉट')];

  return (
    <WallBoard
      s={s} lang={lang} names={names} mySide={mode === 'local' ? s.turn : 0} local={mode === 'local'}
      status={s.turn === 1 && mode === 'solo' ? (thinking ? L(lang, 'Bot thinking…', 'बॉट सोच रहा…') : '…') : undefined}
      onAction={(a) => setS(applyWall(s, a))}
      footer={
        mode === 'solo'
          ? <button className={styles.btnGold} onClick={finish}>{L(lang, 'See your verdict', 'अपना फ़ैसला देखें')}</button>
          : <button className={styles.btnGold} onClick={() => setS(newWallGame())}>{L(lang, 'Rematch', 'फिर से')}</button>
      }
    />
  );
}

function WallBoard({
  s, lang, names, mySide, local, status, busy, onAction, footer,
}: {
  s: WallState; lang: Lang; names: [string, string]; mySide: Side | null; local?: boolean; status?: string; busy?: boolean;
  onAction: (a: WallAction) => void; footer?: ReactNode;
}) {
  const [sel, setSel] = useState<number | null>(null);
  const [dest, setDest] = useState<[number, number] | null>(null);
  const [breachMode, setBreachMode] = useState(false);
  const myTurn = !s.over && mySide !== null && s.turn === mySide && !busy;
  const terr = territory(s);
  const est = estimate(s);
  useCallout(s.over ? 'walls-sealed' : !s.breach[0] || !s.breach[1] ? 'walls-breach#' + (s.breach[0] ? 1 : 0) + (s.breach[1] ? 1 : 0) : s.turns[0] === 0 && s.turn === 0 ? 'walls-start' : null);

  // A move from elsewhere (the bot, your friend) clears any half-made choice.
  const stamp = s.turns[0] + s.turns[1];
  const [seenStamp, setSeenStamp] = useState(stamp);
  if (seenStamp !== stamp) {
    setSeenStamp(stamp);
    setSel(null);
    setDest(null);
    setBreachMode(false);
  }

  const reachable = myTurn && sel !== null && !dest ? reach(s, sel) : [];
  const tapCell = (r: number, c: number) => {
    if (!myTurn) return;
    const pi = s.pieces.findIndex((p) => p.r === r && p.c === c);
    if (!dest && pi >= 0 && pi === sel) {
      setDest([r, c]); // stay put and build here
      return;
    }
    if (!dest && pi >= 0 && s.pieces[pi].side === s.turn) {
      setSel(pi);
      return;
    }
    if (sel !== null && !dest && reachable.some(([y, x]) => y === r && x === c)) {
      setDest([r, c]);
      buzz(10);
    }
  };
  const build = (dir: WDir) => {
    if (sel === null || !dest) return;
    buzz(breachMode ? [40, 20, 40] : 20);
    onAction({ piece: sel, r: dest[0], c: dest[1], dir, breach: breachMode });
  };
  const options = dest ? wallOptions(s, dest[0], dest[1], breachMode) : [];
  const turnName = names[s.turn];
  const myColour = mySide === 1 ? '●' : '◆';

  const piecesAt = new Map(s.pieces.map((p, i) => [p.r * WN + p.c, i]));
  return (
    <div className={`${styles.game} ${styles.gameWalls}`}>
      <div className={styles.purse}>
        <div><span className={styles.statLabel}>{names[0]}</span><b className={styles.blueTxt}>{s.over ? terr.land[0] : `~${est.mine}`}</b></div>
        <div className={styles.purseMid}>
          {s.over ? L(lang, 'Sealed', 'बंद') : status ?? (myTurn ? (local ? L(lang, `${turnName}'s move`, `${turnName} की चाल`) : L(lang, 'Your move', 'आपकी चाल')) : L(lang, `${turnName}'s move`, `${turnName} की चाल`))}
          <small className={styles.turnNo}>{L(lang, 'Turn', 'चाल')} {Math.min(Math.max(s.turns[0], s.turns[1]) + 1, WALL_TURNS)}/{WALL_TURNS}</small>
        </div>
        <div className={styles.purseR}><span className={styles.statLabel}>{names[1]}</span><b className={styles.redTxt}>{s.over ? terr.land[1] : `~${est.theirs}`}</b></div>
      </div>

      <div className={`${styles.wallBoard} ${myTurn ? (s.turn === 0 ? styles.boardBlue : styles.boardRed) : ''}`}>
        {Array.from({ length: WN * WN }, (_, k) => {
          const r = Math.floor(k / WN);
          const c = k % WN;
          const pi = piecesAt.get(k);
          const p = pi !== undefined ? s.pieces[pi] : null;
          const owner = s.over ? terr.owner[k] : est.near[k];
          const can = reachable.some(([y, x]) => y === r && x === c);
          const isDest = dest && dest[0] === r && dest[1] === c;
          const lw = s.lastWall && s.lastWall.r === r && s.lastWall.c === c ? s.lastWall.dir : null;
          const cls = [
            styles.wcell,
            owner === 0 ? styles.ownMe : owner === 1 ? styles.ownBot : '',
            terr.owner[k] !== null ? styles.settled : '',
            blockedW(s, r, c, 'right') && c < WN - 1 ? styles.wRight : '',
            blockedW(s, r, c, 'down') && r < WN - 1 ? styles.wDown : '',
            lw === 'right' || lw === 'down' ? styles.wNew : '',
            can ? styles.wCan : '',
            isDest ? styles.wDest : '',
          ].join(' ');
          return (
            <button key={k} className={cls} onClick={() => tapCell(r, c)} aria-label={`Row ${r + 1}, column ${c + 1}`}>
              {lw === 'up' && r > 0 && <i className={styles.wNewUp} />}
              {lw === 'left' && c > 0 && <i className={styles.wNewLeft} />}
              {p && (
                <span className={`${styles.wPiece} ${p.side === 0 ? styles.wPieceMe : styles.wPieceBot} ${pi === sel ? styles.wPieceSel : ''}`}>
                  {p.side === 0 ? '◆' : '●'}
                </span>
              )}
              {isDest && options.map((d) => (
                <span key={d} className={`${styles.wallHandle} ${breachMode ? styles.whBreach : ''} ${styles['wh_' + d]}`} onClick={(e) => { e.stopPropagation(); build(d); }} role="button" aria-label={`${breachMode ? 'Knock down' : 'Build'} wall ${d}`}>
                  {ARROW[d]}
                </span>
              ))}
            </button>
          );
        })}
      </div>

      {s.over ? (
        <>
          <p className={`${styles.outcome} ${mySide !== null && !local && terr.land[mySide] < terr.land[1 - mySide] ? styles.outcomeBad : ''}`}>
            {terr.land[0] === terr.land[1]
              ? L(lang, `Draw · ${terr.land[0]}–${terr.land[1]}`, `बराबरी · ${terr.land[0]}–${terr.land[1]}`)
              : (() => {
                const w = terr.land[0] > terr.land[1] ? 0 : 1;
                const who = !local && w === mySide ? L(lang, 'You win the siege', 'आप जीते') : L(lang, `${names[w]} wins the siege`, `${names[w]} जीता`);
                return `${w === 0 ? '◆' : '●'} ${who} · ${terr.land[0]}–${terr.land[1]}`;
              })()}
          </p>
          {footer}
        </>
      ) : dest ? (
        <>
          <p className={styles.note}>
            {options.length
              ? breachMode ? L(lang, 'Tap a red arrow to knock that wall down.', 'दीवार गिराने के लिए तीर दबाएँ।') : L(lang, 'Tap an arrow to build a wall on that side.', 'उस तरफ़ दीवार बनाने के लिए तीर दबाएँ।')
              : breachMode ? L(lang, 'No wall here to knock down.', 'यहाँ गिराने को दीवार नहीं।') : L(lang, 'No side left to wall here — pick another square.', 'यहाँ दीवार की जगह नहीं।')}
          </p>
          <div className={styles.keyRow} style={{ gridTemplateColumns: s.breach[s.turn] ? '1fr 1fr' : '1fr' }}>
            <button className={styles.btnGhost} onClick={() => { setDest(null); setBreachMode(false); }}>← {L(lang, 'Back', 'वापस')}</button>
            {s.breach[s.turn] && (
              <button className={`${styles.btnGhost} ${breachMode ? styles.modeOn : ''}`} onClick={() => setBreachMode(!breachMode)} aria-pressed={breachMode}>
                🔨 {L(lang, 'Breach (1×)', 'तोड़ें (1×)')}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className={styles.note}>
          {!myTurn
            ? mySide === null ? L(lang, 'Watching…', 'देख रहे हैं…') : L(lang, `Waiting for ${turnName}…`, `${turnName} का इंतज़ार…`)
            : sel === null
              ? local ? L(lang, `${turnName}: tap one of your ${s.turn === 0 ? '◆' : '●'} pieces.`, `${turnName}: अपना मोहरा चुनें।`) : L(lang, `Tap one of your ${myColour} pieces.`, `अपना ${myColour} मोहरा चुनें।`)
              : L(lang, 'Tap a glowing square to move there (or the piece itself to stay).', 'चमकते खाने पर जाएँ (या वहीं रहें)।')}
        </p>
      )}
      <p className={styles.legend}>
        <span><i className={styles.legMe} /> {names[0]}</span>
        <span><i className={styles.legBot} /> {names[1]}</span>
        <span>{L(lang, 'Solid colour = sealed land', 'गाढ़ा रंग = पक्की ज़मीन')}</span>
      </p>
    </div>
  );
}

/* ─────────────────────────── Leaderboard ─────────────────────────── */

const PID_KEY = 'ashylum-pid';
function playerId(): string {
  try {
    let p = localStorage.getItem(PID_KEY) || '';
    if (!/^[a-z0-9]{12,40}$/.test(p)) {
      p = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
      localStorage.setItem(PID_KEY, p);
    }
    return p;
  } catch {
    return 'anonymous000000';
  }
}
const savedName = () => { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } };

interface Posted { id: number; claim: string; rank: number | null; named: boolean }
async function postScore(game: GameId, score: number, tier: Tier, mode: 'solo' | 'friends'): Promise<Posted | null> {
  const name = savedName();
  try {
    const r = await api<{ id: number; claim: string; rank: number | null }>('/scores', {
      method: 'POST', body: { game, score, tier, mode, pid: playerId(), name },
    });
    return { ...r, named: !!name.trim() };
  } catch {
    return null;
  }
}

interface BoardGame { game: GameId; top: { name: string; score: number; tier: string; me: boolean }[]; yesterday: { name: string; score: number } | null; today: number; total: number }

function Leaderboard({ lang, initial = 'cipher' }: { lang: Lang; initial?: GameId }) {
  const [tab, setTab] = useState<GameId>(initial);
  const [data, setData] = useState<BoardGame[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let stop = false;
    api<{ games: BoardGame[] }>(`/leaderboard?pid=${playerId()}`)
      .then((r) => { if (!stop) setData(r.games); })
      .catch(() => { if (!stop) setFailed(true); });
    return () => { stop = true; };
  }, []);
  const g = data?.find((x) => x.game === tab);
  const meta = GAMES.find((x) => x.id === tab)!;
  const allToday = data?.reduce((a, x) => a + x.today, 0) ?? 0;
  const allTotal = data?.reduce((a, x) => a + x.total, 0) ?? 0;
  return (
    <section className={styles.board}>
      <div className={styles.boardHead}>
        <h2 className={styles.boardTitle}>{L(lang, "Today's leaderboard", 'आज का लीडरबोर्ड')}</h2>
        {data && (
          <span className={styles.boardCount}>
            <b>{allToday.toLocaleString('en-IN')}</b> {L(lang, 'games today', 'खेल आज')} · <b>{allTotal.toLocaleString('en-IN')}</b> {L(lang, 'all time', 'कुल')}
          </span>
        )}
      </div>
      <div className={styles.tabs} role="tablist">
        {GAMES.map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} className={`${styles.tab} ${tab === x.id ? styles.tabOn : ''}`} onClick={() => setTab(x.id)}>
            {x.icon} <span>{({ cipher: 'Cipher', knight: 'Knight', auction: 'Auction', walls: 'Walls', traitor: 'Traitor' } as Record<GameId, string>)[x.id]}</span>
          </button>
        ))}
      </div>
      {failed ? (
        <p className={styles.note}>{L(lang, 'Leaderboard is offline right now.', 'लीडरबोर्ड अभी उपलब्ध नहीं है।')}</p>
      ) : !g ? (
        <p className={styles.note}>{L(lang, 'Loading…', 'लोड हो रहा है…')}</p>
      ) : (
        <>
          {g.top[0] ? (
            <div className={styles.dayLeader}>
              <span className={styles.crownBig} aria-hidden="true">👑</span>
              <span>
                <small>{L(lang, 'Day Leader', 'दिन का नेता')} · {meta.name}</small>
                <b>{g.top[0].name}{g.top[0].me ? ` (${L(lang, 'you', 'आप')})` : ''}</b>
              </span>
              <span className={styles.dayScore}>{g.top[0].score}<small>{meta.unit}</small></span>
            </div>
          ) : (
            <div className={styles.dayLeader}>
              <span className={styles.crownBig} aria-hidden="true">👑</span>
              <span><small>{L(lang, 'Day Leader', 'दिन का नेता')}</small><b>{L(lang, 'The throne is empty. Take it.', 'सिंहासन ख़ाली है। ले लीजिए।')}</b></span>
            </div>
          )}
          {g.top.length > 1 && (
            <ol className={styles.boardList} start={2}>
              {g.top.slice(1).map((r, k) => (
                <li key={k} className={r.me ? styles.me : ''}>
                  <span className={styles.lRank}>{k + 2}</span>
                  <span className={styles.lName}>{r.name}{r.me ? ` · ${L(lang, 'you', 'आप')}` : ''}</span>
                  <span className={styles.lPts}>{r.score}</span>
                </li>
              ))}
            </ol>
          )}
          <p className={styles.boardFoot}>
            {g.today.toLocaleString('en-IN')} {L(lang, `${meta.name} games played today`, 'खेल आज')} · {g.total.toLocaleString('en-IN')} {L(lang, 'all time', 'कुल')}
            {g.yesterday && <> · {L(lang, 'Yesterday’s leader', 'कल के नेता')}: <b>{g.yesterday.name}</b> ({g.yesterday.score})</>}
          </p>
        </>
      )}
      <p className={styles.boardFoot}>{L(lang, 'Resets at midnight India time. Your best game of the day counts.', 'भारतीय समय आधी रात को रीसेट। दिन का आपका सबसे अच्छा खेल गिना जाता है।')}</p>
    </section>
  );
}

function BoardEntry({ lang, posted, game, onNamed }: { lang: Lang; posted: Posted | null | undefined; game: GameId; onNamed: (rank: number | null) => void }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const gname = GAMES.find((g) => g.id === game)!.name;
  if (posted === undefined) return <p className={styles.note}>{L(lang, 'Recording your game…', 'आपका खेल दर्ज हो रहा है…')}</p>;
  if (posted === null) return <p className={styles.note}>{L(lang, 'Offline — this game was not recorded.', 'ऑफ़लाइन — यह खेल दर्ज नहीं हुआ।')}</p>;
  if (posted.named) {
    return (
      <p className={styles.boardRank}>
        {posted.rank === 1
          ? <>👑 {L(lang, `You are today's ${gname} Day Leader!`, `आप आज के ${gname} दिन के नेता हैं!`)}</>
          : posted.rank
            ? <>🏆 {L(lang, `#${posted.rank} on today's ${gname} board`, `आज के ${gname} बोर्ड पर #${posted.rank}`)}</>
            : L(lang, 'Recorded. Your best game today is already on the board.', 'दर्ज हुआ।')}
      </p>
    );
  }
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      const n = name.trim();
      const r = await api<{ rank: number | null }>(`/scores/${posted.id}/name`, { method: 'POST', body: { claim: posted.claim, name: n } });
      try { localStorage.setItem(NAME_KEY, n); } catch { /* ignore */ }
      onNamed(r.rank);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.boardForm}>
      <p className={styles.note}>{L(lang, "Put your name on today's leaderboard", 'आज के लीडरबोर्ड पर अपना नाम डालें')}</p>
      <div className={styles.joinRow}>
        <input className={styles.input} value={name} onChange={(e) => setName(e.target.value)} maxLength={16} placeholder={L(lang, 'Your nickname', 'आपका उपनाम')} aria-label="Your nickname" />
        <button className={styles.btnGold} disabled={busy || !name.trim()} onClick={save}>{L(lang, 'Save', 'सेव')}</button>
      </div>
      {error && <p className={`${styles.note} ${styles.outcomeBad}`}>{error}</p>}
    </div>
  );
}


/* ─────────────────────────── Friend rooms ─────────────────────────── */

interface RoomAuth { code: string; token: string; seat: number }
type FriendsGame = 'traitor' | 'auction' | 'walls';
type RoomView = TableView | AuctionView | WallRoom;
const isAuctionView = (v: RoomView): v is AuctionView => (v as AuctionView).game === 'auction';
const isWallView = (v: RoomView): v is WallRoom => (v as WallRoom).game === 'walls';
const gameOfView = (v: RoomView): FriendsGame => (isWallView(v) ? 'walls' : isAuctionView(v) ? 'auction' : 'traitor');
const ROOM_GAME_LABEL: Record<FriendsGame, string> = { auction: '🩸 Blood Auction', walls: '🧱 Wall Siege', traitor: "🗡️ Traitor's Table" };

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

const recordedRooms = new Set<string>();
const roomLink = (code: string) => `https://khabardarjeeling.in/play/outwit?room=${code}`;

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
  const talk = useRoomTalk(auth, API);
  const { query: talkQuery, absorb: absorbTalk } = talk;

  // Rejoin a room this browser already has a seat in.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(ROOM_KEY) || 'null') as RoomAuth | null;
        if (saved && (!initialCode || saved.code === initialCode)) setAuth(saved);
        const saved2 = savedName();
        setName((n) => n || saved2); // never overwrite what was already typed
      } catch { /* ignore */ }
    });
    return () => cancelAnimationFrame(id);
  }, [initialCode]);

  // Keep the page title in step with the room's game (a joined link can be either).
  const roomGame: FriendsGame | null = view ? gameOfView(view) : null;
  useEffect(() => {
    if (roomGame) onGame(roomGame);
  }, [roomGame, onGame]);

  // Poll the room.
  useEffect(() => {
    if (!auth) return;
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ seat: number | null; view: RoomView } & TalkReply>(`/rooms/${auth.code}?token=${auth.token}${talkQuery()}`);
        if (stop) return;
        setView(r.view);
        absorbTalk(r);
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
  }, [auth, lang, talkQuery, absorbTalk]);

  const enter = async (path: string) => {
    setBusy(true);
    setError('');
    try {
      localStorage.setItem(NAME_KEY, name);
      const r = await api<RoomAuth & { view: RoomView }>(path, { method: 'POST', body: { name, game } });
      // An older Worker that doesn't know Wall Siege opens a Traitor's Table room instead.
      if (path === '/rooms' && gameOfView(r.view) !== game) {
        throw new Error(L(lang, 'Online rooms for this game are not switched on yet. Please try again later.', 'इस खेल के ऑनलाइन कमरे अभी चालू नहीं हैं।'));
      }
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
    const text = view && isWallView(view)
      ? `I challenge you to Wall Siege on Outwit — build walls, steal land. Room ${auth.code}`
      : view && isAuctionView(view)
        ? `Join my Outwit Blood Auction. 100 chips each — try to outbid me. Room ${auth.code}`
        : `Join my Outwit table — Traitor's Table. Trust me… or don't. Room ${auth.code}`;
    if (navigator.share) {
      try { await navigator.share({ title: 'Outwit', text, url: roomLink(auth.code) }); return; } catch { /* cancelled */ }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + roomLink(auth.code)), '_blank', 'noopener');
  };
  const copy = async () => {
    if (!auth) return;
    try { await navigator.clipboard.writeText(roomLink(auth.code)); setCopied(true); window.setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  // Record a finished room game on the leaderboard, once per room per browser.
  const [roomRank, setRoomRank] = useState<Posted | null | undefined>(undefined);
  const finished = view && view.phase === 'done' && auth ? auth.code : null;
  useEffect(() => {
    if (!finished || !view || !auth || recordedRooms.has(finished)) return;
    recordedRooms.add(finished);
    const me = auth.seat;
    let score: number;
    let tier: Tier;
    if (isWallView(view)) {
      const land = territory(view.board).land;
      score = land[me];
      const margin = land[me] - land[1 - me];
      tier = margin >= 8 ? 'leader' : margin >= 0 ? 'survived' : margin >= -6 ? 'ashylum' : 'out';
    } else if (isAuctionView(view)) {
      score = view.pts[me];
      tier = auctionTier(view, me);
    } else {
      score = view.pts[me];
      const st = standings(view);
      tier = !view.alive.includes(me) ? 'out' : (['leader', 'survived', 'survived', 'ashylum'] as Tier[])[st.indexOf(me)] ?? 'out';
    }
    say('tier-' + tier);
    postScore(gameOfView(view), score, tier, 'friends').then(setRoomRank);
  }, [finished, view, auth]);

  const err = error && <p className={`${styles.note} ${styles.outcomeBad}`}>{error}</p>;

  // Not in a room yet: create or join.
  if (!auth) {
    return (
      <div className={styles.game}>
        <h3 className={styles.ledgerTitle}>{L(lang, 'Play with friends', 'दोस्तों के साथ खेलें')}</h3>
        {!initialCode && (
          <div className={styles.gamePick} role="radiogroup" aria-label="Game">
            {(['walls', 'auction', 'traitor'] as FriendsGame[]).map((g) => (
              <button key={g} role="radio" aria-checked={game === g} className={`${styles.btnGhost} ${game === g ? styles.modeOn : ''}`} onClick={() => { setGame(g); onGame(g); }}>
                {ROOM_GAME_LABEL[g]}
              </button>
            ))}
          </div>
        )}
        <p className={styles.note}>
          {initialCode
            ? L(lang, 'Your friend invited you. Pick a nickname — no login.', 'आपके दोस्त ने बुलाया है। उपनाम चुनें — कोई लॉगिन नहीं।')
            : game === 'walls'
              ? L(lang, 'A 1-on-1 duel: you are blue, your friend is red, each on their own phone. No login.', 'आमने-सामने: आप नीले, दोस्त लाल, अपने-अपने फ़ोन पर।')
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
    const seats = isWallView(view) ? 2 : isAuctionView(view) ? AUCTION_SEATS : 7;
    const walls = isWallView(view);
    return (
      <div className={styles.game}>
        <p className={styles.lotLabel} style={{ textAlign: 'center' }}>
          {ROOM_GAME_LABEL[gameOfView(view)]} · {L(lang, 'Room code', 'कमरा कोड')}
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
              <span className={styles.lPersona}>
                {walls ? (i === 0 ? L(lang, '◆ blue · host', '◆ नीला · होस्ट') : L(lang, '● red', '● लाल')) + (p ? '' : ' · ' + L(lang, 'waiting for a friend', 'दोस्त का इंतज़ार')) : p ? (i === 0 ? L(lang, 'host', 'होस्ट') : L(lang, 'friend', 'दोस्त')) : L(lang, 'a bot if nobody joins', 'कोई न जुड़े तो बॉट')}
              </span>
              <span className={styles.lPts} />
            </li>
          ))}
        </ol>
        {host ? (
          <button className={styles.btnRed} disabled={busy || view.seats.length < 2} onClick={() => post('start', {})}>
            {view.seats.length < 2 ? L(lang, 'Waiting for a friend to join…', 'किसी दोस्त के जुड़ने का इंतज़ार…') : walls ? L(lang, 'Start the siege', 'घेराबंदी शुरू करें') : L(lang, `Start with ${view.seats.length} players + ${seats - view.seats.length} bots`, `${view.seats.length} खिलाड़ी + ${seats - view.seats.length} बॉट के साथ शुरू`)}
          </button>
        ) : (
          <p className={styles.note}>{L(lang, 'Waiting for the host to start…', 'होस्ट के शुरू करने का इंतज़ार…')}</p>
        )}
        {err}
        <RoomTalk talk={talk} seats={view.seats} me={auth.seat} lang={lang} game={gameOfView(view)} lobby />
        <button className={styles.backBtn} onClick={leave}>{L(lang, 'Leave room', 'कमरा छोड़ें')}</button>
      </div>
    );
  }

  return (
    <>
      <p className={styles.note} style={{ marginBottom: 10 }}>{L(lang, 'Room', 'कमरा')} <b>{auth.code}</b></p>
      {isWallView(view) ? (
        <RoomWalls view={view} me={auth.seat} lang={lang} busy={busy} onAction={(a) => post('move', { action: a, round: view.moves })} />
      ) : isAuctionView(view) ? (
        <AuctionBoard view={view} me={auth.seat} lang={lang} busy={busy} onBid={(n) => post('move', { bid: n, round: view.index })} />
      ) : (
        <TableBoard view={view} me={auth.seat} lang={lang} busy={busy} onMove={(m) => m && post('move', { move: m, round: view.round })} />
      )}
      {err}
      <RoomTalk talk={talk} seats={view.seats} me={auth.seat} lang={lang} game={gameOfView(view)} lobby={false} />
      {view.phase === 'done' && roomRank !== undefined && (
        <BoardEntry lang={lang} game={gameOfView(view)} posted={roomRank} onNamed={(rank) => setRoomRank((r) => (r ? { ...r, rank, named: true } : r))} />
      )}
      {view.phase === 'done' && (
        <div className={styles.resultActions}>
          <button className={styles.btnGhost} onClick={leave}>{L(lang, 'Leave room', 'कमरा छोड़ें')}</button>
        </div>
      )}
    </>
  );
}

/** Online Wall Siege: the room's board, with the turn clock (a missed turn is played by the bot). */
function RoomWalls({ view, me, lang, busy, onAction }: { view: WallRoom; me: number; lang: Lang; busy: boolean; onAction: (a: WallAction) => void }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (view.phase !== 'play') return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [view.phase]);
  const left = Math.max(0, Math.ceil((view.turnStartedAt + WALL_MOVE_TIMEOUT_MS - now) / 1000));
  const names: [string, string] = [view.seats[0]?.name ?? 'Blue', view.seats[1]?.name ?? 'Red'];
  const side = me === 0 || me === 1 ? (me as Side) : null;
  const yours = side !== null && view.board.turn === side;
  return (
    <WallBoard
      s={view.board} lang={lang} names={names} mySide={side} busy={busy}
      status={view.phase === 'play' && now > 0 ? `${yours ? L(lang, 'Your move', 'आपकी चाल') : names[view.board.turn]} · ⏱ ${left}s` : undefined}
      onAction={onAction}
    />
  );
}
