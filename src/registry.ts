// What the theme can learn about the admin behind a page. The theme API hands components an AdminContext
// (site name, apps, models) but not the AdminSite, so a ModelAdmin is reachable only through the default
// `admin.site`; admins on other sites fall back to the ADMIN_THEME setting's maps.
import { type AdminContext, site } from '@ghuri/admin'
import { apps } from '@ghuri/core'

/** The ModelAdmin for `model` when the page belongs to the default `admin.site`. */
export function modelAdminFor(ctx: Pick<AdminContext, 'siteName'>, model: unknown): any {
  if (!model || site.name !== ctx.siteName) return undefined
  try {
    return site.getModelAdmin(model)
  } catch {
    return undefined
  }
}

/** The installed AppConfig for an app label, if any. */
export function appConfigFor(appLabel: string): any {
  try {
    return apps.getAppConfig(appLabel)
  } catch {
    return undefined
  }
}

/** `app_label.model_name` of a model class. */
export function modelKey(model: unknown, fallbackApp = '', fallbackName = ''): string {
  const meta = (model as any)?._meta
  const app = meta?.appLabel ?? fallbackApp
  const name = meta?.modelName ?? fallbackName.toLowerCase()
  return `${app}.${name}`
}

/**
 * Fields of `model` edited as Markdown: the `markdown` list of its ModelAdmin on the default `admin.site`, else
 * `ADMIN_THEME.MARKDOWN['app_label.model_name']`. Widgets get no AdminContext, so the site cannot be checked here.
 */
export function markdownFields(model: unknown, settingsMap?: Record<string, string[]>): string[] {
  let fromAdmin: unknown
  try {
    fromAdmin = site.isRegistered(model) ? (site.getModelAdmin(model) as any)?.markdown : undefined
  } catch {
    fromAdmin = undefined
  }
  if (Array.isArray(fromAdmin)) return fromAdmin.map(String)
  const fromSettings = settingsMap?.[modelKey(model)]
  return Array.isArray(fromSettings) ? fromSettings.map(String) : []
}
