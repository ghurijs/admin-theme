// The theme's own views, for the project's URLconf.
import { type AdminSite, admin } from '@ghuri/admin'
import { include, path, type UrlEntry } from '@ghuri/core'
import { reportUrls } from './reports'
import { UPLOAD_URL_NAME, uploadImageView } from './uploads'

/**
 * Report pages (`reports/<slug>/`) and the Markdown editor's image upload (`uploads/image/`). Include it
 * before the admin's own urls, whose catch-all would otherwise answer first:
 *
 *     path('admin/', include(themeUrls())),
 *     path('admin/', admin.site.urls),
 */
export function themeUrls(site: AdminSite = admin.site): UrlEntry[] {
  return [
    path('reports/', include(reportUrls(site))),
    path(
      'uploads/image/',
      site.adminView((c) => uploadImageView(site, c)),
      { name: UPLOAD_URL_NAME },
    ),
  ]
}
