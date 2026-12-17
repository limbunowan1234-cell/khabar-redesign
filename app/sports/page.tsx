import type { Metadata } from 'next';
import Link from 'next/link';
import SiteFooter from '@/components/SiteFooter';
import { SportsBar } from '@/components/sports/ui';
import { fetchTournaments, fmtDate, imgUrl, SITE, T_STATUS_LABEL } from '@/lib/sports';
import s from './Sports.module.css';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Local Sports: Darjeeling Hills Tournaments, Fixtures & Results',
  description: 'Fixtures, results, line-ups and top scorers from local tournaments in Darjeeling, Kalimpong, Kurseong and Mirik.',
  alternates: { canonical: SITE + '/sports' },
};

export default async function SportsHome() {
  const data = await fetchTournaments();
  const list = data?.tournaments || [];
  return (
    <div className={s.page}>
      <SportsBar />
      <main className={s.wrap}>
        <section className={s.hero}>
          <p className={s.kicker}><span className={`${s.pill} ${s.pillNeon}`}>Khabar Sports</span> Darjeeling hills</p>
          <h1 className={s.h1}>Local <em>football</em>,<br />every goal.</h1>
          <p className={s.lede}>Fixtures, live results, line-ups and top scorers from tournaments across the hills, updated from the ground.</p>
        </section>
        {list.length === 0
          ? <p className={s.empty}>Tournaments will appear here soon.</p>
          : (
            <div className={s.tGrid}>
              {list.map((t) => (
                <Link key={t.id} href={`/sports/${t.slug}`} className={s.tCard}>
                  <span className={`${s.pill} ${t.status === 'live' ? s.pillLive : t.status === 'upcoming' ? s.pillNeon : ''}`}>{T_STATUS_LABEL[t.status]}</span>
                  {t.logo && <img src={imgUrl(t.logo)} alt="" className={s.tLogo} style={{ width: 64, height: 64, marginTop: 12 }} />}
                  <h2>{t.name}</h2>
                  <p className={s.sub}>
                    {t.teamSize}-a-side football{t.venue ? ' · ' + t.venue : ''}<br />
                    {[t.startsOn && fmtDate(t.startsOn), t.endsOn && fmtDate(t.endsOn)].filter(Boolean).join(' – ')}
                    {t.teamCount ? ` · ${t.teamCount} teams` : ''}{t.matchCount ? ` · ${t.matchCount} matches` : ''}
                  </p>
                </Link>
              ))}
            </div>
          )}
      </main>
      <SiteFooter />
    </div>
  );
}
