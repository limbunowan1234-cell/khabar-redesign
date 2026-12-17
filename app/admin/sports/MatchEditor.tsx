'use client';

import { useEffect, useState } from 'react';
import Pitch from '@/components/sports/Pitch';
import { teamName, type Lineup, type Match, type MatchData, type MatchEvent, type Player, type TournamentData } from '@/lib/sports';
import s from '../reunion/Reunion.module.css';
import { api } from './api';
import { KickoffInput } from './TournamentEditor';

const STATUS_BTNS: [Match['status'], string][] = [['scheduled', 'Upcoming'], ['live', 'Live'], ['ft', 'Full time'], ['postponed', 'Postponed'], ['cancelled', 'Cancelled']];
const KIND_LABEL: Record<MatchEvent['kind'], string> = { goal: '⚽ Goal', penalty: '⚽ Penalty', own_goal: '⚽ Own goal', yellow: '🟨 Yellow', red: '🟥 Red' };

// Slot names for a formation: GK, then each line labelled by where it plays.
function slotNames(formation: string): string[] {
  const lines = formation.split('-').map(Number);
  const names = ['GK'];
  lines.forEach((n, i) => {
    const tag = i === 0 ? 'DEF' : i === lines.length - 1 ? 'FWD' : 'MID';
    for (let k = 1; k <= n; k++) names.push(n > 1 ? `${tag} ${k}` : tag);
  });
  return names;
}

function LineupEditor({ matchId, teamId, teamLabel, color, squad, formations, teamSize, initial, onSaved }: {
  matchId: string; teamId: string; teamLabel: string; color: string | null; squad: Player[]; formations: string[]; teamSize: number; initial?: Lineup; onSaved: () => void;
}) {
  const [formation, setFormation] = useState(initial?.formation || formations[0]);
  const [starters, setStarters] = useState<(string | null)[]>(() => {
    const a = (initial?.starters || []).slice(0, teamSize);
    while (a.length < teamSize) a.push(null);
    return a;
  });
  const [subs, setSubs] = useState<string[]>(initial?.subs || []);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const byId = new Map(squad.map((p) => [p.id, p]));
  const names = slotNames(formation);
  const picked = new Set(starters.filter(Boolean) as string[]);

  // Quick fill: GK first, then defenders, midfielders, forwards by shirt number.
  function autofill() {
    const order = { GK: 0, DEF: 1, MID: 2, FWD: 3 } as Record<string, number>;
    const sorted = [...squad].sort((a, b) => (order[a.position || 'MID'] - order[b.position || 'MID']) || ((a.number ?? 99) - (b.number ?? 99)));
    const gk = sorted.find((p) => p.position === 'GK') || sorted[0];
    const rest = sorted.filter((p) => p !== gk);
    setStarters([gk?.id || null, ...rest.slice(0, teamSize - 1).map((p) => p.id)].concat(Array(teamSize).fill(null)).slice(0, teamSize));
    setSubs(rest.slice(teamSize - 1).map((p) => p.id));
  }

  async function save() {
    setErr(''); setOk('');
    try { await api(`/admin/matches/${matchId}/lineups/${teamId}`, 'PUT', { formation, starters, subs: subs.filter((x) => !picked.has(x)) }); setOk('Line-up saved.'); onSaved(); }
    catch (x: any) { setErr(x.message); }
  }

  return (
    <div className={s.panel} style={{ margin: 0 }}>
      <h3 className={s.panelTitle}>{teamLabel}
        <span>
          <select className={s.select} value={formation} onChange={(e) => setFormation(e.target.value)} aria-label="Formation">
            {formations.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          {squad.length > 0 && <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={autofill}>Auto-fill</button>}
        </span>
      </h3>
      {squad.length === 0 ? <p className={s.small}>Add this team's squad first (Teams & squads tab).</p> : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,220px)', gap: 12, alignItems: 'start' }}>
          <div style={{ display: 'grid', gap: 6 }}>
            {names.map((n, i) => (
              <label key={i} style={{ display: 'grid', gridTemplateColumns: '58px 1fr', gap: 6, alignItems: 'center' }}>
                <span className={s.small} style={{ fontWeight: 800 }}>{n}</span>
                <select className={s.select} value={starters[i] || ''} onChange={(e) => { const a = [...starters]; a[i] = e.target.value || null; setStarters(a); }}>
                  <option value="">–</option>
                  {squad.map((p) => <option key={p.id} value={p.id} disabled={picked.has(p.id) && starters[i] !== p.id}>{p.number != null ? p.number + ' · ' : ''}{p.name}{p.position ? ` (${p.position})` : ''}</option>)}
                </select>
              </label>
            ))}
            <div className={s.small} style={{ marginTop: 6, fontWeight: 800 }}>SUBSTITUTES</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {squad.filter((p) => !picked.has(p.id)).map((p) => (
                <label key={p.id} className={s.btn} style={{ padding: '5px 9px', background: subs.includes(p.id) ? '#2a3442' : undefined }}>
                  <input type="checkbox" checked={subs.includes(p.id)} onChange={(e) => setSubs(e.target.checked ? [...subs, p.id] : subs.filter((x) => x !== p.id))} />
                  {p.number != null ? p.number + ' ' : ''}{p.name}
                </label>
              ))}
            </div>
          </div>
          <Pitch formation={formation} starters={starters.map((id) => (id ? byId.get(id) || null : null))} color={color} />
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12 }}>
        <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={save} disabled={squad.length === 0}>Save line-up</button>
        {ok && <span className={s.ok}> {ok}</span>}
      </div>
      {err && <p className={s.error}>{err}</p>}
    </div>
  );
}

