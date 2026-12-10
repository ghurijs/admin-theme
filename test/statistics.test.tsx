// Round 3: chart kinds, sparklines, progress and tracker widgets, dashboard filters, the summary above a change
// list (ModelAdmin.listCharts) and report pages (ADMIN_THEME.PAGES).
import { AdminSite, admin, setAdminTheme } from '@ghuri/admin'
import { User } from '@ghuri/auth'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  AdminThemeConfig,
  Chart,
  donutSlices,
  type ListSummaryWidget,
  type ReportPage,
  reportUrl,
  tableCsv,
} from '../src/index'
import { type PostAdmin, staffSite } from './app/admin'
import { Post } from './app/models'
import { APPS, resetThemeSetting, setupSite, themeSetting } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
const postAdmin = () => admin.site.getModelAdmin(Post) as PostAdmin & { listCharts?: ListSummaryWidget[] }

beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  await Post.objects.create({ title: 'One', slug: 'one', published: true })
  await Post.objects.create({ title: 'Two', slug: 'two', published: true })
  await Post.objects.create({ title: 'Draft', slug: 'draft' })
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
beforeEach(() => {
  resetThemeSetting()
  delete postAdmin().listCharts
})

describe('Chart kinds', () => {
  it('stacks up to five series, each in its own colour, with a legend', () => {
    const html = String(
      <Chart
        id="c"
        title="Sales by plan"
        stacked
        data={{
          labels: ['Mon', 'Tue'],
          series: [
            { label: 'Starter', values: [2, 4] },
            { label: 'Growth', values: [1, 0] },
            { label: 'Scale', values: [1, 4] },
          ],
        }}
      />,
    )
    // Tallest stack is 8 (Tue): its Starter segment is half of the 232px plot.
    expect(html).toMatch(/<rect x="366" y="124" width="168" height="114\.5" class="ga-bar ga-s0">/)
    expect(html).toContain('<title>Tue: 4 (Scale)</title>')
    // A zero segment draws nothing.
    expect(html).not.toContain('<title>Tue: 0 (Growth)</title>')
    expect(html.match(/class="ga-bar ga-s\d"/g)).toHaveLength(5)
    expect(html).toMatch(/<i class="ga-swatch ga-s2"><\/i>Scale/)
    // The screen-reader table still has every number.
    expect(html).toMatch(/<th scope="row">Tue<\/th><td>4<\/td><td>0<\/td><td>4<\/td>/)
  })

  it('draws a donut from the first series, folding the smallest slices into Other', () => {
    const data = {
      labels: ['bKash', 'Card', 'Nagad', 'Rocket', 'Cash', 'Bank', 'None'],
      series: [{ label: 'sales', values: [50, 20, 10, 8, 7, 5, 0] }],
    }
    const slices = donutSlices(data)
    expect(slices.map((x) => x.label)).toEqual(['bKash', 'Card', 'Nagad', 'Rocket', 'Other'])
    expect(slices.map((x) => x.value)).toEqual([50, 20, 10, 8, 12])
    expect(slices.reduce((n, x) => n + x.share, 0)).toBeCloseTo(100)
    const html = String(<Chart id="d" title="Payment methods" kind="donut" data={data} />)
    expect(html).toContain('class="ga-donut"')
    expect(html.match(/class="ga-donut-slice ga-s\d"/g)).toHaveLength(5)
    // Slices start at twelve o'clock and follow one another.
    expect(html).toMatch(/class="ga-donut-slice ga-s0" stroke-dasharray="49\.2 50\.8" stroke-dashoffset="25"/)
    expect(html).toMatch(
      /class="ga-donut-slice ga-s1" stroke-dasharray="19\.2 80\.8" stroke-dashoffset="-25"/,
    )
    expect(html).toContain('<strong>100</strong><span>sales</span>')
    expect(html).toMatch(
      /<i class="ga-swatch ga-s4" aria-hidden="true"><\/i>Other<\/th><td><span class="sr-only">12, <\/span>12%/,
    )
    expect(html).toContain(
      'aria-label="Payment methods. bKash: 50%, Card: 20%, Nagad: 10%, Rocket: 8%, Other: 12%"',
    )
  })

  it('gives three or more line series a colour each', () => {
    const html = String(
      <Chart
        id="l"
        title="Visits"
        kind="line"
        data={{
          labels: ['a', 'b'],
          series: [
            { label: 'A', values: [1, 2] },
            { label: 'B', values: [2, 1] },
            { label: 'C', values: [1, 1] },
          ],
        }}
      />,
    )
    expect(html).toContain('<g class="ga-s2" data-series="2">')
    expect(html).not.toContain('is-compare')
  })
})

