// @ghuri/admin-theme — a modern Tailwind skin for @ghuri/admin. Workers-safe: the stylesheet is compiled when
// the package is built and shipped as a string; icons are inline SVG; nothing touches the file system or a CDN.
export { AdminThemeConfig } from './app'
export { ADMIN_THEME_CSS } from './generated/css'
export {
  APP_ICON_GUESSES,
  appIcon,
  FALLBACK_ICON,
  guessModelIcon,
  Icon,
  LUCIDE,
  MODEL_ICON_GUESSES,
  modelIcon,
} from './icons'
export {
  type AdminThemeSettings,
  type EnvironmentColor,
  type SidebarBadge,
  type TabSpec,
  type TabsOption,
  themeSettings,
} from './settings'
export { ADMIN_THEME_JS } from './static/js'
export { type ResolvedTab, resolveTabs, tabsOption } from './tabs'
export { ADMIN_THEME_CSS_FILE, ADMIN_THEME_JS_FILE, adminTheme } from './theme'
