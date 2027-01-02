# Dev environment

Decision: [ADR 0002](../adr/0002-host-on-cloudflare-workers.md), [ADR 0003](../adr/0003-ci-cd-github-actions.md). Feature: [dev-deploy](../features/dev-deploy.md).

## Dev URL

The Worker `sweetmemories-dev` on Cloudflare `workers.dev`: `https://sweetmemories-dev.<account-subdomain>.workers.dev` (the exact URL is in the `deploy-dev` run summary). It is public and holds synthetic test data only.

## How deploys happen

Workflow `.github/workflows/deploy-dev.yml` runs on every push to `dev-v2` (a squash-merged PR) and on `workflow_dispatch` (only from `dev-v2`). It runs install, lint, typecheck, test and build (kept identical to `ci` by `src/ci/deploy-dev.test.ts`), then `wrangler deploy --env dev`, then polls `GET /api/health` for 60 seconds. Runs queue one at a time. Secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`) live only in the GitHub Environment `dev`, limited to `dev-v2`.

A re-run of an older run is refused with "stale run, use workflow_dispatch" when `dev-v2` has moved on, so dev never ends on an older commit. If `wrangler-action` gives no URL, the smoke check uses the Environment variable `DEV_URL`.

If any check or the deploy fails, the previous version stays live. If the smoke check fails, the workflow runs `wrangler rollback --env dev` automatically.

## Before the first deploy (ops)

Blocker: until steps 1 to 5 are done there is no live dev Worker and Task 02 is not done. These need a repo admin; they cannot be fixed from a code branch.

1. Set the GitHub Environment `dev` deployment branch policy to `dev-v2` only (Settings, Environments, dev, Deployment branches) and remove any other branch such as `dev-v1`. With a wrong policy the run fails within seconds with no steps and the annotation `Branch "dev-v2" is not allowed to deploy to dev due to environment protection rules.` Check it with `gh api repos/<owner>/<repo>/environments/dev/deployment-branch-policies`.
2. Confirm the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exist in that Environment.
3. Start `deploy-dev` on `dev-v2` with Run workflow (`workflow_dispatch`) to bring the Worker live.
4. Get a successful **push** run on `dev-v2`: merge a new commit into `dev-v2`. Do not re-run an old failed run. The e2e check US-deploy-1.1b only counts runs with event `push` and requires `updatedAt - createdAt` within 10 minutes, and a re-run keeps the original `createdAt`, so a late re-run fails the check even when the deploy succeeds. The `Refuse stale run` guard in `deploy-dev.yml` also blocks a re-run once `dev-v2` has moved on.
5. Set the Environment variable `DEV_URL` to the printed dev URL and record it below.

The Worker is only live after the first successful run. Dev URL: `https://sweetmemories-dev.haubuitatmp.workers.dev` (the smoke check falls back to `DEV_URL`). `SITE_URL` (Better Auth's base URL) is a plain var under `env.dev.vars` in `wrangler.jsonc` (ADR 0006), set to this URL; never also push it as a secret, because Cloudflare rejects a var and a secret with the same name. Without it every `/api/auth/*` request answers 503, so the smoke check also requires `GET /api/auth/get-session` to answer 200 with no `Set-Cookie`, and a failure rolls dev back. Locally, `.dev.vars` or `.env` override it. `SITE_URL` drives both auth and SEO (canonical, `og:url`, `og:image`), so changing it changes sign-in too. `SITE_INDEXABLE` is a plain var next to it, set to `"false"` so dev pages render `noindex, nofollow`; only production sets `"true"`. Both are read on the server by `getSiteConfig()` in `src/server/site/config.ts`.

## Which commit is live

Open the latest `deploy-dev` run on `dev-v2` in GitHub Actions. The summary shows the outcome (including whether the deploy was rolled back), commit SHA, dev URL and Cloudflare version ID. The Cloudflare dashboard (Workers, `sweetmemories-dev`, Deployments) shows the same SHA as the version tag.

## Manual rollback

Either start `deploy-dev` on a good commit (Actions, Run workflow on `dev-v2`; do not use the re-run button, a re-run of an old run fails with "stale run" if `dev-v2` has moved on), or roll back directly:

```bash
pnpm exec wrangler rollback -c wrangler.jsonc --env dev --message "reason"
```

or use Deployments in the Cloudflare dashboard. Then check `curl -i <dev URL>/api/health` returns `200` `{"status":"ok"}`.

