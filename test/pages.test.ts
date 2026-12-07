import { admin, setAdminTheme } from '@ghuri/admin'
import { User } from '@ghuri/auth'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { AdminThemeConfig } from '../src/index'
import type { PostAdmin } from './app/admin'
import { Comment, Post, Tag } from './app/models'
import { APPS, resetThemeSetting, setupSite } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let post: Post
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  const tag = await Tag.objects.create({ name: 'Cloudflare' })
  post = await Post.objects.create({ title: 'Hello from Workers', slug: 'hello', published: true })
  await (post as any).tags.add(tag)
  await Comment.objects.create({ post, author: 'Karim', text: 'Great write-up', approved: true } as any)
  await Post.objects.create({ title: 'A draft', slug: 'a-draft' })
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
beforeEach(() => {
  resetThemeSetting()
  ;(admin.site.getModelAdmin(Post) as PostAdmin).tabs = null
})

describe('themed pages', () => {
  it('index: shell, sidebar, app cards, recent actions', async () => {
    const { status, body } = await s.text('/admin/')
    expect(status).toBe(200)
    expect(body).toContain('<body class="ga dashboard ga-has-sidebar"')
    expect(body).toContain('id="ga-sidebar"')
    expect(body).toContain('id="ga-nav-search"')
    expect(body).toContain('Welcome back, admin')
    expect(body).toContain('id="recent-actions-module"')
    expect(body).toMatch(/class="ga-nav-link" aria-current="page"[^>]*>.*Dashboard/s)
    // Change password and Log out live in the user menu at the bottom of the sidebar.
    expect(body).toMatch(/data-ga-user-menu[\s\S]*Change password[\s\S]*id="logout-form"/)
    expect(body).toContain('data-ga-theme="dark"')
  })

  it('changelist: toolbar, filters, bulk bar, table, pager, htmx boosting', async () => {
    const { status, body } = await s.text('/admin/blog/post/')
    expect(status).toBe(200)
    expect(body).toContain('<h1 class="ga-h1">Posts</h1>')
    expect(body).toContain('Select a post to change')
    expect(body).toContain('placeholder="Search title, body"')
    expect(body).toContain('class="ga-filter-btn"')
    expect(body).toContain('class="ga-mobile-filters"')
    expect(body).toContain('id="result_list"')
    expect(body).toContain('1–2 of 2 posts')
    expect(body).toContain('hx-select="#changelist"')
    expect(body).toContain('hx-push-url="true"')
    // the sorted column links to its toggle URL; the active filter is a chip with a clear link
    const filtered = (await s.text('/admin/blog/post/?published__exact=1')).body
    expect(filtered).toContain('ga-filter-btn is-active')
    expect(filtered).toContain('aria-label="Clear the published filter"')
  })

  it('changelist keeps the hooks admin.js relies on', async () => {
    const { body } = await s.text('/admin/blog/post/')
    for (const hook of [
      'id="action-toggle"',
      'class="actions ',
      'class="action-counter',
      'data-actions-icnt="2"',
      'class="select-across"',
      'name="action"',
      'class="action-select"',
      'name="_selected_action"',
    ]) {
      expect(body, hook).toContain(hook)
    }
    // list-editable cells render through the theme's Widget
    const comments = (await s.text('/admin/blog/comment/')).body
    expect(comments).toContain('class="ga-widget ga-widget-checkbox"')
  })

  it('change form: cards, toggle, save bar, unsaved-changes pill, inline hooks', async () => {
    const { status, body } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(status).toBe(200)
    expect(body).toContain('<h1 class="ga-h1">Hello from Workers</h1>')
    expect(body).toContain('data-ga-dirty')
    expect(body).toContain('class="ga-fieldset ga-card')
    expect(body).toContain('role="switch"')
    expect(body).toContain('class="submit-row ga-submit"')
    expect(body).toContain('class="ga-more-actions sm:hidden"')
    expect(body).toMatch(
      /<button type="submit" value="Save" class="default ga-btn ga-btn-primary ga-save" name="_save">/,
    )
    // Save is the first submit button in the form (Enter submits it)
    const form = body.slice(body.indexOf('id="post_form"'))
    expect(form.indexOf('name="_save"')).toBeLessThan(form.indexOf('name="_continue"'))
    for (const hook of [
      'class="js-inline-admin-formset inline-group"',
      'data-prefix="comments"',
      'data-inline-rows',
      '<template class="empty-form-template">',
      'class="add-row hidden"',
      'class="inline-deletelink hidden ga-remove"',
      'id="id_comments-TOTAL_FORMS"',
      'data-prepopulated-from',
      'class="selector-filter-input hidden"',
    ]) {
      expect(body, hook).toContain(hook)
    }
    expect(body).not.toContain('role="tablist"')
  })

  it('change form: validation errors are marked on the field and announced', async () => {
    const page = await s.client.get(`/admin/blog/post/${post.pk}/change/`)
    const html = await page.text()
    const token = html.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]
    const res = await s.client.post(`/admin/blog/post/${post.pk}/change/`, {
      form: {
        csrfmiddlewaretoken: token,
        title: 'Hello from Workers',
        slug: 'not a slug',
        body: '',
        'comments-TOTAL_FORMS': '0',
        'comments-INITIAL_FORMS': '0',
        'comments-MIN_NUM_FORMS': '0',
        'comments-MAX_NUM_FORMS': '1000',
        _save: 'Save',
      },
    })
    const body = await res.text()
    expect(res.status).toBe(200)
    expect(body).toContain('class="errornote ga-alert ga-alert-error')
    expect(body).toContain('aria-invalid="true"')
    expect(body).toContain('id="id_slug_errors"')
    expect(body).toContain('class="errorlist ga-field-errors"')
  })

  it('login, logged-out, password, app index, history, delete and error pages are themed', async () => {
    expect((await s.text(`/admin/blog/`)).body).toContain('<h1 class="ga-h1">Blog</h1>')
    const history = (await s.text(`/admin/blog/post/${post.pk}/history/`)).body
    expect(history).toContain('<h1 class="ga-h1">Change history</h1>')
    const del = (await s.text(`/admin/blog/post/${post.pk}/delete/`)).body
    expect(del).toContain('Delete “Hello from Workers”?')
    expect(del).toContain('This cannot be undone.')
    expect(del).toContain('class="button cancel-link ga-btn ga-btn-secondary"')
    expect(del).toContain('class="ga-btn ga-btn-solid-danger"')
    const pw = (await s.text('/admin/password_change/')).body
    expect(pw).toContain('<h1 class="ga-h1">Password change</h1>')
    expect(pw).toContain('class="ga-fieldset ga-card"')
    const bad = (await s.text('/admin/blog/post/?nonexistent_field=1')).body
    expect(bad).not.toContain('id="header"')

    s.client.clearCookies()
    const login = (await s.text('/admin/login/')).body
    expect(login).toContain('ga-bare')
    expect(login).toContain('Use a staff account to continue.')
    expect(login).toContain('id="login-form"')
    expect(login).not.toContain('id="ga-sidebar"')
    const failed = await s.client.post('/admin/login/', { form: { username: 'admin', password: 'nope' } })
    expect(await failed.text()).toContain('class="ga-alert ga-alert-error"')
    await s.client.forceLogin((await User.objects.get({ username: 'admin' })) as any)
  })

  it('no page falls back to the Django look', async () => {
    for (const url of [
      '/admin/',
      '/admin/blog/',
      '/admin/blog/post/',
      '/admin/blog/post/add/',
      `/admin/blog/post/${post.pk}/history/`,
    ]) {
      const { body } = await s.text(url)
      expect(body, url).not.toContain('id="branding"')
      expect(body, url).not.toContain('class="module')
    }
  })
})

