# @ghuri/admin-theme

A Tailwind skin for the [Ghuri](https://github.com/ghurijs/ghuri) admin (`@ghuri/admin`), in the spirit of
django-unfold. `@ghuri/admin` keeps its Django look as the default; this package is opt-in.

> **Status: alpha placeholder.** The package, its build and its app config are in place; the screens are
> being designed. Until the components land, the theme serves its stylesheet and renders every page with
> the default components.

## Quick start

```bash
npm install @ghuri/admin-theme
```

```ts
// settings.ts
import { AdminConfig } from '@ghuri/admin'
import { AdminThemeConfig } from '@ghuri/admin-theme'

export default defineSettings((env) => ({
  INSTALLED_APPS: [
    ContentTypesConfig,
    AuthConfig,
    SessionsConfig,
    AdminConfig,
    AdminThemeConfig, // installs the theme on every AdminSite without a theme of its own
    // …
  ],
}))
```

Or for one site only:

```ts
import { adminTheme } from '@ghuri/admin-theme'

mySite.theme = adminTheme
```

## No build step for projects

The stylesheet is written with Tailwind CSS v4 and compiled when **this package** is built: Tailwind scans the
theme's own sources and the result is embedded as a string (`ADMIN_THEME_CSS`), served by the admin at
`<admin>/static/admin-theme.css`. Projects need no Tailwind, no CDN and no file-system access at runtime, so
the theme runs on Cloudflare Workers as well as Node.

## Branding

The theme's colours and radius are CSS variables. Override them from a stylesheet listed in the
`ADMIN_ASSETS.css` setting:

```css
:root {
  --ga-accent: #0f766e;
  --ga-radius: 0.25rem;
}
```

## API

- `AdminThemeConfig` — app config; `ready()` calls `setAdminTheme(adminTheme)`. Requires `AdminConfig`.
- `adminTheme` — the `AdminTheme` object (built with `createTheme`), for `site.theme = adminTheme` or as a
  `base` for `createTheme(overrides, adminTheme)`.
- `ADMIN_THEME_CSS`, `ADMIN_THEME_CSS_FILE` — the compiled stylesheet and its static file name.

## Development

```bash
npm run build      # Tailwind → src/generated/css.ts (git-ignored), then tsup
npm test           # vitest (pretest compiles the CSS)
npm run typecheck  # tsc (pretypecheck compiles the CSS)
npm run lint
```

## License

MIT
