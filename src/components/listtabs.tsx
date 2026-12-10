// Tabs over a change list, one per value of a choices field, each with its count: All 38 · Found 9 · … Opt-in per
// admin with `listTabs = 'status'`. A tab is the same `<field>__exact` lookup as the field's list filter, so the two
// agree; the counts cover the rows the list would show on that tab: the search and every other active filter.
import type { ChangeList } from '@ghuri/admin'
import { ERROR_FLAG, PAGE_VAR } from '@ghuri/admin'
import { ImproperlyConfigured } from '@ghuri/core'
import type { QuerySet } from '@ghuri/orm'

export type ListTabsOption =
  | string
  | {
      field: string
      /** Values to show, in order (default: every choice), each a value or `[value, label]` to relabel it. */
      choices?: Array<string | [string, string]>
      /** Label of the first tab (default "All"). */
      all?: string
    }

interface Tab {
  label: string
  href: string
  count: number
  active: boolean
}

export function listTabsOption(
  modelAdmin: unknown,
): { field: string; choices?: Array<string | [string, string]>; all: string } | null {
  const v = (modelAdmin as { listTabs?: unknown } | undefined)?.listTabs
  if (typeof v === 'string' && v) return { field: v, all: 'All' }
  if (v && typeof v === 'object' && typeof (v as any).field === 'string')
    return { field: (v as any).field, choices: (v as any).choices, all: (v as any).all ?? 'All' }
  return null
}

/** Query parameters the changelist never treats as lookups (@ghuri/admin's IGNORED_PARAMS, page, error flag). */
const NOT_LOOKUPS = new Set([
  'all',
  'o',
  'q',
  '_popup',
  '_to_field',
  '_changelist_filters',
  PAGE_VAR,
  ERROR_FLAG,
])

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The list's queryset with every active filter except the parameters in `without` (the tab's own lookups), before
 * ordering and paging: the filter specs that did not use them, the date hierarchy, the remaining lookups, then the
 * search. Mirrors @ghuri/admin's ChangeList.getQueryset, from its public state.
 */
async function querysetWithout(cl: ChangeList, without: string[]): Promise<{ qs: QuerySet<any> }> {
  const skip = (k: string) => without.includes(k)
  let qs = cl.rootQueryset
  const used = new Set<string>()
  for (const spec of cl.filterSpecs) {
    const keys = [...spec.usedParameters.keys()]
    for (const k of keys) used.add(k)
    if (keys.some(skip)) continue
    // QuerySets are thenable: await only a Promise (of `{ qs }`), never the QuerySet itself.
    const next = spec.queryset(cl.c, qs)
    if (next instanceof Promise) {
      const r = await next
      if (r) qs = r.qs
    } else if (next) qs = next
  }
  const dh = cl.dateHierarchy
  if (dh) {
    for (const part of ['year', 'month', 'day']) used.add(`${dh.field}__${part}`)
    if (dh.year !== undefined) {
      const { year, month, day } = dh
      let from: string
      let to: string
      if (month !== undefined && day !== undefined) {
        from = `${year}-${pad(month)}-${pad(day)}`
        const d = new Date(`${from}T00:00:00Z`)
        d.setUTCDate(d.getUTCDate() + 1)
        to = d.toISOString().slice(0, 10)
      } else if (month !== undefined) {
        from = `${year}-${pad(month)}-01`
        to = month === 12 ? `${year + 1}-01-01` : `${year}-${pad(month + 1)}-01`
      } else {
        from = `${year}-01-01`
        to = `${year + 1}-01-01`
      }
      qs = qs.filter({ [`${dh.field}__gte`]: from, [`${dh.field}__lt`]: to })
    }
  }
  const lookup: Record<string, unknown> = {}
  for (const [k, v] of cl.params) {
    if (NOT_LOOKUPS.has(k) || used.has(k) || skip(k)) continue
    if (k.endsWith('__in')) lookup[k] = v.split(',')
    else if (k.endsWith('__isnull')) lookup[k] = !['', 'false', '0'].includes(v.toLowerCase())
    else lookup[k] = v
  }
  if (Object.keys(lookup).length) qs = qs.filter(lookup)
  if (cl.query) [qs] = await cl.modelAdmin.getSearchResults(cl.c, qs, cl.query)
  // Wrapped: an async function returning a QuerySet would resolve it (QuerySets are thenable).
  return { qs }
}

async function tabs(cl: ChangeList): Promise<Tab[] | null> {
  const opt = listTabsOption(cl.modelAdmin)
  if (!opt || cl.isPopup) return null
  const meta = (cl.model as any)._meta
  const field = meta.findField(opt.field)
  const all: Array<[unknown, string]> = field?.choices ?? []
  if (!field || !all.length) {
    throw new ImproperlyConfigured(
      `${cl.modelAdmin.constructor.name}.listTabs refers to '${opt.field}', which is ${
        field ? 'not a field with choices' : 'not a field'
      } of ${meta.objectName}.`,
    )
  }
  const shown: Array<[unknown, string]> = opt.choices
    ? opt.choices.flatMap((c) => {
        const [value, label] = Array.isArray(c) ? c : [c, undefined]
        const choice = all.find(([v]) => String(v) === value)
        return choice ? [[choice[0], label ?? choice[1]] as [unknown, string]] : []
      })
    : all
  const param = `${opt.field}__exact`
  const current = cl.params.get(param)
  const { qs: base } = await querysetWithout(cl, [param, `${opt.field}__isnull`])
  const counts = await Promise.all([
    base.count(),
    ...shown.map(([v]) => base.filter({ [opt.field]: v }).count()),
  ])
  return [
    {
      label: opt.all,
      href: cl.getQueryString({}, [param, `${opt.field}__isnull`, PAGE_VAR]),
      count: counts[0],
      active: current === null,
    },
    ...shown.map(([v, label], i) => ({
      label: String(label),
      href: cl.getQueryString({ [param]: String(v) }, [`${opt.field}__isnull`, PAGE_VAR]),
      count: counts[i + 1],
      active: current === String(v),
    })),
  ]
}

/** The tab strip; rendered inside `#changelist`, so htmx swaps it with the list. */
export async function ListTabs({ cl }: { cl: ChangeList }) {
  const list = await tabs(cl)
  // An async component must return markup: hono cannot render a null it resolves to.
  if (!list) return <></>
  return (
    <nav class="ga-list-tabs" aria-label="Show">
      {list.map((t) => (
        <a
          href={t.href}
          class={`ga-list-tab${t.active ? ' is-active' : ''}`}
          aria-current={t.active ? 'page' : undefined}
        >
          {t.label}
          <span class="ga-count">{t.count}</span>
        </a>
      ))}
    </nav>
  )
}
