# Changelog

## Unreleased

- Fixed: on iOS, focusing a field zoomed the page in and left it zoomed. Fields have 16px text on phones and touch
  screens.
- Searchable selects work on phones with the `@ghuri/admin` release after 0.1.0-alpha.6, which builds them.

## 0.1.0-alpha.7

- Fixed: with `themeUrls()` mounted for several admin sites, report links, the Markdown editor's upload URL and
  quick-view links all pointed at the first site mounted (the routes shared one URL name, and `reverse()` takes the
  first). Each `themeUrls(site)` now names its routes per site (`siteUrlName`; the default site keeps
  `admin_theme_report` and `admin_theme_upload_image`), and `reportUrl(slug, site?)` / `uploadUrl(site?)` take the
  site. Added `reportUrlName`, `uploadUrlName`, `quickViewUrlName`.

- `listTabs` on a `ModelAdmin`: tabs above the change list, one per choice of a field, each with its count. They use
  the field's `__exact` lookup, so they agree with its list filter, and refresh with the list. A count is what the
  tab would show: the search and every other active filter apply. A field that does not exist or has no `choices`
  raises `ImproperlyConfigured`.
- `quickView` on a `ModelAdmin`: a row's details and its detail actions in a side drawer (a bottom sheet on
  phones), opened from an eye button or a click on the row; ↑ ↓ move between rows. Served by `themeUrls()` at
  `quick-view/<app>/<model>/<id>/`. Actions run from it, and its "Open full page" link, keep the list's search,
  filters, tab and page (`_changelist_filters`). Each `themeUrls(site)` names its route `quickViewUrlName(site)`,
  so rows on a custom `AdminSite` open that site's quick view.
- `changeformSidebar` on a `ModelAdmin`: fieldsets shown in a sticky column beside the change form on wide screens.
- Changed: a row's `primary` action is always shown as its quick action, not only on hover. A non-primary first
  action still appears on hover.
- Small screens: `listDisplay` cells holding markup are laid out as blocks, without " · " separators.
- `Head` is exported from the layout module for pages rendered outside the shell.
- No inline scripts: the light / dark boot script is served as `admin-theme-boot.js` (`ADMIN_THEME_BOOT_FILE`,
  loaded without `defer`) and the quick-view frame's key handling lives in `admin-theme.js`, so the admin works
  under a `script-src 'self'` Content Security Policy. (The accent colour is still an inline `<style>`.)

## 0.1.0-alpha.6

- Dashboard widgets: `progress` (bars against a total) and `tracker` (one coloured square per item). Charts gain
  the kinds `area` and `donut`, and `stacked: true` for bar charts with up to five series. Stat cards take a
  `sparkline`.
- Dashboard `filters`: selectors beside the period, passed to every widget's function as `filters[key]`.
- `listCharts` on a `ModelAdmin`: numbers and a chart above the change list, computed on the filtered rows and
  updated with them. The strip can be hidden, remembered per model.
- Report pages: `ADMIN_THEME.PAGES` with `themeUrls()` in the URLconf. Each page has a sidebar entry, its own
  filters and widgets, an optional `permission`, and CSV export for tables marked `exportable`.
- Image uploads in the Markdown editor: with `themeUrls()` in the URLconf, the Image button, a drop and a paste
  upload the image through the storage adapter and insert its Markdown. PNG, JPEG, GIF and WebP up to 5 MB, checked
  by content; `ADMIN_THEME.MARKDOWN_UPLOADS` sets the folder, the limit and the storage, or turns uploads off.
  `@ghuri/storage` becomes an optional peer dependency.
- Fixed: undo and redo in the Markdown editor. The toolbar's edits emptied the browser's undo history, so ⌘Z did
  nothing. The editor now keeps its own: ⌘Z / Ctrl+Z undoes, ⇧⌘Z / Ctrl+Shift+Z / Ctrl+Y redoes, and the toolbar
  has Undo and Redo buttons. A run of typing is one step.
- Changed: a `line` chart no longer has the faint fill under its line; use `kind: 'area'` for that.

## 0.1.0-alpha.5

- Hono 5: the `hono` peer and dev dependency is now `^5.0.0`, and `engines.node` is `>=22.12` (Hono 5 needs it). Apps
  must upgrade `hono` with this release.

## 0.1.0-alpha.4

- Fixed: the sidebar no longer jumps back to the top when you open a page. Its scroll position is kept from page to
  page, and so are opened "Show N more" lists, with the clicked item staying in its place in the list. Both are
  kept per browser tab (`sessionStorage`). Collapsing an app closes its list again.

## 0.1.0-alpha.3

- Fixed: list-editable cells (`listEditable`). A boolean's checkbox stretched into a wide bar, because the 100%-wide
  widget rule also caught checkboxes and radios; they now keep their own size. A select showed only its first letter,
  because the auto-sized table cell shrank to fit it; it is now as wide as its longest option. The change form's
  toggles and fields are unchanged.

## 0.1.0-alpha.2

Requires `@ghuri/admin` 0.1.0-alpha.3.

- **Theme toggle** in the top bar (light, dark, follow the system), kept in sync with the user menu; one cycling
  button on phones.
- **Date, time and date-time pickers** over the admin's real inputs:
  - a calendar with month arrows and a month and year list, and a time list;
  - Today / Now, Clear, and Done for date-times;
  - loose typing (`1430`, `2:30p`, `Dec 15`) and full keyboard navigation;
  - values posted in the admin's formats, with date-times labelled UTC.
  - New settings: `ADMIN_THEME.TIME_FORMAT` (`'12h'` / `'24h'`) and `ADMIN_THEME.TIME_STEP_MINUTES`.
