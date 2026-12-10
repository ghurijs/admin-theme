// The changelist: toolbar (search, filter menus, date hierarchy), bulk-action bar, the result table (a row
// list on small screens) and the pager. Search, filters, sorting and paging are plain links and GET forms;
// with htmx loaded they swap #changelist in place (hx-boost + hx-select) and keep the URL in sync.
// Hooks admin.js and admin-theme.js use: #action-toggle, .actions (.action-counter, .all, .question,
// .select-across), name="action", and the .action-select checkboxes ModelAdmin renders into each row.
import {
  ALL_VAR,
  type ChangeList,
  type ChangeListFilterView,
  type ChangeListPageProps,
  CsrfInput,
  type DateHierarchyView,
  type FilterForm,
  IS_POPUP_VAR,
  PAGE_VAR,
  type ResultHeader,
  type ResultRow,
  SEARCH_VAR,
} from '@ghuri/admin'
import type { Child } from 'hono/jsx'
import { Chart, type ChartData, type ChartKind, type Result, settle, statValue } from '../dashboard'
import { Icon, LUCIDE } from '../icons'
import { cap, PageHeader } from './layout'
import { ListTabs } from './listtabs'
import { quickViewUrl } from './quickview'

/** htmx attributes for links and GET forms that refresh the changelist in place. */
const BOOST = {
  'hx-boost': 'true',
  'hx-target': '#changelist',
  'hx-select': '#changelist',
  // The summary above the list (ModelAdmin.listCharts) follows the same filters; htmx skips it when absent.
  'hx-select-oob': '#ga-list-summary',
  'hx-swap': 'outerHTML show:none',
  'hx-push-url': 'true',
}

function humanize(path: string): string {
  const name = path.replace(/^[\^=@$]/, '').split('__')[0]
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .toLowerCase()
}

function searchPlaceholder(cl: ChangeList): string {
  const fields: string[] = (cl as any).opts?.searchFields ?? (cl.modelAdmin as any)?.searchFields ?? []
  const names = [...new Set(fields.map(humanize))].filter(Boolean)
  return names.length ? `Search ${names.slice(0, 3).join(', ')}${names.length > 3 ? ', …' : ''}` : 'Search…'
}

function SearchForm({ cl, props }: { cl: ChangeList; props: ChangeListPageProps }) {
  const hidden: Array<[string, string]> = []
  for (const [k, v] of cl.params) if (k !== SEARCH_VAR && k !== PAGE_VAR) hidden.push([k, v])
  return (
    <form id="changelist-search" method="get" role="search" class="ga-search" {...BOOST}>
      <label for="searchbar" class="sr-only">
        Search {props.verboseNamePlural}
      </label>
      <Icon name="search" class="ga-search-icon" />
      <input
        type="search"
        name={SEARCH_VAR}
        value={cl.query}
        id="searchbar"
        placeholder={searchPlaceholder(cl)}
        aria-describedby={props.searchHelpText ? 'searchbar_helptext' : undefined}
        data-ga-search
      />
      {hidden.map(([k, v]) => (
        <input type="hidden" name={k} value={v} />
      ))}
      <button type="submit" class="sr-only">
        Search
      </button>
    </form>
  )
}

