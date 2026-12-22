'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { STATIONS, boardDate, regionPath, stationFor, storyImage, type StationData } from '@/lib/stations';
import { truncateChars } from '@/lib/textPreview';
import styles from './TrainLine.module.css';

const href = (a: any) => '/article/' + (a.slug || a.$id || a.id);
const byline = (a: any) => a.submitterName || a.authorName || 'Staff Reporter';

/** Lead story under the station signboard of its district, with the two next picks below. */
export function TrainHero({ main, side }: { main: any; side: any[] }) {
  if (!main) return null;
  const station = stationFor(main.locationDistrict);
  const image = storyImage(main);
  const deck = truncateChars(main.content || main.summary || '', 170);

  return (
    <section aria-label="Lead story">
      <div className={styles.hero}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img className={styles.heroImg} src={image} alt="" fetchPriority="high" />}
        <div className={styles.heroShade} />
        <span className={styles.puff} aria-hidden="true" />
        <span className={`${styles.puff} ${styles.puffLate}`} aria-hidden="true" />
        <div className={styles.heroInner}>
          {station && (
            <Link href={regionPath(station.name)} className={styles.sign}>
              <span className={styles.signNe}>{station.ne}</span>
              <span className={styles.signEn}>{station.name} · {station.note}</span>
            </Link>
          )}
          <h2 className={styles.heroTitle}><Link href={href(main)}>{main.title}</Link></h2>
          {deck && <p className={styles.heroDeck}>{deck}</p>}
          <div className={styles.heroRow}>
            <Link href={href(main)} className={styles.heroBtn}>Read the story</Link>
            <span>By {byline(main)}{main.genre ? ' · ' + main.genre : ''}</span>
          </div>
        </div>
      </div>
      {side.length > 0 && (
        <div className={styles.sideRow}>
          {side.map((a) => (
            <Link key={a.$id} href={href(a)} className={styles.sideCard}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {storyImage(a) && <img src={storyImage(a)} alt="" loading="lazy" />}
              <span>
                <small>{a.locationDistrict || a.genre}</small>
                <strong>{a.title}</strong>
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

/** Nine stations; picking one shows that area's latest stories. Every panel is in the HTML for crawlers. */
export function StationLine({ data, defaultStation }: { data: StationData; defaultStation?: string | null }) {
  const [selected, setSelected] = useState<string>('Darjeeling');
  const [touched, setTouched] = useState(false);

  // a signed-in reader's home district opens first, until they pick a station themselves
  useEffect(() => {
    const home = stationFor(defaultStation);
    if (home && !touched) setSelected(home.name);
  }, [defaultStation, touched]);

  return (
    <section className={styles.line} aria-label="News along the line">
      <div className={styles.sectionHead}>
        <h2>News along the line</h2>
        <p>Pick a station to see what is happening there</p>
      </div>

      <div className={styles.trackScroll}>
        <div className={styles.track}>
          <span className={styles.sleepers} aria-hidden="true" />
          <span className={styles.rails} aria-hidden="true" />
          {STATIONS.map((s) => {
            const on = selected === s.name;
            return (
              <div key={s.name} className={styles.stop}>
                <span className={`${styles.dot} ${on ? styles.dotOn : ''}`} aria-hidden="true" />
                <button
                  type="button"
                  className={`${styles.board} ${on ? styles.boardOn : ''}`}
                  aria-pressed={on}
                  onClick={(e) => { setTouched(true); setSelected(s.name); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                >
                  <span className={styles.boardNe}>{s.ne}</span>
                  <span className={styles.boardEn}>{s.name}</span>
                  <span className={styles.boardNote}>{s.note}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {STATIONS.map((s) => {
        const entry = data[s.name];
        const stories = entry?.stories || [];
        return (
          <div key={s.name} className={styles.platform} hidden={selected !== s.name}>
            {stories.length === 0 ? (
              <p className={styles.empty}>No stories from {s.name} yet. <Link href="/post">Write the first one.</Link></p>
            ) : (
              <>
                <div className={styles.platformGrid}>
                  {stories.map((a) => (
                    <Link key={a.id} href={'/article/' + a.slug} className={styles.platformCard}>
                      {a.image
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={a.image} alt="" loading="lazy" />
                        : (
                          <span className={styles.noImg} aria-hidden="true">
                            <span className={styles.noImgBrand}>Khabar Darjeeling</span>
                            <span className={styles.noImgNe}>{s.ne}</span>
                            {a.genre && <span className={styles.noImgTag}>{a.genre}</span>}
                          </span>
                        )}
                      <small>{boardDate(a.publishedAt)}</small>
                      <strong>{a.title}</strong>
                    </Link>
                  ))}
                </div>
                <Link href={regionPath(s.name)} className={styles.allLink}>
                  All {entry.total} {s.name} stories →
                </Link>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Newest stories as a railway departure board. */
export function DepartureBoard({ articles }: { articles: any[] }) {
  if (articles.length === 0) return null;
  return (
    <section className={styles.arrivals} aria-label="Latest arrivals">
      <div className={styles.arrivalsHead}>
        <h2>Latest arrivals</h2>
        <span aria-hidden="true">DATE · FROM · HEADLINE</span>
      </div>
      <ul>
        {articles.map((a) => (
          <li key={a.$id}>
            <Link href={href(a)}>
              <span className={styles.when}>{boardDate(a.publishedAt || a.$createdAt)}</span>
              <span className={styles.from}>{a.locationDistrict || '—'}</span>
              <span className={styles.what}>{a.title}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SleeperStripe() {
  return <div className={styles.stripe} aria-hidden="true" />;
}
