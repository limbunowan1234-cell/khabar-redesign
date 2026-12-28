import Link from 'next/link';
import type { CSSProperties } from 'react';
import s from '@/app/sports/Sports.module.css';
import {
  fmtKickoff, hasScore, imgUrl, initials, inkOn, kickoffTime, teamColor, teamName, winnerSide, STATUS_LABEL,
  type Match, type Player, type Team,
} from '@/lib/sports';

// Shared pieces for the /sports pages (server components).

export function SportsBar({ back }: { back?: { href: string; label: string } }) {
  return (
    <header className={s.bar}>
      <div className={s.barIn}>
        <Link href="/sports" className={s.brand}><img src="/assets/logo.png" alt="" /><span>Khabar <em>Sports</em></span></Link>
        <nav className={s.barLinks} aria-label="Sports">
          {back && <Link href={back.href}>{back.label}</Link>}
          <Link href="/">Home</Link>
        </nav>
      </div>
    </header>
  );
}

export function Crest({ team, label, large }: { team?: Team | null; label?: string; large?: boolean }) {
  const name = team?.name || label || '?';
  const c = teamColor(team, '#2a3142');
  if (team?.logo) {
    return (
      <span className={`${s.crest} ${large ? s.crestLg : ''}`} style={{ '--c': c } as CSSProperties} aria-hidden="true">
        <img src={imgUrl(team.logo)} alt="" />
      </span>
    );
  }
  // No logo yet: a shield in the team colour with its short name, so every
  // team has a crest. Placeholder slots ("Winner M4") get a plain outline.
  const code = (team?.shortName || initials(name)).slice(0, 4);
  const id = 'cg' + (team?.id || name).replace(/[^a-z0-9]/gi, '').slice(0, 16);
  return (
    <span className={`${s.crest} ${s.crestGen} ${large ? s.crestLg : ''}`} aria-hidden="true">
      <svg viewBox="0 0 40 46" width="100%" height="100%">
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={team ? c : '#2a3142'} />
            <stop offset="1" stopColor="#0b0e15" />
          </linearGradient>
        </defs>
        <path d="M20 1.5 37 7v14.5c0 10.6-7.2 18.6-17 23-9.8-4.4-17-12.4-17-23V7z" fill={team ? `url(#${id})` : 'none'} stroke={team ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.25)'} strokeWidth="2" strokeDasharray={team ? undefined : '3 3'} />
        {team && <path d="M9 30l6-8 4 5 5-8 7 11" fill="none" stroke="rgba(255,255,255,.28)" strokeWidth="1.6" strokeLinejoin="round" />}
        <text x="20" y={team ? 20 : 26} textAnchor="middle" fontFamily="Inter, system-ui, sans-serif" fontWeight="900" fontSize={code.length > 3 ? 9 : 11} fill={team ? '#fff' : 'rgba(255,255,255,.45)'}>{team ? code : '?'}</text>
      </svg>
    </span>
  );
}

export function Avatar({ player, team, className }: { player: Pick<Player, 'name' | 'photo'>; team?: Team | null; className?: string }) {
  const c = teamColor(team, '#2a3142');
  return (
    <span className={`${s.avatar} ${className || ''}`} style={{ '--c': c, color: inkOn(c) } as CSSProperties} aria-hidden="true">
      {player.photo ? <img src={imgUrl(player.photo)} alt="" /> : initials(player.name)}
    </span>
  );
}

export function StatusPill({ m }: { m: Match }) {
  if (m.status === 'live') return <span className={`${s.pill} ${s.pillLive}`}>Live</span>;
  if (m.status === 'ft') return <span className={s.pill}>Full time</span>;
  return <span className={s.pill}>{STATUS_LABEL[m.status]}</span>;
}

export function MatchCard({ m, teams, slug }: { m: Match; teams: Map<string, Team>; slug: string }) {
  const home = m.homeTeamId ? teams.get(m.homeTeamId) : null;
  const away = m.awayTeamId ? teams.get(m.awayTeamId) : null;
  const won = winnerSide(m);
  const scored = hasScore(m);
  const stage = [m.groupName ? 'Group ' + m.groupName : m.round, 'Match ' + m.matchNo].filter(Boolean).join(' · ');
  const style = { '--home': teamColor(home, '#2a3142'), '--away': teamColor(away, '#2a3142') } as CSSProperties;
  return (
    <Link href={`/sports/${slug}/match/${m.matchNo}`} className={s.card} style={style}>
      <span className={`${s.side} ${won === 'away' ? s.dim : ''} ${won === 'home' ? s.win : ''}`}>
        <Crest team={home} label={m.homeLabel || undefined} /><span>{teamName(teams, m.homeTeamId, m.homeLabel)}</span>
      </span>
      <span className={s.mid}>
        {scored
          ? <span className={s.score}>{m.homeScore ?? 0} – {m.awayScore ?? 0}</span>
          : <span className={s.time}>{kickoffTime(m.kickoff)}</span>}
        {m.homePens != null && m.awayPens != null && <span className={s.pens} style={{ display: 'block' }}>Pens {m.homePens}–{m.awayPens}</span>}
        <span className={s.meta} style={{ display: 'block' }}>{m.status === 'live' ? <span style={{ color: 'var(--red)' }}>● Live</span> : m.status === 'ft' ? 'FT' : STATUS_LABEL[m.status]}</span>
      </span>
      <span className={`${s.side} ${s.sideAway} ${won === 'home' ? s.dim : ''} ${won === 'away' ? s.win : ''}`}>
        <Crest team={away} label={m.awayLabel || undefined} /><span>{teamName(teams, m.awayTeamId, m.awayLabel)}</span>
      </span>
      <span className={s.cardFoot}><span>{stage}</span><span>{m.kickoff ? fmtKickoff(m.kickoff, true, true).split(' · ')[0] : ''}{m.venue ? ' · ' + m.venue : ''}</span></span>
    </Link>
  );
}
