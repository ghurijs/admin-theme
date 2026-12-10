// Layout: Page (app shell or the centred card of the login / logged-out pages), the sidebar, the top bar,
// the user menu, Breadcrumbs, MessageList and AppList.
import {
  type AdminContext,
  type AppEntry,
  type AppListProps,
  type BreadcrumbsProps,
  CsrfInput,
  type Message,
  type MessageListProps,
  type ModelEntry,
  type PageProps,
} from '@ghuri/admin'
import type { Child } from 'hono/jsx'
import { appIcon, Icon, modelIcon } from '../icons'
import { visibleReports } from '../reports'
import { accentCss, environment, type SidebarBadge, themeSettings, timeSettings } from '../settings'

export const CSS_FILE = 'admin-theme.css'
export const JS_FILE = 'admin-theme.js'
/** Applies the stored Light / Dark / Auto choice before first paint; loaded without `defer`. */
export const BOOT_FILE = 'admin-theme-boot.js'

/** Apps with more models than this collapse to the first few plus "Show N more". */
const NAV_VISIBLE = 6
/** Sidebars with at most this many models (and few apps) render as plain sections, all expanded. */
const SIMPLE_NAV_MAX_MODELS = 12
const SIMPLE_NAV_MAX_APPS = 4

// ---- small helpers ----------------------------------------------------------------------------------

export function displayName(ctx: AdminContext): string {
  const u = ctx.user as any
  return (
    (typeof u?.getUsername === 'function' && u.getUsername()) ||
    u?.username ||
    (typeof u?.getShortName === 'function' && u.getShortName()) ||
    String(u?.pk ?? '')
  )
}

function roleOf(ctx: AdminContext): string {
  const u = ctx.user as any
  if (u?.isSuperuser) return 'Superuser'
  if (u?.isStaff) return 'Staff'
  return 'Signed in'
}

export function initial(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase()
}

export function siteName(ctx: AdminContext): string {
  return themeSettings().SITE_NAME || ctx.siteHeader
}

