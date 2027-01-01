# 04 E2E suite `e2e/dashboard-home`

**Status:** done (seeded and manual checks accepted unrun by the product owner on 2027-01-01)
**Side:** front-end
**Size:** S
**Dependencies:** [google-sign-in 10](../google-sign-in/10-e2e-google-sign-in.md), [03](03-sign-out.md)
**Feature spec:** [dashboard-home](../../features/dashboard-home.md)
**Mockup:** none

## Checklist

- [x] Write one test per US-dashboard-home scenario using the google-sign-in 10 seeding helper (two Users for 1.3, two seeded sessions for 3.3)
- [x] Remove the sign-out skip gate now that tasks 02 and 03 have landed (1.1's Sign out check and 3.1 to 3.3 run unconditionally)
- [x] Add a test for US-dashboard-home-2.3: anonymous `/dashboard/` and `/dashboard?x=1` redirect to `/sign-in` with no query in the redirect (needs no seeding)
- [x] Run the sign-out seeded cases (3.1 to 3.4, `T03_V1`) against a personal Neon developer branch (see below); the task 01 cases already passed in a local seeded run on 2026-11-26 (not run: product owner accepted the gap on 2027-01-01; run deferred)

## Coverage

`e2e/dashboard-home/test_dashboard_home.py` was written during [task 01](01-protected-dashboard-route-and-loader.md): one test per scenario, plus two extra tests.

| Scenario | Test | Run so far |
| --- | --- | --- |
| US-dashboard-home-1.1 | `test_US_dashboard_home_1_1_signed_in_user_sees_greeting` | the greeting assertions passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)) while the test was reported as skipped (its Sign out check waited for task 02); the current test, with the Sign out check, has not been run yet |
| US-dashboard-home-1.2 | `test_US_dashboard_home_1_2_dashboard_is_no_store_and_noindex` | passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)); not re-run since the dashboard-home 02/03 changes |
| US-dashboard-home-1.3 | `test_US_dashboard_home_1_3_no_data_about_another_user` | passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)); not re-run since the dashboard-home 02/03 changes |
| US-dashboard-home-1.4 | `test_US_dashboard_home_1_4_no_name_falls_back_to_hi_there` | passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)); not re-run since the dashboard-home 02/03 changes |
| US-dashboard-home-2.1 | `test_US_dashboard_home_2_1_anonymous_visitor_is_redirected` | yes, passes (2026-11-26 seeded run; re-run 2026-12-30 against `pnpm start`) |
| US-dashboard-home-2.2 | `test_US_dashboard_home_2_2_forged_or_expired_cookie_is_redirected[forged]` / `[expired]` | forged: yes, passes (re-run 2026-12-30); expired: passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)); not re-run since the dashboard-home 02/03 changes |
| US-dashboard-home-3.1 | `test_US_dashboard_home_3_1_sign_out_ends_session` | not yet run (needs `E2E_SEED_*` / personal Neon branch); skipped in the 2026-11-26 run because it predates tasks 02/03 |
| US-dashboard-home-3.2 | `test_US_dashboard_home_3_2_after_sign_out_dashboard_redirects[back]` / `[open]` | not yet run (needs `E2E_SEED_*` / personal Neon branch); skipped in the 2026-11-26 run because it predates tasks 02/03 |
| US-dashboard-home-3.3 | `test_US_dashboard_home_3_3_sign_out_ends_only_current_session` | not yet run (needs `E2E_SEED_*` / personal Neon branch); skipped in the 2026-11-26 run because it predates tasks 02/03 |
| US-dashboard-home-1.5 | unit test in task 01 (`dashboard.get-session-throws.test.ts`); not an e2e case | unit test written and passing |
| US-dashboard-home-2.3 | `test_US_dashboard_home_2_3_anonymous_trailing_slash_or_query_is_redirected[/dashboard/]` / `[/dashboard?x=1]` | yes, passes (2027-01-01 against `pnpm start`; `/dashboard/` is first normalised to `/dashboard`, then redirected to `/sign-in`) |
| Extra: task 01 Verification (security) | `test_T01_V1_loader_exposes_only_the_first_name` | passed in the 2026-11-26 local seeded run ([task 01](01-protected-dashboard-route-and-loader.md)); not re-run since the dashboard-home 02/03 changes |
| US-dashboard-home-3.4 (also task 03 Verification, failure) | `test_T03_V1_sign_out_failure_shows_inline_error_and_stays` | not yet run (needs `E2E_SEED_*` / personal Neon branch); skipped in the 2026-11-26 run because it predates tasks 02/03 |

