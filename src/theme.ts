// The theme object: this package's components over @ghuri/admin's default theme.
import { type AdminTheme, createTheme } from '@ghuri/admin'
import { ChangeFormPage, Fieldset, InlineFormset, SubmitRow } from './components/changeform'
import { ChangeListPage } from './components/changelist'
import {
  AppList,
  BOOT_FILE,
  Breadcrumbs,
  CSS_FILE,
  JS_FILE,
  MessageList,
  Page,
  THEME_BOOT,
} from './components/layout'
import {
  ActionConfirmationPage,
  AppIndexPage,
  AutocompleteResults,
  DatabaseErrorPage,
  DeleteConfirmationPage,
  HistoryPage,
  IndexPage,
  LoggedOutPage,
  LoginPage,
  MessagePage,
  PasswordChangeDonePage,
  PasswordFormPage,
} from './components/pages'
import { ErrorList, RelatedFieldWidgetWrapper, Widget } from './components/widgets'
import { ADMIN_THEME_CSS } from './generated/css'
import { ADMIN_THEME_JS } from './static/js'

/** Name of the theme's stylesheet, served at `<admin>/static/admin-theme.css`. */
export const ADMIN_THEME_CSS_FILE = CSS_FILE
/** Name of the theme's script, served at `<admin>/static/admin-theme.js`. */
export const ADMIN_THEME_JS_FILE = JS_FILE
/** Name of the light / dark boot script, served at `<admin>/static/admin-theme-boot.js` and loaded before paint. */
export const ADMIN_THEME_BOOT_FILE = BOOT_FILE

/**
 * The Tailwind admin theme. Every page component is replaced except `DeleteSelectedConfirmationPage`, which
 * the default theme already renders through this theme's `DeleteConfirmationPage`. `admin.js` is kept from the
 * default theme (actions, inlines, prepopulated fields, autocomplete, searchable selects); `admin-theme.js`
 * adds the shell. `admin.css` is still served but not linked.
 */
export const adminTheme: AdminTheme = createTheme({
  name: 'tailwind',
  Page,
  Breadcrumbs,
  MessageList,
  AppList,
  IndexPage,
  AppIndexPage,
  LoginPage,
  LoggedOutPage,
  PasswordFormPage,
  PasswordChangeDonePage,
  MessagePage,
  DatabaseErrorPage,
  AutocompleteResults,
  ChangeListPage,
  ChangeFormPage,
  DeleteConfirmationPage,
  HistoryPage,
  ActionConfirmationPage,
  Fieldset,
  InlineFormset,
  SubmitRow,
  Widget,
  ErrorList,
  RelatedFieldWidgetWrapper,
  static: {
    [CSS_FILE]: ADMIN_THEME_CSS,
    [JS_FILE]: ADMIN_THEME_JS,
    [BOOT_FILE]: THEME_BOOT,
  },
})
