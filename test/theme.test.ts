import { AdminSite, admin, defaultTheme, getAdminTheme, setAdminTheme, VERSION } from '@ghuri/admin'
import { ImproperlyConfigured } from '@ghuri/core'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  ADMIN_THEME_CSS,
  ADMIN_THEME_CSS_FILE,
  ADMIN_THEME_JS,
  ADMIN_THEME_JS_FILE,
  AdminThemeConfig,
  adminTheme,
  LUCIDE,
} from '../src/index'
import { APPS, BASE_APPS, setupSite } from './helpers'

describe('adminTheme', () => {
  it('replaces every page component and adds its stylesheet and script', () => {
    expect(adminTheme.name).toBe('tailwind')
    expect(adminTheme.static[ADMIN_THEME_CSS_FILE]).toBe(ADMIN_THEME_CSS)
    expect(adminTheme.static[ADMIN_THEME_JS_FILE]).toBe(ADMIN_THEME_JS)
    for (const key of [
      'Page',
      'Breadcrumbs',
      'MessageList',
      'AppList',
      'IndexPage',
      'AppIndexPage',
      'LoginPage',
      'LoggedOutPage',
      'PasswordFormPage',
      'PasswordChangeDonePage',
      'MessagePage',
      'DatabaseErrorPage',
      'AutocompleteResults',
      'ChangeListPage',
      'ChangeFormPage',
      'DeleteConfirmationPage',
      'HistoryPage',
      'Fieldset',
      'InlineFormset',
      'SubmitRow',
      'Widget',
      'ErrorList',
    ] as const) {
      expect(adminTheme[key], key).not.toBe(defaultTheme[key])
    }
    // The bulk-delete page is the default one, which renders this theme's DeleteConfirmationPage.
    expect(adminTheme.DeleteSelectedConfirmationPage).toBe(defaultTheme.DeleteSelectedConfirmationPage)
    // admin.js is kept (its hooks drive actions, inlines, slugs, autocomplete, searchable selects).
    expect(adminTheme.static['admin.js']).toBe(defaultTheme.static['admin.js'])
  })

  it('embeds a compiled Tailwind v4 stylesheet with the tokens and the hooks it styles', () => {
    expect(ADMIN_THEME_CSS).toMatch(/tailwindcss v4/)
    expect(ADMIN_THEME_CSS).not.toContain('@import')
    for (const token of ['--ga-accent', '--ga-radius', '--ga-sidebar-width', 'light-dark(']) {
      expect(ADMIN_THEME_CSS).toContain(token)
    }
    for (const hook of [
      '.select-search-toggle',
      '.select-search-panel',
      '.autocomplete-list',
      '.icon-yes',
      '.hidden',
    ]) {
      expect(ADMIN_THEME_CSS).toContain(hook)
    }
  })

  it('gives fields 16px text on touch screens, so iOS Safari does not zoom into them', () => {
    expect(ADMIN_THEME_CSS).toMatch(
      /@media[^{]*pointer:\s?coarse[^{]*\{\.ga :is\(input[^{]*select,textarea\)[^{]*\{font-size:16px!important\}/,
    )
  })

  it('list-editable cells: a checkbox keeps its size and a select is as wide as its options', () => {
    // A checkbox caught by the 100%-wide widget rule stretched into a bar in the changelist (`listEditable`).
    expect(ADMIN_THEME_CSS).toContain(
      '.ga-widget>:is(input:not([type=checkbox],[type=radio]),textarea,select)',
    )
    expect(ADMIN_THEME_CSS).not.toMatch(/\.ga-widget>:is\(input,textarea,select\)/)
    // A 100%-wide select in an auto-sized table cell shrank to its first letter.
    expect(ADMIN_THEME_CSS).toContain(
      '#result_list .ga-widget>select:not([multiple]){width:auto;min-width:max-content}',
    )
  })

  it('ships a Lucide subset with its licence notice and no CDN', () => {
    expect(Object.keys(LUCIDE).length).toBeGreaterThan(50)
    expect(LUCIDE['file-text']).toMatch(/^<path /)
    expect(ADMIN_THEME_CSS + ADMIN_THEME_JS).not.toMatch(/https?:\/\/(cdn|unpkg|fonts\.)/)
  })
})

describe('AdminThemeConfig', () => {
  let s: Awaited<ReturnType<typeof setupSite>>
  beforeAll(async () => {
    setAdminTheme(null)
    s = await setupSite([...APPS, AdminThemeConfig])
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

  it('serves the stylesheet and the script', async () => {
    const css = await s.client.get(`/admin/static/${ADMIN_THEME_CSS_FILE}`)
    expect(css.status).toBe(200)
    expect(css.headers.get('content-type')).toBe('text/css; charset=utf-8')
    expect(await css.text()).toBe(ADMIN_THEME_CSS)
    const js = await s.client.get(`/admin/static/${ADMIN_THEME_JS_FILE}`)
    expect(js.headers.get('content-type')).toBe('text/javascript; charset=utf-8')
    expect(await js.text()).toBe(ADMIN_THEME_JS)
    expect(admin.site.staticUrl(ADMIN_THEME_CSS_FILE)).toMatch(
      new RegExp(`^/admin/static/admin-theme\\.css\\?v=${VERSION}-`),
    )
    expect((await s.client.get('/admin/static/admin.js')).status).toBe(200)
  })

  it('links its assets (and admin.js, htmx) and not admin.css', async () => {
    await s.superuser()
    const { status, body } = await s.text('/admin/')
    expect(status).toBe(200)
    expect(body).toContain('/admin/static/admin-theme.css?v=')
    expect(body).toContain('/admin/static/admin-theme.js?v=')
    expect(body).toContain('/admin/static/admin.js')
    expect(body).toContain('htmx')
    expect(body).not.toContain('/admin/static/admin.css')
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
