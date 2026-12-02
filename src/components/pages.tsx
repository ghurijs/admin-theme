// Site pages: index, app index, login / logged out, password forms, message and error pages, delete
// confirmations, history and the autocomplete fragment.
import {
  type ActionConfirmationPageProps,
  type AppIndexPageProps,
  type AutocompleteResultsProps,
  CsrfInput,
  type DatabaseErrorPageProps,
  type DeleteConfirmationPageProps,
  type DeletedTree,
  type HistoryPageProps,
  type IndexPageProps,
  type LoggedOutPageProps,
  type LoginPageProps,
  type MessagePageProps,
  type PasswordChangeDonePageProps,
  type PasswordFormPageProps,
} from '@ghuri/admin'
import type { Child } from 'hono/jsx'
import { Dashboard, dashboardSetting, RecentList } from '../dashboard'
import { Icon } from '../icons'
import { themeSettings } from '../settings'
import { cap, displayName, initial, PageHeader } from './layout'

export function IndexPage({ ctx, recent }: IndexPageProps) {
  const { Page, AppList } = ctx.theme
  const greeting = `Welcome back, ${displayName(ctx)}`
  const dash = dashboardSetting(themeSettings().DASHBOARD)
  if (dash) {
    return (
      <Page ctx={ctx} title={ctx.indexTitle} heading={null} bodyClass="dashboard">
        <div class="ga-page">
          <Dashboard ctx={ctx} recent={recent} setting={dash} greeting={greeting} />
          {dash.showApps ? (
            <div id="content-main" class="mt-6">
              <AppList apps={ctx.availableApps} />
            </div>
          ) : null}
        </div>
      </Page>
    )
  }
  return (
    <Page ctx={ctx} title={ctx.indexTitle} heading={null} bodyClass="dashboard">
      <div class="ga-page">
        <PageHeader title={ctx.indexTitle} subtitle={greeting} />
        <div class="ga-index-grid">
          <div id="content-main">
            <AppList apps={ctx.availableApps} />
          </div>
          <aside id="content-related">
            <section class="ga-card" id="recent-actions-module" aria-labelledby="recent-actions-heading">
              <header class="ga-card-head">
                <h2 id="recent-actions-heading" class="ga-card-title">
                  Recent actions
                </h2>
                <span class="text-sm text-muted">My actions</span>
              </header>
              <RecentList recent={recent} />
            </section>
          </aside>
        </div>
      </div>
    </Page>
  )
}

export function AppIndexPage({ ctx, appLabel, appName, apps }: AppIndexPageProps) {
  const { Page, AppList } = ctx.theme
  return (
    <Page
      ctx={ctx}
      title={`${appName} administration`}
      heading={null}
      bodyClass={`app-${appLabel} dashboard`}
      breadcrumbs={[{ label: 'Home', url: ctx.urls.index }, { label: appName }]}
      navSidebar
    >
      <div class="ga-page max-w-4xl">
        <PageHeader title={appName} subtitle={`${appName} administration`} />
        <div id="content-main">
          <AppList apps={apps} currentApp={appLabel} />
        </div>
      </div>
    </Page>
  )
}

export function LoginPage(p: LoginPageProps) {
  const { Page, ErrorList } = p.ctx.theme
  return (
    <Page ctx={p.ctx} title="Log in" heading={null} bodyClass="login" hideUserTools>
      <div class="ga-page">
        <h1 class="ga-h2">Log in</h1>
        <p class="ga-subtitle mt-1">Use a staff account to continue.</p>
        <div class="mt-6 space-y-5">
          {p.errors.length ? <ErrorList errors={p.errors} nonfield /> : null}
          {p.authenticatedNotStaff ? (
            <div class="ga-alert ga-alert-warning" role="alert">
              <Icon name="triangle-exclamation-point" class="ga-alert-icon" />
              <p>
                You are authenticated as {p.authenticatedNotStaff}, but are not authorized to access this
                page. Would you like to login to a different account?
              </p>
            </div>
          ) : null}
          <form action={p.action} method="post" id="login-form" class="space-y-5">
            <CsrfInput token={p.ctx.csrfToken} />
            <div class="form-row">
              <label class="required ga-label mb-2 block" for="id_username">
                {p.usernameLabel}
              </label>
              <input
                type="text"
                name="username"
                autofocus
                autocapitalize="none"
                autocomplete="username"
                maxlength={150}
                required
                id="id_username"
                value={p.username}
                class="w-full"
                aria-invalid={p.errors.length ? 'true' : undefined}
              />
            </div>
            <div class="form-row">
              <label class="required ga-label mb-2 block" for="id_password">
                Password
              </label>
              <input
                type="password"
                name="password"
                autocomplete="current-password"
                required
                id="id_password"
                class="w-full"
                aria-invalid={p.errors.length ? 'true' : undefined}
              />
              <input type="hidden" name="next" value={p.next} />
            </div>
            {p.passwordResetUrl ? (
              <div class="password-reset-link text-sm">
                <a href={p.passwordResetUrl} class="ga-link">
                  Forgotten your password or username?
                </a>
              </div>
            ) : null}
            <button type="submit" class="ga-btn ga-btn-primary ga-btn-lg w-full">
              Log in
            </button>
          </form>
        </div>
      </div>
    </Page>
  )
}

