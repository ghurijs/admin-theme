// The `admin_theme` app config: adding it to INSTALLED_APPS installs the theme on every AdminSite that has no
// theme of its own.
import { setAdminTheme } from '@ghuri/admin'
import { AppConfig, apps, ImproperlyConfigured } from '@ghuri/core'
import { adminTheme } from './theme'

/**
 * Add to INSTALLED_APPS (anywhere after `AdminConfig`) to use the Tailwind admin theme. A site with its own
 * theme (`site.theme = …`) keeps it.
 */
export class AdminThemeConfig extends AppConfig {
  name = '@ghuri/admin-theme'
  override label = 'admin_theme'
  override verboseName = 'Admin theme'

  override ready(): void {
    if (!apps.isInstalled('admin')) {
      throw new ImproperlyConfigured(
        "'@ghuri/admin-theme' requires '@ghuri/admin': add AdminConfig from '@ghuri/admin' to INSTALLED_APPS.",
      )
    }
    setAdminTheme(adminTheme)
  }
}
