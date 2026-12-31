import type { Metadata, Viewport } from 'next';
import AuthProvider from '@/components/AuthProvider';
import ThirdPartyScripts from '@/components/ThirdPartyScripts';
import { sameOriginApiScript } from '@/lib/sameOriginApi';
import './tokens.css';
import NewYearGreeting from '@/components/NewYearGreeting';
import { Noto_Serif, Noto_Serif_Devanagari, Inter, Noto_Sans_Devanagari, Zilla_Slab, IBM_Plex_Mono } from 'next/font/google';

const notoSerif = Noto_Serif({ subsets: ['latin'], variable: '--font-noto-serif', display: 'swap' });
const notoSerifDev = Noto_Serif_Devanagari({ subsets: ['devanagari'], weight: ['400', '600', '700'], variable: '--font-noto-serif-dev', display: 'swap' });
const inter = Inter({ subsets: ['latin'], variable: '--font-inter', display: 'swap' });
const zillaSlab = Zilla_Slab({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-slab', display: 'swap' });
const plexMono = IBM_Plex_Mono({ subsets: ['latin'], weight: ['500', '600'], variable: '--font-mono', display: 'swap' });
const notoSansDev = Noto_Sans_Devanagari({ subsets: ['devanagari'], weight: ['400', '500', '700'], variable: '--font-noto-sans-dev', display: 'swap' });

const SITE = 'https://khabardarjeeling.in';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: 'Khabar Darjeeling - The Digital Home of Darjeeling',
    template: '%s | Khabar Darjeeling',
  },
  description: 'Latest news from Darjeeling, Kalimpong, Kurseong and the Gorkha community - politics, sports, culture, tea gardens, tourism and more.',
  applicationName: 'Khabar Darjeeling',
  openGraph: {
    type: 'website',
    siteName: 'Khabar Darjeeling',
    title: 'Khabar Darjeeling - The Digital Home of Darjeeling',
    description: 'Latest news from Darjeeling and the Gorkha community.',
    url: SITE,
    images: [{ url: '/assets/logo.png', width: 1200, height: 630, alt: 'Khabar Darjeeling' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Khabar Darjeeling - The Digital Home of Darjeeling',
    description: 'Latest news from Darjeeling and the Gorkha community.',
    images: ['/assets/logo.png'],
  },
  icons: { icon: '/assets/logo.png', apple: '/assets/logo.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={notoSerif.variable + " " + notoSerifDev.variable + " " + inter.variable + " " + notoSansDev.variable + " " + zillaSlab.variable + " " + plexMono.variable}>

      <head>
        {/* Must run before any React code fetches -- see lib/sameOriginApi.ts */}
        <script dangerouslySetInnerHTML={{ __html: sameOriginApiScript }} />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  if (/KhabarDarjeelingApp/.test(navigator.userAgent)) {
                    var meta = document.querySelector('meta[name="viewport"]');
                    if (!meta) {
                      meta = document.createElement('meta');
                      meta.name = 'viewport';
                      document.head.appendChild(meta);
                    }
                    meta.setAttribute('content', 'width=device-width,initial-scale=1.0,maximum-scale=1.0,user-scalable=no');
                    var style = document.createElement('style');
                    style.innerHTML = 'html,body{width:100vw!important;max-width:100vw!important;overflow-x:hidden!important}';
                    document.head.appendChild(style);
                  }
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>

      <body style={{ margin: 0, fontFamily: 'system-ui, -apple-system, sans-serif' }}>
        <ThirdPartyScripts />
        <AuthProvider>{children}</AuthProvider>
        <NewYearGreeting />
      </body>
    </html>
  );
}
