// Form fragments: the widget wrapper, the file / image, JSON and Markdown widgets, and error lists.
// Every widget keeps the real form control (same name, id and value as @ghuri/admin's widget), so forms post,
// validate and work without JavaScript; admin-theme.js adds the pickers, editors and drop handling on top.
import {
  defaultTheme,
  type ErrorListProps,
  type FileWidgetInfo,
  fieldId,
  POPUP_RESPONSE_MESSAGE,
  type RelatedFieldWidgetWrapperProps,
  type WidgetProps,
} from '@ghuri/admin'
import { Icon } from '../icons'
import { markdownFields } from '../registry'
import { themeSettings } from '../settings'
import { uploadSettings, uploadUrl } from '../uploads'

const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|bmp|ico)$/i

/** "284 KB", "1.2 MB". */
export function humanSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return ''
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB']
  let n = bytes / 1024
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i++
  }
  return `${n >= 100 || i === 0 ? Math.round(n) : n.toFixed(1).replace(/\.0$/, '')} ${units[i]}`
}

/** A readable list of the types an `accept` attribute allows: "image/*,.pdf" → "Image or PDF". */
export function acceptHint(accept: string | undefined | null): string | null {
  if (!accept) return null
  const names = accept
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .filter(Boolean)
    .map((a) => {
      if (a === 'image/*') return 'image'
      if (a === 'video/*') return 'video'
      if (a === 'audio/*') return 'audio'
      if (a === 'application/pdf' || a === '.pdf') return 'PDF'
      if (a.startsWith('.')) return a.slice(1).toUpperCase()
      const sub = a.split('/')[1]
      return sub ? sub.toUpperCase() : a
    })
  const unique = [...new Set(names)]
  if (!unique.length) return null
  const text =
    unique.length === 1 ? unique[0] : `${unique.slice(0, -1).join(', ')} or ${unique[unique.length - 1]}`
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "PDF, PNG or JPG": extensions a field's validators allow, upper-cased. */
function extensionsHint(exts: string[] | null | undefined): string | null {
  if (!exts?.length) return null
  const names = [...new Set(exts.map((e) => e.replace(/^\./, '').toUpperCase()).filter(Boolean))]
  if (!names.length) return null
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
}

/**
 * The drop zone's line about what the field takes, from what it declares (`field.meta.file`): the extensions
 * its validators allow, else its `accept` types. Null when it declares neither. No size: fields declare none.
 */
export function fileLimitsHint(
  info: { accept?: string | null; allowedExtensions?: string[] | null } | null | undefined,
  fallbackAccept?: string | null,
): string | null {
  return extensionsHint(info?.allowedExtensions) ?? acceptHint(info ? info.accept : fallbackAccept)
}

function fileInfo(
  value: unknown,
): { name: string; url: string | null; width: number | null; height: number | null } | null {
  const f = value as any
  if (!f || typeof f !== 'object' || f.isEmpty || !f.name) return null
  let url: string | null = null
  try {
    url = f.url ?? null
  } catch {
    url = null
  }
  let width: number | null = null
  let height: number | null = null
  try {
    width = typeof f.width === 'number' ? f.width : null
    height = typeof f.height === 'number' ? f.height : null
  } catch {}
  return { name: String(f.name), url, width, height }
}

/** Dimensions and size of a stored file (the size comes from the storage, so this component is async). */
async function FileMeta({ file, width, height }: { file: any; width: number | null; height: number | null }) {
  const parts: string[] = []
  if (width && height) parts.push(`${width} × ${height}`)
  try {
    if (typeof file?.size === 'function') {
      const size = await file.size()
      if (typeof size === 'number') parts.push(humanSize(size))
    }
  } catch {}
  return parts.length ? <p class="ga-file-meta">{parts.join(' · ')}</p> : <></>
}

function FileWidget({ form, field, extraAttrs }: WidgetProps) {
  const name = form.addPrefix(field.name)
  const id = `id_${name}`
  const value = form.valueFor(field.name)
  const info = fileInfo(value)
  const accept = (field.attrs.accept as string | undefined) || undefined
  const isImage = !!info && ((accept ?? '').startsWith('image/') || IMAGE_EXT.test(info.name))
  const clearable = !!info && !field.required
  const hint = fileLimitsHint(field.meta?.file as FileWidgetInfo | undefined, accept)
  const base = info ? info.name.split('/').pop() : ''
  const { accept: _a, ...attrs } = { ...field.attrs, ...extraAttrs } as Record<string, unknown>
  return (
    <div class="ga-widget ga-widget-file">
      <div class={`ga-file${info ? ' has-file' : ''}`} data-ga-file>
        <input type="file" name={name} id={id} accept={accept} class="ga-file-input" {...attrs} />
        {info ? (
          <div class="ga-file-card">
            <span class={`ga-file-thumb${isImage && info.url ? ' has-image' : ''}`}>
              {isImage && info.url ? (
                <img src={info.url} alt="" loading="lazy" />
              ) : (
                <Icon name={isImage ? 'image' : 'file-text'} class="size-7" />
              )}
            </span>
            <div class="min-w-0 flex-1">
              <p class="ga-file-name" title={info.name}>
                {base}
              </p>
              <FileMeta file={value} width={info.width} height={info.height} />
              {info.url ? (
                <a href={info.url} class="ga-link ga-file-open" target="_blank" rel="noopener">
                  Open original
                </a>
              ) : null}
            </div>
            <div class="ga-file-actions">
              <label for={id} class="ga-btn ga-btn-secondary ga-btn-sm ga-file-replace">
                <Icon name="refresh-cw" class="size-4" />
                Replace
              </label>
              {clearable ? (
                <>
                  <input
                    type="checkbox"
                    name={`${name}-clear`}
                    id={`${name}-clear_id`}
                    class="ga-file-clear"
                  />
                  <label for={`${name}-clear_id`} class="ga-btn ga-btn-danger ga-btn-sm ga-file-remove">
                    <Icon name="trash" class="size-4" />
                    <span class="ga-file-remove-label">Remove</span>
                    <span class="ga-file-undo-label">Keep</span>
                  </label>
                </>
              ) : null}
            </div>
            {clearable ? (
              <p class="ga-file-removed" role="status">
                {base} will be removed when you save.
              </p>
            ) : null}
          </div>
        ) : (
          <label for={id} class="ga-dropzone" data-ga-dropzone>
            <Icon name="upload" class="size-6 ga-dropzone-icon" />
            <span>
              <span class="ga-dropzone-cta">Choose a file</span> or drop it here
            </span>
            {hint ? <span class="ga-dropzone-hint">{hint}</span> : null}
          </label>
        )}
        <div class="ga-file-selected hidden" data-ga-file-selected aria-live="polite"></div>
      </div>
    </div>
  )
}

function JsonWidget(props: WidgetProps) {
  const DefaultWidget = defaultTheme.Widget
  return (
    <div class="ga-widget ga-widget-json">
      <div class="ga-json" data-ga-json>
        <div class="ga-json-bar hidden" data-ga-js-only>
          <Icon name="braces" class="size-4 text-muted" />
          <span class="ga-json-badge" data-ga-json-badge role="status" aria-live="polite"></span>
          <span class="flex-1"></span>
          <button type="button" class="ga-link ga-json-btn" data-ga-json-format>
            Format
          </button>
          <button type="button" class="ga-json-btn" data-ga-json-copy>
            Copy
          </button>
        </div>
        <div class="ga-json-body">
          <pre class="ga-json-gutter" aria-hidden="true" data-ga-json-gutter></pre>
          <DefaultWidget {...props} />
        </div>
      </div>
    </div>
  )
}

const MD_TOOLS = [
  { cmd: 'undo', label: 'Undo (⌘Z)', icon: 'undo-2' },
  { cmd: 'redo', label: 'Redo (⇧⌘Z)', icon: 'redo-2' },
  { cmd: 'heading', label: 'Heading', glyph: 'H' },
  { cmd: 'bold', label: 'Bold (⌘B)', glyph: 'B' },
  { cmd: 'italic', label: 'Italic (⌘I)', icon: 'italic' },
  { cmd: 'link', label: 'Link (⌘K)', icon: 'link' },
  { cmd: 'list', label: 'Bulleted list', icon: 'list' },
  { cmd: 'quote', label: 'Quote', icon: 'quote' },
  { cmd: 'code', label: 'Code', icon: 'code' },
  { cmd: 'image', label: 'Image', icon: 'image' },
] as const

function MarkdownWidget(props: WidgetProps) {
  const DefaultWidget = defaultTheme.Widget
  const id = `id_${props.form.addPrefix(props.field.name)}`
  // With the upload view mounted, the Image button, a drop and a paste upload; without it the button adds a link.
  // On the site that built the form (`themeUrls(site)` registers each site's upload view under its own name).
  const upload = uploadUrl((props.form.modelAdmin as any)?.adminSite)
  return (
    <div class="ga-widget ga-widget-textarea ga-widget-markdown">
      <div
        class="ga-md"
        data-ga-md
        data-ga-md-upload={upload ?? undefined}
        data-ga-md-max={upload ? uploadSettings()?.maxSize : undefined}
      >
        <div class="ga-md-bar hidden" data-ga-js-only>
          <div role="toolbar" aria-label="Formatting" aria-controls={id} class="ga-md-tools">
            {MD_TOOLS.map((t) => (
              <button
                type="button"
                class="ga-md-tool"
                data-ga-md-cmd={t.cmd}
                title={t.label}
                aria-label={t.label}
              >
                {'glyph' in t ? (
                  <span class={`ga-md-glyph ga-md-glyph-${t.cmd}`}>{t.glyph}</span>
                ) : (
                  <Icon name={t.icon} class="size-4" />
                )}
              </button>
            ))}
          </div>
          <div role="tablist" aria-label="Editor mode" class="ga-md-tabs">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              aria-controls={id}
              data-ga-md-tab="write"
              class="ga-md-tab"
            >
              Write
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              aria-controls={`${id}_preview`}
              data-ga-md-tab="preview"
              class="ga-md-tab"
              tabindex={-1}
            >
              Preview
            </button>
          </div>
        </div>
        <DefaultWidget {...props} />
        <div
          class="ga-md-preview"
          id={`${id}_preview`}
          data-ga-md-preview
          role="tabpanel"
          aria-label="Preview"
          tabindex={0}
          hidden
        ></div>
        <div class="ga-md-foot hidden" data-ga-js-only>
          <span>
            Markdown · <span data-ga-md-words>0</span> words
          </span>
          <span class="ga-md-status" data-ga-md-status role="status"></span>
          <span class="max-sm:hidden">⌘B bold · ⌘I italic · ⌘K link · ⌘Z undo</span>
        </div>
      </div>
    </div>
  )
}

/**
 * One form field's input(s). Most widgets keep @ghuri/admin's markup inside a `ga-widget-<type>` wrapper
 * (autocomplete, raw-id lookups, filter boxes, prepopulated slugs and searchable selects keep working; the
 * theme's script turns date, time and date-time inputs into pickers). File fields get the theme's card and drop
 * zone, JSON fields an editor bar, and long-text fields listed in the admin's `markdown` option a Markdown editor.
 * Hidden inputs are rendered bare.
 */
export function Widget(props: WidgetProps) {
  const DefaultWidget = defaultTheme.Widget
  const kind = props.field.widget
  if (kind === 'hidden' || props.field.isHidden) return <DefaultWidget {...props} />
  if (!props.field.disabled) {
    if (kind === 'file') return <FileWidget {...props} />
    if (kind === 'json') return <JsonWidget {...props} />
    if (
      kind === 'textarea' &&
      markdownFields(props.form, themeSettings().MARKDOWN).includes(props.field.name)
    ) {
      return <MarkdownWidget {...props} />
    }
  }
  return (
    <div class={`ga-widget ga-widget-${kind}`}>
      <DefaultWidget {...props} />
    </div>
  )
}

function RelatedLink(p: {
  kind: 'change' | 'add' | 'view'
  id: string
  href: string | null
  template?: string | null
  label: string
  icon: string
}) {
  const drawer = p.kind !== 'view'
  return (
    <a
      class={`ga-related-btn ga-related-${p.kind}`}
      id={`${p.kind}_${p.id}`}
      href={p.href ?? undefined}
      data-ga-related-link={p.kind}
      data-href-template={p.template ?? undefined}
      data-ga-drawer={drawer ? '' : undefined}
      target={drawer ? undefined : '_blank'}
      rel={drawer ? undefined : 'noopener'}
      aria-disabled={p.href ? undefined : 'true'}
      title={p.label}
      aria-label={p.label}
    >
      <Icon name={p.icon} class="size-4" />
    </a>
  )
}

/**
 * Change / add / view buttons beside a foreign-key or many-to-many widget (pencil, plus, eye). Plain links to the
 * related admin pages without JavaScript; admin-theme.js opens change and add in a side drawer holding the admin's
 * popup form, then adds, renames or selects the option. Delete is not offered here (the frame shows three
 * buttons); it stays on the related object's own page.
 */
export function RelatedFieldWidgetWrapper({
  form,
  field,
  related,
  changeUrl,
  viewUrl,
  children,
}: RelatedFieldWidgetWrapperProps) {
  const id = fieldId(form, field.name)
  const vn = related.verboseName
  const owner = String((form.model as any)?._meta?.verboseName ?? '')
  const canChange = related.canChange && !related.multiple
  const canView = related.canView && !related.multiple
  if (!canChange && !related.canAdd && !canView) return <>{children}</>
  return (
    <div
      class={`ga-related${related.multiple ? ' is-multiple' : ''}`}
      data-ga-related
      data-popup-query={related.popupQuery}
      data-popup-message={POPUP_RESPONSE_MESSAGE}
      data-model={vn}
      data-field={field.label}
      data-owner={owner}
    >
      <div class="ga-related-input">{children}</div>
      <span class="ga-related-btns" role="group" aria-label={`${field.label}: related ${vn}`}>
        {canChange ? (
          <RelatedLink
            kind="change"
            id={id}
            href={changeUrl}
            template={related.changeUrlTemplate}
            label={`Change the selected ${vn}`}
            icon="pencil"
          />
        ) : null}
        {related.canAdd ? (
          <RelatedLink kind="add" id={id} href={related.addUrl} label={`Add another ${vn}`} icon="plus" />
        ) : null}
        {canView ? (
          <RelatedLink
            kind="view"
            id={id}
            href={viewUrl}
            template={related.changeUrlTemplate}
            label={`Open the selected ${vn}`}
            icon="eye"
          />
        ) : null}
      </span>
    </div>
  )
}

/** Field errors as red text under the input; non-field errors (`nonfield`) as an alert. */
export function ErrorList({ errors, nonfield }: ErrorListProps) {
  if (!errors?.length) return null
  if (nonfield) {
    return (
      <div class="ga-alert ga-alert-error" role="alert">
        <Icon name="circle-exclamation-point" class="ga-alert-icon" />
        <ul class="errorlist nonfield space-y-0.5">
          {errors.map((e) => (
            <li>{e}</li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <ul class="errorlist ga-field-errors">
      {errors.map((e) => (
        <li>{e}</li>
      ))}
    </ul>
  )
}
