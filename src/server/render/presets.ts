// Starter presets for custom Blocks (default-blocks task 03, Q-tb-hero). Hero is not a
// built-in type: it is a `custom` Block pre-filled with fields, markup and CSS that the
// Admin can edit freely. Pure data, no I/O. Markup uses only ADR 0014 tags and
// attributes and ADR 0012 placeholder positions; there is no script.
import type { TemplateBlock } from '../templates/definition'

export type StarterPreset = Pick<
  TemplateBlock,
  'name' | 'classes' | 'css' | 'script'
> & {
  type: 'custom'
  fields: NonNullable<TemplateBlock['fields']>
  markup: string
}

export const HERO_PRESET: StarterPreset = {
  type: 'custom',
  name: 'Hero',
  classes: '',
  script: '',
  fields: [
    { name: 'title', label: 'Title', type: 'text' },
    { name: 'subtitle', label: 'Subtitle', type: 'text' },
    { name: 'coverPhoto', label: 'Cover photo', type: 'photo' },
  ],
  markup:
    '<header class="hero"><img class="hero-cover" src="{{coverPhoto.url}}" alt="{{coverPhoto.alt}}"><div class="hero-text"><h1 class="hero-title">{{title}}</h1><p class="hero-subtitle">{{subtitle}}</p></div></header>',
  css: '.hero { position: relative; } .hero-cover { display: block; width: 100%; height: 24rem; object-fit: cover; } .hero-text { padding: 1.5rem 1rem; text-align: center; } .hero-title { margin: 0 0 0.5rem; font-size: 2.25rem; line-height: 1.15; } .hero-subtitle { margin: 0; font-size: 1.125rem; opacity: 0.8; }',
}

export const STARTER_PRESETS = { hero: HERO_PRESET } as const