export function LoggedOutPage({ ctx, loginUrl }: LoggedOutPageProps) {
  const { Page } = ctx.theme
  return (
    <Page ctx={ctx} title="Logged out" heading={null} hideUserTools>
      <div class="ga-page">
        <span class="ga-icon-tile" aria-hidden="true">
          <Icon name="log-out" class="size-5" />
        </span>
        <h1 class="ga-h2 mt-4">Logged out</h1>
        <p class="ga-subtitle mt-1">Thanks for spending some quality time with the web site today.</p>
        <a href={loginUrl} class="ga-btn ga-btn-primary ga-btn-lg mt-6 w-full">
          Log in again
        </a>
      </div>
    </Page>
  )
}

export function PasswordFormPage(p: PasswordFormPageProps) {
  const { Page, ErrorList } = p.ctx.theme
  const errorCount = p.nonFieldErrors.length + p.fields.reduce((n, f) => n + (f.errors.length ? 1 : 0), 0)
  return (
    <Page ctx={p.ctx} title={p.title} heading={null} breadcrumbs={p.breadcrumbs} bodyClass={p.bodyClass}>
      <div class="ga-page ga-form-page">
        {errorCount ? (
          <p class="errornote ga-alert ga-alert-error mb-6" role="alert">
            <Icon name="circle-exclamation-point" class="ga-alert-icon" />
            {errorCount === 1 ? 'Please correct the error below.' : 'Please correct the errors below.'}
          </p>
        ) : null}
        <PageHeader title={p.title} subtitle={p.intro} />
        <div id="content-main">
          <form method="post" action={p.action} novalidate data-ga-form>
            <CsrfInput token={p.ctx.csrfToken} />
            {p.nonFieldErrors.length ? (
              <div class="mb-6">
                <ErrorList errors={p.nonFieldErrors} nonfield />
              </div>
            ) : null}
            <fieldset class="ga-fieldset ga-card">
              <div class="ga-rows">
                {p.fields.map((f) => (
                  <div class={`form-row ga-row${f.errors.length ? ' errors' : ''}`}>
                    <div class="ga-field">
                      <div class="ga-label-cell">
                        <label for={`id_${f.name}`} class="ga-label required">
                          {f.label}
                        </label>
                      </div>
                      <div class="ga-field-control">
                        <div class="ga-widget ga-widget-password">
                          <input
                            type="password"
                            name={f.name}
                            autocomplete={f.autocomplete}
                            required
                            id={`id_${f.name}`}
                            aria-invalid={f.errors.length ? 'true' : undefined}
                            aria-describedby={f.help ? `id_${f.name}_helptext` : undefined}
                          />
                        </div>
                        <ErrorList errors={f.errors} />
                        {f.help ? (
                          <div class="help ga-help" id={`id_${f.name}_helptext`}>
                            {f.help}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
            <div class="submit-row ga-submit">
              <div class="ga-submit-inner">
                <span class="flex-1"></span>
                <button type="submit" class="default ga-btn ga-btn-primary ga-save">
                  {p.submitLabel}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </Page>
  )
}

export function MessagePage({ ctx, title, breadcrumbs, children }: MessagePageProps) {
  const { Page } = ctx.theme
  return (
    <Page ctx={ctx} title={title} heading={null} breadcrumbs={breadcrumbs}>
      <div class="ga-page max-w-2xl">
        <PageHeader title={title} />
        <div class="ga-card ga-card-pad ga-prose">{children}</div>
      </div>
    </Page>
  )
}

export function PasswordChangeDonePage({ ctx }: PasswordChangeDonePageProps) {
  const { MessagePage } = ctx.theme
  return (
    <MessagePage
      ctx={ctx}
      title="Password change successful"
      breadcrumbs={[{ label: 'Home', url: ctx.urls.index }, { label: 'Password change' }]}
    >
      <p class="flex items-center gap-2">
        <Icon name="circle-check" class="size-5 text-success-text" />
        Your password was changed.
      </p>
      <p>
        <a href={ctx.urls.index} class="ga-link">
          Back to the dashboard
        </a>
      </p>
    </MessagePage>
  )
}

export function DatabaseErrorPage({ ctx }: DatabaseErrorPageProps) {
  const { MessagePage } = ctx.theme
  return (
    <MessagePage ctx={ctx} title="Database error" breadcrumbs={[{ label: 'Home', url: ctx.urls.index }]}>
      <div class="ga-alert ga-alert-error" role="alert">
        <Icon name="circle-exclamation-point" class="ga-alert-icon" />
        <p>
          Something’s wrong with your database installation. Make sure the appropriate database tables have
          been created, and make sure the database is readable by the appropriate user.
        </p>
      </div>
    </MessagePage>
  )
}

/** The autocomplete endpoint's htmx fragment. */
export function AutocompleteResults({ results }: AutocompleteResultsProps) {
  return (
    <ul class="autocomplete-list">
      {results.length ? (
        results.map((r) => (
          <li>
            <a href="#" data-autocomplete-id={r.id}>
              {r.text}
            </a>
          </li>
        ))
      ) : (
        <li class="quiet">No results found</li>
      )}
    </ul>
  )
}

// ---- delete confirmation ----------------------------------------------------------------------------

function Tree({ items, nested = false }: { items: DeletedTree; nested?: boolean }) {
  return (
    <ul class={nested ? 'ga-tree ga-tree-nested' : 'ga-tree'}>
      {items.map((it) => (
        <li>
          <span class="ga-tree-label">{it.label}</span>
          {it.children.length ? <Tree items={it.children} nested /> : null}
        </li>
      ))}
    </ul>
  )
}

function SimpleList({ items }: { items: Child[] }) {
  return (
    <ul class="ga-tree">
      {items.map((x) => (
        <li>
          <span class="ga-tree-label">{x}</span>
        </li>
      ))}
    </ul>
  )
}

export function DeleteConfirmationPage(p: DeleteConfirmationPageProps) {
  const { Page } = p.ctx.theme
  const what = p.bulk ? `the selected ${p.objectName}` : `this ${p.objectName}`
  const heading = p.bulk ? `Delete the selected ${p.objectName}?` : `Delete “${p.objectRepr}”?`
  const blocked = p.permsLacking.length > 0 || p.protectedObjects.length > 0
  let alert: string
  let body: Child
  if (p.permsLacking.length) {
    alert = `Deleting ${what} would delete related objects your account doesn’t have permission to delete.`
    body = (
      <div class="ga-card-pad">
        <p class="ga-menu-label">Objects you can’t delete</p>
        <SimpleList items={p.permsLacking} />
      </div>
    )
  } else if (p.protectedObjects.length) {
    alert = `Deleting ${what} would require deleting the following protected related objects.`
    body = (
      <div class="ga-card-pad">
        <p class="ga-menu-label">Protected objects</p>
        <SimpleList items={p.protectedObjects} />
      </div>
    )
  } else {
    alert = p.bulk
      ? `Deleting the selected ${p.objectName} also deletes their related objects below.`
      : `Deleting ${what} also deletes the related objects below.`
    body = (
      <>
        <div class="ga-card-head">
          <h2 class="ga-card-title">Summary</h2>
          <ul class="flex flex-wrap justify-end gap-2">
            {p.modelCount.map(([name, count]) => (
              <li class="ga-badge">
                {name}: {count}
              </li>
            ))}
          </ul>
        </div>
        <div class="ga-card-pad">
          <h2 class="ga-menu-label">Objects</h2>
          <div id="deleted-objects">
            <Tree items={p.deletedObjects} />
          </div>
        </div>
      </>
    )
  }
  return (
    <Page
      ctx={p.ctx}
      title={p.title}
      heading={null}
      bodyClass={p.bodyClass}
      breadcrumbs={p.breadcrumbs}
      navSidebar
      currentModel={p.currentModel}
    >
      <div class="ga-page delete-confirmation max-w-4xl">
        <PageHeader
          title={heading}
          subtitle={blocked ? 'This object can’t be deleted.' : 'This cannot be undone.'}
        />
        <div class="ga-card ga-danger-card">
          <div
            class={`ga-alert ${blocked ? 'ga-alert-warning' : 'ga-alert-error'} ga-alert-flush`}
            role="alert"
          >
            <Icon
              name={blocked ? 'triangle-exclamation-point' : 'circle-exclamation-point'}
              class="ga-alert-icon"
            />
            <p>{alert}</p>
          </div>
          {body}
          <form method="post" action={p.action} class="ga-card-foot">
            <CsrfInput token={p.ctx.csrfToken} />
            {p.hidden.map(([k, v]) => (
              <input type="hidden" name={k} value={v} />
            ))}
            <input type="hidden" name="post" value="yes" />
            <a href={p.cancelUrl} class="button cancel-link ga-btn ga-btn-secondary">
              No, take me back
            </a>
            {blocked ? null : (
              <button type="submit" class="ga-btn ga-btn-solid-danger">
                Yes, I’m sure
              </button>
            )}
          </form>
        </div>
      </div>
    </Page>
  )
}

// ---- history ----------------------------------------------------------------------------------------

function splitHistory(message: string): {
  tone: 'success' | 'warning' | 'danger' | 'muted'
  label: string
  rest: string
} {
  const m = message.trim()
  if (/^added\.?$/i.test(m)) return { tone: 'success', label: 'Added', rest: '' }
  if (/^deleted\.?$/i.test(m)) return { tone: 'danger', label: 'Deleted', rest: '' }
  const changed = m.match(/^changed\s+(.*)$/i)
  if (changed) return { tone: 'warning', label: 'Changed', rest: cap1(changed[1]) }
  if (/^no fields changed\.?$/i.test(m)) return { tone: 'muted', label: 'Saved', rest: 'No fields changed.' }
  if (/^added /i.test(m)) return { tone: 'warning', label: 'Changed', rest: m }
  return { tone: 'muted', label: 'Action', rest: m }
}

function cap1(s: string): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s
}

export function HistoryPage({
  ctx,
  title,
  subtitle,
  breadcrumbs,
  bodyClass,
  entries,
  currentModel,
}: HistoryPageProps) {
  const { Page } = ctx.theme
  const sep = title.indexOf(': ')
  const heading = sep > 0 ? title.slice(0, sep) : title
  const object = subtitle || (sep > 0 ? title.slice(sep + 2) : '')
  return (
    <Page
      ctx={ctx}
      title={title}
      heading={null}
      breadcrumbs={breadcrumbs}
      bodyClass={bodyClass}
      navSidebar
      currentModel={currentModel}
    >
      <div class="ga-page">
        <PageHeader title={heading} subtitle={object} />
        <div id="content-main">
          <div id="change-history" class="ga-card">
            {entries.length ? (
              <>
                <div class="ga-table-scroll">
                  <table class="ga-table">
                    <thead>
                      <tr>
                        <th scope="col">Date / time</th>
                        <th scope="col">User</th>
                        <th scope="col">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((e) => {
                        const h = splitHistory(e.message)
                        return (
                          <tr>
                            <th scope="row" class="whitespace-nowrap font-normal text-fg">
                              <time datetime={e.isoTime}>{e.time}</time>
                            </th>
                            <td>
                              <span class="flex items-center gap-2.5 whitespace-nowrap text-fg">
                                <span class="ga-avatar ga-avatar-sm" aria-hidden="true">
                                  {initial(e.user)}
                                </span>
                                {e.user}
                              </span>
                            </td>
                            <td>
                              <span class="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span class={`ga-pill ga-pill-${h.tone}`}>{h.label}</span>
                                {h.rest ? <span class="text-fg-2">{h.rest}</span> : null}
                              </span>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <p class="ga-card-foot justify-start text-sm text-muted">
                  {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
                </p>
              </>
            ) : (
              <p class="ga-empty">
                This object doesn’t have a change history. It probably wasn’t added via this admin site.
              </p>
            )}
          </div>
        </div>
      </div>
    </Page>
  )
}

/** Confirmation of a row or detail action that asks first (shown when JavaScript did not confirm already). */
export function ActionConfirmationPage(p: ActionConfirmationPageProps) {
  const { Page } = p.ctx.theme
  return (
    <Page
      ctx={p.ctx}
      title={p.title}
      heading={null}
      bodyClass={p.bodyClass}
      breadcrumbs={p.breadcrumbs}
      navSidebar
      currentModel={p.currentModel}
    >
      <div class="ga-page action-confirmation max-w-3xl">
        <PageHeader title={`${p.action.description}?`} subtitle={`${cap(p.objectName)} “${p.objectRepr}”`} />
        <div class="ga-card">
          <div class="ga-alert ga-alert-warning ga-alert-flush" role="alert">
            <Icon name="triangle-exclamation-point" class="ga-alert-icon" />
            <p>{p.action.confirm}</p>
          </div>
          <form method="post" action={p.formAction} class="ga-card-foot">
            <CsrfInput token={p.ctx.csrfToken} />
            {p.hidden.map(([k, v]) => (
              <input type="hidden" name={k} value={v} />
            ))}
            <a href={p.cancelUrl} class="button cancel-link ga-btn ga-btn-secondary">
              No, take me back
            </a>
            <button type="submit" class="ga-btn ga-btn-primary">
              Yes, run it
            </button>
          </form>
        </div>
      </div>
    </Page>
  )
}
