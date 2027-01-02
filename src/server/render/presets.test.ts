import { describe, expect, it } from 'vitest'
import {
  validateTemplateDefinition,
  type TemplateBlock,
} from '../templates/definition'
import { HERO_PRESET } from './presets'
import { renderTemplate } from './render'

const blockFromPreset = (): TemplateBlock => ({
  id: '00000000-0000-4000-8000-000000000001',
  position: 0,
  ...HERO_PRESET,
  compiledCss: '',
})

const definition = () => ({
  version: 1,
  wrapper: { classes: '', css: '', script: '' },
  blocks: [
    {
      id: '00000000-0000-4000-8000-000000000001',
      position: 0,
      type: HERO_PRESET.type,
      name: HERO_PRESET.name,
      classes: HERO_PRESET.classes,
      css: HERO_PRESET.css,
      script: HERO_PRESET.script,
      fields: HERO_PRESET.fields,
      markup: HERO_PRESET.markup,
    },
  ],
})

describe('Hero starter preset', () => {
  it('is a custom Block with title, subtitle and coverPhoto fields', () => {
    expect(HERO_PRESET.type).toBe('custom')
    expect(HERO_PRESET.fields).toEqual([
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'subtitle', label: 'Subtitle', type: 'text' },
      { name: 'coverPhoto', label: 'Cover photo', type: 'photo' },
    ])
    expect(HERO_PRESET.markup).toContain('{{title}}')
    expect(HERO_PRESET.markup).toContain('{{coverPhoto.url}}')
  })

  it('passes the definition validator', () => {
    const r = validateTemplateDefinition({
      name: 'T',
      description: '',
      definition: definition(),
    })
    expect(r.ok).toBe(true)
  })

  it('has no script, handlers or disallowed constructs', () => {
    expect(HERO_PRESET.script).toBe('')
    expect(HERO_PRESET.markup).not.toMatch(
      /<script|\son[a-z]+=|style=|javascript:/i,
    )
    expect(HERO_PRESET.css).not.toMatch(/@import|url\(|expression|<\/style/i)
  })

  it('renders with placeholder data', () => {
    const b = blockFromPreset()
    const r = renderTemplate(
      {
        version: 1,
        wrapper: { classes: '', css: '', compiledCss: '', script: '' },
        blocks: [b],
      },
      {
        [b.id]: {
          title: 'Lorem ipsum',
          subtitle: 'Dolor sit amet',
          coverPhoto: { url: '/placeholders/photo1.jpg', alt: 'Cover' },
        },
      },
    )
    expect(r.html).toContain('<h1 class="hero-title">Lorem ipsum</h1>')
    expect(r.html).toContain('src="/placeholders/photo1.jpg"')
    expect(r.html).toContain('alt="Cover"')
    expect(r.scripts).toEqual([])
  })

  it('escapes text and drops a disallowed photo scheme', () => {
    const b = blockFromPreset()
    const { html } = renderTemplate(
      {
        version: 1,
        wrapper: { classes: '', css: '', compiledCss: '', script: '' },
        blocks: [b],
      },
      {
        [b.id]: {
          title: '<img onerror=x>',
          coverPhoto: { url: 'javascript:alert(1)', alt: 'x' },
        },
      },
    )
    expect(html).not.toContain('<img onerror')
    expect(html).not.toContain('javascript')
  })
})
