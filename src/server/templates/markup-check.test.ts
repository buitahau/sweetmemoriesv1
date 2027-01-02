import { describe, expect, it } from 'vitest'

import { ALLOWED_TAGS, checkMarkup } from './markup-check'
import type { TemplateField } from './definition'

const fields: TemplateField[] = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'story', label: 'Story', type: 'longText' },
  { name: 'coverPhoto', label: 'Cover', type: 'photo' },
]

function messages(markup: string, f: TemplateField[] = fields): string[] {
  const r = checkMarkup(markup, f)
  return r.ok ? [] : r.errors.map((e) => e.message)
}
const ok = (markup: string) => expect(messages(markup)).toEqual([])
const fails = (markup: string, message: string | RegExp) => {
  const m = messages(markup)
  expect(m.length).toBeGreaterThan(0)
  expect(
    m.some((x) => (typeof message === 'string' ? x === message : message.test(x))),
  ).toBe(true)
}

describe('US-3 scenarios', () => {
  it('1: valid fields and photo placeholders pass', () => {
    ok('<h1>{{title}}</h1><img src="{{coverPhoto.url}}" alt="{{coverPhoto.alt}}">')
  })
  it('2: onerror is rejected', () => {
    fails('<img src="/placeholders/1.jpg" onerror="alert(1)">', 'Attribute onerror is not allowed')
  })
  it.each([
    '<script>alert(1)</script>',
    '<iframe src="https://x.example"></iframe>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
  ])('3: %s is rejected', (m) => {
    expect(checkMarkup(m, fields).ok).toBe(false)
  })
  it('4: placeholder in href', () => {
    fails('<a href="{{title}}">Go</a>', 'Placeholders are not allowed in href')
  })
  it.each(['<div class="{{title}}">x</div>', '<div data-x="{{title}}">x</div>'])(
    '5: %s',
    (m) => fails(m, 'Placeholders are only allowed in text, img src and img alt'),
  )
  it('6: unquoted and single-quoted placeholder attributes', () => {
    fails('<img src={{coverPhoto.url}}>', 'Placeholder attributes must be double-quoted')
    fails("<img src='{{coverPhoto.url}}'>", 'Placeholder attributes must be double-quoted')
  })
  it('7: src accepts only a photo .url', () => {
    fails('<img src="{{title}}">', "src accepts only a photo field's .url")
    fails('<img src="{{coverPhoto.alt}}">', "src accepts only a photo field's .url")
    fails('<img src="/x/{{coverPhoto.url}}">', "src accepts only a photo field's .url")
  })
  it('8: https link passes', () => {
    ok('<a href="https://example.com">About</a>')
  })
  it('9: unknown field', () => {
    fails('<p>{{unknown}}</p>', 'Unknown field: unknown')
    fails('<img src="{{nope.url}}">', 'Unknown field: nope')
  })
  it('10: style attribute', () => {
    fails('<p style="color:red">x</p>', 'Attribute style is not allowed; use the Block CSS')
  })
  it('11: video and target', () => {
    fails('<video src="/placeholders/1.mp4"></video>', 'Tag video is not allowed')
    fails('<a href="https://example.com" target="_blank">x</a>', 'Attribute target is not allowed')
  })
  it('12: srcset', () => {
    fails(
      '<img src="/placeholders/1.jpg" srcset="https://evil.example/a.jpg 2x">',
      'Attribute srcset is not allowed',
    )
  })
})

describe('tags', () => {
  it.each([...ALLOWED_TAGS])('allows <%s>', (tag) => {
    const void_ = ['br', 'hr', 'img'].includes(tag)
    const attrs = tag === 'img' ? ' src="/placeholders/1.jpg"' : ''
    ok(void_ ? `<${tag}${attrs}>` : `<${tag}>x</${tag}>`)
  })
  it('has the 40 tags of ADR 0014', () => {
    expect(ALLOWED_TAGS.size).toBe(40)
  })
  it.each([
    'video', 'audio', 'picture', 'source', 'canvas', 'svg', 'form', 'button', 'dialog',
    'track', 'iframe', 'object', 'embed', 'math', 'template', 'style', 'input', 'link', 'meta',
  ])('rejects <%s>', (tag) => {
    fails(`<${tag}></${tag}>`, `Tag ${tag} is not allowed`)
  })
  it('rejects a disallowed tag nested in an allowed one, and comments', () => {
    fails('<div><p><button>x</button></p></div>', 'Tag button is not allowed')
    fails('<p>a<!-- hi --></p>', 'Comments are not allowed')
  })
})

