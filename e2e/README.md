# E2E tests

Python Playwright + pytest, one folder per feature (see the `e2e-from-user-stories` skill).

```
python3 -m venv .venv-e2e && .venv-e2e/bin/pip install playwright pytest pyyaml axe-playwright-python "psycopg[binary]"
.venv-e2e/bin/playwright install chromium
pnpm build
python3 .claude/skills/webapp-testing/scripts/with_server.py --server "pnpm start" --port 3000 -- \
  .venv-e2e/bin/pytest e2e/project-skeleton
```

`pnpm start` runs the built Cloudflare Worker with `wrangler dev` on port 3000. Set `E2E_BASE_URL` to target another local or dev URL (`e2e/dev-deploy` requires it, see below) (see [dev-environment](../docs/infra/dev-environment.md)). Never run against production.

`e2e/ci-pr-checks` has no browser: it checks the workflow file, reproduces failing inputs locally and reads branch protection with `gh api` (needs `gh` signed in). Run it with `.venv-e2e/bin/pytest e2e/ci-pr-checks`.

`e2e/dev-deploy` checks the deploy workflow, the real smoke script (against a throwaway local server), the deployed app at `E2E_BASE_URL` and, read-only, past `deploy-dev` runs via `gh`. Scenarios that need a real merge, a broken deploy or the Cloudflare dashboard are skipped as BLOCKED. Run it with `E2E_BASE_URL=<dev URL> .venv-e2e/bin/pytest e2e/dev-deploy -rs` (the dev URL is `sweetmemories-dev.<account>.workers.dev`, see [dev-environment](../docs/infra/dev-environment.md)). The deployed-app scenarios skip as BLOCKED when `E2E_BASE_URL` is unset or points at a local address, so local passes are not mistaken for dev evidence; set `E2E_ALLOW_LOCAL=1` to opt in to running them against a local `pnpm start`. Any other host that is not a `*.workers.dev` URL containing `sweetmemories-dev` fails the run (never production).

`e2e/dev-test-database` checks the repo, docs, deployed app and past run logs for the test database feature (no `DATABASE_URL` leak, `.env.example`, reset docs). Scenarios needing the Neon dashboard or Cloudflare credentials skip as BLOCKED. Run it with `E2E_BASE_URL=<dev URL> .venv-e2e/bin/pytest e2e/dev-test-database -rs` (same dev URL rules as `e2e/dev-deploy`).

## dev-test-database: optional ops checks

