# 01 CSS scoper with containment

**Status:** todo
**Side:** backend
**Size:** M
**Dependencies:** ADR 0013 accepted ([0013](../../adr/0013-block-css-scoping-and-containment.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [ ] Parse; at-rule allowlist (`@media`, `@supports`, top-level `@keyframes` with renamed references); reject every other at-rule
- [ ] Reject nesting and `&`
- [ ] Prefix every selector in a list
- [ ] Mapped roots only in the first compound, followed only by a space or `>`
- [ ] Reject mapped roots inside functional pseudo-classes, leading combinators, `:host`, `:host()`, `:host-context()`, `:scope`, `::slotted()` and `::part()`
- [ ] Reject `contain`, `content-visibility`, `position: fixed`, `position` on scope-root rules, `behavior`, `-moz-binding`, external `url()`, `image-set()` and `</style`
- [ ] Confirm the parser runs on Workers

## Verification

- [ ] Unit tests, one per case: every scenario of US-template-code-checks-1; `}` breakout; `:root ~ section`, `html + *`, `body ~ div`; `:is(:root) ~ p`, `:not(body) p`; `~ p` and `> p` as leading combinators
- [ ] Unit tests, at-rules: `@layer`, `@container`, `@scope`, `@page`, `@property`, `@starting-style`, `@font-face`, `@import`, an unknown at-rule rejected; `@media` nested in `@supports` scoped
- [ ] Unit tests, selectors and declarations: `:host`, `:scope`, top-level `&`, a nested rule inside `p { }`; `:is()` and `:where()` lists, comma selectors; `position:fixed` written without a space, `POSITION: FIXED !important`; `:root { position: absolute }` rejected in Block CSS
- [ ] Unit tests, urls and text: `url("data:image/png;base64,…")` allowed, `image-set("https://x")` rejected; `</STYLE>` inside a string rejected; keyframes renaming and the `animation` rewrite
- [ ] Worker bundle-size check
