import {
  hasScore, imgUrl, initials, inkOn, scorersFor, teamColor, teamName, winnerSide,
  type MatchData, type Team, type TournamentData,
} from '@/lib/sports';

// Share images for next/og (Satori): every element with more than one
// child needs display: flex, and there is no CSS grid. Used by the match
// link preview (1200x630), the downloadable poster (1080x1350) and the
// tournament link preview.

const BG = '#07090f', NEON = '#c8ff3c', MUTED = '#9aa4b6', GOLD = '#ffc83d', RED = '#ff3b5c';

function CrestImg({ team, label, size }: { team?: Team | null; label?: string | null; size: number }) {
  const c = teamColor(team, '#2a3142');
  if (team?.logo) {
    return <img alt="" src={imgUrl(team.logo)} width={size} height={size} style={{ width: size, height: size, borderRadius: size, objectFit: 'cover' }} />;
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: size, height: size, borderRadius: size, background: `linear-gradient(145deg, ${c}, #11151f)`, border: `${Math.max(2, Math.round(size / 40))}px solid rgba(255,255,255,.18)`, color: '#fff', fontSize: size * 0.3, fontWeight: 900, letterSpacing: -1 }}>
      {(team?.shortName || initials(team?.name || label || '?')).slice(0, 4)}
    </div>
  );
}

const DAY = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// "2026-12-26T13:30" -> { day: 'SAT', date: '26 DEC', time: '1:30 PM' }
function kickoffParts(k: string | null) {
  if (!k) return null;
  const [d, t] = k.split('T');
  const [y, mo, da] = d.split('-').map(Number);
  if (!y || !mo || !da) return null;
  let time = 'TIME TBA';
  if (t) {
    const [h, mi] = t.split(':').map(Number);
    time = `${((h + 11) % 12) + 1}${mi ? ':' + String(mi).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`;
  }
  return { day: DAY[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()], date: `${da} ${MON[mo - 1]}`, time };
}

// "Chogel Tamang 12', 40'" or, when no minutes were logged, "Chogel Tamang ×3"
function goalLine(g: { name: string; marks: string[] }) {
  const marks = g.marks.map((x) => x.trim()).filter(Boolean);
  if (marks.length) return `${g.name} ${marks.join(', ')}`;
  return g.marks.length > 1 ? `${g.name} ×${g.marks.length}` : g.name;
}