describe('dashboard widgets', () => {
  it('renders sparklines, progress bars and a tracker', async () => {
    themeSetting.DASHBOARD = {
      widgets: [
        { type: 'stat', title: 'Sales', data: () => ({ value: 12, trend: 5, sparkline: [1, 3, 2, 5] }) },
        {
          type: 'stat',
          title: 'Errors',
          data: () => ({ value: 3, trend: 9, invertTrend: true, sparkline: [1, 2] }),
        },
        { type: 'stat', title: 'Flat', data: () => ({ value: 1, sparkline: [4] }) },
        {
          type: 'progress',
          title: 'Quotas',
          data: () => ({
            items: [
              { label: 'Trials', value: 412, total: 500 },
              { label: 'SMS', value: 18, total: 50, text: '18k of 50k' },
              { label: 'Storage', value: 46, total: 50, href: '/admin/blog/post/' },
              { label: 'Over', value: 70, total: 50, tone: 'success' },
            ],
          }),
        },
        {
          type: 'tracker',
          title: 'Billing run',
          data: () => ({
            hint: '3 days',
            labels: { ok: 'Ran' },
            items: [
              { label: 'Dec 5', status: 'ok', href: '/admin/blog/post/?day=5' },
              { label: 'Dec 6', status: 'fail' },
              { label: 'Dec 7', status: 'bogus' as any },
            ],
          }),
        },
      ],
    }
    const { status, body } = await s.text('/admin/')
    expect(status).toBe(200)
    // sparkline: coloured by the trend, hidden from screen readers, absent with a single value
    expect(body).toMatch(/<svg class="ga-spark is-good" viewBox="0 0 96 32" aria-hidden="true"/)
    expect(body).toContain('<polyline points="0,30 32,16 64,23 96,2"')
    expect(body).toMatch(/class="ga-spark is-bad"/)
    expect(body.match(/class="ga-spark /g)).toHaveLength(2)
    // progress: amber from 75%, red from 90%, an explicit tone wins, the bar never overflows
    expect(body).toMatch(
      /class="ga-progress-track is-attention" role="progressbar" aria-labelledby="ga-w3-p0" aria-valuemin="0" aria-valuemax="100" aria-valuenow="82" aria-valuetext="412 of 500"><span style="width:82\.4%">/,
    )
    expect(body).toMatch(/is-accent" role="progressbar"[^>]*aria-valuetext="18k of 50k"/)
    expect(body).toMatch(
      /<a href="\/admin\/blog\/post\/">Storage<\/a>.*?class="ga-progress-track is-danger"/s,
    )
    expect(body).toMatch(
      /class="ga-progress-track is-success"[^>]*aria-valuenow="100"[^>]*><span style="width:100%">/,
    )
    // tracker: a linked cell, the project's status name, an unknown status shown as "no data"
    expect(body).toContain(
      '<a href="/admin/blog/post/?day=5" class="ga-tracker-cell is-ok" title="Dec 5: Ran"><span class="sr-only">Dec 5: Ran</span></a>',
    )
    expect(body).toContain('<span class="ga-tracker-cell is-fail" title="Dec 6: Failed">')
    expect(body).toContain('title="Dec 7: No data"')
    expect(body).toMatch(/<i class="ga-swatch is-ok"><\/i>Ran/)
    expect(body).toContain('<span class="text-sm text-muted">3 days</span>')
    expect(body).not.toContain('This widget could not be loaded.')
  })

  it('passes the chosen filter values to every widget and keeps them in the menus', async () => {
    const seen: Array<Record<string, string | null>> = []
    themeSetting.DASHBOARD = {
      filters: [
        {
          key: 'store',
          label: 'Store',
          icon: 'store',
          default: 'dhaka',
          choices: async () => [
            { value: 'dhaka', label: 'Dhaka' },
            { value: 'ctg', label: 'Chattogram' },
          ],
        },
        { key: 'plan', label: 'Plan', choices: [{ value: 'scale', label: 'Scale' }] },
        { key: 'kind', label: 'Kind', allLabel: false, choices: [{ value: 'new', label: 'New' }] },
        { key: 'period', label: 'Reserved', choices: [] },
        { key: 'bad key', label: 'Bad', choices: [] },
        {
          key: 'broken',
          label: 'Broken',
          choices: () => {
            throw new Error('nope')
          },
        },
      ],
      widgets: [
        {
          type: 'stat',
          title: 'Sales',
          data(q) {
            seen.push(q.filters)
            return { value: 1 }
          },
        },
      ],
    }
    // Defaults: the store's default, "All" for the plan, the only choice where "All" is not offered.
    let body = (await s.text('/admin/')).body
    expect(seen.pop()).toEqual({ store: 'dhaka', plan: null, kind: 'new' })
    expect(body).toMatch(/aria-label="Store: Dhaka"/)
    expect(body).toMatch(/aria-label="Plan: All"/)
    expect(body).not.toContain('Reserved')
    expect(body).not.toContain('Broken')
    // "All" must override the default, so it is an explicit empty value.
    expect(body).toMatch(/<a href="\?store=" class="ga-menu-item"><span class="flex-1">All<\/span>/)
    expect(body).toMatch(/<a href="\?store=ctg" class="ga-menu-item"><span class="flex-1">Chattogram/)

    body = (await s.text('/admin/?store=ctg&plan=scale&period=7d')).body
    expect(seen.pop()).toEqual({ store: 'ctg', plan: 'scale', kind: 'new' })
    // Each menu changes its own parameter and keeps the others.
    expect(body).toContain('href="?store=dhaka&amp;plan=scale&amp;period=7d"')
    expect(body).toContain('href="?store=ctg&amp;period=7d"')
    expect(body).toContain('href="?store=ctg&amp;plan=scale&amp;period=30d"')
    expect(body).toMatch(/aria-current="true"><span class="flex-1">Chattogram/)

    await s.text('/admin/?store=&plan=nonsense')
    expect(seen.pop()).toEqual({ store: null, plan: null, kind: 'new' })
  })
})

describe('the summary above a change list', () => {
  const widgets = (seen: number[]): ListSummaryWidget[] => [
    {
      type: 'stat',
      title: 'Posts',
      async data({ queryset }) {
        const n = await queryset.count()
        seen.push(n)
        return { value: n, hint: 'matching' }
      },
    },
    {
      type: 'stat',
      title: 'Broken',
      data() {
        throw new Error('boom')
      },
    },
    {
      type: 'chart',
      title: 'Per day',
      hint: 'by created at',
      data: async ({ queryset }) => ({
        labels: ['Mon', 'Tue'],
        series: [{ label: 'Posts', values: [await queryset.count(), 1] }],
      }),
    },
  ]

  it('is absent unless the admin declares listCharts', async () => {
    const { body } = await s.text('/admin/blog/post/')
    expect(body).not.toContain('id="ga-list-summary"')
    // The list's own links always name it, so htmx refreshes it whenever it exists.
    expect(body).toContain('hx-select-oob="#ga-list-summary"')
  })

  it('computes its widgets on the filtered and searched rows', async () => {
    const seen: number[] = []
    postAdmin().listCharts = widgets(seen)
    let body = (await s.text('/admin/blog/post/')).body
    expect(seen).toEqual([3, 3].slice(0, seen.length))
    expect(seen[0]).toBe(3)
    expect(body).toMatch(
      /<details id="ga-list-summary" class="ga-card ga-list-summary" open="" data-ga-summary="blog\.post">/,
    )
    expect(body).toContain('for the 3 posts')
    expect(body).toMatch(/<dt>Posts<\/dt><dd><strong>3<\/strong><span>matching<\/span>/)
    // One widget failing leaves the others standing.
    expect(body).toMatch(/<dt>Broken<\/dt><dd><span class="text-warning-text">/)
    expect(body).toContain('<figure class="ga-chart is-compact"')
    expect(body).toContain('viewBox="0 0 600 120"')
    expect(body).toMatch(/<span class="text-muted">by created at<\/span>/)
    // The summary sits outside #changelist.
    expect(body.indexOf('id="ga-list-summary"')).toBeLessThan(body.indexOf('id="changelist"'))

    seen.length = 0
    body = (await s.text('/admin/blog/post/?published__exact=1')).body
    expect(seen[0]).toBe(2)
    expect(body).toContain('for the 2 posts matching the search and filters, of 3 in all')

    seen.length = 0
    body = (await s.text('/admin/blog/post/?q=Draft')).body
    expect(seen[0]).toBe(1)
    expect(body).toContain('for the post matching the search and filters, of 3 in all')
  })

  it('stays out of popups', async () => {
    postAdmin().listCharts = widgets([])
    expect((await s.text('/admin/blog/post/?_popup=1')).body).not.toContain('id="ga-list-summary"')
  })
})

describe('report pages', () => {
  const pages = (seen: unknown[] = []): ReportPage[] => [
    {
      slug: 'revenue',
      title: 'Revenue',
      subtitle: 'Plan sales and renewals',
      filters: [{ key: 'plan', label: 'Plan', choices: [{ value: 'scale', label: 'Scale' }] }],
      widgets: [
        { type: 'stat', title: 'Total', data: (q) => ({ value: q.filters.plan ?? 'all plans' }) },
        {
          type: 'table',
          title: 'Top stores',
          exportable: true,
          data(q) {
            seen.push(q.filters.plan)
            return {
              columns: ['Store', 'Revenue'],
              rows: [
                [{ text: 'Tin "Pata", Ltd', href: '/x/' }, 1900],
                ['=HYPERLINK("http://evil")', -5],
                [null, 0],
              ],
            }
          },
        },
        { type: 'table', title: 'Private', data: () => ({ columns: ['A'], rows: [['secret']] }) },
      ],
    },
    {
      slug: 'trials',
      title: 'Free trials',
      icon: 'chart-pie',
      section: 'Growth',
      period: false,
      permission: 'blog.view_post',
      widgets: [{ type: 'stat', title: 'Given', data: () => ({ value: 4 }) }],
    },
    { slug: 'gated', title: 'Gated', permission: () => false, widgets: [] },
    { slug: 'bad slug', title: 'Bad', widgets: [] },
    { slug: 'revenue', title: 'Duplicate', widgets: [] },
  ]

  it('lists the pages a user may open in the sidebar, under their sections', async () => {
    let body = (await s.text('/admin/')).body
    expect(body).not.toContain('ga-nav-reports')
    themeSetting.PAGES = pages()
    expect(reportUrl('revenue')).toBe('/admin/reports/revenue/')
    body = (await s.text('/admin/')).body
    expect(body).toMatch(
      /<p class="ga-nav-section-label">Reports<\/p><ul><li class="ga-nav-li" data-ga-nav-item="true" data-key="page\.revenue" data-app="Reports" data-name="Revenue" data-url="\/admin\/reports\/revenue\/"/,
    )
    expect(body).toMatch(/<p class="ga-nav-section-label">Growth<\/p>.*?href="\/admin\/reports\/trials\/"/s)
    expect(body).not.toContain('Gated')
    expect(body).not.toContain('Duplicate')
    expect(body).not.toContain('/admin/reports/bad')
  })

  it('links each admin site to its own report pages', async () => {
    themeSetting.PAGES = pages()
    expect(reportUrl('revenue', staffSite)).toBe('/staff/reports/revenue/')
    expect(reportUrl('revenue')).toBe('/admin/reports/revenue/')
    expect(reportUrl('revenue', new AdminSite({ name: 'unmounted' }))).toBeNull()
    const nav = (await s.text('/staff/')).body
    expect(nav).toContain('data-url="/staff/reports/revenue/"')
    expect(nav).not.toContain('/admin/reports/')
    const page = await s.text('/staff/reports/revenue/')
    expect(page.status).toBe(200)
    expect(page.body).toMatch(/href="\/staff\/reports\/revenue\/" class="ga-nav-link" aria-current="page"/)
  })

  it('renders a page with its filters, period, widgets and breadcrumbs', async () => {
    themeSetting.PAGES = pages()
    const { status, body } = await s.text('/admin/reports/revenue/?plan=scale')
    expect(status).toBe(200)
    expect(body).toContain('<h1 class="ga-h1">Revenue</h1>')
    expect(body).toContain('Plan sales and renewals')
    expect(body).toMatch(/aria-label="Plan: Scale"/)
    expect(body).toMatch(/aria-label="Period: Last 30 days"/)
    expect(body).toContain('>scale</p>')
    expect(body).toMatch(/href="\/admin\/reports\/revenue\/" class="ga-nav-link" aria-current="page"/)
    expect(body).toMatch(/Reports.*?Revenue/s)
    // Only the exportable table offers a download, and it keeps the filters.
    expect(body.match(/data-ga-export/g)).toHaveLength(1)
    expect(body).toContain('href="?plan=scale&amp;_export=1"')
    // No period selector where the page turns it off.
    const trials = (await s.text('/admin/reports/trials/')).body
    expect(trials).not.toContain('aria-label="Period:')
    expect(trials).toMatch(/Growth.*?Free trials/s)
  })

  it('exports a table as CSV with the same filters, and nothing else', async () => {
    const seen: unknown[] = []
    themeSetting.PAGES = pages(seen)
    const res = await s.client.get('/admin/reports/revenue/?plan=scale&_export=1')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8')
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="revenue-top-stores.csv"')
    expect(seen).toEqual(['scale'])
    // A byte-order mark first, so spreadsheets read the file as UTF-8 (text() strips it).
    const bytes = new Uint8Array(await res.clone().arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const text = await res.text()
    expect(text).toBe(
      'Store,Revenue\r\n"Tin ""Pata"", Ltd",1900\r\n"\'=HYPERLINK(""http://evil"")",-5\r\n,0\r\n',
    )
    // Not exportable, not a table, out of range, not a number.
    for (const i of ['2', '0', '9', 'x', '']) {
      expect((await s.client.get(`/admin/reports/revenue/?_export=${i}`)).status).toBe(404)
    }
  })

  it('quotes CSV cells and neutralises formulas in text, not in numbers', () => {
    expect(
      tableCsv({
        columns: ['a', 'b'],
        rows: [
          ['+1', -1],
          ['@x', 'plain'],
          ['line\nbreak', null],
        ],
      }),
    ).toBe('a,b\r\n\'+1,-1\r\n\'@x,plain\r\n"line\nbreak",\r\n')
  })

  it('answers 404 for an unknown page and 403 without the permission', async () => {
    themeSetting.PAGES = pages()
    expect((await s.client.get('/admin/reports/nope/')).status).toBe(404)
    expect((await s.client.get('/admin/reports/gated/')).status).toBe(403)
    // The model admin pages still work behind the report prefix's sibling routes.
    expect((await s.client.get('/admin/blog/post/')).status).toBe(200)

    const staff = await User.objects.createUser('limited', 'l@example.com', 'secret-pass-123', {
      isStaff: true,
    })
    await s.client.forceLogin(staff)
    try {
      expect((await s.client.get('/admin/reports/trials/')).status).toBe(403)
      expect((await s.client.get('/admin/reports/revenue/')).status).toBe(200)
      const body = (await s.text('/admin/')).body
      expect(body).toContain('/admin/reports/revenue/')
      expect(body).not.toContain('/admin/reports/trials/')
      // CSV export is behind the same checks.
      expect((await s.client.get('/admin/reports/trials/?_export=0')).status).toBe(403)
    } finally {
      await s.client.forceLogin(await User.objects.get({ username: 'admin' }))
    }
  })

  it('sends anonymous visitors to the login page', async () => {
    themeSetting.PAGES = pages()
    await s.client.logout()
    try {
      const res = await s.client.get('/admin/reports/revenue/')
      expect(res.status).toBe(302)
      expect(res.headers.get('location')).toContain('/admin/login/?next=%2Fadmin%2Freports%2Frevenue%2F')
    } finally {
      await s.client.forceLogin(await User.objects.get({ username: 'admin' }))
    }
  })
})