That is 10 written scenarios (1.5 is a unit test; 3.4 is covered by T03_V1) plus 1 extra test. T01_V1 checks that no email, full name, User id or session token leaks into the HTML; T03_V1 checks the inline error when sign-out fails. Task 01 records a local seeded run on 2026-11-26 (85 passed, every signed-in scenario of 1.1 to 1.4, `T01_V1` and 2.2 expired) that covered task 01's 200 page, `no-store`, robots `noindex`, the "Hi there" fallback and the no-leak checks. That run predates the Sign out button (tasks 02 and 03), so 3.1 to 3.4, `T03_V1` and the current 1.1 are still **unverified** here; this task's own run must cover them.

## Verification

- [x] `pytest e2e/dashboard-home -rs` passes locally with no skips, against `pnpm start`, with `E2E_SEED_DATABASE_URL`, `E2E_SEED_NEON_ENDPOINT` and `E2E_BETTER_AUTH_SECRET` pointing at your own Neon developer branch (never the shared `.env` `DATABASE_URL`; see `e2e/README.md`) (not run: product owner accepted the gap on 2027-01-01; run deferred)

## Spec gaps found

Answered in [dashboard-home-feature](../../decisions/dashboard-home-feature.md) and added to the spec as 1.5, 2.3 and 3.4. Only 1.5 (unit test, task 01) and 2.3 (this task) still need tests.

## Run status

2027-01-01, `pnpm build && pnpm start`, `pytest e2e/dashboard-home -q -rs`: 9 passed (5 offline seed-helper tests, 2.1, 2.2[forged], 2.3 x2), 11 skipped as BLOCKED (no `E2E_SEED_*` values). Every scenario now has a test; the seeded ones still need a human run.

2027-01-01, tester run against dev (`E2E_BASE_URL` = the dev URL, headed Chromium): `pytest e2e/dashboard-home -rs` gives 9 passed, 11 skipped as BLOCKED (dev is not a local address, so seeding is refused by design, ADR 0009). The anonymous and forged-cookie cases passed on dev. Task 01's signed-in checks (1.1 to 1.4, `T01_V1`, 2.2 expired) were settled by the 2026-11-26 local seeded run recorded in [task 01](01-protected-dashboard-route-and-loader.md), so they are not re-counted here. Still open in this task: 3.1 to 3.4, `T03_V1` and the 1.1 Sign out check, which need a seeded run.

2026-12-30, `pnpm build && pnpm start`, `pytest e2e/dashboard-home -q -rs`: 7 passed (5 offline seed-helper tests, 2.1, 2.2[forged]), 11 skipped as BLOCKED (no `E2E_SEED_*` values or personal Neon branch in this environment; the shared `DATABASE_URL` must not be used). Verification stays open until a human runs the seeded cases.

2026-12-30 (Node v24.22.2): `pnpm test`, `pnpm lint`, `pnpm typecheck` and `pnpm build` pass. Re-run after review fixes on Node v22.23.5 (unit tests, lint, build only).

Open: the seeded cases for tasks 02 and 03 (3.1 to 3.4, `T03_V1`, 1.1 Sign out check) need a human with a personal Neon branch (`E2E_SEED_*`). Code changes cannot clear the Verification item; the owner must run it or accept the gap here.