// Broadcast-style matchday graphic: each team on its own slanted colour
// panel, a big status headline, and the kick-off or score as the hero.
export function matchCard(d: MatchData, w: number, h: number) {
  const { match: m, tournament: t, events } = d;
  const teams = new Map(d.teams.map((x) => [x.id, x]));
  const home = m.homeTeamId ? teams.get(m.homeTeamId) : null;
  const away = m.awayTeamId ? teams.get(m.awayTeamId) : null;
  const hc = teamColor(home, '#33416a'), ac = teamColor(away, '#6a3341');
  const portrait = h > w;
  const k = portrait ? w / 1080 : w / 1200;
  const f = (pt: number, ls: number) => (portrait ? pt : ls) * k; // size for portrait / landscape
  const won = winnerSide(m);
  const scored = hasScore(m);
  const live = m.status === 'live';
  const headline = m.status === 'ft' ? 'FULL TIME' : live ? 'LIVE' : m.status === 'scheduled' ? 'MATCHDAY' : m.status.toUpperCase();
  const stage = [m.groupName ? 'GROUP ' + m.groupName : (m.round || '').toUpperCase(), 'MATCH ' + m.matchNo].filter(Boolean).join('  ·  ');
  const potm = m.potmPlayerId ? d.players.find((p) => p.id === m.potmPlayerId) : null;
  const goalsH = scorersFor(events, m, 'home').slice(0, 3), goalsA = scorersFor(events, m, 'away').slice(0, 3);
  const ko = kickoffParts(m.kickoff);
  const venue = m.venue || t.venue || '';
  const crest = Math.round(scored ? f(250, 150) : f(300, 160));
  const arenaH = scored ? f(600, 310) : f(680, 300);
  const pad = f(60, 44);

  const team = (tm: Team | null | undefined, label: string | null, which: 'home' | 'away', goals: { name: string; marks: string[] }[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: scored ? f(330, 330) : f(420, 360), opacity: won && won !== which ? 0.5 : 1 }}>
      <div style={{ display: 'flex', borderRadius: crest, boxShadow: `0 ${f(24, 14)}px ${f(60, 36)}px rgba(0,0,0,.6)` }}>
        <CrestImg team={tm} label={label} size={crest} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: f(28, 16), fontSize: f(46, 32), fontWeight: 900, lineHeight: 1, letterSpacing: -1, textAlign: 'center', textTransform: 'uppercase', color: '#fff' }}>
        {teamName(teams, which === 'home' ? m.homeTeamId : m.awayTeamId, label)}
      </div>
      {goals.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: f(12, 8), fontSize: f(24, 18), fontWeight: 500, color: 'rgba(255,255,255,.85)' }}>
          {goals.map((g) => <div key={g.name} style={{ display: 'flex' }}>{goalLine(g)}</div>)}
        </div>
      )}
    </div>
  );

  const hero = scored ? (
    <div style={{ display: 'flex', alignItems: 'center', background: '#0a0d14', borderRadius: f(20, 14), border: '2px solid rgba(255,255,255,.14)', padding: `${f(6, 4)}px ${f(26, 20)}px`, boxShadow: '0 20px 50px rgba(0,0,0,.6)' }}>
      <div style={{ display: 'flex', fontSize: f(140, 92), fontWeight: 900, letterSpacing: -4, lineHeight: 1.1, color: won === 'home' ? NEON : '#fff' }}>{String(m.homeScore ?? 0)}</div>
      <div style={{ display: 'flex', width: f(26, 18), height: f(8, 6), background: 'rgba(255,255,255,.35)', margin: `0 ${f(20, 14)}px` }} />
      <div style={{ display: 'flex', fontSize: f(140, 92), fontWeight: 900, letterSpacing: -4, lineHeight: 1.1, color: won === 'away' ? NEON : '#fff' }}>{String(m.awayScore ?? 0)}</div>
    </div>
  ) : (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: f(104, 76), height: f(104, 76), borderRadius: 200, background: '#0a0d14', border: `3px solid ${NEON}`, color: NEON, fontSize: f(40, 30), fontWeight: 900, letterSpacing: -1 }}>VS</div>
  );

  // the bottom block: kick-off for fixtures, player of the match for results
  const infoCell = (label: string, value: string, accent = false, grow = false) => (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flexGrow: grow ? 1 : 0, flexShrink: grow ? 1 : 0, padding: `0 ${f(40, 20)}px`, borderLeft: '2px solid rgba(255,255,255,.10)' }}>
      <div style={{ display: 'flex', fontSize: f(19, 12), fontWeight: 800, letterSpacing: 3, color: MUTED }}>{label}</div>
      <div style={{ display: 'flex', marginTop: f(6, 4), fontSize: f(accent ? 64 : 44, accent ? 28 : 20), fontWeight: 900, letterSpacing: accent ? -1 : 0, lineHeight: 1.1, color: accent ? NEON : '#fff' }}>{value}</div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: w, height: h, background: '#05070c', color: '#fff', fontFamily: 'Inter', position: 'relative', overflow: 'hidden' }}>
      {/* soft light from the top */}
      <div style={{ display: 'flex', position: 'absolute', left: w * 0.1, top: -h * 0.35, width: w * 0.8, height: h * 0.7, borderRadius: w, background: 'radial-gradient(circle, rgba(200,255,60,.16) 0%, rgba(200,255,60,0) 65%)' }} />

      {/* header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: `${f(46, 24)}px ${pad}px 0` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: f(12, 10), fontSize: f(22, 18), fontWeight: 900, letterSpacing: 4 }}>
          <div style={{ display: 'flex', width: f(12, 10), height: f(28, 22), background: NEON, transform: 'skewX(-14deg)' }} />
          <div style={{ display: 'flex' }}>KHABAR&nbsp;<span style={{ color: NEON }}>SPORTS</span></div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: f(14, 10), fontSize: f(19, 15), fontWeight: 800, letterSpacing: 3, color: MUTED }}>
          {t.logo && <img alt="" src={imgUrl(t.logo)} width={Math.round(f(44, 34))} height={Math.round(f(44, 34))} style={{ objectFit: 'contain' }} />}
          <div style={{ display: 'flex', textTransform: 'uppercase' }}>{stage}</div>
        </div>
      </div>

      {/* headline */}
      <div style={{ display: 'flex', flexDirection: 'column', padding: `${f(40, 10)}px ${pad}px 0` }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: f(18, 12) }}>
          {live && <div style={{ display: 'flex', width: f(26, 18), height: f(26, 18), borderRadius: 40, background: RED }} />}
          <div style={{ display: 'flex', fontSize: f(132, 62), fontWeight: 900, letterSpacing: f(-6, -3), lineHeight: 0.9, color: live ? RED : '#fff' }}>{headline}</div>
        </div>
        <div style={{ display: 'flex', marginTop: f(14, 6), fontSize: f(34, 22), fontWeight: 800, letterSpacing: 1, textTransform: 'uppercase', color: NEON }}>{t.name}</div>
      </div>

      {/* the arena: two slanted colour panels, one per team */}
      <div style={{ display: 'flex', position: 'relative', height: arenaH, marginTop: f(44, 16) }}>
        <div style={{ display: 'flex', position: 'absolute', left: -w * 0.1, top: 0, width: w * 0.6, height: arenaH, transform: 'skewX(-10deg)', background: `linear-gradient(180deg, ${hc} 0%, ${hc}cc 55%, ${hc}55 100%)` }} />
        <div style={{ display: 'flex', position: 'absolute', left: w * 0.5, top: 0, width: w * 0.62, height: arenaH, transform: 'skewX(-10deg)', background: `linear-gradient(180deg, ${ac} 0%, ${ac}cc 55%, ${ac}55 100%)` }} />
        <div style={{ display: 'flex', position: 'absolute', left: w * 0.5 - f(4, 3), top: 0, width: f(8, 6), height: arenaH, transform: 'skewX(-10deg)', background: '#05070c' }} />
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: w, height: arenaH, background: 'linear-gradient(180deg, rgba(5,7,12,0) 40%, rgba(5,7,12,.75) 100%)' }} />
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: w, height: arenaH, backgroundImage: 'repeating-linear-gradient(115deg, rgba(255,255,255,.05) 0px, rgba(255,255,255,.05) 2px, transparent 2px, transparent 18px)' }} />
        <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: w, height: arenaH, alignItems: 'center', justifyContent: 'space-between', padding: `0 ${f(scored ? 34 : 30, 40)}px` }}>
          {team(home, m.homeLabel, 'home', goalsH)}
          <div style={{ display: 'flex', marginTop: -f(scored ? 130 : 110, 70) }}>{hero}</div>
          {team(away, m.awayLabel, 'away', goalsA)}
        </div>
      </div>

      {/* info bar */}
      <div style={{ display: 'flex', flex: 1, flexDirection: 'column', justifyContent: 'center', padding: `0 ${pad}px` }}>
        {potm ? (
          <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center', gap: f(18, 14), padding: `${f(12, 8)}px ${f(30, 22)}px ${f(12, 8)}px ${f(12, 8)}px`, borderRadius: 999, background: 'rgba(255,200,61,.12)', border: `2px solid ${GOLD}` }}>
            {potm.photo
              ? <img alt="" src={imgUrl(potm.photo)} width={Math.round(f(64, 46))} height={Math.round(f(64, 46))} style={{ borderRadius: 999, objectFit: 'cover' }} />
              : <div style={{ display: 'flex', width: f(64, 46), height: f(64, 46), borderRadius: 999, background: GOLD, color: '#000', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: f(24, 18) }}>{initials(potm.name)}</div>}
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', fontSize: f(17, 13), color: GOLD, fontWeight: 900, letterSpacing: 3 }}>PLAYER OF THE MATCH</div>
              <div style={{ display: 'flex', fontSize: f(32, 24), fontWeight: 900 }}>{potm.name}</div>
            </div>
          </div>
        ) : !scored ? (
          <div style={{ display: 'flex', alignItems: 'stretch', background: 'rgba(255,255,255,.05)', border: '2px solid rgba(255,255,255,.10)', borderRadius: f(18, 12), padding: `${f(30, 10)}px 0`, overflow: 'hidden' }}>
            <div style={{ display: 'flex', width: f(10, 8), marginLeft: -2, marginTop: -f(30, 10), marginBottom: -f(30, 10), background: NEON }} />
            {ko ? <>{infoCell(ko.day, ko.date)}{infoCell('KICK-OFF IST', ko.time, true)}</> : infoCell('KICK-OFF', 'TO BE ANNOUNCED', true)}
            {portrait ? null : infoCell('VENUE', venue || 'To be announced', false, true)}
          </div>
        ) : null}
      </div>

      {/* footer */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: f(24, 18), padding: `${f(18, 8)}px ${pad}px ${f(36, 16)}px`, fontSize: f(20, 15), fontWeight: 800, color: MUTED }}>
        <div style={{ display: 'flex', flexShrink: 1 }}>{portrait || scored ? venue : ''}</div>
        <div style={{ display: 'flex', flexShrink: 0, color: '#fff' }}>khabardarjeeling.in/sports</div>
      </div>
      <div style={{ display: 'flex', position: 'absolute', left: 0, bottom: 0, width: w, height: f(8, 6), background: `linear-gradient(90deg, ${hc} 0%, ${hc} 50%, ${ac} 50%, ${ac} 100%)` }} />
    </div>
  );
}

