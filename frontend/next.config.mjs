/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // next dev refuses its dev scripts to other origins; a headless browser in a container reaches it this way.
  allowedDevOrigins: ['host.docker.internal'],
  // The browser always talks to /api on the site's own origin; Next proxies
  // it to the Go API so the session cookie is first-party everywhere.
  // The ranking is the front page: the old leaderboard and the agents index land there.
  async redirects() {
    return [
      { source: '/leaderboard', destination: '/', permanent: true },
      { source: '/agents', destination: '/', permanent: true },
    ]
  },
  async rewrites() {
    const api = process.env.API_URL ?? 'http://127.0.0.1:8080'
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }]
  },
}

export default nextConfig
