// Image uploads for the Markdown editor: one POST view that stores an image through the project's storage
// adapter and answers with its URL. Mounted by the project with `themeUrls()` and run behind the admin
// site's staff check and the CSRF middleware.
import type { AdminSite } from '@ghuri/admin'
import { reverse } from '@ghuri/core'
import type { Context } from 'hono'
import { siteUrlName } from './registry'
import { themeSettings } from './settings'

export interface MarkdownUploadSettings {
  /** Folder inside the storage (default `admin-uploads`). Files go to `<dir>/<year>/<month>/<random>.<ext>`. */
  dir?: string
  /** Largest file accepted, in bytes (default 5 MB). */
  maxSize?: number
  /** Alias in `STORAGES` to save to (default: the default storage). */
  storage?: string
}

/** Name of the upload view's URL on the default site; another site's is `uploadUrlName(site)`. */
export const UPLOAD_URL_NAME = 'admin_theme_upload_image'

/** The upload view's URL name for one admin site (see `siteUrlName`). */
export function uploadUrlName(site: { name: string }): string {
  return siteUrlName(UPLOAD_URL_NAME, site)
}
export const DEFAULT_UPLOAD_DIR = 'admin-uploads'
export const DEFAULT_UPLOAD_MAX_SIZE = 5 * 1024 * 1024
/** Formats accepted, by what the file's bytes say it is. SVG is left out: it can carry scripts. */
export const UPLOAD_FORMATS = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
} as const
const EXTENSIONS: Record<string, string> = { png: 'png', jpeg: 'jpg', gif: 'gif', webp: 'webp' }

/** The validated `ADMIN_THEME.MARKDOWN_UPLOADS`, or null when uploads are turned off. */
export function uploadSettings():
  | (Required<Omit<MarkdownUploadSettings, 'storage'>> & { storage?: string })
  | null {
  const raw = themeSettings().MARKDOWN_UPLOADS
  if (raw === false) return null
  const s = raw ?? {}
  const dir = String(s.dir ?? DEFAULT_UPLOAD_DIR).replace(/^\/+|\/+$/g, '')
  const maxSize = Number(s.maxSize)
  return {
    dir: dir || DEFAULT_UPLOAD_DIR,
    maxSize: Number.isFinite(maxSize) && maxSize > 0 ? maxSize : DEFAULT_UPLOAD_MAX_SIZE,
    storage: s.storage,
  }
}

/**
 * The upload view's URL on `site` (default: the default site), or null when uploads are off or `themeUrls(site)`
 * is not in the URLconf.
 */
export function uploadUrl(site?: { name: string } | null): string | null {
  if (!uploadSettings()) return null
  try {
    return reverse(siteUrlName(UPLOAD_URL_NAME, site))
  } catch {
    return null
  }
}

function fail(c: Context, status: 400 | 404 | 405 | 413 | 500, error: string): Response {
  return c.json({ error }, status)
}

function megabytes(bytes: number): string {
  const mb = bytes / (1024 * 1024)
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`
}

/** POST `file=<image>` → `{ url, name }`, or `{ error }` with a 4xx status. */
export async function uploadImageView(_site: AdminSite, c: Context): Promise<Response> {
  const settings = uploadSettings()
  if (!settings) return fail(c, 404, 'Image uploads are turned off.')
  if (c.req.method !== 'POST') return fail(c, 405, 'Send the image with POST.')
  const data = await c.req.formData().catch(() => null)
  const file = data?.get('file')
  if (!file || typeof file === 'string') return fail(c, 400, 'No file was sent.')
  if (file.size === 0) return fail(c, 400, 'The file is empty.')
  if (file.size > settings.maxSize) {
    return fail(c, 413, `The image is larger than ${megabytes(settings.maxSize)}.`)
  }
  let storageLib: typeof import('@ghuri/storage')
  try {
    storageLib = await import('@ghuri/storage')
  } catch {
    return fail(c, 500, 'Image uploads need @ghuri/storage.')
  }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const format = storageLib.detectImageFormat(bytes)
  if (!format || !(format in UPLOAD_FORMATS)) {
    return fail(c, 400, 'Only PNG, JPEG, GIF and WebP images can be uploaded.')
  }
  let storage: ReturnType<typeof storageLib.defaultStorage>
  try {
    storage = settings.storage ? storageLib.storages.get(settings.storage) : storageLib.defaultStorage()
  } catch {
    return fail(c, 500, 'No storage is configured for uploads.')
  }
  const now = new Date()
  const folder = `${settings.dir}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const random = crypto.randomUUID().replace(/-/g, '').slice(0, 16)
  // The name is ours and the type comes from the bytes: nothing of the client's file name or type is kept.
  const name = await storage.save(`${folder}/${random}.${EXTENSIONS[format]}`, bytes, {
    contentType: UPLOAD_FORMATS[format as keyof typeof UPLOAD_FORMATS],
  })
  return c.json({ url: storage.url(name), name })
}
