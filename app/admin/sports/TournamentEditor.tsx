'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtKickoff, imgUrl, teamName, STATUS_LABEL, type Match, type Player, type Team, type TournamentData } from '@/lib/sports';
import s from '../reunion/Reunion.module.css';
import { api, uploadImage } from './api';
import MatchEditor from './MatchEditor';

type Tab = 'matches' | 'teams' | 'details';

// The secret link for logging goals and Man of the Match from the ground,
// no login needed. Making a new one replaces (and kills) the old one.
function LiveLink({ tournamentId }: { tournamentId: string }) {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api(`/admin/tournaments/${tournamentId}/live-link`).then((r) => setToken(r.token)).catch((x) => { setErr(x.message); setToken(null); });
  }, [tournamentId]);
  const url = token ? `${window.location.origin}/sports/live/${token}` : '';

  async function make(replacing: boolean) {
    if (replacing && !window.confirm('Make a new link? The old link stops working straight away, so anyone using it will need the new one.')) return;
    setBusy(true); setErr(''); setMsg('');
    try { const r = await api(`/admin/tournaments/${tournamentId}/live-link`, 'POST'); setToken(r.token); setMsg(replacing ? 'New link made. The old one no longer works.' : 'Link made. Copy it and share it.'); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  async function turnOff() {
    if (!window.confirm('Turn the live link off? Nobody can log goals with it until you make a new one.')) return;
    setBusy(true); setErr(''); setMsg('');
    try { await api(`/admin/tournaments/${tournamentId}/live-link`, 'DELETE'); setToken(null); setMsg('Link turned off.'); }
    catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  async function copy() {
    try { await navigator.clipboard.writeText(url); setMsg('Link copied.'); }
    catch { setMsg('Press and hold the link above to copy it.'); }
  }

  return (
    <div className={s.panel} style={{ marginBottom: 12 }}>
      <b>Live scoring link</b>
      <p className={s.small} style={{ margin: '4px 0 10px' }}>A secret link for people at the ground. Anyone who has it can log goals and the Man of the Match from their phone, with no login. Share it only with people you trust, and make a new one if it spreads further than you meant.</p>
      {token === undefined ? <p className={s.small}>Loading…</p> : token ? (
        <>
          <input className={s.input} readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="Live scoring link" />
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={copy}>Copy link</button>
            <a className={`${s.btn} ${s.btnGhost}`} style={{ textDecoration: 'none' }} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent('Log goals and Man of the Match here: ' + url)}`}>Send on WhatsApp</a>
            <a className={`${s.btn} ${s.btnGhost}`} style={{ textDecoration: 'none' }} target="_blank" rel="noopener noreferrer" href={url}>Open</a>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={() => make(true)}>Make a new link</button>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} disabled={busy} onClick={turnOff}>Turn off</button>
          </div>
        </>
      ) : (
        <button type="button" className={`${s.btn} ${s.btnRed}`} disabled={busy} onClick={() => make(false)}>Make the live link</button>
      )}
      {msg && <p className={s.small} style={{ margin: '8px 0 0', color: '#86efac' }}>{msg}</p>}
      {err && <p className={s.small} style={{ margin: '8px 0 0', color: '#fecaca' }}>{err}</p>}
    </div>
  );
}

export function PhotoPick({ value, onChange, round = true, label = 'Photo', wide = false }: { value: string | null; onChange: (key: string | null) => void; round?: boolean; label?: string; wide?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <button type="button" title={label} onClick={() => ref.current?.click()} disabled={busy}
        style={{ width: wide ? 260 : 44, height: wide ? 98 : 44, borderRadius: round && !wide ? '50%' : 10, overflow: 'hidden', border: '1px dashed #3c4757', background: '#1c2430', color: '#98a2b3', cursor: 'pointer', padding: 0, font: '700 11px system-ui', flex: 'none' }}>
        {busy ? '…' : value ? <img src={imgUrl(value)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : '+ ' + label}
      </button>
      {value && !busy && <button type="button" className={`${s.btn} ${s.btnGhost}`} style={{ padding: '4px 8px' }} onClick={() => onChange(null)}>Remove</button>}
      {err && <span className={s.small} style={{ color: '#fecaca' }}>{err}</span>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0]; e.target.value = '';
        if (!f) return;
        setBusy(true); setErr('');
        try { onChange(await uploadImage(f, wide ? 1800 : 900)); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
      }} />
    </span>
  );
}

// Date plus an optional time. Stored as "YYYY-MM-DD" (time TBA) or "YYYY-MM-DDTHH:MM".
export function KickoffInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [date, time] = (value || '').split('T');
  const set = (d: string, t: string) => onChange(d ? (t ? d + 'T' + t : d) : '');
  return (
    <span style={{ display: 'flex', gap: 8 }}>
      <input className={s.input} type="date" value={date || ''} onChange={(e) => set(e.target.value, time || '')} aria-label="Match date" />
      <input className={s.input} type="time" value={time || ''} disabled={!date} onChange={(e) => set(date || '', e.target.value)} aria-label="Kick-off time (leave empty if not announced)" style={{ maxWidth: 130 }} />
    </span>
  );
}

function TeamCard({ team, squad, onChange }: { team: Team; squad: Player[]; onChange: () => void }) {
  const [f, setF] = useState({ name: team.name, shortName: team.shortName || '', area: team.area || '', color: team.color || '#c41e3a' });
  const [p, setP] = useState({ name: '', number: '', position: '' });
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); onChange(); } catch (x: any) { setErr(x.message); } };
  return (
    <div className={s.panel}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <PhotoPick value={team.logo} label="Crest" onChange={(logo) => run(() => api(`/admin/teams/${team.id}`, 'PATCH', { logo }))} />
        <input className={s.input} style={{ flex: '2 1 160px' }} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Team name" />
        <input className={s.input} style={{ width: 80 }} value={f.shortName} maxLength={6} placeholder="Short" onChange={(e) => setF({ ...f, shortName: e.target.value })} aria-label="Short name" />
        <input className={s.input} style={{ flex: '1 1 120px' }} value={f.area} placeholder="Village / area" onChange={(e) => setF({ ...f, area: e.target.value })} aria-label="Area" />
        <input type="color" value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} aria-label="Kit colour" style={{ width: 44, height: 38, border: 0, background: 'none' }} />
        <button type="button" className={s.btn} onClick={() => run(() => api(`/admin/teams/${team.id}`, 'PATCH', { name: f.name, shortName: f.shortName || null, area: f.area || null, color: f.color }))}>Save</button>
        <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => { if (confirmDelete(`Delete ${team.name} and its squad?`)) run(() => api(`/admin/teams/${team.id}`, 'DELETE')); }}>Delete</button>
      </div>
      <div style={{ marginTop: 12, display: 'grid', gap: 6 }}>
        {squad.map((pl) => <PlayerRow key={pl.id} p={pl} onChange={onChange} />)}
        {squad.length === 0 && <p className={s.small}>No players yet.</p>}
      </div>
      <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }} onSubmit={(e) => {
        e.preventDefault();
        if (!p.name.trim()) return;
        run(async () => { await api(`/admin/teams/${team.id}/players`, 'POST', { name: p.name, number: p.number === '' ? null : Number(p.number), position: p.position || null }); setP({ name: '', number: '', position: '' }); });
      }}>
        <input className={s.input} style={{ width: 70 }} type="number" min={0} max={99} placeholder="No." value={p.number} onChange={(e) => setP({ ...p, number: e.target.value })} aria-label="Shirt number" />
        <input className={s.input} style={{ flex: '1 1 180px' }} placeholder="Player name" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
        <select className={s.select} value={p.position} onChange={(e) => setP({ ...p, position: e.target.value })} aria-label="Position">
          <option value="">Position</option><option value="GK">GK</option><option value="DEF">DEF</option><option value="MID">MID</option><option value="FWD">FWD</option>
        </select>
        <button className={s.btn} type="submit">+ Add player</button>
      </form>
      {err && <p className={s.error}>{err}</p>}
    </div>
  );
}

// Browsers block window.confirm in some embedded views; fall back to "yes".
function confirmDelete(msg: string) {
  try { return window.confirm(msg); } catch { return true; }
}

function PlayerRow({ p, onChange }: { p: Player; onChange: () => void }) {
  const [f, setF] = useState({ name: p.name, number: p.number == null ? '' : String(p.number), position: p.position || '' });
  const [err, setErr] = useState('');
  const dirty = f.name !== p.name || f.number !== (p.number == null ? '' : String(p.number)) || f.position !== (p.position || '');
  const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); onChange(); } catch (x: any) { setErr(x.message); } };
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <PhotoPick value={p.photo} onChange={(photo) => run(() => api(`/admin/players/${p.id}`, 'PATCH', { photo }))} />
      <input className={s.input} style={{ width: 64 }} type="number" min={0} max={99} value={f.number} onChange={(e) => setF({ ...f, number: e.target.value })} aria-label="Shirt number" />
      <input className={s.input} style={{ flex: '1 1 160px' }} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="Name" />
      <select className={s.select} value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} aria-label="Position">
        <option value="">–</option><option value="GK">GK</option><option value="DEF">DEF</option><option value="MID">MID</option><option value="FWD">FWD</option>
      </select>
      {dirty && <button type="button" className={s.btn} onClick={() => run(() => api(`/admin/players/${p.id}`, 'PATCH', { name: f.name, number: f.number === '' ? null : Number(f.number), position: f.position || null }))}>Save</button>}
      <button type="button" className={`${s.btn} ${s.btnGhost}`} aria-label={`Remove ${p.name}`} onClick={() => { if (confirmDelete(`Remove ${p.name}?`)) run(() => api(`/admin/players/${p.id}`, 'DELETE')); }}>✕</button>
      {err && <span className={s.small} style={{ color: '#fecaca' }}>{err}</span>}
    </div>
  );
}

function NewMatch({ d, onDone }: { d: TournamentData; onDone: () => void }) {
  const nextNo = Math.max(0, ...d.matches.map((m) => m.matchNo)) + 1;
  const last = d.matches[d.matches.length - 1];
  const [f, setF] = useState({ matchNo: String(nextNo), round: last?.round || '', groupName: '', home: '', away: '', homeLabel: '', awayLabel: '', kickoff: '', venue: d.tournament.venue || '' });
  const [err, setErr] = useState('');
  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try {
      await api(`/admin/tournaments/${d.tournament.id}/matches`, 'POST', {
        matchNo: Number(f.matchNo), round: f.round || null, groupName: f.groupName || null,
        homeTeamId: f.home || null, awayTeamId: f.away || null, homeLabel: f.homeLabel || null, awayLabel: f.awayLabel || null,
        kickoff: f.kickoff || null, venue: f.venue || null,
      });
      onDone();
    } catch (x: any) { setErr(x.message); }
  }
  const teamSel = (v: string, k: 'home' | 'away') => (
    <select className={s.select} value={v} onChange={(e) => setF({ ...f, [k]: e.target.value })}>
      <option value="">Not decided yet</option>
      {d.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
  return (
    <form className={`${s.panel} ${s.form}`} onSubmit={save} style={{ marginBottom: 14 }}>
      <div className={s.formRow} style={{ gridTemplateColumns: '90px 1fr 120px' }}>
        <label className={s.field}><span>Match no.</span><input className={s.input} type="number" min={1} required value={f.matchNo} onChange={(e) => setF({ ...f, matchNo: e.target.value })} /></label>
        <label className={s.field}><span>Round</span><input className={s.input} list="rounds" value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} placeholder="Round 1, Quarter-final, Final…" /></label>
        <label className={s.field}><span>Group</span><input className={s.input} value={f.groupName} onChange={(e) => setF({ ...f, groupName: e.target.value })} placeholder="A (if groups)" /></label>
      </div>
      <datalist id="rounds"><option value="Round 1" /><option value="Round of 16" /><option value="Pre-quarter-final" /><option value="Quarter-final" /><option value="Semi-final" /><option value="Final" /></datalist>
      <div className={s.formRow}>
        <label className={s.field}><span>Home team</span>{teamSel(f.home, 'home')}{!f.home && <input className={s.input} placeholder='or label, e.g. "Winner M1"' value={f.homeLabel} onChange={(e) => setF({ ...f, homeLabel: e.target.value })} />}</label>
        <label className={s.field}><span>Away team</span>{teamSel(f.away, 'away')}{!f.away && <input className={s.input} placeholder='or label, e.g. "Winner M2"' value={f.awayLabel} onChange={(e) => setF({ ...f, awayLabel: e.target.value })} />}</label>
      </div>
      <div className={s.formRow}>
        <label className={s.field}><span>Date and kick-off (India time; leave the time empty if not announced)</span><KickoffInput value={f.kickoff} onChange={(v) => setF({ ...f, kickoff: v })} /></label>
        <label className={s.field}><span>Ground</span><input className={s.input} value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
      </div>
      <div><button className={`${s.btn} ${s.btnRed}`} type="submit">Add match</button></div>
      {err && <p className={s.error}>{err}</p>}
    </form>
  );
}

export default function TournamentEditor({ id, siteAdmin, onBack }: { id: string; siteAdmin: boolean; onBack: () => void }) {
  const [d, setD] = useState<TournamentData | null>(null);
  const [tab, setTab] = useState<Tab>('matches');
  const [openMatch, setOpenMatch] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newTeam, setNewTeam] = useState({ name: '', shortName: '', area: '', color: '#c41e3a' });
  const [det, setDet] = useState<any>(null);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  const load = useCallback(async () => {
    try {
      const r = await api<TournamentData>('/' + encodeURIComponent(id));
      setD(r);
      setDet((prev: any) => prev || { articleUrl: r.tournament.articleUrl || '', name: r.tournament.name, venue: r.tournament.venue || '', description: r.tournament.description || '', status: r.tournament.status, startsOn: r.tournament.startsOn || '', endsOn: r.tournament.endsOn || '' });
    } catch (x: any) { setErr(x.message); }
  }, [id]);
  useEffect(() => { load(); }, [load]);

  if (!d) return <p className={s.small}>{err || 'Loading…'}</p>;
  const teams = new Map(d.teams.map((t) => [t.id, t]));
  const t = d.tournament;
  const match = openMatch ? d.matches.find((m) => m.id === openMatch) : null;

  if (match) return <MatchEditor d={d} m={match} onBack={() => { setOpenMatch(null); load(); }} onChange={load} />;

  return (
    <>
      <div className={s.headRow}>
        <div>
          <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={onBack} style={{ marginBottom: 10 }}>← All tournaments</button>
          <h1 className={s.h1}>{t.name}</h1>
          <p className={s.sub}>{t.teamSize}-a-side · {d.teams.length} teams · {d.matches.length} matches · <a href={`/sports/${t.slug}`} target="_blank" rel="noreferrer">View public page ↗</a></p>
        </div>
      </div>
      <div className={s.tabs} role="tablist">
        {(['matches', 'teams', 'details'] as Tab[]).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={`${s.tab} ${tab === k ? s.tabOn : ''}`} onClick={() => setTab(k)}>
            {k === 'matches' ? 'Matches' : k === 'teams' ? 'Teams & squads' : 'Details'}
            {k !== 'details' && <small>{k === 'matches' ? d.matches.length : d.teams.length}</small>}
          </button>
        ))}
      </div>
      {err && <p className={s.error}>{err}</p>}
      {msg && <p className={s.ok}> {msg}</p>}

      {tab === 'matches' && (
        <>
          {d.teams.length < 2 && <p className={s.notice} style={{ marginBottom: 12 }}>Add the teams first (Teams & squads tab), then the fixtures. You can still add a match with labels like "Winner M1".</p>}
          <LiveLink tournamentId={t.id} />
          <div style={{ marginBottom: 12 }}><button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => setAdding(!adding)}>{adding ? 'Close' : '+ Add match'}</button></div>
          {adding && <NewMatch d={d} onDone={() => { setAdding(false); load(); }} />}
          <div className={s.list}>
            {d.matches.length === 0 && <p className={s.empty}>No matches yet.</p>}
            {d.matches.map((m: Match) => (
              <button key={m.id} type="button" className={s.panel} onClick={() => setOpenMatch(m.id)}
                style={{ margin: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit', display: 'grid', gridTemplateColumns: '54px 1fr auto', gap: 12, alignItems: 'center' }}>
                <b style={{ fontSize: 13, color: '#98a2b3' }}>M{m.matchNo}</b>
                <span>
                  <b>{teamName(teams, m.homeTeamId, m.homeLabel)}</b>
                  {' '}{m.status === 'live' || m.status === 'ft' ? `${m.homeScore ?? 0}–${m.awayScore ?? 0}` : 'vs'}{' '}
                  <b>{teamName(teams, m.awayTeamId, m.awayLabel)}</b>
                  <span className={s.small} style={{ display: 'block' }}>{[m.groupName ? 'Group ' + m.groupName : m.round, fmtKickoff(m.kickoff)].filter(Boolean).join(' · ')}</span>
                </span>
                <span className={s.small} style={{ color: m.status === 'live' ? '#ff6b81' : undefined, fontWeight: 800 }}>{STATUS_LABEL[m.status]} ›</span>
              </button>
            ))}
          </div>
        </>
      )}

      {tab === 'teams' && (
        <>
          <form className={s.panel} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }} onSubmit={async (e) => {
            e.preventDefault(); setErr('');
            if (!newTeam.name.trim()) return;
            try { await api(`/admin/tournaments/${t.id}/teams`, 'POST', { name: newTeam.name, shortName: newTeam.shortName || null, area: newTeam.area || null, color: newTeam.color }); setNewTeam({ name: '', shortName: '', area: '', color: '#c41e3a' }); load(); }
            catch (x: any) { setErr(x.message); }
          }}>
            <input className={s.input} style={{ flex: '2 1 180px' }} placeholder="New team name" value={newTeam.name} onChange={(e) => setNewTeam({ ...newTeam, name: e.target.value })} />
            <input className={s.input} style={{ width: 80 }} maxLength={6} placeholder="Short" value={newTeam.shortName} onChange={(e) => setNewTeam({ ...newTeam, shortName: e.target.value })} />
            <input className={s.input} style={{ flex: '1 1 140px' }} placeholder="Village / area" value={newTeam.area} onChange={(e) => setNewTeam({ ...newTeam, area: e.target.value })} />
            <input type="color" value={newTeam.color} onChange={(e) => setNewTeam({ ...newTeam, color: e.target.value })} aria-label="Kit colour" style={{ width: 44, height: 38, border: 0, background: 'none' }} />
            <button className={`${s.btn} ${s.btnRed}`} type="submit">+ Add team</button>
          </form>
          <p className={s.small} style={{ margin: '10px 2px' }}>Tap the round <b>+ Photo</b> buttons to add player photos and team crests (optional). Photos are shrunk automatically.</p>
          <div style={{ display: 'grid', gap: 12 }}>
            {d.teams.map((team) => <TeamCard key={team.id + team.logo} team={team} squad={d.players.filter((p) => p.teamId === team.id)} onChange={load} />)}
          </div>
        </>
      )}

      {tab === 'details' && det && (
        <form className={`${s.panel} ${s.form}`} onSubmit={async (e) => {
          e.preventDefault(); setErr(''); setMsg('');
          try { await api(`/admin/tournaments/${t.id}`, 'PATCH', { ...det, articleUrl: det.articleUrl.trim() || null, venue: det.venue || null, description: det.description || null, startsOn: det.startsOn || null, endsOn: det.endsOn || null }); setMsg('Saved.'); load(); }
          catch (x: any) { setErr(x.message); }
        }}>
          <div className={s.field}><span>Tournament logo</span>
            <PhotoPick value={t.logo} round={false} label="Logo" onChange={async (logo) => { setErr(''); try { await api(`/admin/tournaments/${t.id}`, 'PATCH', { logo }); setMsg(logo ? 'Logo saved.' : 'Logo removed.'); load(); } catch (x: any) { setErr(x.message); } }} />
            <small>Shown at the top of the tournament page and on every share poster.</small>
          </div>
          <div className={s.field}><span>Hero banner</span>
            <PhotoPick value={t.banner} wide label="Banner" onChange={async (banner) => { setErr(''); try { await api(`/admin/tournaments/${t.id}`, 'PATCH', { banner }); setMsg(banner ? 'Banner saved.' : 'Banner removed.'); load(); } catch (x: any) { setErr(x.message); } }} />
            <small>A wide photo or poster (landscape works best, e.g. 1600×600). It sits behind the tournament name, darkened so the text stays readable.</small>
          </div>
          <label className={s.field}><span>Name</span><input className={s.input} value={det.name} onChange={(e) => setDet({ ...det, name: e.target.value })} /></label>
          <div className={s.formRow}>
            <label className={s.field}><span>Status</span>
              <select className={s.select} value={det.status} onChange={(e) => setDet({ ...det, status: e.target.value })}>
                <option value="upcoming">Upcoming</option><option value="live">In progress</option><option value="completed">Completed</option>
              </select>
            </label>
            <label className={s.field}><span>Ground</span><input className={s.input} value={det.venue} onChange={(e) => setDet({ ...det, venue: e.target.value })} /></label>
          </div>
          <div className={s.formRow}>
            <label className={s.field}><span>Starts</span><input className={s.input} type="date" value={det.startsOn} onChange={(e) => setDet({ ...det, startsOn: e.target.value })} /></label>
            <label className={s.field}><span>Ends</span><input className={s.input} type="date" value={det.endsOn} onChange={(e) => setDet({ ...det, endsOn: e.target.value })} /></label>
          </div>
          <label className={s.field}><span>Preview article link</span><input className={s.input} value={det.articleUrl} onChange={(e) => setDet({ ...det, articleUrl: e.target.value })} placeholder="/article/... or https://..." /><small>Shows a "Read the full preview" button on the tournament page.</small></label>
          <label className={s.field}><span>About the tournament</span><textarea className={s.textarea} rows={4} value={det.description} onChange={(e) => setDet({ ...det, description: e.target.value })} placeholder="Organisers, prize money, format…" /></label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className={`${s.btn} ${s.btnRed}`} type="submit">Save details</button>
            {siteAdmin && <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={async () => {
              if (!confirmDelete(`Delete ${t.name} with all its teams, matches and results? This cannot be undone.`)) return;
              try { await api(`/admin/tournaments/${t.id}`, 'DELETE'); onBack(); } catch (x: any) { setErr(x.message); }
            }}>Delete tournament</button>}
          </div>
        </form>
      )}
    </>
  );
}

