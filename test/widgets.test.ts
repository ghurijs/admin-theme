import { AdminSite, admin, setAdminTheme } from '@ghuri/admin'
import { User } from '@ghuri/auth'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  AdminThemeConfig,
  acceptHint,
  fileLimitsHint,
  humanSize,
  markdownFields,
  timeSettings,
  uploadUrl,
} from '../src/index'
import { type EventAdmin, staffSite } from './app/admin'
import { Event, Post } from './app/models'
import { APPS, media, resetThemeSetting, setupSite, themeSetting } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let event: Event
const eventAdmin = () => admin.site.getModelAdmin(Event) as EventAdmin
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  event = await Event.objects.create({
    title: 'Launch',
    day: '2026-12-15',
    opensAt: '10:30',
    startsAt: new Date(Date.UTC(2026, 11, 15, 10, 30)),
    data: { channel: 'web' },
  } as any)
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
beforeEach(() => {
  resetThemeSetting()
  eventAdmin().markdown = ['notes']
})

describe('top bar', () => {
  it('has a three-way theme toggle and a cycling button for phones, shown with JavaScript only', async () => {
    const { body } = await s.text('/admin/')
    expect(body).toMatch(
      /<div class="ga-top-theme hidden" data-ga-js-only[^>]*><div role="radiogroup" aria-label="Colour theme"/,
    )
    for (const label of ['Light theme', 'Dark theme', 'Follow the system theme']) {
      expect(body).toContain(`title="${label}" aria-label="${label}"`)
    }
    expect(body).toContain('data-ga-theme-cycle')
    // the user menu keeps its own switch
    expect(body.match(/data-ga-theme="dark"/g)?.length).toBe(2)
  })
})

describe('pickers', () => {
  it('keep the real date, time and date-time inputs, in the formats the admin parses', async () => {
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toMatch(
      /<div class="ga-widget ga-widget-date"><input type="date" name="day" id="id_day" value="2026-12-15"/,
    )
    expect(body).toMatch(
      /<div class="ga-widget ga-widget-time"><input type="time" name="opensAt" id="id_opensAt" value="10:30/,
    )
    expect(body).toMatch(
      /<div class="ga-widget ga-widget-datetime"><input type="datetime-local" name="startsAt" id="id_startsAt" value="2026-12-15T10:30"/,
    )
    expect(body).toContain('data-ga-time-format="12h" data-ga-time-step="30"')
    expect(body).toContain('<template id="ga-icons">')
  })

  it('read TIME_FORMAT and TIME_STEP_MINUTES (validated)', async () => {
    expect(timeSettings({})).toEqual({ format: '12h', step: 30 })
    expect(timeSettings({ TIME_FORMAT: '24h', TIME_STEP_MINUTES: 15 })).toEqual({ format: '24h', step: 15 })
    expect(timeSettings({ TIME_FORMAT: 'x' as any, TIME_STEP_MINUTES: -5 })).toEqual({
      format: '12h',
      step: 30,
    })
    themeSetting.TIME_FORMAT = '24h'
    themeSetting.TIME_STEP_MINUTES = 15
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toContain('data-ga-time-format="24h" data-ga-time-step="15"')
  })

  it('post back like plain inputs (no JavaScript needed)', async () => {
    const page = await s.text(`/admin/blog/event/${event.pk}/change/`)
    const token = page.body.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]
    const res = await s.client.post(`/admin/blog/event/${event.pk}/change/`, {
      form: {
        csrfmiddlewaretoken: token,
        title: 'Launch',
        day: '2026-12-16',
        opensAt: '14:30',
        startsAt: '2026-12-16T09:00',
        data: '{"a": 1}',
        notes: '',
        summary: '',
        seats: '0',
        kind: 'talk',
        _save: 'Save',
      },
    })
    expect(res.status).toBe(302)
    const saved = await Event.objects.get({ pk: event.pk })
    expect(String((saved as any).day)).toContain('2026-12-16')
    expect(String((saved as any).opensAt)).toContain('14:30')
    expect((saved as any).startsAt.toISOString()).toBe('2026-12-16T09:00:00.000Z')
  })
})

