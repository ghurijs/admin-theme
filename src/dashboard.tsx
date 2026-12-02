// The dashboard: widgets a project declares in ADMIN_THEME.DASHBOARD (stat cards, bar / line charts, tables,
// recent actions, quick links), each fed by an async function that receives the chosen period. Charts are inline
// SVG with a data table for screen readers. A widget whose function throws shows its own error state; the page and
// the other widgets still render.
import type { AdminContext, RecentAction } from '@ghuri/admin'
import { setting } from '@ghuri/core'
import type { Child } from 'hono/jsx'
import { Icon } from './icons'

// ---- types ----------------------------------------------------------------------------------------------

export interface DashboardPeriod {
  /** Value of the `?period=` query parameter. */
  key: string
  label: string
  /** Length in days (the period ends now). */
  days: number
}

/** What every widget's data function receives. */
export interface DashboardQuery {
  ctx: AdminContext
  period: DashboardPeriod & { start: Date; end: Date; previousStart: Date; previousEnd: Date }
}

/** Where a widget sits in the 12-column grid: `quarter` (3), `third` (4), `half` (6), `two-thirds` (8), `full` (12). */
export type DashboardSpan = 'quarter' | 'third' | 'half' | 'two-thirds' | 'full'

interface WidgetBase {
  /** Heading of the widget. */
  title: string
  span?: DashboardSpan
  /** Rows the widget covers (a chart beside two stacked side widgets uses 2). */
  rows?: number
}

export interface StatData {
  value: string | number
  /** Change against the previous period, in percent (12.4 → "+12.4%"). */
  trend?: number | null
  /** A falling number is good news (costs, errors): the trend colours swap. */
  invertTrend?: boolean
  /** Flag the number: `true` → "needs attention", or your own label. */
  attention?: boolean | string
  /** Small text under the value. */
  hint?: string
  href?: string
}
export interface StatWidget extends WidgetBase {
  type: 'stat'
  data: (q: DashboardQuery) => StatData | Promise<StatData>
}

export interface ChartData {
  labels: string[]
  series: Array<{ label: string; values: number[] }>
  /** Formats a value for tooltips and the data table (default: en-US numbers). */
  format?: (n: number) => string
}
export interface ChartWidget extends WidgetBase {
  type: 'chart'
  /** `bar` (default) or `line`. With two series the second is drawn as the comparison (lighter, behind). */
  kind?: 'bar' | 'line'
  data: (q: DashboardQuery) => ChartData | Promise<ChartData>
}

export type TableCell = string | number | null | { text: string; href?: string }
export interface TableData {
  columns: string[]
  rows: TableCell[][]
  /** A "View all" link in the header. */
  href?: string
}
export interface TableWidget extends WidgetBase {
  type: 'table'
  data: (q: DashboardQuery) => TableData | Promise<TableData>
}

export interface RecentActionsWidget extends Partial<WidgetBase> {
  type: 'recent-actions'
  limit?: number
  /** A "View all" link in the header. */
  href?: string
}

export interface QuickLink {
  label: string
  href: string
  icon?: string
}
export interface LinksWidget extends Partial<WidgetBase> {
  type: 'links'
  links: QuickLink[] | ((q: DashboardQuery) => QuickLink[] | Promise<QuickLink[]>)
}

export type DashboardWidget = StatWidget | ChartWidget | TableWidget | RecentActionsWidget | LinksWidget

export interface DashboardSetting {
  widgets: DashboardWidget[]
  /** Choices of the period selector (default: last 7, 30 and 90 days). */
  periods?: DashboardPeriod[]
  /** Key of the period used without `?period=` (default: the second choice, else the first). */
  defaultPeriod?: string
  /** Heading of the page (default: "Dashboard"). */
  title?: string
  /** Also show the app and model list under the widgets. */
  showApps?: boolean
}

export const DEFAULT_PERIODS: DashboardPeriod[] = [
  { key: '7d', label: 'Last 7 days', days: 7 },
  { key: '30d', label: 'Last 30 days', days: 30 },
  { key: '90d', label: 'Last 90 days', days: 90 },
]

