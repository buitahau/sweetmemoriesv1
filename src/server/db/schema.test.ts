import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { getTableConfig } from 'drizzle-orm/pg-core'
import { describe, expect, it } from 'vitest'
import * as schema from './schema'

describe('auth schema', () => {
  it('exports the four tables', () => {
    const names = [
      schema.user,
      schema.session,
      schema.account,
      schema.verification,
    ].map((t) => getTableConfig(t).name)
    expect(names).toEqual(['user', 'session', 'account', 'verification'])
  })

  it('adds user.role: not null, default user, user or admin only (TS enum)', () => {
    const role = getTableConfig(schema.user).columns.find(
      (c) => c.name === 'role',
    )
    expect(role?.notNull).toBe(true)
    expect(role?.default).toBe('user')
    expect(role?.enumValues).toEqual(['user', 'admin'])
    expect(schema.USER_ROLES).toEqual(['user', 'admin'])
  })

  it('makes user.email unique', () => {
    const email = getTableConfig(schema.user).columns.find(
      (c) => c.name === 'email',
    )
    expect(email?.isUnique).toBe(true)
  })

  it.each([
    ['session', schema.session],
    ['account', schema.account],
  ])('%s has a foreign key to user', (_name, table) => {
    const { foreignKeys } = getTableConfig(table)
    expect(foreignKeys).toHaveLength(1)
    const [fk] = foreignKeys
    expect(getTableConfig(fk.reference().foreignTable).name).toBe('user')
    expect(fk.onDelete).toBe('cascade')
  })
})

describe('template schema', () => {
  const cols = () => getTableConfig(schema.template).columns
  const col = (n: string) => cols().find((c) => c.name === n)

  it('has the ADR 0011 columns', () => {
    expect(cols().map((c) => c.name)).toEqual([
      'id',
      'name',
      'description',
      'status',
      'definition',
      'check_result',
      'revision',
      'created_by',
      'created_at',
      'updated_at',
      'submitted_at',
    ])
  })

  it('defaults status to draft with the four statuses', () => {
    expect(col('status')?.default).toBe('draft')
    expect(col('status')?.enumValues).toEqual([
      'draft',
      'in_review',
      'approved',
      'rejected',
    ])
    expect(schema.TEMPLATE_STATUSES).toHaveLength(4)
  })

  it('has revision integer not null default 0', () => {
    expect(col('revision')?.notNull).toBe(true)
    expect(col('revision')?.default).toBe(0)
  })

  it('has the default definition shape', () => {
    expect(schema.DEFAULT_TEMPLATE_DEFINITION).toEqual({
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '', script: '' },
      blocks: [],
    })
    expect(col('definition')?.notNull).toBe(true)
  })

  it('indexes updated_at and references user for created_by', () => {
    const cfg = getTableConfig(schema.template)
    expect(cfg.indexes.map((i) => i.config.name)).toContain(
      'template_updated_at_idx',
    )
    expect(
      getTableConfig(cfg.foreignKeys[0].reference().foreignTable).name,
    ).toBe('user')
  })
})

describe('migrations', () => {
  const dir = join(process.cwd(), 'drizzle')
  const sqlFiles = readdirSync(dir).filter((f) => f.endsWith('.sql'))
  const firstMigrationFiles = sqlFiles.filter((f) => f.startsWith('0000_'))
  const sql = firstMigrationFiles
    .map((f) => readFileSync(join(dir, f), 'utf8'))
    .join('\n')

  it('is committed and creates the four tables', () => {
    expect(firstMigrationFiles).toHaveLength(1)
    for (const t of ['user', 'session', 'account', 'verification']) {
      expect(sql).toContain(`CREATE TABLE "${t}"`)
    }
  })

  it('has a unique constraint on user email and FKs from session and account', () => {
    expect(sql).toMatch(/CONSTRAINT "user_email_unique" UNIQUE\("email"\)/)
    expect(sql).toMatch(
      /ALTER TABLE "session" ADD CONSTRAINT .* FOREIGN KEY \("user_id"\) REFERENCES "public"."user"\("id"\) ON DELETE cascade/,
    )
    expect(sql).toMatch(
      /ALTER TABLE "account" ADD CONSTRAINT .* FOREIGN KEY \("user_id"\) REFERENCES "public"."user"\("id"\) ON DELETE cascade/,
    )
  })

  it('has a journal entry for every SQL file and no extra entries', () => {
    const journal = JSON.parse(
      readFileSync(join(dir, 'meta/_journal.json'), 'utf8'),
    ) as { entries: { idx: number; tag: string }[] }
    expect(journal.entries.some((e) => e.idx === 0)).toBe(true)
    expect(journal.entries.map((e) => `${e.tag}.sql`).sort()).toEqual(
      [...sqlFiles].sort(),
    )
  })

  it('adds the role column in a second migration', () => {
    const second = sqlFiles.filter((f) => f.startsWith('0001_'))
    expect(second).toHaveLength(1)
    expect(readFileSync(join(dir, second[0]), 'utf8')).toContain(
      `ALTER TABLE "user" ADD COLUMN "role" text DEFAULT 'user' NOT NULL`,
    )
    expect(readFileSync(join(dir, second[0]), 'utf8')).toContain(
      `CONSTRAINT "user_role_check" CHECK`,
    )
  })

  it('does not commit a connection string', () => {
    expect(sql).not.toMatch(/postgres(ql)?:\/\/[^\s:/]+:[^\s@]+@/)
  })
})
