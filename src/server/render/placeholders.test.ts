import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_BLOCKS, type BuiltInBlockType } from './builtin'
import {
  PLACEHOLDER_PHOTOS,
  placeholderDataForBlock,
  placeholderDataForFields,
  placeholderPhoto,
  placeholderRenderData,
  placeholderValue,
} from './placeholders'
import { PHOTO_PREFIX, safePhotoUrl, type PhotoValue } from './render'

const DIR = join(process.cwd(), 'public', 'placeholders')

describe('placeholder photos', () => {
  it('has 9 photos, every URL under /placeholders/ and accepted by the renderer', () => {
    expect(PLACEHOLDER_PHOTOS).toHaveLength(9)
    for (const p of PLACEHOLDER_PHOTOS) {
      expect(p.url.startsWith('/placeholders/')).toBe(true)
      expect(safePhotoUrl(p.url)).toBe(p.url)
      expect(p.alt.trim()).not.toBe('')
    }
    expect(new Set(PLACEHOLDER_PHOTOS.map((p) => p.url)).size).toBe(9)
  })

  it('ships a non-empty file for every URL, and nothing else', () => {
    for (const p of PLACEHOLDER_PHOTOS) {
      const file = join(DIR, p.url.slice(PHOTO_PREFIX.length))
      expect(existsSync(file)).toBe(true)
      expect(statSync(file).size).toBeGreaterThan(0)
      expect(statSync(file).size).toBeLessThan(100_000)
    }
    expect(readdirSync(DIR)).toHaveLength(9)
  })

  it('wraps out-of-range and odd indexes', () => {
    expect(placeholderPhoto(10).url).toBe('/placeholders/1.jpg')
    expect(placeholderPhoto(0).url).toBe('/placeholders/1.jpg')
    expect(placeholderPhoto(-1).url).toBe('/placeholders/8.jpg')
    expect(placeholderPhoto(NaN).url).toBe('/placeholders/1.jpg')
  })
})

describe('placeholder values', () => {
  it('is deterministic per field type', () => {
    for (const t of ['text', 'longText', 'photo'] as const) {
      expect(placeholderValue(t, 2)).toEqual(placeholderValue(t, 2))
    }
    expect(placeholderValue('text', 0)).not.toEqual(placeholderValue('text', 1))
  })

  it('gives text, long text and photo shapes', () => {
    expect(typeof placeholderValue('text')).toBe('string')
    const long = placeholderValue('longText') as string
    expect(long.length).toBeGreaterThan(
      (placeholderValue('text') as string).length,
    )
    expect((placeholderValue('photo') as PhotoValue).url).toMatch(
      /^\/placeholders\/\d\.jpg$/,
    )
  })

  it('fills every field of a list with distinct photos', () => {
    const data = placeholderDataForFields([
      { name: 'a', label: 'A', type: 'photo' },
      { name: 'b', label: 'B', type: 'photo' },
      { name: 'c', label: 'C', type: 'text' },
    ])
    expect(Object.keys(data)).toEqual(['a', 'b', 'c'])
    expect((data.a as PhotoValue).url).not.toBe((data.b as PhotoValue).url)
  })
})

describe('placeholder data per Block type', () => {
  const types = Object.keys(BUILT_IN_BLOCKS) as BuiltInBlockType[]

  it.each(types)('%s covers every field, deterministically', (type) => {
    const data = placeholderDataForBlock({ type })
    expect(Object.keys(data)).toEqual(
      BUILT_IN_BLOCKS[type].fields.map((f) => f.name),
    )
    expect(placeholderDataForBlock({ type })).toEqual(data)
    for (const v of Object.values(data)) {
      if (typeof v === 'string') expect(v.trim()).not.toBe('')
      else {
        expect(v.url.startsWith('/placeholders/')).toBe(true)
        expect(v.alt.trim()).not.toBe('')
      }
    }
  })

  it('gallery has 6 and photo grid 9 distinct photos', () => {
    const g = Object.values(placeholderDataForBlock({ type: 'gallery' }))
    const p = Object.values(placeholderDataForBlock({ type: 'photoGrid' }))
    expect(new Set(g.map((v) => (v as PhotoValue).url)).size).toBe(6)
    expect(new Set(p.map((v) => (v as PhotoValue).url)).size).toBe(9)
  })

  it('uses the custom Block fields, and none when there are none', () => {
    expect(
      Object.keys(
        placeholderDataForBlock({
          type: 'custom',
          fields: [{ name: 'title', label: 'Title', type: 'text' }],
        }),
      ),
    ).toEqual(['title'])
    expect(placeholderDataForBlock({ type: 'custom' })).toEqual({})
  })

  it('builds render data keyed by Block id', () => {
    const data = placeholderRenderData([
      { id: 'x', type: 'text' },
      { id: 'y', type: 'gallery' },
    ])
    expect(Object.keys(data)).toEqual(['x', 'y'])
  })
})
