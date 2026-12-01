import { AdminSite, admin, defaultTheme, getAdminTheme, setAdminTheme, VERSION } from '@ghuri/admin'
import { ImproperlyConfigured } from '@ghuri/core'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { ADMIN_THEME_CSS, ADMIN_THEME_CSS_FILE, AdminThemeConfig, adminTheme } from '../src/index'
import { BASE_APPS, setupSite } from './helpers'

describe('adminTheme', () => {
  it('is a complete theme that adds its stylesheet and keeps the default components', () => {
    expect(adminTheme.name).toBe('tailwind')
    expect(adminTheme.static[ADMIN_THEME_CSS_FILE]).toBe(ADMIN_THEME_CSS)
    // Placeholder: every component and the default files still come from the default theme.
    expect(adminTheme.Page).toBe(defaultTheme.Page)
    expect(adminTheme.ChangeListPage).toBe(defaultTheme.ChangeListPage)
    expect(adminTheme.static['admin.css']).toBe(defaultTheme.static['admin.css'])
    expect(adminTheme.static['admin.js']).toBe(defaultTheme.static['admin.js'])
  })

  it('embeds a compiled Tailwind v4 stylesheet with the design tokens', () => {
    expect(ADMIN_THEME_CSS).toMatch(/tailwindcss v4/)
    expect(ADMIN_THEME_CSS).toContain('--ga-accent')
    expect(ADMIN_THEME_CSS).toContain('--ga-radius')
    expect(ADMIN_THEME_CSS).not.toContain('@import') // compiled, not source
  })
})

describe('AdminThemeConfig', () => {
  let s: Awaited<ReturnType<typeof setupSite>>
  beforeAll(async () => {
    setAdminTheme(null)
    s = await setupSite([...BASE_APPS, AdminThemeConfig])
  })
  afterAll(async () => {
    await s?.db.teardown()
    setAdminTheme(null)
  })
  afterEach(() => {
    admin.site.theme = null
  })

  it('installs the theme from ready()', () => {
    expect(getAdminTheme()).toBe(adminTheme)
    expect(admin.site.getTheme()).toBe(adminTheme)
  })

  it('leaves a site with its own theme alone', () => {
    const own = new AdminSite({ name: 'own', theme: defaultTheme })
    expect(own.getTheme()).toBe(defaultTheme)
  })

  it('serves the stylesheet at <admin>/static/admin-theme.css', async () => {
    const res = await s.client.get(`/admin/static/${ADMIN_THEME_CSS_FILE}`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/css; charset=utf-8')
    expect(await res.text()).toBe(ADMIN_THEME_CSS)
    expect(admin.site.staticUrl(ADMIN_THEME_CSS_FILE)).toMatch(
      new RegExp(`^/admin/static/admin-theme\\.css\\?v=${VERSION}-`),
    )
    // The default theme's files are still served.
    expect((await s.client.get('/admin/static/admin.js')).status).toBe(200)
  })

  it('renders the admin through the installed theme', async () => {
    await s.superuser()
    const res = await s.client.get('/admin/')
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('Site administration')
  })
})

describe('AdminThemeConfig without @ghuri/admin', () => {
  it('raises ImproperlyConfigured', async () => {
    const [ContentTypesConfig, AuthConfig, SessionsConfig] = BASE_APPS
    await expect(
      setupSite([ContentTypesConfig, AuthConfig, SessionsConfig, AdminThemeConfig]),
    ).rejects.toThrow(ImproperlyConfigured)
    setAdminTheme(null)
  })
})
