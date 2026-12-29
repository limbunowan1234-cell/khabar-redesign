import type { Metadata } from 'next';
import Link from 'next/link';
import s from '../Pulse.module.css';
import PulseChat from '../PulseChat';

export const metadata: Metadata = {
  title: 'Chat with Pulse AI · Hill road buddy',
  description: 'Ask Pulse AI about roads in Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim, in English or Nepali.',
  alternates: { canonical: 'https://khabardarjeeling.in/pulse/chat' },
};

export default function PulseChatPage() {
  return (
    <div className={s.page}>
      <main className={s.main} style={{ maxWidth: 760, paddingTop: 14, paddingBottom: 14 }}>
        <div className={s.row} style={{ justifyContent: 'space-between', marginBottom: 10 }}>
          <Link href="/pulse" className={s.ghost} style={{ textDecoration: 'none' }}>&larr; Pulse map</Link>
          <Link href="/pulse/report" className={s.reportBtnSmall}>🚧 Report road</Link>
        </div>
        <PulseChat full />
      </main>
    </div>
  );
}
