# @ghuri/admin-theme

A modern skin for the [Ghuri](https://github.com/ghurijs/ghuri) admin (`@ghuri/admin`), built with Tailwind CSS. It
has a sidebar shell, card tables, light and dark modes, tabs, and a command-style model search. `@ghuri/admin` keeps
its Django look as the default. This package is opt-in.

| | |
|---|---|
| ![Changelist](docs/screenshots/changelist-light.png) | ![Change form](docs/screenshots/change-form-error-light.png) |
| ![Dashboard, dark](docs/screenshots/dashboard-dark.png) | ![Related object in a drawer](docs/screenshots/related-drawer-light.png) |
| ![Date range filter](docs/screenshots/filter-date-range-light.png) | ![Date and time picker](docs/screenshots/datetime-picker-light.png) |

More in [`docs/screenshots/`](docs/screenshots/). The design source is [`design/`](design/): an OpenPencil file,
`admin-theme.fig`, plus 2× PNG exports of its frames.

## Quick start

```bash
npm install @ghuri/admin-theme
```

```ts
// settings.ts
import { AdminConfig } from '@ghuri/admin'
import { AdminThemeConfig } from '@ghuri/admin-theme'

export default defineSettings((env) => ({
  INSTALLED_APPS: [
    ContentTypesConfig,
    AuthConfig,
    SessionsConfig,
    AdminConfig,
    AdminThemeConfig, // every AdminSite without a theme of its own uses the skin
    // …
  ],
}))
```

To theme one site only, set its theme instead: `mySite.theme = adminTheme`, with `adminTheme` imported from
`@ghuri/admin-theme`.

Projects need no build step. The package compiles its Tailwind stylesheet when it is built and embeds the result
as a string. The admin serves it at `<admin>/static/admin-theme.css`, next to `admin-theme.js`. Icons are inline
SVG. Nothing is loaded from a CDN, and nothing in the main entry touches the file system, so the skin runs on
Cloudflare Workers as well as on Node.

## Settings: `ADMIN_THEME`

Every key is optional. With nothing set, the skin looks like the frames in `design/`.

```ts
ADMIN_THEME: {
  SITE_NAME: 'Bariri Bajar',              // sidebar and login page (default: the site's siteHeader)
  SITE_LOGO: 'store',                     // a Lucide name, a raw '<svg …>' string, or an image URL
  ACCENT: '#7c3aed',                      // or { light, dark, contrast, darkContrast }
  ENVIRONMENT: { label: 'Staging', color: 'amber' },   // 'red' | 'amber' | 'green' | 'blue' | 'gray' | any CSS colour
  async SIDEBAR_BADGES(ctx) {             // keyed by 'app_label.model_name'; may be async; called once per page
    return {
      'shop.product': await Product.objects.count(),                 // grey number: a plain count
      'shop.order': { count: await pendingOrders(), tone: 'attention' }, // amber pill
      'shop.review': { count: 3, tone: 'danger' },                   // red pill
    }
  },
  ICONS: { shop: 'shopping-bag', 'shop.order': 'receipt' },          // see "Icons" below
  TABS: { 'shop.order': true },                                      // see "Tabs" below
  TIME_FORMAT: '24h',                     // pickers: '12h' (default, "2:30 PM") or '24h' ("14:30")
  TIME_STEP_MINUTES: 15,                  // times listed by the pickers (default 30); any time can be typed
  MARKDOWN: { 'shop.product': ['description'] },                      // see "Form widgets" below
  DASHBOARD: { widgets: [/* … */] },                                  // see "Dashboard" below
  PAGES: [{ slug: 'revenue', title: 'Revenue', widgets: [/* … */] }], // see "Report pages" below
  MARKDOWN_UPLOADS: { maxSize: 2 * 1024 * 1024 },                     // see "Image uploads" below
}
```

One accent colour drives the logo tile, the active nav item, primary buttons, links and focus rings. Lighter
variants and the text colour on the accent are derived from it. To restyle further, override the CSS variables
from a stylesheet listed in `ADMIN_ASSETS.css`: `--ga-accent`, `--ga-accent-text`, `--ga-accent-soft`,
`--ga-accent-contrast`, `--ga-radius` (8px), `--ga-radius-card` (12px), `--ga-sidebar-width` (248px) and the
neutrals `--ga-bg`, `--ga-surface`, `--ga-border` and `--ga-fg`. Colours are `light-dark()` pairs.

## Icons

The theme ships a curated subset of [Lucide](https://lucide.dev) as inline SVG. Wherever an icon is accepted, give
a Lucide name from that subset (`LUCIDE` lists them) or a raw `<svg …>` string. Icons are resolved in this order:

- **Models:**
  1. an `icon` property on the `ModelAdmin` class (`icon = 'receipt'`);
  2. `ADMIN_THEME.ICONS['app_label.model_name']`;
  3. a guess from the model's name (user, group, post, comment, tag, order, product, category, …);
  4. a neutral fallback, so the column stays aligned.
- **Apps:**
  1. an `icon` property on the `AppConfig`;
  2. `ADMIN_THEME.ICONS['app_label']`;
  3. a guess from the label;
  4. a folder.

The `ModelAdmin` property is read from the admin registered on the site rendering the page, so it works on any
`AdminSite`, not only the default `admin.site`. The settings map covers models without one.

## Form widgets

Every widget keeps the admin's real form control (same name and value), so forms post, validate and work without
JavaScript. With JavaScript:

- **Dates, times and date-times** get pickers. A calendar has month arrows, and its title opens a month and year
  list. Times come in a list of `TIME_STEP_MINUTES` slots. Today / Now, Clear, and Done (for date-times) sit in the
  footer.
  - The field stays typeable and reads loose input: `Dec 15`, `15/12/2026`, `tomorrow`, `1430`, `2:30p`, `noon`.
  - Arrow keys move by day, PageUp / PageDown by month (with Shift, by year), Home / End to the week's ends, Esc
    closes.
  - Values are posted exactly as the admin formats them: `YYYY-MM-DD`, `HH:MM`, and `YYYY-MM-DDTHH:MM` in UTC.
    Date-time fields show a UTC label. Text that cannot be read is posted as typed, so the server reports it.
- **File and image fields** show the stored file as a card: a thumbnail for images, the name, dimensions and
  size, and "Open original". **Replace** opens the file chooser. **Remove** is the admin's own "clear" checkbox,
  drawn as a button, and the card says the file goes on save. An empty field is a drop zone listing the allowed
  types: the extensions of the field's `FileExtensionValidator`s, else its `accept` types. A limit the field does
  not declare is left out, and so is a size: fields declare none. A chosen or dropped file shows its name and
  size, and is uploaded when the form is saved (there is no progress bar: a plain form post reports none).
- **JSON fields** get line numbers, a badge (Valid JSON / Invalid JSON · line N / Empty), Format and Copy.
  - Invalid JSON blocks the save on the client: the form switches to the field's tab and puts the cursor on the
    error.
  - The server still validates every post.
- **Markdown** is opt-in per field. Add a `markdown` list to the `ModelAdmin` (or the inline admin), on whichever
  site renders the form, or use `ADMIN_THEME.MARKDOWN['app_label.model_name']`:

  ```ts
  class PostAdmin extends ModelAdmin<Post> {
    markdown = ['body']
  }
  ```

  The field gets a toolbar (undo, redo, heading, bold, italic, link, list, quote, code, image), Write / Preview
  tabs, a word count, and the shortcuts ⌘B / ⌘I / ⌘K, ⌘Z to undo and ⇧⌘Z to redo (Ctrl on Windows and Linux). The text is stored as plain Markdown.
  The preview is rendered in the browser by a small renderer that escapes all HTML first. Links and images keep
  only `http(s)`, `mailto` and relative URLs; `javascript:` and `data:` URLs become `#`.

## Dashboard

With `ADMIN_THEME.DASHBOARD` set, the index page becomes a dashboard built from your widgets. A period selector
(last 7, 30 or 90 days by default; `?period=` in the URL) is passed to every widget's function:

```ts
DASHBOARD: {
  widgets: [
    { type: 'stat', title: 'Orders', async data({ period }) {
        const now = await Order.objects.filter({ createdAt__gte: period.start }).count()
        const before = await Order.objects.filter({ createdAt__gte: period.previousStart, createdAt__lt: period.previousEnd }).count()
        return { value: now, trend: before ? ((now - before) / before) * 100 : null, href: '/admin/shop/order/' }
    } },
    { type: 'stat', title: 'Pending reviews', data: async () => ({ value: 7, attention: true }) },
    { type: 'chart', title: 'Orders per day', kind: 'bar', async data({ period }) {
        return { labels: ['Nov 19', /* … */], series: [{ label: 'This period', values: [/* … */] }, { label: 'Previous', values: [/* … */] }] }
    } },
    { type: 'recent-actions', limit: 5 },
    { type: 'links', links: [{ label: 'Add product', href: '/admin/shop/product/add/', icon: 'plus' }] },
    { type: 'table', title: 'Top products', data: async () => ({ columns: ['Product', 'Sold'], rows: [[{ text: 'Mug', href: '…' }, 42]] }) },
  ],
  periods: [{ key: '7d', label: 'Last 7 days', days: 7 } /* … */], // optional
  defaultPeriod: '30d', // optional
  showApps: false,      // also list the apps under the widgets
}
```

- **Stat cards** take an optional `trend` (percent against the previous period), `invertTrend` (when a fall is
  good news), `attention` (`true` or your own label), `hint`, `href` and `sparkline` (recent values, oldest first,
  drawn as a small line coloured by the trend).
- **Charts** are drawn as inline SVG; no chart library is loaded. Each chart has an accessible summary and a data
  table for screen readers. `kind` is:
  - `bar` (default): one series, or two with the second as the comparison. With `stacked: true`, up to five
    series are stacked on each label, one colour each.
  - `line`: one series, or two with the second as a dashed comparison; three to five series get a colour each.
  - `area`: a line filled underneath.
  - `donut`: the first series' values as shares, one slice per label, largest first. Past five slices the
    smallest fold into "Other". The total sits in the middle.
- **Progress** (`type: 'progress'`) returns `{ items: [{ label, value, total, text?, tone?, href? }] }`. A bar
  turns amber from 75% of its total and red from 90%, unless `tone` (`accent`, `attention`, `danger`, `success`)
  says otherwise.
- **Tracker** (`type: 'tracker'`) returns `{ items: [{ label, status, href? }], labels?, hint? }`: one square per
  item, coloured by `status` (`ok`, `warn`, `fail`, `none`). `labels` renames the statuses in the legend.
- **Filters:** `filters` adds selectors beside the period. Each has a `key`, a `label` and `choices` (a list, or
  a function of the admin context that returns one). Every widget's function receives the chosen values as
  `filters[key]`, or `null` for "All":

  ```ts
  DASHBOARD: {
    filters: [
      { key: 'store', label: 'Store', icon: 'store', choices: async () => (await Store.objects.all()).map((s) => ({ value: String(s.pk), label: s.name })) },
      { key: 'plan', label: 'Plan', default: 'growth', choices: [{ value: 'growth', label: 'Growth' }, { value: 'scale', label: 'Scale' }] },
    ],
    widgets: [
      { type: 'stat', title: 'Sales', data: ({ period, filters }) => salesCount(period, filters.store, filters.plan) },
    ],
  }
  ```

  `allLabel` renames the "All" choice, `allLabel: false` removes it, and `default` is the value used until one is
  chosen. The values live in the query string, so a filtered dashboard can be bookmarked.
- **Sizes:** widgets sit in a 12-column grid. `span` is `quarter`, `third`, `half`, `two-thirds` or `full`, and
  `rows` sets the height (a chart covers 2 rows, so two side widgets stack beside it).
- **Errors:** a widget whose function throws shows its own error state; the rest of the page renders. The error
  text is shown only with `DEBUG`.
- Without `DASHBOARD`, the index stays the app and model list.

## Summary above a change list

A `ModelAdmin` can put a few numbers and a chart above its list. They are computed on the same rows as the table:
the admin's queryset with the search and the filters applied, across all pages.

```ts
import type { ListSummaryWidget } from '@ghuri/admin-theme'

class PlanSaleAdmin extends ModelAdmin<PlanSale> {
  listCharts: ListSummaryWidget[] = [
    { type: 'stat', title: 'Sales', data: async ({ queryset }) => ({ value: await queryset.count() }) },
    { type: 'stat', title: 'Revenue', async data({ queryset }) {
        const { total } = await queryset.aggregate({ total: Sum('amount') })
        return { value: `BDT ${total ?? 0}`, hint: 'sum of amount' }
    } },
    { type: 'chart', title: 'Sales per day', hint: 'by created at', async data({ queryset }) {
        return { labels: [/* days */], series: [{ label: 'Sales', values: [/* counts */] }] }
    } },
  ]
}
```

- A widget is a `stat` (`{ value, hint? }`) or a `chart` (`bar`, `line` or `area`, optionally `stacked`).
- Each function receives `{ ctx, queryset, cl }`. Changing a filter, searching or clearing them updates the
  numbers, the chart and the rows together, in place when htmx is loaded.
- The strip can be hidden; that is remembered per model in the browser. It is left out of popups.
- A widget whose function throws shows its own error and leaves the list working.

## Report pages

Pages of your own, built from the dashboard's widgets, each with a sidebar entry:

```ts
// settings.ts
ADMIN_THEME: {
  PAGES: [
    {
      slug: 'revenue',
      title: 'Revenue',
      subtitle: 'Plan sales and renewals, by plan and store',
      icon: 'chart-column',
      permission: 'billing.view_plansale',
      filters: [{ key: 'plan', label: 'Plan', choices: [/* … */] }],
      widgets: [
        { type: 'stat', title: 'Revenue', data: ({ period, filters }) => revenue(period, filters.plan) },
        { type: 'table', title: 'Top stores', exportable: true, data: ({ period }) => topStores(period) },
      ],
    },
  ],
}
```

```ts
// urls.ts: before the admin's own urls, whose catch-all would otherwise answer first
import { themeUrls } from '@ghuri/admin-theme'

export const urlpatterns = [
  path('admin/', include(themeUrls())),
  path('admin/', admin.site.urls),
]
```

- **URL:** a page lives at `<where you mounted themeUrls()>/reports/<slug>/`. Without `themeUrls()` in the URLconf
  the pages have no URL and are not listed.
- **Sidebar:** pages are listed under "Reports", or under their own `section`, and are found by the sidebar search.
- **Access:** only staff reach a page (the admin site's own check, so others go to the login page). `permission`
  narrows it further: a permission name, or a function of the admin context. A user without that permission does
  not see the page in the sidebar and gets a 403.
- **Filters and period:** as on the dashboard. `period: false` removes the period selector.
- **CSV:** a table widget with `exportable: true` gets an "Export CSV" link that downloads its rows with the
  current filters. Text cells that a spreadsheet would run as a formula are quoted.
- For a custom `AdminSite`, mount its own: `path('staff/', include(themeUrls(staffSite)))` before
  `path('staff/', staffSite.urls)`. Each site's routes have their own names (`siteUrlName(base, site)`: the plain
  name on the default site, `<name>__<site name>` on the others), so its sidebar links to its own report pages, its
  Markdown editor uploads through its own view and its rows open its own quick view. `reportUrl(slug, site)` and
  `uploadUrl(site)` take the site (default: `admin.site`).

## Image uploads in the Markdown editor

With `themeUrls()` in the URLconf (see "Report pages" above) and `@ghuri/storage` installed, the Markdown
editor uploads images: its Image button opens a file picker, and an image dropped on the editor or pasted from
the clipboard is uploaded too. The text gets `![name](url)` once the upload is done. Without `themeUrls()`, the
button inserts an empty image link as before.

```ts
ADMIN_THEME: {
  MARKDOWN_UPLOADS: {
    dir: 'admin-uploads',       // folder in the storage (default)
    maxSize: 5 * 1024 * 1024,   // bytes (default 5 MB)
    storage: 'default',         // alias in STORAGES (default: the default storage)
  },
  // MARKDOWN_UPLOADS: false turns uploads off
}
```

- **Where files go:** `<dir>/<year>/<month>/<random>.<ext>` in the storage. The URL in the text is the storage's
  own (`storage.url(name)`), so the images show on a public site only when that storage is publicly readable.
- **What is accepted:** PNG, JPEG, GIF and WebP, decided by the file's bytes; the name and type the browser sends
  are ignored. SVG is refused, because it can carry scripts.
- **Who may upload:** staff of the admin site, with the CSRF token.
- **Not tracked:** an uploaded file stays in the storage when its image is removed from the text or the object
  is deleted.

## Related objects, actions and filters

These build on `@ghuri/admin`'s related-object links, single-object actions and range / multiple-choice filters.
All of them work without JavaScript as plain links and forms.

- **Related objects.** Beside a foreign-key select sit three buttons: pencil (change the selected object), plus
  (add one) and eye (open it in a new tab). A many-to-many field gets only plus. Each button appears only with
  the matching permission; pencil and eye are disabled while nothing is selected.
  - Pencil and plus open the admin's popup form in a side drawer: the page is dimmed, Esc and Cancel ask before
    discarding typed changes, errors show inside the drawer, and on phones it fills the screen.
  - On save, the option is added and selected, renamed or removed in the plain select, the searchable select or
    the tag chips, and a toast confirms it.
  - The drawer frames the admin's popup page. With `@ghuri/admin` 0.1.0-alpha.4 or later this needs no setting: the
    admin lets its own origin frame those pages. On 0.1.0-alpha.3, or when a Content-Security-Policy forbids
    framing, the theme falls back to a popup window.
- **Row actions** (`actionsRow`): a three-dot menu on every row with Change and each action, plus one quick action:
  the `primary` one, always shown, else the first, shown on hover. With per-object permissions (an action's
  `permissions: ['shortlist']` checked by `hasShortlistPermission(c, obj)`), each row shows its own next step. When the user may delete the row, a red Delete follows a divider
  and opens the admin's delete confirmation page. On phones the menu sits at the end of each row.
- **Change-form actions** (`actionsDetail`): the `primary` action is filled, one more sits beside it, then History;
  further actions and "View on site" go into a three-dot menu. `actionsSubmitLine` actions are buttons in the save
  bar (behind "More actions" on phones).
- **Confirmation.** Actions with `confirm` ask in the browser first. Without JavaScript the admin answers with a
  confirmation page, which the theme styles.
- **Action icons.** An action's `icon` is drawn when it names one of the theme's icons.
- **Filters** (`DateRangeFilter`, `NumericRangeFilter`, `MultipleChoicesFilter`, `MultipleRelatedFilter`) open from
  their chip in the toolbar:
  - a date range shows presets beside From / To date pickers;
  - a numeric range shows At least / At most;
  - multiple choice shows a searchable checkbox list with counts.
  The chip says what is set ("Dec 1 – Dec 15", "≥ 100", or a count), with a clear button. On phones the same
  forms sit in the Filters panel. Applying a filter updates the list in place, like the other filters.

## List tabs, quick view and a side column

Three opt-in `ModelAdmin` properties for lists you work through, such as orders, tickets or applications.

```ts
class OrderAdmin extends ModelAdmin<Order> {
  // Tabs above the list, one per choice of a field, each with its count: All 38 · Pending 9 · Paid 21 · …
  listTabs = 'status' // or { field: 'status', choices: ['pending', ['paid', 'Paid up']], all: 'Every order' }

  // Click a row (or its eye button) to see the order beside the list; ↑ ↓ move between rows.
  quickView = ['statusBadge', 'total', 'customer', 'notes'] // or true (every fieldset), or { fieldsets: ['Shipping'] }

  // On wide screens, these fieldsets sit in a column beside the form, whichever tab is open.
  changeformSidebar = ['Status', 'Dates']
}
```

- **List tabs** use the field's own list-filter lookup (`status__exact`), so a tab and the filter agree, and htmx
  updates them with the list. A tab's count is what that tab would show: the search and every other active filter
  apply, only the tab's own lookup is left out. `choices` picks and orders the tabs; give `[value, label]` to
  relabel one. Leave the field out of `listFilter`. The field must exist and have `choices`, or the change list
  raises `ImproperlyConfigured`.
- **Quick view** needs `themeUrls()` in the URLconf. It shows the named fields (model fields or `listDisplay`
  callables, read-only; empty ones are left out) under the object's `actionsDetail` and an "Open full page" link.
  It opens in a side drawer, or a sheet from the bottom on phones. ↑ ↓ move to the previous / next row, Esc
  closes. An action run from it returns to the list with its message, keeping the list's search, filters, tab and
  page (so does "Open full page"). The page is
  `<admin>/quick-view/<app>/<model>/<id>/`, framed from the admin's own origin only. On a custom `AdminSite`, mount
  `themeUrls(mySite)` too: each site has its own quick-view URL name (`quickViewUrlName(site)`), so its rows link
  to its own quick view, with its own admin's options.
- **Side column** (`changeformSidebar`): fieldsets by name, shown beside the form from 1280px and sticky while you
  scroll; below that they follow the form. Their labels sit above their fields.
- **Markup cells.** A `listDisplay` callable that returns markup is laid out as a block on phones, without the
  " · " separators the theme puts between plain values.

## Tabs

Change forms stay as stacked cards unless an admin opts in:

```ts
class OrderAdmin extends ModelAdmin<Order> {
  tabs = true // a tab per named fieldset and per inline; unnamed fieldsets go into "General"
  // or name what shares a tab: fieldsets by name or index, inlines by prefix, model name or verbose name
  tabs = [
    { label: 'General', fieldsets: [0] },
    { label: 'Shipping', fieldsets: ['Shipping', 'Address'] },
    { label: 'Items', inlines: ['items'] },
  ]
}
```

- Anything a spec doesn't name goes into the first tab.
- A tab holding a field error gets a red dot, and the form opens on the first such tab.
- An inline's tab shows its row count.
- All tabs belong to the one form and submit together.
- Without JavaScript, every panel is shown.
- The `tabs` property is read from the admin on the site rendering the page. `ADMIN_THEME.TABS['app_label.model_name']`
  covers models whose admin has none.

## In the browser

`admin-theme.js` adds these behaviours. Every page also works without JavaScript.

- **Sidebar:**
  - `⌘K` / `Ctrl+K` focuses the model search. Typing replaces the tree with a flat list of matches, each showing
    its app name. Arrow keys move through the matches and Enter opens one.
  - Apps with many models collapse. The app holding the current model stays open, and the open/closed state is
    remembered. A long app shows its first six models plus "Show N more", always keeping the current model visible.
  - The pin control keeps models in a "Pinned" section at the top.
  - Below 1024px the sidebar becomes a drawer.
- **Theme toggle:** sun, moon and monitor buttons in the top bar (light, dark, follow the system), in sync with the
  switch in the user menu. On phones they collapse into one button that cycles.
- **User menu:** at the foot of the sidebar. It holds Change password, Log out, and a Light / Dark / Auto switch.
  Auto follows `prefers-color-scheme`.
- **Changelist:**
  - Search, filters, sorting and paging update the table in place through the htmx the admin already loads, and
    keep the URL in sync.
  - Filters are dropdowns. An active filter becomes a chip with a clear button.
  - On small screens the table becomes a row list, and filters move into a "Filters" panel.
  - The bulk-action bar appears once rows are selected.
- **Change form:**
  - An "Unsaved changes" pill appears, and you are warned before leaving a dirty form.
  - `⌘S` / `Ctrl+S` saves.
  - Booleans are switches. Multi-selects (`filterHorizontal` / `filterVertical`) become tag chips with search.
  - The save bar is sticky. On small screens it shows Save full width and puts the other actions behind a "More
    actions" menu.

`@ghuri/admin`'s own `admin.js` still drives actions, inline "Add another" rows, prepopulated slugs, autocomplete
and the searchable selects. The skin keeps the hook classes and ids that script relies on, and restyles what it
generates.

Browser state lives in `localStorage` under `ghuri.adminTheme.*`: the colour scheme, pinned models, open apps and
hidden change list summaries. The sidebar's
scroll position and opened "Show more" lists are kept from page to page in `sessionStorage`, so each tab has its
own; collapsing an app closes its list again.

## What is themed

Every page and fragment of the theme API is themed:

- the shell, index, app index, login and logged out pages;
- the password change pages, message and database-error pages;
- the changelist, change form (fieldsets, tabular and stacked inlines, widgets, errors and the save bar),
  delete confirmation and history;
- the autocomplete results;
- related-object buttons beside foreign-key and many-to-many fields (`RelatedFieldWidgetWrapper`);
- the confirmation of single-object actions (`ActionConfirmationPage`).

Two slots keep `@ghuri/admin`'s default component:

- the bulk-delete confirmation, which renders through this theme's `DeleteConfirmationPage`;
- `PopupResponsePage`, the tiny page that reports a saved popup back to the drawer.

## API

- `AdminThemeConfig`: the app config. Its `ready()` calls `setAdminTheme(adminTheme)`. It requires `AdminConfig`.
- `adminTheme`: the `AdminTheme`. Use it for `site.theme = adminTheme` or as the base in
  `createTheme(overrides, adminTheme)`.
- `ADMIN_THEME_CSS` / `ADMIN_THEME_CSS_FILE`, `ADMIN_THEME_JS` / `ADMIN_THEME_JS_FILE`, and
  `ADMIN_THEME_BOOT_FILE` (the light / dark boot script, loaded before first paint): the assets and their static
  names. The theme renders no inline scripts, so it runs under a `script-src 'self'` Content Security Policy.
- Icons: `Icon`, `LUCIDE`, `modelIcon`, `appIcon`, `guessModelIcon`, `MODEL_ICON_GUESSES`, `APP_ICON_GUESSES`,
  `FALLBACK_ICON`.
- Tabs: `resolveTabs`, `tabsOption`, and the types `TabSpec`, `TabsOption`, `ResolvedTab`.
- Settings: `themeSettings()`, `timeSettings()`, and the types `AdminThemeSettings`, `SidebarBadge`,
  `EnvironmentColor`.
- Widgets: `markdownFields`, `humanSize`, `acceptHint`, `fileLimitsHint`, and `ADMIN_THEME_LIB` (the browser helpers for date maths,
  parsing, Markdown and JSON, as served inside `admin-theme.js`).
- Dashboard: `Dashboard`, `Chart`, `dashboardSetting`, `resolvePeriod`, `DEFAULT_PERIODS`, `donutSlices`,
  `tableCsv`, `MAX_SERIES`, and the widget and data types (`DashboardSetting`, `DashboardWidget`, `StatWidget`,
  `ChartWidget`, `ProgressWidget`, `TrackerWidget`, `TableWidget`, `RecentActionsWidget`, `LinksWidget`,
  `DashboardQuery`, `DashboardPeriod`, `DashboardFilter`, …).
- Change list summary: `listCharts`, and the types `ListSummaryWidget`, `ListStat`, `ListChart`,
  `ListSummaryQuery`.
- URLs: `themeUrls` (report pages, the image upload and quick views).
- List tabs and quick view: `ListTabs`, `listTabsOption`, `quickView`, `quickViewOption`, `quickViewUrl`,
  `QuickViewPage`, `QUICK_VIEW_URL_NAME`, `quickViewUrlName`, and the types `ListTabsOption`, `QuickViewOption`, `QuickViewPageProps`.
- Image uploads: `uploadImageView`, `uploadUrl`, `uploadUrlName`, `uploadSettings`, `UPLOAD_URL_NAME`, `UPLOAD_FORMATS`, and the
  type `MarkdownUploadSettings`.
- Report pages: `reportUrls`, `reportPages`, `reportUrl`, `reportUrlName`, `canViewReport`, `ReportPageView`, `REPORT_URL_NAME`,
  and the type `ReportPage`.

## Limits

- **File size.** The drop zone prints no maximum size, because `@ghuri/storage` has no file-size validator and
  `FileField` no size option yet.

## Development

```bash
npm run build      # Tailwind → src/generated/css.ts (git-ignored), then tsup
npm test           # vitest (pretest compiles the CSS)
npm run typecheck  # tsc (pretypecheck compiles the CSS)
npm run lint
node scripts/gen-icons.mjs   # regenerate src/icons/lucide.ts after editing its list of names
```

## Licences

MIT. The bundled icons are from Lucide (ISC licence, © Lucide Icons and Contributors). The notice is kept in
`src/icons/lucide.ts` and in the built bundle.
