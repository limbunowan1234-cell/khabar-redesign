'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import styles from './ashylum.module.css';
import { bebas } from '@/lib/ashylumFont';

type GameId = 'memory' | 'light' | 'trust';
type Lang = 'en' | 'hi';
type Tier = 'leader' | 'survived' | 'ashylum' | 'out';
interface Result { game: GameId; score: number; tier: Tier; detail: string; isBest: boolean }

const BEST_KEY = 'ashylum-practice-best';

// Event-time randomness lives outside components so render stays pure.
const randInt = (n: number) => Math.floor(Math.random() * n);

const T = {
  en: {
    tagline: 'A game of survival, memory & friendship.',
    sub: 'Practise free before the 5-day season opens. No login, no votes — only results.',
    choose: 'Choose your trial',
    best: 'Best',
    play: 'Play',
    again: 'Play again',
    back: 'All games',
    share: 'Share score',
    season: 'The full 5-day season is coming',
    seasonText: '24 players. A Main Match every day. The bottom fall into the Ashylum. The Day Leader brings one back. Practise now and be ready.',
    tiers: { leader: 'Day Leader', survived: 'Survived', ashylum: 'Into the Ashylum', out: 'Eliminated' } as Record<Tier, string>,
    newBest: 'New personal best',
  },
  hi: {
    tagline: 'अस्तित्व, स्मृति और दोस्ती का खेल।',
    sub: '5 दिन का सीज़न शुरू होने से पहले मुफ़्त अभ्यास करें। न लॉगिन, न वोट — सिर्फ़ नतीजे।',
    choose: 'अपनी परीक्षा चुनें',
    best: 'सर्वश्रेष्ठ',
    play: 'खेलें',
    again: 'फिर खेलें',
    back: 'सभी खेल',
    share: 'स्कोर साझा करें',
    season: 'पूरा 5-दिन का सीज़न आ रहा है',
    seasonText: '24 खिलाड़ी। हर दिन मुख्य मुकाबला। नीचे वाले ऐशाइलम में गिरते हैं। दिन का नेता एक को वापस लाता है। अभी अभ्यास करें।',
    tiers: { leader: 'दिन का नेता', survived: 'बच गए', ashylum: 'ऐशाइलम में', out: 'बाहर' } as Record<Tier, string>,
    newBest: 'नया व्यक्तिगत रिकॉर्ड',
  },
};

const GAMES: { id: GameId; icon: string; name: string; skill: { en: string; hi: string }; blurb: { en: string; hi: string }; unit: string }[] = [
  {
    id: 'memory',
    icon: '🧠',
    name: 'Memory Vault',
    skill: { en: 'Memory', hi: 'स्मृति' },
    blurb: { en: 'A grid flashes once. Rebuild it. Each level adds a tile. Three lives.', hi: 'ग्रिड एक बार चमकेगा। उसे दोबारा बनाएँ। तीन जीवन।' },
    unit: 'levels',
  },
  {
    id: 'light',
    icon: '🕯️',
    name: 'Last Light',
    skill: { en: 'Survival', hi: 'अस्तित्व' },
    blurb: { en: 'The Ashylum trial. A sequence grows and speeds up until you break. One mistake ends it.', hi: 'क्रम बढ़ता और तेज़ होता है। एक ग़लती और खेल ख़त्म।' },
    unit: 'steps',
  },
  {
    id: 'trust',
    icon: '🤝',
    name: 'Trust Ledger',
    skill: { en: 'Friendship', hi: 'दोस्ती' },
    blurb: { en: 'Five contestants, eight rounds. Trust or betray. Read who is a real friend — the bottom two go home.', hi: 'पाँच प्रतियोगी, आठ राउंड। भरोसा या धोखा। असली दोस्त पहचानें।' },
    unit: 'points',
  },
];

function tierFor(game: GameId, score: number, rank?: number): Tier {
  if (game === 'trust') return rank === 1 ? 'leader' : rank! <= 3 ? 'survived' : rank === 4 ? 'ashylum' : 'out';
  const [a, b, c] = game === 'memory' ? [3, 6, 9] : [5, 8, 11];
  return score >= c ? 'leader' : score >= b ? 'survived' : score >= a ? 'ashylum' : 'out';
}

function buzz(pattern: number | number[]) {
  if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(pattern);
}