function activeChoice(f: ChangeListFilterView) {
  const i = f.choices.findIndex((c) => c.selected)
  if (f.form) return { index: i, choice: i >= 0 ? f.choices[i] : null, active: f.form.active }
  return { index: i, choice: i >= 0 ? f.choices[i] : null, active: i > 0 }
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "2026-12-01" → "Dec 1" (with the year when it is not `thisYear`). */
export function shortDate(iso: string, thisYear = new Date().getUTCFullYear()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return iso
  const label = `${SHORT_MONTHS[Number(m[2]) - 1] ?? m[2]} ${Number(m[3])}`
  return Number(m[1]) === thisYear ? label : `${label}, ${m[1]}`
}

/** What a filter's chip says it is set to. */
export function filterValueLabel(f: ChangeListFilterView): string {
  const form = f.form
  const { choice } = activeChoice(f)
  if (!form) return choice?.display ?? 'All'
  if (form.kind === 'multiple') {
    const picked = form.options.filter((o) => o.selected)
    return picked.length === 0 ? 'Any' : picked.length === 1 ? picked[0].label : String(picked.length)
  }
  const [a, b] = form.inputs.map((i) => i.value.trim())
  if (form.kind === 'date-range') {
    if (a && b) return `${shortDate(a)} – ${shortDate(b)}`
    if (a) return `From ${shortDate(a)}`
    if (b) return `Until ${shortDate(b)}`
    return choice && f.choices.indexOf(choice) > 0 ? choice.display : 'Any date'
  }
  if (a && b) return `${a} – ${b}`
  if (a) return `≥ ${a}`
  if (b) return `≤ ${b}`
  return 'Any'
}

function FormFooter({ form }: { form: FilterForm }) {
  return (
    <div class="ga-filter-form-foot">
      <a href={form.clearQueryString} class="ga-filter-form-clear">
        Clear
      </a>
      <button type="submit" class="ga-btn ga-btn-primary ga-btn-sm">
        Apply
      </button>
    </div>
  )
}

/** A range or multiple-choice filter's GET form (the admin's FilterForm protocol: hidden + inputs / options). */
function FilterFormBody({
  f,
  form,
  idPrefix,
}: {
  f: ChangeListFilterView
  form: FilterForm
  idPrefix: string
}) {
  const id = (n: string) => `${idPrefix}-${n.replace(/[^\w-]/g, '_')}`
  const errors = form.errors.length ? <ErrorText errors={form.errors} /> : null
  const hidden = form.hidden.map(([k, v]) => <input type="hidden" name={k} value={v} />)
  if (form.kind === 'multiple') {
    return (
      <form method="get" class="ga-filter-form ga-filter-form-multiple changelist-filter-form multiple">
        {hidden}
        {form.options.length > 6 ? (
          <div class="ga-filter-search">
            <label for={id('search')} class="sr-only">
              Search {f.title}
            </label>
            <Icon name="search" class="ga-filter-search-icon" />
            <input
              type="search"
              id={id('search')}
              placeholder={`Search ${f.title}…`}
              data-ga-filter-search
              autocomplete="off"
            />
          </div>
        ) : null}
        <fieldset class="ga-filter-options">
          <legend class="sr-only">{cap(f.title)}</legend>
          {form.options.map((o) => (
            <label class="ga-filter-option" data-label={o.label.toLowerCase()}>
              <input type="checkbox" name={form.name ?? ''} value={o.value} checked={o.selected} />
              <span class="flex-1 truncate">{o.label}</span>
              {o.count !== null ? <span class="ga-filter-option-count">{o.count}</span> : null}
            </label>
          ))}
          {form.options.length ? null : <p class="ga-filter-empty">Nothing to choose from.</p>}
        </fieldset>
        {errors}
        <FormFooter form={form} />
      </form>
    )
  }
  const inputs = (
    <div class={form.kind === 'numeric-range' ? 'ga-filter-inputs is-row' : 'ga-filter-inputs'}>
      {form.inputs.map((i) => (
        <div class="ga-filter-input">
          <label for={id(i.name)} class="ga-label block">
            {i.label}
          </label>
          <input
            type={i.type}
            name={i.name}
            id={id(i.name)}
            value={i.value}
            placeholder={i.placeholder}
            step={i.step}
            class="w-full"
          />
        </div>
      ))}
    </div>
  )
  if (form.kind === 'numeric-range') {
    return (
      <form method="get" class="ga-filter-form ga-filter-form-numeric changelist-filter-form numeric-range">
        {hidden}
        {inputs}
        {errors}
        <FormFooter form={form} />
      </form>
    )
  }
  const custom = form.inputs.some((i) => i.value.trim())
  return (
    <div class="ga-filter-form-date">
      <ul class="ga-filter-presets" aria-label={`${cap(f.title)} presets`}>
        {f.choices.map((ch) => (
          <li>
            <a
              href={ch.queryString}
              class="ga-menu-item"
              aria-current={ch.selected && !custom ? 'true' : undefined}
            >
              {ch.display}
            </a>
          </li>
        ))}
        <li>
          <span class={`ga-menu-item ga-filter-custom${custom ? ' is-current' : ''}`}>Custom range</span>
        </li>
      </ul>
      <form method="get" class="ga-filter-form ga-filter-form-range changelist-filter-form date-range">
        {hidden}
        {inputs}
        {errors}
        <FormFooter form={form} />
      </form>
    </div>
  )
}

function ErrorText({ errors }: { errors: string[] }) {
  return (
    <ul class="ga-field-errors" role="alert">
      {errors.map((e) => (
        <li>{e}</li>
      ))}
    </ul>
  )
}

/** A filter as a dropdown button ("Published All ▾"), or an accent chip with a clear link when active. */
function FilterMenu({ f, index }: { f: ChangeListFilterView; index: number }) {
  const { active } = activeChoice(f)
  const form = f.form
  const reset = form ? { queryString: form.clearQueryString } : f.choices[0]
  const value = filterValueLabel(f)
  const count = form?.kind === 'multiple' ? form.options.filter((o) => o.selected).length : 0
  return (
    <div class="ga-filter-wrap">
      <details
        class={`ga-filter${form ? ` ga-filter-${form.kind}` : ''}`}
        data-ga-popover
        data-filter-title={f.title}
      >
        <summary class={`ga-filter-btn${active ? ' is-active' : ''}`}>
          {form?.kind === 'date-range' ? <Icon name="calendar" class="size-4" /> : null}
          <span class="ga-filter-name">{cap(f.title)}</span>
          {count > 1 ? (
            <span class="ga-filter-count">{count}</span>
          ) : (
            <span class="ga-filter-value">{value}</span>
          )}
          {active ? null : <Icon name="chevron-down" class="size-3.5 opacity-70" />}
        </summary>
        <div class={`ga-popover ga-filter-menu${form ? ` ga-filter-menu-${form.kind}` : ''}`}>
          {form ? (
            <FilterFormBody f={f} form={form} idPrefix={`gaf${index}`} />
          ) : (
            <>
              <p class="ga-menu-label">By {f.title}</p>
              <ul>
                {f.choices.map((ch) => (
                  <li class={ch.selected ? 'selected' : undefined}>
                    <a
                      href={ch.queryString}
                      aria-current={ch.selected ? 'true' : undefined}
                      class="ga-menu-item"
                    >
                      <span class="flex-1 truncate">{ch.display}</span>
                      {ch.selected ? <Icon name="check" class="size-4" /> : null}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </details>
      {active && reset ? (
        <a href={reset.queryString} class="ga-filter-clear" aria-label={`Clear the ${f.title} filter`}>
          <Icon name="x" class="size-3.5" />
        </a>
      ) : null}
    </div>
  )
}

/** Small screens: a "Filters" button opening every filter as a list of choices. */
function MobileFilters({ props }: { props: ChangeListPageProps }) {
  const active = props.filters.filter((f) => activeChoice(f).active).length
  return (
    <details class="ga-mobile-filters" data-ga-popover>
      <summary class={`ga-filter-btn ga-mobile-filters-btn${active ? ' is-active' : ''}`}>
        Filters
        {active ? <span class="ga-filter-count">{active}</span> : null}
      </summary>
      <div class="ga-popover ga-mobile-filters-panel">
        {props.filters.map((f, fi) => (
          <div class="ga-mobile-filter">
            <p class="ga-menu-label">{cap(f.title)}</p>
            {f.form && f.form.kind !== 'date-range' ? (
              <FilterFormBody f={f} form={f.form} idPrefix={`gam${fi}`} />
            ) : (
              <ul class="flex flex-wrap gap-2">
                {f.choices.map((ch) => (
                  <li>
                    <a
                      href={ch.queryString}
                      aria-current={ch.selected ? 'true' : undefined}
                      class="ga-choice-pill"
                    >
                      {ch.display}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            {f.form?.kind === 'date-range' ? (
              <form
                method="get"
                class="ga-filter-form ga-filter-form-range changelist-filter-form date-range mt-3"
              >
                {f.form.hidden.map(([k, v]) => (
                  <input type="hidden" name={k} value={v} />
                ))}
                <div class="ga-filter-inputs">
                  {f.form.inputs.map((i) => (
                    <div class="ga-filter-input">
                      <label for={`gam${fi}-${i.name}`} class="ga-label block">
                        {i.label}
                      </label>
                      <input
                        type={i.type}
                        name={i.name}
                        id={`gam${fi}-${i.name}`}
                        value={i.value}
                        class="w-full"
                      />
                    </div>
                  ))}
                </div>
                {f.form.errors.length ? <ErrorText errors={f.form.errors} /> : null}
                <FormFooter form={f.form} />
              </form>
            ) : null}
          </div>
        ))}
        {props.cl.hasActiveFilters ? (
          <a href={props.cl.clearAllFiltersQs} class="ga-link mt-1 inline-block">
            Clear all filters
          </a>
        ) : null}
      </div>
    </details>
  )
}

function DateHierarchy({ dh }: { dh: DateHierarchyView | null }) {
  if (!dh) return null
  return (
    <nav class="toplinks-container ga-date-nav" aria-label="Date hierarchy">
      <ul class="toplinks">
        {dh.back ? (
          <li class="date-back">
            <a href={dh.back.link} class="ga-date-back">
              {dh.back.title.replace(/^‹\s*/, '')}
            </a>
          </li>
        ) : null}
        {dh.choices.map((ch) => (
          <li>{ch.link ? <a href={ch.link}>{ch.title}</a> : <span aria-current="true">{ch.title}</span>}</li>
        ))}
      </ul>
    </nav>
  )
}

function Toolbar({ props }: { props: ChangeListPageProps }) {
  const { cl } = props
  if (!props.hasSearch && !props.filters.length && !props.dateHierarchy) return null
  return (
    <div id="toolbar" class="ga-toolbar" {...BOOST}>
      {props.hasSearch ? <SearchForm cl={cl} props={props} /> : null}
      {props.filters.length ? (
        <>
          <nav id="changelist-filter" aria-label="Filter" class="ga-filters">
            {props.filters.map((f, i) => (
              <FilterMenu f={f} index={i} />
            ))}
            {cl.hasActiveFilters && props.filters.filter((f) => activeChoice(f).active).length > 1 ? (
              <a href={cl.clearAllFiltersQs} id="changelist-filter-clear" class="ga-link text-sm">
                Clear all
              </a>
            ) : null}
          </nav>
          <MobileFilters props={props} />
        </>
      ) : null}
      <DateHierarchy dh={props.dateHierarchy} />
      {props.searchHelpText ? (
        <p class="help ga-help w-full" id="searchbar_helptext">
          {props.searchHelpText}
        </p>
      ) : null}
      {cl.query !== '' || cl.hasActiveFilters ? (
        <p class="ga-result-count w-full">
          {cl.resultCount} result{cl.resultCount === 1 ? '' : 's'} (
          <a href={`?${cl.isPopup ? '_popup=1' : ''}`} class="ga-link">
            {cl.fullResultCount === null ? 'Show all' : `${cl.fullResultCount} total`}
          </a>
          )
        </p>
      ) : null}
    </div>
  )
}

function Actions({ props, index }: { props: ChangeListPageProps; index: number }) {
  if (!props.actionChoices) return null
  const { cl } = props
  return (
    <div class={`actions ga-bulk${index === 0 ? ' ga-bulk-top' : ' ga-bulk-bottom'}`}>
      {props.actionsSelectionCounter ? (
        <span
          class="action-counter ga-bulk-count"
          data-actions-icnt={String(cl.resultList.length)}
          aria-live="polite"
        >
          0 of {cl.resultList.length} selected
        </span>
      ) : null}
      <label class="ga-bulk-label">
        <span class="sr-only">Action</span>
        <select name="action" required class="ga-bulk-select">
          <option value="" selected>
            Choose an action…
          </option>
          {props.actionChoices.map(([value, label]) => (
            <option value={value}>{label}</option>
          ))}
        </select>
      </label>
      <input type="hidden" name="select_across" value="0" class="select-across" />
      <button
        type="submit"
        class="ga-btn ga-btn-primary"
        title="Run the selected action"
        name="index"
        value={String(index)}
      >
        Go
      </button>
      {props.actionsSelectionCounter && cl.resultCount !== cl.resultList.length ? (
        <>
          <span class="all hidden font-medium">All {cl.resultCount} selected</span>
          <span class="question hidden">
            <a href="#" class="ga-link" title="Click here to select the objects across all pages">
              Select all {cl.resultCount} {props.verboseNamePlural}
            </a>
          </span>
        </>
      ) : null}
      <button type="button" class="ga-link ga-bulk-clear hidden" data-ga-clear-selection>
        Clear selection
      </button>
    </div>
  )
}

function HeaderCell({ h, multi }: { h: ResultHeader; multi: boolean }) {
  if (h.isCheckbox) {
    return (
      <th scope="col" class="action-checkbox-column ga-th-check">
        <input
          type="checkbox"
          id="action-toggle"
          aria-label="Select all objects on this page for an action"
        />
      </th>
    )
  }
  const cls = [
    h.className,
    h.sortable ? 'sortable' : '',
    h.sorted ? 'sorted' : '',
    h.sorted ? (h.ascending ? 'ascending' : 'descending') : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <th
      scope="col"
      class={cls}
      aria-sort={h.sorted && h.sortPriority <= 1 ? (h.ascending ? 'ascending' : 'descending') : undefined}
    >
      <span class="ga-th-inner">
        {h.sortable ? (
          <a href={h.sorted ? h.urlToggle : h.urlPrimary} class="ga-sort">
            {h.text}
            {h.sorted ? (
              <Icon name={h.ascending ? 'chevron-up' : 'chevron-down'} class="size-3.5" />
            ) : (
              <Icon name="arrow-up-down" class="ga-sort-hint size-3" />
            )}
            <span class="sr-only">{h.sorted ? ' (toggle sorting)' : ' (sort)'}</span>
          </a>
        ) : (
          <span>{h.text}</span>
        )}
        {h.sorted && multi ? (
          <span class="sortoptions inline-flex items-center gap-0.5">
            <span class="sortpriority ga-sort-priority" title={`Sorting priority: ${h.sortPriority}`}>
              {h.sortPriority}
            </span>
            <a
              class="sortremove ga-sort-remove"
              href={h.urlRemove}
              title="Remove from sorting"
              aria-label="Remove from sorting"
            >
              <Icon name="x" class="size-3" />
            </a>
          </span>
        ) : null}
      </span>
    </th>
  )
}

/** An action's icon when it names one of the theme's icons. */
export function ActionIcon({
  name,
  class: cls = 'size-4',
}: {
  name: string | null | undefined
  class?: string
}) {
  return name && LUCIDE[name] ? <Icon name={name} class={cls} /> : null
}

/**
 * Row actions: one quick action (the primary one, always shown; else the first, shown while the row is hovered or
 * focused), a quick-view button when the admin has `quickView`, and a three-dot menu with Change and every action. They are submit buttons of the changelist form posting to the
 * action's URL (`formaction`), since forms cannot nest; `data-confirm` makes admin.js ask first.
 */
function RowActions({ row, title, quickUrl }: { row: ResultRow; title: Child; quickUrl: string | null }) {
  const actions = row.actions ?? []
  const quick = actions.find((a) => a.primary) ?? actions[0]
  const changeUrl = row.cells.find((c) => c.isLink && c.url)?.url
  return (
    <td class="ga-row-actions">
      <div class="ga-row-actions-inner">
        {quick?.url ? (
          <button
            type="submit"
            formaction={quick.url}
            formmethod="post"
            formnovalidate
            class="ga-btn ga-btn-secondary ga-btn-sm ga-row-quick"
            data-primary={quick.primary ? '' : undefined}
            data-confirm={quick.confirm ?? undefined}
          >
            <ActionIcon name={quick.icon} class="size-3.5" />
            {quick.description}
            <span class="sr-only"> ({title})</span>
          </button>
        ) : null}
        {quickUrl ? (
          <a href={quickUrl} class="ga-row-menu-btn ga-row-peek" data-ga-quick-view title="Quick view">
            <Icon name="eye" class="size-4" />
            <span class="sr-only">Quick view of {title}</span>
          </a>
        ) : null}
        <details class="ga-row-menu" data-ga-popover>
          <summary class="ga-row-menu-btn">
            <Icon name="ellipsis" class="size-4" />
            <span class="sr-only">Actions for {title}</span>
          </summary>
          <div class="ga-popover ga-row-menu-list">
            {changeUrl ? (
              <a href={changeUrl} class="ga-menu-item">
                <Icon name="pencil" class="size-4" />
                Change
              </a>
            ) : null}
            {actions.map((a) =>
              a.url ? (
                <button
                  type="submit"
                  formaction={a.url}
                  formmethod="post"
                  formnovalidate
                  class="ga-menu-item"
                  data-confirm={a.confirm ?? undefined}
                >
                  {LUCIDE[a.icon ?? ''] ? (
                    <ActionIcon name={a.icon} />
                  ) : (
                    <span class="size-4" aria-hidden="true"></span>
                  )}
                  {a.description}
                </button>
              ) : null,
            )}
            {row.deleteUrl ? (
              <>
                <div class="ga-menu-sep" role="separator"></div>
                <a href={row.deleteUrl} class="ga-menu-item ga-menu-danger">
                  <Icon name="trash" class="size-4" />
                  Delete
                </a>
              </>
            ) : null}
          </div>
        </details>
      </div>
    </td>
  )
}

function ResultsTable({ props }: { props: ChangeListPageProps }) {
  const { ErrorList } = props.ctx.theme
  const ma = props.cl.modelAdmin
  const quickUrls = props.rows.map((r) =>
    props.cl.isPopup ? null : quickViewUrl(ma, r.pk, props.preservedFilters),
  )
  const withActions = props.rows.some((r, i) => r.actions?.length || quickUrls[i])
  return (
    <div class="results ga-table-scroll">
      <table id="result_list" class="ga-table ga-result-table">
        <thead {...BOOST}>
          <tr>
            {props.headers.map((h) => (
              <HeaderCell h={h} multi={props.headers.filter((x) => x.sorted).length > 1} />
            ))}
            {withActions ? (
              <th scope="col" class="ga-th-actions">
                <span class="sr-only">Actions</span>
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row, ri) => (
            <tr data-ga-quick-url={quickUrls[ri] ?? undefined}>
              {row.cells.map((cell, i) => {
                const header = props.headers[i]
                if (cell.isLink) {
                  return (
                    <th scope="row" class={`${cell.className} ga-cell-link`}>
                      {cell.url ? <a href={cell.url}>{cell.content}</a> : cell.content}
                    </th>
                  )
                }
                const text =
                  typeof cell.content === 'string' || typeof cell.content === 'number'
                    ? String(cell.content)
                    : null
                return (
                  <td
                    class={`${cell.className}${cell.errors?.length ? ' errors' : ''}`}
                    data-label={header?.text}
                    data-empty={text === '' || text === '-' ? '' : undefined}
                    data-numeric={text !== null && /^-?\d+(\.\d+)?$/.test(text) ? '' : undefined}
                    data-rich={
                      text === null && cell.content !== null && cell.content !== undefined ? '' : undefined
                    }
                  >
                    {cell.content}
                    <ErrorList errors={cell.errors} />
                  </td>
                )
              })}
              {withActions ? (
                row.actions?.length || quickUrls[ri] ? (
                  <RowActions
                    row={row}
                    title={row.cells.find((c) => c.isLink)?.content ?? row.pk}
                    quickUrl={quickUrls[ri]}
                  />
                ) : (
                  <td class="ga-row-actions"></td>
                )
              ) : null}
              {row.hidden}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Pager({ props }: { props: ChangeListPageProps }) {
  const { cl } = props
  const showingAll = cl.showAll && cl.canShowAll
  const pages = cl.multiPage && !showingAll ? cl.pageRange() : []
  const perPage = (cl as any).opts?.listPerPage ?? (cl.modelAdmin as any)?.listPerPage ?? cl.resultList.length
  const start = cl.resultCount ? (showingAll ? 1 : (cl.page - 1) * perPage + 1) : 0
  const end = showingAll ? cl.resultCount : Math.min(cl.resultCount, start + cl.resultList.length - 1)
  const noun = cl.resultCount === 1 ? props.verboseName : props.verboseNamePlural
  const link = (p: number) => cl.getQueryString({ [PAGE_VAR]: p }, [ALL_VAR])
  return (
    <div class="paginator ga-pager-row">
      <p class="ga-pager-text">
        {cl.resultCount ? (
          <>
            <span class="max-sm:hidden">Showing </span>
            {start}–{end} of {cl.resultCount} {noun}
          </>
        ) : (
          `0 ${props.verboseNamePlural}`
        )}
        {cl.multiPage && cl.canShowAll && !cl.showAll ? (
          <>
            {' · '}
            <a href={cl.getQueryString({ [ALL_VAR]: '' }, [PAGE_VAR])} class="showall ga-link" {...BOOST}>
              Show all
            </a>
          </>
        ) : null}
      </p>
      <div class="flex items-center gap-3">
        {props.listEditable && props.rows.length ? (
          <button type="submit" name="_save" class="default ga-btn ga-btn-primary" value="Save">
            Save
          </button>
        ) : null}
        <nav aria-label="Pagination" {...BOOST}>
          <ul class="ga-pager">
            <li>
              {cl.multiPage && !showingAll && cl.page > 1 ? (
                <a href={link(cl.page - 1)} class="ga-pg" rel="prev" aria-label="Previous page">
                  <Icon name="chevron-left" class="size-4" />
                </a>
              ) : (
                <span class="ga-pg is-disabled" aria-hidden="true">
                  <Icon name="chevron-left" class="size-4" />
                </span>
              )}
            </li>
            {(pages.length ? pages : [cl.page]).map((p) => (
              <li class="max-sm:hidden">
                {p === '…' ? (
                  <span class="ga-page-gap">…</span>
                ) : p === cl.page ? (
                  <span class="this-page ga-pg is-current" aria-current="page">
                    {p}
                  </span>
                ) : (
                  <a
                    href={link(p as number)}
                    class={`ga-pg${p === cl.numPages ? ' end' : ''}`}
                    aria-label={`Page ${p}`}
                  >
                    {p}
                  </a>
                )}
              </li>
            ))}
            <li>
              {cl.multiPage && !showingAll && cl.page < cl.numPages ? (
                <a href={link(cl.page + 1)} class="ga-pg" rel="next" aria-label="Next page">
                  <Icon name="chevron-right" class="size-4" />
                </a>
              ) : (
                <span class="ga-pg is-disabled" aria-hidden="true">
                  <Icon name="chevron-right" class="size-4" />
                </span>
              )}
            </li>
          </ul>
        </nav>
      </div>
    </div>
  )
}

function EmptyState({ props }: { props: ChangeListPageProps }) {
  const filtered = props.cl.query !== '' || props.cl.hasActiveFilters
  return (
    <div class="paginator-empty ga-empty">
      <Icon name="inbox" class="size-8 text-placeholder" />
      <p class="font-medium text-fg">0 {props.verboseNamePlural}</p>
      <p>
        {filtered
          ? 'Nothing matches the current search or filters.'
          : `There are no ${props.verboseNamePlural} yet.`}
      </p>
    </div>
  )
}

function subtitleFor(props: ChangeListPageProps): string {
  if (props.subtitle) return props.subtitle
  const vn = props.verboseName
  if (props.title === `Select ${vn} to change`)
    return `Select ${/^[aeiou]/i.test(vn) ? 'an' : 'a'} ${vn} to change`
  if (props.title === `Select ${vn} to view`)
    return `Select ${/^[aeiou]/i.test(vn) ? 'an' : 'a'} ${vn} to view`
  return props.title
}

// ---- summary above the list (ModelAdmin.listCharts) -------------------------------------------------------

/** What a `listCharts` widget's function receives. */
export interface ListSummaryQuery {
  ctx: ChangeListPageProps['ctx']
  /** The rows the list shows across all its pages: the admin's queryset with the search and filters applied. */
  queryset: ChangeList['queryset']
  cl: ChangeList
}
export interface ListStat {
  type: 'stat'
  title: string
  data: (q: ListSummaryQuery) => ListStatData | Promise<ListStatData>
}
export interface ListStatData {
  value: string | number
  /** Small text under the value. */
  hint?: string
}
export interface ListChart {
  type: 'chart'
  title: string
  /** `bar` (default), `line` or `area`. */
  kind?: Exclude<ChartKind, 'donut'>
  stacked?: boolean
  /** Small text beside the title, e.g. "by created at". */
  hint?: string
  data: (q: ListSummaryQuery) => ChartData | Promise<ChartData>
}
/**
 * A widget of the summary above a change list. Set them on the admin class:
 * `listCharts: ListSummaryWidget[] = [{ type: 'stat', title: 'Revenue', data: ({ queryset }) => … }]`.
 */
export type ListSummaryWidget = ListStat | ListChart

/** The `listCharts` of the admin behind a change list (none in a popup, where the list is a picker). */
export function listCharts(cl: ChangeList): ListSummaryWidget[] {
  if (cl.isPopup || cl.c.req.query(IS_POPUP_VAR) !== undefined) return []
  const raw = (cl.modelAdmin as { listCharts?: unknown } | undefined)?.listCharts
  return Array.isArray(raw)
    ? raw.filter((w) => w && (w.type === 'stat' || w.type === 'chart') && typeof w.data === 'function')
    : []
}

async function SummaryStat({ w, data }: { w: ListStat; data: Promise<Result<ListStatData>> }) {
  const r = await data
  return (
    <div class="ga-list-stat">
      <dt>{w.title}</dt>
      <dd>
        {r.ok ? (
          <>
            <strong>{statValue(r.value.value)}</strong>
            {r.value.hint ? <span>{r.value.hint}</span> : null}
          </>
        ) : (
          <span class="text-warning-text">{r.error}</span>
        )}
      </dd>
    </div>
  )
}

async function SummaryChart({ w, id, data }: { w: ListChart; id: string; data: Promise<Result<ChartData>> }) {
  const r = await data
  return (
    <div class="ga-list-chart">
      <p class="ga-list-chart-head">
        <span id={`${id}-title`} class="font-medium text-fg">
          {w.title}
        </span>
        {w.hint ? <span class="text-muted">{w.hint}</span> : null}
      </p>
      {!r.ok ? (
        <p class="text-warning-text">{r.error}</p>
      ) : !r.value.series.length || !r.value.labels.length ? (
        <p class="ga-dash-empty">No data for these rows.</p>
      ) : (
        <Chart id={id} data={r.value} kind={w.kind} stacked={w.stacked} title={w.title} compact />
      )}
    </div>
  )
}

function ListSummary({ props }: { props: ChangeListPageProps }) {
  const { cl, ctx } = props
  const widgets = listCharts(cl)
  if (!widgets.length) return <></>
  const q: ListSummaryQuery = { ctx, queryset: cl.queryset, cl }
  const meta = (cl.model as any)?._meta
  const key = `${meta?.appLabel ?? ''}.${meta?.modelName ?? ''}`
  const stats = widgets.filter((w): w is ListStat => w.type === 'stat')
  const charts = widgets.filter((w): w is ListChart => w.type === 'chart')
  const noun = cl.resultCount === 1 ? props.verboseName : props.verboseNamePlural
  const narrowed = cl.fullResultCount !== null && cl.resultCount < cl.fullResultCount
  return (
    <details id="ga-list-summary" class="ga-card ga-list-summary" open data-ga-summary={key}>
      <summary class="ga-list-summary-head">
        <Icon name="chart-column" class="size-4 text-muted" />
        <span class="ga-card-title">Summary</span>
        <span class="ga-list-summary-scope">
          for {cl.resultCount === 1 ? 'the' : `the ${cl.resultCount}`} {noun}
          {narrowed ? ` matching the search and filters, of ${cl.fullResultCount} in all` : ''}
        </span>
        <span class="ga-list-summary-toggle">
          <span data-when="open">Hide</span>
          <span data-when="closed">Show</span>
          <Icon name="chevron-up" class="size-4" />
        </span>
      </summary>
      <div class={`ga-list-summary-body${stats.length && charts.length ? ' has-both' : ''}`}>
        {stats.length ? (
          <dl class="ga-list-stats">
            {stats.map((w) => (
              <SummaryStat w={w} data={settle(() => w.data(q))} />
            ))}
          </dl>
        ) : null}
        {charts.map((w, i) => (
          <SummaryChart w={w} id={`ga-ls${i}`} data={settle(() => w.data(q))} />
        ))}
      </div>
    </details>
  )
}

export function ChangeListPage(props: ChangeListPageProps) {
  const { ctx } = props
  const { Page } = ctx.theme
  const formEnctype = props.listEditable ? 'multipart/form-data' : undefined
  const errors = props.listEditable?.errors ?? 0
  return (
    <Page
      ctx={ctx}
      title={props.title}
      heading={null}
      bodyClass={props.bodyClass}
      breadcrumbs={props.breadcrumbs}
      contentClass="flex"
      navSidebar
      currentModel={props.currentModel}
    >
      <div class="ga-page">
        <PageHeader
          title={cap(props.verboseNamePlural)}
          subtitle={subtitleFor(props)}
          actions={
            props.addUrl ? (
              <ul class="object-tools">
                <li>
                  <a href={props.addUrl} class="addlink ga-btn ga-btn-primary">
                    <Icon name="plus" class="size-4" />
                    <span class="max-sm:hidden">{props.addLabel}</span>
                    <span class="sm:hidden">Add</span>
                  </a>
                </li>
              </ul>
            ) : null
          }
        />
        {errors ? (
          <p class="errornote ga-alert ga-alert-error mb-6" role="alert">
            <Icon name="circle-exclamation-point" class="ga-alert-icon" />
            {errors === 1 ? 'Please correct the error below.' : 'Please correct the errors below.'}
          </p>
        ) : null}
        <ListSummary props={props} />
        <div id="content-main">
          <div id="changelist" class={`ga-card ga-changelist${props.filters.length ? ' filtered' : ''}`}>
            <div {...BOOST}>
              <ListTabs cl={props.cl} />
            </div>
            <Toolbar props={props} />
            <form id="changelist-form" method="post" enctype={formEnctype} novalidate>
              <CsrfInput token={ctx.csrfToken} />
              {props.listEditable
                ? Object.entries(props.listEditable.management).map(([k, v]) => (
                    <input type="hidden" name={k} value={v} id={`id_${k}`} />
                  ))
                : null}
              {props.actionsOnTop && props.rows.length ? <Actions props={props} index={0} /> : null}
              {props.rows.length ? <ResultsTable props={props} /> : <EmptyState props={props} />}
              {props.actionsOnBottom && props.rows.length ? (
                <Actions props={props} index={props.actionsOnTop ? 1 : 0} />
              ) : null}
              <Pager props={props} />
            </form>
          </div>
        </div>
      </div>
    </Page>
  )
}
