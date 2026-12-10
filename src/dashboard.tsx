// The dashboard: widgets a project declares in ADMIN_THEME.DASHBOARD (stat cards, charts, progress bars, trackers,
// tables, recent actions, quick links), each fed by an async function that receives the chosen period and filter
// values. Charts are inline SVG with a data table for screen readers. A widget whose function throws shows its
// own error state; the page and the other widgets still render. Report pages (reports.tsx) and the change list's
// summary (components/changelist.tsx) reuse the same widgets.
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
  /** The chosen value of every declared filter, by key; null when "All" is chosen. */
  filters: Record<string, string | null>
}

export interface FilterChoice {
  value: string
  label: string
}
/** A selector beside the period: its chosen value reaches every widget's function as `filters[key]`. */
export interface DashboardFilter {
  /** Query parameter and key in `filters` (letters, digits, `_`, `-`; not `period`). */
  key: string
  label: string
  icon?: string
  choices: FilterChoice[] | ((ctx: AdminContext) => FilterChoice[] | Promise<FilterChoice[]>)
  /** Label of the choice that clears the filter (default "All"); `false` removes that choice. */
  allLabel?: string | false
  /** Value used without the query parameter (default: all, or the first choice when `allLabel` is false). */
  default?: string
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
  /** Recent values, oldest first, drawn as a small line beside the value. */
  sparkline?: number[]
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
  /**
   * `bar` (default), `line`, `area` (a line filled underneath) or `donut` (the first series' values as shares,
   * one slice per label). With two series a bar, line or area chart draws the second as the comparison
   * (lighter, behind).
   */
  kind?: ChartKind
  /** Bars only: stack up to five series on each label instead of comparing two. */
  stacked?: boolean
  data: (q: DashboardQuery) => ChartData | Promise<ChartData>
}
export type ChartKind = 'bar' | 'line' | 'area' | 'donut'

export interface ProgressItem {
  label: string
  value: number
  total: number
  /** Text on the right (default: "value of total"). */
  text?: string
  /** Colour (default: amber from 75% of the total, red from 90%). */
  tone?: 'accent' | 'attention' | 'danger' | 'success'
  href?: string
}
export interface ProgressData {
  items: ProgressItem[]
}
export interface ProgressWidget extends WidgetBase {
  type: 'progress'
  data: (q: DashboardQuery) => ProgressData | Promise<ProgressData>
}

export type TrackerStatus = 'ok' | 'warn' | 'fail' | 'none'
export interface TrackerItem {
  /** What the square stands for (a day, a run); read by screen readers and shown on hover. */
  label: string
  status: TrackerStatus
  href?: string
}
export interface TrackerData {
  items: TrackerItem[]
  /** Names of the statuses in the legend (default: OK, Warning, Failed, No data). */
  labels?: Partial<Record<TrackerStatus, string>>
  /** Small text beside the title, e.g. "30 days". */
  hint?: string
}
export interface TrackerWidget extends WidgetBase {
  type: 'tracker'
  data: (q: DashboardQuery) => TrackerData | Promise<TrackerData>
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
  /** On a report page: offer the rows as a CSV download. */
  exportable?: boolean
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

export type DashboardWidget =
  | StatWidget
  | ChartWidget
  | ProgressWidget
  | TrackerWidget
  | TableWidget
  | RecentActionsWidget
  | LinksWidget

export interface DashboardSetting {
  widgets: DashboardWidget[]
  /** Choices of the period selector (default: last 7, 30 and 90 days). */
  periods?: DashboardPeriod[]
  /** Key of the period used without `?period=` (default: the second choice, else the first). */
  defaultPeriod?: string
  /** Selectors beside the period (a store, a plan); their values reach every widget's function. */
  filters?: DashboardFilter[]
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
  s: Partial<Pick<DashboardSetting, 'periods' | 'defaultPeriod' | 'widgets'>>,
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

export type Result<T> = { ok: true; value: T } | { ok: false; error: string }

export async function settle<T>(fn: () => T | Promise<T>): Promise<Result<T>> {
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
  progress: 'third',
  tracker: 'third',
  table: 'full',
  'recent-actions': 'third',
  links: 'third',
}

function Card(p: { w: DashboardWidget; id: string; head?: Child; children: Child; class?: string }) {
  const isDonut = p.w.type === 'chart' && p.w.kind === 'donut'
  const span = SPANS[p.w.span ?? (isDonut ? 'third' : DEFAULT_SPAN[p.w.type])]
  const rows = p.w.rows ?? (p.w.type === 'chart' && !isDonut ? 2 : 1)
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
            <div class="ga-stat-row">
              <p class="ga-stat-value">
                {r.value.href ? (
                  <a href={r.value.href}>{statValue(r.value.value)}</a>
                ) : (
                  statValue(r.value.value)
                )}
              </p>
              {r.value.sparkline ? <Sparkline values={r.value.sparkline} tone={sparkTone(r.value)} /> : null}
            </div>
            <StatFoot d={r.value} />
          </>
        ) : (
          <ErrorState message={r.error} />
        )}
      </div>
    </Card>
  )
}

