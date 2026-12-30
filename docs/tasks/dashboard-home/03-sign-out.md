# 03 Sign out

**Status:** in-progress (manual check pending; the dev test closes it)
**Side:** front-end
**Size:** S
**Dependencies:** [02](02-minimal-dashboard-page.md), [google-sign-in 04](../google-sign-in/04-better-auth-server-and-api-route.md)
**Feature spec:** [dashboard-home](../../features/dashboard-home.md)
**Mockup:** none

## Checklist

- [x] The "Sign out" button calls the Better Auth client `signOut()`, then navigates to `/` (Q-signout)
- [x] A failure shows a short inline error and keeps the User on the page

## Verification

- [x] Vitest with a mocked client: the call happens once, then navigation goes to `/`; a rejected call shows the error
- [ ] Manual: after sign-out the cookie is gone in DevTools and `/dashboard` redirects to `/sign-in`

## Where signed-in scenarios are verified

Dev has no signed-in session for automated tests: Google sign-in needs real credentials, and the seed helper refuses a non-local `E2E_BASE_URL` on purpose ([ADR 0009](../../adr/)). The dev tester therefore reports every signed-in case of this ticket (`test_US_dashboard_home_3_1`, `3_2`, `3_3`, `test_T03_V1`) as BLOCKED. Verify them locally instead: run `e2e/dashboard-home` against `pnpm start` with the seed variables from `e2e/README.md` (own Neon developer branch, never dev or production) and confirm zero BLOCKED skips, or do the manual DevTools check on dev with a real Google sign-in. A safe dev-only test-user path, if wanted, needs a new decision.
