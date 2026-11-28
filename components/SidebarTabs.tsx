'use client';
import { useState, ReactNode } from 'react';
import Link from 'next/link';
import side from './LineSidebar.module.css';

const TABS = ['Top 10', 'Breaking', 'Trending'];

export default function SidebarTabs({ articles, topTen, breaking }: {
  articles: any[];
  isDarkMode?: boolean; // colours follow [data-theme] through the shared tokens
  topTen: ReactNode;
  breaking: ReactNode;
}) {
  const [tab, setTab] = useState('Top 10');
  const trending = [...articles].sort((a: any, b: any) => (b.views || 0) - (a.views || 0)).slice(0, 5);

  return (
    <div className={side.panel}>
      <div className={side.tabs} role="group" aria-label="Story lists">
        {TABS.map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} className={`${side.tab} ${tab === t ? side.tabOn : ''}`} onClick={() => setTab(t)}>{t}</button>
        ))}
      </div>
      <div className={side.body}>
        {tab === 'Breaking' && breaking}
        {tab === 'Top 10' && topTen}
        {tab === 'Trending' && (
          <ol className={side.stops}>
            {trending.map((a: any, i: number) => (
              <li key={a.$id}>
                <Link href={'/article/' + (a.slug || a.$id)}>
                  <span className={`${side.num} ${i < 3 ? side.numTop : ''}`}>{i + 1}</span>
                  <span>
                    <span className={side.title}>{a.title}</span>
                    <span className={side.meta}>{a.views || 0} views</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