export function cap(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

/** Title row: heading, subtitle (and extra nodes after it), actions on the right. */
export function PageHeader(p: { title: Child; subtitle?: Child; after?: Child; actions?: Child }) {
  return (
    <div class="ga-page-header">
      <div class="min-w-0">
        <h1 class="ga-h1">{p.title}</h1>
        {p.subtitle || p.after ? (
          <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
            {p.subtitle ? <p class="ga-subtitle">{p.subtitle}</p> : null}
            {p.after}
          </div>
        ) : null}
      </div>
      {p.actions ? <div class="ga-page-actions">{p.actions}</div> : null}
    </div>
  )
}

// ---- brand ----------------------------------------------------------------------------------------

function Logo({ ctx }: { ctx: AdminContext }) {
  const logo = themeSettings().SITE_LOGO
  const name = siteName(ctx)
  let inner: Child = initial(name)
  if (logo) {
    if (/^(https?:|\/|data:image\/)/.test(logo))
      inner = <img src={logo} alt="" class="size-full object-contain" />
    else inner = <Icon name={logo} class="size-[18px]" />
  }
  return (
    <span class="ga-logo" aria-hidden="true">
      {inner}
    </span>
  )
}

export function Brand({ ctx, link = true }: { ctx: AdminContext; link?: boolean }) {
  const body = (
    <>
      <Logo ctx={ctx} />
      <span id="site-name" class="truncate">
        {siteName(ctx)}
      </span>
    </>
  )
  return link ? (
    <a href={ctx.urls.index} class="ga-brand">
      {body}
    </a>
  ) : (
    <span class="ga-brand">{body}</span>
  )
}

// ---- breadcrumbs, messages ------------------------------------------------------------------------

export function Breadcrumbs({ crumbs }: BreadcrumbsProps) {
  if (!crumbs.length) return null
  const last = crumbs.length - 1
  return (
    <nav aria-label="Breadcrumbs" class="min-w-0">
      <ol class="breadcrumbs ga-crumbs">
        {crumbs.map((c, i) => (
          <li class={i < last - 1 ? 'ga-crumb-far' : undefined}>
            {i === last ? (
              <span aria-current="page" class="ga-crumb-current">
                {c.label}
              </span>
            ) : c.url ? (
              <a href={c.url}>{c.label}</a>
            ) : (
              <span>{c.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

function levelOf(m: Message): 'error' | 'warning' | 'success' | 'info' {
  if (m.level >= 40) return 'error'
  if (m.level >= 30) return 'warning'
  if (m.level >= 25) return 'success'
  return 'info'
}

const MESSAGE_ICONS = {
  error: 'circle-exclamation-point',
  warning: 'triangle-exclamation-point',
  success: 'circle-check',
  info: 'info',
}

export function MessageList({ messages }: MessageListProps) {
  if (!messages.length) return null
  return (
    <ul class="messagelist mb-6 space-y-2">
      {messages.map((m) => {
        const level = levelOf(m)
        return (
          <li
            class={`${m.tags} ga-alert ga-alert-${level}`}
            data-ga-message
            role={level === 'error' ? 'alert' : 'status'}
          >
            <Icon name={MESSAGE_ICONS[level]} class="ga-alert-icon" />
            <span class="min-w-0 flex-1">{m.message}</span>
            <button type="button" class="ga-alert-close" data-ga-dismiss aria-label="Dismiss message">
              <Icon name="x" class="size-3.5" />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

// ---- app list (index and app index) ---------------------------------------------------------------

/** The app/model list: cards on the index and app index pages (the sidebar has its own navigation). */
export function AppList({ apps, showChangeLinks = true, currentModel, currentApp }: AppListProps) {
  if (!apps.length) {
    return <p class="ga-empty-note">You don’t have permission to view or edit anything.</p>
  }
  if (!showChangeLinks) return <SimpleModelList apps={apps} currentModel={currentModel} />
  return (
    <div class="grid gap-6">
      {apps.map((app) => (
        <section
          class={`app-${app.appLabel} ga-card${app.appLabel === currentApp ? ' current-app' : ''}`}
          aria-labelledby={`app-${app.appLabel}-heading`}
        >
          <header class="ga-card-head">
            <h2 id={`app-${app.appLabel}-heading`} class="ga-card-title">
              <a href={app.appUrl} class="section" title={`Models in the ${app.name} application`}>
                {app.name}
              </a>
            </h2>
          </header>
          <ul class="ga-rows">
            {app.models.map((m) => (
              <li
                class={`model-${m.objectName.toLowerCase()} ga-model-row${m.model === currentModel ? ' current-model' : ''}`}
                id={`${app.appLabel}-${m.objectName.toLowerCase()}`}
              >
                <span class="min-w-0 flex-1 truncate">
                  {m.adminUrl ? (
                    <a
                      href={m.adminUrl}
                      class="ga-model-link"
                      aria-current={m.model === currentModel ? 'page' : undefined}
                    >
                      {m.name}
                    </a>
                  ) : (
                    m.name
                  )}
                </span>
                {m.addUrl ? (
                  <a href={m.addUrl} class="addlink ga-btn ga-btn-secondary ga-btn-sm">
                    <Icon name="plus" class="size-3.5" />
                    Add<span class="sr-only"> {m.name}</span>
                  </a>
                ) : null}
                {m.adminUrl ? (
                  <a
                    href={m.adminUrl}
                    class={`${m.viewOnly ? 'viewlink' : 'changelink'} ga-link ga-model-change`}
                  >
                    {m.viewOnly ? 'View' : 'Change'}
                    <span class="sr-only"> {m.name}</span>
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** A plain list of model links (used when a page asks for the app list without change links). */
function SimpleModelList({ apps, currentModel }: { apps: AppEntry[]; currentModel?: unknown }) {
  return (
    <ul class="space-y-1">
      {apps.flatMap((app) =>
        app.models.map((m) => (
          <li>
            {m.adminUrl ? (
              <a
                href={m.adminUrl}
                class="ga-link"
                aria-current={m.model === currentModel ? 'page' : undefined}
              >
                {m.name}
              </a>
            ) : (
              m.name
            )}
          </li>
        )),
      )}
    </ul>
  )
}

// ---- sidebar --------------------------------------------------------------------------------------

type Badges = Record<string, SidebarBadge | null | undefined>

function Badge({ badge, current }: { badge: SidebarBadge | null | undefined; current: boolean }) {
  if (badge === null || badge === undefined || badge === '') return null
  const { count, tone = 'muted' } = typeof badge === 'object' ? badge : { count: badge }
  return (
    <span class={`ga-nav-badge ga-nav-badge-${tone}${current ? ' is-current' : ''}`}>
      {String(count)}
      <span class="sr-only">{tone === 'muted' ? ' items' : ' need attention'}</span>
    </span>
  )
}

function NavItem(p: { ctx: AdminContext; app: AppEntry; m: ModelEntry; current: boolean; badges: Badges }) {
  const { ctx, app, m, current } = p
  const key = `${app.appLabel}.${m.objectName.toLowerCase()}`
  const icon = modelIcon(ctx, m.model, app.appLabel, m.objectName, m.name)
  return (
    <li
      class={`model-${m.objectName.toLowerCase()} ga-nav-li`}
      data-ga-nav-item
      data-key={key}
      data-app={app.name}
      data-name={m.name}
      data-url={m.adminUrl ?? ''}
      data-icon={icon}
    >
      {m.adminUrl ? (
        <a href={m.adminUrl} class="ga-nav-link" aria-current={current ? 'page' : undefined}>
          <Icon name={icon} class="ga-nav-icon" />
          <span class="truncate">{m.name}</span>
          <Badge badge={p.badges[key]} current={current} />
        </a>
      ) : (
        <span class="ga-nav-link is-disabled">
          <Icon name={icon} class="ga-nav-icon" />
          <span class="truncate">{m.name}</span>
        </span>
      )}
      <button
        type="button"
        class="ga-pin hidden"
        data-ga-pin={key}
        aria-pressed="false"
        aria-label={`Pin ${m.name}`}
      >
        <Icon name="pin" class="size-3.5" />
      </button>
    </li>
  )
}

function NavApp(p: {
  ctx: AdminContext
  app: AppEntry
  currentModel: unknown
  badges: Badges
  simple: boolean
}) {
  const { ctx, app, currentModel, badges } = p
  const hasCurrent = app.models.some((m) => m.model === currentModel)
  if (p.simple) {
    return (
      <div class={`app-${app.appLabel} ga-nav-section`} data-ga-nav-group>
        <a href={app.appUrl} class="ga-nav-section-label">
          {app.name}
        </a>
        <ul>
          {app.models.map((m) => (
            <NavItem ctx={ctx} app={app} m={m} current={m.model === currentModel} badges={badges} />
          ))}
        </ul>
      </div>
    )
  }
  // Tree: the first NAV_VISIBLE models (plus the current one) stay visible, the rest behind "Show N more".
  const visible: ModelEntry[] = []
  const extra: ModelEntry[] = []
  app.models.forEach((m, i) => {
    if (i < NAV_VISIBLE || m.model === currentModel) visible.push(m)
    else extra.push(m)
  })
  // Where the current model would sit in the hidden list, had it not been lifted out: the script puts it back
  // there when the list is already open.
  const currentIndex = app.models.findIndex((m) => m.model === currentModel)
  const currentAt = currentIndex >= NAV_VISIBLE ? currentIndex - NAV_VISIBLE : -1
  return (
    <details
      class={`app-${app.appLabel} ga-nav-app`}
      data-ga-nav-group
      data-ga-app={app.appLabel}
      data-ga-current={hasCurrent ? '' : undefined}
      open={hasCurrent || undefined}
    >
      <summary class="ga-nav-app-head">
        <Icon name={appIcon(app.appLabel, app.name)} class="ga-nav-icon" />
        <span class="flex-1 truncate">{app.name}</span>
        <span class="ga-nav-app-count">{app.models.length}</span>
        <Icon name="chevron-right" class="ga-nav-chevron" />
      </summary>
      <ul class="ga-nav-tree">
        {visible.map((m) => (
          <NavItem ctx={ctx} app={app} m={m} current={m.model === currentModel} badges={badges} />
        ))}
        {extra.length ? (
          <li>
            <details class="ga-nav-more" data-ga-current-at={currentAt === -1 ? undefined : currentAt}>
              <summary class="ga-nav-more-btn">Show {extra.length} more</summary>
              <ul>
                {extra.map((m) => (
                  <NavItem ctx={ctx} app={app} m={m} current={false} badges={badges} />
                ))}
              </ul>
            </details>
          </li>
        ) : null}
      </ul>
    </details>
  )
}

async function SidebarNav({
  ctx,
  currentModel,
  isIndex,
}: {
  ctx: AdminContext
  currentModel: unknown
  isIndex: boolean
}) {
  let badges: Badges = {}
  const fn = themeSettings().SIDEBAR_BADGES
  if (typeof fn === 'function') {
    try {
      badges = (await fn(ctx)) ?? {}
    } catch {
      badges = {}
    }
  }
  const apps = ctx.availableApps
  const total = apps.reduce((n, a) => n + a.models.length, 0)
  const simple = total <= SIMPLE_NAV_MAX_MODELS && apps.length <= SIMPLE_NAV_MAX_APPS
  let reports: Awaited<ReturnType<typeof visibleReports>> = []
  try {
    reports = await visibleReports(ctx)
  } catch {
    reports = []
  }
  return (
    <nav aria-label="Main" id="ga-nav" class="ga-nav">
      <a href={ctx.urls.index} class="ga-nav-link" aria-current={isIndex ? 'page' : undefined}>
        <Icon name="layout-dashboard" class="ga-nav-icon" />
        <span>Dashboard</span>
      </a>
      <div id="ga-nav-pinned" class="ga-nav-section hidden">
        <p class="ga-nav-section-label">Pinned</p>
        <ul data-ga-pinned-list></ul>
      </div>
      {reports.map((group) => (
        <div class="ga-nav-section ga-nav-reports">
          <p class="ga-nav-section-label">{group.section}</p>
          <ul>
            {group.links.map((l) => {
              const icon = l.page.icon ?? 'chart-column'
              return (
                <li
                  class="ga-nav-li"
                  data-ga-nav-item
                  data-key={`page.${l.page.slug}`}
                  data-app={group.section}
                  data-name={l.page.title}
                  data-url={l.url}
                  data-icon={icon}
                >
                  <a href={l.url} class="ga-nav-link" aria-current={l.current ? 'page' : undefined}>
                    <Icon name={icon} class="ga-nav-icon" />
                    <span class="truncate">{l.page.title}</span>
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {reports.length && !simple ? <p class="ga-nav-section-label">Models</p> : null}
      <div class={simple ? 'ga-nav-simple' : 'ga-nav-apps'}>
        {apps.map((app) => (
          <NavApp ctx={ctx} app={app} currentModel={currentModel} badges={badges} simple={simple} />
        ))}
      </div>
    </nav>
  )
}

function NavSearch() {
  return (
    <div class="ga-nav-search">
      <label for="ga-nav-search" class="sr-only">
        Search models
      </label>
      <Icon name="search" class="ga-nav-search-icon" />
      <input
        type="search"
        id="ga-nav-search"
        placeholder="Search…"
        autocomplete="off"
        spellcheck={false}
        role="combobox"
        aria-expanded="false"
        aria-controls="ga-nav-results"
        aria-autocomplete="list"
      />
      <span class="ga-kbd ga-nav-search-kbd" aria-hidden="true">
        ⌘K
      </span>
    </div>
  )
}

function ThemeSwitch() {
  const opt = (value: string, label: string, icon: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === 'auto' ? 'true' : 'false'}
      data-ga-theme={value}
      class="ga-seg"
    >
      <Icon name={icon} class="size-3.5" />
      {label}
    </button>
  )
  return (
    <div class="ga-menu-section hidden" data-ga-js-only>
      <p class="ga-menu-label" id="ga-theme-label">
        Theme
      </p>
      <div role="radiogroup" aria-labelledby="ga-theme-label" class="ga-segmented">
        {opt('light', 'Light', 'sun')}
        {opt('dark', 'Dark', 'moon')}
        {opt('auto', 'Auto', 'monitor')}
      </div>
    </div>
  )
}

function UserMenu({ ctx }: { ctx: AdminContext }) {
  const u = ctx.user as any
  const name = displayName(ctx)
  return (
    <details class="ga-user" id="user-tools" data-ga-popover data-ga-user-menu>
      <summary class="ga-user-block" aria-label={`Account menu for ${name}`}>
        <span class="ga-avatar" aria-hidden="true">
          {initial(name)}
        </span>
        <span class="min-w-0 flex-1 text-left">
          <span class="block truncate font-semibold text-fg">{name}</span>
          <span class="block truncate text-xs text-muted">{roleOf(ctx)}</span>
        </span>
        <Icon name="chevrons-up-down" class="size-4 text-muted" />
      </summary>
      <div class="ga-user-menu ga-popover">
        <div class="ga-menu-section">
          <p class="truncate font-semibold text-fg">{name}</p>
          {u?.email ? <p class="truncate text-muted">{u.email}</p> : null}
        </div>
        <ThemeSwitch />
        <div class="ga-menu-section ga-menu-items">
          {ctx.siteUrl ? (
            <a href={ctx.siteUrl} class="ga-menu-item lg:hidden">
              <Icon name="external-link" class="size-4" />
              View site
            </a>
          ) : null}
          {ctx.urls.passwordChange ? (
            <a href={ctx.urls.passwordChange} class="ga-menu-item">
              <Icon name="lock" class="size-4" />
              Change password
            </a>
          ) : null}
          <form id="logout-form" method="post" action={ctx.urls.logout}>
            <CsrfInput token={ctx.csrfToken} />
            <button type="submit" class="ga-menu-item">
              <Icon name="log-out" class="size-4" />
              Log out
            </button>
          </form>
        </div>
      </div>
    </details>
  )
}

function Sidebar({
  ctx,
  currentModel,
  isIndex,
}: {
  ctx: AdminContext
  currentModel: unknown
  isIndex: boolean
}) {
  return (
    <aside id="ga-sidebar" class="ga-sidebar" aria-label="Sidebar">
      <div class="ga-sidebar-head">
        <Brand ctx={ctx} />
        <button
          type="button"
          class="ga-icon-btn lg:hidden"
          data-ga-sidebar-close
          aria-label="Close navigation"
        >
          <Icon name="x" class="size-5" />
        </button>
      </div>
      <NavSearch />
      <div class="ga-sidebar-scroll">
        <SidebarNav ctx={ctx} currentModel={currentModel} isIndex={isIndex} />
        <div id="ga-nav-results" class="ga-nav-results hidden" role="listbox" aria-label="Matching models">
          <p class="ga-nav-section-label" data-ga-results-count></p>
          <ul data-ga-results-list></ul>
          <p class="ga-nav-results-empty hidden" data-ga-results-empty>
            No matches
          </p>
        </div>
      </div>
      <p class="ga-nav-results-hint hidden" data-ga-results-hint aria-hidden="true">
        ↑↓ to move · Enter to open
      </p>
      <div class="ga-sidebar-foot">
        <UserMenu ctx={ctx} />
      </div>
    </aside>
  )
}

function EnvBadge() {
  const env = environment(themeSettings())
  if (!env) return null
  return (
    <span
      title={env.label}
      class={`ga-env${env.tone ? ` ga-env-${env.tone}` : ''}`}
      style={env.tone ? undefined : `--ga-env:${env.color}`}
    >
      <span class="ga-env-dot" aria-hidden="true"></span>
      <span class="ga-env-label">{env.label}</span>
    </span>
  )
}

const SCHEMES = [
  { value: 'light', label: 'Light', title: 'Light theme', icon: 'sun' },
  { value: 'dark', label: 'Dark', title: 'Dark theme', icon: 'moon' },
  { value: 'auto', label: 'Auto', title: 'Follow the system theme', icon: 'monitor' },
] as const

/**
 * The theme toggle in the top bar: three radio buttons (sun, moon, monitor) from 640px up, one button that cycles
 * on phones. Kept in sync with the switch in the user menu; shown only with JavaScript (it has nothing to do
 * without it).
 */
function TopThemeToggle() {
  return (
    <div class="ga-top-theme hidden" data-ga-js-only>
      <div role="radiogroup" aria-label="Colour theme" class="ga-top-theme-group">
        {SCHEMES.map((s) => (
          <button
            type="button"
            role="radio"
            aria-checked={s.value === 'auto' ? 'true' : 'false'}
            data-ga-theme={s.value}
            class="ga-top-theme-btn"
            title={s.title}
            aria-label={s.title}
          >
            <Icon name={s.icon} class="size-4" />
          </button>
        ))}
      </div>
      <button
        type="button"
        class="ga-top-theme-cycle"
        data-ga-theme-cycle
        title="Theme: follow the system (tap to change)"
        aria-label="Theme: follow the system. Change theme"
      >
        {SCHEMES.map((s) => (
          <span data-ga-theme-icon={s.value} class={s.value === 'auto' ? undefined : 'hidden'}>
            <Icon name={s.icon} class="size-4" />
          </span>
        ))}
      </button>
    </div>
  )
}

function TopBar({
  ctx,
  crumbs,
  withSidebar,
}: {
  ctx: AdminContext
  crumbs: PageProps['breadcrumbs']
  withSidebar: boolean
}) {
  const { Breadcrumbs } = ctx.theme
  const name = displayName(ctx)
  return (
    <header id="ga-topbar" class="ga-topbar">
      {withSidebar ? (
        <button
          type="button"
          class="ga-icon-btn lg:hidden"
          data-ga-sidebar-toggle
          aria-controls="ga-sidebar"
          aria-expanded="false"
          aria-label="Open navigation"
        >
          <Icon name="menu" class="size-5" />
        </button>
      ) : (
        <Brand ctx={ctx} />
      )}
      <div class="min-w-0 flex-1">{crumbs?.length ? <Breadcrumbs crumbs={crumbs} /> : null}</div>
      <EnvBadge />
      <TopThemeToggle />
      {ctx.siteUrl ? (
        <a href={ctx.siteUrl} class="ga-topbar-link">
          View site
          <Icon name="external-link" class="size-3.5" />
        </a>
      ) : null}
      {withSidebar ? (
        <button
          type="button"
          class="ga-avatar ga-avatar-btn lg:hidden"
          data-ga-open-user-menu
          aria-label={`Account menu for ${name}`}
        >
          {initial(name)}
        </button>
      ) : null}
    </header>
  )
}

// ---- head / page ----------------------------------------------------------------------------------

/**
 * Applies the stored Light / Dark / Auto choice before first paint (no flash of the other scheme). Served as
 * `admin-theme-boot.js` rather than inline, so the admin runs under a `script-src 'self'` Content Security Policy.
 */
export const THEME_BOOT =
  "(function(){try{var t=localStorage.getItem('ghuri.adminTheme.scheme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}document.documentElement.classList.add('ga-js')})()"

export function Head({ ctx, title, extra }: { ctx: AdminContext; title: string; extra?: Child }) {
  const accent = accentCss(themeSettings())
  return (
    <head>
      <meta charset="utf-8" />
      <title>
        {title} | {ctx.siteTitle}
      </title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="robots" content="NONE,NOARCHIVE" />
      <meta name="color-scheme" content="light dark" />
      <script src={ctx.urls.static(BOOT_FILE)}></script>
      <link rel="stylesheet" href={ctx.urls.static(CSS_FILE)} />
      {accent ? <style dangerouslySetInnerHTML={{ __html: accent }} /> : null}
      {ctx.assets.css.map((href) => (
        <link rel="stylesheet" href={href} />
      ))}
      <script src={ctx.urls.static('admin.js')} defer></script>
      <script src={ctx.urls.static(JS_FILE)} defer></script>
      {ctx.assets.htmx ? <script src={ctx.assets.htmx} defer></script> : null}
      {ctx.assets.js.map((src) => (
        <script src={src} defer></script>
      ))}
      {extra}
    </head>
  )
}

/** Icons the theme's script clones into the widgets it builds (pickers, file rows). */
const SCRIPT_ICONS = [
  'calendar',
  'clock',
  'chevron-left',
  'chevron-right',
  'chevron-down',
  'chevron-up',
  'check',
  'file-text',
  'x',
]

function ScriptIcons() {
  return (
    <template id="ga-icons">
      {SCRIPT_ICONS.map((n) => (
        <span data-icon={n}>
          <Icon name={n} class="size-4" />
        </span>
      ))}
    </template>
  )
}

function SkipLink() {
  return (
    <a href="#content-start" class="skip-to-content-link ga-skip">
      Skip to main content
    </a>
  )
}

/**
 * The full page. Signed-in staff get the app shell (sidebar, top bar); the login and logged-out pages (and
 * anonymous visitors) get a centred card.
 */
export function Page(props: PageProps) {
  const { ctx } = props
  const { MessageList } = ctx.theme
  const heading = props.heading === undefined ? props.title : props.heading
  const signedIn = !!(ctx.user as any)?.isAuthenticated && ctx.hasPermission
  const bodyClass = `ga ${props.bodyClass ?? ''}`.trim()
  const titleBlock =
    heading || props.subtitle ? <PageHeader title={heading} subtitle={props.subtitle} /> : null

  if (props.hideUserTools || !signedIn) {
    return (
      <html lang="en" dir="ltr">
        <Head ctx={ctx} title={props.title} extra={props.extraHead} />
        <body class={`${bodyClass} ga-bare`} data-admin-utc-offset="0">
          <SkipLink />
          <main id="content-start" tabindex={-1} class="ga-bare-main">
            <div class="w-full max-w-[400px]">
              <div class="mb-7 flex justify-center">
                <Brand ctx={ctx} link={false} />
              </div>
              <MessageList messages={ctx.messages} />
              <div
                id="content"
                class="ga-content ga-card ga-bare-card"
                data-content-class={props.contentClass || undefined}
              >
                {titleBlock}
                {props.children}
              </div>
              <p class="mt-6 text-center text-xs text-placeholder">{ctx.siteTitle}</p>
            </div>
          </main>
        </body>
      </html>
    )
  }

  const withSidebar = ctx.isNavSidebarEnabled && !ctx.isPopup
  const isIndex = props.title === ctx.indexTitle
  const time = timeSettings()
  return (
    <html lang="en" dir="ltr">
      <Head ctx={ctx} title={props.title} extra={props.extraHead} />
      <body
        class={`${bodyClass}${withSidebar ? ' ga-has-sidebar' : ''}${ctx.isPopup ? ' ga-popup popup' : ''}`}
        data-admin-utc-offset="0"
        data-ga-time-format={time.format}
        data-ga-time-step={String(time.step)}
      >
        <SkipLink />
        <ScriptIcons />
        {withSidebar ? (
          <>
            <div id="ga-backdrop" class="ga-backdrop" data-ga-sidebar-close></div>
            <Sidebar ctx={ctx} currentModel={props.currentModel} isIndex={isIndex} />
          </>
        ) : null}
        <div class="ga-main-col">
          {ctx.isPopup ? null : (
            <TopBar
              ctx={ctx}
              crumbs={props.breadcrumbs ?? (isIndex ? [{ label: 'Home' }] : null)}
              withSidebar={withSidebar}
            />
          )}
          <main id="content-start" tabindex={-1} class="ga-main">
            <MessageList messages={ctx.messages} />
            <div id="content" class="ga-content" data-content-class={props.contentClass || undefined}>
              {titleBlock}
              {props.children}
            </div>
          </main>
        </div>
      </body>
    </html>
  )
}
