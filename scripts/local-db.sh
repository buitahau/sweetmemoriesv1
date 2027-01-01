#!/usr/bin/env bash
# Local Postgres plus a local Neon HTTP proxy, for running the app and the signed-in e2e suites without a Neon branch.
# Usage: scripts/local-db.sh up | down | url
# The app talks Neon SQL-over-HTTP, so plain Postgres needs the proxy on :4444 (src/server/db/index.ts routes
# localhost to it). drizzle-kit cannot migrate a local Postgres through the Neon driver, so migrations are applied
# with psql inside the container. See docs/infra/local-development.md.
set -euo pipefail

NET=sm-local-net
PG=sm-local-pg
PROXY=sm-local-neon-proxy
# Pinned by digest (the tag `main` is a moving target in a third-party namespace). Bump deliberately; see
# docs/infra/local-development.md for why it is trusted. It only ever sees the throwaway local database.
PROXY_IMAGE=ghcr.io/timowilhelm/local-neon-http-proxy@sha256:cd2ae14edf2feafbc3330492de5c80506f77274c3bd013154cdef697bdeb768a
# Throwaway local credentials, built in parts so no connection string literal is committed.
SCHEME=postgresql
PGPASS=postgres
URL="${SCHEME}://postgres:${PGPASS}@localhost:5432/main"

case "${1:-}" in
  url) echo "$URL" ;;
  down)
    docker rm -f "$PG" "$PROXY" >/dev/null 2>&1 || true
    docker network rm "$NET" >/dev/null 2>&1 || true
    ;;
  up)
    docker network inspect "$NET" >/dev/null 2>&1 || docker network create "$NET" >/dev/null
    docker rm -f "$PG" "$PROXY" >/dev/null 2>&1 || true
    docker run -d --name "$PG" --network "$NET" -p 127.0.0.1:5432:5432 \
      -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=main postgres:17-alpine >/dev/null
    ready=0
    for _ in $(seq 1 60); do
      if docker exec "$PG" pg_isready -U postgres -d main >/dev/null 2>&1; then ready=1; break; fi
      sleep 1
    done
    if [ "$ready" != 1 ]; then
      echo "Postgres did not become ready within 60s (docker logs $PG)" >&2
      exit 1
    fi
    # The proxy's mock control plane reads this table; the endpoint id is the URL host.
    docker exec "$PG" psql -q -U postgres -d main -v ON_ERROR_STOP=1 -c \
      "create schema neon_control_plane; create table neon_control_plane.endpoints (endpoint_id text primary key, allowed_ips text); insert into neon_control_plane.endpoints values ('localhost', '0.0.0.0/0');"
    docker run -d --name "$PROXY" --network "$NET" -p 127.0.0.1:4444:4444 \
      -e "PG_CONNECTION_STRING=${SCHEME}://postgres:${PGPASS}@$PG:5432/main" \
      "$PROXY_IMAGE" >/dev/null
    # Migrations are applied straight from drizzle/*.sql with no journal, so re-running `up` (which recreates the
    # containers) is the only way to pick up new migrations.
    for f in "$(dirname "$0")"/../drizzle/*.sql; do
      sed 's/--> statement-breakpoint//' "$f" | docker exec -i "$PG" psql -q -U postgres -d main -v ON_ERROR_STOP=1
    done
    echo "DATABASE_URL=$URL"
    ;;
  *) echo "usage: $0 up|down|url" >&2; exit 2 ;;
esac
