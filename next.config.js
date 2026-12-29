/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    // Pictures are loaded straight from where they are stored (the Worker's CDN, YouTube) and are
    // not resized by Vercel: the Hobby plan stops serving new pictures after 5K resizes a month.
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'khabardarjeeling.in',
        pathname: '/api/image-proxy**',
      },
      {
        protocol: 'https',
        hostname: 'api.khabardarjeeling.in',
        pathname: '/v1/storage/**',
      },
      {
        protocol: 'https',
        hostname: 'api.khabardarjeeling.space',
        pathname: '/v1/storage/**',
      },
      {
        protocol: 'https',
        hostname: 'img.youtube.com',
        pathname: '/**',
      },
      {
        // Cloudflare migration, Week 2 (see cloudflare/README.md): article
        // images now served from the Worker's R2-backed CDN route.
        protocol: 'https',
        hostname: 'khabar-worker.limbunowan1234.workers.dev',
        pathname: '/cdn/**',
      },
    ],
  },
  // Browser calls to the Cloudflare Worker go through the site's own domain
  // (see lib/sameOriginApi.ts): from Airtel, Cloudflare is reached via Paris
  // and stalls, while Vercel -> Cloudflare is fast.
  async rewrites() {
    return [
      { source: '/cf-auth/:path*', destination: 'https://api.khabardarjeeling.in/:path*' },
      { source: '/cf-worker/:path*', destination: 'https://khabar-worker.limbunowan1234.workers.dev/:path*' },
    ];
  },
  // The public story lists the browser asks for on every visit are answered by Vercel's edge for a
  // minute. Only those exact query shapes, never a signed-in request, and never /cf-auth.
  async headers() {
    const publicFeed = (key, value) => ({
      source: '/cf-worker/articles',
      has: [{ type: 'query', key, value }],
      missing: [{ type: 'header', key: 'authorization' }],
      headers: [
        { key: 'x-vercel-enable-rewrite-caching', value: '1' },
        { key: 'Vercel-CDN-Cache-Control', value: 'max-age=60, stale-while-revalidate=300' },
      ],
    });
    return [publicFeed('fields', '(card|min)'), publicFeed('kind', 'flash')];
  },
  // People type /app when looking for the app store at /apps; send them there
  // instead of a 404.
  async redirects() {
    return [
      { source: '/patro', destination: '/calendar', permanent: true },
      { source: '/patro/:ym', destination: '/calendar/:ym', permanent: true },
      { source: '/app', destination: '/apps', permanent: true },
      { source: '/app/:slug', destination: '/apps/:slug', permanent: true },
      // The road status page became Ghumti (owner, 2026-12-07).
      { source: '/road-status', destination: '/pulse', permanent: true },
      // Ghumti was renamed Pulse (owner, 2026-12-29). Only the web pages
      // moved: the Worker's /ghumti API paths stay for the Android app.
      { source: '/ghumti', destination: '/pulse', permanent: true },
      { source: '/ghumti/:path*', destination: '/pulse/:path*', permanent: true },
      // Ashylum was renamed Outwit (owner, 2026-12-15); old room links keep working.
      { source: '/play/ashylum', destination: '/play/outwit', permanent: true },
    ];
  },
};
module.exports = nextConfig;
