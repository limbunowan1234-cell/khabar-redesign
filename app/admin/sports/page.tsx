'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fmtDate, T_STATUS_LABEL, type Tournament } from '@/lib/sports';
import s from '../reunion/Reunion.module.css';
import { api, setSportsKey } from './api';
import TournamentEditor from './TournamentEditor';

// Sports desk (/admin/sports): sports admins (users with the "sports"
// label), site admins, and anyone with the shared sports password run
// tournaments, teams, fixtures and results. Site admins also choose who the
// sports admins are and set or change the password.

// Site admins: set, change or switch off the shared sports password.
function PasswordAccess() {
  type AccessInfo = { enabled: boolean; updatedBy: string | null; updatedAt: string | null };
  const [info, setInfo] = useState<AccessInfo | null>(null);
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => api<AccessInfo>('/admin/access').then(setInfo).catch((e: Error) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function save(password: string | null) {
    setErr(''); setMsg('');
    if (password === null && !window.confirm('Switch off password access? Everyone who unlocked the desk with the password is signed out.')) return;
    try {
      await api('/admin/access', 'POST', { password });
      setMsg(password === null ? 'Password access is off.' : info?.enabled ? 'Password changed. Everyone using the old password has been signed out.' : 'Password access is on.');
      setPw(''); load();
    } catch (x) { setErr((x as Error).message); }
  }
  const link = typeof window === 'undefined' ? '/admin/sports' : window.location.origin + '/admin/sports';
  return (
    <div className={s.panel} style={{ marginTop: 18 }}>
      <h2 className={s.panelTitle}>Password access</h2>
      <p className={s.small} style={{ marginTop: -4 }}>
        Anyone with this password can open <b>{link}</b> without an account and edit tournaments, teams, fixtures and results. Changing the password signs everyone out.
      </p>
      <p className={s.small} style={{ margin: '10px 0' }}>
        {info === null ? 'Loading…' : info.enabled ? <>Status: <b>On</b>{info.updatedAt ? ` · last set ${info.updatedAt.slice(0, 16).replace('T', ' ')} UTC` : ''}{info.updatedBy ? ` by ${info.updatedBy}` : ''}</> : <>Status: <b>Off</b> — only logged-in sports admins can edit.</>}
      </p>
      <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); if (pw) save(pw); }}>
        <input className={s.input} style={{ flex: '1 1 220px' }} type={show ? 'text' : 'password'} autoComplete="new-password" minLength={6} maxLength={100} placeholder={info?.enabled ? 'New password (6+ characters)' : 'Choose a password (6+ characters)'} value={pw} onChange={(e) => setPw(e.target.value)} />
        <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button>
        <button className={`${s.btn} ${s.btnRed}`} type="submit" disabled={pw.length < 6}>{info?.enabled ? 'Change password' : 'Turn on'}</button>
        {info?.enabled && <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => save(null)}>Switch off</button>}
      </form>
      {msg && <p className={s.ok} style={{ marginTop: 10 }}> {msg}</p>}
      {err && <p className={s.error}>{err}</p>}
    </div>
  );
}