export default function MatchEditor({ d, m, onBack, onChange }: { d: TournamentData; m: Match; onBack: () => void; onChange: () => void }) {
  const [md, setMd] = useState<MatchData | null>(null);
  const [f, setF] = useState<any>(null);
  const [ev, setEv] = useState({ teamId: m.homeTeamId || '', playerId: '', playerName: '', kind: 'goal', minute: '' });
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');
  const teams = new Map(d.teams.map((t) => [t.id, t]));
  const t = d.tournament;

  async function load() {
    try {
      const r = await api<MatchData>(`/${encodeURIComponent(t.slug)}/match/${m.matchNo}`);
      setMd(r);
      const x = r.match;
      setF({
        matchNo: String(x.matchNo), round: x.round || '', groupName: x.groupName || '', homeTeamId: x.homeTeamId || '', awayTeamId: x.awayTeamId || '',
        homeLabel: x.homeLabel || '', awayLabel: x.awayLabel || '', kickoff: x.kickoff || '', venue: x.venue || '', status: x.status,
        homeScore: x.homeScore ?? '', awayScore: x.awayScore ?? '', homePens: x.homePens ?? '', awayPens: x.awayPens ?? '',
        potmPlayerId: x.potmPlayerId || '', potmName: x.potmPlayerId ? '' : x.potmName || '', report: x.report || '',
      });
    } catch (x: any) { setErr(x.message); }
  }
  useEffect(() => { load(); }, [m.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!md || !f) return <p className={s.small}>{err || 'Loading…'}</p>;
  const x = md.match;
  const num = (v: any) => (v === '' || v == null ? null : Number(v));
  const squadOf = (id: string | null) => d.players.filter((p) => p.teamId === id);
  const hName = teamName(teams, x.homeTeamId, x.homeLabel), aName = teamName(teams, x.awayTeamId, x.awayLabel);

  async function patch(body: any, note = 'Saved.') {
    setErr(''); setOk('');
    try { await api(`/admin/matches/${m.id}`, 'PATCH', body); setOk(note); await load(); onChange(); }
    catch (e: any) { setErr(e.message); }
  }

  async function addEvent(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setOk('');
    try {
      await api(`/admin/matches/${m.id}/events`, 'POST', { teamId: ev.teamId, playerId: ev.playerId || null, playerName: ev.playerName || null, kind: ev.kind, minute: num(ev.minute) });
      setEv({ ...ev, playerId: '', playerName: '', minute: '' });
      await load(); onChange();
    } catch (x2: any) { setErr(x2.message); }
  }

  const evSquad = squadOf(ev.teamId || null);
  const both = [...squadOf(x.homeTeamId), ...squadOf(x.awayTeamId)];

  return (
    <>
      <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={onBack} style={{ marginBottom: 10 }}>← All matches</button>
      <div className={s.headRow}>
        <div>
          <h1 className={s.h1}>M{x.matchNo}: {hName} {x.status === 'live' || x.status === 'ft' ? `${x.homeScore ?? 0}–${x.awayScore ?? 0}` : 'vs'} {aName}</h1>
          <p className={s.sub}>{[x.groupName ? 'Group ' + x.groupName : x.round, x.venue].filter(Boolean).join(' · ')} · <a href={`/sports/${t.slug}/match/${x.matchNo}`} target="_blank" rel="noreferrer">Public page ↗</a></p>
        </div>
      </div>
      {err && <p className={s.error}>{err}</p>}
      {ok && <p className={s.ok} style={{ margin: '0 0 10px' }}> {ok}</p>}

      <div className={s.panel}>
        <h2 className={s.panelTitle}>Status & score</h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
          {STATUS_BTNS.map(([v, l]) => (
            <button key={v} type="button" className={`${s.btn} ${x.status === v ? s.btnRed : ''}`} onClick={() => patch({ status: v, ...(v === 'live' && x.homeScore == null ? { homeScore: 0, awayScore: 0 } : {}) }, `Marked ${l.toLowerCase()}.`)}>{l}</button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'end', flexWrap: 'wrap' }}>
          <label className={s.field}><span>{hName}</span><input className={s.input} style={{ width: 80 }} type="number" min={0} value={f.homeScore} onChange={(e) => setF({ ...f, homeScore: e.target.value })} /></label>
          <label className={s.field}><span>{aName}</span><input className={s.input} style={{ width: 80 }} type="number" min={0} value={f.awayScore} onChange={(e) => setF({ ...f, awayScore: e.target.value })} /></label>
          <label className={s.field}><span>Pens (home)</span><input className={s.input} style={{ width: 80 }} type="number" min={0} value={f.homePens} onChange={(e) => setF({ ...f, homePens: e.target.value })} /></label>
          <label className={s.field}><span>Pens (away)</span><input className={s.input} style={{ width: 80 }} type="number" min={0} value={f.awayPens} onChange={(e) => setF({ ...f, awayPens: e.target.value })} /></label>
          <button type="button" className={s.btn} onClick={() => patch({ homeScore: num(f.homeScore), awayScore: num(f.awayScore), homePens: num(f.homePens), awayPens: num(f.awayPens) }, 'Score saved.')}>Save score</button>
        </div>
        <p className={s.small} style={{ marginTop: 8 }}>Adding a goal below updates the score by itself. Use these boxes only to correct it, or for penalty shoot-outs.</p>
      </div>

      <div className={s.panel}>
        <h2 className={s.panelTitle}>Goals & cards</h2>
        {(!x.homeTeamId || !x.awayTeamId) ? <p className={s.small}>Set both teams first (Match details below).</p> : (
          <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} onSubmit={addEvent}>
            <select className={s.select} value={ev.kind} onChange={(e) => setEv({ ...ev, kind: e.target.value })} aria-label="Type">
              {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
            <select className={s.select} value={ev.teamId} onChange={(e) => setEv({ ...ev, teamId: e.target.value, playerId: '' })} aria-label="Team">
              <option value={x.homeTeamId}>{hName}</option><option value={x.awayTeamId}>{aName}</option>
            </select>
            <select className={s.select} value={ev.playerId} onChange={(e) => setEv({ ...ev, playerId: e.target.value })} aria-label="Player">
              <option value="">{evSquad.length ? 'Pick player…' : 'No squad: type name →'}</option>
              {evSquad.map((p) => <option key={p.id} value={p.id}>{p.number != null ? p.number + ' · ' : ''}{p.name}</option>)}
            </select>
            {!ev.playerId && <input className={s.input} style={{ width: 150 }} placeholder="or type name" value={ev.playerName} onChange={(e) => setEv({ ...ev, playerName: e.target.value })} />}
            <input className={s.input} style={{ width: 80 }} type="number" min={0} max={150} placeholder="Min" value={ev.minute} onChange={(e) => setEv({ ...ev, minute: e.target.value })} aria-label="Minute" />
            <button className={`${s.btn} ${s.btnRed}`} type="submit">Add</button>
          </form>
        )}
        {ev.kind === 'own_goal' && <p className={s.small} style={{ marginTop: 6 }}>For an own goal, pick the team of the player who scored it. The goal counts for the other side.</p>}
        <div className={s.list} style={{ marginTop: 12, gap: 6 }}>
          {md.events.length === 0 && <p className={s.small}>Nothing yet.</p>}
          {md.events.map((e) => (
            <div key={e.id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <b style={{ width: 40, textAlign: 'right' }}>{e.minute != null ? e.minute + "'" : '–'}</b>
              <span style={{ flex: 1 }}>{KIND_LABEL[e.kind]} · {e.playerName} <span className={s.small}>({teams.get(e.teamId)?.name})</span></span>
              <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ padding: '4px 9px' }} aria-label="Remove" onClick={async () => { try { await api(`/admin/events/${e.id}`, 'DELETE'); await load(); onChange(); } catch (y: any) { setErr(y.message); } }}>✕</button>
            </div>
          ))}
        </div>
      </div>

      {x.homeTeamId && x.awayTeamId && (
        <div className={s.panel}>
          <h2 className={s.panelTitle}>Line-ups <span className={s.small}>{t.teamSize} players: 1 GK + {t.teamSize - 1} outfield</span></h2>
          <div style={{ display: 'grid', gap: 12 }}>
            {[x.homeTeamId, x.awayTeamId].map((tid) => (
              <LineupEditor key={tid + (md.lineups.find((l) => l.teamId === tid)?.formation || '')} matchId={m.id} teamId={tid} teamLabel={teams.get(tid)?.name || ''} color={teams.get(tid)?.color || null}
                squad={squadOf(tid)} formations={d.formations} teamSize={t.teamSize} initial={md.lineups.find((l) => l.teamId === tid)} onSaved={load} />
            ))}
          </div>
        </div>
      )}

      <div className={s.panel}>
        <h2 className={s.panelTitle}>Player of the match & report</h2>
        <div className={s.form}>
          <div className={s.formRow}>
            <label className={s.field}><span>Player of the match</span>
              <select className={s.select} value={f.potmPlayerId} onChange={(e) => setF({ ...f, potmPlayerId: e.target.value })}>
                <option value="">{both.length ? 'Pick player…' : 'No squads yet'}</option>
                {both.map((p) => <option key={p.id} value={p.id}>{p.name} ({teams.get(p.teamId)?.shortName || teams.get(p.teamId)?.name})</option>)}
              </select>
            </label>
            {!f.potmPlayerId && <label className={s.field}><span>…or type a name</span><input className={s.input} value={f.potmName} onChange={(e) => setF({ ...f, potmName: e.target.value })} /></label>}
          </div>
          <label className={s.field}><span>Match report (optional)</span><textarea className={s.textarea} rows={6} value={f.report} onChange={(e) => setF({ ...f, report: e.target.value })} placeholder="Leave a blank line between paragraphs." /></label>
          <div><button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => patch({ potmPlayerId: f.potmPlayerId || null, potmName: f.potmPlayerId ? undefined : (f.potmName || null), report: f.report || null })}>Save</button></div>
        </div>
      </div>

      <details className={s.panel}>
        <summary style={{ cursor: 'pointer', fontWeight: 800 }}>Match details (teams, time, round, ground)</summary>
        <div className={s.form} style={{ marginTop: 12 }}>
          <div className={s.formRow} style={{ gridTemplateColumns: '90px 1fr 120px' }}>
            <label className={s.field}><span>Match no.</span><input className={s.input} type="number" min={1} value={f.matchNo} onChange={(e) => setF({ ...f, matchNo: e.target.value })} /></label>
            <label className={s.field}><span>Round</span><input className={s.input} value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} /></label>
            <label className={s.field}><span>Group</span><input className={s.input} value={f.groupName} onChange={(e) => setF({ ...f, groupName: e.target.value })} /></label>
          </div>
          <div className={s.formRow}>
            {(['home', 'away'] as const).map((side) => (
              <label key={side} className={s.field}><span>{side === 'home' ? 'Home' : 'Away'} team</span>
                <select className={s.select} value={f[side + 'TeamId']} onChange={(e) => setF({ ...f, [side + 'TeamId']: e.target.value })}>
                  <option value="">Not decided yet</option>
                  {d.teams.map((tm) => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                </select>
                {!f[side + 'TeamId'] && <input className={s.input} placeholder='Label, e.g. "Winner M1"' value={f[side + 'Label']} onChange={(e) => setF({ ...f, [side + 'Label']: e.target.value })} />}
              </label>
            ))}
          </div>
          <div className={s.formRow}>
            <label className={s.field}><span>Date and kick-off (India time; leave the time empty if not announced)</span><KickoffInput value={f.kickoff} onChange={(v) => setF({ ...f, kickoff: v })} /></label>
            <label className={s.field}><span>Ground</span><input className={s.input} value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => patch({
              matchNo: Number(f.matchNo), round: f.round || null, groupName: f.groupName || null, homeTeamId: f.homeTeamId || null, awayTeamId: f.awayTeamId || null,
              homeLabel: f.homeLabel || null, awayLabel: f.awayLabel || null, kickoff: f.kickoff || null, venue: f.venue || null,
            })}>Save details</button>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={async () => {
              let yes = true; try { yes = window.confirm(`Delete match ${x.matchNo} with its goals, cards and line-ups?`); } catch {}
              if (!yes) return;
              try { await api(`/admin/matches/${m.id}`, 'DELETE'); onBack(); } catch (y: any) { setErr(y.message); }
            }}>Delete match</button>
          </div>
        </div>
      </details>
    </>
  );
}
