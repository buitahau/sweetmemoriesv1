# 04 Placeholder data and photos

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** none

## Checklist

- [x] Deterministic lorem per field type and per built-in type
- [x] 9 small photos served under `/placeholders/`

## Verification

- [x] Unit tests: deterministic output, every URL under `/placeholders/`
- [x] Build check: `GET /placeholders/1.jpg` returns 200 from the Worker build

## Summary

- **Built:** backend-only placeholder data and 9 bundled photos served under `/placeholders/1..9.jpg` (deterministic lorem per field type and per built-in type; every photo URL is same-origin). No route or UI beyond the static files.
- **PRs:** [#256](https://github.com/buitahau/sweetmemoriesv1/pull/256) (merge commit `80a1263`).
- **Tested on dev (PASS for the testable scope):** `pnpm test` 66 files, 810 tests passed; typecheck and lint clean. `GET /placeholders/1..9.jpg` all 200 `image/jpeg`, `cache-control: public, max-age=604800`, no `Set-Cookie`; `/placeholders/10.jpg` 404; `POST` 405; `GET /` no `Set-Cookie`. Task e2e (`e2e/default-blocks`, headed): 43 passed, 11 skipped as blocked (picker task 05, preview panel, markup checker). Headed browser walkthrough at 1280x900, 768x1024 and 390x844: all 9 images loaded with alt text, no broken images, no console errors or failed requests. deploy-dev run 53254662648 succeeded on `80a1263`; `/api/health` returned 200. Picker and preview panel stories not verified (not built yet).
- **Evidence:** `/tmp/tester-04/e2e-default-blocks.log`, `/tmp/tester-04/walkthrough.py`, `/tmp/tester-04/probe_headed.py`, `/tmp/tester-04/plugin/headed_plugin.py`, `/tmp/tester-04/shots/` (walkthrough and probe screenshots), `/tmp/tester-04/photos/` (curl downloads).
- **Fix cycles:** 0.
