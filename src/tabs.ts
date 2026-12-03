// Change-form tabs: which fieldsets and inlines share a tab. Opt-in per admin with a `tabs` property on the
// ModelAdmin (on the site rendering the page) or ADMIN_THEME.TABS['app_label.model_name'].
import type { AdminContext, FieldsetView, InlineView } from '@ghuri/admin'
import { modelAdminFor, modelKey } from './registry'
import { type TabSpec, type TabsOption, themeSettings } from './settings'

export interface ResolvedTab {
  id: string
  label: string
  fieldsets: FieldsetView[]
  inlines: InlineView[]
  hasErrors: boolean
  /** Rows of the tab's inline(s), shown as a count. */
  count: number | null
}

/** The tabs option for a model's admin, or null when the form has no tabs. */
export function tabsOption(ctx: Pick<AdminContext, 'site'>, model: unknown): TabsOption | null {
  const fromAdmin = modelAdminFor(ctx, model)?.tabs
  if (fromAdmin === true || Array.isArray(fromAdmin)) return fromAdmin
  const fromSettings = themeSettings().TABS?.[modelKey(model)]
  if (fromSettings === true || Array.isArray(fromSettings)) return fromSettings
  return null
}

function slug(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'tab'
  )
}

function inlineMatches(inline: InlineView, ref: string): boolean {
  const r = ref.toLowerCase()
  return [inline.prefix, inline.verboseName, inline.verboseNamePlural].some((v) => v?.toLowerCase() === r)
}

export function fieldsetHasErrors(fs: FieldsetView): boolean {
  return fs.lines.some((l) => l.fields.some((f) => f.kind === 'field' && f.errors.length > 0))
}

export function inlineHasErrors(inline: InlineView): boolean {
  if (inline.nonFormErrors.length) return true
  return inline.forms.some((f) => {
    if (f.form.nonFieldErrors().length) return true
    if (f.cells.some((c) => c.kind === 'field' && c.errors.length)) return true
    return f.fieldsets.some(fieldsetHasErrors)
  })
}

/** Group fieldsets and inlines into tabs. Anything a spec does not name goes into the first tab. */
export function resolveTabs(
  option: TabsOption,
  fieldsets: FieldsetView[],
  inlines: InlineView[],
): ResolvedTab[] {
  let specs: TabSpec[]
  if (option === true) {
    specs = []
    const unnamed = fieldsets.map((fs, i) => (fs.name ? -1 : i)).filter((i) => i >= 0)
    if (unnamed.length || !fieldsets.length) specs.push({ label: 'General', fieldsets: unnamed })
    for (const fs of fieldsets) if (fs.name) specs.push({ label: fs.name, fieldsets: [fs.name] })
    for (const inline of inlines) specs.push({ label: inline.verboseNamePlural, inlines: [inline.prefix] })
  } else {
    specs = option
  }
  if (!specs.length) return []
  const usedFs = new Set<FieldsetView>()
  const usedIn = new Set<InlineView>()
  const tabs = specs.map((spec, i) => {
    const fs: FieldsetView[] = []
    for (const ref of spec.fieldsets ?? []) {
      const match = typeof ref === 'number' ? fieldsets[ref] : fieldsets.find((f) => f.name === ref)
      if (match && !usedFs.has(match)) {
        fs.push(match)
        usedFs.add(match)
      }
    }
    const ins: InlineView[] = []
    for (const ref of spec.inlines ?? []) {
      const match = inlines.find((x) => inlineMatches(x, ref))
      if (match && !usedIn.has(match)) {
        ins.push(match)
        usedIn.add(match)
      }
    }
    return { id: `tab-${i}-${slug(spec.label)}`, label: spec.label, fieldsets: fs, inlines: ins }
  })
  // Unassigned items keep their order, in the first tab.
  const restFs = fieldsets.filter((f) => !usedFs.has(f))
  const restIn = inlines.filter((x) => !usedIn.has(x))
  tabs[0].fieldsets = [...tabs[0].fieldsets, ...restFs].sort(
    (a, b) => fieldsets.indexOf(a) - fieldsets.indexOf(b),
  )
  tabs[0].inlines = [...tabs[0].inlines, ...restIn]
  return tabs
    .filter((t) => t.fieldsets.length || t.inlines.length)
    .map((t) => ({
      ...t,
      hasErrors: t.fieldsets.some(fieldsetHasErrors) || t.inlines.some(inlineHasErrors),
      count: t.inlines.length
        ? t.inlines.reduce((n, x) => n + x.forms.filter((f) => f.pkValue !== null).length, 0)
        : null,
    }))
}
