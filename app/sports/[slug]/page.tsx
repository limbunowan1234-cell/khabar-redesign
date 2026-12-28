import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CSSProperties } from 'react';
import SportsFooter from '@/components/sports/SportsFooter';
import NewsGrid from '@/components/sports/NewsGrid';
import ShareButtons from '@/components/sports/ShareButtons';
import { Avatar, Crest, MatchCard, SportsBar } from '@/components/sports/ui';
import {
  dayKey, fetchTournament, fmtDate, imgUrl, fmtKickoff, groupTables, hasScore, rounds, SITE, T_STATUS_LABEL, teamColor, teamName,
  topScorers, winnerSide, type Match, type Team,
} from '@/lib/sports';
import { fetchTournamentNews } from '@/lib/sportsNews';
import s from '../Sports.module.css';

export const revalidate = 900;
// Built on first visit, then served from the cache.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<'/sports/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const d = await fetchTournament(slug);
  if (!d) return { title: 'Tournament', robots: 'noindex' };
  const t = d.tournament;
  const description = (t.description || `Fixtures, results, line-ups and top scorers for ${t.name}${t.venue ? ' at ' + t.venue : ''}.`).slice(0, 155);
  const url = `${SITE}/sports/${t.slug}`;
  return {
    title: `${t.name}: Fixtures, Results & Top Scorers`,
    description,
    alternates: { canonical: url },
    openGraph: { title: t.name, description, url, siteName: 'Khabar Darjeeling', type: 'website' },
  };
}

function BracketMatch({ m, teams, slug }: { m: Match; teams: Map<string, Team>; slug: string }) {
  const won = winnerSide(m);
  const scored = hasScore(m);
  const row = (side: 'home' | 'away') => {
    const id = side === 'home' ? m.homeTeamId : m.awayTeamId;
    const label = side === 'home' ? m.homeLabel : m.awayLabel;
    const score = side === 'home' ? m.homeScore : m.awayScore;
    const pens = side === 'home' ? m.homePens : m.awayPens;
    const team = id ? teams.get(id) : null;
    return (
      <span className={`${s.bmRow} ${won && won !== side ? s.bmLose : ''} ${won === side ? s.bmWin : ''}`}>
        <Crest team={team} label={label || undefined} />
        <span className={s.bmName}>{teamName(teams, id, label)}</span>
        <b>{scored ? (score ?? 0) + (pens != null ? ` (${pens})` : '') : ''}</b>
      </span>
    );
  };
  const when = m.kickoff ? fmtKickoff(m.kickoff) : 'Date to be announced';
  return (
    <Link href={`/sports/${slug}/match/${m.matchNo}`} className={`${s.bm} ${m.round === 'Final' ? s.bmFinal : ''} ${m.status === 'live' ? s.bmLive : ''}`} aria-label={`Match ${m.matchNo}`}>
      <span className={s.bmHead}>
        <span>{m.round === 'Final' ? '🏆 Final' : `M${m.matchNo} · ${m.round || ''}`}</span>
        <span>{m.status === 'live' ? '● Live' : m.status === 'ft' ? 'FT' : ''}</span>
      </span>
      {row('home')}{row('away')}
      <span className={s.bmWhen}>{when}</span>
    </Link>
  );
}

// The knockout tree, read from the "Winner M12" labels each match keeps,
// rooted at the last match. Null when the labels don't link every match,
// so the page falls back to plain round columns.
type BNode = { m: Match; kids: BNode[] };
function bracketTree(ko: Match[]): BNode | null {
  if (ko.length < 2) return null;
  const byNo = new Map(ko.map((m) => [m.matchNo, m]));
  const root = ko.reduce((a, b) => (b.matchNo > a.matchNo ? b : a));
  const seen = new Set<number>();
  const build = (m: Match): BNode => {
    seen.add(m.matchNo);
    const kids: BNode[] = [];
    for (const l of [m.homeLabel, m.awayLabel]) {
      const n = Number(/winner\s*(?:of\s*)?(?:match\s*|m)(\d+)/i.exec(l || '')?.[1]);
      const f = byNo.get(n);
      if (f && !seen.has(n) && f.matchNo < m.matchNo) kids.push(build(f));
    }
    return { m, kids };
  };
  const tree = build(root);
  return seen.size === ko.length ? tree : null;
}

function BracketNode({ n, teams, slug }: { n: BNode; teams: Map<string, Team>; slug: string }) {
  return (
    <div className={s.bNode}>
      {n.kids.length > 0 && (
        <div className={s.bKids}>
          {n.kids.map((k) => <div key={k.m.id} className={s.bKid}><BracketNode n={k} teams={teams} slug={slug} /></div>)}
        </div>
      )}
      <div className={n.kids.length ? s.bSelfJoin : s.bSelf}><BracketMatch m={n.m} teams={teams} slug={slug} /></div>
    </div>
  );
}

