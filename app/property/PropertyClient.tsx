'use client';

import { useMemo, useState, useSyncExternalStore } from 'react';
import { PROPERTY_TYPES, type Property } from '@/lib/property';
import styles from './Property.module.css';

const DAY = 86400e3;
const STALE_DAYS = 30;
const BUDGETS = [
  { max: 50e5, label: 'Up to ₹50 lakh' },
  { max: 1e7, label: 'Up to ₹1 crore' },
  { max: 3e7, label: 'Up to ₹3 crore' },
  { max: 10e7, label: 'Up to ₹10 crore' },
];

const typeLabel = (id: string) => PROPERTY_TYPES.find((t) => t.id === id)?.label ?? id;
const fmtDate = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const trim = (n: number) => String(Number(n.toFixed(2)));
const fmtPrice = (n?: number) => (!n ? 'Price on request' : n >= 1e7 ? `₹${trim(n / 1e7)} crore` : `₹${trim(n / 1e5)} lakh`);
const fmtPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');

// The page is built ahead of time, so today's date is only known in the browser (0 on the server).
const noSubscribe = () => () => {};
const today = () => Math.floor(Date.now() / DAY) * DAY;

function Photo({ p }: { p: Property }) {
  const [failed, setFailed] = useState(false);
  if (!p.photoUrl || failed) return <div className={styles.photo}><span className={styles.noPhoto}>No building photo yet</span></div>;
  return (
    <figure className={styles.photo}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={p.photoUrl} alt={`Advert photo: ${p.title}`} loading="lazy" decoding="async" onError={() => setFailed(true)} />
      <figcaption>Photo: {p.sourceName}</figcaption>
    </figure>
  );
}

function Card({ p, checked, now }: { p: Property; checked: string; now: number }) {
  const stale = now - Date.parse(checked) > STALE_DAYS * DAY;
  return (
    <li className={styles.card}>
      <Photo p={p} />
      <div className={styles.body}>
        <p className={styles.place}>{p.area} · {typeLabel(p.type)}</p>
        <h2>{p.title}</h2>
        <p className={styles.price}>{fmtPrice(p.priceInr)}</p>
        <p>{p.details}</p>
        <p className={styles.meta}>
          {p.seller && <>Listed by {p.seller}<br /></>}
          {p.postedOn ? `Advertised ${fmtDate(p.postedOn)}` : 'Advert date not shown'}<br />
          <span className={stale ? styles.stale : undefined}>Advert last seen online {fmtDate(checked)}{stale && ' · may be sold'}</span>
        </p>
        <div className={styles.actions}>
          {p.phone && <a className={`${styles.btn} ${styles.primary}`} href={`tel:${p.phone}`}>Call {fmtPhone(p.phone)}</a>}
          {p.phone && <a className={styles.btn} href={`https://wa.me/${p.phone.slice(1)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          <a className={styles.btn} href={p.sourceUrl} target="_blank" rel="noopener noreferrer nofollow">View advert</a>
        </div>
      </div>
    </li>
  );
}

export default function PropertyClient({ listings, checked }: { listings: Property[]; checked: string }) {
  const [query, setQuery] = useState('');
  const [area, setArea] = useState('');
  const [type, setType] = useState('');
  const [budget, setBudget] = useState(0);
  const [sort, setSort] = useState('newest');
  const now = useSyncExternalStore(noSubscribe, today, () => 0);

  const areas = useMemo(() => [...new Set(listings.map((l) => l.area))].sort(), [listings]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out = listings.filter((l) =>
      (!area || l.area === area) &&
      (!type || l.type === type) &&
      (!budget || (!!l.priceInr && l.priceInr <= budget)) &&
      (!q || [l.title, l.area, l.details, l.seller, typeLabel(l.type)].join(' ').toLowerCase().includes(q)));
    if (sort === 'price') return out.sort((a, b) => (a.priceInr ?? Number.MAX_VALUE) - (b.priceInr ?? Number.MAX_VALUE));
    // Adverts that show no date go last
    return out.sort((a, b) => (b.postedOn ?? '').localeCompare(a.postedOn ?? ''));
  }, [listings, query, area, type, budget, sort]);

  return (
    <>
      <div className={styles.filters} role="search" aria-label="Filter buildings">
        <label>Search <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></label>
        <label>Area
          <select value={area} onChange={(e) => setArea(e.target.value)}>
            <option value="">All areas</option>
            {areas.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
        <label>Type
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All types</option>
            {PROPERTY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <label>Budget
          <select value={budget} onChange={(e) => setBudget(Number(e.target.value))}>
            <option value={0}>Any price</option>
            {BUDGETS.map((b) => <option key={b.max} value={b.max}>{b.label}</option>)}
          </select>
        </label>
        <label>Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="newest">Newest</option>
            <option value="price">Lowest price</option>
          </select>
        </label>
      </div>
      <p className={styles.count} role="status">
        {shown.length === 0 ? 'No buildings match these filters.' : `${shown.length} building${shown.length === 1 ? '' : 's'} for sale`}
      </p>
      <ul className={styles.grid}>
        {shown.map((p) => <Card key={p.id} p={p} checked={p.checked ?? checked} now={now} />)}
      </ul>
    </>
  );
}
