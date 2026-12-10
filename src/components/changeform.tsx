// The add / change form: fieldsets as cards (label column from md up, labels above on small screens), tabular
// and stacked inlines, optional tabs, and the sticky save bar. Inline formsets keep admin.js's hooks:
// .js-inline-admin-formset[data-prefix], [data-inline-rows], template.empty-form-template, .add-row,
// .inline-deletelink and the management form's ids.
import {
  type AdminContext,
  type AdminFieldView,
  type ChangeFormPageProps,
  CsrfInput,
  type FieldLineView,
  type FieldsetProps,
  FieldWidget,
  fieldId,
  type InlineFormsetProps,
  type InlineFormView,
  type InlineView,
  type ObjectAction,
  type SubmitRowProps,
} from '@ghuri/admin'
import { Icon } from '../icons'
import { modelAdminFor } from '../registry'
import { fieldsetHasErrors, resolveTabs, tabsOption } from '../tabs'
import { ActionIcon } from './changelist'
import { cap, PageHeader } from './layout'

type EditableField = Extract<AdminFieldView, { kind: 'field' }>

function Label({ f, block = false }: { f: EditableField; block?: boolean }) {
  const isCheckbox = f.field.widget === 'checkbox'
  const usesId = !['radio', 'checkbox-multiple'].includes(f.field.widget)
  const cls = [
    'ga-label',
    f.required ? 'required' : '',
    isCheckbox ? 'vCheckboxLabel' : '',
    block ? 'block' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <label for={usesId ? fieldId(f.form, f.field.name) : undefined} class={cls}>
      {f.label}
    </label>
  )
}

/** aria wiring to the help text and errors, plus `role="switch"` for boolean toggles. */
function controlAttrs(f: EditableField, toggle: boolean): Record<string, unknown> {
  const id = fieldId(f.form, f.field.name)
  const ids = [f.helpText ? `${id}_helptext` : '', f.errors.length ? `${id}_errors` : ''].filter(Boolean)
  return {
    ...f.extraAttrs,
    ...(toggle ? { role: 'switch' } : {}),
    ...(ids.length ? { 'aria-describedby': ids.join(' ') } : {}),
    ...(f.errors.length ? { 'aria-invalid': 'true' } : {}),
  }
}

function Help({ id, text, inline = false }: { id?: string; text?: string; inline?: boolean }) {
  if (!text) return null
  return (
    <p class={inline ? 'help ga-help-inline' : 'help ga-help'} id={id}>
      {text}
    </p>
  )
}

function FieldErrors({ ctx, f }: { ctx: AdminContext; f: EditableField }) {
  if (!f.errors.length) return null
  const { ErrorList } = ctx.theme
  return (
    <div id={`${fieldId(f.form, f.field.name)}_errors`}>
      <ErrorList errors={f.errors} />
    </div>
  )
}

function Control({ ctx, f }: { ctx: AdminContext; f: EditableField }) {
  const id = fieldId(f.form, f.field.name)
  const toggle = f.field.widget === 'checkbox'
  if (toggle) {
    return (
      <div class="ga-field-control">
        <div class="checkbox-row ga-toggle-row">
          <FieldWidget theme={ctx.theme} form={f.form} field={f.field} extraAttrs={controlAttrs(f, true)} />
          <Help id={`${id}_helptext`} text={f.helpText} inline />
        </div>
        <FieldErrors ctx={ctx} f={f} />
      </div>
    )
  }
  return (
    <div class="ga-field-control">
      <FieldWidget theme={ctx.theme} form={f.form} field={f.field} extraAttrs={controlAttrs(f, false)} />
      <FieldErrors ctx={ctx} f={f} />
      <Help id={`${id}_helptext`} text={f.helpText} />
    </div>
  )
}