describe('sidebar', () => {
  it('renders few-model apps as plain sections and many-model apps as a collapsible tree', async () => {
    const { body } = await s.text('/admin/blog/post/')
    // 3 + 9 models with the auth app: more than the simple threshold → tree
    expect(body).toContain('class="ga-nav-apps"')
    expect(body).toMatch(
      /<details class="app-blog ga-nav-app" data-ga-nav-group="true" data-ga-app="blog" data-ga-current="" open="">/,
    )
    expect(body).toMatch(/<details class="app-shop ga-nav-app"[^>]*data-ga-app="shop">/)
    expect(body).toContain('Show 3 more')
    expect(body).toMatch(/data-key="blog\.post"[\s\S]*?aria-current="page"/)
    expect(body).toContain('id="ga-nav-pinned"')
    expect(body).toContain('data-ga-pin="blog.post"')
  })

  it('keeps the current model visible even past the first six', async () => {
    const { body } = await s.text('/admin/shop/warehouse/')
    const more = body.indexOf('Show 2 more')
    const current = body.indexOf('aria-current="page"', body.indexOf('data-ga-app="shop"'))
    expect(current).toBeGreaterThan(-1)
    expect(current).toBeLessThan(more)
    expect(body).toContain('Show 2 more')
    // The script uses this to put the item back in its own place when the list is already open.
    expect(body).toMatch(/<details class="ga-nav-more" data-ga-current-at="[0-2]">/)
    expect((await s.text('/admin/blog/post/')).body).not.toContain('data-ga-current-at')
  })
})
