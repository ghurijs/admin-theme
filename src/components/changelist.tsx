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
  PAGE_VAR,
  type ResultHeader,
  SEARCH_VAR,
} from '@ghuri/admin'
import { Icon } from '../icons'
import { cap, PageHeader } from './layout'

/** htmx attributes for links and GET forms that refresh the changelist in place. */
const BOOST = {
  'hx-boost': 'true',
  'hx-target': '#changelist',
  'hx-select': '#changelist',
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
  return { index: i, choice: i >= 0 ? f.choices[i] : null, active: i > 0 }
}

/** A filter as a dropdown button ("Published All ▾"), or an accent chip with a clear link when active. */
function FilterMenu({ f }: { f: ChangeListFilterView }) {
  const { choice, active } = activeChoice(f)
  const reset = f.choices[0]
  return (
    <div class="ga-filter-wrap">
      <details class="ga-filter" data-ga-popover data-filter-title={f.title}>
        <summary class={`ga-filter-btn${active ? ' is-active' : ''}`}>
          <span class="ga-filter-name">{cap(f.title)}</span>
          <span class="ga-filter-value">{choice?.display ?? 'All'}</span>
          {active ? null : <Icon name="chevron-down" class="size-3.5 opacity-70" />}
        </summary>
        <div class="ga-popover ga-filter-menu">
          <p class="ga-menu-label">By {f.title}</p>
          <ul>
            {f.choices.map((ch) => (
              <li class={ch.selected ? 'selected' : undefined}>
                <a href={ch.queryString} aria-current={ch.selected ? 'true' : undefined} class="ga-menu-item">
                  <span class="flex-1 truncate">{ch.display}</span>
                  {ch.selected ? <Icon name="check" class="size-4" /> : null}
                </a>
              </li>
            ))}
          </ul>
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
        {props.filters.map((f) => (
          <div class="ga-mobile-filter">
            <p class="ga-menu-label">{cap(f.title)}</p>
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
            {props.filters.map((f) => (
              <FilterMenu f={f} />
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

function ResultsTable({ props }: { props: ChangeListPageProps }) {
  const { ErrorList } = props.ctx.theme
  return (
    <div class="results ga-table-scroll">
      <table id="result_list" class="ga-table ga-result-table">
        <thead {...BOOST}>
          <tr>
            {props.headers.map((h) => (
              <HeaderCell h={h} multi={props.headers.filter((x) => x.sorted).length > 1} />
            ))}
          </tr>
        </thead>
        <tbody>
          {props.rows.map((row) => (
            <tr>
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
                  >
                    {cell.content}
                    <ErrorList errors={cell.errors} />
                  </td>
                )
              })}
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
        <span class="max-sm:hidden">Showing </span>
        {start}–{end} of {cl.resultCount} {noun}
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
        <div id="content-main">
          <div id="changelist" class={`ga-card ga-changelist${props.filters.length ? ' filtered' : ''}`}>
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
