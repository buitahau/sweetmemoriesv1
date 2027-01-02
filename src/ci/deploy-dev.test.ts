import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'

const root = resolve(__dirname, '../..')
const read = (p: string) => readFileSync(resolve(root, p), 'utf8')

interface Step {
  name?: string
  id?: string
  uses?: string
  with?: Record<string, unknown>
  run?: string
  if?: string
  [key: string]: unknown
}
interface Job {
  name: string
  if?: string
  environment: string
  steps: Array<Step>
}
interface Workflow {
  on: { push: { branches: Array<string> }; workflow_dispatch: unknown }
  permissions: Record<string, string>
  concurrency: { group: string; 'cancel-in-progress': boolean }
  jobs: Record<string, Job>
}

const text = read('.github/workflows/deploy-dev.yml')
const doc = parse(text) as Workflow
const job = doc.jobs.deploy
const ci = parse(read('.github/workflows/ci.yml')) as {
  jobs: { ci: { steps: Array<Step> } }
}

const authSecrets = [
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'BETTER_AUTH_SECRET',
]

describe('deploy-dev workflow', () => {
  it('triggers only on push to dev-v2 and workflow_dispatch', () => {
    expect(Object.keys(doc.on).sort()).toEqual(['push', 'workflow_dispatch'])
    expect(doc.on.push.branches).toEqual(['dev-v2'])
    expect(text).not.toContain('pull_request')
  })

  it('only deploys from dev-v2 even when dispatched elsewhere', () => {
    expect(job.if).toBe("github.ref == 'refs/heads/dev-v2'")
  })

  it('uses the dev environment and read-only permissions', () => {
    expect(job.environment).toBe('dev')
    expect(doc.permissions).toEqual({ contents: 'read' })
  })

  it('serialises runs without cancelling a running deploy', () => {
    expect(doc.concurrency.group).toBe('deploy-dev')
    expect(doc.concurrency['cancel-in-progress']).toBe(false)
  })

  it('pins every action to a commit SHA', () => {
    const uses = job.steps.filter((s) => s.uses).map((s) => s.uses as string)
    for (const u of uses) expect(u).toMatch(/@[0-9a-f]{40}$/)
  })

  it('runs the same checks as ci, in the same order (no drift)', () => {
    const shape = (s: Step) => ({ uses: s.uses, with: s.with, run: s.run })
    const ciSteps = ci.jobs.ci.steps.map(shape)
    const deploySteps = job.steps.slice(0, ciSteps.length).map(shape)
    expect(deploySteps).toEqual(ciSteps)
  })

  it('deploys to the dev environment only after the checks', () => {
    const idx = job.steps.findIndex((s) => s.id === 'deploy')
    expect(idx).toBeGreaterThanOrEqual(ci.jobs.ci.steps.length)
    const step = job.steps[idx]
    expect(step.uses).toMatch(/^cloudflare\/wrangler-action@[0-9a-f]{40}$/)
    expect(step.with?.command).toContain('deploy')
    expect(step.with?.command).toContain('--env dev')
    expect(step.with?.command).toContain('github.sha')
  })

  it('takes credentials only from secrets, never inline', () => {
    const deploy = job.steps.find((s) => s.id === 'deploy')
    expect(deploy?.with?.apiToken).toBe('${{ secrets.CLOUDFLARE_API_TOKEN }}')
    expect(deploy?.with?.accountId).toBe('${{ secrets.CLOUDFLARE_ACCOUNT_ID }}')
  })

  it('pushes DATABASE_URL to the dev Worker from the Environment secret only', () => {
    const deploy = job.steps.find((s) => s.id === 'deploy') as Step
    expect(deploy.with?.environment).toBe('dev')
    expect(
      String(deploy.with?.secrets)
        .trim()
        .split('\n')
        .map((l) => l.trim()),
    ).toEqual(['DATABASE_URL', ...authSecrets])
    expect((deploy.env as Record<string, string>).DATABASE_URL).toBe(
      '${{ secrets.DATABASE_URL }}',
    )
    expect(deploy.with?.vars).toBeUndefined()
    expect(String(deploy.with?.command)).not.toMatch(/--var|DATABASE_URL/)
    // Every mention in the workflow must be the secrets reference or the bare name.
    const mentions = text.match(/.*DATABASE_URL.*/g) ?? []
    for (const m of mentions) {
      expect(m).toMatch(
        /\$\{\{ secrets\.DATABASE_URL \}\}|^\s*DATABASE_URL\s*$|^\s*#|name: Require DATABASE_URL|test -n "\$DATABASE_URL"/,
      )
    }
    expect(read('wrangler.jsonc')).not.toMatch(/DATABASE_URL/)
    // SITE_URL is a plain var (ADR 0006); Cloudflare rejects a var and a secret with one name.
    expect(String(deploy.with?.secrets)).not.toContain('SITE_URL')
    expect(deploy.env).not.toHaveProperty('SITE_URL')
  })

  it('fails before deploying when the DATABASE_URL secret is missing', () => {
    const ids = job.steps.map((s) => s.id)
    const idx = job.steps.findIndex((s) => s.name === 'Require DATABASE_URL')
    expect(idx).toBeGreaterThan(-1)
    expect(idx).toBeLessThan(ids.indexOf('deploy'))
    expect(job.steps[idx].run).toContain('test -n "$DATABASE_URL"')
  })

  it('migrates the dev database with the owner role before deploying', () => {
    const ids = job.steps.map((s) => s.id)
    const req = job.steps.findIndex((s) => s.name === 'Require DATABASE_MIGRATE_URL')
    const mig = job.steps.findIndex((s) => s.name === 'Migrate dev database')
    expect(req).toBeGreaterThan(-1)
    expect(mig).toBeGreaterThan(req)
    expect(mig).toBeLessThan(ids.indexOf('deploy'))
    expect(job.steps[req].run).toContain('test -n "$DATABASE_MIGRATE_URL"')
    expect(job.steps[mig].run).toBe('pnpm db:migrate')
    // db:migrate must use the script that prints the underlying error and retries, not the silent drizzle-kit CLI.
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string> }
    expect(pkg.scripts['db:migrate']).toBe('node src/ci/migrate.ts')
    expect(read('src/ci/migrate.ts')).toContain('describeError')
    expect((job.steps[mig].env as Record<string, string>).DATABASE_MIGRATE_URL).toBe(
      '${{ secrets.DATABASE_MIGRATE_URL }}',
    )
    // The owner connection string must never reach the Worker.
    const deploy = job.steps.find((s) => s.id === 'deploy') as Step
    expect(String(deploy.with?.secrets)).not.toContain('DATABASE_MIGRATE_URL')
    expect(deploy.env).not.toHaveProperty('DATABASE_MIGRATE_URL')
  })

  describe('drizzle config', () => {
    const load = async (env: Record<string, string | undefined>) => {
      vi.resetModules()
      vi.stubEnv('DATABASE_MIGRATE_URL', env.DATABASE_MIGRATE_URL as string)
      vi.stubEnv('DATABASE_URL', env.DATABASE_URL as string)
      const mod = await import('../../drizzle.config')
      return mod.default as { dbCredentials: { url: string } }
    }
    afterEach(() => vi.unstubAllEnvs())

    it('prefers DATABASE_MIGRATE_URL over DATABASE_URL', async () => {
      const cfg = await load({
        DATABASE_MIGRATE_URL: 'postgres://owner/db',
        DATABASE_URL: 'postgres://app/db',
      })
      expect(cfg.dbCredentials.url).toBe('postgres://owner/db')
    })

    it('falls back to DATABASE_URL', async () => {
      const cfg = await load({ DATABASE_MIGRATE_URL: '', DATABASE_URL: 'postgres://app/db' })
      expect(cfg.dbCredentials.url).toBe('postgres://app/db')
    })

    it('names both variables when neither is set', async () => {
      await expect(load({ DATABASE_MIGRATE_URL: '', DATABASE_URL: '' })).rejects.toThrow(
        /DATABASE_MIGRATE_URL.*DATABASE_URL/,
      )
    })
  })

  it.each(authSecrets)(
    'pushes %s to the dev Worker from the Environment secret only',
    (name) => {
      const deploy = job.steps.find((s) => s.id === 'deploy') as Step
      expect((deploy.env as Record<string, string>)[name]).toBe(
        `\${{ secrets.${name} }}`,
      )
      expect(String(deploy.with?.command)).not.toContain(name)
      const mentions = text.match(new RegExp(`.*${name}.*`, 'g')) ?? []
      for (const m of mentions) {
        expect(m).toMatch(
          new RegExp(
            `secrets\\.${name} \\}\\}|^\\s*${name}\\s*$|^\\s*#|name: Require ${name}|test -n "\\$${name}"`,
          ),
        )
      }
      expect(read('wrangler.jsonc')).not.toContain(name)
    },
  )

  it.each(authSecrets)(
    'fails before deploying when the %s secret is missing',
    (name) => {
      const ids = job.steps.map((s) => s.id)
      const idx = job.steps.findIndex((s) => s.name === `Require ${name}`)
      expect(idx).toBeGreaterThan(-1)
      expect(idx).toBeLessThan(ids.indexOf('deploy'))
      expect(job.steps[idx].run).toContain(`test -n "$${name}"`)
      expect((job.steps[idx].env as Record<string, string>)[name]).toBe(
        `\${{ secrets.${name} }}`,
      )
    },
  )

  it('writes SHA, dev URL and version ID to the job summary', () => {
    const summary = job.steps.find((s) =>
      s.run?.includes('GITHUB_STEP_SUMMARY'),
    )
    expect(summary?.run).toContain('$SHA')
    expect(summary?.run).toContain('$DEV_URL')
    expect(summary?.run).toContain('VERSION_ID')
  })

  it('writes the summary after smoke and rollback, with an outcome', () => {
    const ids = job.steps.map((s) => s.id)
    const idx = job.steps.findIndex((s) =>
      s.run?.includes('GITHUB_STEP_SUMMARY'),
    )
    expect(idx).toBeGreaterThan(ids.indexOf('rollback'))
    expect(job.steps[idx].if).toContain('always()')
    expect(job.steps[idx].run).toContain('ROLLED BACK')
  })

  it('refuses stale runs before deploying', () => {
    const ids = job.steps.map((s) => s.id)
    const idx = job.steps.findIndex((s) => s.name === 'Refuse stale run')
    expect(idx).toBeGreaterThan(-1)
    expect(idx).toBeLessThan(ids.indexOf('deploy'))
    expect(job.steps[idx].run).toContain('dev-v2')
    expect(job.steps[idx].run).toContain('stale run, use workflow_dispatch')
  })

  it('falls back to vars.DEV_URL when the deployment URL is missing', () => {
    const smoke = job.steps.find((s) => s.id === 'smoke') as Step
    expect((smoke.env as Record<string, string>).DEV_URL).toContain(
      'vars.DEV_URL',
    )
  })

  it('does not interpolate step outputs directly into shell scripts', () => {
    for (const s of job.steps) {
      if (s.run) expect(s.run).not.toContain('${{')
    }
  })

  it('smoke-checks after deploy and rolls back only when the smoke check fails', () => {
    const ids = job.steps.map((s) => s.id)
    expect(ids.indexOf('smoke')).toBeGreaterThan(ids.indexOf('deploy'))
    const smoke = job.steps[ids.indexOf('smoke')]
    expect(smoke.run).toBe('node src/ci/smoke-health.ts "$DEV_URL"')
    const rollback = job.steps.find((s) => s.id === 'rollback') as Step
    expect(ids.indexOf('rollback')).toBeGreaterThan(ids.indexOf('smoke'))
    expect(rollback.if).toBe("failure() && steps.smoke.outcome == 'failure'")
    expect(rollback.with?.command).toContain('rollback')
    expect(rollback.with?.command).toContain('--env dev')
  })
})

