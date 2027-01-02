# Open questions: template-code-checks

ADRs: ../adr/0013-block-css-scoping-and-containment.md, ../adr/0014-custom-block-markup-checks.md and ../adr/0015-template-script-checks-and-csp.md

Topic: ADR 0013, 0014 and 0015: CSS scoping, markup checks and script checks

### Q-tb-scope: (ADR 0013) How should Block CSS be scoped?

Options:
- Parse and prefix at save time, with an at-rule allowlist (@media, @supports, @keyframes) and no nesting in v1
- Wrap in native @scope by string concatenation
- Shadow DOM per Block

Recommended answer: Parse and prefix with the allowlist: works in every browser, makes breakouts and sibling escapes impossible, and the preview matches production.

Answer: Parse and prefix with the allowlist: works in every browser, makes breakouts and sibling escapes impossible, and the preview matches production. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-containment: (ADR 0013) Block sections get contain: paint, and contain, content-visibility, position: fixed and position on the Block root are rejected. This clips anything painted outside a Block (for example large shadows). Acceptable?

Options:
- Yes, contain every Block (clip outside paint)
- No containment; rely on human review for overlays
- Contain only the wrapper, not each Block

Recommended answer: Contain every Block: it enforces rule 2 for layout as well as selectors, at a small design cost.

Answer: Contain every Block: it enforces rule 2 for layout as well as selectors, at a small design cost. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-script-check: (ADR 0015) What does 'checked' mean for scripts? The recommended option also bans `this`, `style` (use classList instead), sibling and ancestor walking, link writes and click(), so some ordinary code must be rewritten.

Options:
- Strict mode plus global and member allowlists plus member denylist plus hash-based CSP (one hash per script) plus human review
- Denylist only, plus CSP and review
- Human review only
- Each Block in its own sandboxed iframe on public pages

Recommended answer: Strict allowlists plus per-script hash CSP plus review: blocks cookie access, exfiltration, cross-Block reach and redirects without computed keys. The remaining risk (runtime-built keys) is stated and left to review.

Answer: Strict allowlists plus per-script hash CSP plus review: blocks cookie access, exfiltration, cross-Block reach and redirects without computed keys. The remaining risk (runtime-built keys) is stated and left to review. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-libs: (ADR 0015) May scripts load external libraries (for example a slider library from a CDN)?

Options:
- No external libraries in v1
- An allowlist of self-hosted libraries
- Any CDN URL

Recommended answer: None in v1: keeps the CSP strict and avoids third-party requests (same spirit as ADR 0005).

Answer: None in v1: keeps the CSP strict and avoids third-party requests (same spirit as ADR 0005). (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-transform: (ADR 0013) Should `transform`, `translate`, `scale` and negative margins be rejected on scope-root rules? They can move a Block's box over its neighbours.

Options:
- Reject them on scope-root rules
- Allow them and rely on human review

Recommended answer: Allow and rely on human review for now; containment is expected to clip paint, so revisit if review misses overlaps. That assumption must be checked by the task that adds `contain: paint` to the Block wrapper (none does yet; template-code-checks task 01 only scopes CSS).

Status: open.

### Q-tb-script-placement: (ADR 0015) Should `insertAdjacentElement`, `before`, `after` and `replaceWith` be denied? They can place nodes outside the Block root.

Options:
- Deny them in v1
- Allow them and rely on human review

Recommended answer: Allow and rely on human review for now; they are not a read escape. Revisit if review misses misplaced nodes.

Status: open.
