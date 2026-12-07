import type { Metadata } from 'next';
import Link from 'next/link';
import s from '../Ghumti.module.css';
import GhumtiChat from '../GhumtiChat';

export const metadata: Metadata = {
  title: 'Chat with Ghumti AI · Hill road buddy',
  description: 'Ask Ghumti AI about roads in Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim, in English or Nepali.',
  alternates: { canonical: 'https://khabardarjeeling.in/ghumti/chat' },
};

export default function GhumtiChatPage() {
  return (
    <div className={s.page}>
      <main className={s.main} style={{ maxWidth: 760, paddingTop: 14, paddingBottom: 14 }}>
        <div className={s.row} style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <Link href="/ghumti" className={s.ghost} style={{ textDecoration: 'none' }}>&larr; Ghumti map</Link>
          <Link href="/ghumti/report" className={s.reportBtnSmall}>🚧 Report road</Link>
        </div>
        <GhumtiChat full />
      </main>
    </div>
  );
}