## Run e2e against dev

```bash
E2E_BASE_URL=<dev URL> .venv-e2e/bin/pytest e2e/project-skeleton
E2E_BASE_URL=<dev URL> .venv-e2e/bin/pytest e2e/dev-deploy -rs
```

The `e2e/dev-deploy` scenarios that hit the deployed app skip as `BLOCKED` when `E2E_BASE_URL` is unset or points at localhost, so local passes are never read as dev evidence. Set `E2E_ALLOW_LOCAL=1` to run them against a local `pnpm start` on purpose.

Do not use the repo variables `DEV_API_URL` and `DEV_WEB_URL` as `E2E_BASE_URL`: they point at the v1 workers.

Setup of `.venv-e2e` is in [../../e2e/README.md](../../e2e/README.md). Scenario US-skeleton-1.6 ("server stopped") only applies locally and passes against dev but does not test it (it only probes a local port).

## Test database (Neon dev branch)

Decision: [ADR 0004](../adr/0004-neon-dev-branch-test-database.md) (status: accepted). Feature: [dev-test-database](../features/dev-test-database.md).

- Dev uses the Neon branch `dev` (child of the project's main branch) through the Worker secret `DATABASE_URL` (stored as the GitHub Environment `dev` secret and pushed to the Worker by `deploy-dev` on every deploy), with a non-owner role scoped to that branch database. Production never shares a branch or credentials with dev.
- The dev database holds synthetic test data only, never real user data.
- Access: maintainers with access to the Neon project. Testers use the app on dev, not the database directly.
- No DB code exists yet; the secret is only typed in `src/env.d.ts`. The first DB feature reads it and uses `@neondatabase/serverless`.
- Never print the value in CI logs, commit it, or return it from an endpoint.

Neon names (names only, never secrets): project `sweetmemories`, branch `devv2` (the branch the dev Worker uses today; earlier text calls it `dev`), role `sweetmemories_dev_app` (non-owner: `CONNECT` plus `SELECT/INSERT/UPDATE/DELETE` on the app schema). A separate owner role (the `DATABASE_MIGRATE_URL` role) runs migrations; see Schema below.

Schema: `deploy-dev` runs `pnpm db:migrate` before each deploy with the GitHub Environment `dev` secret `DATABASE_MIGRATE_URL` (connection string of an owner role that can run DDL on the `dev` branch database). It is never pushed to the Worker. The Worker keeps using the non-owner `DATABASE_URL`. Without the migration the tables do not exist and `POST /api/auth/sign-in/social` answers an empty 500 (Better Auth cannot insert its verification row). Add `DATABASE_MIGRATE_URL` once; deploy-dev fails early if it is missing. It runs `scripts/migrate.ts` (reads `DATABASE_MIGRATE_URL`, falling back to `DATABASE_URL`, and `.env`), which applies all pending migrations in one Neon HTTP transaction (a failed attempt leaves nothing half applied), prints the underlying error (message, code, detail) and retries up to 3 times. `drizzle-kit migrate` failed with a bare exit 1. Root cause evidence: the failed run 53250612821 (`gh run view 53250612821 --log-failed`) shows drizzle-kit on its websocket connection failing about 1.5 s into `applying migrations...`; commit 64be93c changed no migration (`drizzle/` last changed in #219) and deploy-dev for 0bc4704 migrated fine minutes earlier, so the cause is most likely a transient websocket connection failure, not the schema. The fix (no websocket, retry) is not yet verified against Neon; the next deploy-dev run is the proof. If a run fails after dev-v2 moved on, re-run via `workflow_dispatch` on dev-v2 (the stale-run guard refuses `gh run rerun`).

Grants: tables created by the owner role are not readable by `sweetmemories_dev_app` unless it is granted access, and a plain `GRANT ... ON ALL TABLES` only covers tables that exist when it runs. Run once on the `dev` branch database as the owner role (replace `<owner>` with the migrate role name):

```sql
GRANT USAGE ON SCHEMA public TO sweetmemories_dev_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sweetmemories_dev_app;
ALTER DEFAULT PRIVILEGES FOR ROLE <owner> IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sweetmemories_dev_app;
```

Current state (2026-11-20): `DATABASE_URL` and `DATABASE_MIGRATE_URL` both hold the owner role connection string (`neondb_owner`) of the `devv2` branch, so the Worker still has DDL rights and the grants above are not needed yet. Creating `sweetmemories_dev_app` and switching `DATABASE_URL` to it, to restore least privilege, is still to do.

First migrate on a branch that already has tables: migration 0000 runs `CREATE TABLE` for `user`, `session`, `account` and `verification`, so it fails with "already exists" if those names exist (drizzle-kit exits with code 1 and prints no reason). Check with `psql "$DATABASE_MIGRATE_URL" -c "\dt"`. If the tables are leftovers with no data, reset the schema once as the owner role, then re-run `deploy-dev`:

```sql
DROP SCHEMA public CASCADE;
CREATE SCHEMA public;
```

The secret must be the bare connection string: no surrounding quotes, no `psql '...'` prefix, no trailing newline. A malformed value also makes the migrate step exit silently.

Without the default privileges, a later migration's new tables fail with `permission denied for table ...` and sign-in answers the same empty 500. The deploy smoke check POSTs `/api/auth/sign-in/social` (writes one verification row) and requires a Google URL, so missing tables or grants roll the deploy back.

Rollback and migrations: the migration runs before the deploy and is not undone when the smoke check rolls the Worker back. Migrations must stay backward compatible with the previous Worker version (add, do not rename or drop, in one step), or a rollback leaves old code on a new schema.

Ops (maintainer, not done from a code branch):

1. In Neon, create the branch `dev` off main and a non-owner role scoped to the dev branch database.
2. In GitHub, add `DATABASE_URL` (the dev branch connection string) under Settings, Environments, `dev`, Environment secrets. The `deploy-dev` workflow fails early if it is missing, then pushes it to the Worker with the wrangler-action `secrets` input. No manual `wrangler secret put` is needed.
3. Check: after a deploy, `pnpm exec wrangler secret list -c wrangler.jsonc --env dev` lists `DATABASE_URL`.
4. Rotate: update the GitHub Environment secret, then re-run `deploy-dev` (workflow_dispatch on `dev-v2`).

### Reset the dev branch (agreed policy: on demand by a maintainer)

No schedule. A maintainer resets `dev` when its data is messy or a schema change went wrong, and warns testers first. `dev` holds synthetic data only, so anything on it may be lost. Neon resets to the parent's current state: keep the main branch schema-only, or add a seed step after a reset once seed data exists.


1. In Neon, reset the branch `dev` to its parent (Neon console: Branches, `dev`, Reset from parent; or `neonctl branches reset dev --parent`).
2. The connection string host stays the same, so the dev Worker needs no redeploy. If the role is recreated, update the GitHub Environment secret and re-run `deploy-dev` (steps 2 and 4 above).
3. Check `curl -i <dev URL>/api/health` returns `200`, and that the parent branch was not changed.

## Google sign-in secrets

Feature: [google-sign-in](../features/google-sign-in.md). Names only, never values. The Worker needs `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `BETTER_AUTH_SECRET`. They are delivered like `DATABASE_URL`: stored as GitHub Environment `dev` secrets and pushed to the Worker by `deploy-dev` on every deploy; the workflow fails early ("Require ...") when one is missing. Nothing reads them yet.

Ops (maintainer, not done from a code branch):

1. In Google Cloud Console, create an OAuth client (web application) and the consent screen: scopes `openid email profile`, mode Testing (Q-consent), with the product owner's Google account added as a test user.
2. Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google` and `https://sweetmemories-dev.<account-subdomain>.workers.dev/api/auth/callback/google`.
3. In GitHub, add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `BETTER_AUTH_SECRET` under Settings, Environments, `dev`, Environment secrets. Do this before the workflow change merges, or `deploy-dev` fails at the "Require" step.
4. Check: after a deploy, `pnpm exec wrangler secret list -c wrangler.jsonc --env dev` lists the three names.
5. Rotate: update the GitHub Environment secret, then re-run `deploy-dev` (workflow_dispatch on `dev-v2`). Rotating `BETTER_AUTH_SECRET` signs everyone out.

Local values are in [local-development.md](local-development.md).

## Cloudflare token (task 02, ops)

Token scope: Workers Scripts Edit on the SweetMemories account only. Token owner: TBD. Rotation date: TBD. Record owner and date here, never the values.

## Local

`pnpm build && pnpm start` runs the same Worker build locally on port 3000. `wrangler.jsonc` is passed with `-c` because Nitro's generated config cannot contain environments.
