import { AdminConfig, admin } from '@ghuri/admin'
import {
  AuthConfig,
  AuthenticationMiddleware,
  ContentTypesConfig,
  createPermissions,
  PBKDF2PasswordHasher,
  SessionMiddleware,
  SessionsConfig,
  User,
} from '@ghuri/auth'
import { apps, CsrfMiddleware, createApp, defineSettings, type Env, include, path } from '@ghuri/core'
import { createTestClient } from '@ghuri/core/testing'
import { createTablesForModels, setupTestDatabase } from '@ghuri/orm/testing'
import { memoryStorage } from '@ghuri/storage'
import { type AdminThemeSettings, themeUrls } from '../src/index'
import { staffSite } from './app/admin'
import { BlogConfig } from './app/app'
import { ShopConfig } from './app/shop'

export const BASE_APPS = [ContentTypesConfig, AuthConfig, SessionsConfig, AdminConfig]
export const APPS = [...BASE_APPS, BlogConfig, ShopConfig]

/** In-memory media storage for file fields. */
export const media = memoryStorage()

/** The ADMIN_THEME setting; tests mutate it (the setting returns this very object). */
export const themeSetting: AdminThemeSettings = {}

export function resetThemeSetting() {
  for (const k of Object.keys(themeSetting)) delete (themeSetting as any)[k]
}

/** createApp + setup + an SQLite test database + client, with the given INSTALLED_APPS. */
export async function setupSite(installedApps: unknown[]) {
  const env: Env = {}
  const settings = defineSettings(() => ({
    SECRET_KEY: 'admin-theme-test-secret',
    INSTALLED_APPS: installedApps as any,
    MIDDLEWARE: [SessionMiddleware, CsrfMiddleware, AuthenticationMiddleware],
    // The theme's views come first: the admin's catch-all would otherwise answer for them.
    ROOT_URLCONF: [
      path('admin/', include(themeUrls())),
      path('admin/', admin.site.urls),
      path('staff/', include(themeUrls(staffSite))),
      path('staff/', staffSite.urls),
    ],
    PASSWORD_HASHERS: [new PBKDF2PasswordHasher({ iterations: 1000 })],
    ADMIN_THEME: themeSetting,
    STORAGES: { default: media },
    MEDIA_URL: '/media/',
  }))
  const app = createApp(settings)
  await app.setup(env)
  const db = await setupTestDatabase({ using: 'sqlite', createTables: false })
  await createTablesForModels(db.connection, apps.getModels() as any)
  if (apps.isInstalled('auth')) await createPermissions()
  const client = createTestClient(app, { env })
  return {
    app,
    db,
    client,
    async superuser() {
      const u = await User.objects.createSuperuser('admin', 'admin@example.com', 'secret-pass-123')
      await client.forceLogin(u)
      return u
    },
    async text(url: string) {
      const res = await client.get(url)
      return { status: res.status, body: await res.text() }
    },
  }
}
