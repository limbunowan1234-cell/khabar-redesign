import {
  fmtKickoff, hasScore, imgUrl, initials, inkOn, scorersFor, teamColor, teamName, winnerSide,
  type MatchData, type Team, type TournamentData,
} from '@/lib/sports';

// Share images for next/og (Satori): every element with more than one
// child needs display: flex, and there is no CSS grid. Used by the match
// link preview (1200x630), the downloadable poster (1080x1350) and the
// tournament link preview.

const BG = '#07090f', NEON = '#c8ff3c', MUTED = '#9aa4b6', GOLD = '#ffc83d', RED = '#ff3b5c';

function CrestImg({ team, label, size }: { team?: Team | null; label?: string | null; size: number }) {
  const c = teamColor(team, '#2a3142');
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: size, height: size, borderRadius: size, background: c, border: `${Math.round(size / 22)}px solid rgba(255,255,255,.25)`, overflow: 'hidden', color: inkOn(c), fontSize: size * 0.34, fontWeight: 900 }}>
      {team?.logo
        ? <img alt="" src={imgUrl(team.logo)} width={size} height={size} style={{ objectFit: 'cover' }} />
        : (team?.shortName || initials(team?.name || label || '?')).slice(0, 3)}
    </div>
  );
}

export function matchCard(d: MatchData, w: number, h: number) {
  const { match: m, tournament: t, events } = d;
  const teams = new Map(d.teams.map((x) => [x.id, x]));
  const home = m.homeTeamId ? teams.get(m.homeTeamId) : null;
  const away = m.awayTeamId ? teams.get(m.awayTeamId) : null;
  const portrait = h > w;
  const k = w / 1200; // scale
  const crest = Math.round((portrait ? 230 : 170) * k * (portrait ? 1.1 : 1));
  const won = winnerSide(m);
  const scored = hasScore(m);
  const status = m.status === 'ft' ? 'FULL TIME' : m.status === 'live' ? 'LIVE' : m.status === 'scheduled' ? 'MATCHDAY' : m.status.toUpperCase();
  const stage = [m.groupName ? 'GROUP ' + m.groupName : (m.round || '').toUpperCase(), 'MATCH ' + m.matchNo].filter(Boolean).join('  ·  ');
  const potm = m.potmPlayerId ? d.players.find((p) => p.id === m.potmPlayerId) : null;
  const goalsH = scorersFor(events, m, 'home').slice(0, 4), goalsA = scorersFor(events, m, 'away').slice(0, 4);
  const side = (team: Team | null | undefined, label: string | null, which: 'home' | 'away', goals: { name: string; marks: string[] }[]) => (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', width: portrait ? w * 0.4 : w * 0.3, opacity: won && won !== which ? 0.6 : 1 }}>
      <CrestImg team={team} label={label} size={crest} />
      <div style={{ display: 'flex', marginTop: 22 * k, fontSize: 40 * k * (portrait ? 1.15 : 1), fontWeight: 900, textAlign: 'center', textTransform: 'uppercase', lineHeight: 1.05, color: won === which ? NEON : '#fff' }}>
        {teamName(teams, which === 'home' ? m.homeTeamId : m.awayTeamId, label)}
      </div>
      {goals.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 12 * k, fontSize: 24 * k * (portrait ? 1.15 : 1), color: '#d5dbe5' }}>
          {goals.map((g) => <div key={g.name} style={{ display: 'flex' }}>{g.name} {g.marks.join(', ')}</div>)}
        </div>
      )}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: w, height: h, background: BG, color: '#fff', fontFamily: 'Inter', position: 'relative', padding: 56 * k }}>
      <div style={{ display: 'flex', position: 'absolute', left: 0, top: 0, width: w * 0.5, height: h, background: `linear-gradient(100deg, ${teamColor(home, '#2a3142')}, transparent)`, opacity: 0.45 }} />
      <div style={{ display: 'flex', position: 'absolute', right: 0, top: 0, width: w * 0.5, height: h, background: `linear-gradient(260deg, ${teamColor(away, '#2a3142')}, transparent)`, opacity: 0.45 }} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 26 * k, fontWeight: 900, letterSpacing: 3 }}>
        <div style={{ display: 'flex' }}>KHABAR&nbsp;<span style={{ color: NEON }}>SPORTS</span></div>
        <div style={{ display: 'flex', padding: `${8 * k}px ${18 * k}px`, borderRadius: 999, background: m.status === 'live' ? RED : NEON, color: m.status === 'live' ? '#fff' : '#0b0f05' }}>{status}</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: (portrait ? 70 : 26) * k }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 * k }}>
          {t.logo && <img alt="" src={imgUrl(t.logo)} width={Math.round(56 * k * (portrait ? 1.4 : 1))} height={Math.round(56 * k * (portrait ? 1.4 : 1))} style={{ objectFit: 'contain' }} />}
          <div style={{ display: 'flex', fontSize: 34 * k * (portrait ? 1.3 : 1), fontWeight: 900, textTransform: 'uppercase', textAlign: 'center' }}>{t.name}</div>
        </div>
        <div style={{ display: 'flex', marginTop: 8 * k, fontSize: 22 * k * (portrait ? 1.2 : 1), color: MUTED, letterSpacing: 2 }}>{stage}</div>
      </div>
      <div style={{ display: 'flex', flex: 1, alignItems: 'center', justifyContent: portrait ? 'center' : 'space-between', gap: portrait ? 50 * k : 0, flexDirection: portrait ? 'column' : 'row', marginTop: 20 * k }}>
        {!portrait && side(home, m.homeLabel, 'home', goalsH)}
        {portrait && (
          <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            {side(home, m.homeLabel, 'home', goalsH)}{side(away, m.awayLabel, 'away', goalsA)}
          </div>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          {scored
            ? <div style={{ display: 'flex', fontSize: (portrait ? 260 : 190) * k, fontWeight: 900, lineHeight: 1, letterSpacing: -4 }}>{`${m.homeScore ?? 0}–${m.awayScore ?? 0}`}</div>
            : <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ display: 'flex', fontSize: 90 * k * (portrait ? 1.3 : 1), fontWeight: 900, color: NEON }}>VS</div>
                <div style={{ display: 'flex', fontSize: 34 * k * (portrait ? 1.2 : 1), fontWeight: 800, marginTop: 10 * k }}>{fmtKickoff(m.kickoff)}</div>
              </div>}
          {m.homePens != null && m.awayPens != null && <div style={{ display: 'flex', fontSize: 30 * k * (portrait ? 1.2 : 1), fontWeight: 900, color: GOLD }}>{`PENALTIES ${m.homePens}–${m.awayPens}`}</div>}
        </div>
        {!portrait && side(away, m.awayLabel, 'away', goalsA)}
      </div>
      {potm && (
        <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center', gap: 18 * k, padding: `${12 * k}px ${24 * k}px`, borderRadius: 999, border: `2px solid ${GOLD}`, marginBottom: 18 * k }}>
          {potm.photo
            ? <img alt="" src={imgUrl(potm.photo)} width={64 * k * (portrait ? 1.4 : 1)} height={64 * k * (portrait ? 1.4 : 1)} style={{ borderRadius: 999, objectFit: 'cover' }} />
            : <div style={{ display: 'flex', width: 64 * k, height: 64 * k, borderRadius: 999, background: GOLD, color: '#000', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 24 * k }}>{initials(potm.name)}</div>}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontSize: 18 * k * (portrait ? 1.3 : 1), color: GOLD, fontWeight: 900, letterSpacing: 2 }}>PLAYER OF THE MATCH</div>
            <div style={{ display: 'flex', fontSize: 30 * k * (portrait ? 1.3 : 1), fontWeight: 900 }}>{potm.name}</div>
          </div>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 22 * k * (portrait ? 1.2 : 1), color: MUTED, fontWeight: 700 }}>
        <div style={{ display: 'flex' }}>{m.venue || t.venue || ''}</div>
        <div style={{ display: 'flex', color: '#fff' }}>khabardarjeeling.in/sports</div>
      </div>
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
