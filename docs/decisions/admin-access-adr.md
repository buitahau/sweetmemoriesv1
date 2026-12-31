# Open questions: admin-access

ADRs: ../adr/0010-admin-role-and-template-surface.md

Topic: ADR 0010: Admin role and the Template management surface

### Q-tb-who: The requirement says 'the user' manages Templates in the dashboard, but CLAUDE.md says Templates are admin-authored. Who may create and edit Templates?

Options:
- Admins only (link on the dashboard for Admins)
- Any signed-in User
- Any User, but every Template goes through Admin review

Recommended answer: Admins only: matches the domain model and the review-queue rule, with no change to CLAUDE.md.

Answer: Admins only: matches the domain model and the review-queue rule, with no change to CLAUDE.md. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-admin-id: How should Admins be identified?

Options:
- role column on user, granted by SQL or a script
- ADMIN_EMAILS env allowlist
- Better Auth admin plugin

Recommended answer: role column: durable, easy to seed in e2e tests, and no extra auth endpoints.

Answer: role column: durable, easy to seed in e2e tests, and no extra auth endpoints. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-route: Where do the Template pages live?

Options:
- /admin/templates, linked from /dashboard for Admins
- /dashboard/templates, guarded by role

Recommended answer: /admin/templates: ARCHITECTURE.md defines a separate Admin surface, and the review queue will fit there.

Answer: /admin/templates: ARCHITECTURE.md defines a separate Admin surface, and the review queue will fit there. (accepted as recommended, 2026-12-31)

Status: answered.

### Q-tb-nonadmin: What should a signed-in non-admin see at /admin/templates?

Options:
- Not-found page (404)
- Redirect to /dashboard
- 403 Forbidden page

Recommended answer: 404: it does not reveal that the admin area exists.

Answer: 404: it does not reveal that the admin area exists. (accepted as recommended, 2026-12-31)

Status: answered.
