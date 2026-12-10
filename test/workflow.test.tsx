// List tabs (ModelAdmin.listTabs), quick view (ModelAdmin.quickView), the change form's side column
// (ModelAdmin.changeformSidebar) and markup cells on small screens.
import { AdminSite, admin, display, setAdminTheme } from '@ghuri/admin'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { AdminThemeConfig, quickViewUrl } from '../src/index'
import { staffSite } from './app/admin'
import { Event, Post } from './app/models'
import { APPS, setupSite } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let talk: Event
let workshop: Event
const eventAdmin = () => admin.site.getModelAdmin(Event) as any
const postAdmin = () => admin.site.getModelAdmin(Post) as any
const listDisplay = ['title', 'kind', 'seats', 'live']
// An admin on a site with no themeUrls() in the URLconf.
const otherAdmin = { quickView: true, model: Post, adminSite: new AdminSite({ name: 'unmounted' }) }

beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  talk = await Event.objects.create({ title: 'Launch', seats: 40, kind: 'talk' } as any)
  await Event.objects.create({ title: 'Keynote', seats: 300, kind: 'talk' } as any)
  workshop = await Event.objects.create({ title: 'Hack day', seats: 120, kind: 'workshop' } as any)
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
afterEach(() => {
  delete eventAdmin().listTabs
  delete eventAdmin().quickView
  delete postAdmin().changeformSidebar
  eventAdmin().listDisplay = listDisplay
})

describe('list tabs', () => {
  it('are absent unless the admin declares listTabs', async () => {
    const { body } = await s.text('/admin/blog/event/')
    expect(body).not.toContain('ga-list-tabs')
  })

  it('show one tab per choice with its count, as the field filter lookup', async () => {
    eventAdmin().listTabs = 'kind'
    const { body } = await s.text('/admin/blog/event/')
    expect(body).toContain('<nav class="ga-list-tabs" aria-label="Show">')
    expect(body).toMatch(
      /<a href="\?" class="ga-list-tab is-active" aria-current="page">All<span class="ga-count">3<\/span><\/a>/,
    )
    expect(body).toMatch(
      /<a href="\?kind__exact=talk" class="ga-list-tab">Talk<span class="ga-count">2<\/span><\/a>/,
    )
    expect(body).toMatch(
      /<a href="\?kind__exact=workshop" class="ga-list-tab">Workshop<span class="ga-count">1<\/span><\/a>/,
    )
    expect(body).toMatch(
      /<a href="\?kind__exact=meetup" class="ga-list-tab">Meetup<span class="ga-count">0<\/span><\/a>/,
    )
  })

  it('mark the current tab, keep the other counts and filter the rows', async () => {
    eventAdmin().listTabs = { field: 'kind', choices: [['talk', 'Talks'], 'workshop'], all: 'Every event' }
    const { body } = await s.text('/admin/blog/event/?kind__exact=talk')
    expect(body).toContain('aria-current="page">Talks<span class="ga-count">2</span>')
    expect(body).toContain('>Every event<span class="ga-count">3</span>')
    expect(body).not.toContain('class="ga-list-tab">Meetup')
    expect(body).not.toContain('>Hack day<')
  })

  it('count only what each tab would show: the search and every other active filter apply', async () => {
    eventAdmin().listTabs = 'kind'
    let { body } = await s.text('/admin/blog/event/?seats__gte=100')
    expect(body).toContain('>All<span class="ga-count">2</span>')
    expect(body).toContain('>Talk<span class="ga-count">1</span>')
    expect(body).toContain('>Workshop<span class="ga-count">1</span>')
    // The active tab's own lookup does not narrow the other tabs' counts.
    body = (await s.text('/admin/blog/event/?seats__gte=100&kind__exact=talk')).body
    expect(body).toContain('aria-current="page">Talk<span class="ga-count">1</span>')
    expect(body).toContain('>All<span class="ga-count">2</span>')
    expect(body).toContain('>Workshop<span class="ga-count">1</span>')
    eventAdmin().searchFields = ['title']
    try {
      body = (await s.text('/admin/blog/event/?q=Key&kind__exact=talk')).body
      expect(body).toContain('>All<span class="ga-count">1</span>')
      expect(body).toContain('>Workshop<span class="ga-count">0</span>')
    } finally {
      eventAdmin().searchFields = []
    }
  })

  it('refuse a field that does not exist or has no choices', async () => {
    // ImproperlyConfigured: a 500, with the message in the error log instead of an empty tab strip.
    const errors: unknown[] = []
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => void errors.push(...a))
    try {
      eventAdmin().listTabs = 'nope'
      expect((await s.text('/admin/blog/event/')).status).toBe(500)
      eventAdmin().listTabs = 'title'
      expect((await s.text('/admin/blog/event/')).status).toBe(500)
    } finally {
      spy.mockRestore()
    }
    const messages = errors.map((e) => String((e as Error)?.message ?? e)).join('\n')
    expect(messages).toContain("EventAdmin.listTabs refers to 'nope', which is not a field of Event.")
    expect(messages).toContain(
      "EventAdmin.listTabs refers to 'title', which is not a field with choices of Event.",
    )
  })
})

