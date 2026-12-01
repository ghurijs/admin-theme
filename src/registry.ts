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
