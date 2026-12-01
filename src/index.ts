// @ghuri/admin-theme — a Tailwind skin for @ghuri/admin. Workers-safe: the stylesheet is compiled when the
// package is built and shipped as a string; nothing here touches the file system or a CDN.
export { AdminThemeConfig } from './app'
export { ADMIN_THEME_CSS } from './generated/css'
export { ADMIN_THEME_CSS_FILE, adminTheme } from './theme'
