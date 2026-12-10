// @ghuri/admin-theme — a modern Tailwind skin for @ghuri/admin. Workers-safe: the stylesheet is compiled when
// the package is built and shipped as a string; icons are inline SVG; nothing touches the file system or a CDN.
export { AdminThemeConfig } from './app'
export {
  type ListChart,
  type ListStat,
  type ListStatData,
  type ListSummaryQuery,
  type ListSummaryWidget,
  listCharts,
} from './components/changelist'
export { ListTabs, type ListTabsOption, listTabsOption } from './components/listtabs'
export {
  QUICK_VIEW_URL_NAME,
  type QuickViewOption,
  QuickViewPage,
  type QuickViewPageProps,
  quickView,
  quickViewOption,
  quickViewUrl,
  quickViewUrlName,
} from './components/quickview'
export { acceptHint, fileLimitsHint, humanSize } from './components/widgets'
export {
  type BoardSpec,
  Chart,
  type ChartData,
  type ChartKind,
  type ChartWidget,
  Dashboard,
  type DashboardFilter,
  type DashboardPeriod,
  type DashboardQuery,
  type DashboardSetting,
  type DashboardSpan,
  type DashboardWidget,
  DEFAULT_PERIODS,
  dashboardSetting,
  donutSlices,
  type FilterChoice,
  type LinksWidget,
  MAX_SERIES,
  type ProgressData,
  type ProgressItem,
  type ProgressWidget,
  type QuickLink,
  type RecentActionsWidget,
  resolvePeriod,
  type StatData,
  type StatWidget,
  type TableCell,
  type TableData,
  type TableWidget,
  type TrackerData,
  type TrackerItem,
  type TrackerStatus,
  type TrackerWidget,
  tableCsv,
} from './dashboard'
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
export { markdownFields, siteUrlName } from './registry'
export {
  canViewReport,
  REPORT_URL_NAME,
  type ReportPage,
  ReportPageView,
  reportPages,
  reportUrl,
  reportUrlName,
  reportUrls,
} from './reports'
export {
  type AdminThemeSettings,
  type EnvironmentColor,
  type SidebarBadge,
  type TabSpec,
  type TabsOption,
  themeSettings,
  timeSettings,
} from './settings'
export { ADMIN_THEME_JS } from './static/js'
export { ADMIN_THEME_LIB } from './static/lib'
export { type ResolvedTab, resolveTabs, tabsOption } from './tabs'
export { ADMIN_THEME_BOOT_FILE, ADMIN_THEME_CSS_FILE, ADMIN_THEME_JS_FILE, adminTheme } from './theme'
export {
  DEFAULT_UPLOAD_DIR,
  DEFAULT_UPLOAD_MAX_SIZE,
  type MarkdownUploadSettings,
  UPLOAD_FORMATS,
  UPLOAD_URL_NAME,
  uploadImageView,
  uploadSettings,
  uploadUrl,
  uploadUrlName,
} from './uploads'
export { themeUrls } from './urls'
