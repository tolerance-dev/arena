#!/usr/bin/env bash
# Superset workspace setup: https://docs.superset.sh/setup-teardown-scripts
set -uo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
# shellcheck source=lib/portalloc.sh
source .superset/lib/portalloc.sh

# No set -e: the env file, ports and snapshot below must still happen. Failed steps are collected and fail the
# script at the end.
failed=()

echo "==> Installing dependencies"

if command -v go >/dev/null 2>&1; then
  (cd backend && go mod download) || failed+=("go mod download")
else
  echo "  go not found on PATH, skipping 'go mod download' (docker build will still fetch modules)" >&2
fi

if command -v pnpm >/dev/null 2>&1; then
  (cd frontend && pnpm install --frozen-lockfile) || failed+=("pnpm install")
elif command -v corepack >/dev/null 2>&1; then
  (cd frontend && corepack enable && pnpm install --frozen-lockfile) || failed+=("pnpm install")
else
  echo "  pnpm not found on PATH, skipping 'pnpm install' (docker build will still install deps)" >&2
fi

echo "==> Copying untracked env file"

if [ -n "${SUPERSET_ROOT_PATH:-}" ] && [ -f "$SUPERSET_ROOT_PATH/.env" ]; then
  cp "$SUPERSET_ROOT_PATH/.env" .env
elif [ ! -f .env ]; then
  cp .env.example .env
fi

# ARENA_PUBLIC_URL comes from WEB_PORT (Makefile, docker-compose.yml); a value copied from the root checkout's .env
# would point at its port, not this workspace's.
if grep -q '^ARENA_PUBLIC_URL=' .env 2>/dev/null; then
  grep -v '^ARENA_PUBLIC_URL=' .env >".env.tmp.$$" && mv ".env.tmp.$$" .env
fi

# Idempotent KEY=value upsert in .env.
set_env_var() {
  local key="$1" value="$2"
  if grep -q "^${key}=" .env 2>/dev/null; then
    local tmp=".env.tmp.$$"
    awk -v k="$key" -v v="$value" -F= 'BEGIN{OFS="="} $1==k{$0=k"="v} {print}' .env >"$tmp" && mv "$tmp" .env
  else
    printf '%s=%s\n' "$key" "$value" >>.env
  fi
}

echo "==> Allocating dev-server ports for this workspace"

port_base=$(arena_allocate_port_base 0 1 2 3) || {
  echo "  Could not allocate a port base, leaving .env ports untouched" >&2
  port_base=""
}

if [ -n "$port_base" ]; then
  web_port=$((port_base + 0))
  api_port=$((port_base + 1))
  pg_port=$((port_base + 2))
  gateway_port=$((port_base + 3))

  set_env_var WEB_PORT "$web_port"
  set_env_var API_PORT "$api_port"
  set_env_var PG_PORT "$pg_port"
  set_env_var GATEWAY_PORT "$gateway_port"

  echo "  web=${web_port} api=${api_port} postgres=${pg_port} gateway=${gateway_port}"
fi

# The shared local database (make snapshot-save in the checkout with the real runs), when there is one.
snapshot="${HOME}/.local/share/tolerance/snapshot.dump"
if [ -s "$snapshot" ]; then
  echo "==> Loading the shared database snapshot"
  make snapshot-load >/dev/null || echo "  Could not load $snapshot; the database starts empty (make snapshot-load to retry)" >&2
fi

if [ ${#failed[@]} -gt 0 ]; then
  echo "==> Setup finished with errors: ${failed[*]} failed (see above); rerun them by hand" >&2
  exit 1
fi
echo "==> Setup complete"