describe('file and image fields', () => {
  it('show a drop zone with the allowed types when empty', async () => {
    const { body } = await s.text('/admin/blog/event/add/')
    expect(body).toMatch(
      /<input type="file" name="handout" id="id_handout" accept="\.pdf,image\/\*" class="ga-file-input"/,
    )
    expect(body).toMatch(/<label for="id_handout" class="ga-dropzone" data-ga-dropzone="true">/)
    expect(body).toContain('<span class="ga-dropzone-hint">PDF or image</span>')
    expect(body).toContain('<span class="ga-dropzone-hint">Image</span>')
    // a FileExtensionValidator narrows the list to its extensions
    expect(body).toMatch(
      /<label for="id_slides" class="ga-dropzone" data-ga-dropzone="true">(?:(?!<\/label>).)*<span class="ga-dropzone-hint">PDF, KEY or PPTX<\/span>/s,
    )
    // no size line: fields declare no size limit
    expect(body).not.toMatch(/ga-dropzone-hint">[^<]*\bMB\b/)
  })

  it('print only the limits a field declares', () => {
    expect(fileLimitsHint({ accept: 'image/*', allowedExtensions: null })).toBe('Image')
    expect(fileLimitsHint({ accept: 'image/*', allowedExtensions: ['png', 'jpg'] })).toBe('PNG or JPG')
    expect(fileLimitsHint({ accept: null, allowedExtensions: ['pdf'] })).toBe('PDF')
    expect(fileLimitsHint({ accept: null, allowedExtensions: null })).toBeNull()
    expect(fileLimitsHint({ accept: null, allowedExtensions: [] })).toBeNull()
    // without field.meta.file, the widget's accept attribute
    expect(fileLimitsHint(undefined, '.pdf')).toBe('PDF')
    expect(fileLimitsHint(undefined, undefined)).toBeNull()
  })

  it('show the stored file with its size, a thumbnail for images, Replace and Remove (the admin’s clear box)', async () => {
    await media.storage.save('posters/cover.png', new Uint8Array(2048))
    await media.storage.save('handouts/price-list.pdf', new Uint8Array(3000))
    await Event.objects
      .filter({ pk: event.pk })
      .update({ poster: 'posters/cover.png', handout: 'handouts/price-list.pdf' } as any)
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toContain(
      '<span class="ga-file-thumb has-image"><img src="/media/posters/cover.png" alt="" loading="lazy"/>',
    )
    expect(body).toMatch(
      /<p class="ga-file-name" title="posters\/cover\.png">cover\.png<\/p><p class="ga-file-meta">2 KB<\/p>/,
    )
    expect(body).toContain('<p class="ga-file-meta">3 KB</p>')
    expect(body).toContain(
      '<label for="id_poster" class="ga-btn ga-btn-secondary ga-btn-sm ga-file-replace">',
    )
    expect(body).toContain(
      '<input type="checkbox" name="poster-clear" id="poster-clear_id" class="ga-file-clear"/>',
    )
    expect(body).toContain('cover.png will be removed when you save.')
  })

  it('format sizes and accept lists', () => {
    expect(humanSize(512)).toBe('512 B')
    expect(humanSize(2048)).toBe('2 KB')
    expect(humanSize(290_000)).toBe('283 KB')
    expect(humanSize(10 * 1024 * 1024)).toBe('10 MB')
    expect(acceptHint('image/*')).toBe('Image')
    expect(acceptHint('.pdf,image/*')).toBe('PDF or image')
    expect(acceptHint('.png,.jpg,.webp')).toBe('PNG, JPG or WEBP')
    expect(acceptHint('')).toBeNull()
  })
})

describe('JSON fields', () => {
  it('get an editor bar and a line gutter around the real textarea', async () => {
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toMatch(
      /<div class="ga-json" data-ga-json="true"><div class="ga-json-bar hidden" data-ga-js-only="true"/,
    )
    expect(body).toContain('data-ga-json-badge="true" role="status" aria-live="polite"')
    expect(body).toMatch(/data-ga-json-gutter="true"><\/pre><textarea name="data" id="id_data"/)
  })

  it('still report a server-side error for invalid JSON', async () => {
    const page = await s.text(`/admin/blog/event/${event.pk}/change/`)
    const token = page.body.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]
    const res = await s.client.post(`/admin/blog/event/${event.pk}/change/`, {
      form: {
        csrfmiddlewaretoken: token,
        title: 'Launch',
        data: '{"a": }',
        notes: '',
        summary: '',
        seats: '0',
        kind: 'talk',
        _save: 'Save',
      },
    })
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toMatch(/id="id_data_errors"><ul class="errorlist ga-field-errors"><li>[^<]+<\/li>/)
  })
})

describe('Markdown fields', () => {
  it('are opt-in through the ModelAdmin `markdown` list', async () => {
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toMatch(
      /<div class="ga-widget ga-widget-textarea ga-widget-markdown"><div class="ga-md" data-ga-md="true" data-ga-md-upload="\/admin\/uploads\/image\/" data-ga-md-max="5242880">/,
    )
    expect(body).toMatch(/data-ga-md-cmd="undo".*data-ga-md-cmd="redo".*data-ga-md-cmd="heading"/s)
    expect(body).toMatch(/role="toolbar" aria-label="Formatting" aria-controls="id_notes"/)
    expect(body).toContain('id="id_notes_preview" data-ga-md-preview="true" role="tabpanel"')
    // the other long text stays a plain textarea
    expect(body).toMatch(/<div class="ga-widget ga-widget-textarea"><textarea name="summary"/)
    expect(body.match(/data-ga-md="true"/g)?.length).toBe(1)
  })

  it('fall back to ADMIN_THEME.MARKDOWN', async () => {
    eventAdmin().markdown = undefined as any
    const form = { model: Event, modelAdmin: eventAdmin() }
    expect(markdownFields(form, undefined)).toEqual([])
    themeSetting.MARKDOWN = { 'blog.event': ['summary'] }
    expect(markdownFields(form, themeSetting.MARKDOWN)).toEqual(['summary'])
    // a form built outside the admin has no ModelAdmin: the settings map applies
    expect(markdownFields({ model: Event, modelAdmin: null }, themeSetting.MARKDOWN)).toEqual(['summary'])
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toMatch(/aria-controls="id_summary"/)
    expect(body).toMatch(/<div class="ga-widget ga-widget-textarea"><textarea name="notes"/)
  })
})

