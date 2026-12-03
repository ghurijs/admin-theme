// Icon rendering and resolution. Model icons: `icon` on the ModelAdmin class → ADMIN_THEME.ICONS['app.model']
// → a guess from the model name → a neutral fallback. App icons: `icon` on the AppConfig →
// ADMIN_THEME.ICONS['app'] → a guess from the label / name → a folder.
import type { AdminContext } from '@ghuri/admin'
import { raw } from 'hono/html'
import { appConfigFor, modelAdminFor } from '../registry'
import { themeSettings } from '../settings'
import { LUCIDE } from './lucide'

export { LUCIDE }

/** Icon used when nothing better is known (keeps the column aligned). */
export const FALLBACK_ICON = 'circle-dashed'

/** An inline SVG icon: a Lucide name from the theme's set, or a raw `<svg …>` string. */
export function Icon({ name, class: cls = 'size-4' }: { name: string | null | undefined; class?: string }) {
  if (!name) return null
  const trimmed = name.trim()
  if (trimmed.startsWith('<svg')) {
    return raw(trimmed.replace(/^<svg\b/, `<svg class="${cls} ga-icon" aria-hidden="true" focusable="false"`))
  }
  const body = LUCIDE[trimmed] ?? LUCIDE[FALLBACK_ICON]
  return raw(
    `<svg class="${cls} ga-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`,
  )
}

/** Guesses by singular model name (or app label), matched case-insensitively. */
export const MODEL_ICON_GUESSES: Record<string, string> = {
  user: 'users',
  group: 'shield',
  permission: 'shield-check',
  contenttype: 'database',
  logentry: 'rotate-ccw-clock',
  session: 'key',
  token: 'key',
  apikey: 'key',
  post: 'file-text',
  article: 'file-text',
  page: 'file-text',
  document: 'file-text',
  comment: 'message-square',
  review: 'message-square',
  message: 'mail',
  email: 'mail',
  tag: 'tag',
  label: 'tag',
  category: 'folder',
  order: 'receipt',
  invoice: 'receipt-text',
  product: 'package',
  item: 'package',
  brand: 'award',
  collection: 'layers',
  offer: 'percent',
  discount: 'percent',
  coupon: 'ticket',
  customer: 'user-round',
  author: 'users',
  driver: 'users',
  member: 'users',
  profile: 'id-card',
  contact: 'contact',
  delivery: 'truck',
  shipment: 'truck',
  payment: 'credit-card',
  subscription: 'badge-check',
  plan: 'list-checks',
  price: 'banknote',
  transaction: 'coins',
  wallet: 'wallet',
  image: 'image',
  photo: 'image',
  media: 'image',
  file: 'paperclip',
  attachment: 'paperclip',
  setting: 'settings',
  notification: 'bell',
  site: 'globe',
  organization: 'building',
  company: 'building',
  tenant: 'building',
  address: 'map-pin',
  location: 'map-pin',
  event: 'calendar-days',
  booking: 'calendar-days',
  task: 'list-checks',
  job: 'list-checks',
  agent: 'bot',
  conversation: 'bot',
  webhook: 'webhook',
  store: 'store',
  warehouse: 'warehouse',
  course: 'graduation-cap',
  book: 'book-open',
  project: 'briefcase',
  vector: 'database',
}

export const APP_ICON_GUESSES: Record<string, string> = {
  auth: 'key-round',
  authentication: 'key-round',
  accounts: 'users',
  users: 'users',
  admin: 'settings',
  blog: 'newspaper',
  news: 'newspaper',
  shop: 'shopping-bag',
  store: 'store',
  ecommerce: 'shopping-cart',
  orders: 'receipt',
  billing: 'credit-card',
  payments: 'credit-card',
  tasks: 'list-checks',
  agents: 'bot',
  tenants: 'building',
  oauth: 'key',
  oauth_provider: 'key',
  socialaccount: 'users-round',
  socialauth: 'users-round',
  storage: 'database',
  vectors: 'database',
  mail: 'mail',
  sites: 'globe',
}

function singular(word: string): string {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (w.endsWith('ies')) return `${w.slice(0, -3)}y`
  if (/(ss|us)$/.test(w)) return w
  if (/(ches|shes|xes|ses)$/.test(w)) return w.slice(0, -2)
  if (w.endsWith('s')) return w.slice(0, -1)
  return w
}

/** Guess an icon from a model's object name ("BlogPost" → post) or verbose name. */
export function guessModelIcon(...names: Array<string | undefined>): string | null {
  for (const n of names) {
    if (!n) continue
    const s = singular(n)
    if (MODEL_ICON_GUESSES[s]) return MODEL_ICON_GUESSES[s]
    // last CamelCase / snake word: "BlogPost" → post, "order_item" → item
    const words = n
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .split(/[\s_-]+/)
      .filter(Boolean)
    const last = words.length > 1 ? singular(words[words.length - 1]) : ''
    if (last && MODEL_ICON_GUESSES[last]) return MODEL_ICON_GUESSES[last]
  }
  return null
}

/** The icon for a model in the sidebar. */
export function modelIcon(
  ctx: Pick<AdminContext, 'site'>,
  model: unknown,
  appLabel: string,
  objectName: string,
  verboseName?: string,
): string {
  const fromAdmin = modelAdminFor(ctx, model)?.icon
  if (typeof fromAdmin === 'string' && fromAdmin) return fromAdmin
  const key = `${appLabel}.${objectName.toLowerCase()}`
  const fromSettings = themeSettings().ICONS?.[key]
  if (fromSettings) return fromSettings
  return guessModelIcon(objectName, verboseName) ?? FALLBACK_ICON
}

/** The icon for an app header. */
export function appIcon(appLabel: string, appName?: string): string {
  const fromConfig = appConfigFor(appLabel)?.icon
  if (typeof fromConfig === 'string' && fromConfig) return fromConfig
  const fromSettings = themeSettings().ICONS?.[appLabel]
  if (fromSettings) return fromSettings
  const guess = APP_ICON_GUESSES[appLabel.toLowerCase()] ?? APP_ICON_GUESSES[(appName ?? '').toLowerCase()]
  return guess ?? 'folder'
}
