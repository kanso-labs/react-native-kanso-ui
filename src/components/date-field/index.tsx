import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, View, ViewStyle } from 'react-native'
import type {
  DateFieldStateOptions,
  DateValue,
} from 'react-stately/useDateFieldState'

import { createCalendar } from '@internationalized/date'
import { useDateFieldState } from 'react-stately/useDateFieldState'

// oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
import type { FieldVariant } from '../../field'

import { useLocaleOf } from '../../i18n/provider'
import { fieldClockOf } from '../../segments/clock'
import { SegmentedField } from '../../segments/field'

// kanso-ui's DateField: a date typed a segment at a time rather than picked
// from a calendar, which is what the date pickers page means by a date in a
// text field. The box, the label and the line under it are the field chrome
// in src/field, shared with every other field, so a date field on a form is
// the same box as the text field beside it. The segments and that chrome
// around them are src/segments, which TimeField draws as well.
//
// The value is React Stately's `useDateFieldState`, which web's React Aria
// field is built on, over `@internationalized/date`, so the segments, their
// order, the bounds and the calendar a locale counts in are web's.
//
// Three things are this component's own, as on web.
//
// **How many segments there are, and in what order, is the locale's.** A
// field under a British locale puts the day before the month, and a
// `granularity` of `minute` adds two more, so the segments are drawn from
// the state, never written out.
//
// **A segment not yet filled is muted.** Each segment shows its own
// placeholder, `mm`, `dd` and `yyyy` in English, in `ink-muted`, so a
// half-typed date reads as half-typed. The label sits above the box, as every
// field's does, so the placeholders never sit under it.
//
// **A focused segment is a filled shape rather than a caret**, in primary,
// since nothing else says which of the segments is being typed.
//
// **The locale is the `I18nProvider`'s**, as web reads it from React Aria's,
// unless the `locale` prop names another, and the device's under neither.

type DateFieldProps<T extends DateValue = DateValue> = Pick<
  DateFieldStateOptions<T>,
  | 'defaultValue'
  | 'granularity'
  | 'hideTimeZone'
  | 'hourCycle'
  | 'isDateUnavailable'
  | 'maxValue'
  | 'minValue'
  | 'onChange'
  | 'placeholderValue'
  | 'shouldForceLeadingZeros'
  | 'validate'
  | 'value'
> & {
  /**
   * A hint shown under the field. Replaced by `error` when there is one, so
   * the two never stack.
   */
  readonly description?: string
  /**
   * The problem with the current value, in words. Its presence is what puts
   * the field in its error state: the message, the error colours, and the
   * invalid state a screen reader reads all follow from it. The line under
   * the field arrives with the message, so the field grows when this does,
   * unless it is inside a `Form`, which keeps the line drawn. It wins over
   * what `validate`, the bounds and the form say.
   */
  readonly error?: string
  /**
   * Whether the label floated in Material Design's text field. Kanso's label
   * sits above the box in every state, so this changes nothing and warns in
   * development.
   * @deprecated Kanso's label sits above the field in every state; leave the
   * prop out.
   */
  readonly floatingLabel?: boolean
  /**
   * Draws the field disabled: it takes no focus and no input.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Shows the value and takes focus, but takes no input, on the
   * `surface-sunken` box.
   * @default false
   */
  readonly isReadOnly?: boolean
  /**
   * Ends the label in an asterisk, as Kanso's field marks one that must be
   * filled.
   * @default false
   */
  readonly isRequired?: boolean
  /**
   * What the field is for, and the name a screen reader reads for it, after
   * each segment's own. Required, since a field with no label is a box
   * nobody can name.
   */
  readonly label: string
  /**
   * An icon at the start of the box, before the segments: Kanso's 20dp
   * icon, in `ink-muted`. The slot hands it that colour and size through
   * `useIconStyle()`.
   */
  readonly leadingIcon?: ReactNode
  /**
   * The BCP 47 locale the date is written and typed in: the order of its
   * segments, their placeholders, its digits and its calendar system.
   * Defaults to the `I18nProvider`'s, or the device's outside one.
   */
  readonly locale?: string
  /**
   * The name the value is submitted under by the `Form` around the field,
   * and the key its `validationErrors` reach the field by. The form submits
   * the date written out as ISO 8601, such as `2026-09-15`, and `''` for an
   * empty field.
   */
  readonly name?: string
  /** Called as focus leaves the field, once it has filled what it can. */
  readonly onBlur?: () => void
  /** Called as focus arrives in the field, at whichever segment. */
  readonly onFocus?: () => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Positions and sizes the field as a whole. */
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * An icon at the end of the box, after the segments: Kanso's 20dp icon,
   * in `ink`. The slot hands it that colour and size through
   * `useIconStyle()`.
   */
  readonly trailingIcon?: ReactNode
  /**
   * Which of Material Design's two text fields to draw. Kanso has one, a
   * bordered box, which both values draw, so this changes nothing and warns
   * in development.
   * @deprecated Kanso has one field, a bordered box; leave the prop out.
   */
  // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
  readonly variant?: FieldVariant
}

/**
 * A date typed rather than picked: one segment per part, typed into a digit
 * at a time. The value is an `@internationalized/date` value, as on web:
 * pass `value` with `onChange` to control it, or `defaultValue` to let it
 * keep its own.
 *
 * ```tsx
 * import { CalendarDate } from '@internationalized/date'
 *
 * <DateField defaultValue={new CalendarDate(2026, 9, 15)} label="Label" />
 * ```
 *
 * How many segments there are and in what order is the locale's, through
 * the `I18nProvider`: `granularity` adds the time's segments, and `minValue`,
 * `maxValue` and `isDateUnavailable` say which dates are right, an error
 * under the field saying so in React Aria's words where they are not. On iOS
 * and Android a press on a segment raises the keyboard, and VoiceOver and
 * TalkBack step each segment with a swipe; under React Native Web each
 * segment is a spin button with React Aria's keys.
 *
 * The box, label and message are the field chrome in src/field, shared with
 * every other field. `style`, `ref` and `testID` land on the field as a
 * whole.
 */
function DateField<T extends DateValue = DateValue>({
  isDisabled = false,
  isReadOnly = false,
  isRequired = false,
  locale,
  ...props
}: DateFieldProps<T>) {
  const writtenIn = useLocaleOf(locale)
  const state = useDateFieldState<T>({
    ...props,
    createCalendar,
    isDisabled,
    isReadOnly,
    isRequired,
    ...fieldClockOf(writtenIn, props.hourCycle),
  })

  return (
    <SegmentedField
      {...props}
      component="DateField"
      errors={state.realtimeValidation.validationErrors}
      isDisabled={isDisabled}
      isEmpty={state.value === null}
      isReadOnly={isReadOnly}
      isRequired={isRequired}
      locale={writtenIn}
      state={state}
      submitted={state.value?.toString() ?? ''}
    />
  )
}

export type { DateFieldProps }

export { DateField }
