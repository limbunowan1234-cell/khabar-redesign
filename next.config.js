/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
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
  // People type /app when looking for the app store at /apps; send them there
  // instead of a 404.
  async redirects() {
    return [
      { source: '/patro', destination: '/calendar', permanent: true },
      { source: '/patro/:ym', destination: '/calendar/:ym', permanent: true },
      { source: '/app', destination: '/apps', permanent: true },
      { source: '/app/:slug', destination: '/apps/:slug', permanent: true },
      // The road status page became Ghumti (owner, 2026-12-07).
      { source: '/road-status', destination: '/ghumti', permanent: true },
    ];
  },
};
module.exports = nextConfig;
