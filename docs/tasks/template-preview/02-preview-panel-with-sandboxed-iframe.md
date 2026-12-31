# 02 Preview panel with a sandboxed iframe

**Status:** todo
**Side:** front-end
**Size:** M
**Dependencies:** 01, [template-wizard 03](../template-wizard/03-wizard-shell-and-routing.md), Q-tb-mockups
**Feature spec:** [template-preview](../../features/template-preview.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/template-preview/`)

## Checklist

- [ ] Panel with `<iframe sandbox="allow-scripts" srcdoc>`
- [ ] 500 ms debounce
- [ ] Empty state, fixed or resizable height
- [ ] Repo test banning `dangerouslySetInnerHTML` and `innerHTML` in app and admin components

## Verification

- [ ] Vitest: `sandbox` is exactly `allow-scripts`, the update fires after the debounce, the empty state shows
- [ ] The ban test fails on a planted fixture and passes on the real code
- [ ] Manual: the US-template-preview-2 scripts cannot read the cookie, change the admin page or navigate it
