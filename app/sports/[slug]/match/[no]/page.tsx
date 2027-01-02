import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CSSProperties } from 'react';
import SportsFooter from '@/components/sports/SportsFooter';
import Pitch from '@/components/sports/Pitch';
import ShareButtons from '@/components/sports/ShareButtons';
import { Avatar, Crest, SportsBar, StatusPill } from '@/components/sports/ui';
import {
  fetchMatch, fmtKickoff, hasScore, kickoffTime, scorersFor, SITE, teamColor, teamName, winnerSide, type Player,
} from '@/lib/sports';
import s from '../../../Sports.module.css';

export const revalidate = 900;
// Built on first visit, then served from the cache.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<'/sports/[slug]/match/[no]'>): Promise<Metadata> {
  const { slug, no } = await params;
  const d = await fetchMatch(slug, no);
  if (!d) return { title: 'Match', robots: 'noindex' };
  const { match: m, tournament: t } = d;
  const teams = new Map(d.teams.map((x) => [x.id, x]));
  const h = teamName(teams, m.homeTeamId, m.homeLabel), a = teamName(teams, m.awayTeamId, m.awayLabel);
  const title = hasScore(m) ? `${h} ${m.homeScore ?? 0}–${m.awayScore ?? 0} ${a}` : `${h} vs ${a}`;
  const description = `${t.name}${m.round ? ', ' + m.round : ''}. ${hasScore(m) ? (m.status === 'ft' ? 'Full-time result' : 'Live score') : 'Kick-off ' + fmtKickoff(m.kickoff)}, goal scorers, line-ups and player of the match.`;
  const url = `${SITE}/sports/${t.slug}/match/${m.matchNo}`;
  return {
    title: `${title} | ${t.name}`,
    description: description.slice(0, 155),
    alternates: { canonical: url },
    openGraph: { title, description, url, siteName: 'Khabar Darjeeling', type: 'article' },
    twitter: { card: 'summary_large_image', title, description },
  };
}

function paragraphs(text: string) {
  return text.split(/\n{2,}|\r\n\r\n/).map((p) => p.trim()).filter(Boolean);
}

