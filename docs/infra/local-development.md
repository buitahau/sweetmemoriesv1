# Local development

How to run, build and test SweetMemories on your machine. Tool choices are in [ADR 0001](../adr/0001-single-tanstack-start-app.md).

## Prerequisites

- Node.js 24.x (developed on v24.14.1).
- pnpm 10.x (`npm i -g pnpm@10`; `package.json` does not pin it yet).
- `jq` (unit tests evaluate the branch protection predicate with it).
- For e2e tests only: Python 3 with `venv`.

No database, S3 or Google credentials are needed yet; the skeleton has none of them.

## Local database (for the first DB feature)

`getDb`, Better Auth and the `/admin` guard read `DATABASE_URL`. Point your `.env` `DATABASE_URL` (see `.env.example`) at your own Neon branch or a local Postgres. Never use the dev Worker's database locally: dev uses the shared Neon branch `dev` (see [dev-environment.md](dev-environment.md)).

### Local Postgres with Docker (no Neon branch)

The app talks Neon's SQL-over-HTTP protocol, so plain Postgres needs a local Neon HTTP proxy. `scripts/local-db.sh up` starts Postgres (`localhost:5432`) and the proxy (`localhost:4444`) in Docker, applies `drizzle/*.sql` and prints the `DATABASE_URL`. `getDb` sends `localhost` and `127.0.0.1` URLs to the proxy (`neonFetchEndpoint` in `src/server/db/index.ts`); every other host is delegated to the Neon driver default (the `api.<region>` rewrite, including `jwtAuth`). `scripts/local-db.sh down` removes both containers (data is lost). Re-run `up` to pick up new migrations (no drizzle journal is written). `up` fails after 60 s if Postgres never becomes ready, and needs host ports 5432 and 4444 free.

The proxy image is `ghcr.io/timowilhelm/local-neon-http-proxy`, the community local Neon HTTP proxy (source: github.com/TimoWilhelm/local-neon-http-proxy), pinned by digest in `scripts/local-db.sh` so it cannot change under us. It is trusted only because it sees a throwaway local database and is used for local runs, never for dev or production. Review the new digest before bumping it. `drizzle-kit migrate` does not work against this database, which is why the script applies the SQL itself.

Run the built Worker against it. `.env` secrets would override `--var`, so turn them off for this run, and override `SITE_URL` (it is authoritative and is https in `wrangler.jsonc` `dev`; an https base URL makes the session cookie `__Secure-` prefixed, so the e2e cookie would not be accepted over http):

```bash
DB_URL=$(scripts/local-db.sh url)   # the script prints it; it is a throwaway local password
scripts/local-db.sh up
pnpm build
CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV=false pnpm start \
  --var SITE_URL:http://localhost:3000 --var BETTER_AUTH_URL:http://localhost:3000 \
  --var "DATABASE_URL:$DB_URL" \
  --var BETTER_AUTH_SECRET:<secret> --var GOOGLE_CLIENT_ID:local-id --var GOOGLE_CLIENT_SECRET:local-secret
E2E_SEED_DATABASE_URL=$DB_URL E2E_BETTER_AUTH_SECRET=<secret> \
  pytest e2e/admin-access -rs
```

## Google sign-in settings (for the auth features)

Nothing reads these yet either. Copy `.env.example` to `.env` and fill in:

| Key | Local value |
| --- | --- |
| `DATABASE_URL` | your own database (see above) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | the single shared Google Cloud OAuth client (scopes `openid email profile`), which has both the `http://localhost:3000/api/auth/callback/google` and the dev Worker redirect URIs (see dev-environment.md); take the values from Google Cloud Console |
| `BETTER_AUTH_SECRET` | a separate random value, not the dev one (`openssl rand -base64 32`) |
| `SITE_URL` | `http://localhost:3000` (required: Better Auth's base URL and trusted origin; `pnpm start` runs `wrangler dev --env dev`, whose `env.dev.vars.SITE_URL` is the dev Worker URL, so without this key local sign-in redirects to dev and POSTs fail the origin check with 403). It also drives SEO: canonical and absolute `og:`/`twitter:` URLs come from it, and an invalid value drops them and forces `noindex` ([ADR 0006](../adr/0006-per-environment-site-url-and-indexing.md)) |
| `SITE_INDEXABLE` | `false` (`"true"` only in production; any other or missing value renders `noindex, nofollow`. `pnpm start` gets `"false"` from `env.dev.vars` unless `.env` overrides it. Read on the server by `getSiteConfig()` in `src/server/site/config.ts`) |
| `BETTER_AUTH_URL` | `http://localhost:3000` (fallback only, used when `SITE_URL` is unset) |

`.env`, `.env.*` and `.dev.vars*` are gitignored; never commit real values. `pnpm dev` loads `.env` through Vite. `wrangler dev` (`pnpm start`) takes local secrets from `.dev.vars` and, when no `.dev.vars` file exists, from `.env` (Cloudflare documents this; with `--env dev` it first looks for `.dev.vars.dev` / `.env.dev`). Keep a single `.env` and do not create a `.dev.vars`, so both commands see the same keys. Not yet verified against a running `wrangler dev`: check it when the first auth code reads these values.

## Install

```
pnpm install
```

## Run

| Goal | Command | Notes |
| --- | --- | --- |
| Dev server | `pnpm dev` | http://localhost:3000, hot reload; runs the default Nitro dev server, not the Worker runtime |
| Production build | `pnpm build` | writes `.output/` |
| Run the build | `pnpm start` | `wrangler dev` on http://localhost:3000 (same Worker runtime as the Cloudflare dev environment), run `pnpm build` first |

Check Worker-runtime behavior (`nodejs_compat`, bindings) with `pnpm build && pnpm start`, not `pnpm dev`.

## Check it works

- `http://localhost:3000/` shows the heading "Every little moment deserves a home.".
- `http://localhost:3000/api/health` returns `{"status":"ok"}`:

```
curl -i http://localhost:3000/api/health
```

## Quality checks

| Goal | Command |
| --- | --- |
| Lint | `pnpm lint` |
| Type-check | `pnpm typecheck` |
| Format | `pnpm format` |
| Unit tests (Vitest) | `pnpm test` |

### Run a single test

```
pnpm test src/server/health.test.ts            # one file
pnpm test -t "name of the test"                # by test name
pnpm test src/server/health.test.ts -t "name"  # both
```

## E2E tests

Python Playwright + pytest, in `e2e/<feature>/`. Setup and the full command are in [e2e/README.md](../../e2e/README.md).

Run a single e2e test: append `-k "test_name"` to the pytest command. Set `E2E_BASE_URL` to target another local or dev URL. Never run against production.
