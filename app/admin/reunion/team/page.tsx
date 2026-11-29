'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import ReunionShell, { type ReunionViewer } from '../ReunionShell';
import Dialog from '../Dialog';
import { reunionApi } from '@/lib/reunion';
import s from '../Reunion.module.css';

// Family Reunion case team. Admins add or remove the "reunion" role here.
// Admins are always on the team; this page never changes anyone's admin role.

interface Member { id: string; name: string; email: string; isAdmin: boolean; isReunion: boolean; isReporter: boolean; suspended: boolean; assignedCases: number }

export default function TeamPage() {
  return <ReunionShell>{(viewer) => (viewer.isAdmin ? <Team viewer={viewer} /> : <NotAdmin />)}</ReunionShell>;
}

function NotAdmin() {
  return (
    <main className={s.wrap}>
      <h1 className={s.h1}>Case team</h1>
      <p className={s.sub}>Only admins manage the team. Ask an admin if someone needs access.</p>
      <p><Link className={s.btn} href="/admin/reunion">Back to all cases</Link></p>
    </main>
  );
}

function Roles({ m }: { m: Member }) {
  return (
    <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {m.isAdmin && <span className={`${s.pill} ${s.t_done}`}>Admin</span>}
      {m.isReunion && <span className={`${s.pill} ${s.t_public}`}>Case team</span>}
      {m.isReporter && <span className={`${s.pill} ${s.t_new}`}>Reporter</span>}
      {m.suspended && <span className={`${s.pill} ${s.t_off}`}>Suspended</span>}
    </span>
  );
}

function Team({ viewer }: { viewer: ReunionViewer }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Member[]>([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState('');
  const [removing, setRemoving] = useState<Member | null>(null);

  const load = useCallback(async () => {
    try { setMembers((await reunionApi<{ members: Member[] }>('/team-members')).members); setError(''); }
    catch (e: any) { setError(e.message); }
  }, []);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const t = setTimeout(async () => {
      try { setFound((await reunionApi<{ users: Member[] }>('/team-members/search?q=' + encodeURIComponent(q.trim()))).users); }
      catch (e: any) { setError(e.message); }
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const add = async (m: Member) => {
    setBusy(m.id); setMsg(''); setError('');
    try {
      await reunionApi('/team-members', { method: 'POST', body: { userId: m.id } });
      await load();
      setFound((f) => f.map((x) => (x.id === m.id ? { ...x, isReunion: true } : x)));
      setMsg(`${m.name} is on the case team. They need to log out and log back in once to see Family Reunion Cases.`);
    } catch (e: any) { setError(e.message); }
    setBusy('');
  };
  const remove = async (m: Member) => {
    setBusy(m.id); setMsg(''); setError('');
    try {
      const r = await reunionApi<{ stillAdmin: boolean }>('/team-members/' + encodeURIComponent(m.id), { method: 'DELETE' });
      await load();
      setFound((f) => f.map((x) => (x.id === m.id ? { ...x, isReunion: false } : x)));
      setMsg(r.stillAdmin ? `Case team role removed from ${m.name}. They are still an admin, so they keep access.` : `${m.name} was removed from the case team. This takes effect when their current login expires (within 15 minutes).`);
    } catch (e: any) { setError(e.message); }
    setBusy(''); setRemoving(null);
  };

  return (
    <main className={s.wrap}>
      <div className={s.headRow}>
        <div>
          <h1 className={s.h1}>Case team</h1>
          <p className={s.sub}>Who can open Family Reunion cases. Admins are always on the team. Every change is saved in the moderation log under your name ({viewer.name}).</p>
        </div>
        <Link className={s.btn} href="/admin/reunion">← All cases</Link>
      </div>

      {error && <p className={s.error}>{error}</p>}
      {msg && <p className={s.notice} role="status">{msg}</p>}

      <section className={s.panel} style={{ margin: '18px 0' }} aria-labelledby="add-title">
        <h2 id="add-title" className={s.panelTitle}>Add someone</h2>
        <p className={s.small} style={{ margin: '0 0 10px' }}>They need a Khabar Darjeeling account first. Search by name or email.</p>
        <input className={`${s.input} ${s.search}`} style={{ width: '100%', boxSizing: 'border-box' }} type="search" placeholder="Name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        {q.trim().length >= 2 && (
          <div className={s.list} style={{ marginTop: 10 }}>
            {found.length === 0 && <p className={s.small}>No account matches “{q.trim()}”.</p>}
            {found.map((m) => (
              <div key={m.id} className={s.member}>
                <span><span className={s.rowTitle}>{m.name || '(no name)'}</span><span className={s.rowMeta}>{m.email}</span></span>
                <Roles m={m} />
                {m.isAdmin || m.isReunion ? (
                  <span className={s.small}>Already on the team</span>
                ) : m.suspended ? (
                  <span className={s.small}>Suspended account</span>
                ) : (
                  <button type="button" className={`${s.btn} ${s.btnRed}`} disabled={busy === m.id} onClick={() => add(m)}>{busy === m.id ? 'Adding…' : 'Add to team'}</button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="members-title">
        <h2 id="members-title" className={s.panelTitle}>Team members ({members.length})</h2>
        <div className={s.list}>
          {members.map((m) => (
            <div key={m.id} className={s.member}>
              <span>
                <span className={s.rowTitle}>{m.name || '(no name)'}{m.id === viewer.$id ? ' (you)' : ''}</span>
                <span className={s.rowMeta}>{m.email}{m.assignedCases > 0 ? ` · lead on ${m.assignedCases} case${m.assignedCases === 1 ? '' : 's'}` : ''}</span>
              </span>
              <Roles m={m} />
              {m.isReunion ? (
                <button type="button" className={s.btn} disabled={busy === m.id} onClick={() => setRemoving(m)}>Remove</button>
              ) : (
                <span className={s.small}>Admin access</span>
              )}
            </div>
          ))}
        </div>
      </section>

      {removing && (
        <Dialog
          title={`Remove ${removing.name} from the case team?`}
          onClose={() => setRemoving(null)}
          footer={<>
            <button type="button" className={s.btn} onClick={() => setRemoving(null)}>Cancel</button>
            <button type="button" className={`${s.btn} ${s.btnRed}`} disabled={!!busy} onClick={() => remove(removing)}>Remove</button>
          </>}
        >
          <p className={s.small} style={{ margin: 0 }}>
            {removing.isAdmin ? 'They are an admin, so they will still have access.' : 'They will no longer be able to open Family Reunion cases.'}
            {removing.assignedCases > 0 && ` They are the lead on ${removing.assignedCases} case${removing.assignedCases === 1 ? '' : 's'}; reassign ${removing.assignedCases === 1 ? 'it' : 'them'} in the case workspace.`}
            {' '}Nothing in the case history is deleted.
          </p>
        </Dialog>
      )}
    </main>
  );
}
