# 01 Template definition validator

**Status:** done
**Side:** backend
**Size:** M
**Dependencies:** ADR 0011, 0012 accepted
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** none

## Checklist

- [x] Pure module: name (1 to 80), description (0 to 500), wrapper, Blocks
- [x] Blocks: known `type`, unique UUID `id`, contiguous `position`, `name` 1 to 60, at most 20
- [x] Classes: token pattern and 300-character cap
- [x] Fields: unique, pattern-valid `name`, `label` 1 to 60, allowed type
- [x] Size limits for CSS, script and markup
- [x] Errors by field path

## Verification

- [x] Boundary tests: 80/81 characters, 500/501, 20/21 Blocks, 300/301 class characters, 20 KB / 20 KB + 1
- [x] Unit tests: class value `x" onmouseover="a` rejected, unknown type, duplicate field names, field name `Title!` rejected, a valid full example

## Summary

**Built:** pure Template definition validator (name, description, wrapper, Blocks, classes, fields, size limits) returning errors by field path. Backend only, no route caller yet. Covered by boundary and unit tests.

**PRs:** [#227](https://github.com/buitahau/sweetmemoriesv1/pull/227) (merge 66f465b).

**Test on dev: PASS with BLOCKED e2e cases.** Unit, typecheck and lint green; dev is current. Curl and a ticket-level UI walkthrough do not apply (no route caller). Of 27 dev e2e cases in the two existing admin suites, 10 passed and 17 are BLOCKED (signed-in seeding is local-only). The anonymous admin redirect was verified headed (Chromium) at desktop and mobile widths with no console errors or failed requests. Wizard stories cannot be tested until tasks 02 to 11 land.

**Evidence (tester machine, not committed):** `/tmp/sm-tester-20270101/shots/desktop-1-admin-templates-anon.png`, `/tmp/sm-tester-20270101/shots/mobile-1-admin-templates-anon.png`, `/tmp/sm-tester-20270101/anon_walk.py`, `/tmp/sm-tester-20270101/headed_plugin.py`.

**Fix cycles:** 0.
