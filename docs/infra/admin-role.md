# Granting and revoking Admin

How to make a User an Admin (and undo it). Why the role lives in a `role` column: [ADR 0010](../adr/0010-admin-role-and-template-surface.md). Feature: [admin-access](../features/admin-access.md).

There is no UI for this (out of scope). The role is never writable from request input; you change it with SQL on the database you own. The guard reads the role fresh on every request, so a change applies on the User's next request without signing out.

## Before you start

- The person must have signed in once (the User row is created by Google sign-in).
- Use the right database: your own Neon branch locally, the shared `dev` branch for the dev Worker (see [dev-environment.md](dev-environment.md)). Take the connection string from your `.env` or the Neon console; never paste it into commits, issues or chat.
- `user.role` is `'user'` (default) or `'admin'`. Match on `email` case-insensitively (it is unique, but casing may differ from what you type).

## Grant

```sql
UPDATE "user" SET role = 'admin' WHERE lower(email) = lower('ada@example.com') RETURNING id, email, role;
```

Run it with `psql "$DATABASE_URL" -c '...'` or the Neon SQL editor. Exactly one row must come back; zero rows means the email is wrong or the person has not signed in yet.

## Revoke

```sql
UPDATE "user" SET role = 'user' WHERE lower(email) = lower('ada@example.com') RETURNING id, email, role;
```

After a revoke, `/admin/*` answers 404 to that User on the next request.

## List current Admins

```sql
SELECT id, email FROM "user" WHERE role = 'admin' ORDER BY email;
```

## Verify locally

1. `pnpm dev`, sign in with Google at `http://localhost:3000/sign-in`.
2. Grant your email (above). Open `/admin`: you see the Admin page (200).
3. Revoke. Reload `/admin`: the not-found page (404).

## e2e seeding

e2e tests never grant real Users. `helpers.seed_signed_in_session(base_url, role="admin")` in `e2e/helpers.py` inserts a throwaway Admin User (`e2e-user-...`) with a Session, and the `seed(role="admin")` fixture in `e2e/conftest.py` wraps it with cleanup. `helpers.set_role` flips a seeded User's role mid-test. Both use the [ADR 0009](../adr/0009-e2e-signed-in-state-without-real-google.md) guard: a local server and a local or allow-listed Neon developer branch only, so they refuse the dev Worker's and production databases. See `e2e/README.md`, "Session seeding".
