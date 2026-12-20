'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { Crest, SportsBar } from '@/components/sports/ui';
import s from '@/app/sports/Sports.module.css';
import l from '../Live.module.css';
import { SPORTS_API, fmtKickoff, teamColor, type Match, type MatchEvent, type Player, type Team } from '@/lib/sports';

type LiveEvent = MatchEvent & { viaLink: boolean };
type LiveData = {
  tournament: { name: string; slug: string; teamSize: number; venue: string | null };
  undoHours: number;
  teams: Team[]; players: Player[]; matches: Match[]; events: LiveEvent[];
};
type GoalKind = 'goal' | 'penalty' | 'own_goal';

const KIND_LABEL: Record<GoalKind, string> = { goal: 'Goal', penalty: 'Penalty', own_goal: 'Own goal' };
const OTHER = '__other';
const NAME_KEY = 'sports-live-name';

const istToday = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

// The match most likely being watched: one that is live, else the next one up, else the last one played.
function defaultMatch(ms: Match[]): number | null {
  const live = ms.find((m) => m.status === 'live');
  if (live) return live.matchNo;
  const today = istToday();
  const next = ms.filter((m) => m.status === 'scheduled' && (m.kickoff || '9999').slice(0, 10) >= today)
    .sort((a, b) => (a.kickoff || '9999').localeCompare(b.kickoff || '9999') || a.matchNo - b.matchNo)[0];
  if (next) return next.matchNo;
  const done = ms.filter((m) => m.status === 'ft');
  return done.length ? done[done.length - 1].matchNo : ms[0]?.matchNo ?? null;
}

