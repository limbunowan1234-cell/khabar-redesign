import type { Metadata } from 'next';
import Link from 'next/link';
import SportsFooter from '@/components/sports/SportsFooter';
import NewsGrid from '@/components/sports/NewsGrid';
import { SportsBar } from '@/components/sports/ui';
import { fetchTournaments, fmtDate, imgUrl, SITE, T_STATUS_LABEL } from '@/lib/sports';
import { fetchSportsNews } from '@/lib/sportsNews';
import s from './Sports.module.css';

export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Khabar Sports: Darjeeling Hills Sports News, Fixtures & Results',
  description: 'Sports news, fixtures, results, line-ups and top scorers from local tournaments in Darjeeling, Kalimpong, Kurseong and Mirik.',
  alternates: { canonical: SITE + '/sports' },
};

export default async function SportsHome() {
  const [data, news] = await Promise.all([fetchTournaments(), fetchSportsNews(9)]);
  const list = data?.tournaments || [];
  return (
    <div className={s.page}>
      <SportsBar />
      <main className={s.wrap}>
        <section className={s.hero}>
          <p className={s.kicker}><span className={`${s.pill} ${s.pillNeon}`}>Khabar Sports</span> Darjeeling hills</p>
          <h1 className={s.h1}>Hill <em>sports</em>,<br />every goal.</h1>
          <p className={s.lede}>Sports news, fixtures, live results, line-ups and top scorers from across the hills, updated from the ground.</p>
        </section>
        <h2 className={s.h2}>Tournaments</h2>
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
        <section className={s.section}>
          <h2 className={s.h2}>Latest sports news</h2>
          {news.length === 0 ? <p className={s.empty}>Sports stories will appear here.</p> : <NewsGrid items={news} />}
          <Link href="/genre/sports" className={s.moreLink}>All sports news →</Link>
        </section>
      </main>
      <SportsFooter />
    </div>
  );
}
