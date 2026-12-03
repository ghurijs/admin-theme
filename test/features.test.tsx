import { AdminSite, admin, type FieldsetView, type InlineView, setAdminTheme } from '@ghuri/admin'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  AdminThemeConfig,
  appIcon,
  FALLBACK_ICON,
  guessModelIcon,
  Icon,
  modelIcon,
  resolveTabs,
  tabsOption,
} from '../src/index'
import { type PostAdmin, staffSite } from './app/admin'
import { Comment, Post, Tag } from './app/models'
import { Gadget, Order } from './app/shop'
import { APPS, resetThemeSetting, setupSite, themeSetting } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let post: Post
const postAdmin = () => admin.site.getModelAdmin(Post) as PostAdmin
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  post = await Post.objects.create({ title: 'Tabs', slug: 'tabs' })
  await Comment.objects.create({ post, author: 'Nadia', text: 'Postgres?', approved: false } as any)
  await Tag.objects.create({ name: 'TypeScript' })
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
beforeEach(() => {
  resetThemeSetting()
  postAdmin().tabs = null
  postAdmin().icon = 'newspaper'
})

const ctx = { site: admin.site }
/** A site where Post is not registered: only the ADMIN_THEME maps apply. */
const bare = { site: new AdminSite({ name: 'bare' }) }

describe('icons', () => {
  it('resolves model icons: ModelAdmin.icon, then ADMIN_THEME.ICONS, then a guess, then the fallback', () => {
    expect(modelIcon(ctx, Post, 'blog', 'Post')).toBe('newspaper')
    postAdmin().icon = undefined as any
    expect(modelIcon(ctx, Post, 'blog', 'Post')).toBe('file-text')
    themeSetting.ICONS = { 'blog.post': 'bookmark' }
    expect(modelIcon(ctx, Post, 'blog', 'Post')).toBe('bookmark')
    expect(modelIcon(ctx, Order, 'shop', 'Order')).toBe('receipt')
    expect(modelIcon(ctx, Gadget, 'shop', 'Gadget')).toBe(FALLBACK_ICON)
    // a model not registered on the rendering site: the settings map still applies
    postAdmin().icon = 'newspaper'
    expect(modelIcon(bare, Post, 'blog', 'Post')).toBe('bookmark')
  })

  it('read the icon from the ModelAdmin of the site rendering the page', async () => {
    expect(modelIcon({ site: staffSite }, Post, 'blog', 'Post')).toBe('megaphone')
    const { body } = await s.text('/staff/blog/post/')
    expect(body).toContain('data-icon="megaphone"')
    expect(body).not.toContain('data-icon="newspaper"')
  })

  it('guesses from names, plurals and CamelCase', () => {
    expect(guessModelIcon('User')).toBe('users')
    expect(guessModelIcon('Categories')).toBe('folder')
    expect(guessModelIcon('BlogPost')).toBe('file-text')
    expect(guessModelIcon('order_item')).toBe('package')
    expect(guessModelIcon('Zzz')).toBeNull()
  })

  it('resolves app icons: AppConfig.icon, then ADMIN_THEME.ICONS, then a guess', () => {
    expect(appIcon('shop')).toBe('store')
    expect(appIcon('auth')).toBe('key-round')
    expect(appIcon('blog')).toBe('newspaper')
    themeSetting.ICONS = { blog: 'book-open' }
    expect(appIcon('blog')).toBe('book-open')
    expect(appIcon('unknown_app')).toBe('folder')
  })

  it('renders Lucide names and raw SVG strings inline', () => {
    const named = String(<Icon name="tag" class="size-4" />)
    expect(named).toContain('<svg class="size-4 ga-icon" viewBox="0 0 24 24"')
    expect(named).toContain('aria-hidden="true"')
    const raw = String(<Icon name={'<svg viewBox="0 0 10 10"><circle r="4"/></svg>'} />)
    expect(raw).toMatch(
      /^<svg class="size-4 ga-icon" aria-hidden="true" focusable="false" viewBox="0 0 10 10">/,
    )
    expect(String(<Icon name="not-an-icon" />)).toContain('<svg')
  })

  it('shows them in the sidebar', async () => {
    const { body } = await s.text('/admin/blog/post/')
    expect(body).toMatch(/data-key="blog\.post"[^>]*data-icon="newspaper"/)
    expect(body).toMatch(/data-key="shop\.gadget"[^>]*data-icon="circle-dashed"/)
  })
})

