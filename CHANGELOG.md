# Changelog

## 0.1.0-alpha.0 (unreleased)

- Package scaffold: `AdminThemeConfig` (installs the theme with `setAdminTheme()` from `ready()`), `adminTheme`
  (a placeholder built with `createTheme()`: it serves `admin-theme.css` and keeps every default component),
  `ADMIN_THEME_CSS` / `ADMIN_THEME_CSS_FILE`.
- Build: Tailwind CSS v4 compiles `src/styles/admin-theme.css` and `scripts/embed-css.mjs` embeds the result as a
  string module, so projects get no build step and nothing Node-only in the main entry.
