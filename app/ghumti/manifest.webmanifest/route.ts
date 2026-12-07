// Ghumti's own web app manifest, separate from the main site's, so Ghumti
// installs (and wraps into its own APK with Bubblewrap / PWABuilder) as a
// standalone app named "Ghumti" that opens straight to /ghumti.

export const dynamic = 'force-static';

export function GET() {
  const manifest = {
    id: '/ghumti',
    name: 'Ghumti: Har ghumti ko khabar',
    short_name: 'Ghumti',
    description: 'Ground-level Hill Updates from Many Travellers, Instantly. Live road status, reader reports and Ghumti AI bulletins for Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim.',
    start_url: '/ghumti?source=app',
    scope: '/ghumti',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f4f1ea',
    theme_color: '#173a9a',
    categories: ['travel', 'navigation', 'news'],
    icons: [
      { src: '/ghumti/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/ghumti/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/ghumti/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Report a road problem', short_name: 'Report', url: '/ghumti/report', icons: [{ src: '/ghumti/icon-192.png', sizes: '192x192' }] },
      { name: 'Chat with Ghumti AI', short_name: 'Ghumti AI', url: '/ghumti/chat', icons: [{ src: '/ghumti/icon-192.png', sizes: '192x192' }] },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' },
  });
}
