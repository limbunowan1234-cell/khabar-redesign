import type { Metadata, Viewport } from 'next';

// Points browsers at Pulse's own manifest so /pulse installs as its own
// app ("Pulse"), not as the main Khabar Darjeeling site.
export const metadata: Metadata = {
  manifest: '/pulse/manifest.webmanifest',
  applicationName: 'Pulse',
  appleWebApp: { capable: true, title: 'Pulse', statusBarStyle: 'black-translucent' },
  icons: { icon: '/pulse/icon-192.png', apple: '/pulse/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  themeColor: '#174a2c',
};

export default function PulseLayout({ children }: { children: React.ReactNode }) {
  return children;
}
