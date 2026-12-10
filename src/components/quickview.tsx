// Quick view: an object's details in a side drawer over its change list, without leaving the list. Opt-in per
// admin with a `quickView` property; the page is served by `themeUrls()` and framed by admin-theme.js.
import { type AdminContext, type AdminSite, CsrfInput, labelForField, quote, unquote } from '@ghuri/admin'
import { Http404, PermissionDenied, reverse } from '@ghuri/core'
import type { Context } from 'hono'
import type { Child } from 'hono/jsx'
import { Icon } from '../icons'
import { siteUrlName } from '../registry'
import { ActionIcon } from './changelist'
import { Head } from './layout'

export const QUICK_VIEW_URL_NAME = 'admin_theme_quick_view'

/**
 * The quick view's URL name for one admin site: `admin_theme_quick_view` on the default site, else
 * `admin_theme_quick_view__<site name>`. Each `themeUrls(site)` registers its own, so a row on a custom site links
 * to that site's quick view, not to the first one mounted.
 */
export function quickViewUrlName(site: { name: string }): string {
  return siteUrlName(QUICK_VIEW_URL_NAME, site)
}

/**
 * What the quick view shows: `true` (every fieldset of the change form, read-only), a list of field names, or
 * `{ fieldsets: [...] }` naming fieldsets by name or index.
 */
export type QuickViewOption = true | string[] | { fieldsets: Array<string | number> }

export function quickViewOption(modelAdmin: unknown): QuickViewOption | null {
  const v = (modelAdmin as { quickView?: unknown } | undefined)?.quickView
  if (v === true) return true
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v as string[]
  if (v && typeof v === 'object' && Array.isArray((v as any).fieldsets))
    return v as { fieldsets: Array<string | number> }
  return null
}

/**
 * The quick view URL of one object on its admin's site, or null when the admin has none or `themeUrls(site)` is
 * not installed for that site.
 * `preserved` (the changelist's query) travels as `_changelist_filters`, so actions return to the same list.
 */
export function quickViewUrl(modelAdmin: any, pk: unknown, preserved = ''): string | null {
  if (!quickViewOption(modelAdmin) || pk === undefined || pk === null) return null
  const meta = modelAdmin.model?._meta
  try {
    const url = reverse(quickViewUrlName(modelAdmin.adminSite), {
      app_label: meta.appLabel,
      model_name: meta.modelName,
      object_id: quote(pk),
    })
    return preserved ? `${url}?${new URLSearchParams({ _changelist_filters: preserved })}` : url
  } catch {
    return null
  }
}

interface QuickSection {
  name: string | null
  rows: Array<{ label: string; value: Child }>
}

/** Field names out of a fieldsets definition (`[name, { fields: [...] }]`, fields may be grouped in arrays). */
function fieldsOf(fs: any): string[] {
  const fields = fs?.[1]?.fields ?? []
  return fields.flat(2).filter((f: unknown): f is string => typeof f === 'string')
}

async function sections(c: Context, ma: any, obj: any, option: QuickViewOption): Promise<QuickSection[]> {
  const model = ma.model
  const row = async (name: string) => ({
    label: labelForField(name, model, ma),
    value: await ma.readonlyContent(name, obj),
  })
  if (Array.isArray(option)) return [{ name: null, rows: await Promise.all(option.map(row)) }]
  const all: any[] = await ma.getFieldsets(c, obj)
  const chosen =
    option === true
      ? all
      : all.filter((fs, i) =>
          option.fieldsets.some((ref) => (typeof ref === 'number' ? ref === i : ref === fs[0])),
        )
  const out: QuickSection[] = []
  for (const fs of chosen) out.push({ name: fs[0] ?? null, rows: await Promise.all(fieldsOf(fs).map(row)) })
  return out
}

export interface QuickViewPageProps {
  ctx: AdminContext
  title: string
  subtitle: string
  changeUrl: string | null
  actions: Array<{
    description: string
    url: string
    primary: boolean
    icon: string | null
    confirm: string | null
  }>
  sections: QuickSection[]
}

