'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CATEGORIES, REGIONS, RECHECK_DAYS, type Category, type Region, type ServiceEntry } from '@/lib/serviceDesk';
import styles from './ServiceDesk.module.css';

type Area = 'all' | Region;
type Cat = 'all' | Category;

const telHref = (p: string) => 'tel:' + p.replace(/[^+\d]/g, '');
const mapHref = (q: string) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(q);
const fmtDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const daysSince = (iso: string) => Math.floor((Date.now() - Date.parse(iso + 'T00:00:00Z')) / 86400e3);
const inArea = (s: ServiceEntry, a: Area) => a === 'all' || (s.regions as string[]).includes('all') || (s.regions as string[]).includes(a);
const catLabel = (c: Category) => CATEGORIES.find((x) => x.id === c)!;
const areaText = (s: ServiceEntry) =>
  (s.regions as string[]).includes('all') ? 'All areas' : (s.regions as Region[]).map((r) => REGIONS.find((x) => x.id === r)?.label ?? r).join(', ');

function Card({ s }: { s: ServiceEntry }) {
  const c = catLabel(s.category);
  const stale = daysSince(s.checked) > RECHECK_DAYS;
  return (
    <li className={styles.card}>
      <p className={styles.cardCat} data-cat={s.category}>
        {c.label} <span lang="ne">{c.ne}</span>
      </p>
      <h3 className={styles.cardName}>{s.name}</h3>
      {s.nameNe && <p className={styles.cardNe} lang="ne">{s.nameNe}</p>}
      <p className={styles.cardSummary}>{s.summary}</p>
      {s.details && s.details.length > 0 && (
        <ul className={styles.details}>
          {s.details.map((d) => <li key={d}>{d}</li>)}
        </ul>
      )}
      {s.phones && s.phones.length > 0 && (
        <div className={styles.phones}>
          {s.phones.map((p) => (
            <a key={p.number} className={styles.call} href={telHref(p.number)}>
              <span aria-hidden="true">📞</span> {p.number}{p.label ? <small> · {p.label}</small> : null}
            </a>
          ))}
        </div>
      )}
      <dl className={styles.meta}>
        {s.address && (<><dt>Address</dt><dd>{s.address}{s.mapQuery && <> · <a href={mapHref(s.mapQuery)} target="_blank" rel="noopener noreferrer">Map</a></>}</dd></>)}
        {s.hours && (<><dt>Hours</dt><dd>{s.hours}</dd></>)}
        {s.email && (<><dt>Email</dt><dd><a href={'mailto:' + s.email}>{s.email}</a></dd></>)}
        {s.website && (<><dt>Website</dt><dd><a href={s.website} target="_blank" rel="noopener noreferrer">{s.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</a></dd></>)}
        <dt>Area</dt><dd>{areaText(s)}</dd>
      </dl>
      <p className={styles.source}>
        Source: <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer">{s.sourceLabel}</a> · Checked {fmtDate(s.checked)}
        {stale && <span className={styles.stale}> · Due for a re-check</span>}
      </p>
    </li>
  );
}

export default function ServiceDeskClient({ services, checked }: { services: ServiceEntry[]; checked: string }) {
  const [area, setArea] = useState<Area>('all');
  const [cat, setCat] = useState<Cat>('all');
  const [q, setQ] = useState('');

  const pins = useMemo(() => services.filter((s) => s.pin && inArea(s, area)), [services, area]);
  const inAreaList = useMemo(() => services.filter((s) => inArea(s, area)), [services, area]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return inAreaList.filter((s) => {
      if (cat !== 'all' && s.category !== cat) return false;
      if (!needle) return true;
      const hay = [s.name, s.nameNe, s.summary, ...(s.details ?? []), s.address, ...(s.phones ?? []).map((p) => p.number)].join(' ').toLowerCase();
      return hay.includes(needle);
    });
  }, [inAreaList, cat, q]);
  const count = (c: Cat) => (c === 'all' ? inAreaList.length : inAreaList.filter((s) => s.category === c).length);

  return (
    <main>
      <section className={styles.hero}>
        <div className={styles.heroInner}>
          <p className={styles.eyebrow}>Khabar Darjeeling · Public service</p>
          <h1 className={styles.h1}>Hills Service Desk <span lang="ne">पहाड सेवा डेस्क</span></h1>
          <p className={styles.lead}>
            Emergency numbers, hospitals, permits, schemes and government offices for Darjeeling, Kurseong, Kalimpong, Mirik, Siliguri and Sikkim.
            Every entry is checked against its official source, with the date.
          </p>
        </div>
      </section>

      <div className={styles.wrap}>
        {pins.length > 0 && (
          <section className={styles.sos} aria-label="Emergency numbers">
            <h2 className={styles.sosHead}>In an emergency <span lang="ne">आपतकालमा</span></h2>
            <div className={styles.sosGrid}>
              {pins.map((s) => (
                <a key={s.id} className={styles.sosBtn} href={telHref(s.phones![0].number)}>
                  <b className={s.phones![0].number.length > 6 ? styles.sosLong : undefined}>{s.phones![0].number}</b>
                  <span>{s.short ?? s.name}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        <div className={styles.areas} role="tablist" aria-label="Area">
          {([{ id: 'all', label: 'All areas' }, ...REGIONS] as { id: Area; label: string }[]).map((r) => (
            <button key={r.id} role="tab" aria-selected={area === r.id} className={area === r.id ? styles.on : ''} onClick={() => setArea(r.id)}>
              {r.label}
            </button>
          ))}
        </div>

        <div className={styles.toolbar}>
          <div className={styles.chips}>
            {([{ id: 'all', label: 'Everything', ne: 'सबै' }, ...CATEGORIES] as { id: Cat; label: string; ne: string }[]).map((c) => (
              <button key={c.id} className={cat === c.id ? styles.chipOn : ''} onClick={() => setCat(c.id)} disabled={count(c.id) === 0 && cat !== c.id}>
                {c.label} <span>{count(c.id)}</span>
              </button>
            ))}
          </div>
          <label className={styles.search}>
            <input type="search" aria-label="Search the service desk" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search: hospital, permit, 1098, Kalimpong…" />
          </label>
        </div>

        <p className={styles.count}>{shown.length} {shown.length === 1 ? 'entry' : 'entries'}</p>
        {shown.length === 0 ? (
          <p className={styles.empty}>Nothing matches yet. Try another area or search, or tell us what is missing.</p>
        ) : (
          <ul className={styles.list}>
            {shown.map((s) => <Card key={s.id} s={s} />)}
          </ul>
        )}

        <aside className={styles.note}>
          <h2>How we check</h2>
          <p>
            Every number, address and rule here was read from an official government page, linked on each entry, on the date shown.
            We do not add anything from memory, forums or booking sites. Entries are re-checked regularly; anything not checked for {RECHECK_DAYS} days is marked.
            Hospital OPD timings and more areas will be added as we confirm them. Last full check: {fmtDate(checked)}.
          </p>
          <p>
            <strong>Found a wrong or outdated detail?</strong> <Link href="/contact">Tell us</Link> and we will re-check it.
          </p>
        </aside>
      </div>
    </main>
  );
}
