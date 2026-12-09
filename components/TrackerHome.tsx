import Link from 'next/link';
import { dayText, fmtDay, trackerPath, type Tracker } from '@/lib/trackers';
import s from './Tracker.module.css';

// Home page: the live news trackers (cloudflare/src/routes/trackers.ts,
// GET /trackers/home). Renders nothing when none is live.
export default function TrackerHome({ trackers }: { trackers: Tracker[] }) {
  if (!trackers.length) return null;
  return (
    <>
      {trackers.map((t) => {
        const day = dayText(t);
        return (
          <section key={t.id} className={s.box} aria-label={'Live tracker: ' + t.title}>
            <div className={s.boxIn}>
              <div className={s.counter} aria-hidden={!t.day}>
                {t.day ? <><b>{t.day}</b><span>Day</span>{t.dayAsOf && <small>as of {fmtDay(t.dayAsOf)}</small>}</> : <span>Tracking</span>}
              </div>
              <div>
                <p className={s.kicker}><span className={s.live}>Live</span> Khabar Darjeeling tracker</p>
                <h2 className={s.title}><Link href={trackerPath(t.slug)}>{t.title}</Link></h2>
                {t.latest && (
                  <p className={s.latest}>
                    <time dateTime={t.latest.happenedOn}>{fmtDay(t.latest.happenedOn)}</time>
                    {t.latest.headline}
                    {t.latest.origin === 'auto_news' && t.latest.sources ? <em> · {t.latest.sources}</em> : null}
                  </p>
                )}
                <Link href={trackerPath(t.slug)} className={s.go}>{day ? day + ' · ' : ''}Follow the tracker →</Link>
              </div>
            </div>
          </section>
        );
      })}
    </>
  );
}