describe('attributes', () => {
  it.each(['target', 'rel', 'srcset', 'sizes', 'poster', 'popover', 'loading', 'formaction', 'srcdoc', 'onclick', 'style'])(
    'rejects %s',
    (a) => fails(`<img src="/placeholders/1.jpg" ${a}="x">`, `Attribute ${a} is not allowed${a === 'style' ? '; use the Block CSS' : ''}`),
  )
  it('allows static aria-*, data-*, title, role, id, class', () => {
    ok(
      '<div class="a b-c [x]:d" id="hero_1" title="T" role="note" aria-label="Hi there" data-foo-bar="1">x</div>',
    )
  })
  it('rejects data-sm-* reserved hooks', () => {
    fails('<div data-sm-root="1">x</div>', 'Attribute data-sm-root is not allowed')
  })
  it('restricts attributes to their tag', () => {
    fails('<div href="https://a.example">x</div>', 'Attribute href is not allowed')
    fails('<a src="/placeholders/1.jpg">x</a>', 'Attribute src is not allowed')
    fails('<div alt="x">x</div>', 'Attribute alt is not allowed')
    fails('<div datetime="2020-01-01">x</div>', 'Attribute datetime is not allowed')
    ok('<time datetime="2020-01-01">x</time>')
  })
  it('validates class tokens and id', () => {
    fails('<div class="a;b">x</div>', /Classes may contain only/)
    fails('<div class="a"b">x</div>', /./)
    fails('<div id="1a">x</div>', /id must start/)
    fails('<div id="a b">x</div>', /id must start/)
    fails(`<div id="a${'b'.repeat(64)}">x</div>`, /id must start/)
    ok(`<div id="a${'b'.repeat(63)}">x</div>`)
  })
  it('requires digits-only width and height', () => {
    ok('<img src="/placeholders/1.jpg" width="120" height="80">')
    fails('<img src="/placeholders/1.jpg" width="12px">', 'width accepts digits only')
    fails('<img src="/placeholders/1.jpg" height="auto">', 'height accepts digits only')
    fails('<div width="1">x</div>', 'Attribute width is not allowed')
  })
})

describe('URLs', () => {
  it.each([
    '/about', 'about', '#top', 'https://example.com/a?b=1', 'HTTPS://example.com', 'mailto:a@b.example', '',
  ])('href %j passes', (h) => ok(`<a href="${h}">x</a>`))
  it.each([
    'javascript:alert(1)',
    '  javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'java\tscript:alert(1)',
    'java&#10;script:alert(1)',
    '&#x6A;avascript:alert(1)',
    '&#106avascript:alert(1)',
    '&Tab;javascript:alert(1)',
    '&#32;javascript:alert(1)',
    'data:text/html,x',
    'http://example.com',
    'vbscript:x',
    'tel:123',
    '//evil.example/x',
    '\\\\evil.example',
  ])('href %j is rejected', (h) => {
    expect(checkMarkup(`<a href="${h}">x</a>`, fields).ok).toBe(false)
  })
  it('names the scheme', () => {
    fails('<a href="  javascript:alert(1)">x</a>', 'URL scheme javascript: is not allowed in href')
  })
  it('src allows only the photo path', () => {
    ok('<img src="/placeholders/3.jpg">')
    fails('<img src="x">', /src accepts only a photo path/)
    fails('<img src="https://evil.example/a.jpg">', /src accepts only a photo path/)
    fails('<img src="/placeholders/../secret.jpg">', /src accepts only a photo path/)
    for (const v of ['%2e%2e', '.%2e', '%2E%2e', '%2e.']) {
      fails(`<img src="/placeholders/${v}/x">`, /src accepts only a photo path/)
    }
    fails('<img src="data:image/png;base64,AAAA">', /src accepts only a photo path/)
    fails('<img src="javascript:alert(1)">', /src accepts only a photo path/)
    fails('<img src="&#32;&#10;javascript:alert(1)">', /src accepts only a photo path/)
  })
})

