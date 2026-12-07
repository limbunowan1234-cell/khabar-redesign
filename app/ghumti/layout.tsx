import type { Metadata, Viewport } from 'next';

// Points browsers at Ghumti's own manifest so /ghumti installs as its own
// app ("Ghumti"), not as the main Khabar Darjeeling site.
export const metadata: Metadata = {
  manifest: '/ghumti/manifest.webmanifest',
  applicationName: 'Ghumti',
  appleWebApp: { capable: true, title: 'Ghumti', statusBarStyle: 'black-translucent' },
  icons: { icon: '/ghumti/icon-192.png', apple: '/ghumti/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  themeColor: '#173a9a',
};

export default function GhumtiLayout({ children }: { children: React.ReactNode }) {
  return children;
}