export function tournamentCard(d: TournamentData, w: number, h: number) {
  const { tournament: t, matches } = d;
  const k = w / 1200;
  const played = matches.filter((m) => m.status === 'ft').length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', width: w, height: h, background: `radial-gradient(800px 500px at 85% 0%, rgba(200,255,60,.22), ${BG})`, color: '#fff', fontFamily: 'Inter', padding: 64 * k, position: 'relative' }}>
      {t.banner && <img alt="" src={imgUrl(t.banner)} width={w} height={h} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, objectFit: 'cover' }} />}
      {t.banner && <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: w, height: h, background: 'linear-gradient(90deg, rgba(7,9,15,.95) 0%, rgba(7,9,15,.75) 55%, rgba(7,9,15,.35) 100%)' }} />}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', fontSize: 28 * k, fontWeight: 900, letterSpacing: 3 }}>KHABAR&nbsp;<span style={{ color: NEON }}>SPORTS</span></div>
        {t.logo && <img alt="" src={imgUrl(t.logo)} width={Math.round(150 * k)} height={Math.round(150 * k)} style={{ objectFit: 'contain' }} />}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', fontSize: 28 * k, color: NEON, fontWeight: 900, letterSpacing: 3 }}>{`${t.teamSize}-A-SIDE FOOTBALL`}</div>
        <div style={{ display: 'flex', fontSize: 104 * k, fontWeight: 900, lineHeight: 0.95, textTransform: 'uppercase', marginTop: 10 * k }}>{t.name}</div>
        <div style={{ display: 'flex', fontSize: 30 * k, color: MUTED, marginTop: 18 * k }}>{[t.venue, `${d.teams.length} teams`, `${played}/${matches.length} played`].filter(Boolean).join('  ·  ')}</div>
      </div>
      <div style={{ display: 'flex', gap: 14 * k }}>
        {d.teams.slice(0, 12).map((team) => <CrestImg key={team.id} team={team} size={Math.round(72 * k)} />)}
      </div>
    </div>
  );
}