/** The sparkline follows the trend's colour: good, bad, or the accent when there is no trend. */
function sparkTone(d: StatData): 'accent' | 'good' | 'bad' {
  if (typeof d.trend !== 'number' || !Number.isFinite(d.trend)) return 'accent'
  const up = d.trend >= 0
  return (d.invertTrend ? !up : up) ? 'good' : 'bad'
}

export function statValue(v: string | number): string {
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

/** Most series a stacked or multi-line chart draws, and most slices of a donut (the rest fold into "Other"). */
export const MAX_SERIES = 5

const r1 = (n: number) => Math.round(n * 10) / 10
const sum = (values: number[]) => values.reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)

/** A small line of recent values (decorative: the number beside it carries the meaning). */
export function Sparkline({
  values,
  tone = 'accent',
}: {
  values: number[]
  tone?: 'accent' | 'good' | 'bad'
}) {
  const v = values.filter(Number.isFinite)
  if (v.length < 2) return <></>
  const W = 96
  const H = 32
  const min = Math.min(...v)
  const max = Math.max(...v)
  const pts = v
    .map((n, i) => `${r1((i * W) / (v.length - 1))},${r1(H - 2 - ((n - min) / (max - min || 1)) * (H - 4))}`)
    .join(' ')
  return (
    <svg class={`ga-spark is-${tone}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <polyline points={pts} vector-effect="non-scaling-stroke" />
    </svg>
  )
}

/** A donut's slices: positive values, largest first, the smallest folded into "Other" past MAX_SERIES. */
export function donutSlices(data: ChartData): Array<{ label: string; value: number; share: number }> {
  const values = data.series[0]?.values ?? []
  let items = data.labels
    .map((label, i) => ({ label, value: Number(values[i]) }))
    .filter((x) => Number.isFinite(x.value) && x.value > 0)
    .sort((x, y) => y.value - x.value)
  if (items.length > MAX_SERIES) {
    const rest = items.slice(MAX_SERIES - 1)
    items = [...items.slice(0, MAX_SERIES - 1), { label: 'Other', value: sum(rest.map((x) => x.value)) }]
  }
  const total = sum(items.map((x) => x.value))
  return items.map((x) => ({ ...x, share: total ? (x.value / total) * 100 : 0 }))
}

function Donut({ id, data, title }: { id: string; data: ChartData; title: string }) {
  const fmt = data.format ?? formatNumber
  const slices = donutSlices(data)
  const total = sum(slices.map((x) => x.value))
  const pct = (share: number) => `${share >= 10 || share === 0 ? Math.round(share) : r1(share)}%`
  // r = 15.915 makes the circumference 100, so a share is a dash length; the offset starts at twelve o'clock.
  let acc = 0
  const gap = slices.length > 1 ? 0.8 : 0
  return (
    <figure class="ga-donut" aria-labelledby={`${id}-title`}>
      <div class="ga-donut-ring">
        <svg
          viewBox="0 0 42 42"
          role="img"
          aria-label={`${title}. ${slices.map((x) => `${x.label}: ${pct(x.share)}`).join(', ')}`}
        >
          {slices.map((x, i) => {
            const offset = 25 - acc
            acc += x.share
            return (
              <circle
                cx="21"
                cy="21"
                r="15.915"
                class={`ga-donut-slice ga-s${i}`}
                stroke-dasharray={`${r1(Math.max(0, x.share - gap))} ${r1(100 - Math.max(0, x.share - gap))}`}
                stroke-dashoffset={r1(offset)}
              >
                <title>{`${x.label}: ${fmt(x.value)} (${pct(x.share)})`}</title>
              </circle>
            )
          })}
        </svg>
        <p class="ga-donut-total" aria-hidden="true">
          <strong>{fmt(total)}</strong>
          <span>{data.series[0]?.label ?? 'total'}</span>
        </p>
      </div>
      <table class="ga-donut-legend">
        <caption class="sr-only">{title}</caption>
        <tbody>
          {slices.map((x, i) => (
            <tr>
              <th scope="row">
                <i class={`ga-swatch ga-s${i}`} aria-hidden="true"></i>
                {x.label}
              </th>
              <td>
                <span class="sr-only">{fmt(x.value)}, </span>
                {pct(x.share)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/**
 * Inline SVG chart (bars, stacked bars, lines, an area or a donut) with the labels in HTML and the numbers in a
 * screen-reader table.
 */
export function Chart({
  id,
  data,
  kind = 'bar',
  stacked = false,
  title,
  compact = false,
}: {
  id: string
  data: ChartData
  kind?: ChartKind
  stacked?: boolean
  title: string
  /** A shorter chart with no legend row above it (the change list's summary). */
  compact?: boolean
}) {
  if (kind === 'donut') return <Donut id={id} data={data} title={title} />
  const fmt = data.format ?? formatNumber
  const n = data.labels.length
  const isStacked = kind === 'bar' && stacked
  // Palette mode: one colour per series. Otherwise the second series is the comparison of the first.
  const palette = isStacked || (kind !== 'bar' && data.series.length > 2)
  const series = data.series.slice(0, palette ? MAX_SERIES : 2)
  const main = series[0]
  const compare = palette ? undefined : series[1]
  const max = Math.max(
    1,
    ...(isStacked
      ? data.labels.map((_, i) => sum(series.map((s) => Math.max(0, s.values[i] ?? 0))))
      : series.flatMap((s) => s.values.filter(Number.isFinite))),
  )
  const W = 600
  const H = compact ? 120 : 240
  const slot = n ? W / n : W
  const y = (v: number) => H - (Math.max(0, v) / max) * (H - 8)
  const tickEvery = Math.max(1, Math.ceil(n / 5))
  const ticks = data.labels.map((l, i) => (i % tickEvery === 0 || i === n - 1 ? l : null))
  const summary = series
    .map((s) => `${s.label}: total ${fmt(sum(s.values))}, peak ${fmt(Math.max(...s.values))}`)
    .join('; ')
  const seriesClass = (s: (typeof series)[number], si: number) =>
    palette ? `ga-s${si}` : s === main ? 'is-main' : 'is-compare'
  return (
    <figure class={`ga-chart${compact ? ' is-compact' : ''}`} aria-labelledby={`${id}-title`}>
      {series.length > 1 ? (
        <div class="ga-legend" aria-hidden="true">
          {series.map((s, si) => (
            <span>
              <i class={`ga-swatch ${seriesClass(s, si)}`}></i>
              {s.label}
            </span>
          ))}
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
        {kind !== 'bar'
          ? series
              .slice()
              .reverse()
              .map((s) => {
                const si = series.indexOf(s)
                const pts = s.values.map((v, i) => `${r1((i + 0.5) * slot)},${r1(y(v))}`).join(' ')
                return (
                  <g class={seriesClass(s, si)} data-series={si}>
                    {kind === 'area' && s === main && !palette ? (
                      <polygon
                        points={`${r1(0.5 * slot)},${H} ${pts} ${r1((n - 0.5) * slot)},${H}`}
                        class="ga-chart-area"
                      />
                    ) : null}
                    <polyline points={pts} class="ga-chart-line" vector-effect="non-scaling-stroke" />
                  </g>
                )
              })
          : isStacked
            ? data.labels.map((label, i) => {
                const bw = slot * 0.56
                const x0 = i * slot + (slot - bw) / 2
                let top = H
                return (
                  <g>
                    {series.map((s, si) => {
                      const v = Math.max(0, s.values[i] ?? 0)
                      const h = (v / max) * (H - 8)
                      top -= h
                      return h > 0 ? (
                        <rect
                          x={r1(x0)}
                          y={r1(top)}
                          width={r1(bw)}
                          height={r1(Math.max(0, h - 1.5))}
                          class={`ga-bar ga-s${si}`}
                        >
                          <title>{`${label}: ${fmt(v)} (${s.label})`}</title>
                        </rect>
                      ) : null
                    })}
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
          <Chart id={id} data={r.value} kind={w.kind} stacked={w.stacked} title={w.title} />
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

async function TableCard({
  w,
  id,
  data,
  exportHref,
}: {
  w: TableWidget
  id: string
  data: Promise<Result<TableData>>
  exportHref?: string | null
}) {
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
          <span class="ga-card-head-actions">
            {r.ok && exportHref && r.value.rows.length ? (
              <a href={exportHref} class="ga-link text-sm" download data-ga-export>
                <Icon name="download" class="size-4" />
                Export CSV
              </a>
            ) : null}
            {r.ok && r.value.href ? (
              <a href={r.value.href} class="ga-link text-sm">
                View all
              </a>
            ) : null}
          </span>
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

function progressTone(item: ProgressItem): string {
  if (item.tone) return item.tone
  const share = item.total > 0 ? item.value / item.total : 0
  return share >= 0.9 ? 'danger' : share >= 0.75 ? 'attention' : 'accent'
}

async function ProgressCard({
  w,
  id,
  data,
}: {
  w: ProgressWidget
  id: string
  data: Promise<Result<ProgressData>>
}) {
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
        ) : !r.value.items.length ? (
          <p class="ga-dash-empty">Nothing here yet.</p>
        ) : (
          <ul class="ga-progress-list">
            {r.value.items.map((item, i) => {
              const share = item.total > 0 ? Math.min(1, Math.max(0, item.value / item.total)) : 0
              const text = item.text ?? `${formatNumber(item.value)} of ${formatNumber(item.total)}`
              const labelId = `${id}-p${i}`
              return (
                <li class="ga-progress">
                  <p class="ga-progress-head">
                    <span id={labelId} class="ga-progress-label">
                      {item.href ? <a href={item.href}>{item.label}</a> : item.label}
                    </span>
                    <span class="ga-progress-text">{text}</span>
                  </p>
                  <div
                    class={`ga-progress-track is-${progressTone(item)}`}
                    role="progressbar"
                    aria-labelledby={labelId}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(share * 100)}
                    aria-valuetext={text}
                  >
                    <span style={`width:${r1(share * 100)}%`}></span>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Card>
  )
}

const TRACKER_LABELS: Record<TrackerStatus, string> = {
  ok: 'OK',
  warn: 'Warning',
  fail: 'Failed',
  none: 'No data',
}
const TRACKER_ORDER: TrackerStatus[] = ['ok', 'warn', 'fail', 'none']

async function TrackerCard({
  w,
  id,
  data,
}: {
  w: TrackerWidget
  id: string
  data: Promise<Result<TrackerData>>
}) {
  const r = await data
  const labels = { ...TRACKER_LABELS, ...(r.ok ? r.value.labels : null) }
  const status = (st: TrackerStatus): TrackerStatus => (TRACKER_ORDER.includes(st) ? st : 'none')
  const used = r.ok ? TRACKER_ORDER.filter((st) => r.value.items.some((it) => status(it.status) === st)) : []
  return (
    <Card
      w={w}
      id={id}
      head={
        <header class="ga-dash-head ga-dash-head-row">
          <h2 id={`${id}-title`} class="ga-card-title">
            {w.title}
          </h2>
          {r.ok && r.value.hint ? <span class="text-sm text-muted">{r.value.hint}</span> : null}
        </header>
      }
    >
      <div class="ga-dash-body">
        {!r.ok ? (
          <ErrorState message={r.error} />
        ) : !r.value.items.length ? (
          <p class="ga-dash-empty">Nothing here yet.</p>
        ) : (
          <>
            <ul class="ga-tracker" aria-labelledby={`${id}-title`}>
              {r.value.items.map((it) => {
                const st = status(it.status)
                const text = `${it.label}: ${labels[st]}`
                return (
                  <li>
                    {it.href ? (
                      <a href={it.href} class={`ga-tracker-cell is-${st}`} title={text}>
                        <span class="sr-only">{text}</span>
                      </a>
                    ) : (
                      <span class={`ga-tracker-cell is-${st}`} title={text}>
                        <span class="sr-only">{text}</span>
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
            <p class="ga-tracker-legend" aria-hidden="true">
              {used.map((st) => (
                <span>
                  <i class={`ga-swatch is-${st}`}></i>
                  {labels[st]}
                </span>
              ))}
            </p>
          </>
        )}
      </div>
    </Card>
  )
}

// ---- period and filters -----------------------------------------------------------------------------------

/** Query parameters the board owns besides the filters' keys. */
export const PERIOD_VAR = 'period'
export const EXPORT_VAR = '_export'

export interface ResolvedFilter {
  filter: DashboardFilter
  choices: FilterChoice[]
  /** The chosen value, or null for "All". */
  value: string | null
  allLabel: string | false
}

/** What a board (the dashboard or a report page) needs to render: its periods, filters and the widget query. */
export interface BoardState {
  periods: DashboardPeriod[]
  /** Null when the board has no period selector. */
  period: DashboardQuery['period'] | null
  filters: ResolvedFilter[]
  query: DashboardQuery
}

export interface BoardSpec {
  widgets: DashboardWidget[]
  periods?: DashboardPeriod[]
  defaultPeriod?: string
  filters?: DashboardFilter[]
  /** `false`: no period selector (the widgets still receive the default period). */
  period?: false
}

const FILTER_KEY = /^[A-Za-z0-9_-]+$/

/** Each filter's choices and chosen value. A filter whose choices cannot be loaded is left out. */
export async function resolveFilters(
  ctx: AdminContext,
  filters: DashboardFilter[] | undefined,
): Promise<ResolvedFilter[]> {
  const out: ResolvedFilter[] = []
  for (const filter of filters ?? []) {
    if (!filter || !FILTER_KEY.test(filter.key) || filter.key === PERIOD_VAR || filter.key === EXPORT_VAR)
      continue
    let choices: FilterChoice[]
    try {
      const raw = typeof filter.choices === 'function' ? await filter.choices(ctx) : filter.choices
      choices = (raw ?? []).map((c) => ({ value: String(c.value), label: String(c.label) }))
    } catch {
      continue
    }
    const allLabel = filter.allLabel === false ? false : (filter.allLabel ?? 'All')
    const asked = ctx.c.req.query(filter.key)
    const has = (v: string | null | undefined) => v != null && choices.some((c) => c.value === v)
    let value: string | null = null
    if (has(asked)) value = asked as string
    else if (asked === '' && allLabel !== false) value = null
    else if (has(filter.default)) value = filter.default as string
    else if (allLabel === false) value = choices[0]?.value ?? null
    out.push({ filter, choices, value, allLabel })
  }
  return out
}

export async function boardState(ctx: AdminContext, spec: BoardSpec): Promise<BoardState> {
  const periods = spec.periods?.length ? spec.periods : DEFAULT_PERIODS
  const period = resolvePeriod(spec, ctx.c.req.query(PERIOD_VAR))
  const filters = await resolveFilters(ctx, spec.filters)
  const values: Record<string, string | null> = {}
  for (const f of filters) values[f.filter.key] = f.value
  return {
    periods,
    period: spec.period === false ? null : period,
    filters,
    query: { ctx, period, filters: values },
  }
}

/** The current URL's query string with some parameters changed (null removes one); never keeps `_export`. */
export function boardHref(
  ctx: AdminContext,
  changes: Record<string, string | null>,
  keepExport = false,
): string {
  const url = new URL(ctx.c.req.url)
  const params = new URLSearchParams(url.search)
  if (!keepExport) params.delete(EXPORT_VAR)
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) params.delete(k)
    else params.set(k, v)
  }
  const qs = params.toString()
  return qs ? `?${qs}` : url.pathname
}

function ChoiceMenu({
  label,
  hideLabel,
  icon,
  current,
  items,
}: {
  label: string
  /** Keep the label for screen readers only (the period, whose choices name themselves). */
  hideLabel?: boolean
  icon?: string
  current: string
  items: Array<{ label: string; href: string; on: boolean }>
}) {
  return (
    <details class="ga-period" data-ga-popover>
      <summary class="ga-btn ga-btn-secondary" aria-label={`${label}: ${current}`}>
        {icon ? <Icon name={icon} class="size-4" /> : null}
        {hideLabel ? null : <span class="text-muted">{label}</span>}
        {current}
        <Icon name="chevron-down" class="size-4 text-muted" />
      </summary>
      <div class="ga-popover ga-period-menu">
        <ul>
          {items.map((it) => (
            <li>
              <a href={it.href} class="ga-menu-item" aria-current={it.on ? 'true' : undefined}>
                <span class="flex-1">{it.label}</span>
                {it.on ? <Icon name="check" class="size-4" /> : null}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

/** The filter and period selectors of a board. */
export function BoardControls({ ctx, state }: { ctx: AdminContext; state: BoardState }) {
  return (
    <>
      {state.filters.map((f) => {
        const key = f.filter.key
        const items = f.choices.map((c) => ({
          label: c.label,
          href: boardHref(ctx, { [key]: c.value }),
          on: f.value === c.value,
        }))
        // An explicit empty value means "All", so it also overrides the filter's default.
        if (f.allLabel !== false) {
          items.unshift({
            label: f.allLabel,
            href: boardHref(ctx, { [key]: f.filter.default === undefined ? null : '' }),
            on: f.value === null,
          })
        }
        const current = f.choices.find((c) => c.value === f.value)?.label ?? (f.allLabel || '–')
        return <ChoiceMenu label={f.filter.label} icon={f.filter.icon} current={current} items={items} />
      })}
      {state.period ? (
        <ChoiceMenu
          label="Period"
          hideLabel
          icon="calendar"
          current={state.period.label}
          items={state.periods.map((p) => ({
            label: p.label,
            href: boardHref(ctx, { [PERIOD_VAR]: p.key }),
            on: p.key === state.period?.key,
          }))}
        />
      ) : null}
    </>
  )
}

/** The widget grid of a board. Every widget's query starts at once; each card awaits its own. */
export function WidgetGrid({
  ctx,
  widgets,
  query: q,
  recent = [],
  exportable = false,
}: {
  ctx: AdminContext
  widgets: DashboardWidget[]
  query: DashboardQuery
  recent?: RecentAction[]
  /** Offer `exportable` tables as CSV (report pages, whose view answers `?_export=`). */
  exportable?: boolean
}) {
  const cards = widgets.map((w, i) => {
    const id = `ga-w${i}`
    switch (w.type) {
      case 'stat':
        return <Stat w={w} id={id} data={settle(() => w.data(q))} />
      case 'chart':
        return <ChartCard w={w} id={id} data={settle(() => w.data(q))} />
      case 'progress':
        return <ProgressCard w={w} id={id} data={settle(() => w.data(q))} />
      case 'tracker':
        return <TrackerCard w={w} id={id} data={settle(() => w.data(q))} />
      case 'table':
        return (
          <TableCard
            w={w}
            id={id}
            data={settle(() => w.data(q))}
            exportHref={exportable && w.exportable ? boardHref(ctx, { [EXPORT_VAR]: String(i) }, true) : null}
          />
        )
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
  return <div class="ga-dash-grid">{cards}</div>
}

/** A table widget's rows as CSV (RFC 4180, CRLF). Cells that a spreadsheet would run as a formula are quoted. */
export function tableCsv(data: TableData): string {
  const cell = (c: TableCell | string): string => {
    let v = c === null || c === undefined ? '' : typeof c === 'object' ? c.text : String(c)
    if (typeof c !== 'number' && /^[=+\-@\t\r]/.test(v)) v = `'${v}`
    return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  return `${[data.columns, ...data.rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`
}

/** The dashboard body for the index page. */
export async function Dashboard({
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
  const state = await boardState(ctx, s)
  return (
    <>
      <div class="ga-page-header">
        <div class="min-w-0">
          <h1 class="ga-h1">{s.title ?? 'Dashboard'}</h1>
          <p class="ga-subtitle mt-1">
            {greeting} · figures for the {state.query.period.label.toLowerCase()}
          </p>
        </div>
        <div class="ga-page-actions">
          <BoardControls ctx={ctx} state={state} />
        </div>
      </div>
      <WidgetGrid ctx={ctx} widgets={s.widgets} query={state.query} recent={recent} />
    </>
  )
}
