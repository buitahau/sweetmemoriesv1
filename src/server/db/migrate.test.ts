import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Runs the real committed migration against an in-process Postgres (PGlite),
// so we know Postgres actually accepts the SQL and that re-running is a no-op.
describe('migrations on Postgres', () => {
  const folder = join(process.cwd(), 'drizzle')
  let client: PGlite
  let db: ReturnType<typeof drizzle>

  beforeAll(async () => {
    client = new PGlite()
    db = drizzle(client)
    await migrate(db, { migrationsFolder: folder })
    await migrate(db, { migrationsFolder: folder })
  })

  afterAll(async () => {
    await client.close()
  })

  it('creates the auth tables and the template table', async () => {
    const { rows } = await client.query<{ table_name: string }>(
      `select table_name from information_schema.tables
       where table_schema = 'public' order by table_name`,
    )
    expect(rows.map((r) => r.table_name)).toEqual([
      'account',
      'session',
      'template',
      'user',
      'verification',
    ])
  })

  it('is idempotent: a second run leaves exactly three applied migrations', async () => {
    const { rows } = await client.query(
      'select * from drizzle.__drizzle_migrations',
    )
    expect(rows).toHaveLength(3)
  })

  it('defaults a new user to role user', async () => {
    await client.query(
      `insert into "user" (id, name, email) values ('u-role', 'R', 'role@example.com')`,
    )
    const { rows } = await client.query<{ role: string }>(
      `select role from "user" where id = 'u-role'`,
    )
    expect(rows[0].role).toBe('user')
  })

  it('rejects a null role', async () => {
    await expect(
      client.query(
        `insert into "user" (id, name, email, role) values ('u-null', 'N', 'null@example.com', null)`,
      ),
    ).rejects.toThrow()
  })

  it.each(['superuser', 'Admin', 'admn', ''])(
    'rejects role %j at the database (user_role_check)',
    async (role) => {
      await expect(
        client.query(
          `insert into "user" (id, name, email, role) values ($1, 'X', $2, $3)`,
          [`u-bad-${role}`, `bad-${role}@example.com`, role],
        ),
      ).rejects.toThrow(/user_role_check/)
    },
  )

  it('accepts role admin', async () => {
    await client.query(
      `insert into "user" (id, name, email, role) values ('u-adm', 'A', 'adm@example.com', 'admin')`,
    )
  })

  it('rejects a duplicate user email', async () => {
    const ins = (id: string) =>
      client.query(
        `insert into "user" (id, name, email) values ($1, 'A', 'dup@example.com')`,
        [id],
      )
    await ins('u-dup-1')
    await expect(ins('u-dup-2')).rejects.toThrow(/user_email_unique/)
  })

  it('cascades user deletion to sessions and accounts', async () => {
    await client.query(
      `insert into "user" (id, name, email) values ('u-casc', 'B', 'casc@example.com')`,
    )
    await client.query(
      `insert into session (id, expires_at, token, updated_at, user_id)
       values ('s1', now(), 'tok-1', now(), 'u-casc')`,
    )
    await client.query(
      `insert into account (id, account_id, provider_id, user_id, updated_at)
       values ('a1', 'g1', 'google', 'u-casc', now())`,
    )
    await client.query(`delete from "user" where id = 'u-casc'`)
    const s = await client.query(
      `select 1 from session where user_id = 'u-casc'`,
    )
    const a = await client.query(
      `select 1 from account where user_id = 'u-casc'`,
    )
    expect(s.rows).toHaveLength(0)
    expect(a.rows).toHaveLength(0)
  })

  it('rejects a session for a missing user', async () => {
    await expect(
      client.query(
        `insert into session (id, expires_at, token, updated_at, user_id)
         values ('s2', now(), 'tok-2', now(), 'nobody')`,
      ),
    ).rejects.toThrow()
  })

  // The exact SQL from docs/infra/admin-role.md, run against the migrated schema.
  describe('admin-role.md grant and revoke SQL', () => {
    const grant = (email: string) =>
      client.query<{ id: string; email: string; role: string }>(
        `UPDATE "user" SET role = 'admin' WHERE lower(email) = lower('${email}') RETURNING id, email, role;`,
      )
    const revoke = (email: string) =>
      client.query<{ id: string; email: string; role: string }>(
        `UPDATE "user" SET role = 'user' WHERE lower(email) = lower('${email}') RETURNING id, email, role;`,
      )
    const listAdmins = () =>
      client.query<{ id: string; email: string }>(
        `SELECT id, email FROM "user" WHERE role = 'admin' ORDER BY email;`,
      )

    it('grants, lists, revokes and ignores unknown emails', async () => {
      await client.query(
        `insert into "user" (id, name, email) values ('u-grant', 'G', 'Grant.Me@Example.com')`,
      )

      const granted = await grant('grant.me@example.com')
      expect(granted.rows).toHaveLength(1)
      expect(granted.rows[0].role).toBe('admin')

      const admins = await listAdmins()
      expect(admins.rows.map((r) => r.email)).toContain('Grant.Me@Example.com')

      const revoked = await revoke('GRANT.ME@example.com')
      expect(revoked.rows).toHaveLength(1)
      expect(revoked.rows[0].role).toBe('user')
      expect((await listAdmins()).rows.map((r) => r.id)).not.toContain(
        'u-grant',
      )

      expect((await grant('nobody@example.com')).rows).toHaveLength(0)
      expect((await revoke('nobody@example.com')).rows).toHaveLength(0)
    })
  })

  describe('template table', () => {
    const insertUser = (id: string) =>
      client.query(
        `insert into "user" (id, name, email) values ($1, 'T', $2)`,
        [id, `${id}@example.com`],
      )
    const insertTemplate = (userId: string, name = 'Garden Party') =>
      client.query<{
        status: string
        revision: number
        description: string
        definition: unknown
        check_result: unknown
        submitted_at: unknown
        id: string
      }>(
        `insert into template (name, created_by) values ($1, $2) returning *`,
        [name, userId],
      )

    it('defaults to draft, revision 0 and the default definition', async () => {
      await insertUser('t-admin')
      const { rows } = await insertTemplate('t-admin')
      expect(rows[0].status).toBe('draft')
      expect(rows[0].revision).toBe(0)
      expect(rows[0].description).toBe('')
      expect(rows[0].check_result).toBeNull()
      expect(rows[0].submitted_at).toBeNull()
      expect(rows[0].definition).toEqual({
        version: 1,
        wrapper: { classes: '', css: '', compiledCss: '', script: '' },
        blocks: [],
      })
      expect(rows[0].id).toMatch(/^[0-9a-f-]{36}$/)
    })

    it('rejects an unknown status', async () => {
      await insertUser('t-status')
      await expect(
        client.query(
          `insert into template (name, status, created_by) values ('X', 'published', 't-status')`,
        ),
      ).rejects.toThrow(/template_status_check/)
    })

    it.each(['draft', 'in_review', 'approved', 'rejected'])(
      'accepts status %s',
      async (status) => {
        await insertUser(`t-ok-${status}`)
        await client.query(
          `insert into template (name, status, created_by) values ('X', $1, $2)`,
          [status, `t-ok-${status}`],
        )
      },
    )

    it('rejects an empty name and a name over 80 characters', async () => {
      await insertUser('t-name')
      await expect(insertTemplate('t-name', '')).rejects.toThrow(
        /template_name_check/,
      )
      await expect(insertTemplate('t-name', 'a'.repeat(81))).rejects.toThrow(
        /template_name_check/,
      )
      await insertTemplate('t-name', 'a'.repeat(80))
    })

    it('rejects a description over 500 characters', async () => {
      await insertUser('t-desc')
      await expect(
        client.query(
          `insert into template (name, description, created_by) values ('X', $1, 't-desc')`,
          ['a'.repeat(501)],
        ),
      ).rejects.toThrow(/template_description_check/)
    })

    it('requires an existing creator', async () => {
      await expect(insertTemplate('nobody')).rejects.toThrow()
    })

    it('has an index on updated_at', async () => {
      const { rows } = await client.query<{ indexname: string }>(
        `select indexname from pg_indexes where tablename = 'template'`,
      )
      expect(rows.map((r) => r.indexname)).toContain('template_updated_at_idx')
    })
  })
})
