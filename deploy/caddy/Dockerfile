# Caddy with the Bunny DNS module: the certificates (the *.tolerance.cc wildcard for the previews among them)
# come from Let's Encrypt through DNS-01, which needs it. The rate-limit module (no releases, so a commit) holds the
# limits per address in the Caddyfile. Built by deploy.yml as tolerance-caddy:<sha>.
FROM caddy:2.11.9-builder AS build
RUN xcaddy build --with github.com/caddy-dns/bunny \
    --with github.com/mholt/caddy-ratelimit@5625512f24f6f59d6f64fb3aafe5eecff0b286db

FROM caddy:2.11.9-alpine
COPY --from=build /usr/bin/caddy /usr/bin/caddy