const DAY = 24 * 60 * 60 * 1000

/** The dashboard setting, normalised (a bare widget list is accepted too); null when nothing is declared. */
export function dashboardSetting(raw: unknown): DashboardSetting | null {
  const s = Array.isArray(raw) ? { widgets: raw } : (raw as DashboardSetting | null | undefined)
  if (!s || !Array.isArray(s.widgets) || !s.widgets.length) return null
  return s
}

/** The period for `?period=key` (falling back to the default), with its range and the range before it. */
export function resolvePeriod(
  s: DashboardSetting,
  key: string | null | undefined,
  now = new Date(),
): DashboardQuery['period'] {
  const periods = s.periods?.length ? s.periods : DEFAULT_PERIODS
  const fallback = periods.find((p) => p.key === s.defaultPeriod) ?? periods[1] ?? periods[0]
  const p = periods.find((x) => x.key === key) ?? fallback
  const end = now
  const start = new Date(end.getTime() - p.days * DAY)
  return { ...p, start, end, previousStart: new Date(start.getTime() - p.days * DAY), previousEnd: start }
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

async function settle<T>(fn: () => T | Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, value: await fn() }
  } catch (e) {
    let debug = false
    try {
      debug = !!setting('DEBUG', false)
    } catch {}
    return { ok: false, error: debug && e instanceof Error ? e.message : 'This widget could not be loaded.' }
  }
}

// ---- formatting -----------------------------------------------------------------------------------------

export function formatNumber(n: number): string {
  return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(n)
}

function formatTrend(t: number): string {
  const v = Math.abs(t) >= 100 ? Math.round(t) : Math.round(t * 10) / 10
  return `${v > 0 ? '+' : ''}${v}%`
}

const SPANS: Record<DashboardSpan, string> = {
  quarter: 'ga-span-3',
  third: 'ga-span-4',
  half: 'ga-span-6',
  'two-thirds': 'ga-span-8',
  full: 'ga-span-12',
}
const DEFAULT_SPAN: Record<DashboardWidget['type'], DashboardSpan> = {
  stat: 'quarter',
  chart: 'two-thirds',
  table: 'full',
  'recent-actions': 'third',
  links: 'third',
}

function Card(p: { w: DashboardWidget; id: string; head?: Child; children: Child; class?: string }) {
  const span = SPANS[p.w.span ?? DEFAULT_SPAN[p.w.type]]
  const rows = p.w.rows ?? (p.w.type === 'chart' ? 2 : 1)
  return (
    <section
      class={`ga-card ga-widget-card ga-dash-${p.w.type} ${span}${rows > 1 ? ` ga-rows-${Math.min(rows, 4)}` : ''}${p.class ? ` ${p.class}` : ''}`}
      aria-labelledby={`${p.id}-title`}
    >
      {p.head}
      {p.children}
    </section>
  )
}

function ErrorState({ message }: { message: string }) {
  return (
    <div class="ga-dash-error" role="status">
      <Icon name="triangle-exclamation-point" class="size-4" />
      <span>{message}</span>
    </div>
  )
}

// ---- widgets --------------------------------------------------------------------------------------------

async function Stat({ w, id, data }: { w: StatWidget; id: string; data: Promise<Result<StatData>> }) {
  const r = await data
  return (
    <Card w={w} id={id}>
      <div class="ga-stat">
        <h2 id={`${id}-title`} class="ga-stat-title">
          {w.title}
        </h2>
        {r.ok ? (
          <>
            <p class="ga-stat-value">
              {r.value.href ? (
                <a href={r.value.href}>{statValue(r.value.value)}</a>
              ) : (
                statValue(r.value.value)
              )}
            </p>
            <StatFoot d={r.value} />
          </>
        ) : (
          <ErrorState message={r.error} />
        )}
      </div>
    </Card>
  )
}

function statValue(v: string | number): string {
  return typeof v === 'number' ? formatNumber(v) : String(v)
}

