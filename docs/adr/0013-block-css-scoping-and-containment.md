# ADR 0013: Block CSS scoping and containment

## Status

accepted

Open questions: [../decisions/template-code-checks-adr.md](../decisions/template-code-checks-adr.md) (Q-tb-scope, Q-tb-containment)

## Context

Rule 2 ([RULES.md](../architecture/RULES.md)) says each Block's CSS is scoped to that Block. Admin CSS must not match elements outside its Block (or outside the wrapper, for wrapper CSS), must not paint outside its Block, and must not load external resources. The rewrite must not create new ways out, such as sibling combinators after a mapped root, or unscoped at-rules.

Options:

1. **Parse, validate and prefix at save time, plus paint containment** (css-tree, verified on Workers through its prebuilt bundle). Costs one dependency and a thorough test suite, and some valid CSS is rejected.
2. **Native `@scope` by string concatenation.** No parser, but a `}` breaks out, older browsers apply the CSS unscoped, and nothing is contained.
3. **Shadow DOM per Block.** Strong isolation, but the wrapper cannot style Blocks and server rendering is awkward.

## Decision

Option 1, with these rules:

- **At-rule allowlist:**
  - Allowed: `@media` and `@supports` (with their contents scoped recursively), and top-level `@keyframes` (name suffixed per Block, with `animation` and `animation-name` references rewritten).
  - Every other at-rule is an error: `@import`, `@layer`, `@container`, `@scope`, `@page`, `@property`, `@starting-style`, `@font-face`, `@namespace`, `@charset`, `@counter-style`, `@font-feature-values`, and unknown ones.
- **Nesting:** nested style rules (CSS nesting, any `&`) are an error in v1.
- **Selector prefixing:** every selector in a list (including inside `:is()` and `:where()` lists at top level) is prefixed with `[data-sm-block="<id>"] ` (wrapper: `[data-sm-template] `).
- **Mapped roots:** `:root`, `html` and `body` may appear only in the first compound of a selector, which is then replaced by the scope element (`body.dark p` becomes `[data-sm-block="id"].dark p`).
  - The combinator right after a mapped root must be a descendant (space) or child (`>`) combinator. `~` and `+` are errors.
  - A mapped root inside any functional pseudo-class (`:is`, `:where`, `:not`, `:has`) is an error.
- **Other selector errors:** a selector that starts with a combinator (`~ p`, `+ p`, `> p`), and `:host`, `:host()`, `:host-context()`, `:scope`, `::slotted()` and `::part()`.
- **Declarations rejected:**
  - `contain`, `content-visibility`, `position: fixed` (any spacing or case, with or without `!important`)
  - `position` of any value in Block CSS rules whose selector targets the scope element itself (a mapped root alone)
  - `behavior`, `-moz-binding`
- **URLs:** `url()` is allowed only for `data:image/png|jpeg|gif|webp` and the app placeholder path. `image-set()` and `-webkit-image-set()` are rejected.
- **Text:** the text `</style` (any case) is rejected.
- **Base rule from the renderer:** `[data-sm-block] { contain: paint !important; position: relative !important; isolation: isolate !important; }`. No Admin CSS can turn containment off, because `contain` is rejected everywhere.
- **Storage:** raw `css` is kept for editing and `compiledCss` for rendering, both inside `definition` ([ADR 0011](0011-template-data-model-and-lifecycle.md)).

## Consequences

- Easier: the guarantees hold in every browser, and the preview equals production.
- Harder: no `@import`, `@font-face`, `@layer`, `@container`, nesting or fixed positioning in v1, so error messages must be clear. Paint outside a Block (large shadows) is clipped (Q-tb-containment).
- Left to human review: visual abuse inside a Block's own box, and the wrapper laying out Blocks in misleading ways (wrapper layout is legitimate design).

## References

GrapesJS per-component styling in an iframe canvas (https://github.com/GrapesJS/grapesjs), css-tree (https://github.com/csstree/csstree).

Related: feature [template-code-checks](../features/template-code-checks.md).
