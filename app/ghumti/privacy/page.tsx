import type { Metadata } from 'next';
import Link from 'next/link';
import s from '../Ghumti.module.css';

export const metadata: Metadata = {
  title: 'Ghumti privacy policy',
  description: 'How the Ghumti app and khabardarjeeling.in/ghumti handle road reports, location, photos and Ghumti AI chats.',
  alternates: { canonical: 'https://khabardarjeeling.in/ghumti/privacy' },
};

const H = ({ children }: { children: React.ReactNode }) => <h2 style={{ fontSize: 18, fontWeight: 900, color: '#10286e', margin: '24px 0 8px' }}>{children}</h2>;
const P = ({ children }: { children: React.ReactNode }) => <p style={{ fontSize: 15, lineHeight: 1.65, color: '#33415f', margin: '0 0 10px' }}>{children}</p>;

export default function GhumtiPrivacyPage() {
  return (
    <div className={s.page}>
      <main className={s.main} style={{ maxWidth: 760 }}>
        <Link href="/ghumti" className={s.ghost} style={{ textDecoration: 'none' }}>&larr; Ghumti</Link>
        <div className={s.card} style={{ marginTop: 14 }}>
          <h1 style={{ fontSize: 26, fontWeight: 900, color: '#10286e', margin: '0 0 4px' }}>Ghumti privacy policy</h1>
          <P>Last updated: 31 December 2026</P>
          <P>Ghumti (&quot;Har ghumti ko khabar&quot;) is a road-status service run by Khabar Darjeeling (khabardarjeeling.in). This policy covers the Ghumti Android app and the Ghumti pages at khabardarjeeling.in/ghumti. Questions: <a href="mailto:contact@khabardarjeeling.in">contact@khabardarjeeling.in</a>.</P>

          <H>What you choose to send us</H>
          <P><b>Road reports.</b> When you post a report we store the area, the type of problem, the road or place, your description, and, only if you add them, a map pin, a photo and a name. Reports are public: they are shown on the Ghumti app and on khabardarjeeling.in as unverified reader reports for 48 hours, and Ghumti AI uses them to write road bulletins. Please don&apos;t include personal details, people&apos;s faces or vehicle number plates.</P>
          <P><b>Location.</b> The app asks for your location only when you tap &quot;Use my location&quot; to pin a report. The position is used to place that pin and is sent only as part of the report you post. We never track your location in the background.</P>
          <P><b>Photos.</b> If you take or choose a photo for a report, it is uploaded with the report and shown publicly with it. The app does not read your other photos.</P>
          <P><b>Ghumti AI chats.</b> Your messages are sent to our server to get Ghumti AI&apos;s reply, which is produced by Cloudflare Workers AI. We do not save your chats on our server; the conversation is kept only on your device (the app, or your browser tab) until you start a new chat or uninstall the app. To learn what travellers need, our server sorts each message by keywords into a broad area (such as Kurseong or Sikkim) and topic (such as landslide or weather) and adds one to a daily count. The count holds no message text and nothing that identifies you, and is deleted after 180 days.</P>

          <H>What is collected automatically</H>
          <P>To stop spam and abuse, our server keeps a one-way hashed form of your IP address with each report and in daily counters that limit how many reports and messages can be sent. The app also creates a random install ID (not linked to your name, phone number or account) for the same daily limit. Daily counters are deleted after about three days. We do not use advertising IDs, and the app shows no ads.</P>

          <H>How we use it, and who sees it</H>
          <P>We use reports to show road conditions to the public, to write Ghumti AI bulletins, and for our newsroom to follow up on road news. We don&apos;t sell data. Our service providers are Cloudflare (hosting, database, storage, AI and spam protection) and OpenStreetMap (map tiles, which your device loads directly).</P>

          <H>Keeping and removing data</H>
          <P>Reports stop showing publicly after 48 hours. Reports flagged by several readers are hidden automatically, and our team can hide any report. To ask us to remove a report or photo you posted, email <a href="mailto:contact@khabardarjeeling.in">contact@khabardarjeeling.in</a> with the road, area and time of the report.</P>

          <H>Children</H>
          <P>Ghumti is a travel-information service for a general audience and is not directed at children under 13.</P>

          <H>Changes</H>
          <P>If we change this policy we will update this page and the date above.</P>
        </div>
      </main>
    </div>
  );
}