describe('the ADMIN_THEME setting', () => {
  it('looks like the default frames when unset', async () => {
    const { body } = await s.text('/admin/')
    expect(body).not.toContain('class="ga-env')
    expect(body).not.toContain('--ga-accent:')
    expect(body).toContain('<span id="site-name" class="truncate">Ghuri administration</span>')
  })

  it('brands the site: name, logo, accent', async () => {
    themeSetting.SITE_NAME = 'Bariri Bajar'
    themeSetting.SITE_LOGO = 'store'
    themeSetting.ACCENT = '#7c3aed'
    const { body } = await s.text('/admin/')
    expect(body).toContain('>Bariri Bajar</span>')
    expect(body).toMatch(/class="ga-logo" aria-hidden="true"><svg class="size-\[18px\] ga-icon"/)
    expect(body).toContain('<style>:root{--ga-accent:light-dark(#7c3aed,#7c3aed);')
    themeSetting.SITE_LOGO = '/static/logo.png'
    themeSetting.ACCENT = { light: '#ea580c', dark: '#fb923c', contrast: '#fff', darkContrast: '#1c0a00' }
    const again = (await s.text('/admin/')).body
    expect(again).toContain('<img src="/static/logo.png" alt=""')
    expect(again).toContain(
      '--ga-accent:light-dark(#ea580c,#fb923c);--ga-accent-contrast:light-dark(#fff,#1c0a00)',
    )
    themeSetting.ACCENT = 'red;}</style><script>x</script>'
    expect((await s.text('/admin/')).body).not.toContain('<script>x</script>')
  })

  it('shows the environment badge', async () => {
    themeSetting.ENVIRONMENT = 'Staging'
    expect((await s.text('/admin/')).body).toMatch(
      /<span title="Staging" class="ga-env ga-env-amber"><span class="ga-env-dot"[^>]*><\/span><span class="ga-env-label">Staging<\/span><\/span>/,
    )
    themeSetting.ENVIRONMENT = { label: 'Production', color: 'red' }
    expect((await s.text('/admin/')).body).toContain('class="ga-env ga-env-red"')
    themeSetting.ENVIRONMENT = { label: 'QA', color: '#0ea5e9' }
    expect((await s.text('/admin/')).body).toContain('style="--ga-env:#0ea5e9"')
  })

  it('renders sidebar badges from an async function: plain counts and attention pills', async () => {
    themeSetting.SIDEBAR_BADGES = async () => ({
      'blog.post': await Post.objects.count(),
      'blog.comment': { count: await Comment.objects.filter({ approved: false }).count(), tone: 'attention' },
      'shop.order': { count: 3, tone: 'danger' },
      'shop.brand': null,
    })
    const { body } = await s.text('/admin/blog/post/')
    expect(body).toMatch(
      /data-key="blog\.post"[\s\S]*?<span class="ga-nav-badge ga-nav-badge-muted is-current">1<span class="sr-only"> items<\/span>/,
    )
    expect(body).toMatch(
      /data-key="blog\.comment"[\s\S]*?ga-nav-badge-attention">1<span class="sr-only"> need attention/,
    )
    expect(body).toContain('ga-nav-badge ga-nav-badge-danger">3')
    themeSetting.SIDEBAR_BADGES = () => {
      throw new Error('boom')
    }
    expect((await s.text('/admin/')).status).toBe(200)
  })
})

