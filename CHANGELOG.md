# Changelog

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
