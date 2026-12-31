# ADR 0010: Admin role and the Template management surface

## Status

proposed

Open questions: [../decisions/admin-access-adr.md](../decisions/admin-access-adr.md)

## Context

Templates are admin-authored, but nothing marks a User as an Admin. The requirement places Template management "in the dashboard". The Admin surface shares the app host and its login cookie ([ADR 0008](0008-login-session-cookie-scope-and-app-origin.md)).

Options:

1. **`role` column on `user`** (`'user'` by default, or `'admin'`), granted by a documented SQL statement or script, and checked by a server guard. Durable and easy to seed for e2e ([ADR 0009](0009-e2e-signed-in-state-without-real-google.md)). Costs one migration and a manual grant step.
2. **`ADMIN_EMAILS` env allowlist.** No migration. Costs per-environment secrets, silent loss of access when an email changes, and a role that is invisible in data.
3. **Better Auth admin plugin.** Ready-made roles. Adds ban, impersonation and user-management endpoints: more attack surface than we need.

## Decision

Option 1.

- **Routes:**
  - `/admin` (minimal index)
  - `/admin/templates`
  - `/admin/templates/new/details`
  - `/admin/templates/$templateId/details`
  - `/admin/templates/$templateId/wrapper`
  - `/admin/templates/$templateId/blocks/$blockId`
  - Both parameters are UUIDs.
- **Not found:** an unknown or malformed `$templateId` or `$blockId` renders the not-found page (404), for Admins too.
- **Dashboard link:** `/dashboard` shows a "Templates" link only when `role = 'admin'`.
- **Access:** anonymous visitors go to `/sign-in`. A signed-in non-admin gets a 404. All admin pages are `no-store` and `noindex`.

## Consequences

- Easier: one guard shared by future admin features.
- Harder: the grant procedure must be documented, and every admin server function calls the guard, with a unit test per function.

Related: feature [admin-access](../features/admin-access.md), tasks [admin-access](../tasks/admin-access/).
