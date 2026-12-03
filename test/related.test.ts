import { admin, POPUP_RESPONSE_MESSAGE, setAdminTheme } from '@ghuri/admin'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { ADMIN_THEME_JS, AdminThemeConfig } from '../src/index'
import { Comment, Post, Tag } from './app/models'
import { APPS, setupSite } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let post: Post
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  post = await Post.objects.create({ title: 'Hello', slug: 'hello' })
  await Tag.objects.create({ name: 'Cloudflare' })
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})

describe('related-object buttons', () => {
  it('wrap a foreign-key select with change / add / view links (plain links without JavaScript)', async () => {
    const { body } = await s.text('/admin/blog/comment/add/')
    expect(body).toMatch(
      /<div class="ga-related" data-ga-related="true" data-popup-query="_to_field=id&amp;_popup=1" data-popup-message="ghuri:admin:popup-response"/,
    )
    expect(body).toContain('data-model="post"')
    expect(body).toContain('data-owner="comment"')
    // nothing selected: change and view are disabled links without an href
    expect(body).toMatch(
      /<a class="ga-related-btn ga-related-change" id="change_id_post" data-ga-related-link="change" data-href-template="\/admin\/blog\/post\/__fk__\/change\/" data-ga-drawer="" aria-disabled="true"/,
    )
    expect(body).toMatch(
      /<a class="ga-related-btn ga-related-add" id="add_id_post" href="\/admin\/blog\/post\/add\/" data-ga-related-link="add" data-ga-drawer=""/,
    )
    expect(body).toMatch(
      /<a class="ga-related-btn ga-related-view" id="view_id_post" data-ga-related-link="view"[^>]*target="_blank"/,
    )
    // the admin.js popup hooks are not used (the theme opens a drawer instead)
    expect(body).not.toContain('class="related-widget-wrapper"')
    expect(POPUP_RESPONSE_MESSAGE).toBe('ghuri:admin:popup-response')
  })

  it('fill the links with the selected value', async () => {
    const c = await Comment.objects.create({ post, author: 'Karim', text: 'Hi' } as any)
    const { body } = await s.text(`/admin/blog/comment/${c.pk}/change/`)
    expect(body).toMatch(new RegExp(`id="change_id_post" href="/admin/blog/post/${post.pk}/change/"`))
    expect(body).toMatch(new RegExp(`id="view_id_post" href="/admin/blog/post/${post.pk}/change/"`))
  })

  it('offer only "add" for many-to-many fields', async () => {
    const { body } = await s.text(`/admin/blog/post/${post.pk}/change/`)
    expect(body).toMatch(/<div class="ga-related is-multiple" data-ga-related="true"/)
    expect(body).toContain('id="add_id_tags"')
    expect(body).not.toContain('id="change_id_tags"')
    expect(body).not.toContain('id="view_id_tags"')
  })

  it('hide every button the user may not use', async () => {
    const user = (await import('@ghuri/auth')).User
    const staff = await user.objects.createUser('limited', 'l@example.com', 'secret-pass-123', {
      isStaff: true,
    })
    const { Permission } = await import('@ghuri/auth')
    for (const codename of ['add_comment', 'change_comment', 'view_comment']) {
      await (staff as any).userPermissions.add(await Permission.objects.get({ codename }))
    }
    await s.client.forceLogin(staff as any)
    const { body } = await s.text('/admin/blog/comment/add/')
    expect(body).not.toContain('data-ga-related')
    await s.client.forceLogin((await user.objects.get({ username: 'admin' })) as any)
  })
})

describe('popups', () => {
  it('render the form without the shell, with the popup body class', async () => {
    const { body } = await s.text('/admin/blog/post/add/?_to_field=id&_popup=1')
    expect(body).toMatch(/<body class="ga app-blog model-post change-form ga-popup popup"/)
    expect(body).not.toContain('id="ga-sidebar"')
    expect(body).not.toContain('id="ga-topbar"')
    expect(body).toContain('name="_popup" value="1"')
  })

  it('answer a save with the admin’s popup response page (kept from the default theme)', async () => {
    const page = await s.text('/admin/blog/tag/add/?_to_field=id&_popup=1')
    const token = page.body.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]
    const res = await s.client.post('/admin/blog/tag/add/?_to_field=id&_popup=1', {
      form: { csrfmiddlewaretoken: token, name: 'TypeScript', _popup: '1', _to_field: 'id', _save: 'Save' },
    })
    const html = await res.text()
    expect(html).toContain('id="ghuri-admin-popup-response"')
    expect(html).toContain('popup_response.js')
  })

  it('are opened in a drawer by the theme script, which checks origin, source and message type', () => {
    expect(ADMIN_THEME_JS).toContain('function openDrawer(')
    expect(ADMIN_THEME_JS).toContain('e.origin !== window.location.origin')
    expect(ADMIN_THEME_JS).toContain('e.source === drawer.frame.contentWindow')
    expect(ADMIN_THEME_JS).toContain("getAttribute('data-popup-message')")
  })
})