`e2e/dev-test-database` reads the Neon dev branch (GET requests only) when `NEON_API_KEY` and `NEON_PROJECT_ID` are set (add `NEON_DEV_ROLE`, the role name, for the least-privilege check), and the Worker secret when `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are set. Without them those scenarios skip as BLOCKED. A Neon API key can change the project even though this suite only reads, so use a project-scoped key and keep it out of the repo and CI logs. The ops steps themselves (task 01, task 02 secret) are done by a maintainer.

`e2e/google-sign-in` holds the checks per task (run with `.venv-e2e/bin/pytest e2e/google-sign-in -rs`):

- Task 01: workflow, `.env.example`, docs, env typing (static).
- Task 02: database access layer (static plus a `/api/health` request to `E2E_BASE_URL` or localhost:3000).
- Task 03: auth schema and first migration (static, plus the live check `test_T03_V1c`: runs `pnpm db:migrate` twice against an empty Neon developer branch; set `E2E_NEON_BRANCH_URL=<branch connection string>` and `E2E_ALLOW_MIGRATE=1`, never a production or shared database; skips as BLOCKED without the URL).
- Task 04: Better Auth route (static plus live `/api/auth/*`; live cases skip as BLOCKED without auth config; for the 503 path (`-k T04_V3`) run `pnpm start` without auth vars). Maintainer steps (Google Cloud, GitHub Environment, `wrangler secret list`) skip as BLOCKED.
- Task 06: `test_google_sign_in_task06_login_page_ui.py` (US-google-sign-in-1.1 to 1.7; needs `axe-playwright-python`; run with `with_server.py` as above).
- Task 07: `test_google_sign_in_task07_google_button_states.py` (US 2.1 to 2.4 and 4.1 to 4.4, plus the bfcache reset; needs a configured auth server, otherwise BLOCKED; set `E2E_SITE_URL` if the server's SITE_URL differs from `E2E_BASE_URL`).
- Task 08: `test_google_sign_in_task08_redirect_signed_in.py` (US 5.1 manual-cookie variant via `E2E_SESSION_COOKIE=name=value`, and 5.2).
- Task 10: `test_google_sign_in_task10_signed_in.py` (US 3.3, 3.4, 5.1, 6.1, 6.2 and the `getSession` cookie-format check; 3.1 and 3.2 are manual on dev, ADR 0009). `test_US_google_sign_in_3_3_dev_cookie_attributes` runs only with `E2E_BASE_URL` set to the https dev URL and checks the cookie attributes local http runs cannot see (`Secure`, `__Secure-` prefix) and `test_google_sign_in_task10_seed_helper.py` (unit checks of the helper, no server).

### Session seeding (task 10)

The seeded scenarios use `helpers.seed_signed_in_session`, which inserts a User, Account and Session and signs the cookie. Env vars (scenarios skip as BLOCKED without them):

- `E2E_SEED_DATABASE_URL`: your own Neon developer branch. The server talks Neon's SQL-over-HTTP protocol, so a plain local Postgres only works behind a local Neon HTTP proxy (`scripts/local-db.sh up` starts both, see [local-development](../docs/infra/local-development.md)); a database on a local host such as localhost is accepted without the allow-list.
- `E2E_SEED_NEON_ENDPOINT`: that branch's `ep-...` endpoint id.
- `E2E_BETTER_AUTH_SECRET` (or `BETTER_AUTH_SECRET`): must equal the server's secret.

Run against `pnpm start` with the same `DATABASE_URL` and secret. The helper refuses a non-local `E2E_BASE_URL` and any non-local database that is not a Neon one with the allow-listed endpoint id (Neon hostnames never contain the branch name, so the allow-list is the only reliable guard against the dev or production database).

`e2e/dashboard-home` has one test per US-dashboard-home scenario (1.1 to 3.3) plus the task 01 check that the dashboard carries only the first name. Run it with `.venv-e2e/bin/pytest e2e/dashboard-home -rs` against `pnpm start`. Signed-in scenarios use the task 10 session seeding above and skip as BLOCKED without it. 3.3 adds a second Session through `helpers.add_seeded_session`. The Sign out button (task 02) is asserted in 1.1; the sign-out flow (task 03) is covered by 3.1 to 3.3 and `test_T03_V1` (a failed sign-out request shows the inline error and keeps the User on the page).

Admin seeding (admin-access task 03): `helpers.seed_signed_in_session(base_url, role="admin")` (or the `seed(role="admin")` fixture) inserts the User with `role = 'admin'`; it keeps the same local-only guard. Unit checks: `e2e/admin-access/test_admin_access_seed_helper.py` (pytest only: `pnpm test` and CI do not run them, so run `.venv-e2e/bin/pytest e2e/admin-access/test_admin_access_seed_helper.py` by hand after touching `e2e/helpers.py`). Seed content parity: `e2e/admin-access/test_seed_content_parity.py` (also pytest only, also by hand) checks `build_seed_content` against the golden fixture `src/server/templates/seed.golden.json` that `seed.test.ts` asserts for the TypeScript `buildSeedContent`; run it after changing either side. Grant and revoke for real Users: `docs/infra/admin-role.md`.

`e2e/admin-access` has one test per US-admin-access scenario, added per task. Task 02: `test_admin_access.py` (2.1 to 2.5; the Template-name check in 2.2 and the list half of 2.3 are real (2.3 needs the built Worker: `pnpm build && pnpm start`, since `pnpm dev` ids are not hex and it skips); the save half of 2.3 skips as BLOCKED until template-wizard 02; the US-1 scenarios are in the task 04 file below). 2.1 is public; the others seed a User, set `user.role` with the `helpers.set_role` (same guard as session seeding) and skip as BLOCKED without the seed variables. Run with `.venv-e2e/bin/pytest e2e/admin-access -rs` against `pnpm start`. Task 04: `test_admin_access_task04_dashboard_link.py` (US-admin-access-1.1 to 1.3, the Templates link on `/dashboard`: Ada Admin sees it, Sam Tester and a newly seeded User do not, in the server HTML or the page).

`e2e/template-list` has one test per US-template-list scenario (1.1 to 2.5) plus a coverage check that every spec scenario has a test. Templates are seeded with `helpers.seed_template` (same local-only guard as session seeding; cleaned up with `helpers.delete_seeded_templates`), so the signed-in scenarios need the seed variables and a migrated database (`scripts/local-db.sh up`). 1.2 (empty state) skips as BLOCKED when the seed database already holds Templates; to run it, reset to a fresh database first (`scripts/local-db.sh` down, then up, then migrate) so the `template` table is empty. 2.1 to 2.5 run through to the wizard Details page. Run with `.venv-e2e/bin/pytest e2e/template-list -rs`.

On dev the `e2e/template-list` signed-in scenarios skip as BLOCKED (seeding is local-only). Verify the list on dev by hand with a real admin account: see "Verification on dev" in `docs/tasks/template-list/03-templates-list-page.md`.

On dev the `e2e/template-wizard` signed-in scenarios skip as BLOCKED too. Verify by hand: see "Verification on dev" in `docs/tasks/template-wizard/03-wizard-shell-and-routing.md` and `docs/tasks/template-wizard/05-wrapper-page.md` and `docs/tasks/template-wizard/08-custom-block-fields-and-markup-editor.md`. Run them locally as in `docs/infra/local-development.md` (`scripts/local-db.sh up`, `pnpm build`, `pnpm start` with local vars, then `pytest e2e/template-wizard -rs`).

`e2e/homepage-seo` has one test per US-homepage-seo scenario (1.1 to 5.2), plus the task 01 and 02 checks. Every request is public (no cookies). Scenarios read the raw HTML (no JavaScript), except 3.6, which loads `/` in Chromium and compares the live head with the raw HTML.

- Task 01: `test_homepage_seo_task01_site_config.py` (`SITE_INDEXABLE` and `getSiteConfig`: static config and docs checks, a `wrangler deploy --dry-run` of the built Worker, the helper's Vitest suites, and live `/` checks; `test_T01_V3c` asserts dev values, so it runs in the `dev` profile only).
- Task 02: `test_homepage_seo_task02_static_assets.py` (US-homepage-seo-2.3 and 4.2 to 4.4: OG image, icons, manifest and `favicon.ico` are served with the right type, size and `Cache-Control` and no `Set-Cookie`; plus `T02_V3`, the cache values from `public/_headers`).
- Task 03: `test_homepage_seo_task03_home_head_tags.py` (the head-tag scenarios: US-homepage-seo-1.1 to 1.3, 2.1, 2.2, 2.4, 2.5, 3.1 to 3.6, 4.1, 5.1, 5.2).
- Task 04: `test_homepage_seo_task04_suite.py` (no server needed: every spec scenario has a test named after its ID, the profile-only scenarios and per-profile skip lists match the task table, 3.6 runs in every profile, and this section documents the profiles). `seo_profile.py` holds the shared `E2E_SEO_PROFILE` handling.

There is no production environment, and the server config cannot change during a run, so each run declares the config it expects with `E2E_SEO_PROFILE`. Scenarios that need another profile skip with the reason. All other scenarios run in every profile and assert against the target's own origin. An unknown profile fails the run.

| Profile | Server config | Profile-only scenarios | Command |
| --- | --- | --- | --- |
| `dev` (default) | dev values, or local `SITE_URL=http://localhost:3000`, `SITE_INDEXABLE=false` | 2.4, 3.2 | `.venv-e2e/bin/pytest e2e/homepage-seo -rs` against `pnpm start`, or with `E2E_BASE_URL=<dev URL>` |
| `prod-like` | `SITE_URL=https://sweetmemories.com SITE_INDEXABLE=true pnpm dev` | 2.1, 2.2, 3.1, 3.5, 5.1 | `E2E_SEO_PROFILE=prod-like .venv-e2e/bin/pytest e2e/homepage-seo -rs` |
| `unset-indexable` | `SITE_INDEXABLE` unset (not in the environment or `.env`) | 3.3 | `E2E_SEO_PROFILE=unset-indexable .venv-e2e/bin/pytest e2e/homepage-seo -rs` |
| `bad-url` | `SITE_URL=not-a-url` | 3.4 | `E2E_SEO_PROFILE=bad-url .venv-e2e/bin/pytest e2e/homepage-seo -rs` |
| `path-url` (extra) | `SITE_URL=https://sweetmemories.com/path`, `SITE_INDEXABLE=true` | 3.4 (reduced to origin) | `E2E_SEO_PROFILE=path-url .venv-e2e/bin/pytest e2e/homepage-seo -rs` |

`/` does not depend on the auth config, so the non-dev profiles run locally with overrides under `pnpm dev` (shell variables or `.env`; restart the server between profiles). Vite does not apply `public/_headers`, so under `pnpm dev` the Cache-Control checks (US-homepage-seo-4.2 and `T02_V3`) skip as BLOCKED; they run against the Worker. The built Worker also takes overrides with `--var`, but it cannot unset a var, so run `unset-indexable` under `pnpm dev`. Set `E2E_BASE_URL` when the server is not on port 3000. Examples:

```
SITE_URL=https://sweetmemories.com SITE_INDEXABLE=true .venv-e2e/bin/python \
  .claude/skills/webapp-testing/scripts/with_server.py --server "pnpm dev" --port 3000 -- \
  env E2E_SEO_PROFILE=prod-like .venv-e2e/bin/pytest e2e/homepage-seo -rs

pnpm build
pnpm exec wrangler dev -c .output/server/wrangler.json --port 3100 \
  --var SITE_URL:https://sweetmemories.com --var SITE_INDEXABLE:true &
E2E_BASE_URL=http://localhost:3100 E2E_SEO_PROFILE=prod-like .venv-e2e/bin/pytest e2e/homepage-seo -rs
```

US-homepage-seo-2.5 (forwarded host ignored) always sends `X-Forwarded-Host: evil.example` and `Forwarded: host=evil.example`. Against a local server it also sends `Host: evil.example`; against dev it does not, because Cloudflare rejects a foreign `Host` before the Worker runs. The suite refuses to run against `sweetmemories.com`.

`with_server.py` starts each server in its own process group and stops the whole group, so the real server behind a `pnpm` wrapper (the `workerd` child of `wrangler dev`, or `vite`) stops too. It refuses to start when the port is already in use: a server left over from an earlier run (or one started by hand or by an older `with_server.py`) would otherwise be tested instead of the new build, with its old config and assets. Find it with `ss -ltnp | grep :3000` and stop it, or use another port. A leftover `wrangler dev` caused the 13 `e2e/homepage` failures triaged in homepage task 13.

`e2e/template-wizard` has one test per US-template-wizard scenario. Task 02 (`test_template_wizard_task02_save.py`): server-side save checks and BLOCKED stubs for scenarios whose UI does not exist yet. Task 03 (`test_template_wizard_task03_shell.py`): the wizard shell (US 2.1, 2.2, 2.4, 2.7 to 2.10, 4.6, 6.1 to 6.4 and read-only mode); "another tab" is simulated with `helpers.modify_template`. Needs `pnpm build && pnpm start` and the seed variables; run with `.venv-e2e/bin/pytest e2e/template-wizard -rs`.

`e2e/template-wizard/test_template_wizard_task04_details.py` (task 04, Details page): US-template-wizard-1.1 to 1.5 and 2.6, plus a coverage check. Seed variables and `pnpm build && pnpm start` needed (skips as BLOCKED otherwise). 2.6 tests the browser Back button through router navigation (so the in-app dialog fires); the nav-link half is a BLOCKED stub because the wizard has no nav link out yet.

`e2e/template-wizard/test_template_wizard_task05_wrapper.py` (task 05, Wrapper page): US-template-wizard-3.1 to 3.4, 2.3 and 2.5, plus a coverage check. Same seed variables and `pnpm build && pnpm start`; the matching BLOCKED stubs in the task 02 file were removed.

`e2e/template-wizard/test_template_wizard_task06_block_step.py` (task 06, Block step): US-template-wizard-4.4 (name, classes, CSS and script persist for Block 1, Block 2 unchanged) plus a coverage check; the 4.4 BLOCKED stub in the task 02 file was removed. Same seed variables and `pnpm build && pnpm start`. Scenario 2.2 in the task 03 file now asserts the real Block editor.

`e2e/template-wizard/test_template_wizard_task08_custom_block_fields.py` (task 08, custom Block fields and markup editor): T08-1 to T08-7 (the feature spec has no user story for custom Block fields, so cases come from the task) plus a coverage check. Needs the seed variables and `pnpm build && pnpm start`; skips as BLOCKED on dev. Verify on dev by hand: see "Verification on dev" in `docs/tasks/template-wizard/08-custom-block-fields-and-markup-editor.md`.

`e2e/default-blocks` has one test per US-default-blocks scenario (1.1 to 2.4) plus a coverage check. Task 01: `test_default_blocks_task01_renderer.py` runs the real renderer (`src/server/render/render.ts`) under `tsx` for the task 01 Verification items (escaping, photo URL checks, Block order, scripts, `rel`, no User data, Workers-safe source scan); no server needed. Scenarios that need the picker, built-in markup, Hero preset, placeholder photos or the preview panel skip as BLOCKED until their task lands; task 06 fills them in. Run with `.venv-e2e/bin/pytest e2e/default-blocks -rs`.

`e2e/default-blocks/test_default_blocks_task05_add_block_picker.py` (task 05, Add Block picker): US-default-blocks-1.1 to 1.4, each with a data half (real `src/lib/block-picker.ts` under `tsx`, no server needed; the Hero test checks the option copies `HERO_PRESET`) and a BLOCKED browser half that waits on template-wizard task 07 (wizard wiring). It has no coverage check of its own: the one for all default-blocks IDs lives in `test_default_blocks_task01_renderer.py` (task 06 should move it). Stubs for 1.5 and 1.6 stay in the task01 file; 1.5 is covered in template-wizard task 08, 1.6 only in part (validator message differs from the spec).

**default-blocks coverage gaps and spec mismatch (for the business analyst, no tests invented):** (1) US-default-blocks-2 has no failure or edge scenario (for example a Gallery with fewer photos than the placeholder count, or a Carousel with an Admin script). (2) US-default-blocks-1 has no security or permission scenario (for example a non-Admin reaching the Block picker). (3) Scenario 1.6 spec text ("Field names start with a lowercase letter and use only letters and digits (up to 40)") differs from the validator message in `src/server/templates/definition.ts` ("Field name must start with a lowercase letter, use only letters and digits, and be at most 40 characters"); align one of them before task 06. When task 06 lands, move the US scenario tests out of the `task01_renderer` file into a feature-level file.

## template-code-checks

`e2e/template-code-checks/test_template_code_checks_task01_css_scoper.py` runs the real CSS scoper (`src/server/templates/css-scope.ts`) under Node through tsx, one test per scenario of US-template-code-checks-1.1 to 1.11. No server needed: `.venv-e2e/bin/pytest e2e/template-code-checks -rs`. The preview halves of 1.1, 1.2, 1.4, 1.7 and 1.9 also run in Chromium (real `renderTemplate` with its containment CSS plus the scoped CSS, via `page.set_content`). The Save and inline-error halves, and the preview panel itself (template-preview task 02), skip as BLOCKED until their tasks exist. `test_template_code_checks_task02_script_checker.py` does the same for the script checker (`src/server/templates/script-check.ts`), one test per scenario of US-template-code-checks-2.1 to 2.18 plus a coverage check; the Save and inline-error half skips as BLOCKED. Task 06 must extend the suite and its coverage check to US-template-code-checks-3 and 4.

`e2e/template-code-checks` task 04: `test_template_code_checks_task04_save_wiring.py` (US-template-code-checks-4.1 and 4.2 server halves through the live save function, `compiledCss` persistence, and `checkDefinition` under Node through tsx). The live tests need `pnpm build && pnpm start` and the seed variables and skip as BLOCKED otherwise; the UI halves wait for template-code-checks 05.