- **File and image fields:** a card with thumbnail, dimensions, size, Replace and Remove (the admin's clear box); a
  drop zone with the allowed types; a selected-file row. No upload progress bar: a plain form post reports none.
- **JSON fields:** line numbers, a validity badge naming the line, Format and Copy. Invalid JSON blocks the save in
  the browser.
- **Markdown**, opt-in per field with a `markdown` list on the `ModelAdmin` (or `ADMIN_THEME.MARKDOWN`): toolbar,
  Write / Preview, word count, ⌘B / ⌘I / ⌘K. The preview renderer escapes HTML first and allows only safe URLs.
- **Dashboard** from `ADMIN_THEME.DASHBOARD`:
  - widgets: stat cards with a trend or an attention flag, bar and line charts as inline SVG (with a comparison
    series and a data table for screen readers), tables, recent actions and quick links;
  - a period selector passed to each widget;
  - a widget that fails shows its own error state.
- **Related objects** (with `@ghuri/admin`'s related-object links):
  - pencil, plus and eye buttons beside foreign-key and many-to-many fields, as plain links without JavaScript;
  - change and add open the admin's popup form in a side drawer (dimmed page, Esc / Cancel ask before
    discarding, errors inside, full screen on phones);
  - saving updates the plain select, the searchable select or the tag chips, with a confirmation toast.
- **Single-object actions:**
  - row actions as a three-dot menu plus one quick action on hover;
  - change-form actions with the primary one filled and an overflow menu;
  - submit-line actions in the save bar;
  - a themed confirmation page for actions that ask first.
- **Range and multiple-choice filters:** date ranges (presets plus From / To pickers), numeric ranges and
  searchable multiple choice, as chips with popovers and inside the phone Filters panel.
- **Row Delete:** the row menu ends with a red Delete, after a divider, when the user may delete the row (the
  admin's `ResultRow.deleteUrl`). It opens the delete confirmation page.
- **File limits:** the drop zone lists the extensions of the field's `FileExtensionValidator`s, else its `accept`
  types (`field.meta.file`), and nothing for a limit the field does not declare. New export: `fileLimitsHint`.
- **Custom admin sites:** `icon`, `tabs` and `markdown` are read from the `ModelAdmin` of the site rendering the
  page (`ctx.site`, and `form.modelAdmin` for widgets, inline admins included), so they work on any `AdminSite`.
  The `ADMIN_THEME` maps remain the fallback. `markdownFields()` now takes the form (`{ model, modelAdmin }`)
  instead of the model, and `modelIcon()` / `tabsOption()` take a context with `site`.
- Fixed: on phones the environment badge shrinks to its dot, so the breadcrumb keeps its room.
- Fixed: a filter popover near the right edge of the page opens from its chip's right side, so it no longer runs
  off screen when an active filter pushes it there.
- Fixed: an empty filtered list said "Showing 0–-1 of 0"; number inputs no longer stretch to 600px.

## 0.1.0-alpha.1

- Fixed: stacked fieldset cards on a change form touched each other; they keep a 24px gap again.
- Fixed: checkboxes are drawn by the theme, so an empty one is outlined in dark mode instead of a filled grey
  square.
- Fixed, small screens:
  - the parent breadcrumb shortens with an ellipsis so the current page always shows;
  - changelist rows leave out empty values and say what a bare number counts ("3 comments");
  - the bulk-action bar uses two rows, so the action select is no longer squeezed.
- Fixed: the password change button sits on the right, like the save button on every other form.

## 0.1.0-alpha.0

- First release of the skin, built from the designs in `design/`.
- **Shell:** a sidebar with icons, the `⌘K` model search, collapsible apps, "Show N more", pinned models, count
  badges and a user menu with a Light / Dark / Auto switch. A top bar holds the breadcrumbs, an environment badge
  and "View site". Below 1024px the sidebar becomes a drawer.
- **Pages:**
  - Index, app index, login, logged out, password change and done pages, message and database-error pages.
  - The changelist: filter dropdowns and chips, a bulk-action bar, a card table that becomes a row list on
    mobile, and a pager. Search, filters, sorting and paging update in place through htmx.
  - The change form: fieldset cards, tabular and stacked inlines, switches, tag chips, an "Unsaved changes" pill,
    `⌘S`, and a sticky save bar with a mobile "More actions" menu.
  - Delete confirmation, history, and the autocomplete results.
- **`ADMIN_THEME` setting:** `SITE_NAME`, `SITE_LOGO`, `ACCENT`, `ENVIRONMENT`, `SIDEBAR_BADGES`, `ICONS` and `TABS`.
- **Icons:** a curated Lucide subset (ISC) as inline SVG. A model's icon comes from the `ModelAdmin.icon` property,
  `ADMIN_THEME.ICONS`, a guess from its name, then a fallback. An app's icon comes from `AppConfig.icon`, the same
  map, a guess, then a folder.
- **Tabs:** opt-in per admin through a `tabs` property (`true`, or specs naming fieldsets and inlines). A red dot
  marks a tab with errors, inline tabs show a row count, and the form opens on the first tab with an error.
- **Build:** Tailwind CSS v4 compiles `src/styles/admin-theme.css`, and `scripts/embed-css.mjs` embeds the result
  as a string module. Projects get no build step, no CDN, and nothing Node-only in the main entry.
- `AdminThemeConfig` installs the theme with `setAdminTheme()` from `ready()`. `adminTheme` serves the theme on a
  single site.