/** A field with a line of its own: label column + control column from md up. */
function SingleField({ ctx, f }: { ctx: AdminContext; f: AdminFieldView }) {
  if (f.kind === 'readonly') {
    return (
      <div class="ga-field">
        <span class="ga-label">{f.label}</span>
        <div class="min-w-0">
          <div class="readonly ga-readonly">{f.content}</div>
          <Help text={f.helpText} />
        </div>
      </div>
    )
  }
  return (
    <div class={`ga-field${f.field.widget === 'checkbox' ? ' ga-field-toggle' : ''}`}>
      <div class="ga-label-cell">
        <Label f={f} />
      </div>
      <Control ctx={ctx} f={f} />
    </div>
  )
}

/** A field sharing its line with others: label above the control. */
function BoxField({ ctx, f }: { ctx: AdminContext; f: AdminFieldView }) {
  if (f.kind === 'readonly') {
    return (
      <div class={`fieldBox field-${f.name} ga-box`}>
        <span class="ga-label block">{f.label}</span>
        <div class="readonly ga-readonly">{f.content}</div>
        <Help text={f.helpText} />
      </div>
    )
  }
  const cls = `fieldBox field-${f.name}${f.errors.length ? ' errors' : ''}${f.field.isHidden ? ' hidden' : ''} ga-box`
  return (
    <div class={cls}>
      {f.field.isHidden ? null : <Label f={f} block />}
      <Control ctx={ctx} f={f} />
    </div>
  )
}

