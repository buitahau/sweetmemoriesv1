# ADR 0012: Block field definitions, markup syntax and rendering

## Status

accepted

Open questions: [../decisions/template-wizard-adr.md](../decisions/template-wizard-adr.md) (Q-tb-syntax)

## Context

Built-in Blocks have code-owned markup. Custom Blocks (including Hero) define fields and markup. Users will later fill those fields with untrusted text, and where a value lands decides what it can do. The same renderer must serve the preview and the future public page.

Options:

1. **Logic-less placeholders in restricted positions**, rendered by a small pure TypeScript function to an HTML string. Smallest surface, and it runs on Workers and in the browser.
2. **Liquid** (`liquidjs`, as in Shopify). Loops and conditions, but more power and surface, plus a new dependency.
3. **Admin-authored JSX.** Rejected: executes Admin code on our servers.

## Decision

Option 1.

- **Syntax:**
  - `{{<field>}}` for `text` and `longText` fields.
  - `{{<photoField>.url}}` and `{{<photoField>.alt}}` for photo fields.
  - There is no raw or unescaped form.
- **Allowed positions** (enforced by [ADR 0014](0014-custom-block-markup-checks.md)):
  - text and alt placeholders in element text content only
  - `{{<photo>.url}}` only as the entire value of a double-quoted `src` on `<img>`
  - `{{<photo>.alt}}` only inside a double-quoted `alt` on `<img>`
  - Anywhere else is a save error.
- **Escaping:**
  - Text: `& < >`. `longText` turns newlines into `<br>` after escaping.
  - Attributes: `& < > " '`.
  - Photo URLs: substituted only when the value is a relative path under the placeholder or photo prefix, or an `https:` URL on an allowlisted photo origin (none in v1). Anything else becomes `""`.
- **Classes:** must match `^[A-Za-z0-9_:/\-\[\]\.#%]+( [A-Za-z0-9_:/\-\[\]\.#%]+)*$`, up to 300 characters, and are also attribute-escaped.
- **Links:** the renderer adds `rel="noopener noreferrer nofollow"` to every `<a>`.
- **Output structure:**
  - `<div data-sm-template class="…">` contains, per Block in `position` order, `<section data-sm-block="<blockId>" class="…"><div data-sm-root>…markup…</div></section>`.
  - The `section` is the CSS scope and containment box.
  - The inner `div[data-sm-root]` is passed to the Block script as `root`, so DOM insertion methods on `root` (`before`, `after`, `replaceWith`) stay inside the Block.
- **Styles and scripts:**
  - CSS: the compiled CSS in one `<style>`.
  - Scripts: one `<script>` per script (the wrapper first, then Blocks in order), each hashed separately ([ADR 0015](0015-template-script-checks-and-csp.md)). A syntax error in one Block stops only that Block.
- **Unknown placeholders:** rejected at save, and rendered as `""` at render time (defence in depth).

## Consequences

- Easier: one pure, testable renderer. User text cannot become a script or a link.
- Harder: no loops, and no User-supplied links in v1 (Q-tb-field-types in [../decisions/default-blocks-feature.md](../decisions/default-blocks-feature.md)).

## References

Puck fields and render (https://github.com/puckeditor/puck), Shopify section schema (https://shopify.dev/docs/storefronts/themes/architecture/sections/section-schema), Silex static output (https://github.com/silexlabs/Silex).

Related: features [default-blocks](../features/default-blocks.md), [template-wizard](../features/template-wizard.md).