describe('tabs', () => {
  const fs = (name: string | null, errors = false): FieldsetView =>
    ({
      name,
      classes: [],
      lines: [{ fields: [{ kind: 'field', name: 'x', errors: errors ? ['bad'] : [] } as any] }],
    }) as FieldsetView
  const inline = (prefix: string, rows: number, errors = false): InlineView =>
    ({
      prefix,
      verboseName: prefix.replace(/s$/, ''),
      verboseNamePlural: prefix,
      nonFormErrors: errors ? ['x'] : [],
      forms: Array.from({ length: rows }, () => ({
        pkValue: '1',
        form: { nonFieldErrors: () => [] },
        cells: [],
        fieldsets: [],
      })),
    }) as any

  it('`true` makes a tab per named fieldset and inline, unnamed fieldsets in "General"', () => {
    const tabs = resolveTabs(true, [fs(null), fs('Publishing', true), fs('SEO')], [inline('comments', 2)])
    expect(tabs.map((t) => t.label)).toEqual(['General', 'Publishing', 'SEO', 'comments'])
    expect(tabs.map((t) => t.hasErrors)).toEqual([false, true, false, false])
    expect(tabs[3].count).toBe(2)
    expect(tabs[0].count).toBeNull()
  })

  it('specs name fieldsets by name or index and inlines by prefix or verbose name; leftovers go first', () => {
    const tabs = resolveTabs(
      [
        { label: 'Main', fieldsets: [0] },
        { label: 'Comments', inlines: ['comment'] },
        { label: 'Nothing', fieldsets: ['Missing'] },
      ],
      [fs(null), fs('Publishing')],
      [inline('comments', 1, true)],
    )
    expect(tabs.map((t) => t.label)).toEqual(['Main', 'Comments'])
    expect(tabs[0].fieldsets.map((f) => f.name)).toEqual([null, 'Publishing'])
    expect(tabs[1].hasErrors).toBe(true)
  })

  it("reads the option from the rendering site's ModelAdmin, else ADMIN_THEME.TABS", () => {
    expect(tabsOption(ctx, Post)).toBeNull()
    expect(tabsOption({ site: staffSite }, Post)).toBe(true)
    postAdmin().tabs = true
    expect(tabsOption(ctx, Post)).toBe(true)
    themeSetting.TABS = { 'blog.post': [{ label: 'All', fieldsets: [0, 1] }] }
    expect(tabsOption(bare, Post)).toEqual([{ label: 'All', fieldsets: [0, 1] }])
  })

  it('renders tabs on a custom site whose ModelAdmin asks for them', async () => {
    const { body: own } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(own).not.toContain('role="tablist"')
    const { body } = await s.text(`/staff/blog/post/${post.pk}/change/`)
    expect(body).toContain('role="tablist"')
  })

  it('renders a tablist; every panel stays in the one form; the first tab with an error opens', async () => {
    postAdmin().tabs = true
    const { body } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(body).toContain('role="tablist"')
    expect(body.match(/role="tab"/g)?.length).toBe(3)
    expect(body.match(/role="tabpanel"/g)?.length).toBe(3)
    expect(body).toMatch(/aria-selected="true"[^>]*data-ga-initial="">General/)
    expect(body).toMatch(/>Comments<span class="ga-count">1<\/span>/)
    const form = body.slice(
      body.indexOf('id="post_form"'),
      body.indexOf('</form>', body.indexOf('id="post_form"')),
    )
    expect(form.match(/role="tabpanel"/g)?.length).toBe(3)

    const token = body.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]
    const res = await s.client.post(`/admin/blog/post/${post.pk}/change/`, {
      form: {
        csrfmiddlewaretoken: token,
        title: 'Tabs',
        slug: 'tabs',
        body: '',
        'comments-TOTAL_FORMS': '1',
        'comments-INITIAL_FORMS': '0',
        'comments-MIN_NUM_FORMS': '0',
        'comments-MAX_NUM_FORMS': '1000',
        'comments-0-author': 'No text',
        _save: 'Save',
      },
    })
    const err = await res.text()
    expect(err).toMatch(
      /aria-selected="true"[^>]*data-ga-initial="">Comments<span class="ga-count">0<\/span><span class="ga-tab-error"/,
    )
    expect(err).toMatch(/aria-selected="false"[^>]*>General</)
  })

  it('keeps short forms as stacked cards when tabs are off', async () => {
    const { body } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(body).not.toContain('role="tablist"')
    expect(body).toContain('<div class="ga-stack">')
  })
})
