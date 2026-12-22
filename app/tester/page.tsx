import { PLAY_URL, TESTER_GROUP_URL, TESTER_OPTIN_URL } from '@/lib/appLink';

export const metadata = {
  title: 'Become an app tester',
  description: 'Help put the Khabar Darjeeling Android app on Google Play. Join the tester group, sign in, do one small task a day for 7 days and get the gold Tester badge and a thank-you gift.',
  alternates: { canonical: 'https://khabardarjeeling.in/tester' },
};

const SHARE_TEXT =
  'Help put the Khabar Darjeeling app on Google Play! Become a tester in 2 minutes (free), do one small task a day for 7 days and get a Tester badge and a thank-you gift: https://khabardarjeeling.in/tester\n' +
  'खबर दार्जिलिङको एप परीक्षण गर्नुहोस्: ७ दिन, ७ सजिलो काम, अन्त्यमा उपहार!';

const TASKS = [
  ['♥', 'Like one story', 'एउटा खबर लाइक गर्नुहोस्'],
  ['📖', 'Read a story to the end', 'एउटा खबर अन्त्यसम्म पढ्नुहोस्'],
  ['🔖', 'Save a story for later', 'एउटा खबर सेभ गर्नुहोस्'],
  ['🚉', 'Visit a station', 'एउटा स्टेसन हेर्नुहोस्'],
  ['⚡', 'Swipe through 5 Flash posts', '५ वटा फ्ल्यास हेर्नुहोस्'],
  ['↗', 'Share a story with a friend', 'साथीलाई एउटा खबर सेयर गर्नुहोस्'],
  ['💬', 'Leave a comment', 'एउटा कमेन्ट लेख्नुहोस्'],
];

const navy = '#123a73';
const gold = '#f2c014';
const coal = '#14161a';

const step = { background: '#fff', border: '2px solid ' + coal, borderRadius: '8px', padding: '16px 18px', marginBottom: '12px' } as const;
const num = { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '28px', height: '28px', borderRadius: '50%', background: gold, color: coal, fontWeight: 800, marginRight: '10px' } as const;
const btn = { display: 'inline-block', marginTop: '10px', padding: '10px 18px', borderRadius: '6px', background: navy, color: '#fff', fontWeight: 800, textDecoration: 'none' } as const;

