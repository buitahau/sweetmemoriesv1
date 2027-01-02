# 01 CSS scoper with containment

**Status:** in progress (Workers probe open)
**Side:** backend
**Size:** M
**Dependencies:** ADR 0013 accepted ([0013](../../adr/0013-block-css-scoping-and-containment.md))
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [x] Parse; at-rule allowlist (`@media`, `@supports`, top-level `@keyframes` with renamed references); reject every other at-rule
- [x] Reject nesting and `&`
- [x] Prefix every selector in a list
- [x] Mapped roots only in the first compound, followed only by a space or `>`
- [x] Reject mapped roots inside functional pseudo-classes, leading combinators, `:host`, `:host()`, `:host-context()`, `:scope`, `::slotted()` and `::part()`
- [x] Reject `contain`, `content-visibility`, `position: fixed`, `position` on scope-root rules, `behavior`, `-moz-binding`, external `url()`, `image-set()` and `</style`
- [ ] Confirm the parser runs on Workers (open: css-tree `lib/data.js` uses `require('mdn-data/...')`; needs a real `pnpm build && pnpm start` probe through a server route, and an alias to `css-tree/dist/data.js` if `require` fails)

## Verification

- [x] Unit tests, one per case: every scenario of US-template-code-checks-1; `}` breakout; `:root ~ section`, `html + *`, `body ~ div`; `:is(:root) ~ p`, `:not(body) p`; `~ p` and `> p` as leading combinators
- [x] Unit tests, at-rules: `@layer`, `@container`, `@scope`, `@page`, `@property`, `@starting-style`, `@font-face`, `@import`, an unknown at-rule rejected; `@media` nested in `@supports` scoped
- [x] Unit tests, selectors and declarations: `:host`, `:scope`, top-level `&`, a nested rule inside `p { }`; `:is()` and `:where()` lists, comma selectors; `position:fixed` written without a space, `POSITION: FIXED !important`; `:root { position: absolute }` rejected in Block CSS
- [x] Unit tests, urls and text: `url("data:image/png;base64,…")` allowed, `image-set("https://x")` rejected; `</STYLE>` inside a string rejected; keyframes renaming and the `animation` rewrite
- [x] Worker bundle-size check

## Notes

- Implementation: `src/server/templates/css-scope.ts` (`scopeCss(css, scope)`), tests in `css-scope.test.ts`. Uses css-tree 3.
- Workers: NOT yet verified on the real Nitro `cloudflare-module` build. An esbuild browser-platform bundle is plain JS (css-tree `browser` field maps to `dist/data.js`): about 201 KB minified, 57 KB gzip.
- Position is checked against an allowlist (static, relative, absolute, sticky), so `position: var(--x)` is rejected too.
- Scope-root position ban covers any first compound with a mapped root and no following combinator (`body.dark`, `:root:hover`, `html[lang]`). `all` is rejected everywhere.
- Open for ADR 0013: `transform`, `translate`, `scale` and negative margins on scope-root rules can move a Block's box over its neighbours. Currently left to human review.