describe('quick view', () => {
  it('is offered on each row only when the admin declares quickView', async () => {
    let { body } = await s.text('/admin/blog/event/')
    expect(body).not.toContain('data-ga-quick-url')
    eventAdmin().quickView = ['title', 'kind', 'seats']
    body = (await s.text('/admin/blog/event/')).body
    const url = `/admin/quick-view/blog/event/${talk.pk}/`
    expect(body).toContain(`<tr data-ga-quick-url="${url}">`)
    expect(body).toContain(
      `<a href="${url}" class="ga-row-menu-btn ga-row-peek" data-ga-quick-view="true" title="Quick view">`,
    )
  })

  it('shows the fields read-only, the detail actions leaving the frame and a link to the full page', async () => {
    eventAdmin().quickView = ['title', 'kind', 'seats', 'notes']
    const res = await s.client.get(`/admin/quick-view/blog/event/${workshop.pk}/`)
    expect(res.status).toBe(200)
    expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
    const body = await res.text()
    expect(body).toContain('<body class="ga ga-quick"')
    expect(body).toContain('<h1 class="ga-quick-title">Hack day</h1>')
    expect(body).toMatch(/<dt>Kind<\/dt><dd>Workshop<\/dd>/)
    expect(body).toMatch(/<dt>Seats<\/dt><dd>120<\/dd>/)
    // Empty values are left out.
    expect(body).not.toContain('<dt>Notes</dt>')
    expect(body).toContain('<form method="post" class="ga-quick-actions" target="_top">')
    expect(body).toMatch(
      new RegExp(
        `formaction="/admin/blog/event/${workshop.pk}/actions/goLive/\\?_from=row" class="ga-btn ga-btn-sm ga-btn-primary"`,
      ),
    )
    expect(body).toContain(`<a href="/admin/blog/event/${workshop.pk}/change/" target="_top"`)
  })

  it('takes fieldsets by name or index', async () => {
    postAdmin().quickView = { fieldsets: ['Publishing'] }
    const post = await Post.objects.create({ title: 'Hello', slug: 'hello', published: true })
    const { body } = await s.text(`/admin/quick-view/blog/post/${post.pk}/`)
    expect(body).toContain('<h2 class="ga-quick-section-title">Publishing</h2>')
    expect(body).not.toContain('<dt>Slug</dt>')
    delete postAdmin().quickView
  })

  it('keeps the list’s search and filters for the actions and the full page', async () => {
    eventAdmin().quickView = ['title', 'kind']
    const { body } = await s.text('/admin/blog/event/?q=Hack&seats__gte=100')
    const preserved = new URLSearchParams({ _changelist_filters: 'q=Hack&seats__gte=100' }).toString()
    const url = `/admin/quick-view/blog/event/${workshop.pk}/?${preserved}`
    expect(body).toContain(`<tr data-ga-quick-url="${url.replace(/&/g, '&amp;')}">`)
    const quick = (await s.text(url)).body
    expect(quick).toContain(
      `formaction="/admin/blog/event/${workshop.pk}/actions/goLive/?_from=row&amp;${preserved.replace(/&/g, '&amp;')}"`,
    )
    expect(quick).toContain(
      `<a href="/admin/blog/event/${workshop.pk}/change/?${preserved.replace(/&/g, '&amp;')}" target="_top"`,
    )
    const res = await s.client.post(
      `/admin/blog/event/${workshop.pk}/actions/goLive/?_from=row&${preserved}`,
      {
        form: { csrfmiddlewaretoken: quick.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1] },
      },
    )
    expect(res.headers.get('location')).toBe('/admin/blog/event/?q=Hack&seats__gte=100')
  })

  it('has no inline script (strict Content Security Policy)', async () => {
    eventAdmin().quickView = true
    const { body } = await s.text(`/admin/quick-view/blog/event/${talk.pk}/`)
    expect(body).not.toMatch(/<script(?![^>]*\ssrc=)[^>]*>/)
    expect(body).toMatch(/<script src="\/admin\/static\/admin-theme-boot.js\?v=[^"]+"><\/script>/)
    const boot = await s.client.get('/admin/static/admin-theme-boot.js')
    expect(boot.headers.get('content-type')).toContain('javascript')
    expect(await boot.text()).toContain("localStorage.getItem('ghuri.adminTheme.scheme')")
    expect(await (await s.client.get('/admin/static/admin-theme.js')).text()).toContain(
      "type: 'ga-quick-key'",
    )
  })

  it('links each site’s rows to that site’s quick view', async () => {
    const staffPost = staffSite.getModelAdmin(Post) as any
    postAdmin().quickView = ['title']
    staffPost.quickView = ['title', 'slug']
    try {
      const post = await Post.objects.create({ title: 'Two sites', slug: 'two-sites' })
      const own = (await s.text('/admin/blog/post/')).body
      expect(own).toContain(`<tr data-ga-quick-url="/admin/quick-view/blog/post/${post.pk}/">`)
      const staff = (await s.text('/staff/blog/post/')).body
      expect(staff).toContain(`<tr data-ga-quick-url="/staff/quick-view/blog/post/${post.pk}/">`)
      // Served by the staff site, with the staff admin's options.
      const page = await s.text(`/staff/quick-view/blog/post/${post.pk}/`)
      expect(page.status).toBe(200)
      expect(page.body).toContain('<dt>Slug</dt>')
      expect((await s.text(`/admin/quick-view/blog/post/${post.pk}/`)).body).not.toContain('<dt>Slug</dt>')
      // A site whose themeUrls() is not mounted gets no quick view links.
      expect(quickViewUrl(otherAdmin, post.pk)).toBeNull()
    } finally {
      delete postAdmin().quickView
      delete staffPost.quickView
    }
  })

  it('answers 404 without quickView, for an unknown model or object', async () => {
    expect((await s.text(`/admin/quick-view/blog/event/${talk.pk}/`)).status).toBe(404)
    eventAdmin().quickView = true
    expect((await s.text('/admin/quick-view/blog/nothing/1/')).status).toBe(404)
    expect((await s.text('/admin/quick-view/blog/event/99999/')).status).toBe(404)
  })
})

describe('change form side column', () => {
  it('moves the named fieldsets into an aside beside the form', async () => {
    const post = await Post.objects.create({ title: 'Side', slug: 'side' })
    let { body } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(body).not.toContain('ga-form-side')
    postAdmin().changeformSidebar = ['Publishing']
    body = (await s.text(`/admin/blog/post/${post.pk}/change/`)).body
    expect(body).toContain('<div class="ga-form-cols">')
    const aside = body.slice(body.indexOf('<aside class="ga-form-side ga-stack">'))
    expect(aside).toContain('Publishing')
    expect(body.slice(0, body.indexOf('<aside'))).not.toContain('>Publishing<')
  })
})

describe('markup cells', () => {
  it('are marked data-rich, so small screens lay them out without separators', async () => {
    eventAdmin().listDisplay = [
      'title',
      display({ description: 'Badge' }, (e: Event) => <b class="badge">{e.kind}</b>),
    ]
    const { body } = await s.text('/admin/blog/event/')
    expect(body).toMatch(/<td class="[^"]*" data-label="Badge" data-rich=""><b class="badge">talk<\/b><\/td>/)
  })
})
