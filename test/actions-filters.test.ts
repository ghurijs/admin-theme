import { admin, setAdminTheme } from '@ghuri/admin'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { filterValueLabel, shortDate } from '../src/components/changelist'
import { AdminThemeConfig } from '../src/index'
import { Event } from './app/models'
import { APPS, setupSite } from './helpers'

let s: Awaited<ReturnType<typeof setupSite>>
let event: Event
beforeAll(async () => {
  setAdminTheme(null)
  s = await setupSite([...APPS, AdminThemeConfig])
  await s.superuser()
  event = await Event.objects.create({ title: 'Launch', day: '2026-12-15', seats: 40, kind: 'talk' } as any)
  await Event.objects.create({ title: 'Hack day', day: '2026-12-01', seats: 120, kind: 'workshop' } as any)
})
afterAll(async () => {
  await s?.db.teardown()
  setAdminTheme(null)
})

const token = (html: string) => html.match(/name="csrfmiddlewaretoken" value="([^"]+)"/)![1]

describe('row actions', () => {
  it('render the primary action as an always-shown quick action and a three-dot menu of submit buttons', async () => {
    const { body } = await s.text('/admin/blog/event/')
    expect(body).toContain('<th scope="col" class="ga-th-actions"><span class="sr-only">Actions</span></th>')
    expect(body).toMatch(
      new RegExp(
        `<button type="submit" formaction="/admin/blog/event/${event.pk}/actions/goLive/\\?_from=row" formmethod="post" formnovalidate="" class="ga-btn ga-btn-secondary ga-btn-sm ga-row-quick" data-primary="">`,
      ),
    )
    expect(body).toMatch(
      /<details class="ga-row-menu" data-ga-popover="true"><summary class="ga-row-menu-btn">/,
    )
    expect(body).toContain('<span class="sr-only">Actions for Launch</span>')
    expect(body).toMatch(
      new RegExp(`<a href="/admin/blog/event/${event.pk}/change/" class="ga-menu-item"><svg`),
    )
    expect(body).toMatch(
      /formaction="[^"]+\/actions\/cancel\/\?_from=row" formmethod="post" formnovalidate="" class="ga-menu-item" data-confirm="Are you sure you want to run “Cancel event”\?"/,
    )
  })

  it('end the menu with a red Delete, after a divider, linking to the delete page', async () => {
    const { body } = await s.text('/admin/blog/event/')
    const menu = body.match(
      new RegExp(
        `formaction="/admin/blog/event/${event.pk}/actions/cancel/[^"]*"(?:(?!</details>).)*</details>`,
        's',
      ),
    )![0]
    expect(menu).toMatch(
      new RegExp(
        `<div class="ga-menu-sep" role="separator"></div><a href="/admin/blog/event/${event.pk}/delete/(\\?[^"]*)?" class="ga-menu-item ga-menu-danger"><svg[^>]*>(?:(?!</svg>).)*</svg>Delete</a></div></details>$`,
        's',
      ),
    )
  })

  it('leave Delete out when the user may not delete the row', async () => {
    const ma = admin.site.getModelAdmin(Event) as any
    ma.hasDeletePermission = async () => false
    try {
      const { body } = await s.text('/admin/blog/event/')
      expect(body).toContain('class="ga-row-menu"')
      expect(body).not.toContain('ga-menu-sep')
      expect(body).not.toMatch(/\/delete\/[^"]*" class="ga-menu-item ga-menu-danger"/)
    } finally {
      delete ma.hasDeletePermission
    }
  })

  it('run through the changelist form (CSRF included) and land back on the list', async () => {
    const page = await s.text('/admin/blog/event/')
    const res = await s.client.post(`/admin/blog/event/${event.pk}/actions/goLive/?_from=row`, {
      form: { csrfmiddlewaretoken: token(page.body) },
    })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toContain('/admin/blog/event/')
    expect(((await Event.objects.get({ pk: event.pk })) as any).live).toBe(true)
  })

  it('answer an unconfirmed "confirm" action with the themed confirmation page', async () => {
    const page = await s.text('/admin/blog/event/')
    const res = await s.client.post(`/admin/blog/event/${event.pk}/actions/cancel/?_from=row`, {
      form: { csrfmiddlewaretoken: token(page.body) },
    })
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(html).toContain('<h1 class="ga-h1">Cancel event?</h1>')
    expect(html).toContain('Are you sure you want to run “Cancel event”?')
    expect(html).toContain('<input type="hidden" name="_confirmed" value="1"/>')
    expect(html).toContain('class="button cancel-link ga-btn ga-btn-secondary"')
  })
})

