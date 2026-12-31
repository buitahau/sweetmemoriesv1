# Feature: admin-access

**Status:** todo
**Side:** both
- backend: `role` column, `requireAdmin` guard, minimal `/admin` layout and index, grant procedure, e2e admin seeding.
- front-end: the "Templates" link on `/dashboard`.

**Mockup:** none (one link on the existing dashboard).

Tasks: [../tasks/admin-access/](../tasks/admin-access/) (01 to 05). Depends on [dashboard-home](dashboard-home.md), [google-sign-in](google-sign-in.md). ADR: [0010](../adr/0010-admin-role-and-template-surface.md). Open questions: [../decisions/admin-access-adr.md](../decisions/admin-access-adr.md) (Q-tb-who, Q-tb-admin-id, Q-tb-route, Q-tb-nonadmin).

## Goal

Identify Admins, guard `/admin`, and show a Templates link on the dashboard to Admins only.

## Scope

**In scope:** `user.role`, the server guard on `/admin/*` and on Template server functions, grant and revoke, admin seeding for e2e, the dashboard link.
**Out of scope:** a UI for managing Admins, the Better Auth admin plugin, other admin pages.

## User stories

**US-admin-access-1: An Admin reaches Template management from the dashboard**
- **Story:** As an Admin, I want a Templates link on my dashboard, so that I can manage Templates.
- **Scenarios:**
  1. Given a signed-in User "Ada Admin" with role admin, When she opens `/dashboard`, Then a link "Templates" to `/admin/templates` is visible.
  2. Given a signed-in User "Sam Tester" with role user, When he opens `/dashboard`, Then no "Templates" link is in the HTML.
  3. Given a newly signed-up User, When they open `/dashboard`, Then there is no Templates link.

**US-admin-access-2: Non-admins cannot reach the Admin surface**
- **Story:** As the product owner, I want admin pages and actions restricted to Admins, so that only Admins author Templates.
- **Scenarios:**
  1. Given a fresh browser, When it opens `/admin` or `/admin/templates`, Then it is redirected to `/sign-in`, with no admin content in the response.
  2. Given signed-in Sam (role user), When he opens `/admin/templates`, Then he sees the not-found page (404), and no Template names appear.
  3. Given signed-in Sam, When he calls the list or save Template server function directly, Then it fails with a forbidden error and nothing changes in the database. (The submit function is covered by US-template-wizard-5.7.)
  4. Given signed-in Ada, When she opens `/admin`, Then the status is 200, `Cache-Control` contains `no-store`, and a robots meta contains `noindex`.
  5. Given Ada's role is changed to user while she is signed in, When she next opens `/admin/templates`, Then she sees the not-found page.

## Acceptance criteria

- `user.role` exists with default `user`. Grant and revoke are documented.
- Every `/admin/*` route and every Template server function checks the role on the server.
- Anonymous visitors go to `/sign-in`, non-admins get a 404, and admin pages are `no-store` and `noindex`.
- The dashboard link is shown to Admins only, and the loader exposes only an `isAdmin` boolean.
