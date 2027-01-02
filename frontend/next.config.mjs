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
  // The front page is the New Year exhibition while the arena's ranking is hidden (app/(site)/_ranking). Not permanent:
  // browsers would remember it. /v2 and /v3 are the old addresses of the exhibition's other designs.
  async redirects() {
    return [
      { source: '/', destination: '/new_year_2027', permanent: false },
      { source: '/v2', destination: '/new_year_2027/astra', permanent: false },
      { source: '/v3', destination: '/new_year_2027/fable', permanent: false },
    ]
  },
  async rewrites() {
    const api = process.env.API_URL ?? 'http://127.0.0.1:8080'
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]
  },
}

export default nextConfig
