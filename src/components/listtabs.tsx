// Tabs over a change list, one per value of a choices field, each with its count: All 38 · Found 9 · … Opt-in per
// admin with `listTabs = 'status'`. A tab is the same `<field>__exact` lookup as the field's list filter, so the two
// agree; the counts cover every row that matches the search, whatever the other filters.
import type { ChangeList } from '@ghuri/admin'
import { PAGE_VAR } from '@ghuri/admin'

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

async function tabs(cl: ChangeList): Promise<Tab[] | null> {
  const opt = listTabsOption(cl.modelAdmin)
  if (!opt || cl.isPopup) return null
  const field =
    (cl.model as any)._meta.findField?.(opt.field) ?? (cl.model as any)._meta.getField?.(opt.field)
  const all: Array<[unknown, string]> = field?.choices ?? []
  if (!all.length) return null
  const shown: Array<[unknown, string]> = opt.choices
    ? opt.choices.flatMap((c) => {
        const [value, label] = Array.isArray(c) ? c : [c, undefined]
        const choice = all.find(([v]) => String(v) === value)
        return choice ? [[choice[0], label ?? choice[1]] as [unknown, string]] : []
      })
    : all
  const param = `${opt.field}__exact`
  const current = cl.params.get(param)
  const [base] = await cl.modelAdmin.getSearchResults(cl.c, cl.rootQueryset, cl.query)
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
