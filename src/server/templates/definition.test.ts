import { describe, expect, it } from 'vitest'
import { validateTemplateDefinition, type ValidationErrors } from './definition'

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const block = (i: number, extra: Record<string, unknown> = {}) => ({
  id: uuid(i + 1),
  position: i,
  type: 'text',
  name: `Block ${i}`,
  classes: '',
  css: '',
  compiledCss: 'ignored',
  script: '',
  ...extra,
})

const make = (over: Record<string, unknown> = {}) => ({
  name: 'Garden Party',
  description: '',
  definition: {
    version: 1,
    wrapper: {
      classes: 'page cream',
      css: 'h2 { color: red }',
      compiledCss: '',
      script: '',
    },
    blocks: [] as unknown[],
  },
  ...over,
})

const withWrapper = (w: Record<string, unknown>) => {
  const t = make()
  t.definition.wrapper = { ...t.definition.wrapper, ...w }
  return t
}
const withBlocks = (blocks: unknown[]) => {
  const t = make()
  t.definition.blocks = blocks
  return t
}

function errorsOf(input: unknown): ValidationErrors {
  const r = validateTemplateDefinition(input)
  if (r.ok) throw new Error('expected errors')
  return r.errors
}

describe('validateTemplateDefinition', () => {
  it('accepts a valid full example and drops client compiledCss', () => {
    const t = withBlocks([
      block(0),
      block(1, {
        type: 'custom',
        classes: 'rounded p-4',
        css: 'p { margin: 0 }',
        script: 'root.dataset.ready = "1"',
        markup:
          '<h1>{{title}}</h1><img src="{{photo.url}}" alt="{{photo.alt}}">',
        fields: [
          { name: 'title', label: 'Title', type: 'text' },
          { name: 'photo', label: 'Photo', type: 'photo' },
        ],
      }),
    ])
    const r = validateTemplateDefinition(t)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.definition.blocks).toHaveLength(2)
      expect(r.value.definition.blocks[0].compiledCss).toBe('')
      expect(r.value.definition.blocks[1].fields).toHaveLength(2)
    }
  })

  it('rejects a non-object', () => {
    expect(validateTemplateDefinition(null).ok).toBe(false)
  })

  describe('name and description', () => {
    it('requires a name', () => {
      expect(errorsOf(make({ name: '' })).name).toBe('Name is required')
      expect(errorsOf(make({ name: '   ' })).name).toBe('Name is required')
    })
    it('accepts 80 and rejects 81 characters', () => {
      expect(
        validateTemplateDefinition(make({ name: 'a'.repeat(80) })).ok,
      ).toBe(true)
      expect(errorsOf(make({ name: 'a'.repeat(81) })).name).toBe(
        'Name must be 80 characters or fewer',
      )
    })
    it('accepts 500 and rejects 501 description characters', () => {
      expect(
        validateTemplateDefinition(make({ description: 'a'.repeat(500) })).ok,
      ).toBe(true)
      expect(errorsOf(make({ description: 'a'.repeat(501) })).description).toBe(
        'Description must be 500 characters or fewer',
      )
    })
    it('rejects a non-string description', () => {
      expect(errorsOf(make({ description: 5 })).description).toBeDefined()
    })
  })

  describe('definition and wrapper', () => {
    it('requires a definition and version 1', () => {
      expect(errorsOf(make({ definition: null })).definition).toBeDefined()
      const t = make()
      ;(t.definition as { version: number }).version = 2
      expect(errorsOf(t).version).toBeDefined()
    })
    it('requires a wrapper object', () => {
      const t = make()
      ;(t.definition as { wrapper: unknown }).wrapper = null
      expect(errorsOf(t).wrapper).toBeDefined()
    })
    it('accepts 300 and rejects 301 class characters', () => {
      expect(
        validateTemplateDefinition(withWrapper({ classes: 'a'.repeat(300) }))
          .ok,
      ).toBe(true)
      expect(
        errorsOf(withWrapper({ classes: 'a'.repeat(301) }))['wrapper.classes'],
      ).toBe('Classes must be 300 characters or fewer')
    })
    it('rejects attribute-breaking classes', () => {
      expect(
        errorsOf(withWrapper({ classes: 'x" onmouseover="a' }))[
          'wrapper.classes'
        ],
      ).toBe('Classes may contain only letters, digits and - _ : / [ ] . # %')
    })
    it('rejects double spaces, edge spaces, quotes and angle brackets in classes', () => {
      for (const c of ['a  b', ' a', 'a ', "a'b", 'a<b', 'a\nb']) {
        expect(
          errorsOf(withWrapper({ classes: c }))['wrapper.classes'],
        ).toBeDefined()
      }
    })
    it('accepts tailwind-style classes', () => {
      expect(
        validateTemplateDefinition(
          withWrapper({ classes: 'md:w-1/2 bg-[#fff] w-[50%] text-xl.5' }),
        ).ok,
      ).toBe(true)
    })
    it('accepts 20 KB CSS and script and rejects 20 KB + 1', () => {
      const kb20 = 'a'.repeat(20 * 1024)
      expect(
        validateTemplateDefinition(withWrapper({ css: kb20, script: kb20 })).ok,
      ).toBe(true)
      const e = errorsOf(withWrapper({ css: kb20 + 'a', script: kb20 + 'a' }))
      expect(e['wrapper.css']).toBe('CSS must be 20 KB or less')
      expect(e['wrapper.script']).toBe('Script must be 20 KB or less')
    })
    it('counts bytes, not characters', () => {
      // 10241 two-byte characters = 20482 bytes
      expect(
        errorsOf(withWrapper({ css: 'é'.repeat(10241) }))['wrapper.css'],
      ).toBeDefined()
      expect(
        validateTemplateDefinition(withWrapper({ css: 'é'.repeat(10240) })).ok,
      ).toBe(true)
    })
    it('rejects non-string code values', () => {
      expect(errorsOf(withWrapper({ css: 3 }))['wrapper.css']).toBeDefined()
    })
  })

  describe('blocks', () => {
    it('accepts 20 and rejects 21 blocks', () => {
      const mk = (n: number) => Array.from({ length: n }, (_, i) => block(i))
      expect(validateTemplateDefinition(withBlocks(mk(20))).ok).toBe(true)
      expect(errorsOf(withBlocks(mk(21))).blocks).toBe(
        'A template can have up to 20 blocks',
      )
    })
    it('rejects non-array blocks and non-object block', () => {
      expect(
        errorsOf(withBlocks('x' as unknown as unknown[])).blocks,
      ).toBeDefined()
      expect(errorsOf(withBlocks([null]))['blocks.0']).toBeDefined()
    })
    it('rejects an unknown type', () => {
      expect(
        errorsOf(withBlocks([block(0, { type: 'video' })]))['blocks.0.type'],
      ).toBe('Unknown block type')
    })
    it('accepts every built-in type', () => {
      const types = ['text', 'timeline', 'gallery', 'carousel', 'photoGrid']
      expect(
        validateTemplateDefinition(
          withBlocks(types.map((t, i) => block(i, { type: t }))),
        ).ok,
      ).toBe(true)
    })
    it('rejects bad and duplicate ids', () => {
      expect(
        errorsOf(withBlocks([block(0, { id: 'nope' })]))['blocks.0.id'],
      ).toBeDefined()
      const e = errorsOf(withBlocks([block(0), block(1, { id: uuid(1) })]))
      expect(e['blocks.1.id']).toBe('Block ids must be unique')
    })
    it('requires contiguous positions from 0', () => {
      expect(
        errorsOf(withBlocks([block(0), block(1, { position: 3 })]))[
          'blocks.1.position'
        ],
      ).toBeDefined()
      expect(
        errorsOf(withBlocks([block(0, { position: 1 })]))['blocks.0.position'],
      ).toBeDefined()
    })
    it('validates name 1 to 60', () => {
      expect(
        validateTemplateDefinition(
          withBlocks([block(0, { name: 'a'.repeat(60) })]),
        ).ok,
      ).toBe(true)
      expect(
        errorsOf(withBlocks([block(0, { name: 'a'.repeat(61) })]))[
          'blocks.0.name'
        ],
      ).toBe('Name must be 60 characters or fewer')
      expect(
        errorsOf(withBlocks([block(0, { name: '' })]))['blocks.0.name'],
      ).toBe('Name is required')
    })
    it('validates block classes, css and script with block paths', () => {
      const e = errorsOf(
        withBlocks([
          block(0, {
            classes: 'a"b',
            css: 'a'.repeat(20481),
            script: 'a'.repeat(20481),
          }),
        ]),
      )
      expect(e['blocks.0.classes']).toBeDefined()
      expect(e['blocks.0.css']).toBeDefined()
      expect(e['blocks.0.script']).toBeDefined()
    })
    it('rejects markup or fields on built-in blocks', () => {
      const e = errorsOf(
        withBlocks([
          block(0, {
            markup: '<p></p>',
            fields: [{ name: 'a', label: 'A', type: 'text' }],
          }),
        ]),
      )
      expect(e['blocks.0.markup']).toBeDefined()
      expect(e['blocks.0.fields']).toBeDefined()
    })
  })

  describe('custom block markup and fields', () => {
    const custom = (extra: Record<string, unknown>) =>
      withBlocks([
        block(0, { type: 'custom', markup: '', fields: [], ...extra }),
      ])
    const field = (name: string, extra: Record<string, unknown> = {}) => ({
      name,
      label: 'Label',
      type: 'text',
      ...extra,
    })

    it('accepts 50 KB markup and rejects 50 KB + 1', () => {
      expect(
        validateTemplateDefinition(custom({ markup: 'a'.repeat(50 * 1024) }))
          .ok,
      ).toBe(true)
      expect(
        errorsOf(custom({ markup: 'a'.repeat(50 * 1024 + 1) }))[
          'blocks.0.markup'
        ],
      ).toBe('Markup must be 50 KB or less')
    })
    it('rejects duplicate field names', () => {
      const e = errorsOf(custom({ fields: [field('title'), field('title')] }))
      expect(e['blocks.0.fields.1.name']).toBe('Field names must be unique')
    })
    it('rejects field name "Title!" and other bad names', () => {
      for (const n of ['Title!', 'Title', '1a', '', 'a'.repeat(41), 'a_b']) {
        expect(
          errorsOf(custom({ fields: [field(n)] }))['blocks.0.fields.0.name'],
        ).toBeDefined()
      }
      expect(
        validateTemplateDefinition(custom({ fields: [field('a'.repeat(40))] }))
          .ok,
      ).toBe(true)
    })
    it('validates label 1 to 60 and allowed type', () => {
      expect(
        errorsOf(custom({ fields: [field('a', { label: '' })] }))[
          'blocks.0.fields.0.label'
        ],
      ).toBeDefined()
      expect(
        errorsOf(custom({ fields: [field('a', { label: 'x'.repeat(61) })] }))[
          'blocks.0.fields.0.label'
        ],
      ).toBeDefined()
      expect(
        validateTemplateDefinition(
          custom({ fields: [field('a', { label: 'x'.repeat(60) })] }),
        ).ok,
      ).toBe(true)
      expect(
        errorsOf(custom({ fields: [field('a', { type: 'html' })] }))[
          'blocks.0.fields.0.type'
        ],
      ).toBeDefined()
    })
    it('rejects non-list fields and non-object field', () => {
      expect(errorsOf(custom({ fields: 'x' }))['blocks.0.fields']).toBeDefined()
      expect(
        errorsOf(custom({ fields: [null] }))['blocks.0.fields.0'],
      ).toBeDefined()
    })
    it('reports several errors at once by path', () => {
      const e = errorsOf({ ...withBlocks([block(0, { name: '' })]), name: '' })
      expect(Object.keys(e)).toEqual(
        expect.arrayContaining(['name', 'blocks.0.name']),
      )
    })
  })
})