describe('Markdown on a custom admin site', () => {
  it('reads the markdown list from the ModelAdmin of the site rendering the form', async () => {
    const post = await Post.objects.create({ title: 'Staff', slug: 'staff' })
    const { body } = await s.text(`/staff/blog/post/${post.pk}/change/`)
    expect(body).toMatch(/aria-controls="id_body"/)
    const { body: own } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(own).not.toMatch(/aria-controls="id_body"/)
  })

  it('uploads images to that site’s own upload view', async () => {
    const post = await Post.objects.create({ title: 'Staff upload', slug: 'staff-upload' })
    const { body } = await s.text(`/staff/blog/post/${post.pk}/change/`)
    expect(body).toContain('data-ga-md-upload="/staff/uploads/image/"')
    expect(uploadUrl(staffSite)).toBe('/staff/uploads/image/')
    expect(uploadUrl()).toBe('/admin/uploads/image/')
    expect(uploadUrl(new AdminSite({ name: 'unmounted' }))).toBeNull()
  })
})

describe('Markdown image uploads', () => {
  const PNG = Uint8Array.from(
    atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
    (ch) => ch.charCodeAt(0),
  )
  const png = (name = 'My photo.png', type = 'image/png') => new File([PNG], name, { type })
  const upload = (file: File, opts: Record<string, unknown> = {}) =>
    s.client.post('/admin/uploads/image/', { form: { file }, ...opts })

  it('stores an image under a name of its own and answers with its URL', async () => {
    const res = await upload(png())
    expect(res.status).toBe(200)
    const data = (await res.json()) as { url: string; name: string }
    expect(data.name).toMatch(/^admin-uploads\/\d{4}\/\d{2}\/[0-9a-f]{16}\.png$/)
    expect(data.url).toBe(media.storage.url(data.name))
    expect(await media.storage.exists(data.name)).toBe(true)
    expect(await media.storage.size(data.name)).toBe(PNG.length)
  })

  it('goes by the bytes, not by the name or type the browser sent', async () => {
    // A PNG called .svg with a made-up type is stored as a PNG.
    const ok = (await (await upload(png('x.svg', 'image/svg+xml'))).json()) as { name: string }
    expect(ok.name).toMatch(/\.png$/)
    // An SVG or an HTML page called .png is refused.
    for (const text of [
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      '<html>',
    ]) {
      const res = await upload(new File([text], 'photo.png', { type: 'image/png' }))
      expect(res.status).toBe(400)
      expect(await res.json()).toEqual({ error: 'Only PNG, JPEG, GIF and WebP images can be uploaded.' })
    }
  })

  it('refuses a missing, empty or too large file', async () => {
    expect((await s.client.post('/admin/uploads/image/', { form: { file: 'text' } })).status).toBe(400)
    expect((await upload(new File([], 'a.png', { type: 'image/png' }))).status).toBe(400)
    themeSetting.MARKDOWN_UPLOADS = { maxSize: 10, dir: '/pictures/' }
    const res = await upload(png())
    expect(res.status).toBe(413)
    expect(((await res.json()) as { error: string }).error).toMatch(/^The image is larger than /)
    themeSetting.MARKDOWN_UPLOADS = { dir: '/pictures/' }
    expect(((await (await upload(png())).json()) as { name: string }).name).toMatch(/^pictures\/\d{4}\//)
  })

  it('answers to POST only, with the CSRF token, for staff', async () => {
    expect((await s.client.get('/admin/uploads/image/')).status).toBe(405)
    expect((await upload(png(), { csrf: false })).status).toBe(403)
    await s.client.logout()
    try {
      const res = await upload(png())
      expect(res.status).toBe(302)
      expect(res.headers.get('location')).toContain('/admin/login/')
    } finally {
      await s.client.forceLogin(await User.objects.get({ username: 'admin' }))
    }
  })

  it('can be turned off: no upload URL on the editor, and the view answers 404', async () => {
    themeSetting.MARKDOWN_UPLOADS = false
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toContain('<div class="ga-md" data-ga-md="true">')
    expect((await upload(png())).status).toBe(404)
  })
})
