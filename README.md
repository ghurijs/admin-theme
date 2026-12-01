# @ghuri/admin-theme

A modern skin for the [Ghuri](https://github.com/ghurijs/ghuri) admin (`@ghuri/admin`), built with Tailwind CSS. It
has a sidebar shell, card tables, light and dark modes, tabs, and a command-style model search. `@ghuri/admin` keeps
its Django look as the default. This package is opt-in.

| | |
|---|---|
| ![Changelist](docs/screenshots/changelist-light.png) | ![Change form](docs/screenshots/change-form-error-light.png) |
| ![Index, dark](docs/screenshots/index-dark.png) | ![Mobile changelist](docs/screenshots/mobile-changelist-light.png) |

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

The `ModelAdmin` property works for admins registered on the default `admin.site`. Admins on other `AdminSite`
instances use the settings map (see "Limits" below).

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
- For admins on other sites, use `ADMIN_THEME.TABS['app_label.model_name']`.

## In the browser

`admin-theme.js` adds these behaviours. Every page also works without JavaScript.

- **Sidebar:**
  - `⌘K` / `Ctrl+K` focuses the model search. Typing replaces the tree with a flat list of matches, each showing
    its app name. Arrow keys move through the matches and Enter opens one.
  - Apps with many models collapse. The app holding the current model stays open, and the open/closed state is
    remembered. A long app shows its first six models plus "Show N more", always keeping the current model visible.
  - The pin control keeps models in a "Pinned" section at the top.
  - Below 1024px the sidebar becomes a drawer.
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

Browser state lives in `localStorage` under `ghuri.adminTheme.*`: the colour scheme, pinned models and open apps.

## What is themed

Every page and fragment of the theme API is themed:

- the shell, index, app index, login and logged out pages;
- the password change pages, message and database-error pages;
- the changelist, change form (fieldsets, tabular and stacked inlines, widgets, errors and the save bar),
  delete confirmation and history;
- the autocomplete results.

The bulk-delete confirmation is `@ghuri/admin`'s default component, which renders through this theme's
`DeleteConfirmationPage`.

## API

- `AdminThemeConfig`: the app config. Its `ready()` calls `setAdminTheme(adminTheme)`. It requires `AdminConfig`.
- `adminTheme`: the `AdminTheme`. Use it for `site.theme = adminTheme` or as the base in
  `createTheme(overrides, adminTheme)`.
- `ADMIN_THEME_CSS` / `ADMIN_THEME_CSS_FILE`, and `ADMIN_THEME_JS` / `ADMIN_THEME_JS_FILE`: the assets and their
  static names.
- Icons: `Icon`, `LUCIDE`, `modelIcon`, `appIcon`, `guessModelIcon`, `MODEL_ICON_GUESSES`, `APP_ICON_GUESSES`,
  `FALLBACK_ICON`.
- Tabs: `resolveTabs`, `tabsOption`, and the types `TabSpec`, `TabsOption`, `ResolvedTab`.
- Settings: `themeSettings()`, and the types `AdminThemeSettings`, `SidebarBadge`, `EnvironmentColor`.

## Limits

These come from the current theme API of `@ghuri/admin`:

- **The `ModelAdmin` for a page.** Components receive `AdminContext`, which carries the site name but not the
  `AdminSite`. The skin can therefore reach a `ModelAdmin` only through the default `admin.site.getModelAdmin()`.
  For other sites, the `icon` and `tabs` properties fall back to `ADMIN_THEME.ICONS` and `ADMIN_THEME.TABS`.
- **"Add related" links.** There is no "+ Add user" link beside foreign-key selects. `@ghuri/admin` does not
  render add-related popups.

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
