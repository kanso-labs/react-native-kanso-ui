import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  StyleProp,
  TextInput,
  TextInputProps,
  ViewStyle,
} from 'react-native'

import { useId, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'

// oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
import type { FieldVariant } from '../../field'
import type { ValidationResult } from '../../form'

import {
  describedBy,
  FieldBox,
  FieldInputScope,
  FieldMessage,
  ScopedFieldInput,
  useFieldFocus,
  warnFieldDeprecations,
} from '../../field'
import { useFieldValidation } from '../../form'
import { useLocaleOf } from '../../i18n/provider'

// kanso-ui's TextField, Kanso's text field, drawn through the field chrome in
// src/field: the label above the box, the box with its icons, the control on
// the value's line with its prefix and suffix, and the supporting line under
// it with the count. What the chrome draws, and how it draws it, is written
// there.
//
// The value is the field's own or the call site's. Given `value` it shows
// that and reports edits through `onChange`; given `defaultValue`, or
// nothing, it keeps what is typed itself. `onChange` is handed the string, as
// web's is, rather than React Native's event.
//
// **Web's `isInvalid` is not a prop here either.** The error is what puts the
// field in its error state, the message and the colours and the invalid
// state a screen reader reads following from it, so a field cannot be
// invalid with nothing to say why. The error shown is `error`, or what the
// field's `validate` and the `Form` around it say, which src/form decides.

type TextFieldProps = Omit<
  TextInputProps,
  | 'accessibilityHint'
  | 'accessibilityLabel'
  | 'aria-disabled'
  | 'aria-label'
  | 'children'
  | 'cursorColor'
  | 'defaultValue'
  | 'editable'
  | 'multiline'
  | 'numberOfLines'
  | 'onChange'
  | 'onChangeText'
  | 'placeholderTextColor'
  | 'readOnly'
  | 'selectionColor'
  | 'style'
  | 'underlineColorAndroid'
  | 'value'
> & {
  /**
   * Counts the characters the field holds at the end of the supporting line,
   * against `maxLength` where there is one. The count is written in the
   * digits of the `I18nProvider`'s locale, or the device's outside one.
   * @default false
   */
  readonly characterCount?: boolean
  /**
   * How the limit is said to a screen reader, where there is a `maxLength`.
   * Read with the field rather than as the value changes, so it names the
   * limit and not what is left of it; the visible count is hidden from
   * screen readers, which is what this replaces. Left out, it is the
   * library's sentence in the `I18nProvider`'s locale, or the device's
   * outside one, in the plural form the limit takes there: "Up to 20
   * characters" in English, singular for a limit of one.
   */
  readonly characterLimitLabel?: string
  /** The value the field opens with, when it keeps its own. */
  readonly defaultValue?: string
  /**
   * A hint shown under the field. Replaced by `error` when there is one, so
   * the two never stack.
   */
  readonly description?: string
  /**
   * The problem with the current value, in words, written as the fix:
   * "Enter a number, like 12.50". Its presence is what puts the field in its
   * error state: the 2dp `critical` border, the message after its `error`
   * icon, and the invalid state a screen reader reads all follow from it.
   * The line under the field arrives with the message, so the field grows
   * when this does, unless it is inside a `Form`, which keeps the line
   * drawn. It wins over what `validate` and the form say, and holds a
   * `native` form back.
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
   * A ref to the field's own `TextInput`, which is what a call site moves
   * focus to, after a server's error, say. `ref` is the field as a whole.
   */
  readonly inputRef?: Ref<ComponentRef<typeof TextInput>>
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
   * filled, and says so to a screen reader: on the web from
   * `aria-required`, and on iOS and Android as a word after the field's name.
   * @default false
   */
  readonly isRequired?: boolean
  /**
   * What the field is for, drawn above the box and always visible, and the
   * name a screen reader reads for it. Required, since a text field with no
   * label is a box nobody can name, and a placeholder is no substitute: it
   * vanishes at the first keystroke.
   */
  readonly label: string
  /**
   * An icon at the start of the box, before the value: Kanso's 20dp icon, in
   * `ink-muted`. The slot hands it that colour and size through
   * `useIconStyle()`.
   */
  readonly leadingIcon?: ReactNode
  /**
   * The name the value is submitted under by the `Form` around the field,
   * and the key its `validationErrors` reach the field by.
   */
  readonly name?: string
  /**
   * Renders the value in the mono face with tabular figures, for amounts and
   * other numbers meant to be compared down a column.
   * @default false
   */
  readonly numeric?: boolean
  /** Called with the new value as it is edited. */
  readonly onChange?: (value: string) => void
  /**
   * An example value, shown in `ink-muted` while the field is empty, as
   * Kanso's page draws it: "Ada Lovelace", say. It never stands in for the
   * label, which stays above the box: it vanishes at the first keystroke and
   * translation tools often skip it. Rules and instructions belong in
   * `description`.
   */
  readonly placeholder?: string
  /** Text before the value on its line, in `ink-muted`. */
  readonly prefix?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Positions and sizes the field as a whole. */
  readonly style?: StyleProp<ViewStyle>
  /** Text after the value on its line, in `ink-muted`. */
  readonly suffix?: ReactNode
  /**
   * An icon at the end of the box, after the value: Kanso's 20dp icon, in
   * `ink`. The slot hands it that colour and size through `useIconStyle()`.
   *
   * It may be a control rather than a picture, such as an `IconButton` that
   * clears the field. A press on it is the button's own, where a press
   * anywhere else in the box focuses the input. The slot is one line of the
   * value tall and centres what it holds, so a 32dp `xs` button reaches into
   * the box's padding rather than growing it.
   */
  readonly trailingIcon?: ReactNode
  /**
   * Checks the value, and returns its problem in words, or several, where
   * there is one, and `true`, `null` or `undefined` where there is none.
   * Under the default `aria` validation the error shows as the value
   * changes; inside a `native` form it shows once a submission is tried, or
   * once the field loses focus after an edit, and holds the form back.
   */
  readonly validate?: (value: string) => ValidationResult
  /** The value, when the call site keeps it. */
  readonly value?: string
  /**
   * Which of Material Design's two text fields to draw. Kanso has one, a
   * bordered box, which both values draw, so this changes nothing and warns
   * in development.
   * @deprecated Kanso has one field, a bordered box; leave the prop out.
   */
  // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
  readonly variant?: FieldVariant
}

// The field's own blur handling, then the call site's.
function blurThen(
  onBlur: () => void,
  then: TextInputProps['onBlur'],
): TextInputProps['onBlur'] {
  return (event) => {
    onBlur()
    then?.(event)
  }
}

// Keeps an edit as the field's own value and reports it, so a field the call
// site controls is told and one it does not still shows what was typed, and
// tells the field's validation it was edited.
function editInto(
  setOwn: (value: string) => void,
  onChange: ((value: string) => void) | undefined,
  onEdit: () => void,
) {
  return (text: string) => {
    setOwn(text)
    onEdit()
    onChange?.(text)
  }
}

/**
 * A labelled single-line input, Kanso's text field: the label above a 48dp
 * box with a 1dp `outline` border, the value in `ink`, and a hint or an error
 * under it. Pass `value` with `onChange` to control it, or `defaultValue` to
 * let it keep its own; `onChange` is handed the string.
 *
 * The field's parts are props: `leadingIcon` and `trailingIcon` at the box's
 * ends, `prefix` and `suffix` on the value's line, `placeholder` for an
 * example value, and `characterCount` opposite the supporting text, counting
 * against `maxLength`. React Native's own `TextInput` props, the keyboard
 * and the return key among them, reach the control; `style` and `ref` are
 * the field as a whole, and `inputRef` the control.
 *
 * ```tsx
 * <TextField label="Label" description="Supporting line" />
 * ```
 */
function TextField({
  characterCount = false,
  characterLimitLabel,
  defaultValue = '',
  description,
  error,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  floatingLabel,
  inputRef,
  isDisabled = false,
  isReadOnly = false,
  isRequired = false,
  label,
  leadingIcon,
  name,
  numeric = false,
  onBlur,
  onChange,
  onFocus,
  prefix,
  ref,
  style,
  suffix,
  trailingIcon,
  validate,
  value,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  variant,
  ...props
}: TextFieldProps) {
  const id = useId()
  const control = useRef<ComponentRef<typeof TextInput>>(null)
  const [own, setOwn] = useState(defaultValue)
  const current = value ?? own
  const validation = useFieldValidation({
    control,
    error,
    isDisabled,
    isEmpty: current === '',
    isReadOnly,
    isRequired,
    name,
    submitted: current,
    validate,
    value: current,
  })
  const focus = useFieldFocus({
    onBlur: blurThen(validation.onBlur, onBlur),
    onFocus,
  })
  const shownError = validation.error
  const locale = useLocaleOf(undefined)

  warnFieldDeprecations('TextField', floatingLabel, variant)

  useImperativeHandle<
    ComponentRef<typeof TextInput> | null,
    ComponentRef<typeof TextInput> | null
  >(inputRef, () => control.current, [])

  return (
    <View ref={ref} style={style}>
      <FieldInputScope
        {...props}
        {...focus.handlers}
        aria-label={label}
        described={describedBy(id, {
          characterLimitLabel,
          description,
          error: shownError,
          locale,
          maxLength: props.maxLength,
        })}
        editable={!isDisabled && !isReadOnly}
        numeric={numeric}
        onChangeText={editInto(setOwn, onChange, validation.onEdit)}
        prefix={prefix}
        ref={control}
        suffix={suffix}
        value={current}
      >
        <FieldBox
          control={control}
          isDisabled={isDisabled}
          isFocused={focus.focused}
          isInvalid={shownError !== undefined}
          isReadOnly={isReadOnly}
          isRequired={isRequired}
          label={label}
          leading={leadingIcon}
          trailing={trailingIcon}
        >
          <ScopedFieldInput />
        </FieldBox>
      </FieldInputScope>
      <FieldMessage
        characterCount={characterCount}
        characterLimitLabel={characterLimitLabel}
        description={description}
        error={shownError}
        id={id}
        isDisabled={isDisabled}
        length={characterCount ? current.length : undefined}
        maxLength={props.maxLength}
      />
    </View>
  )
}

export { TextField }
export type { TextFieldProps }