/** The framed page: header with the object's actions, then its fields read-only. Links and actions leave the frame. */
export function QuickViewPage(p: QuickViewPageProps) {
  const { ctx } = p
  const isEmpty = (v: Child) => v === '' || v === null || v === undefined || v === '-'
  return (
    <html lang="en" dir="ltr">
      <Head ctx={ctx} title={p.title} />
      <body class="ga ga-quick" data-admin-utc-offset="0">
        <main class="ga-quick-main">
          <header class="ga-quick-head">
            <p class="ga-quick-kind">{p.subtitle}</p>
            <h1 class="ga-quick-title">{p.title}</h1>
            <form method="post" class="ga-quick-actions" target="_top">
              <CsrfInput token={ctx.csrfToken} />
              {p.actions.map((a) => (
                <button
                  type="submit"
                  formaction={a.url}
                  class={`ga-btn ga-btn-sm ${a.primary ? 'ga-btn-primary' : 'ga-btn-secondary'}`}
                  data-confirm={a.confirm ?? undefined}
                >
                  <ActionIcon name={a.icon} class="size-3.5" />
                  {a.description}
                </button>
              ))}
              {p.changeUrl ? (
                <a href={p.changeUrl} target="_top" class="ga-btn ga-btn-sm ga-btn-secondary">
                  <Icon name="pencil" class="size-3.5" />
                  Open full page
                </a>
              ) : null}
            </form>
          </header>
          {p.sections.map((s) => {
            const rows = s.rows.filter((r) => !isEmpty(r.value))
            if (!rows.length) return null
            return (
              <section class="ga-quick-section">
                {s.name ? <h2 class="ga-quick-section-title">{s.name}</h2> : null}
                <dl class="ga-quick-fields">
                  {rows.map((r) => (
                    <div class="ga-quick-field">
                      <dt>{r.label}</dt>
                      <dd>{r.value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )
          })}
        </main>
      </body>
    </html>
  )
}

/** GET `quick-view/<app_label>/<model_name>/<object_id>/`: the quick view of one object. */
export async function quickView(site: AdminSite, c: Context): Promise<Response> {
  const { app_label, model_name, object_id } = c.req.param() as Record<string, string>
  const entry = [...site.registry].find(([m]) => {
    const meta = (m as any)._meta
    return meta.appLabel === app_label && meta.modelName === model_name
  })
  if (!entry) throw new Http404('No such model.')
  const [model, ma] = entry as [any, any]
  const option = quickViewOption(ma)
  if (!option) throw new Http404('This admin has no quick view.')
  const obj = await ma.getObject(c, unquote(object_id))
  if (!obj) throw new Http404('No such object.')
  if (!(await ma.hasViewOrChangePermission(c, obj))) throw new PermissionDenied()
  const ctx = await site.eachContext(c)
  const preserved = new URL(c.req.url).searchParams.get('_changelist_filters') ?? ''
  // From the row: the action returns to the change list, with its search, filters, tab and page.
  const query = new URLSearchParams({
    _from: 'row',
    ...(preserved ? { _changelist_filters: preserved } : {}),
  })
  const actions = (await ma.getObjectActions(c, 'detail', obj)).map((a: any) => ({
    description: a.description,
    primary: !!a.primary,
    icon: a.icon ?? null,
    confirm: a.confirm ?? null,
    url: `${site.reverse(`${ma.urlInfo}_action`, { object_id: quote(obj.pk), action: a.name })}?${query}`,
  }))
  actions.sort((a: any, b: any) => Number(b.primary) - Number(a.primary))
  const changeUrl = site.tryReverse(`${ma.urlInfo}_change`, { object_id: quote(obj.pk) })
  const fullPageUrl = changeUrl ? ma.addPreservedFilters(changeUrl, preserved) : null
  const res = await site.render(
    c,
    <QuickViewPage
      ctx={ctx}
      title={String(obj)}
      subtitle={model._meta.verboseName}
      changeUrl={fullPageUrl}
      actions={actions}
      sections={await sections(c, ma, obj, option)}
    />,
  )
  // Shown in the theme's drawer, an iframe on the admin's own origin (as the admin does for its popup pages).
  res.headers.set('X-Frame-Options', 'SAMEORIGIN')
  return res
}
