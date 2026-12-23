import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SiteFooter from '@/components/SiteFooter';
import TrackerViewBeacon from '@/components/TrackerViewBeacon';
import tk from '@/components/Tracker.module.css';
import { TRACKER_API, dayText, fmtDay, ORIGIN_LABEL, type Tracker } from '@/lib/trackers';
import s from './Track.module.css';

// A news tracker's own page (/track/<slug>): the running count, every
// timeline entry and all of our articles on the story.

const SITE = 'https://khabardarjeeling.in';
export const revalidate = 600;
// Built on first visit, then served from the cache.
export function generateStaticParams() {
  return [];
}

// Throws on a server failure, so a blip is not cached as "not found".
async function load(slug: string): Promise<Tracker | null> {
  const res = await fetch(TRACKER_API + '/trackers/' + encodeURIComponent(slug), { next: { revalidate: 600, tags: ['trackers'] } });
  if (res.status === 429 || res.status >= 500) throw new Error('Could not load tracker (' + res.status + ')');
  return res.ok ? res.json() : null;
}
const img = (id: string | null) => (id ? (id.startsWith('http') ? id : TRACKER_API + '/cdn/articles/' + id) : '');

export async function generateMetadata({ params }: PageProps<'/track/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const t = await load(slug);
  if (!t) return { title: 'Tracker', robots: 'noindex' };
  const description = (t.summary || `Every update on ${t.title}, in one timeline.`).slice(0, 155);
  const url = `${SITE}/track/${t.slug}`;
  return {
    title: `${t.status === 'live' ? 'Live: ' : ''}${t.title}`,
    description,
    alternates: { canonical: url },
    openGraph: { title: t.title, description, url, siteName: 'Khabar Darjeeling', type: 'website' },
  };
}

export default async function TrackerPage({ params }: PageProps<'/track/[slug]'>) {
  const { slug } = await params;
  const t = await load(slug);
  if (!t) notFound();
  const updates = t.updates || [];
  const articles = t.articles || [];
  // The newest desk-written entry answers "is it still on / is there a strike tomorrow?"
  // at the top of the page. Falls back to the newest entry of any kind.
  const latest = updates.find((u) => u.origin === 'staff') || updates[0] || null;

  return (
    <div className={s.page}>
      <TrackerViewBeacon slug={t.slug} />
      <header className={s.bar}>
        <div className={s.barIn}>
          <Link href="/" className={s.brand}><img src="/assets/logo.png" alt="" width={34} height={34} /><span><b>Khabar</b> <i>Darjeeling</i></span></Link>
          <Link href="/" className={s.home}>Home</Link>
        </div>
      </header>

      <section className={tk.box} style={{ margin: 0, borderRadius: 0 }}>
        <div className={`${tk.boxIn} ${s.heroIn}`}>
          <div className={tk.counter}>
            {t.day ? <><b>{t.day}</b><span>Day</span>{t.dayAsOf && <small>as of {fmtDay(t.dayAsOf)}</small>}</> : <span>Tracker</span>}
          </div>
          <div>
            <p className={tk.kicker}>
              <span className={t.status === 'live' ? tk.live : tk.ended}>{t.status === 'live' ? 'Live' : 'Ended'}</span>
              Khabar Darjeeling tracker
            </p>
            <h1 className={s.h1}>{t.title}</h1>
            {t.summary && <p className={s.summary}>{t.summary}</p>}
            <p className={s.facts}>
              {t.startedOn && <span>Began {fmtDay(t.startedOn, true)}</span>}
              {t.status === 'ended' && t.endedOn && <span>Ended {fmtDay(t.endedOn, true)}</span>}
              {dayText(t) && <span>{dayText(t)} (latest report)</span>}
              <span>{updates.length} update{updates.length === 1 ? '' : 's'}</span>
            </p>
            {latest && (
              <p className={s.latest}>
                <b>Latest · {fmtDay(latest.happenedOn)}</b>
                {latest.articleSlug ? <Link href={'/article/' + latest.articleSlug}>{latest.headline}</Link> : <span>{latest.headline}</span>}
              </p>
            )}
          </div>
        </div>
      </section>

      <main className={s.wrap}>
        <div className={s.cols}>
          <section aria-labelledby="timeline">
            <h2 id="timeline" className={s.h2}>Timeline</h2>
            {updates.length === 0 ? <p className={s.note}>No updates yet.</p> : (
              <ol className={tk.timeline}>
                {updates.map((u) => (
                  <li key={u.id}>
                    <div className={tk.when}><time dateTime={u.happenedOn}>{fmtDay(u.happenedOn, true)}</time>{u.day ? <b>Day {u.day}</b> : null}</div>
                    <p className={tk.entryHead}>{u.articleSlug ? <Link href={'/article/' + u.articleSlug}>{u.headline}</Link> : u.headline}</p>
                    {u.body && <p className={tk.entryBody}>{u.body}</p>}
                    {u.origin === 'auto_news' && u.sourceUrl ? (
                      <p className={tk.src}>Reported by <a href={u.sourceUrl} target="_blank" rel="noopener noreferrer">{u.sources || 'news report'}</a> <span className={tk.tag}>{ORIGIN_LABEL.auto_news}</span></p>
                    ) : u.sources ? <p className={tk.src}>Source: {u.sourceUrl ? <a href={u.sourceUrl} target="_blank" rel="noopener noreferrer">{u.sources}</a> : u.sources}</p> : null}
                  </li>
                ))}
              </ol>
            )}
            <p className={s.note}>
              The day count runs to the most recent report, not to today, so it never claims something is still going on before anyone has reported it.
              {t.autoUpdate ? ' This tracker updates itself every three hours: new Khabar Darjeeling stories are added automatically, and our AI picks other outlets’ headlines that are about this story. Those appear in the outlet’s own words, credited and linked, and our desk checks and corrects the timeline.' : ''}
              {' '}Spotted a mistake? <a href="/grievance">Tell us</a>.
            </p>
          </section>

          <aside aria-labelledby="ours">
            <h2 id="ours" className={s.h2}>Our reports</h2>
            {articles.length === 0 ? <p className={s.note}>No Khabar Darjeeling story yet.</p> : (
              <ul className={s.articles}>
                {articles.map((a) => (
                  <li key={a.id}>
                    <Link href={'/article/' + (a.slug || a.id)} className={s.article}>
                      {img(a.imageFileId) ? <img src={img(a.imageFileId)} alt="" loading="lazy" /> : <span className={s.noImg}>KD</span>}
                      <span>
                        <small>{a.publishedAt ? new Date(a.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }) : ''}{a.district ? ' · ' + a.district : ''}</small>
                        <strong>{a.title}</strong>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      </main>
      <div className={s.stripe} aria-hidden="true" />
      <SiteFooter />
    </div>
  );
}
