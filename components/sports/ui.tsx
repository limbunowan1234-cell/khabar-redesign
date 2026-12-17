import Link from 'next/link';
import type { CSSProperties } from 'react';
import s from '@/app/sports/Sports.module.css';
import {
  fmtKickoff, hasScore, imgUrl, initials, inkOn, teamColor, teamName, winnerSide, STATUS_LABEL,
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
  return (
    <span className={`${s.crest} ${large ? s.crestLg : ''}`} style={{ '--c': c, color: inkOn(c) } as CSSProperties} aria-hidden="true">
      {team?.logo ? <img src={imgUrl(team.logo)} alt="" /> : (team?.shortName || initials(name)).slice(0, 3)}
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
          : <span className={s.time}>{m.kickoff ? fmtKickoff(m.kickoff, false).split(' · ')[1] : 'TBA'}</span>}
        {m.homePens != null && m.awayPens != null && <span className={s.pens} style={{ display: 'block' }}>Pens {m.homePens}–{m.awayPens}</span>}
        <span className={s.meta} style={{ display: 'block' }}>{m.status === 'live' ? <span style={{ color: 'var(--red)' }}>● Live</span> : m.status === 'ft' ? 'FT' : STATUS_LABEL[m.status]}</span>
      </span>
      <span className={`${s.side} ${s.sideAway} ${won === 'home' ? s.dim : ''} ${won === 'away' ? s.win : ''}`}>
        <Crest team={away} label={m.awayLabel || undefined} /><span>{teamName(teams, m.awayTeamId, m.awayLabel)}</span>
      </span>
      <span className={s.cardFoot}><span>{stage}</span><span>{m.kickoff ? fmtKickoff(m.kickoff).split(' · ')[0] : ''}{m.venue ? ' · ' + m.venue : ''}</span></span>
    </Link>
  );
}
