# 08 Custom Block fields and markup editor

**Status:** in progress
**Side:** front-end
**Size:** M
**Dependencies:** 06
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] Fields list for `custom` Blocks (name, label, type; add and remove)
- [x] Markup textarea with a hint listing the valid placeholders and where each may appear
- [x] Hidden for built-in Blocks

## Verification

- [x] Vitest: duplicate-name and `Title!` pattern errors; the hint updates (photo fields list `.url` and `.alt`); hidden for Gallery
- [x] E2E: `e2e/template-wizard/test_template_wizard_task08_custom_block_fields.py` (T08-1 to T08-7; the feature spec has no user story for custom Block fields, so cases come from this task). All 8 pass locally against the current suite (`pytest e2e/template-wizard -rs`: 51 passed, 12 BLOCKED by later tasks); screenshots checked. Needs the seed variables, see `docs/infra/local-development.md`.
- [x] e2e re-run locally on the merged commit (9292213) against the built Worker (`pnpm build`, `wrangler dev` on port 3100) and local Postgres: `pytest e2e/template-wizard/test_template_wizard_task08_custom_block_fields.py -rs` 8 passed (T08-1 to T08-7 plus the coverage check)
- [ ] Manual on dev by a person with an admin account: see [Verification on dev](#verification-on-dev-manual-real-admin-account); record who and the result there, then tick this line. T08-1 to T08-7 are local-only (ADR 0009) and skip as BLOCKED on dev

## Verification on dev (manual, real admin account)

The seed helper is local-only (ADR 0009), so the task 08 e2e cases skip as BLOCKED on dev. Verify by hand:

1. Sign in on the dev URL with a Google account whose `user.role` is `admin` (`docs/infra/admin-role.md`). Open a draft Template that has a `custom` Block and go to that Block's step (`/admin/templates/<id>/blocks/<blockId>`).
2. T08-1: click Add field, add a text field (name `title`, label `Title`) and a photo field (name `cover`, label `Cover`). Enter markup `<h2>{{title}}</h2><img src="{{cover.url}}" alt="{{cover.alt}}">`. Save and reload. Both fields and the markup are still there.
3. T08-2: add two fields, remove Field 1, Save, reload. Only the second remains and the hint no longer lists the removed placeholder.
4. T08-3: the Markup hint lists `{{name}}` for a text field and `{{name.url}}` and `{{name.alt}}` for a photo field. Rename a field or change its type and check the hint follows without saving.
5. T08-4: give two fields the name `title`, Save. "Field names must be unique" is shown and nothing is saved (reload to confirm).
6. T08-5: name a field `Title!`, Save. The name pattern error is shown and nothing is saved.
7. T08-6: open a Gallery (built-in) Block. There is no Fields list, no Markup editor and no Add field button.
8. T08-7: open a Template that is in review with a custom Block that has a field. Fields and markup are shown read-only, with no Add field or Remove field buttons.
9. 375px layout: set the browser width to 375px and open the custom Block step. The Fields list, the Add field button, the markup textarea and the hint fit without horizontal scroll, and each field row stacks so name, label and type stay readable.
10. Keyboard focus order: with Tab only, focus moves Block name, classes, CSS, script, then each field (name, label, type, Remove), Add field, markup textarea, and then Back, Next and Save. The focus ring is visible on every stop and the order matches the visual order.
11. Signed out, the Block URL redirects to `/sign-in` (already confirmed anonymously by the tester at desktop, tablet and mobile widths).

Owner: the maintainer with an admin account on dev (open item: assign a name here). Result: not yet done on dev (local e2e passed, see Verification). Record who ran these steps, the date and the outcome here.