function StatFoot({ d }: { d: StatData }) {
  const parts: Child[] = []
  if (typeof d.trend === 'number' && Number.isFinite(d.trend)) {
    const up = d.trend >= 0
    const good = d.invertTrend ? !up : up
    parts.push(
      <span class={`ga-trend ${good ? 'is-good' : 'is-bad'}`}>
        <Icon name={up ? 'trending-up' : 'trending-down'} class="size-4" />
        {formatTrend(d.trend)}
        <span class="sr-only"> compared with the previous period</span>
      </span>,
    )
  }
  if (d.attention) {
    parts.push(
      <span class="ga-attention">
        <span class="ga-attention-dot" aria-hidden="true"></span>
        {typeof d.attention === 'string' ? d.attention : 'needs attention'}
      </span>,
    )
  }
  if (d.hint) parts.push(<span class="ga-stat-hint">{d.hint}</span>)
  return parts.length ? <div class="ga-stat-foot">{parts}</div> : <></>
}

/** Inline SVG chart (bars or lines) with the labels in HTML and the numbers in a screen-reader table. */
export function Chart({
  id,
  data,
  kind = 'bar',
  title,
}: {
  id: string
  data: ChartData
  kind?: 'bar' | 'line'
  title: string
}) {
  const fmt = data.format ?? formatNumber
  const n = data.labels.length
  const series = data.series.slice(0, 2)
  const main = series[0]
  const compare = series[1]
  const max = Math.max(1, ...series.flatMap((s) => s.values.filter(Number.isFinite)))
  const W = 600
  const H = 240
  const slot = n ? W / n : W
  const y = (v: number) => H - (Math.max(0, v) / max) * (H - 8)
  const tickEvery = Math.max(1, Math.ceil(n / 5))
  const ticks = data.labels.map((l, i) => (i % tickEvery === 0 || i === n - 1 ? l : null))
  const total = (s: { values: number[] }) => s.values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)
  const summary = series
    .map((s) => `${s.label}: total ${fmt(total(s))}, peak ${fmt(Math.max(...s.values))}`)
    .join('; ')
  return (
    <figure class="ga-chart" aria-labelledby={`${id}-title`}>
      {series.length > 1 ? (
        <div class="ga-legend" aria-hidden="true">
          <span>
            <i class="ga-swatch is-main"></i>
            {main.label}
          </span>
          <span>
            <i class="ga-swatch is-compare"></i>
            {compare.label}
          </span>
        </div>
      ) : null}
      <svg
        class="ga-chart-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`${title}. ${summary}`}
      >
        <line x1="0" y1={H - 0.5} x2={W} y2={H - 0.5} class="ga-chart-axis" />
        {kind === 'line'
          ? series
              .slice()
              .reverse()
              .map((s, si) => {
                const isMain = s === main
                const pts = s.values.map((v, i) => `${(i + 0.5) * slot},${y(v)}`).join(' ')
                return (
                  <g class={isMain ? 'is-main' : 'is-compare'} data-series={si}>
                    {isMain ? (
                      <polygon
                        points={`${0.5 * slot},${H} ${pts} ${(n - 0.5) * slot},${H}`}
                        class="ga-chart-area"
                      />
                    ) : null}
                    <polyline points={pts} class="ga-chart-line" vector-effect="non-scaling-stroke" />
                  </g>
                )
              })
          : data.labels.map((label, i) => {
              const bw = compare ? slot * 0.28 : slot * 0.56
              const gap = slot * 0.04
              const x0 = i * slot + (slot - (compare ? bw * 2 + gap : bw)) / 2
              return (
                <g>
                  {compare ? (
                    <rect
                      x={x0}
                      y={y(compare.values[i] ?? 0)}
                      width={bw}
                      height={H - y(compare.values[i] ?? 0)}
                      rx="3"
                      class="ga-bar is-compare"
                    >
                      <title>{`${label}: ${fmt(compare.values[i] ?? 0)} (${compare.label})`}</title>
                    </rect>
                  ) : null}
                  <rect
                    x={compare ? x0 + bw + gap : x0}
                    y={y(main.values[i] ?? 0)}
                    width={bw}
                    height={H - y(main.values[i] ?? 0)}
                    rx="3"
                    class="ga-bar is-main"
                  >
                    <title>{`${label}: ${fmt(main.values[i] ?? 0)} (${main.label})`}</title>
                  </rect>
                </g>
              )
            })}
      </svg>
      <div class="ga-chart-ticks" aria-hidden="true">
        {ticks.map((t) => (
          <span>{t ?? ''}</span>
        ))}
      </div>
      <table class="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Label</th>
            {series.map((s) => (
              <th scope="col">{s.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.labels.map((l, i) => (
            <tr>
              <th scope="row">{l}</th>
              {series.map((s) => (
                <td>{fmt(s.values[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

async function ChartCard({ w, id, data }: { w: ChartWidget; id: string; data: Promise<Result<ChartData>> }) {
  const r = await data
  return (
    <Card
      w={w}
      id={id}
      head={
        <header class="ga-dash-head">
          <h2 id={`${id}-title`} class="ga-card-title">
            {w.title}
          </h2>
        </header>
      }
    >
      <div class="ga-dash-body">
        {!r.ok ? (
          <ErrorState message={r.error} />
        ) : !r.value.series.length || !r.value.labels.length ? (
          <p class="ga-dash-empty">No data for this period.</p>
        ) : (
          <Chart id={id} data={r.value} kind={w.kind} title={w.title} />
        )}
      </div>
    </Card>
  )
}

function cellNode(c: TableCell): Child {
  if (c === null || c === undefined) return <span class="text-muted">–</span>
  if (typeof c === 'object')
    return c.href ? (
      <a href={c.href} class="ga-link">
        {c.text}
      </a>
    ) : (
      c.text
    )
  return typeof c === 'number' ? formatNumber(c) : c
}

async function TableCard({ w, id, data }: { w: TableWidget; id: string; data: Promise<Result<TableData>> }) {
  const r = await data
  return (
    <Card
      w={w}
      id={id}
      head={
        <header class="ga-card-head">
          <h2 id={`${id}-title`} class="ga-card-title">
            {w.title}
          </h2>
          {r.ok && r.value.href ? (
            <a href={r.value.href} class="ga-link text-sm">
              View all
            </a>
          ) : null}
        </header>
      }
    >
      {!r.ok ? (
        <div class="ga-dash-body">
          <ErrorState message={r.error} />
        </div>
      ) : r.value.rows.length ? (
        <div class="ga-table-scroll">
          <table class="ga-table" aria-labelledby={`${id}-title`}>
            <thead>
              <tr>
                {r.value.columns.map((c) => (
                  <th scope="col">{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.value.rows.map((row) => (
                <tr>
                  {row.map((c) => (
                    <td class={typeof c === 'number' ? 'tabular-nums' : undefined}>{cellNode(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p class="ga-dash-empty ga-dash-body">Nothing here yet.</p>
      )}
    </Card>
  )
}

const ACTION_META = {
  addlink: { label: 'Added', verb: 'added', tone: 'success' },
  changelink: { label: 'Changed', verb: 'changed', tone: 'warning' },
  deletelink: { label: 'Deleted', verb: 'deleted', tone: 'danger' },
} as const

/** The "Recent actions" list (the index page and the recent-actions widget). */
export function RecentList({ recent }: { recent: RecentAction[] }) {
  if (!recent.length) return <p class="ga-empty py-10">None available</p>
  return (
    <ul class="actionlist ga-rows">
      {recent.map((a) => {
        const meta = ACTION_META[a.className] ?? ACTION_META.changelink
        return (
          <li class={`${a.className} ga-recent`}>
            <span class={`ga-dot ga-dot-${meta.tone}`} aria-hidden="true"></span>
            <div class="min-w-0">
              <p class={`truncate${a.className === 'deletelink' ? ' text-muted' : ' text-fg'}`}>
                <span class="sr-only">{meta.label}: </span>
                {a.url ? (
                  <a href={a.url} class="hover:text-accent-text">
                    {a.repr}
                  </a>
                ) : (
                  a.repr
                )}
              </p>
              <p class="truncate text-[13px] text-muted">
                {a.contentType || 'Unknown content'} · {meta.verb}
              </p>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

function RecentCard({ w, id, recent }: { w: RecentActionsWidget; id: string; recent: RecentAction[] }) {
  return (
    <Card
      w={w}
      id={id}
      head={
        <header class="ga-card-head">
          <h2 id={`${id}-title`} class="ga-card-title">
            {w.title ?? 'Recent actions'}
          </h2>
          {w.href ? (
            <a href={w.href} class="ga-link text-sm">
              View all
            </a>
          ) : (
            <span class="text-sm text-muted">My actions</span>
          )}
        </header>
      }
    >
      <RecentList recent={recent.slice(0, w.limit ?? 5)} />
    </Card>
  )
}

async function LinksCard({
  w,
  id,
  data,
}: {
  w: LinksWidget
  id: string
  data: Promise<Result<QuickLink[]>>
}) {
  const r = await data
  return (
    <Card
      w={w}
      id={id}
      head={
        <header class="ga-dash-head">
          <h2 id={`${id}-title`} class="ga-card-title">
            {w.title ?? 'Quick links'}
          </h2>
        </header>
      }
    >
      <div class="ga-dash-body">
        {r.ok ? (
          <ul class="ga-quick-links">
            {r.value.map((l) => (
              <li>
                <a href={l.href} class="ga-btn ga-btn-secondary">
                  {l.icon ? <Icon name={l.icon} class="size-4" /> : null}
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <ErrorState message={r.error} />
        )}
      </div>
    </Card>
  )
}

function PeriodMenu({ periods, current }: { periods: DashboardPeriod[]; current: DashboardPeriod }) {
  return (
    <details class="ga-period" data-ga-popover>
      <summary class="ga-btn ga-btn-secondary" aria-label={`Period: ${current.label}`}>
        <Icon name="calendar" class="size-4" />
        {current.label}
        <Icon name="chevron-down" class="size-4 text-muted" />
      </summary>
      <div class="ga-popover ga-period-menu">
        <ul>
          {periods.map((p) => (
            <li>
              <a
                href={`?period=${encodeURIComponent(p.key)}`}
                class="ga-menu-item"
                aria-current={p.key === current.key ? 'true' : undefined}
              >
                <span class="flex-1">{p.label}</span>
                {p.key === current.key ? <Icon name="check" class="size-4" /> : null}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

/** The dashboard body for the index page. */
export function Dashboard({
  ctx,
  recent,
  setting: s,
  greeting,
}: {
  ctx: AdminContext
  recent: RecentAction[]
  setting: DashboardSetting
  greeting: string
}) {
  const periods = s.periods?.length ? s.periods : DEFAULT_PERIODS
  const period = resolvePeriod(s, ctx.c.req.query('period'))
  const q: DashboardQuery = { ctx, period }
  // Start every widget's query at once; each card awaits its own.
  const cards = s.widgets.map((w, i) => {
    const id = `ga-w${i}`
    switch (w.type) {
      case 'stat':
        return <Stat w={w} id={id} data={settle(() => w.data(q))} />
      case 'chart':
        return <ChartCard w={w} id={id} data={settle(() => w.data(q))} />
      case 'table':
        return <TableCard w={w} id={id} data={settle(() => w.data(q))} />
      case 'recent-actions':
        return <RecentCard w={w} id={id} recent={recent} />
      case 'links':
        return (
          <LinksCard
            w={w}
            id={id}
            data={settle(() => (typeof w.links === 'function' ? w.links(q) : w.links))}
          />
        )
      default:
        return null
    }
  })
  return (
    <>
      <div class="ga-page-header">
        <div class="min-w-0">
          <h1 class="ga-h1">{s.title ?? 'Dashboard'}</h1>
          <p class="ga-subtitle mt-1">
            {greeting} · figures for the {period.label.toLowerCase()}
          </p>
        </div>
        <div class="ga-page-actions">
          <PeriodMenu periods={periods} current={period} />
        </div>
      </div>
      <div class="ga-dash-grid">{cards}</div>
    </>
  )
}
