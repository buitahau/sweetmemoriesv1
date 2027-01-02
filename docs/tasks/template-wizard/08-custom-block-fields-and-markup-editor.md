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