function FieldLine({ ctx, line }: { ctx: AdminContext; line: FieldLineView }) {
  const single = line.fields.length === 1
  const hasErrors = line.fields.some((f) => f.kind === 'field' && f.errors.length)
  const visible = line.fields.some((f) => f.kind === 'readonly' || !f.field.isHidden)
  const cls = [
    'form-row ga-row',
    hasErrors ? 'errors' : '',
    visible ? '' : 'hidden',
    ...line.fields.map((f) => `field-${f.name}`),
  ]
    .filter(Boolean)
    .join(' ')
  return (
    <div class={cls}>
      {single ? (
        <SingleField ctx={ctx} f={line.fields[0]} />
      ) : (
        <div class={`form-multiline ga-multi ga-multi-${Math.min(line.fields.length, 3)}`}>
          {line.fields.map((f) => (
            <BoxField ctx={ctx} f={f} />
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * One fieldset as a card. A named fieldset is a disclosure (open, or closed by default with the `collapse`
 * class unless it holds errors); an unnamed one is a plain card.
 */
export function Fieldset({ ctx, fs, headingLevel = 2, id }: FieldsetProps) {
  const H = `h${headingLevel}` as any
  const collapse = fs.classes.includes('collapse')
  const cls = ['ga-fieldset ga-card', ...fs.classes.filter((c) => c !== 'collapse')].join(' ')
  const rows = (
    <div class="ga-rows">
      {fs.lines.map((line) => (
        <FieldLine ctx={ctx} line={line} />
      ))}
    </div>
  )
  const description = fs.description ? <p class="description ga-card-desc">{fs.description}</p> : null
  if (fs.name) {
    const open = !collapse || fieldsetHasErrors(fs)
    return (
      <fieldset class={cls} id={id}>
        <details class="ga-disclosure" open={open || undefined}>
          <summary class="ga-card-head ga-fieldset-head">
            <span class="min-w-0">
              <H class="fieldset-heading ga-card-title">{fs.name}</H>
              {description}
            </span>
            <Icon name="chevron-down" class="ga-disclosure-chevron" />
          </summary>
          {rows}
        </details>
      </fieldset>
    )
  }
  return (
    <fieldset class={cls} id={id}>
      {description ? <div class="ga-card-head ga-fieldset-head">{description}</div> : null}
      {rows}
    </fieldset>
  )
}

// ---- inlines ----------------------------------------------------------------------------------------

function ManagementForm({ values }: { values: Record<string, string> }) {
  return (
    <>
      {Object.entries(values).map(([k, v]) => (
        <input type="hidden" name={k} value={v} id={`id_${k}`} />
      ))}
    </>
  )
}

function existingCount(inline: InlineView): number {
  return inline.forms.filter((f) => f.pkValue !== null).length
}

function InlineHeader({ inline }: { inline: InlineView }) {
  return (
    <div class="ga-card-head">
      <div class="flex min-w-0 items-center gap-2">
        <h2 id={`${inline.prefix}-heading`} class="inline-heading ga-card-title">
          {cap(inline.verboseNamePlural)}
        </h2>
        <span class="ga-count">{existingCount(inline)}</span>
      </div>
      {inline.emptyForm && inline.canAdd ? (
        <div class="add-row hidden">
          <a href="#" role="button" class="ga-link ga-add-link">
            <Icon name="plus" class="size-4" />
            Add another {inline.verboseName}
          </a>
        </div>
      ) : null}
      {inline.description ? <p class="description ga-card-desc w-full">{inline.description}</p> : null}
    </div>
  )
}

function RemoveLink() {
  return (
    <a href="#" class="inline-deletelink hidden ga-remove" title="Remove">
      Remove
    </a>
  )
}

function DeleteCell({ inline, f }: { inline: InlineView; f: InlineFormView }) {
  if (!inline.canDelete) return null
  if (f.isEmptyForm || !f.pkValue) {
    return (
      <td class="delete ga-td-delete">
        <RemoveLink />
      </td>
    )
  }
  if (!f.canDelete) return <td class="delete ga-td-delete"></td>
  const name = `${f.form.prefix}-DELETE`
  return (
    <td class="delete ga-td-delete">
      <input
        type="checkbox"
        name={name}
        id={`id_${name}`}
        checked={f.deleteChecked}
        aria-label={`Delete ${f.originalLabel ?? 'row'}`}
      />
    </td>
  )
}

function TabularRow({ ctx, inline, f }: { ctx: AdminContext; inline: InlineView; f: InlineFormView }) {
  const { ErrorList } = ctx.theme
  const nonField = f.form.nonFieldErrors()
  const hasErrors = f.cells.some((c) => c.kind === 'field' && c.errors.length)
  const hasOriginal = !!(f.originalLabel || f.changeUrl)
  return (
    <>
      {nonField.length ? (
        <tr class="row-form-errors">
          <td colspan={inline.columns.length + 2} class="ga-td">
            <ErrorList errors={nonField} nonfield />
          </td>
        </tr>
      ) : null}
      <tr
        class={`form-row${f.pkValue ? ' has_original' : ''}${f.isEmptyForm ? ' empty-form' : ''}${hasErrors ? ' errors' : ''}`}
        id={`${inline.prefix}-${f.index}`}
      >
        <td class={`original${hasOriginal ? ' ga-td' : ' ga-td-original-empty'}`}>
          {hasOriginal ? (
            <p class="ga-original">
              {f.originalLabel}
              {f.changeUrl ? (
                <>
                  {' '}
                  <a href={f.changeUrl} class="inlinechangelink ga-link">
                    Change
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
          {f.pkValue !== null ? (
            <input
              type="hidden"
              name={`${f.form.prefix}-${f.pkName}`}
              value={f.pkValue}
              id={`id_${f.form.prefix}-${f.pkName}`}
            />
          ) : null}
        </td>
        {f.cells.map((cell) =>
          cell.kind === 'readonly' ? (
            <td class={`field-${cell.name} ga-td`}>
              <p class="ga-readonly">{cell.content}</p>
            </td>
          ) : (
            <td
              class={`field-${cell.name}${cell.field.isHidden ? ' hidden' : ''}${cell.errors.length ? ' errors' : ''} ga-td`}
            >
              <FieldWidget
                theme={ctx.theme}
                form={cell.form}
                field={cell.field}
                extraAttrs={{
                  ...cell.extraAttrs,
                  'aria-label': cell.label,
                  placeholder: cell.field.widget === 'checkbox' ? undefined : cell.label,
                  ...(cell.errors.length ? { 'aria-invalid': 'true' } : {}),
                }}
              />
              <ErrorList errors={cell.errors} />
            </td>
          ),
        )}
        <DeleteCell inline={inline} f={f} />
      </tr>
    </>
  )
}

function TabularInline({ ctx, inline }: InlineFormsetProps) {
  const { ErrorList } = ctx.theme
  return (
    <div
      class={`js-inline-admin-formset inline-group${inline.classes.length ? ` ${inline.classes.join(' ')}` : ''}`}
      id={`${inline.prefix}-group`}
      data-inline-type="tabular"
      data-prefix={inline.prefix}
    >
      <section
        class="tabular ga-tabular inline-related last-related ga-card"
        aria-labelledby={`${inline.prefix}-heading`}
      >
        <ManagementForm values={inline.management} />
        <InlineHeader inline={inline} />
        {inline.nonFormErrors.length ? (
          <div class="ga-card-pad">
            <ErrorList errors={inline.nonFormErrors} nonfield />
          </div>
        ) : null}
        <div class="ga-table-scroll">
          <table class="ga-table ga-inline-table">
            <thead>
              <tr>
                <th class="original ga-th-original">
                  <span class="sr-only">Object</span>
                </th>
                {inline.columns.map((col) => (
                  <th
                    class={`column-${col.label}${col.required ? ' required' : ''}${col.hidden ? ' hidden' : ''}`}
                  >
                    {col.label}
                    {col.helpText ? (
                      <span class="help help-tooltip ml-1 inline-flex align-middle" title={col.helpText}>
                        <Icon name="info" class="size-3.5" />
                        <span class="sr-only">{col.helpText}</span>
                      </span>
                    ) : null}
                  </th>
                ))}
                {inline.canDelete ? <th class="ga-th-delete">Delete</th> : null}
              </tr>
            </thead>
            <tbody data-inline-rows>
              {inline.forms.map((f) => (
                <TabularRow ctx={ctx} inline={inline} f={f} />
              ))}
            </tbody>
          </table>
        </div>
        {inline.emptyForm && inline.canAdd ? (
          <template class="empty-form-template">
            <TabularRow ctx={ctx} inline={inline} f={inline.emptyForm} />
          </template>
        ) : null}
      </section>
    </div>
  )
}

function StackedForm({ ctx, inline, f }: { ctx: AdminContext; inline: InlineView; f: InlineFormView }) {
  const { ErrorList, Fieldset } = ctx.theme
  return (
    <div
      class={`inline-related ga-nested${f.pkValue ? ' has_original' : ''}${f.isEmptyForm ? ' empty-form last-related' : ''}`}
      id={`${inline.prefix}-${f.index}`}
    >
      <div class="ga-stacked-head">
        <h3 class="ga-stacked-title">
          <span class="text-muted">{cap(inline.verboseName)}</span>{' '}
          <span class="inline_label">
            {f.originalLabel ?? `#${f.isEmptyForm ? '' : Number(f.index) + 1}`}
          </span>
          {f.changeUrl ? (
            <>
              {' '}
              <a href={f.changeUrl} class="inlinechangelink ga-link ml-1 text-xs">
                Change
              </a>
            </>
          ) : null}
        </h3>
        {inline.canDelete && f.pkValue && f.canDelete ? (
          <span class="delete flex items-center gap-2 text-sm text-muted">
            <input
              type="checkbox"
              name={`${f.form.prefix}-DELETE`}
              id={`id_${f.form.prefix}-DELETE`}
              checked={f.deleteChecked}
            />
            <label for={`id_${f.form.prefix}-DELETE`}>Delete</label>
          </span>
        ) : null}
        {f.isEmptyForm || (!f.pkValue && inline.canDelete) ? <RemoveLink /> : null}
      </div>
      <ErrorList errors={f.form.nonFieldErrors()} nonfield />
      {f.fieldsets.map((fs) => (
        <Fieldset ctx={ctx} fs={fs} headingLevel={4} />
      ))}
      {f.pkValue !== null ? (
        <input
          type="hidden"
          name={`${f.form.prefix}-${f.pkName}`}
          value={f.pkValue}
          id={`id_${f.form.prefix}-${f.pkName}`}
        />
      ) : null}
    </div>
  )
}

function StackedInline({ ctx, inline }: InlineFormsetProps) {
  const { ErrorList } = ctx.theme
  return (
    <div
      class={`js-inline-admin-formset inline-group${inline.classes.length ? ` ${inline.classes.join(' ')}` : ''}`}
      id={`${inline.prefix}-group`}
      data-inline-type="stacked"
      data-prefix={inline.prefix}
    >
      <section class="stacked ga-stacked ga-card" aria-labelledby={`${inline.prefix}-heading`}>
        <InlineHeader inline={inline} />
        <ManagementForm values={inline.management} />
        {inline.nonFormErrors.length ? (
          <div class="ga-card-pad">
            <ErrorList errors={inline.nonFormErrors} nonfield />
          </div>
        ) : null}
        <div data-inline-rows class="ga-rows">
          {inline.forms.map((f) => (
            <StackedForm ctx={ctx} inline={inline} f={f} />
          ))}
        </div>
        {inline.emptyForm && inline.canAdd ? (
          <template class="empty-form-template">
            <StackedForm ctx={ctx} inline={inline} f={inline.emptyForm} />
          </template>
        ) : null}
      </section>
    </div>
  )
}

/** One inline formset (tabular or stacked, by `inline.kind`). */
export function InlineFormset(props: InlineFormsetProps) {
  return props.inline.kind === 'tabular' ? <TabularInline {...props} /> : <StackedInline {...props} />
}

// ---- save bar ---------------------------------------------------------------------------------------

/**
 * The sticky save bar. "Save" comes first in the markup (Enter submits the first submit button). Small
 * screens get Save full width and the other actions behind a "More actions" menu.
 */
export function SubmitRow({ row }: SubmitRowProps) {
  const secondary = [
    row.showSaveAsNew ? { name: '_saveasnew', label: 'Save as new' } : null,
    row.showSaveAndAddAnother ? { name: '_addanother', label: 'Save and add another' } : null,
    row.showSaveAndContinue ? { name: '_continue', label: 'Save and continue editing' } : null,
  ].filter(Boolean) as Array<{ name: string; label: string }>
  const actions = row.actions ?? []
  const hasMore = secondary.length > 0 || actions.length > 0 || row.deleteUrl || row.closeUrl
  return (
    <div class="submit-row ga-submit">
      <div class="ga-submit-inner">
        {row.showSave ? (
          <button type="submit" value="Save" class="default ga-btn ga-btn-primary ga-save" name="_save">
            Save
            <span class="ga-kbd ga-kbd-on-accent max-sm:hidden" aria-hidden="true" data-ga-save-kbd>
              ⌘S
            </span>
          </button>
        ) : null}
        {secondary.map((b) => (
          <button type="submit" value={b.label} class="ga-btn ga-btn-secondary max-sm:hidden" name={b.name}>
            {b.label}
          </button>
        ))}
        {actions.map((a) => (
          <button
            type="submit"
            name="_submit_action"
            value={a.name}
            class={`ga-btn ${a.primary ? 'ga-btn-accent-outline' : 'ga-btn-secondary'} ga-submit-action max-sm:hidden`}
            data-confirm={a.confirm ?? undefined}
          >
            <ActionIcon name={a.icon} />
            {a.description}
          </button>
        ))}
        <span class="flex-1 max-sm:hidden" />
        {row.closeUrl ? (
          <a href={row.closeUrl} class="closelink ga-btn ga-btn-secondary max-sm:hidden">
            Close
          </a>
        ) : null}
        {row.deleteUrl ? (
          <a href={row.deleteUrl} class="deletelink ga-btn ga-btn-danger max-sm:hidden">
            Delete
          </a>
        ) : null}
        {hasMore ? (
          <details class="ga-more-actions sm:hidden" data-ga-popover>
            <summary class="ga-btn ga-btn-secondary ga-btn-square" aria-label="More actions">
              <Icon name="ellipsis" class="size-5" />
            </summary>
            <div class="ga-popover ga-more-menu">
              {secondary.map((b) => (
                <button type="submit" value={b.label} class="ga-menu-item" name={b.name}>
                  {b.label}
                </button>
              ))}
              {actions.map((a) => (
                <button
                  type="submit"
                  name="_submit_action"
                  value={a.name}
                  class="ga-menu-item"
                  data-confirm={a.confirm ?? undefined}
                >
                  {a.description}
                </button>
              ))}
              {row.closeUrl ? (
                <a href={row.closeUrl} class="ga-menu-item">
                  Close
                </a>
              ) : null}
              {row.deleteUrl ? (
                <a href={row.deleteUrl} class="ga-menu-item ga-menu-danger">
                  <Icon name="trash" class="size-4" />
                  Delete
                </a>
              ) : null}
            </div>
          </details>
        ) : null}
      </div>
    </div>
  )
}

// ---- page -------------------------------------------------------------------------------------------

/** One detail action: a small POST form (its own CSRF token), so it runs without touching the change form. */
function DetailActionForm({ ctx, a, menu }: { ctx: AdminContext; a: ObjectAction; menu?: boolean }) {
  return (
    <form method="post" action={a.url ?? ''} class="object-action">
      <CsrfInput token={ctx.csrfToken} />
      <button
        type="submit"
        class={menu ? 'ga-menu-item' : `ga-btn ${a.primary ? 'ga-btn-primary' : 'ga-btn-secondary'}`}
        data-confirm={a.confirm ?? undefined}
      >
        <ActionIcon name={a.icon} />
        {a.description}
      </button>
    </form>
  )
}

/**
 * The change form's header tools: the primary detail action (filled) and at most one more as buttons, then
 * History; further actions and "View on site" go into a three-dot menu.
 */
function HeaderTools({ ctx, props }: { ctx: AdminContext; props: ChangeFormPageProps }) {
  const actions = [...(props.detailActions ?? [])].sort((a, b) => Number(b.primary) - Number(a.primary))
  const shown = actions.slice(0, 2)
  const overflow = actions.slice(2)
  const siteInMenu = overflow.length > 0 && !!props.viewOnSiteUrl
  return (
    <ul class="object-tools ga-object-tools">
      {shown.map((a) => (
        <li>
          <DetailActionForm ctx={ctx} a={a} />
        </li>
      ))}
      {props.objectToolsExtra}
      {props.historyUrl ? (
        <li>
          <a href={props.historyUrl} class="historylink ga-btn ga-btn-secondary">
            History
          </a>
        </li>
      ) : null}
      {props.viewOnSiteUrl && !siteInMenu ? (
        <li>
          <a href={props.viewOnSiteUrl} class="viewsitelink ga-btn ga-btn-secondary">
            View on site
            <Icon name="external-link" class="size-3.5" />
          </a>
        </li>
      ) : null}
      {overflow.length ? (
        <li>
          <details class="ga-header-menu" data-ga-popover>
            <summary class="ga-btn ga-btn-secondary ga-btn-square" aria-label="More actions">
              <Icon name="ellipsis" class="size-5" />
            </summary>
            <div class="ga-popover ga-header-menu-list">
              {overflow.map((a) => (
                <DetailActionForm ctx={ctx} a={a} menu />
              ))}
              {siteInMenu ? (
                <a href={props.viewOnSiteUrl ?? ''} class="viewsitelink ga-menu-item">
                  <Icon name="external-link" class="size-4" />
                  View on site
                </a>
              ) : null}
            </div>
          </details>
        </li>
      ) : null}
    </ul>
  )
}

function TabList({ tabs }: { tabs: ReturnType<typeof resolveTabs> }) {
  const initial = tabs.find((t) => t.hasErrors) ?? tabs[0]
  return (
    <div class="ga-tabs hidden" role="tablist" aria-label="Form sections" data-ga-tabs>
      {tabs.map((t) => (
        <button
          type="button"
          role="tab"
          id={`${t.id}-tab`}
          aria-controls={t.id}
          aria-selected={t === initial ? 'true' : 'false'}
          tabindex={t === initial ? 0 : -1}
          class="ga-tab"
          data-ga-initial={t === initial ? '' : undefined}
        >
          {t.label}
          {t.count !== null ? <span class="ga-count">{t.count}</span> : null}
          {t.hasErrors ? (
            <span class="ga-tab-error" title="Contains errors">
              <span class="sr-only"> (contains errors)</span>
            </span>
          ) : null}
        </button>
      ))}
    </div>
  )
}

export function ChangeFormPage(props: ChangeFormPageProps) {
  const { ctx } = props
  const { Page, ErrorList, Fieldset, InlineFormset, SubmitRow } = ctx.theme
  const hasTools =
    props.historyUrl || props.viewOnSiteUrl || props.objectToolsExtra || props.detailActions?.length
  // `changeformSidebar`: fieldsets (by name) shown in a column beside the form on wide screens, outside the tabs.
  const sideNames: unknown = modelAdminFor(ctx, props.currentModel)?.changeformSidebar
  const isSide = (fs: (typeof props.fieldsets)[number]) =>
    Array.isArray(sideNames) && fs.name !== null && sideNames.includes(fs.name)
  const side = props.fieldsets.filter(isSide)
  const main = side.length ? props.fieldsets.filter((fs) => !isSide(fs)) : props.fieldsets
  const option = tabsOption(ctx, props.currentModel)
  const tabs = option ? resolveTabs(option, main, props.inlines) : []
  const heading = props.subtitle || props.title
  const sub = props.subtitle ? props.title : null
  const blocks = (fieldsets: typeof props.fieldsets, inlines: typeof props.inlines) => (
    <>
      {fieldsets.map((fs) => (
        <Fieldset ctx={ctx} fs={fs} />
      ))}
      {inlines.map((inline) => (
        <InlineFormset ctx={ctx} inline={inline} />
      ))}
    </>
  )
  return (
    <Page
      ctx={ctx}
      title={props.title}
      heading={null}
      bodyClass={props.bodyClass}
      breadcrumbs={props.breadcrumbs}
      navSidebar
      currentModel={props.currentModel}
    >
      <div class="ga-page ga-form-page">
        {props.errorCount ? (
          <p class="errornote ga-alert ga-alert-error mb-6" role="alert">
            <Icon name="circle-exclamation-point" class="ga-alert-icon" />
            {props.errorCount === 1 ? 'Please correct the error below.' : 'Please correct the errors below.'}
          </p>
        ) : null}
        <PageHeader
          title={heading}
          subtitle={sub}
          after={
            props.readonlyView ? null : (
              <span class="ga-dirty hidden" data-ga-dirty role="status">
                Unsaved changes
              </span>
            )
          }
          actions={hasTools ? <HeaderTools ctx={ctx} props={props} /> : null}
        />
        <div id="content-main">
          <form
            enctype={props.multipart ? 'multipart/form-data' : undefined}
            action={props.formAction}
            method="post"
            id="post_form"
            novalidate
            data-ga-form={props.readonlyView ? undefined : ''}
          >
            <CsrfInput token={ctx.csrfToken} />
            {props.hiddenFields}
            {props.saveOnTop && !props.readonlyView ? (
              <div class="ga-submit-top">
                <SubmitRow row={props.submitRow} />
              </div>
            ) : null}
            {props.nonFieldErrors.length ? (
              <div class="mb-6">
                <ErrorList errors={props.nonFieldErrors} nonfield />
              </div>
            ) : null}
            <div class={side.length ? 'ga-form-cols' : 'contents'}>
              <div class={side.length ? 'ga-form-main' : 'contents'}>
                {tabs.length > 1 ? (
                  <>
                    <TabList tabs={tabs} />
                    {tabs.map((t) => (
                      <section
                        id={t.id}
                        role="tabpanel"
                        aria-labelledby={`${t.id}-tab`}
                        class="ga-tabpanel ga-stack"
                        data-ga-tabpanel
                      >
                        {blocks(t.fieldsets, t.inlines)}
                      </section>
                    ))}
                  </>
                ) : (
                  <div class="ga-stack">{blocks(main, props.inlines)}</div>
                )}
              </div>
              {side.length ? <aside class="ga-form-side ga-stack">{blocks(side, [])}</aside> : null}
            </div>
            <SubmitRow row={props.submitRow} />
          </form>
        </div>
      </div>
    </Page>
  )
}
