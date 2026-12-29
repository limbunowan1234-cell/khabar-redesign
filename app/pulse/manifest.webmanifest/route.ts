// Pulse's own web app manifest, separate from the main site's, so Pulse
// installs (and wraps into its own APK with Bubblewrap / PWABuilder) as a
// standalone app named "Pulse" that opens straight to /pulse.

export const dynamic = 'force-static';

export function GET() {
  const manifest = {
    id: '/pulse',
    name: 'Pulse: Har ghumti ko khabar',
    short_name: 'Pulse',
    description: 'Live traffic map, junction updates from people on the road, verified closures and Pulse AI for Darjeeling, Kurseong, Mirik, Kalimpong, Siliguri and Sikkim.',
    start_url: '/pulse?source=app',
    scope: '/pulse',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#eef7ea',
    theme_color: '#174a2c',
    categories: ['travel', 'navigation', 'news'],
    icons: [
      { src: '/pulse/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pulse/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pulse/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Report a road problem', short_name: 'Report', url: '/pulse/report', icons: [{ src: '/pulse/icon-192.png', sizes: '192x192' }] },
      { name: 'Chat with Pulse AI', short_name: 'Pulse AI', url: '/pulse/chat', icons: [{ src: '/pulse/icon-192.png', sizes: '192x192' }] },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { 'content-type': 'application/manifest+json', 'cache-control': 'public, max-age=3600' },
  });
}
