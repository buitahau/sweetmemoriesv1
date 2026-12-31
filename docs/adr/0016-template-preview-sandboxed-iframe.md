# ADR 0016: Preview rendering ("dangerous mode" confinement)

## Status

accepted

Open questions: [../decisions/template-preview-adr.md](../decisions/template-preview-adr.md) (Q-tb-preview)

## Context

The requirement wants raw injection. Done in the admin page, a script would run on the app origin with the Admin's cookie (`/api/auth/*`), and the CSS would restyle the admin UI.

Options:

1. **Sandboxed `srcdoc` iframe.**
   - Setup: `sandbox="allow-scripts"`, without `allow-same-origin`, `allow-top-navigation`, `allow-popups` or `allow-forms`. That gives an opaque origin, and the iframe cannot navigate the admin page.
   - CSP `<meta>` per [ADR 0015](0015-template-script-checks-and-csp.md), with `img-src` naming the absolute `SITE_URL` origin plus `/placeholders/` ([ADR 0006](0006-per-environment-site-url-and-indexing.md)). Placeholder paths are rewritten to absolute URLs.
   - Built client-side from the form state with the shared renderer and placeholder data (the GrapesJS canvas approach).
2. **An iframe on the cookie-free public origin.** Best fidelity, but the origin does not exist yet.
3. **`dangerouslySetInnerHTML` in the admin page.** Rejected: exposes the Admin's session.

## Decision

Option 1 now, then Option 2 once the public origin exists (a superseding ADR). `dangerouslySetInnerHTML` and `innerHTML` are banned in app and admin components, enforced by a repo test.

## Consequences

- Easier: safe even for unchecked, mid-edit scripts.
- Harder:
  - A future app CSP must allow `srcdoc` frames.
  - The iframe needs a fixed or resizable height.
  - `SITE_URL` must be correct per environment, or placeholder photos are blocked.

## References

GrapesJS iframe canvas (https://github.com/GrapesJS/grapesjs), Webstudio builder iframes (https://help.webstudio.is/webstudios-use-of-iframes-and-security-considerations-XlwnMB8HkPgv).

Related: feature [template-preview](../features/template-preview.md).