export default function AshylumArcade() {
  const [lang, setLang] = useState<Lang>('en');
  const [view, setView] = useState<'menu' | GameId>('menu');
  const [best, setBest] = useState<Record<GameId, number>>({ memory: 0, light: 0, trust: 0 });
  const [result, setResult] = useState<Result | null>(null);
  const [round, setRound] = useState(0); // remount key so "Play again" starts fresh
  const t = T[lang];

  // Read saved bests after hydration (localStorage is browser-only).
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
        setBest((b) => ({ ...b, ...saved }));
      } catch {
        /* private mode: bests just aren't remembered */
      }
    });
    return () => cancelAnimationFrame(id);
  }, []);

  const finish = useCallback(
    (game: GameId, score: number, detail: string, rank?: number) => {
      const isBest = score > (best[game] || 0);
      if (isBest) {
        const next = { ...best, [game]: score };
        setBest(next);
        try { localStorage.setItem(BEST_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      }
      setResult({ game, score, tier: tierFor(game, score, rank), detail, isBest });
    },
    [best],
  );

  const open = (g: GameId) => {
    setResult(null);
    setRound((r) => r + 1);
    setView(g);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const share = async (r: Result) => {
    const game = GAMES.find((g) => g.id === r.game)!;
    const text = `I scored ${r.score} ${game.unit} in ${game.name} — ${T.en.tiers[r.tier]}! Can you survive the Ashylum?`;
    const url = 'https://khabardarjeeling.in/play/ashylum';
    if (navigator.share) {
      try { await navigator.share({ title: 'Ashylum', text, url }); return; } catch { /* cancelled */ }
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text + ' ' + url), '_blank', 'noopener');
  };

  const game = view === 'menu' ? null : GAMES.find((g) => g.id === view)!;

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
                <button key={g.id} className={`${styles.card} ${g.id === 'light' ? styles.cardDark : ''}`} onClick={() => open(g.id)}>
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
              <div className={styles.stageBest}>{t.best}: {best[game!.id] || 0}</div>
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
                  <button className={styles.btnGold} onClick={() => open(result.game)}>{t.again}</button>
                  <button className={styles.btnGhost} onClick={() => share(result)}>{t.share}</button>
                  <button className={styles.btnGhost} onClick={() => setView('menu')}>{t.back}</button>
                </div>
              </div>
            ) : view === 'memory' ? (
              <MemoryVault key={round} lang={lang} onEnd={(s) => finish('memory', s, `Cleared ${s} level${s === 1 ? '' : 's'} before losing all three lives.`)} />
            ) : view === 'light' ? (
              <LastLight key={round} lang={lang} onEnd={(s) => finish('light', s, `You repeated a sequence of ${s} before the light went out.`)} />
            ) : (
              <TrustLedger key={round} lang={lang} onEnd={(s, rank, note) => finish('trust', s, note, rank)} />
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

/* ─────────────────────────── Memory Vault ─────────────────────────── */

function MemoryVault({ lang, onEnd }: { lang: Lang; onEnd: (score: number) => void }) {
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState(3);
  const [phase, setPhase] = useState<'ready' | 'show' | 'recall' | 'good' | 'bad'>('ready');
  const [pattern, setPattern] = useState<number[]>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [wrong, setWrong] = useState<number | null>(null);
  const timers = useRef<number[]>([]);
  const size = level <= 4 ? 4 : 5;
  const cells = size * size;

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const deal = (lv: number) => {
    const sz = lv <= 4 ? 16 : 25;
    const n = Math.min(sz - 4, 2 + lv);
    const all = Array.from({ length: sz }, (_, i) => i);
    for (let i = all.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [all[i], all[j]] = [all[j], all[i]];
    }
    setPattern(all.slice(0, n));
    setPicked([]);
    setWrong(null);
    setPhase('show');
    later(() => setPhase('recall'), 900 + n * 160);
  };

  const tap = (i: number) => {
    if (phase !== 'recall' || picked.includes(i)) return;
    if (!pattern.includes(i)) {
      setWrong(i);
      setPhase('bad');
      buzz([60, 40, 90]);
      const left = lives - 1;
      setLives(left);
      later(() => (left <= 0 ? onEnd(level - 1) : deal(level)), 1000);
      return;
    }
    const next = [...picked, i];
    setPicked(next);
    if (next.length === pattern.length) {
      setPhase('good');
      buzz(30);
      later(() => {
        setLevel(level + 1);
        deal(level + 1);
      }, 700);
    }
  };

  return (
    <div className={styles.game}>
      <div className={styles.hud}>
        <span>{lang === 'en' ? 'Level' : 'स्तर'} <b>{level}</b></span>
        <span className={styles.hudMid}>
          {phase === 'show' ? (lang === 'en' ? 'Memorise' : 'याद करें') : phase === 'recall' ? `${picked.length}/${pattern.length}` : phase === 'good' ? '✓' : phase === 'bad' ? '✕' : ''}
        </span>
        <span aria-label={`${lives} lives`}>{'♥'.repeat(lives)}<span className={styles.lost}>{'♥'.repeat(3 - lives)}</span></span>
      </div>
      <div className={styles.grid} style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }}>
        {Array.from({ length: cells }, (_, i) => {
          const show = (phase === 'show' && pattern.includes(i)) || ((phase === 'bad' || phase === 'good') && pattern.includes(i));
          const cls = wrong === i ? styles.tileWrong : picked.includes(i) ? styles.tilePicked : show ? styles.tileLit : '';
          return <button key={`${level}-${i}`} aria-label={`Tile ${i + 1}`} className={`${styles.tile} ${cls}`} onClick={() => tap(i)} disabled={phase !== 'recall'} />;
        })}
      </div>
      {phase === 'ready' && (
        <button className={styles.btnGold} onClick={() => deal(1)}>
          {lang === 'en' ? 'Open the vault' : 'तिजोरी खोलें'}
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── Last Light ─────────────────────────── */

const SIGILS = ['◆', '▲', '●', '■'];

function LastLight({ lang, onEnd }: { lang: Lang; onEnd: (score: number) => void }) {
  const [seq, setSeq] = useState<number[]>([]);
  const [lit, setLit] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'dead'>('ready');
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const rnd = () => randInt(4);

  const play = (s: number[]) => {
    setPhase('show');
    setStep(0);
    const on = Math.max(240, 520 - s.length * 22);
    const gap = Math.max(110, 200 - s.length * 8);
    s.forEach((p, i) => {
      later(() => setLit(p), 450 + i * (on + gap));
      later(() => setLit(null), 450 + i * (on + gap) + on);
    });
    later(() => setPhase('input'), 450 + s.length * (on + gap));
  };

  const start = () => {
    const s = [rnd(), rnd(), rnd()];
    setSeq(s);
    play(s);
  };

  const press = (p: number) => {
    if (phase !== 'input') return;
    setLit(p);
    later(() => setLit(null), 150);
    if (seq[step] !== p) {
      setPhase('dead');
      buzz([80, 50, 160]);
      later(() => onEnd(seq.length - 1), 1300);
      return;
    }
    if (step + 1 === seq.length) {
      buzz(20);
      const s = [...seq, rnd()];
      setSeq(s);
      later(() => play(s), 550);
    } else setStep(step + 1);
  };

  return (
    <div className={`${styles.game} ${styles.gameDark}`}>
      <div className={styles.hud}>
        <span>{lang === 'en' ? 'Sequence' : 'क्रम'} <b>{seq.length || '—'}</b></span>
        <span className={styles.hudMid}>
          {phase === 'show' ? (lang === 'en' ? 'Watch' : 'देखें') : phase === 'input' ? `${step}/${seq.length}` : phase === 'dead' ? (lang === 'en' ? 'The light is out' : 'रोशनी बुझ गई') : ''}
        </span>
        <span />
      </div>
      <div className={styles.pads}>
        {SIGILS.map((s, i) => (
          <button key={i} className={`${styles.pad} ${lit === i ? styles.padLit : ''} ${phase === 'dead' ? styles.padDead : ''}`} onClick={() => press(i)} aria-label={`Pad ${i + 1}`}>
            {s}
          </button>
        ))}
      </div>
      {phase === 'ready' && (
        <button className={styles.btnRed} onClick={start}>
          {lang === 'en' ? 'Light it' : 'रोशनी जलाएँ'}
        </button>
      )}
    </div>
  );
}

/* ─────────────────────────── Trust Ledger ─────────────────────────── */

type Move = 'T' | 'B';
interface Bot { id: number; name: string; emoji: string; persona: string; decide: (mem: Move[], rnd: () => number) => Move }

const BOTS: Bot[] = [
  { id: 1, name: 'Pema', emoji: '🌸', persona: 'Loyal friend — always trusts', decide: () => 'T' },
  { id: 2, name: 'Karan', emoji: '🪞', persona: 'The mirror — copies what you did to him last time', decide: (m) => (m.length ? m[m.length - 1] : 'T') },
  { id: 3, name: 'Zoya', emoji: '🦈', persona: 'The shark — betrays almost every time', decide: (_m, r) => (r() < 0.85 ? 'B' : 'T') },
  { id: 4, name: 'Omar', emoji: '🎲', persona: 'Wildcard — flips a coin', decide: (_m, r) => (r() < 0.5 ? 'B' : 'T') },
  { id: 5, name: 'Leela', emoji: '🐘', persona: 'Never forgets — trusts until you betray her once', decide: (m) => (m.includes('B') ? 'B' : 'T') },
];
const ROUNDS = 8;
const PAY: Record<string, [number, number]> = { TT: [3, 3], TB: [0, 5], BT: [5, 0], BB: [1, 1] };
const YOU = 0;

function TrustLedger({ lang, onEnd }: { lang: Lang; onEnd: (score: number, rank: number, note: string) => void }) {
  // mem[a][b] = moves b has played against a (what a remembers about b)
  const st = useRef({ mem: Array.from({ length: 6 }, () => Array.from({ length: 6 }, () => [] as Move[])), rep: Array.from({ length: 6 }, () => [] as Move[]) });
  const [pts, setPts] = useState<number[]>([0, 0, 0, 0, 0, 0]);
  const [roundNo, setRoundNo] = useState(1);
  const [pairs, setPairs] = useState<[number, number][]>(() => pair());
  const [reveal, setReveal] = useState<{ me: Move; them: Move; others: { a: number; b: number; ma: Move; mb: Move }[] } | null>(null);
  const [done, setDone] = useState(false);

  function pair(): [number, number][] {
    const ids = [0, 1, 2, 3, 4, 5];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return [[ids[0], ids[1]], [ids[2], ids[3]], [ids[4], ids[5]]];
  }

  const myPair = pairs.find((p) => p.includes(YOU))!;
  const opp = myPair[0] === YOU ? myPair[1] : myPair[0];
  const bot = (id: number) => BOTS[id - 1];
  const name = (id: number) => (id === YOU ? (lang === 'en' ? 'You' : 'आप') : bot(id).name);
  const emoji = (id: number) => (id === YOU ? '🫵' : bot(id).emoji);

  const choose = (me: Move) => {
    const s = st.current;
    const next = [...pts];
    const record = (a: number, b: number, ma: Move, mb: Move) => {
      const [pa, pb] = PAY[ma + mb];
      next[a] += pa;
      next[b] += pb;
      s.mem[a][b].push(mb);
      s.mem[b][a].push(ma);
      s.rep[a].push(ma);
      s.rep[b].push(mb);
    };
    const them = bot(opp).decide(s.mem[opp][YOU], Math.random);
    record(YOU, opp, me, them);
    const others = pairs
      .filter((p) => !p.includes(YOU))
      .map(([a, b]) => {
        const ma = bot(a).decide(s.mem[a][b], Math.random);
        const mb = bot(b).decide(s.mem[b][a], Math.random);
        record(a, b, ma, mb);
        return { a, b, ma, mb };
      });
    buzz(me === 'B' ? [40, 30, 40] : 25);
    setPts(next);
    setReveal({ me, them, others });
  };

  const nextRound = () => {
    if (roundNo >= ROUNDS) {
      setDone(true);
      return;
    }
    setRoundNo(roundNo + 1);
    setPairs(pair());
    setReveal(null);
  };

  const standings = [0, 1, 2, 3, 4, 5].map((id) => ({ id, p: pts[id] })).sort((a, b) => b.p - a.p || (a.id === YOU ? -1 : b.id === YOU ? 1 : 0));
  const myRank = standings.findIndex((s) => s.id === YOU) + 1;
  const trustRate = (id: number) => {
    const r = st.current.rep[id];
    return r.length ? Math.round((r.filter((m) => m === 'T').length / r.length) * 100) : null;
  };

  if (done)
    return (
      <div className={styles.game}>
        <h3 className={styles.ledgerTitle}>{lang === 'en' ? 'Final ledger' : 'अंतिम खाता'}</h3>
        <ol className={styles.ledger}>
          {standings.map((s, i) => (
            <li key={s.id} className={`${s.id === YOU ? styles.me : ''} ${i >= 4 ? styles.outRow : ''}`}>
              <span className={styles.lRank}>{i + 1}</span>
              <span className={styles.lName}>{emoji(s.id)} {name(s.id)}</span>
              <span className={styles.lPersona}>{s.id === YOU ? `${trustRate(YOU)}% trust` : bot(s.id).persona}</span>
              <span className={styles.lPts}>{s.p}</span>
            </li>
          ))}
        </ol>
        <p className={styles.note}>{lang === 'en' ? 'Bottom two are eliminated. Personalities revealed.' : 'नीचे के दो बाहर। व्यक्तित्व उजागर।'}</p>
        <button
          className={styles.btnGold}
          onClick={() =>
            onEnd(pts[YOU], myRank, `You finished #${myRank} of 6 with ${pts[YOU]} points, trusting ${trustRate(YOU)}% of the time.`)
          }
        >
          {lang === 'en' ? 'See your verdict' : 'अपना फ़ैसला देखें'}
        </button>
      </div>
    );

  const rate = trustRate(opp);
  return (
    <div className={styles.game}>
      <div className={styles.hud}>
        <span>{lang === 'en' ? 'Round' : 'राउंड'} <b>{roundNo}/{ROUNDS}</b></span>
        <span className={styles.hudMid}>{lang === 'en' ? 'Your points' : 'आपके अंक'}: <b>{pts[YOU]}</b></span>
        <span>#{myRank}</span>
      </div>

      <div className={styles.faceoff}>
        <div className={styles.face}>
          <span className={styles.faceEmoji}>🫵</span>
          <span>{name(YOU)}</span>
          {reveal && <span className={reveal.me === 'T' ? styles.moveT : styles.moveB}>{reveal.me === 'T' ? '🤝 Trust' : '🗡 Betray'}</span>}
        </div>
        <span className={styles.vs}>VS</span>
        <div className={styles.face}>
          <span className={styles.faceEmoji}>{emoji(opp)}</span>
          <span>{name(opp)}</span>
          {reveal ? (
            <span className={reveal.them === 'T' ? styles.moveT : styles.moveB}>{reveal.them === 'T' ? '🤝 Trust' : '🗡 Betray'}</span>
          ) : (
            <span className={styles.rep}>{rate === null ? (lang === 'en' ? 'No record yet' : 'अभी कोई रिकॉर्ड नहीं') : `${lang === 'en' ? 'Trusted' : 'भरोसा'} ${rate}% ${lang === 'en' ? 'of the time' : 'बार'}`}</span>
          )}
        </div>
      </div>

      {!reveal ? (
        <>
          <p className={styles.note}>
            {lang === 'en'
              ? 'Both trust: +3 each. Betray a truster: +5 for you, 0 for them. Both betray: +1 each.'
              : 'दोनों भरोसा: +3। भरोसे वाले को धोखा: आपको +5। दोनों धोखा: +1।'}
          </p>
          <div className={styles.choiceRow}>
            <button className={styles.btnTrust} onClick={() => choose('T')}>🤝 {lang === 'en' ? 'Trust' : 'भरोसा'}</button>
            <button className={styles.btnBetray} onClick={() => choose('B')}>🗡 {lang === 'en' ? 'Betray' : 'धोखा'}</button>
          </div>
        </>
      ) : (
        <>
          <p className={styles.outcome}>
            +{PAY[reveal.me + reveal.them][0]} {lang === 'en' ? 'for you' : 'आपको'} · +{PAY[reveal.me + reveal.them][1]} {lang === 'en' ? 'for' : ''} {name(opp)}
          </p>
          <ul className={styles.others}>
            {reveal.others.map((o) => (
              <li key={o.a}>
                {emoji(o.a)} {name(o.a)} {o.ma === 'T' ? '🤝' : '🗡'} · {o.mb === 'T' ? '🤝' : '🗡'} {name(o.b)} {emoji(o.b)}
              </li>
            ))}
          </ul>
          <button className={styles.btnGold} onClick={nextRound}>
            {roundNo >= ROUNDS ? (lang === 'en' ? 'Final ledger' : 'अंतिम खाता') : lang === 'en' ? 'Next round' : 'अगला राउंड'}
          </button>
        </>
      )}

      <div className={styles.mini}>
        {standings.map((s, i) => (
          <span key={s.id} className={`${styles.miniItem} ${s.id === YOU ? styles.me : ''} ${i >= 4 ? styles.danger : ''}`}>
            {emoji(s.id)} {s.p}
          </span>
        ))}
      </div>
    </div>
  );
}