// No account needed: the sports password plus a name, so edits show who made them.
function Unlock({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function go(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      const r = await api<{ key: string }>('/admin/unlock', 'POST', { name, password: pw });
      setSportsKey(r.key);
      try { localStorage.setItem('sports-desk-name', name); } catch { /* ignore */ }
      onDone();
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const id = requestAnimationFrame(() => { try { setName((n) => n || localStorage.getItem('sports-desk-name') || ''); } catch { /* ignore */ } });
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={s.gate}>
      <h1 className={s.h1}>Sports Desk</h1>
      <p className={s.sub}>Enter the sports password to update fixtures, scores and teams.</p>
      <form className={`${s.panel} ${s.form}`} style={{ textAlign: 'left', marginTop: 16 }} onSubmit={go}>
        <label className={s.field}><span>Your name</span><input className={s.input} required minLength={2} maxLength={40} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Shown next to your edits" /></label>
        <label className={s.field}><span>Sports password</span><input className={s.input} required type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
        <button className={`${s.btn} ${s.btnRed}`} type="submit" disabled={busy}>{busy ? 'Checking…' : 'Open the desk'}</button>
        {err && <p className={s.error}>{err}</p>}
      </form>
      <p className={s.small} style={{ marginTop: 14 }}>Site staff? <Link href="/auth">Log in with your account</Link></p>
    </div>
  );
}

function Staff() {
  const [list, setList] = useState<{ id: string; name: string; email: string }[]>([]);
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const load = useCallback(() => api<{ staff: any[] }>('/admin/staff').then((r) => setList(r.staff)).catch((e) => setErr(e.message)), []);
  useEffect(() => { load(); }, [load]);
  async function set(e: string, grant: boolean) {
    setErr(''); setMsg('');
    try { const r = await api<any>('/admin/staff', 'POST', { email: e, grant }); setMsg(`${r.user.name} ${grant ? 'is now a sports admin' : 'is no longer a sports admin'}. They may need to log out and back in.`); setEmail(''); load(); }
    catch (x: any) { setErr(x.message); }
  }
  return (
    <div className={s.panel} style={{ marginTop: 18 }}>
      <h2 className={s.panelTitle}>Sports admins</h2>
      <p className={s.small} style={{ marginTop: -4 }}>They can run tournaments, teams, fixtures and results, and nothing else on the site.</p>
      <div className={s.list} style={{ margin: '12px 0' }}>
        {list.length === 0 && <p className={s.small}>No sports admins yet.</p>}
        {list.map((u) => (
          <div key={u.id} style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between' }}>
            <span><b>{u.name}</b> <span className={s.small}>{u.email}</span></span>
            <button type="button" className={`${s.btn} ${s.btnGhost}`} onClick={() => set(u.email, false)}>Remove</button>
          </div>
        ))}
      </div>
      <form style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }} onSubmit={(e) => { e.preventDefault(); if (email.trim()) set(email.trim(), true); }}>
        <input className={s.input} style={{ flex: '1 1 240px' }} type="email" placeholder="Their site account email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className={`${s.btn} ${s.btnRed}`} type="submit">Make sports admin</button>
      </form>
      {msg && <p className={s.ok} style={{ marginTop: 10 }}> {msg}</p>}
      {err && <p className={s.error}>{err}</p>}
    </div>
  );
}

