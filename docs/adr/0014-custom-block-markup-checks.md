# ADR 0014: Markup checks for custom Blocks

## Status

accepted

Open questions: none of its own. See [../decisions/template-code-checks-adr.md](../decisions/template-code-checks-adr.md) and [../decisions/template-wizard-adr.md](../decisions/template-wizard-adr.md) (Q-tb-syntax).

## Context

Markup could smuggle in script or unchecked links (`<script>`, `on*=`, `javascript:` URLs, `<iframe>`). Placeholders in unsafe positions could do the same with User text later.

Options:

1. **An allowlist checker that rejects at save time** (parse5 or htmlparser2, verified on Workers and in Vitest).
2. **Strip silently** (DOMPurify-style). The Admin sees different output than they wrote, and it needs a DOM.
3. **No check.** Rejected: it bypasses rule 3.

## Decision

Option 1.

- **Allowed tags (complete list):** `div`, `span`, `p`, `h1`, `h2`, `h3`, `h4`, `h5`, `h6`, `section`, `article`, `header`, `footer`, `figure`, `figcaption`, `blockquote`, `q`, `cite`, `ul`, `ol`, `li`, `dl`, `dt`, `dd`, `strong`, `em`, `b`, `i`, `u`, `s`, `small`, `mark`, `sub`, `sup`, `br`, `hr`, `time`, `abbr`, `a`, `img`.
  - **Media is `img` only** in v1. `video`, `audio`, `picture`, `source`, `track` and `canvas` are rejected, together with every tag not listed (including `script`, `style`, `iframe`, `object`, `embed`, `base`, `meta`, `link`, `form`, `input`, `button`, `dialog`, `svg`, `math` and `template`).
- **Allowed attributes (complete list):**
  - `class`: must match the token pattern ([ADR 0012](0012-block-fields-markup-and-rendering.md)).
  - `id`: must match `^[A-Za-z][A-Za-z0-9_-]{0,63}$`.
  - `title`, `role`, `data-*`, `aria-*`
  - `alt` (img), `src` (img), `width` and `height` (img, digits only)
  - `href` (a), `datetime` (time)
- **Rejected attributes:** every other attribute, explicitly including `on*`, `style`, `target`, `rel` (the renderer sets it), `srcset`, `sizes`, `poster`, `popover`, `formaction`, `srcdoc` and `loading`.
- **URL values,** checked after the parser has decoded entities and trimmed whitespace:
  - static `href`: relative, `#…`, `https:` or `mailto:` only
  - static `src`: the app placeholder or photo path only
  - any other scheme is an error
- **Additional rules (checker behavior, recorded for the renderer, builder UI and e2e):**
  - HTML comments are rejected.
  - Protocol-relative `href` values (`//host`, `\\host`) are rejected.
  - Static `src` must stay under `/placeholders/` after the URL is resolved, so `..`, `%2e%2e` and `.%2e` are rejected.
  - Duplicate attributes are rejected (`Duplicate attribute X`), because parsers disagree on which copy wins.
- **Placeholders:**
  - only in the ADR 0012 positions, with double-quoted attributes
  - must reference an existing field of the right type (`.url` and `.alt` on photo fields only)
  - never inside tag or attribute names
  - strict grammar `{{name}}` / `{{name.url}}` / `{{name.alt}}`: no spaces, no extra braces

## Consequences

- Easier: all executable code is in the script field, and User values can reach only text and image positions.
- Harder: one more parser and an allowlist to maintain. New tags need a new ADR or an amendment.

## References

Webstudio HTML Embed as the unchecked counter-example (https://docs.webstudio.is/university/core-components/html-embed), parse5 (https://github.com/inikulin/parse5), htmlparser2 (https://github.com/fb55/htmlparser2).

Related: feature [template-code-checks](../features/template-code-checks.md).
