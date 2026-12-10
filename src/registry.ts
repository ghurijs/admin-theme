// What the theme can learn about the admin behind a page. Pages get the rendering AdminSite as `ctx.site`, and
// widgets get the ModelAdmin (or inline admin) that built their form as `form.modelAdmin`, so admin options work
// on every site. The ADMIN_THEME setting's maps are the fallback.
import type { AdminContext } from '@ghuri/admin'
import { apps } from '@ghuri/core'

/**
 * The name of one of the theme's routes for an admin site: `base` for the default site (named `admin`), else
 * `<base>__<site name>`. Each `themeUrls(site)` registers its own names, so `reverse()` (which takes the first
 * route with a name) reaches the right site when several are mounted.
 */
export function siteUrlName(base: string, site: { name: string } | null | undefined): string {
  return !site || site.name === 'admin' ? base : `${base}__${site.name}`
}

/** The ModelAdmin registered for `model` on the site rendering the page, if any. */
export function modelAdminFor(ctx: Pick<AdminContext, 'site'>, model: unknown): any {
  const site = ctx.site
  if (!model || !site) return undefined
  try {
    return site.isRegistered(model as any) ? site.getModelAdmin(model as any) : undefined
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
 * Fields of `model` edited as Markdown: the `markdown` list of the admin that built the form (`form.modelAdmin`,
 * the ModelAdmin or the inline admin, on whichever site renders it), else
 * `ADMIN_THEME.MARKDOWN['app_label.model_name']`.
 */
export function markdownFields(
  form: { model?: unknown; modelAdmin?: unknown },
  settingsMap?: Record<string, string[]>,
): string[] {
  const fromAdmin = (form.modelAdmin as { markdown?: unknown } | null | undefined)?.markdown
  if (Array.isArray(fromAdmin)) return fromAdmin.map(String)
  const fromSettings = settingsMap?.[modelKey(form.model)]
  return Array.isArray(fromSettings) ? fromSettings.map(String) : []
}