export default function TesterPage() {
  return (
    <div style={{ minHeight: '100vh', background: '#f7f5f0', padding: '32px 16px 100px' }}>
      <div style={{ maxWidth: '720px', margin: '0 auto', color: '#222', lineHeight: 1.6 }}>
        <a href="/" style={{ color: '#c41e3a', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}>← Back to Home</a>

        <div style={{ marginTop: '18px' }} />
        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', background: gold, border: '3px solid ' + coal, borderRadius: '6px', padding: '4px 16px', lineHeight: 1.15 }}>
          <span style={{ fontWeight: 700, fontSize: '15px', color: coal }}>परीक्षक चाहियो</span>
          <span style={{ fontWeight: 800, fontSize: '13px', letterSpacing: '0.06em', textTransform: 'uppercase', color: coal }}>Wanted: app testers</span>
        </div>

        <h1 style={{ fontSize: '32px', fontWeight: 800, color: navy, margin: '14px 0 8px', lineHeight: 1.15 }}>Help put Khabar Darjeeling on Google Play</h1>
        <p style={{ fontSize: '17px', margin: '0 0 6px' }}>
          Our Android app is almost ready. Before Google lets everyone download it, the app has to be tested by real readers for
          14 days in a row. It is free, takes about two minutes, and you get the app first.
        </p>
        <p lang="ne" style={{ fontSize: '16px', color: '#555', margin: '0 0 22px' }}>
          हाम्रो एप Google Play मा ल्याउन सहयोग गर्नुहोस्। तलका तीन सजिलो चरण पूरा गर्नुहोस् र एप १४ दिन राख्नुहोस्।
        </p>


        <section aria-labelledby="challenge" style={{ background: navy, color: '#fff', border: '3px solid ' + gold, borderRadius: '10px', padding: '18px 20px', margin: '0 0 24px' }}>
          <span style={{ display: 'inline-block', background: gold, color: coal, borderRadius: '4px', padding: '2px 8px', fontSize: '12px', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            🎁 New · 7-day tester challenge
          </span>
          <h2 id="challenge" style={{ fontSize: '24px', fontWeight: 800, color: '#fff', margin: '10px 0 6px', lineHeight: 1.2 }}>
            7 days, 7 small tasks, a gift at the end
          </h2>
          <p style={{ margin: '0 0 4px' }}>
            Update the app from Google Play and <b style={{ color: gold }}>sign in</b> (Profile tab). A card on the home screen shows
            one small task a day. It takes about a minute, and a reminder comes at 7 pm.
          </p>
          <p lang="ne" style={{ margin: '0 0 12px', color: 'rgba(255,255,255,.85)' }}>
            एप अपडेट गर्नुहोस्, साइन इन गर्नुहोस् र दिनमा एउटा सजिलो काम गर्नुहोस्। ७ वटै पूरा गर्नेलाई उपहार!
          </p>
          <ol style={{ listStyle: 'none', padding: 0, margin: '0 0 12px', display: 'grid', gap: '6px' }}>
            {TASKS.map(([icon, en, ne], i) => (
              <li key={en} style={{ display: 'flex', alignItems: 'center', gap: '10px', background: '#0d1b33', borderRadius: '6px', padding: '8px 12px' }}>
                <span style={{ ...num, marginRight: 0, flexShrink: 0, width: '26px', height: '26px', fontSize: '13px' }}>{i + 1}</span>
                <span aria-hidden="true" style={{ width: '22px', textAlign: 'center' }}>{icon}</span>
                <span><b>{en}</b> <span lang="ne" style={{ color: 'rgba(255,255,255,.75)', fontSize: '14px' }}>· {ne}</span></span>
              </li>
            ))}
          </ol>
          <p style={{ margin: '0 0 4px' }}>
            <b style={{ color: gold }}>Your reward:</b> finish all 7 and you get the gold <b>Khabar Darjeeling Tester</b> badge on
            your profile, plus a thank-you gift from us. We contact you through your account email.
          </p>
          <p style={{ margin: 0, fontSize: '13px', color: 'rgba(255,255,255,.75)' }}>
            One task a day, in order. Missed a day? No problem, just carry on the next day. The gift is a thank-you for testing; it
            does not depend on any rating or review.
          </p>
        </section>

        <div style={step}>
          <div><span style={num}>1</span><strong>Join the tester group</strong></div>
          <p style={{ margin: '8px 0 0' }}>Open the Khabar Darjeeling tester group and tap <b>Join group</b>. Use the Google account that is on your Android phone.</p>
          <a href={TESTER_GROUP_URL} target="_blank" rel="noopener noreferrer" style={btn}>Join group</a>
        </div>

        <div style={step}>
          <div><span style={num}>2</span><strong>Opt in on Google Play</strong></div>
          <p style={{ margin: '8px 0 0' }}>Open the testing page and tap <b>Become a tester</b>. If it says you are not eligible, wait a minute after joining the group and try again.</p>
          <a href={TESTER_OPTIN_URL} target="_blank" rel="noopener noreferrer" style={btn}>Become a tester</a>
        </div>

        <div style={step}>
          <div><span style={num}>3</span><strong>Install, sign in and keep the app for 14 days</strong></div>
          <p style={{ margin: '8px 0 0' }}>Install Khabar Darjeeling from Google Play and sign in to start the 7-day challenge. Please keep it installed for at least 14 days and open it every day.</p>
          <a href={PLAY_URL} target="_blank" rel="noopener noreferrer" style={{ ...btn, background: '#b3261e' }}>Install from Google Play</a>
        </div>

        <h2 style={{ fontSize: '20px', fontWeight: 800, color: navy, margin: '28px 0 8px' }}>Tell us what you think</h2>
        <p style={{ margin: 0 }}>
          Found a problem or have an idea? Open the app's page on Google Play and use <b>Send private feedback to developer</b>,
          or email <a href="mailto:contact@khabardarjeeling.in" style={{ color: '#c41e3a' }}>contact@khabardarjeeling.in</a>.
        </p>

        <h2 style={{ fontSize: '20px', fontWeight: 800, color: navy, margin: '28px 0 8px' }}>Bring a friend</h2>
        <p style={{ margin: '0 0 10px' }}>Every tester counts. Share this page with family and friends who use Android.</p>
        <a
          href={'https://wa.me/?text=' + encodeURIComponent(SHARE_TEXT)}
          target="_blank"
          rel="noopener noreferrer"
          style={{ ...btn, marginTop: 0, background: '#25d366' }}
        >
          Share on WhatsApp
        </a>

        <p style={{ marginTop: '28px', fontSize: '13px', color: '#777' }}>
          Testing needs an Android phone with Google Play. You can leave the test at any time from the same testing page.
        </p>
      </div>
    </div>
  );
}
