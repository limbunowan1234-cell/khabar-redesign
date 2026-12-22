import Link from 'next/link';
import type { CSSProperties } from 'react';
import { fmtDate, fmtKickoff, hasScore, imgUrl, initials, inkOn, kickoffTime, teamColor, teamName, T_STATUS_LABEL, winnerSide, type HomeMatch, type HomeSports as Data, type Team } from '@/lib/sports';
import s from './HomeSports.module.css';

// Khabar Sports box on the homepage, laid out like /sports: matches first
// (live, up next, latest results) from every running tournament, then the
// tournaments themselves.

function Crest({ team, label }: { team?: Team | null; label?: string | null }) {
  const c = teamColor(team, '#2a3142');
  return (
    <span className={s.crest} style={{ background: c, color: inkOn(c) } as CSSProperties} aria-hidden="true">
      {team?.logo ? <img src={imgUrl(team.logo)} alt="" /> : (team?.shortName || initials(team?.name || label || '?')).slice(0, 3)}
    </span>
  );
}

function Row({ m, teams }: { m: HomeMatch; teams: Map<string, Team> }) {
  const home = m.homeTeamId ? teams.get(m.homeTeamId) : null;
  const away = m.awayTeamId ? teams.get(m.awayTeamId) : null;
  const won = winnerSide(m);
  return (
    <Link href={`/sports/${m.tSlug}/match/${m.matchNo}`} className={s.match}>
      <span className={s.tag}>{m.tName} · Match {m.matchNo}{m.round ? ` · ${m.round}` : ''}</span>
      <span className={s.row}>
        <span className={`${s.side} ${won === 'away' ? s.dim : ''}`}><Crest team={home} label={m.homeLabel} /><span>{teamName(teams, m.homeTeamId, m.homeLabel)}</span></span>
        <span className={s.mid}>
          {hasScore(m)
            ? <b className={s.score}>{m.homeScore ?? 0}–{m.awayScore ?? 0}</b>
            : <b className={s.time}>{kickoffTime(m.kickoff)}</b>}
          <small className={m.status === 'live' ? s.liveTxt : undefined}>{m.status === 'live' ? '● LIVE' : m.status === 'ft' ? 'FT' : m.kickoff ? fmtKickoff(m.kickoff, true, true).split(' · ')[0] : 'Date TBA'}</small>
        </span>
        <span className={`${s.side} ${s.away} ${won === 'home' ? s.dim : ''}`}><span>{teamName(teams, m.awayTeamId, m.awayLabel)}</span><Crest team={away} label={m.awayLabel} /></span>
      </span>
    </Link>
  );
}

export default function HomeSports({ data }: { data: Data }) {
  if (!data || !Array.isArray(data.tournaments)) return null;
  const teams = new Map(data.teams.map((x) => [x.id, x]));
  const groups: [string, HomeMatch[]][] = [['Live now', data.live], ['Up next', data.next], ['Latest results', data.results]];
  const isLive = data.live.length > 0;
  return (
    <section className={s.wrap} aria-label="Khabar Sports">
      <div className={s.head}>
        <Link href="/sports" className={s.brand}>KHABAR <em>SPORTS</em></Link>
        <span className={`${s.pill} ${isLive ? s.live : ''}`}>{isLive ? 'Live now' : `${data.tournaments.length} tournament${data.tournaments.length === 1 ? '' : 's'}`}</span>
      </div>
      <h3 className={s.h}>Matches</h3>
      {groups.filter(([, ms]) => ms.length).map(([label, ms]) => (
        <div key={label} className={s.group}>
          <p className={`${s.gLabel} ${label === 'Live now' ? s.liveTxt : ''}`}>{label}</p>
          <div className={s.list}>{ms.map((m) => <Row key={m.id} m={m} teams={teams} />)}</div>
        </div>
      ))}
      <h3 className={s.h}>Tournaments</h3>
      <div className={s.tList}>
        {data.tournaments.map((t) => (
          <Link key={t.id} href={`/sports/${t.slug}`} className={s.tCard}>
            <span className={`${s.tPill} ${t.status === 'live' ? s.live : ''}`}>{T_STATUS_LABEL[t.status]}</span>
            <span className={s.tName}>{t.logo && <img src={imgUrl(t.logo)} alt="" className={s.tLogo} />}{t.name}</span>
            <span className={s.tSub}>
              {[t.startsOn && fmtDate(t.startsOn), t.endsOn && fmtDate(t.endsOn)].filter(Boolean).join(' – ')}
              {t.teamCount ? ` · ${t.teamCount} teams` : ''}
            </span>
          </Link>
        ))}
      </div>
      <div className={s.foot}>
        <Link href="/sports">All tournaments & sports news →</Link>
      </div>
    </section>
  );
}
