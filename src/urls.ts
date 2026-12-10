// The theme's own views, for the project's URLconf.
import { type AdminSite, admin } from '@ghuri/admin'
import { include, path, type UrlEntry } from '@ghuri/core'
import { quickView, quickViewUrlName } from './components/quickview'
import { reportUrls } from './reports'
import { uploadImageView, uploadUrlName } from './uploads'

/**
 * Report pages (`reports/<slug>/`), the Markdown editor's image upload (`uploads/image/`) and quick views
 * (`quick-view/<app>/<model>/<id>/`). Include it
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
      { name: uploadUrlName(site) },
    ),
    path(
      'quick-view/<str:app_label>/<str:model_name>/<str:object_id>/',
      site.adminView((c) => quickView(site, c)),
      { name: quickViewUrlName(site) },
    ),
  ]
}
