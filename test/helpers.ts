import { AdminConfig, admin } from '@ghuri/admin'
import {
  AuthConfig,
  AuthenticationMiddleware,
  ContentTypesConfig,
  PBKDF2PasswordHasher,
  SessionMiddleware,
  SessionsConfig,
  User,
} from '@ghuri/auth'
import { apps, CsrfMiddleware, createApp, defineSettings, type Env, path } from '@ghuri/core'
import { createTestClient } from '@ghuri/core/testing'
import { createTablesForModels, setupTestDatabase } from '@ghuri/orm/testing'

/** createApp + setup + an SQLite test database + client, with the given INSTALLED_APPS. */
export async function setupSite(installedApps: unknown[]) {
  const env: Env = {}
  const settings = defineSettings(() => ({
    SECRET_KEY: 'admin-theme-test-secret',
    INSTALLED_APPS: installedApps as any,
    MIDDLEWARE: [SessionMiddleware, CsrfMiddleware, AuthenticationMiddleware],
    ROOT_URLCONF: [path('admin/', admin.site.urls)],
    PASSWORD_HASHERS: [new PBKDF2PasswordHasher({ iterations: 1000 })],
  }))
  const app = createApp(settings)
  await app.setup(env)
  const db = await setupTestDatabase({ using: 'sqlite', createTables: false })
  await createTablesForModels(db.connection, apps.getModels() as any)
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
  }
}

export const BASE_APPS = [ContentTypesConfig, AuthConfig, SessionsConfig, AdminConfig]
