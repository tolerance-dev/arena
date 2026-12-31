/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // next dev refuses its dev scripts to other origins; a headless browser in a container reaches it this way.
  allowedDevOrigins: ['host.docker.internal'],
  // Uploads (videos for the exhibition, agent bundles) pass the rewrite below in dev; Next cuts a body at 10 MB. The
  // same cap as Caddy's, which sends /api past Next in prod.
  experimental: { proxyClientMaxBodySize: '24mb' },
  // The browser always talks to /api on the site's own origin; Next proxies
  // it to the Go API so the session cookie is first-party everywhere.
  // The New Year exhibition holds the front page; the arena's own front page, the ranking, is /coding.
  // Not permanent: browsers would remember it after the arena moves back.
  async redirects() {
    return [
      { source: '/leaderboard', destination: '/coding', permanent: false },
      { source: '/agents', destination: '/coding', permanent: false },
    ]
  },
  async rewrites() {
    const api = process.env.API_URL ?? 'http://127.0.0.1:8080'
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]
  },
}

export default nextConfig
