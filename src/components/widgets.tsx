// Form fragments: the widget wrapper and error lists.
import { defaultTheme, type ErrorListProps, type WidgetProps } from '@ghuri/admin'
import { Icon } from '../icons'

/**
 * One form field's input(s). The markup inside is @ghuri/admin's (autocomplete, raw-id lookups, filter boxes,
 * prepopulated slugs and searchable selects keep working); the wrapper gives the stylesheet and the theme's
 * script a hook per widget type (`ga-widget-<type>`). Hidden inputs are rendered bare.
 */
export function Widget(props: WidgetProps) {
  const DefaultWidget = defaultTheme.Widget
  const kind = props.field.widget
  if (kind === 'hidden' || props.field.isHidden) return <DefaultWidget {...props} />
  return (
    <div class={`ga-widget ga-widget-${kind}`}>
      <DefaultWidget {...props} />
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