export default async function MatchPage({ params }: PageProps<'/sports/[slug]/match/[no]'>) {
  const { slug, no } = await params;
  const d = await fetchMatch(slug, no);
  if (!d) notFound();
  const { match: m, tournament: t, events, lineups, players } = d;
  const teams = new Map(d.teams.map((x) => [x.id, x]));
  const home = m.homeTeamId ? teams.get(m.homeTeamId) : undefined;
  const away = m.awayTeamId ? teams.get(m.awayTeamId) : undefined;
  const hName = teamName(teams, m.homeTeamId, m.homeLabel), aName = teamName(teams, m.awayTeamId, m.awayLabel);
  const pById = new Map(players.map((p) => [p.id, p]));
  const won = winnerSide(m);
  const scored = hasScore(m);
  const potm = m.potmPlayerId ? pById.get(m.potmPlayerId) : null;
  const potmTeam = potm ? teams.get(potm.teamId) : null;
  const url = `${SITE}/sports/${t.slug}/match/${m.matchNo}`;
  const shareText = scored
    ? `${m.status === 'ft' ? '⚽ FT' : '🔴 LIVE'}: ${hName} ${m.homeScore ?? 0}–${m.awayScore ?? 0} ${aName}${m.homePens != null && m.awayPens != null ? ` (pens ${m.homePens}–${m.awayPens})` : ''} | ${t.name}`
    : `⚽ ${hName} vs ${aName}, ${fmtKickoff(m.kickoff)} | ${t.name}`;
  const style = { '--home': teamColor(home, '#2a3142'), '--away': teamColor(away, '#2a3142') } as CSSProperties;
  const homeGoals = scorersFor(events, m, 'home'), awayGoals = scorersFor(events, m, 'away');

  return (
    <div className={s.page}>
      <SportsBar back={{ href: `/sports/${t.slug}`, label: '← Tournament' }} />
      <main className={s.wrap}>
        <section className={s.board} style={style}>
          <p className={s.kicker} style={{ justifyContent: 'center', position: 'relative' }}>
            <StatusPill m={m} />{[m.groupName ? 'Group ' + m.groupName : m.round, 'Match ' + m.matchNo].filter(Boolean).join(' · ')}
          </p>
          <div className={s.boardIn}>
            <div className={s.boardTeam} style={won === 'away' ? { opacity: 0.6 } : undefined}>
              <Crest team={home} label={m.homeLabel || undefined} large />
              {hName}
              {homeGoals.length > 0 && <ul className={s.goalsList}>{homeGoals.map((g) => <li key={g.name}>⚽ {g.name} {g.marks.join(', ')}</li>)}</ul>}
            </div>
            <div className={s.boardScore}>
              {scored
                ? <div className={s.big}>{m.homeScore ?? 0}<span style={{ opacity: 0.4 }}>–</span>{m.awayScore ?? 0}</div>
                : <div className={s.bigTime}>{kickoffTime(m.kickoff)}</div>}
              {m.homePens != null && m.awayPens != null && <div className={s.pens} style={{ fontSize: 14 }}>Penalties {m.homePens}–{m.awayPens}</div>}
              <div className={s.meta}>{m.kickoff ? fmtKickoff(m.kickoff, true, true).split(' · ')[0] : ''}</div>
            </div>
            <div className={s.boardTeam} style={won === 'home' ? { opacity: 0.6 } : undefined}>
              <Crest team={away} label={m.awayLabel || undefined} large />
              {aName}
              {awayGoals.length > 0 && <ul className={s.goalsList}>{awayGoals.map((g) => <li key={g.name}>⚽ {g.name} {g.marks.join(', ')}</li>)}</ul>}
            </div>
          </div>
          <p className={s.meta} style={{ textAlign: 'center', position: 'relative', marginTop: 14 }}>{m.venue || t.venue || ''}</p>
        </section>

        <ShareButtons url={url} text={shareText}
          cardUrl={`/sports/${t.slug}/match/${m.matchNo}/card?v=${encodeURIComponent(m.updatedAt || '')}`} cardName={`${t.slug}-match-${m.matchNo}.png`} />

        {(potm || m.potmName) && (
          <div className={s.potm}>
            {potm ? <Avatar player={potm} team={potmTeam} /> : <span className={s.avatar}>★</span>}
            <div><small>Player of the match</small><b>{potm?.name || m.potmName}</b>{potmTeam && <span className={s.sub} style={{ display: 'block' }}>{potmTeam.name}</span>}</div>
          </div>
        )}

        {events.length > 0 && (
          <section className={s.section}>
            <h2 className={s.h2}>Match events</h2>
            <ul className={s.timeline}>
              {events.map((e) => {
                const credit = e.kind === 'own_goal' ? (e.teamId === m.homeTeamId ? 'away' : 'home') : e.teamId === m.homeTeamId ? 'home' : 'away';
                const side = e.kind === 'yellow' || e.kind === 'red' ? (e.teamId === m.homeTeamId ? 'home' : 'away') : credit;
                const icon = e.kind === 'yellow' ? <span className={`${s.ic} ${s.icY}`} aria-label="Yellow card" />
                  : e.kind === 'red' ? <span className={`${s.ic} ${s.icR}`} aria-label="Red card" /> : <span aria-label="Goal">⚽ </span>;
                const label = <>{icon}{e.playerName}{e.kind === 'penalty' ? ' (pen)' : e.kind === 'own_goal' ? ' (OG)' : ''}</>;
                return (
                  <li key={e.id} className={s.tl}>
                    <span>{side === 'home' ? label : ''}</span>
                    <span className={s.min}>{e.minute != null ? e.minute + "'" : '–'}</span>
                    <span>{side === 'away' ? label : ''}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {lineups.length > 0 && (
          <section className={s.section}>
            <h2 className={s.h2}>Line-ups</h2>
            <div className={s.lineups}>
              {[home, away].map((team) => {
                if (!team) return null;
                const l = lineups.find((x) => x.teamId === team.id);
                if (!l) return null;
                const starters = l.starters.map((id) => (id ? pById.get(id) || null : null));
                const subs = l.subs.map((id) => pById.get(id)).filter(Boolean) as Player[];
                return (
                  <div key={team.id} className={s.lineup}>
                    <h3>{team.name}<span>{l.formation}</span></h3>
                    <Pitch formation={l.formation} starters={starters} color={team.color} label={`${team.name} line-up, ${l.formation}`} />
                    {subs.length > 0 && <p className={s.subs}><b>Subs:</b> {subs.map((p) => (p.number != null ? p.number + ' ' : '') + p.name).join(' · ')}</p>}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {m.report && (
          <section className={s.section}>
            <h2 className={s.h2}>Match report</h2>
            <div className={s.report}>{paragraphs(m.report).map((p, i) => <p key={i}>{p}</p>)}</div>
          </section>
        )}

        <p style={{ marginTop: 34 }}><Link className={s.btn} href={`/sports/${t.slug}`}>← All {t.name} matches</Link></p>
      </main>
      <SportsFooter />
    </div>
  );
}
