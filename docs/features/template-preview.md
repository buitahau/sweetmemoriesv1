# Feature: template-preview

**Status:** todo
**Side:** front-end
- Preview document builder, the sandboxed iframe panel, and the repo test banning raw injection in app and admin components.
- It relies on `/placeholders/` served by [default-blocks](default-blocks.md) task 04 and has no backend task of its own.

**Mockup:** pending Q-tb-mockups, expected at `../ui/template-preview/` (wizard layout with the preview panel). If shadcn defaults are accepted, the value becomes "none".

Tasks: [../tasks/template-preview/](../tasks/template-preview/) (01 to 03). Depends on [default-blocks](default-blocks.md) tasks 01 and 04, [template-code-checks](template-code-checks.md) tasks 01 and 02. ADRs: [0015](../adr/0015-template-script-checks-and-csp.md), [0016](../adr/0016-template-preview-sandboxed-iframe.md). Open questions: [../decisions/template-preview-adr.md](../decisions/template-preview-adr.md) (Q-tb-preview), [../decisions/template-preview-feature.md](../decisions/template-preview-feature.md) (Q-tb-width).

## Goal

Show a live preview of the Template filled with placeholder data, rendered raw but safely inside a sandboxed iframe.

## Scope

**In scope:** one responsive panel on every step, debounced live updates, scroll to the current Block, an empty state, isolation from the admin app.
**Out of scope:** device width toggles, a public-origin preview, real Photos or User data.

## User stories

**US-template-preview-1: Preview with placeholder data**
- **Story:** As an Admin, I want to see the Template with lorem content while editing, so that I can judge the design before submitting.
- **Scenarios:**
  1. Given a Hero Block and a Gallery Block, When Ada opens Block 1, Then the preview shows the whole Template, with a lorem title, a subtitle and a placeholder cover photo, scrolled to Block 1.
  2. Given Ada changes the Hero CSS to `h1 { color: green }`, When she stops typing, Then within 1 second the preview heading turns green without saving.
  3. Given the Block script `root.textContent = 'from script'`, When previewed, Then the Block's text reads "from script".
  4. Given no Blocks, When previewed, Then the preview reads "Add a Block to see a preview".
  5. Given Block 1 script `function (` (mid-edit) and Block 2 script `root.textContent = 'ok'`, When previewed, Then Block 2 reads "ok".

**US-template-preview-2: Preview cannot reach the app or the Admin's session**
- **Story:** As the product owner, I want Template code in the preview isolated from the admin app, so that a malicious or buggy script cannot act as the Admin.
- **Scenarios:**
  1. Given `try { root.textContent = String(document.cookie) } catch (e) { root.textContent = 'blocked' }`, When previewed, Then the Block reads "blocked" or an empty string, never the session cookie.
  2. Given `fetch('/api/auth/get-session')` (the preview runs unchecked code), When previewed, Then no request from the iframe reaches the server.
  3. Given wrapper CSS `* { display: none }`, When previewed, Then the wizard's Back, Next and Save stay visible.
  4. Given `parent.document.body.innerHTML = ''`, When previewed, Then the admin page is unchanged.
  5. Given `top.location = 'https://evil.example'`, When previewed, Then the admin URL stays on `/admin/templates/<id>/blocks/<blockId>`.
  6. Given markup `<img src="x" onerror="document.title='pwned'">` saved with errors, When previewed, Then the handler does not run (blocked by the CSP).
  7. Given any admin page, When its HTML is inspected, Then Template markup, CSS and scripts appear only inside the iframe `srcdoc`.

## Acceptance criteria

- `sandbox` is exactly `allow-scripts`.
- The `srcdoc` carries the ADR 0015 CSP:
  - one sha256 per script element in `script-src`, with no `'unsafe-inline'` or `'unsafe-eval'`
  - `img-src` is `data:` plus the absolute `SITE_URL` origin with `/placeholders/`
  - `connect-src` and `form-action` are `'none'`
- The preview uses the production renderer and scoper, with a 500 ms debounce.
- No `dangerouslySetInnerHTML` or `innerHTML` in app or admin components.

## References

GrapesJS iframe canvas (https://github.com/GrapesJS/grapesjs), Webstudio iframe notes (https://help.webstudio.is/webstudios-use-of-iframes-and-security-considerations-XlwnMB8HkPgv).