describe('placeholders', () => {
  it('allows text and longText in element text, photo alt in text', () => {
    ok('<p>{{title}} and {{story}} {{coverPhoto.alt}}</p>')
  })
  it('allows a photo alt inside a larger alt string', () => {
    ok('<img src="{{coverPhoto.url}}" alt="Photo: {{coverPhoto.alt}}">')
  })
  it('rejects .url on a text field', () => {
    fails('<p>{{title.url}}</p>', 'Field title has no .url')
    fails('<img src="{{title.url}}">', "src accepts only a photo field's .url")
  })
  it('rejects .alt on a text field and bare photo fields', () => {
    fails('<p>{{story.alt}}</p>', 'Field story has no .alt')
    fails('<p>{{coverPhoto}}</p>', 'Photo field coverPhoto needs .alt here')
  })
  it('rejects .url in text content', () => {
    fails('<p>{{coverPhoto.url}}</p>', '.url is allowed only in img src')
  })
  it('rejects a text field in alt', () => {
    fails('<img src="/placeholders/1.jpg" alt="{{title}}">', "alt accepts only a photo field's .alt")
  })
  it('rejects placeholders in tag names', () => {
    fails('<{{title}}>x</{{title}}>', 'Placeholders are not allowed in tag names')
    fails('<di{{title}}v>x</div>', /Tag .* is not allowed/)
    fails('< {{title}}>', 'Placeholders are not allowed in tag names')
  })
  it('rejects placeholders in attribute names', () => {
    fails('<div {{title}}="x">x</div>', 'Placeholders are not allowed in attribute names')
    fails('<div {{title}}>x</div>', 'Placeholders are not allowed in attribute names')
  })
  it('rejects placeholders in title, id, role, aria-*, width', () => {
    for (const a of ['title', 'id', 'role', 'aria-label']) {
      fails(`<div ${a}="{{title}}">x</div>`, 'Placeholders are only allowed in text, img src and img alt')
    }
    fails('<img src="/placeholders/1.jpg" width="{{title}}">', 'Placeholders are only allowed in text, img src and img alt')
  })
  it('rejects placeholders in disallowed attributes as not allowed', () => {
    fails('<p style="{{title}}">x</p>', 'Attribute style is not allowed; use the Block CSS')
  })
  it('rejects spaces and stray braces (strict ADR 0012 grammar)', () => {
    fails('<p>{{ title }}</p>', 'Invalid placeholder: {{ title }}')
    fails('<p>{{{title}}}</p>', 'Invalid placeholder: {{{title}}}')
    fails('<p>{{title}</p>', 'Invalid placeholder: {{title}')
    fails('<img src="{{ coverPhoto.url }}">', 'Invalid placeholder: {{ coverPhoto.url }}')
    ok('<p>{ok} and a lone } brace</p>')
  })
  it('reports the placeholder position, not the text node start', () => {
    const r = checkMarkup('<p>line\n\n\n{{nope}}</p>', fields)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatchObject({ line: 4, column: 1 })
  })
  it('reports a position error as well as an unknown field', () => {
    const m = messages('<div class="{{unknown}}">x</div>')
    expect(m).toContain('Unknown field: unknown')
    expect(m).toContain('Placeholders are only allowed in text, img src and img alt')
  })
  it('rejects malformed placeholders', () => {
    fails('<p>{{a b}}</p>', 'Invalid placeholder: {{a b}}')
    fails('<p>{{}}</p>', 'Invalid placeholder: {{}}')
  })
  it('an empty field list makes every placeholder unknown', () => {
    expect(messages('<p>{{title}}</p>', [])).toEqual(['Unknown field: title'])
  })
})

describe('duplicate attributes', () => {
  it('rejects a repeated href', () => {
    fails('<a href="https://ok" href="javascript:alert(1)">x</a>', 'Duplicate attribute href')
  })
  it('rejects a repeated src', () => {
    fails('<img src="{{coverPhoto.url}}" src="/x">', 'Duplicate attribute src')
  })
  it('rejects a repeated class regardless of case', () => {
    fails('<div class="a" CLASS="b">x</div>', 'Duplicate attribute class')
  })
})

describe('results', () => {
  it('reports line and column, ordered by position', () => {
    const r = checkMarkup('<p>ok</p>\n  <script>x</script>\n<a href="javascript:x" target="_blank">y</a>', fields)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.errors[0]).toEqual({ message: 'Tag script is not allowed', line: 2, column: 3 })
    expect(r.errors.map((e) => e.line)).toEqual([...r.errors.map((e) => e.line)].sort())
    expect(r.errors.length).toBe(3)
  })
  it('accepts empty and plain-text markup', () => {
    ok('')
    ok('just text &amp; more')
  })
  it('does not treat entity-encoded markup as a tag', () => {
    ok('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')
  })
})
