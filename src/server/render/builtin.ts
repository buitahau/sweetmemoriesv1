// Code-owned markup, field shapes and base CSS for the built-in Block types
// (default-blocks task 02). Pure data and helpers: no I/O, no DOM. Markup uses only
// the ADR 0014 tags and attributes and the ADR 0012 placeholder positions, and no
// script: the Carousel scrolls with CSS scroll-snap. Placeholder values live in
// task 04; these are the shapes they fill.
import type {
  BlockType,
  TemplateBlock,
  TemplateField,
} from '../templates/definition'

export type BuiltInBlockType = Exclude<BlockType, 'custom'>

export type BuiltInSpec = {
  fields: TemplateField[]
  markup: string
  /** Base CSS owned by the code (class-scoped, never Admin input). */
  css: string
}

export const GALLERY_PHOTO_COUNT = 6
export const CAROUSEL_SLIDE_COUNT = 4
export const PHOTO_GRID_COUNT = 9
export const TIMELINE_ENTRY_COUNT = 3

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

function photoFields(prefix: string, count: number): TemplateField[] {
  return range(count).map((n) => ({
    name: `${prefix}${n}`,
    label: `Photo ${n}`,
    type: 'photo' as const,
  }))
}

function img(field: string, cls: string): string {
  return `<img class="${cls}" src="{{${field}.url}}" alt="{{${field}.alt}}">`
}

const text: BuiltInSpec = {
  fields: [
    { name: 'heading', label: 'Heading', type: 'text' },
    { name: 'body', label: 'Body', type: 'longText' },
  ],
  markup:
    '<article class="sm-text"><h2>{{heading}}</h2><p>{{body}}</p></article>',
  css: '',
}

const timeline: BuiltInSpec = {
  fields: range(TIMELINE_ENTRY_COUNT).flatMap((n) => [
    { name: `entry${n}Date`, label: `Entry ${n} date`, type: 'text' as const },
    {
      name: `entry${n}Title`,
      label: `Entry ${n} title`,
      type: 'text' as const,
    },
    {
      name: `entry${n}Text`,
      label: `Entry ${n} text`,
      type: 'longText' as const,
    },
  ]),
  markup: `<ol class="sm-timeline">${range(TIMELINE_ENTRY_COUNT)
    .map(
      (n) =>
        `<li class="sm-timeline-entry"><span class="sm-timeline-date">{{entry${n}Date}}</span><h3>{{entry${n}Title}}</h3><p>{{entry${n}Text}}</p></li>`,
    )
    .join('')}</ol>`,
  css: '',
}

const gallery: BuiltInSpec = {
  fields: photoFields('photo', GALLERY_PHOTO_COUNT),
  markup: `<ul class="sm-gallery">${range(GALLERY_PHOTO_COUNT)
    .map((n) => `<li>${img(`photo${n}`, 'sm-gallery-img')}</li>`)
    .join('')}</ul>`,
  css: '.sm-gallery { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: 0.5rem; } .sm-gallery-img { display: block; width: 100%; height: auto; }',
}

const carousel: BuiltInSpec = {
  fields: photoFields('slide', CAROUSEL_SLIDE_COUNT),
  markup: `<ul class="sm-carousel">${range(CAROUSEL_SLIDE_COUNT)
    .map(
      (n) =>
        `<li class="sm-carousel-slide">${img(`slide${n}`, 'sm-carousel-img')}</li>`,
    )
    .join('')}</ul>`,
  css: '.sm-carousel { list-style: none; margin: 0; padding: 0; display: flex; overflow-x: auto; scroll-snap-type: x mandatory; gap: 0.5rem; } .sm-carousel-slide { flex: 0 0 100%; scroll-snap-align: start; } .sm-carousel-img { display: block; width: 100%; height: auto; }',
}

const photoGrid: BuiltInSpec = {
  fields: photoFields('photo', PHOTO_GRID_COUNT),
  markup: `<ul class="sm-photo-grid">${range(PHOTO_GRID_COUNT)
    .map((n) => `<li>${img(`photo${n}`, 'sm-photo-grid-img')}</li>`)
    .join('')}</ul>`,
  css: '.sm-photo-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.25rem; } .sm-photo-grid-img { display: block; width: 100%; aspect-ratio: 1 / 1; object-fit: cover; }',
}

export const BUILT_IN_BLOCKS: Record<BuiltInBlockType, BuiltInSpec> = {
  text,
  timeline,
  gallery,
  carousel,
  photoGrid,
}

export function isBuiltInType(type: BlockType): type is BuiltInBlockType {
  return Object.prototype.hasOwnProperty.call(BUILT_IN_BLOCKS, type)
}

function specFor(block: TemplateBlock): BuiltInSpec | undefined {
  return isBuiltInType(block.type) ? BUILT_IN_BLOCKS[block.type] : undefined
}

/** `RenderOptions.resolveMarkup` for built-in Blocks. */
export const resolveBuiltInMarkup = (block: TemplateBlock) =>
  specFor(block)?.markup

/** `RenderOptions.resolveFields` for built-in Blocks. */
export const resolveBuiltInFields = (block: TemplateBlock) =>
  specFor(block)?.fields

/** `RenderOptions.resolveCss` for built-in Blocks. */
export const resolveBuiltInCss = (block: TemplateBlock) => specFor(block)?.css
