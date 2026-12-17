import Link from 'next/link';
import s from '@/app/sports/Sports.module.css';
import { fmtNewsDate, type NewsItem } from '@/lib/sports';

// Newsroom stories inside the sports pages.
export default function NewsGrid({ items }: { items: NewsItem[] }) {
  return (
    <div className={s.news}>
      {items.map((n, i) => (
        <Link key={n.id} href={n.href} className={`${s.newsCard} ${i === 0 && items.length > 2 ? s.newsLead : ''}`}>
          {n.image ? <img src={n.image} alt="" loading="lazy" /> : <span className={s.newsNoImg}>⚽</span>}
          <span className={s.newsBody}>
            <b>{n.title}</b>
            {n.deck && <span className={s.newsDeck}>{n.deck}</span>}
            <span className={s.meta}>{fmtNewsDate(n.publishedAt)}</span>
          </span>
        </Link>
      ))}
    </div>
  );
}
