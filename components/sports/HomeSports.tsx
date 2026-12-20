import Link from 'next/link';
import type { CSSProperties } from 'react';
import { hasScore, imgUrl, initials, inkOn, kickoffTime, fmtKickoff, teamColor, teamName, winnerSide, type HomeSports as Data, type Team } from '@/lib/sports';
import s from './HomeSports.module.css';

// Khabar Sports strip on the homepage: the featured tournament and up to
// three matches, linking into /sports.

function Crest({ team, label }: { team?: Team | null; label?: string | null }) {
  const c = teamColor(team, '#2a3142');
  return (
    <span className={s.crest} style={{ background: c, color: inkOn(c) } as CSSProperties} aria-hidden="true">
      {team?.logo ? <img src={imgUrl(team.logo)} alt="" /> : (team?.shortName || initials(team?.name || label || '?')).slice(0, 3)}
    </span>
  );
}

export default function HomeSports({ data }: { data: Data }) {
  if (!data) return null;
  const { tournament: t, matches } = data;
  const teams = new Map(data.teams.map((x) => [x.id, x]));
  return (
    <section className={s.wrap} aria-label="Khabar Sports">
      <div className={s.head}>
        <Link href="/sports" className={s.brand}>KHABAR <em>SPORTS</em></Link>
        <span className={`${s.pill} ${data.label === 'Live now' ? s.live : ''}`}>{data.label}</span>
      </div>
      <Link href={`/sports/${t.slug}`} className={s.title}>
        {t.logo && <img src={imgUrl(t.logo)} alt="" className={s.tLogo} />}
        <span>{t.name}</span>
      </Link>
      <div className={s.list}>
        {matches.map((m) => {
          const home = m.homeTeamId ? teams.get(m.homeTeamId) : null;
          const away = m.awayTeamId ? teams.get(m.awayTeamId) : null;
          const won = winnerSide(m);
          return (
            <Link key={m.id} href={`/sports/${t.slug}/match/${m.matchNo}`} className={s.match}>
              <span className={`${s.side} ${won === 'away' ? s.dim : ''}`}><Crest team={home} label={m.homeLabel} /><span>{teamName(teams, m.homeTeamId, m.homeLabel)}</span></span>
              <span className={s.mid}>
                {hasScore(m)
                  ? <b className={s.score}>{m.homeScore ?? 0}–{m.awayScore ?? 0}</b>
                  : <b className={s.time}>{kickoffTime(m.kickoff)}</b>}
                <small className={m.status === 'live' ? s.liveTxt : undefined}>{m.status === 'live' ? '● LIVE' : m.status === 'ft' ? 'FT' : m.kickoff ? fmtKickoff(m.kickoff, true, true).split(' · ')[0] : 'Date TBA'}</small>
              </span>
              <span className={`${s.side} ${s.away} ${won === 'home' ? s.dim : ''}`}><span>{teamName(teams, m.awayTeamId, m.awayLabel)}</span><Crest team={away} label={m.awayLabel} /></span>
            </Link>
          );
        })}
      </div>
      <div className={s.foot}>
        <Link href={`/sports/${t.slug}`}>All fixtures & bracket →</Link>
        <Link href="/sports">Khabar Sports</Link>
      </div>
    </section>
  );
}
