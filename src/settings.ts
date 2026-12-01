// The ADMIN_THEME setting: branding, environment badge, sidebar badges and the icon / tab maps for admins the
// theme cannot reach through a ModelAdmin class (see registry.ts).
import type { AdminContext } from '@ghuri/admin'
import { setting } from '@ghuri/core'

/** A sidebar count: a plain number, or a number with a tone (`attention` amber, `danger` red pill). */
export type SidebarBadge =
  | number
  | string
  | { count: number | string; tone?: 'muted' | 'attention' | 'danger' }

/** Environment badge colours (or any CSS colour). */
export type EnvironmentColor = 'red' | 'amber' | 'green' | 'blue' | 'gray' | (string & {})

/** One change-form tab: fieldsets by name or index, inlines by prefix, model name or verbose name. */
export interface TabSpec {
  label: string
  fieldsets?: Array<string | number>
  inlines?: string[]
}

/** `true`: a tab per named fieldset and per inline (unnamed fieldsets go into the first, "General"). */
export type TabsOption = TabSpec[] | true

export interface AdminThemeSettings {
  /** Name in the sidebar and on the login page (default: the site's `siteHeader`). */
  SITE_NAME?: string
  /** Logo in the tile: an image URL, a raw `<svg …>` string or a Lucide icon name (default: the name's initial). */
  SITE_LOGO?: string
  /** Accent colour: one CSS colour, or `{ light, dark, contrast }` (contrast = text on accent fills). */
  ACCENT?: string | { light: string; dark?: string; contrast?: string; darkContrast?: string }
  /** Environment badge in the top bar, e.g. `'Staging'` or `{ label: 'Production', color: 'red' }`. */
  ENVIRONMENT?: string | { label: string; color?: EnvironmentColor } | null
  /**
   * Sidebar count badges keyed by `app_label.model_name` (`'shop.order'`). May be async; called once per page.
   * Return `{ count, tone: 'attention' }` for an amber pill, `'danger'` for red; a plain number is grey.
   */
  SIDEBAR_BADGES?: (
    ctx: AdminContext,
  ) =>
    | Record<string, SidebarBadge | null | undefined>
    | Promise<Record<string, SidebarBadge | null | undefined>>
  /** Icons by `app_label` or `app_label.model_name`: a Lucide name from the theme's set or a raw `<svg>` string. */
  ICONS?: Record<string, string>
  /** Change-form tabs by `app_label.model_name`, for admins on sites other than `admin.site`. */
  TABS?: Record<string, TabsOption>
}

/** The `ADMIN_THEME` setting (empty when unset or outside a configured app). */
export function themeSettings(): AdminThemeSettings {
  try {
    return (setting('ADMIN_THEME', {}) ?? {}) as AdminThemeSettings
  } catch {
    return {}
  }
}

const TONES: Record<string, string> = {
  red: 'var(--ga-danger)',
  amber: 'var(--ga-warning)',
  green: 'var(--ga-success)',
  blue: 'var(--ga-info)',
  gray: 'var(--ga-muted)',
}

/** The environment badge to show, or null. */
export function environment(
  s: AdminThemeSettings,
): { label: string; tone: string | null; color: string } | null {
  const env = s.ENVIRONMENT
  if (!env) return null
  const { label, color = 'amber' } = typeof env === 'string' ? { label: env } : env
  if (!label) return null
  const tone = TONES[color] ? color : null
  return { label, tone, color: TONES[color] ?? color }
}

/** A `<style>` body that recolours the accent from `ACCENT`, or null. */
export function accentCss(s: AdminThemeSettings): string | null {
  const a = s.ACCENT
  if (!a) return null
  const {
    light,
    dark = light,
    contrast = '#ffffff',
    darkContrast = contrast,
  } = typeof a === 'string' ? { light: a } : a
  const safe = (v: string) => String(v).replace(/[;{}<>]/g, '')
  const L = safe(light)
  const D = safe(dark)
  return [
    ':root{',
    `--ga-accent:light-dark(${L},${D});`,
    `--ga-accent-contrast:light-dark(${safe(contrast)},${safe(darkContrast)});`,
    `--ga-accent-text:light-dark(color-mix(in oklab,${L} 82%,black),color-mix(in oklab,${D} 62%,white));`,
    `--ga-accent-soft:light-dark(color-mix(in oklab,${L} 12%,white),color-mix(in oklab,${D} 22%,#17181b));`,
    '}',
  ].join('')
}
