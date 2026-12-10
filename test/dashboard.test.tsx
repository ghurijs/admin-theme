import { setAdminTheme } from '@ghuri/admin'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { AdminThemeConfig, Chart, DEFAULT_PERIODS, dashboardSetting, resolvePeriod } from '../src/index'
import { Post } from './app/models'
import { APPS, resetThemeSetting, setupSite, themeSetting } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  await Post.objects.create({ title: 'One', slug: 'one' })
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})
beforeEach(() => resetThemeSetting())

describe('settings helpers', () => {
  it('normalise the setting and resolve periods with the range before them', () => {
    expect(dashboardSetting(undefined)).toBeNull()
    expect(dashboardSetting({ widgets: [] })).toBeNull()
    expect(dashboardSetting([{ type: 'links', links: [] }])).toEqual({
      widgets: [{ type: 'links', links: [] }],
    })
    const now = new Date('2026-12-15T00:00:00Z')
    const p = resolvePeriod({ widgets: [] }, '7d', now)
    expect(p.key).toBe('7d')
    expect(p.start.toISOString()).toBe('2026-12-08T00:00:00.000Z')
    expect(p.previousStart.toISOString()).toBe('2026-12-01T00:00:00.000Z')
    expect(p.previousEnd).toEqual(p.start)
    expect(resolvePeriod({ widgets: [] }, 'nope', now).key).toBe('30d')
    expect(resolvePeriod({ widgets: [], defaultPeriod: '90d' }, null, now).key).toBe('90d')
    expect(DEFAULT_PERIODS.map((x) => x.days)).toEqual([7, 30, 90])
  })
})

describe('the dashboard', () => {
  it('keeps the app list when nothing is declared', async () => {
    const { body } = await s.text('/admin/')
    expect(body).toContain('<h1 class="ga-h1">Site administration</h1>')
    expect(body).not.toContain('ga-dash-grid')
  })

  it('renders every widget kind with data from its function and the chosen period', async () => {
    const seen: string[] = []
    themeSetting.DASHBOARD = {
      widgets: [
        {
          type: 'stat',
          title: 'Posts',
          async data(q) {
            seen.push(q.period.key)
            return { value: await Post.objects.count(), trend: 12.4, href: '/admin/blog/post/' }
          },
        },
        { type: 'stat', title: 'Revenue', data: () => ({ value: 'BDT 8.42L', trend: -3.2 }) },
        { type: 'stat', title: 'Costs', data: () => ({ value: 10, trend: -5, invertTrend: true }) },
        { type: 'stat', title: 'Pending', data: () => ({ value: 7, attention: true }) },
        {
          type: 'chart',
          title: 'Orders per day',
          data: () => ({
            labels: ['Nov 19', 'Nov 20', 'Nov 21'],
            series: [
              { label: 'This period', values: [3, 5, 8] },
              { label: 'Previous', values: [2, 4, 4] },
            ],
          }),
        },
        { type: 'recent-actions', href: '/admin/admin/logentry/' },
        { type: 'links', links: [{ label: 'Add post', href: '/admin/blog/post/add/', icon: 'plus' }] },
        {
          type: 'table',
          title: 'Top posts',
          data: () => ({
            columns: ['Title', 'Views'],
            rows: [
              [{ text: 'One', href: '/x/' }, 1200],
              ['Two', null],
            ],
          }),
        },
      ],
    }
    const { status, body } = await s.text('/admin/?period=7d')
    expect(status).toBe(200)
    expect(seen).toEqual(['7d'])
    expect(body).toContain('<h1 class="ga-h1">Dashboard</h1>')
    expect(body).toContain('Welcome back, admin · figures for the last 7 days')
    expect(body).toMatch(/aria-label="Period: Last 7 days"/)
    expect(body).toMatch(/<a href="\?period=30d" class="ga-menu-item">/)
    // stats
    expect(body).toMatch(/<p class="ga-stat-value"><a href="\/admin\/blog\/post\/">1<\/a><\/p>/)
    expect(body).toMatch(/class="ga-trend is-good">.*?\+12\.4%/s)
    expect(body).toMatch(
      /BDT 8\.42L<\/p><\/div><div class="ga-stat-foot"><span class="ga-trend is-bad">.*?-3\.2%/s,
    )
    expect(body).toMatch(/>10<\/p><\/div><div class="ga-stat-foot"><span class="ga-trend is-good">/)
    expect(body).toContain('needs attention')
    // chart: SVG bars, a legend, ticks and a data table for screen readers
    expect(body).toContain('class="ga-chart-svg"')
    expect(body.match(/class="ga-bar is-main"/g)?.length).toBe(3)
    expect(body.match(/class="ga-bar is-compare"/g)?.length).toBe(3)
    expect(body).toContain(
      'aria-label="Orders per day. This period: total 16, peak 8; Previous: total 10, peak 4"',
    )
    expect(body).toMatch(/<table class="sr-only"><caption>Orders per day<\/caption>/)
    // the other widgets
    expect(body).toContain('id="ga-w5-title"')
    expect(body).toMatch(/<a href="\/admin\/admin\/logentry\/" class="ga-link text-sm">View all<\/a>/)
    expect(body).toMatch(/<a href="\/admin\/blog\/post\/add\/" class="ga-btn ga-btn-secondary"><svg/)
    expect(body).toMatch(
      /<td><a href="\/x\/" class="ga-link">One<\/a><\/td><td class="tabular-nums">1,200<\/td>/,
    )
    expect(body).not.toContain('id="content-main"')
  })

  it('shows an error state for a failing widget and still renders the rest', async () => {
    themeSetting.DASHBOARD = [
      {
        type: 'stat',
        title: 'Broken',
        data: () => {
          throw new Error('database is down')
        },
      },
      { type: 'chart', title: 'Also broken', data: async () => Promise.reject(new Error('nope')) },
      { type: 'stat', title: 'Fine', data: () => ({ value: 42 }) },
    ]
    const { status, body } = await s.text('/admin/')
    expect(status).toBe(200)
    expect(body.match(/class="ga-dash-error" role="status"/g)?.length).toBe(2)
    expect(body).toContain('This widget could not be loaded.')
    expect(body).not.toContain('database is down') // DEBUG is off
    expect(body).toContain('>42</p>')
  })

  it('can also show the app list', async () => {
    themeSetting.DASHBOARD = {
      widgets: [{ type: 'stat', title: 'X', data: () => ({ value: 1 }) }],
      showApps: true,
      title: 'Overview',
    }
    const { body } = await s.text('/admin/')
    expect(body).toContain('<h1 class="ga-h1">Overview</h1>')
    expect(body).toContain('id="content-main"')
  })
})

describe('Chart', () => {
  it('draws a plain line, and fills under it as an area', () => {
    const html = String(
      <Chart
        id="c"
        title="Visits"
        kind="line"
        data={{ labels: ['a', 'b'], series: [{ label: 'Now', values: [1, 2] }] }}
      />,
    )
    expect(html).toContain('<polyline points="150,124 450,8"')
    expect(html).not.toContain('class="ga-chart-area"')
    expect(html).not.toContain('ga-legend')
    const area = String(
      <Chart
        id="c"
        title="Visits"
        kind="area"
        data={{ labels: ['a', 'b'], series: [{ label: 'Now', values: [1, 2] }] }}
      />,
    )
    expect(area).toContain('<polygon points="150,240 150,124 450,8 450,240" class="ga-chart-area"')
  })
})