export default function LiveClient({ token }: { token: string }) {
  const API = SPORTS_API + '/live/' + encodeURIComponent(token);
  const [data, setData] = useState<LiveData | null>(null);
  const [dead, setDead] = useState('');
  const [name, setName] = useState('');
  const [matchNo, setMatchNo] = useState<number | null>(null);
  const [toast, setToast] = useState<{ text: string; bad?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  // goal form
  const [side, setSide] = useState<'home' | 'away' | null>(null);
  const [kind, setKind] = useState<GoalKind>('goal');
  const [pick, setPick] = useState('');
  const [scorer, setScorer] = useState('');
  const [minute, setMinute] = useState('');
  // man of the match form
  const [mSide, setMSide] = useState<'home' | 'away' | null>(null);
  const [mPick, setMPick] = useState('');
  const [mName, setMName] = useState('');

  const say = useCallback((text: string, bad = false) => {
    setToast({ text, bad });
    window.setTimeout(() => setToast((t) => (t && t.text === text ? null : t)), bad ? 6000 : 3500);
  }, []);

  useEffect(() => {
    try { setName(localStorage.getItem(NAME_KEY) || ''); } catch { /* private mode */ }
  }, []);
  const changeName = (v: string) => {
    setName(v);
    try { localStorage.setItem(NAME_KEY, v); } catch { /* private mode */ }
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(API, { cache: 'no-store' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { setDead(json.error || 'This link is not active.'); return; }
      setDead('');
      setData(json as LiveData);
    } catch { /* offline: keep what is on screen */ }
  }, [API]);

  useEffect(() => {
    load();
    const t = window.setInterval(() => { if (!document.hidden) load(); }, 10_000);
    const onVis = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', onVis); };
  }, [load]);

  const teams = useMemo(() => new Map((data?.teams || []).map((t) => [t.id, t])), [data]);
  const playable = useMemo(
    () => (data?.matches || []).filter((m) => m.homeTeamId && m.awayTeamId && m.status !== 'cancelled' && m.status !== 'postponed'),
    [data],
  );
  useEffect(() => {
    if (matchNo === null && playable.length) setMatchNo(defaultMatch(playable));
  }, [playable, matchNo]);

  const match = playable.find((m) => m.matchNo === matchNo) || null;
  const home = match ? teams.get(match.homeTeamId!) : undefined;
  const away = match ? teams.get(match.awayTeamId!) : undefined;
  const events = (data?.events || []).filter((e) => match && e.matchId === match.id);
  const finished = match?.status === 'ft';
  const nameOk = name.trim().length >= 2;

  const resetGoal = () => { setPick(''); setScorer(''); setMinute(''); };

  async function call(method: 'POST' | 'DELETE', path: string, body?: unknown) {
    setBusy(true);
    try {
      const res = await fetch(API + path, {
        method, cache: 'no-store',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) { say(json.error || 'That did not save. Try again.', true); return null; }
      return json;
    } catch {
      say('No connection. Check your phone signal and try again.', true);
      return null;
    } finally {
      setBusy(false);
    }
  }

  // The team whose player put it in: the scoring team, or for an own goal the other one.
  const scoringSide = side && (kind === 'own_goal' ? (side === 'home' ? 'away' : 'home') : side);
  const scorerTeam = match && scoringSide ? teams.get(scoringSide === 'home' ? match.homeTeamId! : match.awayTeamId!) : undefined;
  const squad = (data?.players || []).filter((p) => scorerTeam && p.teamId === scorerTeam.id);
  const useList = squad.length > 0 && pick !== OTHER;
  const goalReady = nameOk && !!side && !busy && (squad.length > 0 && pick && pick !== OTHER ? true : (squad.length === 0 || pick === OTHER) && scorer.trim().length >= 2);

  async function saveGoal() {
    if (!match || !side || !scorerTeam) return;
    const body: Record<string, unknown> = { teamId: scorerTeam.id, kind, by: name.trim() };
    if (pick && pick !== OTHER) body.playerId = pick; else body.playerName = scorer.trim();
    if (minute.trim() !== '') body.minute = Number(minute);
    const forTeam = side === 'home' ? home : away;
    const who = pick && pick !== OTHER ? squad.find((p) => p.id === pick)?.name : scorer.trim();
    const out = await call('POST', `/matches/${match.matchNo}/goals`, body);
    if (!out) return;
    say(`${KIND_LABEL[kind]} saved: ${who}${minute.trim() ? ` (${minute}′)` : ''} for ${forTeam?.name}`);
    resetGoal();
    setSide(null);
    setKind('goal');
    load();
  }

  async function undo(e: LiveEvent) {
    if (!match || !window.confirm('Undo this goal?')) return;
    const out = await call('DELETE', `/events/${e.id}`);
    if (out) { say('Goal removed.'); load(); }
  }

  const mTeam = match && mSide ? teams.get(mSide === 'home' ? match.homeTeamId! : match.awayTeamId!) : undefined;
  const mSquad = (data?.players || []).filter((p) => mTeam && p.teamId === mTeam.id);
  const mUseList = mSquad.length > 0 && mPick !== OTHER;
  const potmReady = nameOk && !!mSide && !busy && (mSquad.length > 0 && mPick && mPick !== OTHER ? true : (mSquad.length === 0 || mPick === OTHER) && mName.trim().length >= 2);

  async function savePotm() {
    if (!match || !mSide || !mTeam) return;
    const body: Record<string, unknown> = { teamId: mTeam.id, by: name.trim() };
    if (mPick && mPick !== OTHER) body.playerId = mPick; else body.playerName = mName.trim();
    const who = mPick && mPick !== OTHER ? mSquad.find((p) => p.id === mPick)?.name : mName.trim();
    const out = await call('POST', `/matches/${match.matchNo}/potm`, body);
    if (!out) return;
    say(`Man of the Match saved: ${who}. The match is now full time.`);
    setMSide(null); setMPick(''); setMName('');
    load();
  }

  const crestStyle = (t?: Team) => ({ '--c': teamColor(t, '#888') }) as CSSProperties;

  if (dead) {
    return (
      <div className={s.page}>
        <SportsBar />
        <div className={l.dead}>
          <h1 className={l.title}>This link is not active</h1>
          <p className={l.sub}>{dead}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={s.page}>
      <SportsBar back={data ? { href: `/sports/${data.tournament.slug}`, label: 'Tournament' } : undefined} />
      <main className={l.wrap}>
        <header>
          <p className={l.h} style={{ margin: 0 }}>Live scoring</p>
          <h1 className={l.title}>{data ? data.tournament.name : 'Loading…'}</h1>
          <p className={l.sub}>Log goals as they happen and the Man of the Match at the end. Everyone sees it on the site straight away.</p>
        </header>

        {!data ? null : (
          <>
            <section className={l.card}>
              <label className={l.label} htmlFor="by">Your name</label>
              <input id="by" className={l.input} value={name} onChange={(e) => changeName(e.target.value)} placeholder="So the sports desk knows who logged it" autoComplete="name" maxLength={40} />
            </section>

            <section className={l.card}>
              <label className={l.label} htmlFor="match">Match</label>
              <select id="match" className={l.select} value={matchNo ?? ''} onChange={(e) => { setMatchNo(Number(e.target.value)); setSide(null); setMSide(null); resetGoal(); }}>
                {playable.length === 0 && <option value="">No matches with both teams set yet</option>}
                {playable.map((m) => (
                  <option key={m.id} value={m.matchNo}>
                    {`M${m.matchNo} · ${teams.get(m.homeTeamId!)?.name} v ${teams.get(m.awayTeamId!)?.name} · ${fmtKickoff(m.kickoff, true, true)}${m.status === 'live' ? ' · LIVE' : m.status === 'ft' ? ' · FT' : ''}`}
                  </option>
                ))}
              </select>
            </section>

            {match && (
              <>
                <section className={l.card} aria-live="polite">
                  <div className={l.score}>
                    <div className={l.side}><span style={crestStyle(home)}><Crest team={home} large /></span>{home?.name}</div>
                    <div>
                      <div className={l.num}>{match.status === 'scheduled' ? 'v' : `${match.homeScore ?? 0} – ${match.awayScore ?? 0}`}</div>
                      <div style={{ display: 'grid', justifyItems: 'center' }}>
                        <span className={`${l.state} ${match.status === 'live' ? l.stateLive : match.status === 'ft' ? l.stateFt : ''}`}>
                          {match.status === 'live' ? 'Live' : match.status === 'ft' ? 'Full time' : 'Not started'}
                        </span>
                      </div>
                    </div>
                    <div className={l.side}><span style={crestStyle(away)}><Crest team={away} large /></span>{away?.name}</div>
                  </div>
                </section>

                <section className={l.card}>
                  <h2 className={l.h}>Log a goal</h2>
                  {finished ? (
                    <p className={l.empty}>This match is at full time, so goals are closed. If a goal is wrong, ask the sports desk to correct it.</p>
                  ) : (
                    <div className={l.row}>
                      <div>
                        <span className={l.label}>Who scored?</span>
                        <div className={l.teamBtns}>
                          {([['home', home], ['away', away]] as const).map(([k, t]) => (
                            <button key={k} type="button" className={`${l.teamBtn} ${side === k ? l.teamBtnOn : ''}`}
                              onClick={() => { setSide(k); resetGoal(); }} aria-pressed={side === k}>
                              <span style={crestStyle(t)}><Crest team={t} /></span>
                              {t?.name}
                              <small>tap for a goal</small>
                            </button>
                          ))}
                        </div>
                      </div>

                      {side && (
                        <>
                          <div>
                            <span className={l.label}>Type</span>
                            <div className={l.seg} role="group" aria-label="Type of goal">
                              {(Object.keys(KIND_LABEL) as GoalKind[]).map((k) => (
                                <button key={k} type="button" className={`${l.segBtn} ${kind === k ? l.segOn : ''}`} onClick={() => { setKind(k); resetGoal(); }} aria-pressed={kind === k}>{KIND_LABEL[k]}</button>
                              ))}
                            </div>
                            {kind === 'own_goal' && <p className={l.hint} style={{ marginTop: 8 }}>The goal counts for {(side === 'home' ? home : away)?.name}. Name the {scorerTeam?.name} player who put it in his own net.</p>}
                          </div>

                          <div>
                            <label className={l.label} htmlFor="scorer">{kind === 'own_goal' ? 'Who put it in?' : 'Scorer'}</label>
                            {squad.length > 0 && (
                              <select id="scorer" className={l.select} value={pick} onChange={(e) => setPick(e.target.value)} style={{ marginBottom: useList ? 0 : 8 }}>
                                <option value="">Pick a player…</option>
                                {squad.map((p) => <option key={p.id} value={p.id}>{p.number != null ? `${p.number} · ` : ''}{p.name}</option>)}
                                <option value={OTHER}>Someone else (type the name)</option>
                              </select>
                            )}
                            {!useList && (
                              <input id={squad.length ? undefined : 'scorer'} className={l.input} value={scorer} onChange={(e) => setScorer(e.target.value)} placeholder="Player name" maxLength={40} autoComplete="off" />
                            )}
                          </div>

                          <div>
                            <label className={l.label} htmlFor="minute">Minute (optional)</label>
                            <input id="minute" className={l.input} inputMode="numeric" pattern="[0-9]*" value={minute} onChange={(e) => setMinute(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="e.g. 12" />
                          </div>

                          <button type="button" className={l.go} disabled={!goalReady} onClick={saveGoal}>
                            {busy ? 'Saving…' : `Save goal for ${(side === 'home' ? home : away)?.name}`}
                          </button>
                          {!nameOk && <p className={l.hint}>Type your name at the top first.</p>}
                        </>
                      )}
                    </div>
                  )}
                </section>

                <section className={l.card}>
                  <h2 className={l.h}>Goals</h2>
                  {events.length === 0 ? <p className={l.empty}>No goals logged yet.</p> : (
                    <ul className={l.events}>
                      {events.map((e) => {
                        const et = teams.get(e.teamId);
                        const forTeam = e.kind === 'own_goal' ? (e.teamId === match.homeTeamId ? away : home) : et;
                        return (
                          <li key={e.id} className={l.ev} style={crestStyle(forTeam)}>
                            <span className={l.min}>{e.minute != null ? `${e.minute}′` : '–'}</span>
                            <span>
                              <span className={l.evName}>{e.playerName}{e.kind === 'penalty' ? ' (pen)' : e.kind === 'own_goal' ? ' (own goal)' : ''}</span>
                              <br /><span className={l.evMeta}>for {forTeam?.name}</span>
                            </span>
                            {e.viaLink ? <button type="button" className={l.ghost} onClick={() => undo(e)} disabled={busy}>Undo</button> : <span />}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  <p className={l.hint} style={{ marginTop: 10 }}>Logged a goal by mistake? Tap Undo within {data.undoHours} hours. Older ones need the sports desk.</p>
                </section>

                <section className={l.card}>
                  <h2 className={l.h}>Man of the Match</h2>
                  {match.potmName && <p className={l.potm}>★ {match.potmName}</p>}
                  <div className={l.row}>
                    <div>
                      <span className={l.label}>Which team does he play for?</span>
                      <div className={l.teamBtns}>
                        {([['home', home], ['away', away]] as const).map(([k, t]) => (
                          <button key={k} type="button" className={`${l.teamBtn} ${mSide === k ? l.teamBtnOn : ''}`}
                            onClick={() => { setMSide(k); setMPick(''); setMName(''); }} aria-pressed={mSide === k}>
                            <span style={crestStyle(t)}><Crest team={t} /></span>
                            {t?.name}
                          </button>
                        ))}
                      </div>
                    </div>
                    {mSide && (
                      <>
                        <div>
                          <label className={l.label} htmlFor="potm">Player</label>
                          {mSquad.length > 0 && (
                            <select id="potm" className={l.select} value={mPick} onChange={(e) => setMPick(e.target.value)} style={{ marginBottom: mUseList ? 0 : 8 }}>
                              <option value="">Pick a player…</option>
                              {mSquad.map((p) => <option key={p.id} value={p.id}>{p.number != null ? `${p.number} · ` : ''}{p.name}</option>)}
                              <option value={OTHER}>Someone else (type the name)</option>
                            </select>
                          )}
                          {!mUseList && <input id={mSquad.length ? undefined : 'potm'} className={l.input} value={mName} onChange={(e) => setMName(e.target.value)} placeholder="Player name" maxLength={40} autoComplete="off" />}
                        </div>
                        <button type="button" className={l.go} disabled={!potmReady} onClick={savePotm}>{busy ? 'Saving…' : 'Save Man of the Match'}</button>
                        <p className={l.hint}>Saving this also marks the match as full time, so no more goals can be added from this link.</p>
                        {!nameOk && <p className={l.hint}>Type your name at the top first.</p>}
                      </>
                    )}
                  </div>
                </section>
              </>
            )}
          </>
        )}
      </main>
      {toast && <div className={`${l.toast} ${toast.bad ? l.toastErr : ''}`} role="status">{toast.text}</div>}
    </div>
  );
}