describe('change-form actions', () => {
  it('show the primary detail action filled, one more beside it, and the rest in a menu', async () => {
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    const tools = body.slice(body.indexOf('ga-object-tools'), body.indexOf('id="content-main"'))
    expect(tools).toMatch(
      /<button type="submit" class="ga-btn ga-btn-primary"><svg[^>]*>.*?<\/svg>Go live<\/button>/s,
    )
    expect(tools).toMatch(
      /class="ga-btn ga-btn-secondary" data-confirm="Email everyone\?"><svg[^>]*>.*?<\/svg>Send reminder/s,
    )
    expect(tools).toMatch(/<details class="ga-header-menu" data-ga-popover="true">.*Duplicate.*Cancel event/s)
    // an unknown icon name draws no icon
    expect(tools).toMatch(/<button type="submit" class="ga-menu-item">Duplicate<\/button>/)
    expect(tools.match(/name="csrfmiddlewaretoken"/g)?.length).toBe(4)
  })

  it('put submit-line actions in the save bar (and in "More actions" on phones)', async () => {
    const { body } = await s.text(`/admin/blog/event/${event.pk}/change/`)
    expect(body).toMatch(
      /<button type="submit" name="_submit_action" value="saveAndLive" class="ga-btn ga-btn-secondary ga-submit-action max-sm:hidden">/,
    )
    expect(body).toMatch(
      /<button type="submit" name="_submit_action" value="saveAndLive" class="ga-menu-item">Save and go live<\/button>/,
    )
  })
})

describe('range and multiple-choice filters', () => {
  it('render the date range as presets plus From / To inputs in a GET form', async () => {
    const { body } = await s.text('/admin/blog/event/')
    expect(body).toMatch(
      /<details class="ga-filter ga-filter-date-range" data-ga-popover="true" data-filter-title="day">/,
    )
    expect(body).toContain('<ul class="ga-filter-presets" aria-label="Day presets">')
    expect(body).toMatch(
      /<form method="get" class="ga-filter-form ga-filter-form-range changelist-filter-form date-range">/,
    )
    expect(body).toMatch(
      /<label for="gaf0-day__from" class="ga-label block">From<\/label><input type="date" name="day__from" id="gaf0-day__from" value=""/,
    )
    expect(body).toContain('<span class="ga-filter-value">Any date</span>')
  })

  it('render the numeric range with "no limit" placeholders and the multiple choice with counts', async () => {
    const { body } = await s.text('/admin/blog/event/')
    expect(body).toMatch(
      /<input type="number" name="seats__gte" id="gaf1-seats__gte" value="" placeholder="no limit" step="1"/,
    )
    expect(body).toMatch(
      /<label class="ga-filter-option" data-label="talk"><input type="checkbox" name="kind__in" value="talk"\/><span class="flex-1 truncate">Talk<\/span><span class="ga-filter-option-count">1<\/span>/,
    )
    // phones get the same forms inside the Filters panel
    expect(body).toContain('id="gam1-seats__gte"')
    expect(body).toContain('id="gam0-day__from"')
  })

  it('apply, show the value on the chip, and offer a clear link', async () => {
    const { body } = await s.text(
      '/admin/blog/event/?day__from=2026-12-10&day__to=2026-12-31&seats__gte=100&kind__in=talk&kind__in=workshop',
    )
    expect(body).toMatch(
      /ga-filter-btn is-active"><svg[^>]*>.*?<\/svg><span class="ga-filter-name">Day<\/span><span class="ga-filter-value">Dec 10 – Dec 31<\/span>/s,
    )
    expect(body).toContain('<span class="ga-filter-value">≥ 100</span>')
    expect(body).toMatch(/<span class="ga-filter-name">Kind<\/span><span class="ga-filter-count">2<\/span>/)
    expect(body).toContain('aria-label="Clear the day filter"')
    expect(body).toContain('0 events') // nothing on or after Dec 10 with 100+ seats
  })

  it('label values', () => {
    expect(shortDate('2026-12-01', 2026)).toBe('Dec 1')
    expect(shortDate('2025-12-01', 2026)).toBe('Dec 1, 2025')
    const form = (inputs: string[], kind: any = 'numeric-range') => ({
      title: 'x',
      choices: [],
      form: {
        kind,
        hidden: [],
        inputs: inputs.map((value, i) => ({ name: `n${i}`, label: '', type: 'number', value })),
        name: null,
        options: [],
        clearQueryString: '?',
        errors: [],
        active: true,
      },
    })
    expect(filterValueLabel(form(['', '']) as any)).toBe('Any')
    expect(filterValueLabel(form(['', '5']) as any)).toBe('≤ 5')
    expect(filterValueLabel(form(['1', '5']) as any)).toBe('1 – 5')
  })
})
