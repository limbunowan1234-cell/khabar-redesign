'use client';
import Link from 'next/link';
import { useState, useRef, useEffect } from 'react';
import { STATIONS, regionPath } from '@/lib/stations';
import styles from './GenreNav.module.css';

const NAV_GENRES = ['All', 'Voice of People', 'Politics', 'Tourism', 'Poetry', 'Editorial', 'Business'];
function slugify(name: string): string { return name.toLowerCase().replace(/\s+/g, '-'); }
const MORE_GENRES = ['Culture', 'Health', 'Education', 'Technology', 'Sports'];

// The home page's section rail, styled as platform signs on a track.
export default function GenreNav({ selectedGenre, selectedDistrict }: {
  selectedGenre: string;
  onSelectGenre: (g: string) => void;
  selectedDistrict: string;
  onSelectDistrict: (d: string) => void;
  isDarkMode?: boolean; // colours follow [data-theme] through the shared tokens
}) {
  const [open, setOpen] = useState<'more' | 'regions' | null>(null);
  const root = useRef<HTMLElement>(null);

  useEffect(() => {
    const outside = (e: MouseEvent) => { if (root.current && !root.current.contains(e.target as Node)) setOpen(null); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', outside); document.removeEventListener('keydown', esc); };
  }, []);

  const moreActive = MORE_GENRES.includes(selectedGenre);
  const regionActive = selectedDistrict !== 'All Regions' && STATIONS.some((s) => s.name === selectedDistrict);

  return (
    <nav ref={root} className={styles.rail} aria-label="Sections and regions">
      <div className={styles.inner}>
        <div className={styles.scroll}>
          {NAV_GENRES.map((g) => {
            const on = selectedGenre === g;
            return (
              <Link key={g} href={g === 'All' ? '/' : '/genre/' + slugify(g)} className={`${styles.sign} ${on ? styles.on : ''}`} aria-current={on ? 'page' : undefined}>
                {g === 'All' ? 'Home' : g}
              </Link>
            );
          })}
          <Link href="/sports" className={styles.sign}>⚽ Sports</Link>
        </div>

        <div className={styles.menu}>
          <button type="button" className={`${styles.sign} ${styles.toggle} ${moreActive ? styles.on : ''}`} aria-expanded={open === 'more'} onClick={() => setOpen(open === 'more' ? null : 'more')}>
            {moreActive ? selectedGenre : 'More'}<span className={`${styles.caret} ${open === 'more' ? styles.up : ''}`} aria-hidden="true">▼</span>
          </button>
          {open === 'more' && (
            <div className={`${styles.drop} ${styles.dropLeft}`}>
              {MORE_GENRES.map((g) => (
                <Link key={g} href={'/genre/' + slugify(g)} className={selectedGenre === g ? styles.dropOn : ''} onClick={() => setOpen(null)}>{g}</Link>
              ))}
            </div>
          )}
        </div>

        <div className={`${styles.menu} ${styles.regions}`}>
          <button type="button" className={`${styles.sign} ${styles.toggle} ${styles.regionBtn} ${regionActive ? styles.on : ''}`} aria-expanded={open === 'regions'} onClick={() => setOpen(open === 'regions' ? null : 'regions')}>
            {regionActive ? selectedDistrict : 'Stations'}<span className={`${styles.caret} ${open === 'regions' ? styles.up : ''}`} aria-hidden="true">▼</span>
          </button>
          {open === 'regions' && (
            <div className={styles.drop}>
              <Link href="/" onClick={() => setOpen(null)}>All regions</Link>
              {STATIONS.map((s) => (
                <Link key={s.name} href={regionPath(s.name)} className={selectedDistrict === s.name ? styles.dropOn : ''} onClick={() => setOpen(null)}>
                  <span>{s.name}</span><small>{s.ne}</small>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className={styles.track} aria-hidden="true" />
    </nav>
  );
}