export default function SportsAdmin() {
  const [gate, setGate] = useState<'loading' | 'locked' | 'ok'>('loading');
  const [siteAdmin, setSiteAdmin] = useState(false);
  const [viaPassword, setViaPassword] = useState<string | null>(null);
  const [list, setList] = useState<Tournament[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', teamSize: '7', venue: '', startsOn: '', endsOn: '' });
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    try { const r = await api<{ tournaments: Tournament[] }>('/admin/tournaments'); setList(r.tournaments); }
    catch (e: any) { setErr(e.message); }
  }, []);

  // Who may edit is decided by the Worker: a sports or site admin account,
  // or a password key saved in this browser.
  const check = useCallback(async () => {
    try {
      const me = await api<{ canManage: boolean; isSiteAdmin: boolean; viaPassword: boolean; name: string | null }>('/admin/me');
      if (!me.canManage) { setSportsKey(null); setGate('locked'); return; }
      setSiteAdmin(me.isSiteAdmin); setViaPassword(me.viaPassword ? me.name : null); setGate('ok'); load();
      const t = new URLSearchParams(window.location.search).get('t');
      if (t) setOpenId(t);
    } catch {
      setGate('locked');
    }
  }, [load]);
  useEffect(() => {
    const id = requestAnimationFrame(() => { void check(); });
    return () => cancelAnimationFrame(id);
  }, [check]);

  function lock() {
    setSportsKey(null); setViaPassword(null); setGate('locked');
  }

  function open(id: string | null) {
    setOpenId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('t', id); else url.searchParams.delete('t');
    window.history.replaceState(null, '', url);
    if (!id) load();
  }

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try {
      const r = await api<{ tournament: Tournament }>('/admin/tournaments', 'POST', {
        name: form.name, teamSize: Number(form.teamSize), venue: form.venue || null, startsOn: form.startsOn || null, endsOn: form.endsOn || null,
      });
      setCreating(false); setForm({ name: '', teamSize: '7', venue: '', startsOn: '', endsOn: '' }); open(r.tournament.id);
    } catch (x: any) { setErr(x.message); }
  }

  return (
    <div className={s.shell}>
      <header className={s.top}>
        <div className={s.topIn}>
          <Link href="/admin/sports" className={s.brand} onClick={() => open(null)}><img src="/assets/logo.png" alt="" /><span><small>Newsroom</small><b>Sports Desk</b></span></Link>
          <nav className={s.topLinks} aria-label="Admin"><Link href="/sports">Public page</Link>{siteAdmin && <Link href="/admin">Admin panel</Link>}<Link href="/">Site</Link></nav>
        </div>
      </header>
      {gate === 'loading' && <p className={s.gate}>Loading…</p>}
      {gate === 'locked' && <Unlock onDone={() => { setGate('loading'); check(); }} />}
      {gate === 'ok' && (
        <main className={s.wrap}>
          {openId
            ? <TournamentEditor id={openId} siteAdmin={siteAdmin} onBack={() => open(null)} />
            : (
              <>
                <div className={s.headRow}>
                  <div><h1 className={s.h1}>Tournaments</h1><p className={s.sub}>Fixtures, scores, goal scorers, line-ups and player of the match.{viaPassword && <> Signed in as <b>{viaPassword}</b>. <button type="button" onClick={lock} style={{ font: 'inherit', fontSize: 13, color: 'inherit', background: 'none', border: '1px solid currentColor', borderRadius: 8, padding: '2px 9px', marginLeft: 4, cursor: 'pointer' }}>Lock 🔒</button></>}</p></div>
                  <button type="button" className={`${s.btn} ${s.btnRed}`} onClick={() => setCreating(!creating)}>{creating ? 'Close' : '+ New tournament'}</button>
                </div>
                {creating && (
                  <form className={`${s.panel} ${s.form}`} onSubmit={create} style={{ marginBottom: 16 }}>
                    <label className={s.field}><span>Name</span><input className={s.input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Pradhan Cup Season 2" /></label>
                    <div className={s.formRow}>
                      <label className={s.field}><span>Players per side</span>
                        <select className={s.select} value={form.teamSize} onChange={(e) => setForm({ ...form, teamSize: e.target.value })}>
                          <option value="5">5-a-side</option><option value="6">6-a-side</option><option value="7">7-a-side</option><option value="11">11-a-side</option>
                        </select>
                      </label>
                      <label className={s.field}><span>Ground</span><input className={s.input} value={form.venue} onChange={(e) => setForm({ ...form, venue: e.target.value })} placeholder="e.g. Motor Stand Ground" /></label>
                    </div>
                    <div className={s.formRow}>
                      <label className={s.field}><span>Starts</span><input className={s.input} type="date" value={form.startsOn} onChange={(e) => setForm({ ...form, startsOn: e.target.value })} /></label>
                      <label className={s.field}><span>Ends</span><input className={s.input} type="date" value={form.endsOn} onChange={(e) => setForm({ ...form, endsOn: e.target.value })} /></label>
                    </div>
                    <div><button className={`${s.btn} ${s.btnRed}`} type="submit">Create tournament</button></div>
                  </form>
                )}
                {err && <p className={s.error}>{err}</p>}
                <div className={s.list}>
                  {list.length === 0 && <p className={s.empty}>No tournaments yet. Create the first one.</p>}
                  {list.map((t) => (
                    <button key={t.id} type="button" className={s.panel} style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit', margin: 0 }} onClick={() => open(t.id)}>
                      <b style={{ fontSize: 17 }}>{t.name}</b>
                      <span className={s.small} style={{ display: 'block', marginTop: 4 }}>
                        {T_STATUS_LABEL[t.status]} · {t.teamSize}-a-side{t.venue ? ' · ' + t.venue : ''}{t.startsOn ? ' · ' + fmtDate(t.startsOn) : ''}
                      </span>
                    </button>
                  ))}
                </div>
                {siteAdmin && <PasswordAccess />}
                {siteAdmin && <Staff />}
              </>
            )}
        </main>
      )}
    </div>
  );
}