// Remove // and /* */ comments (outside strings) and trailing commas.
function stripJsonc(src: string): string {
  let out = ''
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '"') {
      let j = i + 1
      while (src[j] !== '"') j += src[j] === '\\' ? 2 : 1
      out += src.slice(i, j + 1)
      i = j + 1
    } else if (src.startsWith('//', i)) {
      while (i < src.length && src[i] !== '\n') i++
    } else if (src.startsWith('/*', i)) {
      i = src.indexOf('*/', i) + 2
    } else {
      out += c
      i++
    }
  }
  return out.replace(/,(\s*[}\]])/g, '$1')
}

describe('wrangler.jsonc', () => {
  const raw = read('wrangler.jsonc')
  const config = JSON.parse(stripJsonc(raw)) as Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

  it('defines the dev Worker with nodejs_compat and a pinned date', () => {
    expect(config.env.dev.name).toBe('sweetmemories-dev')
    expect(config.env.dev.workers_dev).toBe(true)
    expect(config.compatibility_flags).toContain('nodejs_compat')
    expect(config.compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('points at the Nitro build output', () => {
    expect(config.main).toBe('.output/server/index.mjs')
    expect(config.assets.directory).toBe('.output/public')
  })

  it('contains no secrets or account ids', () => {
    expect(raw).not.toMatch(/account_id|api_?token|secret|DATABASE_URL/i)
  })
})

describe('package.json and build config', () => {
  it('starts the Worker build with wrangler dev on port 3000', () => {
    const pkg = JSON.parse(read('package.json'))
    expect(pkg.scripts.start).toBe(
      'wrangler dev -c wrangler.jsonc --env dev --port 3000',
    )
    expect(pkg.devDependencies.wrangler).toBeDefined()
  })

  it('applies the cloudflare-module Nitro preset only for build', async () => {
    vi.resetModules()
    const nitro = vi.fn(() => ({ name: 'nitro-stub' }))
    vi.doMock('nitro/vite', () => ({ nitro }))
    const { default: factory } = (await import('../../vite.config')) as {
      default: (env: { command: string; mode: string }) => unknown
    }
    factory({ command: 'build', mode: 'production' })
    expect(nitro).toHaveBeenLastCalledWith({ preset: 'cloudflare-module' })
    factory({ command: 'serve', mode: 'development' })
    expect(nitro).toHaveBeenLastCalledWith({})
    vi.doUnmock('nitro/vite')
  })

  it('gitignores .wrangler/', () => {
    expect(read('.gitignore').split('\n')).toContain('.wrangler/')
  })
})
