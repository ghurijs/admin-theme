// Report pages: pages a project declares in ADMIN_THEME.PAGES, built from the dashboard's widgets, each with a
// sidebar entry, its own filters and an optional permission. Their views are mounted by the project
// (`path('admin/', include(themeUrls()))`, before the admin's own urls) and run behind the admin
// site's staff check.
import { type AdminContext, type AdminSite, admin } from '@ghuri/admin'
import { Http404, PermissionDenied, path, reverse, type UrlEntry } from '@ghuri/core'
import type { Context } from 'hono'
import { PageHeader } from './components/layout'
import {
  BoardControls,
  type BoardSpec,
  boardState,
  EXPORT_VAR,
  type TableWidget,
  tableCsv,
  WidgetGrid,
} from './dashboard'
import { siteUrlName } from './registry'
import { themeSettings } from './settings'

export interface ReportPage extends BoardSpec {
  /** Last segment of the page's URL (letters, digits, `-`, `_`). */
  slug: string
  title: string
  subtitle?: string
  /** A Lucide name from the theme's set, or a raw `<svg>` string (default: a chart). */
  icon?: string
  /** Heading the page is listed under in the sidebar (default "Reports"). */
  section?: string
  /**
   * Who may open the page besides being staff: a permission (`'billing.view_plansale'`), or a function.
   * Unset: every staff user.
   */
  permission?: string | ((ctx: AdminContext) => boolean | Promise<boolean>)
}

/**
 * Name of the report view's URL on the default site: `reverse('admin_theme_report', { slug })`. Another site's is
 * `reportUrlName(site)` (`admin_theme_report__<site name>`).
 */
export const REPORT_URL_NAME = 'admin_theme_report'

/** The report view's URL name for one admin site (see `siteUrlName`). */
export function reportUrlName(site: { name: string }): string {
  return siteUrlName(REPORT_URL_NAME, site)
}

/** Byte-order mark: makes spreadsheets read a CSV file as UTF-8. */
const BOM = String.fromCharCode(0xfeff)

const SLUG = /^[-a-zA-Z0-9_]+$/

/** The declared pages (those with a usable slug and title; a repeated slug keeps the first). */
export function reportPages(): ReportPage[] {
  const raw = themeSettings().PAGES
  if (!Array.isArray(raw)) return []
  const seen = new Set<string>()
  return raw.filter((p) => {
    if (!p || typeof p.slug !== 'string' || !SLUG.test(p.slug) || !p.title || seen.has(p.slug)) return false
    if (!Array.isArray(p.widgets)) return false
    seen.add(p.slug)
    return true
  })
}

/** May the request's user open the page? (The admin site has already checked that they are staff.) */
export async function canViewReport(ctx: AdminContext, page: ReportPage): Promise<boolean> {
  const perm = page.permission
  if (!perm) return true
  try {
    if (typeof perm === 'function') return !!(await perm(ctx))
    return !!(await (ctx.user as any).hasPerm(perm))
  } catch {
    return false
  }
}

/** The page's URL on `site` (default: `admin.site`), or null while `themeUrls(site)` is not in the URLconf. */
export function reportUrl(slug: string, site: { name: string } = admin.site): string | null {
  try {
    return reverse(reportUrlName(site), { slug })
  } catch {
    return null
  }
}

export interface ReportLink {
  page: ReportPage
  url: string
  current: boolean
}

/** The pages the user may open, in declared order, grouped by sidebar section. */
export async function visibleReports(
  ctx: AdminContext,
): Promise<Array<{ section: string; links: ReportLink[] }>> {
  const pages = reportPages()
  if (!pages.length || !ctx.hasPermission) return []
  const here = new URL(ctx.c.req.url).pathname
  const groups: Array<{ section: string; links: ReportLink[] }> = []
  for (const page of pages) {
    const url = reportUrl(page.slug, ctx.site)
    if (!url || !(await canViewReport(ctx, page))) continue
    const section = page.section ?? 'Reports'
    let group = groups.find((g) => g.section === section)
    if (!group) {
      group = { section, links: [] }
      groups.push(group)
    }
    group.links.push({ page, url, current: url === here })
  }
  return groups
}

async function ReportBody({ ctx, page }: { ctx: AdminContext; page: ReportPage }) {
  const state = await boardState(ctx, page)
  return (
    <div class="ga-page ga-report">
      <PageHeader
        title={page.title}
        subtitle={page.subtitle}
        actions={state.filters.length || state.period ? <BoardControls ctx={ctx} state={state} /> : null}
      />
      <div id="content-main">
        <WidgetGrid ctx={ctx} widgets={page.widgets} query={state.query} exportable />
      </div>
    </div>
  )
}

/** A report page, rendered through the active theme's `Page`. */
export function ReportPageView({ ctx, page }: { ctx: AdminContext; page: ReportPage }) {
  const { Page } = ctx.theme
  return (
    <Page
      ctx={ctx}
      title={page.title}
      heading={null}
      bodyClass={`report-${page.slug}`}
      breadcrumbs={[
        { label: 'Home', url: ctx.urls.index },
        { label: page.section ?? 'Reports' },
        { label: page.title },
      ]}
      navSidebar
    >
      <ReportBody ctx={ctx} page={page} />
    </Page>
  )
}

function csvName(page: ReportPage, w: TableWidget): string {
  const part = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
  return `${[part(page.slug), part(w.title)].filter(Boolean).join('-') || 'export'}.csv`
}

async function reportView(site: AdminSite, c: Context): Promise<Response> {
  const page = reportPages().find((p) => p.slug === c.req.param('slug'))
  if (!page) throw new Http404('The requested admin page does not exist.')
  const ctx = await site.eachContext(c)
  if (!(await canViewReport(ctx, page))) throw new PermissionDenied()
  const exportIndex = c.req.query(EXPORT_VAR)
  if (exportIndex !== undefined) {
    const w = page.widgets[Number(exportIndex)]
    if (!/^\d+$/.test(exportIndex) || !w || w.type !== 'table' || !w.exportable) {
      throw new Http404('This table cannot be exported.')
    }
    const state = await boardState(ctx, page)
    const csv = tableCsv(await w.data(state.query))
    return new Response(`${BOM}${csv}`, {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${csvName(page, w)}"`,
        'Cache-Control': 'no-store',
      },
    })
  }
  return site.render(c, <ReportPageView ctx={ctx} page={page} />)
}

/**
 * URL patterns of the report pages. Include them in the URLconf **before** the admin's own urls, whose
 * catch-all would otherwise answer first:
 *
 *     path('admin/reports/', include(reportUrls())),
 *     path('admin/', admin.site.urls),
 *
 * Pass a custom `AdminSite` to run the pages behind that site's login and theme.
 */
export function reportUrls(site: AdminSite = admin.site): UrlEntry[] {
  return [
    path(
      '<slug:slug>/',
      site.adminView((c) => reportView(site, c)),
      { name: reportUrlName(site) },
    ),
  ]
}