export default async function TournamentPage({ params }: PageProps<'/sports/[slug]'>) {
  const { slug } = await params;
  const d = await fetchTournament(slug);
  if (!d) notFound();
  const { tournament: t, matches, events, players } = d;
  const news = await fetchTournamentNews(t.name);
  const teams = new Map(d.teams.map((x) => [x.id, x]));
  const tables = groupTables(d.teams, matches);
  const ko = rounds(matches);
  const tree = bracketTree(ko.flatMap((r) => r.matches));
  const scorers = topScorers(events).slice(0, 10);
  const playerById = new Map(players.map((p) => [p.id, p]));
  const played = matches.filter((m) => m.status === 'ft');
  const goals = played.reduce((n, m) => n + (m.homeScore || 0) + (m.awayScore || 0), 0);
  const live = matches.filter((m) => m.status === 'live');
  const next = matches.filter((m) => m.status === 'scheduled').sort((a, b) => (a.kickoff || '9').localeCompare(b.kickoff || '9'))[0];
  const latest = [...played].sort((a, b) => (b.kickoff || '').localeCompare(a.kickoff || '') || b.matchNo - a.matchNo)[0];
  const champion = (() => {
    const final = ko.length ? ko[ko.length - 1].matches : [];
    if (final.length !== 1 || !/final/i.test(ko[ko.length - 1].round) || /semi|quarter/i.test(ko[ko.length - 1].round)) return null;
    const w = winnerSide(final[0]);
    const id = w === 'home' ? final[0].homeTeamId : w === 'away' ? final[0].awayTeamId : null;
    return id ? teams.get(id) || null : null;
  })();

  // Knockout: list by round. Groups only: list by match day.
  const byDay = new Map<string, Match[]>();
  for (const m of matches) { const k = dayKey(m); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k)!.push(m); }
  const url = `${SITE}/sports/${t.slug}`;
  const shareText = champion ? `🏆 ${champion.name} are ${t.name} champions!` : `⚽ ${t.name}: fixtures, results and top scorers`;

  return (
    <div className={s.page}>
      <SportsBar back={{ href: '/sports', label: 'All sports' }} />
      <main className={s.wrap}>
        <section className={`${s.hero} ${t.banner ? s.heroBanner : ''}`}>
          {t.banner && (
            <div className={s.heroArt}>
              <img src={imgUrl(t.banner)} alt="" />
            </div>
          )}
          <p className={s.kicker}>
            <span className={`${s.pill} ${t.status === 'live' ? s.pillLive : s.pillNeon}`}>{T_STATUS_LABEL[t.status]}</span>
            {t.teamSize}-a-side football{t.venue ? ' · ' + t.venue : ''}
          </p>
          {t.logo && <img src={imgUrl(t.logo)} alt={t.name + ' logo'} className={s.tLogo} />}
          <h1 className={s.h1}>{t.name}</h1>
          {t.description && <p className={s.lede}>{t.description}</p>}
          {t.articleUrl && <p style={{ margin: '14px 0 0' }}><Link className={`${s.btn} ${s.btnNeon}`} href={t.articleUrl}>Read the full preview →</Link></p>}
          {champion && (
            <div className={s.potm} style={{ maxWidth: 520 }}>
              <Crest team={champion} large />
              <div><small>Champions</small><b>🏆 {champion.name}</b></div>
            </div>
          )}
          <div className={s.facts}>
            <div className={s.fact}><b>{d.teams.length}</b><span>Teams</span></div>
            <div className={s.fact}><b>{played.length}/{matches.length}</b><span>Played</span></div>
            <div className={s.fact}><b>{goals}</b><span>Goals</span></div>
            {(t.startsOn || t.endsOn) && <div className={s.fact}><b style={{ fontSize: 16 }}>{[fmtDate(t.startsOn), fmtDate(t.endsOn)].filter(Boolean).join(' – ')}</b><span>Dates</span></div>}
          </div>
          <ShareButtons url={url} text={shareText} />
        </section>

        <nav className={s.tabs} aria-label="Sections">
          <a href="#fixtures">Fixtures & results</a>
          {ko.length > 1 && <a href="#bracket">Bracket</a>}
          {tables.length > 0 && <a href="#table">Table</a>}
          <a href="#scorers">Top scorers</a>
          {news.length > 0 && <a href="#news">News</a>}
          <a href="#teams">Teams</a>
        </nav>

        {(live.length > 0 || next || latest) && (
          <section className={s.section}>
            {live.length > 0 && <><h3 className={s.h3} style={{ marginTop: 0, color: 'var(--red)' }}>● Live now</h3><div className={s.list}>{live.map((m) => <MatchCard key={m.id} m={m} teams={teams} slug={t.slug} />)}</div></>}
            {latest && <><h3 className={s.h3}>Latest result</h3><MatchCard m={latest} teams={teams} slug={t.slug} /></>}
            {next && <><h3 className={s.h3}>Next match · {fmtKickoff(next.kickoff, true, true)}</h3><MatchCard m={next} teams={teams} slug={t.slug} /></>}
          </section>
        )}

        <section id="fixtures" className={s.section}>
          <h2 className={s.h2}>Fixtures & results</h2>
          {matches.length === 0 && <p className={s.empty}>The fixture list will be published soon.</p>}
          {tables.length === 0
            ? ko.map((r) => (
              <div key={r.round}>
                <h3 className={s.h3}>{r.round}</h3>
                <div className={s.list}>{r.matches.map((m) => <MatchCard key={m.id} m={m} teams={teams} slug={t.slug} />)}</div>
              </div>
            ))
            : [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, ms]) => (
              <div key={day}>
                <h3 className={s.h3}>{day === 'tba' ? 'Date to be announced' : fmtKickoff(ms[0].kickoff, true, true).split(' · ')[0]}</h3>
                <div className={s.list}>{ms.map((m) => <MatchCard key={m.id} m={m} teams={teams} slug={t.slug} />)}</div>
              </div>
            ))}
        </section>

        {ko.length > 1 && (
          <section id="bracket" className={s.section}>
            <h2 className={s.h2}>Bracket</h2>
            {tree ? (
              <div className={s.bracketScroll}>
                <p className={s.bracketHint}>Each match links to its own page. Swipe sideways to follow the road to the final.</p>
                <div className={s.bTree}><BracketNode n={tree} teams={teams} slug={t.slug} /></div>
              </div>
            ) : (
              <div className={s.bracket}>
                {ko.map((r) => (
                  <div key={r.round} className={s.roundCol}>
                    <h4>{r.round}</h4>
                    {r.matches.map((m) => <BracketMatch key={m.id} m={m} teams={teams} slug={t.slug} />)}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {tables.length > 0 && (
          <section id="table" className={s.section}>
            <h2 className={s.h2}>Table</h2>
            {tables.map((g) => (
              <div key={g.group}>
                <h3 className={s.h3}>Group {g.group}</h3>
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th></tr></thead>
                    <tbody>
                      {g.rows.map((r, i) => (
                        <tr key={r.team.id}>
                          <td>{i + 1}</td>
                          <td><span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}><Crest team={r.team} />{r.team.name}</span></td>
                          <td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td>{r.gd > 0 ? '+' + r.gd : r.gd}</td><td><b>{r.pts}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </section>
        )}

        <section id="scorers" className={s.section}>
          <h2 className={s.h2}>Top scorers</h2>
          {scorers.length === 0
            ? <p className={s.empty}>No goals yet.</p>
            : (
              <ol className={s.scorers} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {scorers.map((sc, i) => {
                  const p = playerById.get(sc.key);
                  const team = teams.get(sc.teamId);
                  return (
                    <li key={sc.key} className={s.scorer}>
                      <span className={s.rank}>{i + 1}</span>
                      <Avatar player={{ name: sc.name, photo: p?.photo || null }} team={team} />
                      <span><b>{sc.name}</b><span className={s.sub} style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}><span className={s.crestXs}><Crest team={team} /></span>{team?.name}</span></span>
                      <span className={s.goals}>{sc.goals}</span>
                    </li>
                  );
                })}
              </ol>
            )}
        </section>

        {news.length > 0 && (
          <section id="news" className={s.section}>
            <h2 className={s.h2}>News</h2>
            <NewsGrid items={news} />
          </section>
        )}

        <section id="teams" className={s.section}>
          <h2 className={s.h2}>Teams</h2>
          {d.teams.length === 0 ? <p className={s.empty}>Teams will be announced soon.</p> : (
            <div className={s.teams}>
              {d.teams.map((team) => {
                const squad = players.filter((p) => p.teamId === team.id);
                return (
                  <div key={team.id} className={s.team} style={{ '--c': teamColor(team, '#2a3142') } as CSSProperties}>
                    <div className={s.teamHead}><Crest team={team} large /><div><h3>{team.name}</h3>{team.area && <span className={s.sub}>{team.area}</span>}</div></div>
                    {squad.length > 0 && (
                      <details>
                        <summary>Squad · {squad.length} players</summary>
                        <ul className={s.squad}>
                          {squad.map((p) => (
                            <li key={p.id}><span className={s.num}>{p.number ?? ''}</span><Avatar player={p} team={team} />{p.name}<span className={s.pos}>{p.position || ''}</span></li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>
      <SportsFooter />
    </div>
  );
}
