# Open questions: template-preview

ADRs: ../adr/0016-template-preview-sandboxed-iframe.md

Topic: ADR 0016: Preview rendering (dangerous mode confinement)

### Q-tb-preview: How should the preview render the raw HTML, CSS and script?

Options:
- Sandboxed srcdoc iframe (allow-scripts only) with hash-based CSP
- Iframe on the cookie-free public origin (not built yet)
- dangerouslySetInnerHTML in the admin page

Recommended answer: Sandboxed srcdoc iframe now: safe even for unchecked scripts. Move to the public origin later.

Answer: Sandboxed srcdoc iframe now: safe even for unchecked scripts. Move to the public origin later. (accepted as recommended, 2026-12-31)

Status: answered.
