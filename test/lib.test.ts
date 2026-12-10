// The browser helpers, evaluated exactly as the browser runs them.
import { describe, expect, it } from 'vitest'
import { ADMIN_THEME_JS, ADMIN_THEME_LIB } from '../src/index'

const w: any = {}
new Function('window', ADMIN_THEME_LIB)(w)
const { date: D, md, json } = w.GhuriAdminTheme
const today = { y: 2026, m: 12, d: 2 }

describe('date maths', () => {
  it('knows leap years and month lengths', () => {
    expect([2024, 2000, 2400].map(D.isLeap)).toEqual([true, true, true])
    expect([2026, 1900, 2100].map(D.isLeap)).toEqual([false, false, false])
    expect([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((m) => D.daysInMonth(2026, m))).toEqual([
      31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31,
    ])
    expect(D.daysInMonth(2024, 2)).toBe(29)
    expect(D.daysInMonth(1900, 2)).toBe(28)
    expect(D.valid({ y: 2026, m: 2, d: 29 })).toBe(false)
    expect(D.valid({ y: 2028, m: 2, d: 29 })).toBe(true)
  })

  it('finds weekdays and matches the platform calendar across centuries', () => {
    expect(D.weekday({ y: 2026, m: 12, d: 15 })).toBe(2) // Tuesday
    expect(D.weekday({ y: 2000, m: 1, d: 1 })).toBe(6) // Saturday
    for (const [y, m, d] of [
      [1970, 1, 1],
      [1999, 12, 31],
      [2024, 2, 29],
      [2100, 3, 1],
      [2400, 2, 29],
    ]) {
      expect(D.weekday({ y, m, d })).toBe(new Date(Date.UTC(y, m - 1, d)).getUTCDay())
    }
  })

  it('adds days and months (clamping to the shorter month)', () => {
    expect(D.addDays({ y: 2026, m: 12, d: 31 }, 1)).toEqual({ y: 2027, m: 1, d: 1 })
    expect(D.addDays({ y: 2024, m: 3, d: 1 }, -1)).toEqual({ y: 2024, m: 2, d: 29 })
    expect(D.addDays({ y: 2026, m: 1, d: 1 }, 365)).toEqual({ y: 2027, m: 1, d: 1 })
    expect(D.addMonths({ y: 2024, m: 1, d: 31 }, 1)).toEqual({ y: 2024, m: 2, d: 29 })
    expect(D.addMonths({ y: 2026, m: 3, d: 31 }, -1)).toEqual({ y: 2026, m: 2, d: 28 })
    expect(D.addMonths({ y: 2026, m: 12, d: 15 }, 1)).toEqual({ y: 2027, m: 1, d: 15 })
    expect(D.addMonths({ y: 2026, m: 1, d: 15 }, -13)).toEqual({ y: 2024, m: 12, d: 15 })
    // a thousand days back and forth agree with Date.UTC
    for (let n = -500; n <= 500; n += 37) {
      const v = D.addDays({ y: 2026, m: 6, d: 15 }, n)
      const ref = new Date(Date.UTC(2026, 5, 15 + n))
      expect([v.y, v.m, v.d]).toEqual([ref.getUTCFullYear(), ref.getUTCMonth() + 1, ref.getUTCDate()])
    }
  })

  it('lays out week rows padded from the neighbouring months', () => {
    const dec = D.weekRows(2026, 12, 0)
    expect(dec.length).toBe(5)
    expect(dec[0].map((d: any) => d.d)).toEqual([29, 30, 1, 2, 3, 4, 5])
    expect(dec[0][0].inMonth).toBe(false)
    expect(dec[4].map((d: any) => d.d)).toEqual([27, 28, 29, 30, 31, 1, 2])
    expect(D.weekRows(2015, 2, 0).length).toBe(4) // February 2015: 28 days starting on a Sunday
    expect(D.weekRows(2026, 8, 0).length).toBe(6) // August 2026 starts on a Saturday
    expect(D.weekRows(2026, 12, 1)[0][0].d).toBe(30) // weeks starting on Monday
    for (const rows of [D.weekRows(2024, 2, 0), D.weekRows(2026, 5, 0)]) {
      expect(rows.flat().filter((d: any) => d.inMonth).length).toBe(D.daysInMonth(rows[1][0].y, rows[1][0].m))
    }
  })
})

describe('parsing what people type', () => {
  it('reads dates loosely', () => {
    const cases: Array<[string, string | null]> = [
      ['2026-12-15', '2026-12-15'],
      ['Dec 15, 2026', '2026-12-15'],
      ['december 15 2026', '2026-12-15'],
      ['15 Dec 2026', '2026-12-15'],
      ['15th December 2026', '2026-12-15'],
      ['12/15/2026', '2026-12-15'],
      ['15.12.2026', '2026-12-15'],
      ['20261215', '2026-12-15'],
      ['Dec 15', '2026-12-15'],
      ['today', '2026-12-02'],
      ['tomorrow', '2026-12-03'],
      ['Feb 29 2028', '2028-02-29'],
      ['Feb 29 2026', null],
      ['2026-13-01', null],
      ['soon', null],
      ['', null],
    ]
    for (const [text, iso] of cases) {
      const v = D.parseDate(text, today)
      expect(v ? D.toISODate(v) : null, text).toBe(iso)
    }
  })

  it('reads times loosely ("1430", "2:30p") and rejects impossible ones', () => {
    const cases: Array<[string, string | null]> = [
      ['1430', '14:30'],
      ['930', '09:30'],
      ['14:30', '14:30'],
      ['2:30p', '14:30'],
      ['2:30 PM', '14:30'],
      ['2pm', '14:00'],
      ['12am', '00:00'],
      ['12 pm', '12:00'],
      ['9', '09:00'],
      ['noon', '12:00'],
      ['14:30:15', '14:30:15'],
      ['24:00', null],
      ['13pm', null],
      ['12:60', null],
      ['abc', null],
    ]
    for (const [text, iso] of cases) {
      const v = D.parseTime(D.normalizeTimeDigits(text))
      expect(v ? D.toISOTime(v) : null, text).toBe(iso)
    }
  })

  it('formats in 12 or 24 hours and keeps the admin’s value formats', () => {
    expect(D.formatTime({ h: 0, mi: 5 }, '12h')).toBe('12:05 AM')
    expect(D.formatTime({ h: 12, mi: 0 }, '12h')).toBe('12:00 PM')
    expect(D.formatTime({ h: 14, mi: 30 }, '24h')).toBe('14:30')
    expect(D.formatDate({ y: 2026, m: 12, d: 15 })).toBe('Dec 15, 2026')
    expect(D.toISODateTime({ date: { y: 2026, m: 12, d: 15 }, time: { h: 10, mi: 30 } })).toBe(
      '2026-12-15T10:30',
    )
    expect(D.parseISODateTime('2026-12-15T10:30:05')).toEqual({
      date: { y: 2026, m: 12, d: 15 },
      time: { h: 10, mi: 30, s: 5 },
    })
  })

  it('reads date-times, including its own display format for every half hour', () => {
    expect(D.toISODateTime(D.parseDateTime('Dec 15, 2026, 10:30 AM', today))).toBe('2026-12-15T10:30')
    expect(D.toISODateTime(D.parseDateTime('Dec 15 2026 1430', today))).toBe('2026-12-15T14:30')
    expect(D.toISODateTime(D.parseDateTime('today 2:30p', today))).toBe('2026-12-02T14:30')
    expect(D.toISODateTime(D.parseDateTime('Dec 15, 2026', today))).toBe('2026-12-15T00:00')
    expect(D.toISODateTime(D.parseDateTime('2026-12-15T09:00', today))).toBe('2026-12-15T09:00')
    expect(D.parseDateTime('Dec 15, 2026, 25:00', today)).toBeNull()
    for (const format of ['12h', '24h']) {
      for (const t of D.timeSlots(30)) {
        const v = { date: { y: 2026, m: 2, d: 28 }, time: t }
        expect(D.parseDateTime(D.formatDateTime(v, format), today), D.formatDateTime(v, format)).toEqual(v)
      }
    }
  })

  it('lists time slots by step', () => {
    expect(D.timeSlots(30).length).toBe(48)
    expect(D.timeSlots(15).length).toBe(96)
    expect(D.timeSlots(0).length).toBe(48) // invalid step falls back to 30
    expect(D.timeSlots(90)[1]).toEqual({ h: 1, mi: 30 })
  })
})

describe('Markdown preview', () => {
  it('renders headings, emphasis, lists, quotes, links and code', () => {
    const html = md.render(
      '## Launch notes\nGhuri runs on **Workers** and _Node_.\n\n- one\n- [docs](https://ghuri.dev)\n\n1. first\n2. second\n\n> quoted\n\n`inline` and\n\n```ts\nconst a = 1 < 2\n```',
    )
    expect(html).toContain('<h2>Launch notes</h2>')
    expect(html).toContain('<strong>Workers</strong> and <em>Node</em>')
    expect(html).toContain(
      '<ul><li>one</li><li><a href="https://ghuri.dev" rel="noopener noreferrer nofollow" target="_blank">docs</a></li></ul>',
    )
    expect(html).toContain('<ol><li>first</li><li>second</li></ol>')
    expect(html).toContain('<blockquote><p>quoted</p></blockquote>')
    expect(html).toContain('<code>inline</code>')
    expect(html).toContain('<pre><code class="language-ts">const a = 1 &lt; 2</code></pre>')
  })

  it('never lets HTML or unsafe URLs through', () => {
    const attacks = [
      '<script>alert(1)</script>',
      '<img src=x onerror=alert(1)>',
      '[x](javascript:alert(1))',
      '[x](JavaScript:alert(1))',
      '[x](java\tscript:alert(1))',
      '[x](vbscript:msgbox(1))',
      '[x](data:text/html;base64,PHNjcmlwdD4=)',
      '![x](javascript:alert(1))',
      '[x](https://ok.example/"onmouseover="alert(1))',
      '**<svg onload=alert(1)>**',
      '`<script>`',
      '```\n</code><script>alert(1)</script>\n```',
      '> <iframe src="https://evil">',
    ]
    for (const a of attacks) {
      const html = md.render(a)
      expect(html, a).not.toMatch(/<(script|img[^>]*onerror|svg|iframe)/i)
      expect(html, a).not.toMatch(/href="\s*(javascript|vbscript|data):/i)
      expect(html, a).not.toMatch(/src="\s*(javascript|data):/i)
      expect(html, a).not.toMatch(/"\s*on\w+=/i)
    }
    expect(md.render('[x](javascript:alert(1))')).toContain('href="#"')
    expect(md.safeUrl('mailto:a@b.c')).toBe('mailto:a@b.c')
    expect(md.safeUrl('/relative/path?a=1')).toBe('/relative/path?a=1')
  })

  it('counts words', () => {
    expect(md.wordCount('## Launch notes\nGhuri runs on **Workers**.')).toBe(6)
    expect(md.wordCount('   ')).toBe(0)
  })

  it('keeps an undo history where a run of typing is one step', () => {
    const h = md.history({ v: '', s: 0, e: 0 })
    expect(h.canUndo()).toBe(false)
    expect(h.undo()).toBeNull()
    h.record({ v: 'h', s: 1, e: 1 }, false)
    h.record({ v: 'he', s: 2, e: 2 }, true) // the first of a run starts a step
    h.record({ v: 'hey', s: 3, e: 3 }, true) // and the rest join it
    h.record({ v: '**hey**', s: 2, e: 5 }, false) // a toolbar command
    expect(h.undo()).toMatchObject({ v: 'hey', s: 3, e: 3 })
    expect(h.undo()).toMatchObject({ v: 'h' })
    expect(h.redo()).toMatchObject({ v: 'hey' })
    expect(h.canRedo()).toBe(true)
    h.record({ v: 'hey', s: 0, e: 3 }, false) // same text: only the selection moves
    expect(h.canRedo()).toBe(true)
    h.record({ v: 'hey!', s: 4, e: 4 }, true) // an edit after undo drops the redo steps
    expect(h.canRedo()).toBe(false)
    expect(h.undo()).toMatchObject({ v: 'hey', s: 0, e: 3 })
    expect(h.undo()).toMatchObject({ v: 'h' })
    expect(h.undo()).toMatchObject({ v: '' })
    expect(h.undo()).toBeNull()
  })

  it('caps the undo history', () => {
    const h = md.history({ v: '0', s: 0, e: 0 }, 3)
    for (const v of ['1', '2', '3', '4']) h.record({ v, s: 0, e: 0 }, false)
    expect([h.undo()?.v, h.undo()?.v, h.undo()]).toEqual(['3', '2', null])
  })
})

describe('JSON validation', () => {
  it('accepts valid and empty JSON', () => {
    expect(json.check('{"a": [1, 2, {"b": null}], "c": -1.5e3, "d": "\\u00e9"}')).toEqual({
      ok: true,
      empty: false,
    })
    expect(json.check('   ')).toEqual({ ok: true, empty: true })
    expect(json.check('true')).toEqual({ ok: true, empty: false })
  })

  it('names the line and column of the first error', () => {
    expect(json.check('{\n  "a": 1,\n  "b": \n}')).toMatchObject({ ok: false, line: 4, column: 1 })
    expect(json.check('{\n  "tags": ["eid" "sale"]\n}')).toMatchObject({ ok: false, line: 2, column: 18 })
    expect(json.check("{'a': 1}")).toMatchObject({ ok: false, line: 1, column: 2 })
    expect(json.check('[1, 2')).toMatchObject({ ok: false, line: 1, column: 6 })
    expect(json.check('{"a": 1} x')).toMatchObject({ ok: false, line: 1, column: 10 })
    expect(json.check('{"a": 01}')).toMatchObject({ ok: false })
    expect(json.check('{"a": "bad \\q escape"}')).toMatchObject({ ok: false })
    // agrees with JSON.parse on what is valid
    for (const s of ['[]', '{}', '"x"', '1e5', '[1,]', '{"a":1,}', 'nul', '-', '"\\u12"']) {
      let native = true
      try {
        JSON.parse(s)
      } catch {
        native = false
      }
      expect(json.check(s).ok, s).toBe(native)
    }
  })

  it('formats with two spaces', () => {
    expect(json.format('{"a":[1,2]}')).toBe('{\n  "a": [\n    1,\n    2\n  ]\n}')
  })
})

describe('the served script', () => {
  it('contains the helpers, the shell and the widgets, and parses as JavaScript', () => {
    expect(ADMIN_THEME_JS.startsWith(ADMIN_THEME_LIB)).toBe(true)
    expect(ADMIN_THEME_JS).toContain('enhancePicker')
    expect(ADMIN_THEME_JS).toContain('data-ga-theme-cycle')
    // The sidebar's scroll position is restored after the apps and pins, which change its height.
    expect(ADMIN_THEME_JS).toMatch(/initNavState\(\); initPins\(\); initNavScroll\(\);/)
    expect(ADMIN_THEME_JS).toContain("sessionStorage.setItem(KEY + 'navScroll'")
    expect(ADMIN_THEME_JS).toContain("sessionStorage.setItem(KEY + 'navMore'")
    expect(() => new Function(ADMIN_THEME_JS)).not.toThrow()
  })
})
