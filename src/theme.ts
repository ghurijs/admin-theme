// The theme object. A placeholder until the designed components land: it adds the compiled stylesheet as a
// static file and every component falls back to @ghuri/admin's default theme.
import { type AdminTheme, createTheme } from '@ghuri/admin'
import { ADMIN_THEME_CSS } from './generated/css'

/** Name of the theme's stylesheet, served at `<admin>/static/admin-theme.css`. */
export const ADMIN_THEME_CSS_FILE = 'admin-theme.css'

/**
 * The Tailwind admin theme. Currently a placeholder: it serves `admin-theme.css` (Tailwind's base layer and
 * the `--ga-*` tokens) and renders every page with the default components.
 */
export const adminTheme: AdminTheme = createTheme({
  name: 'tailwind',
  static: { [ADMIN_THEME_CSS_FILE]: ADMIN_THEME_CSS },
})
