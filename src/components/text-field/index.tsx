import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  StyleProp,
  TextInput,
  TextInputProps,
  TextInputSelectionChangeEvent,
  ViewStyle,
} from 'react-native'

import { useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import { Platform, View } from 'react-native'

// oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
import type { FieldVariant } from '../../field'
import type { ValidationResult } from '../../form'

import { warnOnce } from '../../deprecation'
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
import { VisibilityGlyph, VisibilityOffGlyph } from '../../glyphs'
import { codeDigitsFor } from '../../i18n'
import { useLocaleOf, useMessages } from '../../i18n/provider'
import { IconButton } from '../icon-button'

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
//
// **Two presets, as on web.** `passwordToggle` makes it a password field with
// an `xs` standard IconButton toggle in the trailing slot, the eye struck
// through while the password is hidden and open while it shows. It keeps one
// name, "Show password", and reports its selected state, which is how a
// toggle's state is told; a name that changed with it would contradict that
// state half the time. `oneTimeCode` is the length of a code sent by text
// message or email: the platform's autofill for such a code, the number pad,
// the code's digits in the mono face read left to right, and "Enter the
// 6-digit code" once it has been left short.

/** Where the caret or the selection sits in the input. */
type Selection = { readonly end: number; readonly start: number }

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
   * Makes the field the entry for a one-time code of this many digits, one a
   * service sends by text message or email to confirm a sign-in. The input
   * takes the platform's autofill for such a code, which lets the phone offer
   * one it has just received above its keyboard: `textContentType` of
   * `oneTimeCode` on iOS, `autoComplete` of `sms-otp` on Android and
   * `one-time-code` on the web. It takes the number pad, through `inputMode`
   * of `numeric`, and the `numeric` look, so the digits are mono, tabular
   * and left to right in any layout. Any of those the call site writes
   * itself wins.
   *
   * What is typed or pasted goes in as the code's digits, no more than the
   * length: a space or a hyphen with them, as in "123 456" or "123-456", is
   * dropped, so a code pasted with its separator is not cut short into the
   * wrong one. Anything else goes in as written, cut at the length. Once the
   * reader has left the field, a value that is not the code's length in
   * digits shows "Enter the 6-digit code" under it, in the `I18nProvider`'s
   * locale, after any `validate` of the call site's own, which runs first.
   * Emptying the field starts that over.
   *
   * It is ignored on a password field: a code is read back, not kept
   * secret.
   */
  readonly oneTimeCode?: number
  /**
   * Makes the field a password field with a button at its end that shows
   * and hides what was typed: an `xs` toggle whose eye is struck through
   * while the password is hidden. The toggle's selected state says whether
   * the password shows; its name stays the same, `showPasswordLabel`.
   *
   * A press on it leaves focus, the caret and the selection in the input, so
   * a reader checking what they typed carries on typing. On a password field
   * spellcheck, autocorrect and capitals are off, so what it holds is not
   * sent to a spelling service once it shows. On iOS, once the password is
   * hidden again, the next keystroke replaces what the field holds, as iOS
   * does for any password field. `autoComplete`
   * passes through as written: `current-password` to sign in,
   * `new-password` to set one, which iOS reads as its `password` and
   * `newPassword` content types.
   *
   * The button takes the trailing slot, so a `trailingIcon` beside it is not
   * drawn, and the field is a password field whatever `secureTextEntry`
   * says; both warn in development.
   * @default false
   */
  readonly passwordToggle?: boolean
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
  /**
   * The name of the `passwordToggle` button, for a screen reader. Left out,
   * it is the words for it in the `I18nProvider`'s locale, "Show password"
   * in English.
   */
  readonly showPasswordLabel?: string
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

// What a press on the toggle's wrapper does under React Native Web: nothing
// that moves focus. A mouse's press focuses the button it lands on by
// default, which would take focus, the caret and the selection out of the
// input; cancelling it leaves the press itself, which fires on the click.
// iOS and Android give a press no focus, so the input keeps it there as it
// is. React Native's types carry no `onMouseDown`, which React Native Web's
// View takes.
const KEEPS_FOCUS = {
  onMouseDown: (event: { readonly preventDefault: () => void }) => {
    event.preventDefault()
  },
} as const

// A password field's own keyboard settings. A shown password is plain text,
// which a keyboard would otherwise check, correct and capitalise, and a
// spelling service read; a hidden one has them off already, so they are set
// on the field whichever it is.
const PLAIN_TEXT = {
  autoCapitalize: 'none',
  autoCorrect: false,
  spellCheck: false,
} as const satisfies TextInputProps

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

// What a one-time code puts on the input, for a code of `length` digits: the
// platform's own autofill for a code sent by text message, which iOS reads
// from its content type and Android from `sms-otp`, and the number pad. The
// length is held by `codeOf` rather than `maxLength`, which would cut a pasted
// code with its separator before the field could take the separator out.
function codeInputOf(): TextInputProps {
  if (Platform.OS === 'android') {
    return { autoComplete: 'sms-otp', inputMode: 'numeric' }
  }
  return Platform.OS === 'ios'
    ? {
        autoComplete: 'one-time-code',
        inputMode: 'numeric',
        textContentType: 'oneTimeCode',
      }
    : { autoComplete: 'one-time-code', inputMode: 'numeric' }
}

/**
 * What a one-time code of `length` digits makes of what was typed or pasted:
 * its digits, with the spaces and hyphens a code is sent with taken out,
 * where what is left is digits, and otherwise the text as written, cut at the
 * length either way. A code pasted as "123 456" would otherwise reach the
 * length with its separator and be cut to "123 45", the wrong code, with
 * nothing to say so.
 */
function codeOf(text: string, length: number) {
  const digits = text.replace(/[\s-]/gu, '')

  return (/^\d*$/u.test(digits) ? digits : text).slice(0, length)
}

// The check a one-time code adds to the field's validation, after the call
// site's own `validate`, whose error wins where it has one. An empty field is
// left to `isRequired`, and nothing is said until the reader has left the
// field once: a code is short at every keystroke until its last.
function codeValidation(
  length: number,
  message: string,
  left: boolean,
  validate: ((value: string) => ValidationResult) | undefined,
) {
  return (value: string): ValidationResult => {
    const own = validate?.(value)
    if (isError(own)) {
      return own
    }
    if (
      !left ||
      value === '' ||
      (value.length === length && /^\d+$/u.test(value))
    ) {
      return own
    }
    return message
  }
}

// Keeps an edit as the field's own value and reports it, so a field the call
// site controls is told and one it does not still shows what was typed, and
// tells the field's validation it was edited. A one-time code's edit is its
// digits, and emptying it starts its check over, so a fresh code is not
// called short while it is typed.
function editInto(
  setOwn: (value: string) => void,
  onChange: ((value: string) => void) | undefined,
  onEdit: () => void,
  code: undefined | { readonly length: number; readonly restart: () => void },
) {
  return (typed: string) => {
    const text = code === undefined ? typed : codeOf(typed, code.length)
    if (code !== undefined && text === '') {
      code.restart()
    }
    setOwn(text)
    onEdit()
    onChange?.(text)
  }
}

// Whether what a `validate` returned is an error: a message, or a list
// holding one.
function isError(result: ValidationResult) {
  if (typeof result === 'string') {
    return result !== ''
  }
  return Array.isArray(result) && result.length > 0
}

/**
 * The button that shows and hides a password: an `xs` standard toggle in the
 * trailing slot, the eye struck through while the password is hidden and
 * open while it shows. One name, whichever it is, with the selected state
 * saying whether it is on. Under React Native Web a wrapper keeps a
 * mouse's press from moving focus out of the input; a keyboard reaches the
 * toggle by Tab, after the input, and it keeps focus when pressed.
 */
function PasswordToggle({
  isDisabled,
  label,
  onChange,
  shown,
}: {
  readonly isDisabled: boolean
  readonly label: string | undefined
  readonly onChange: (shown: boolean) => void
  readonly shown: boolean
}) {
  const messages = useMessages()

  const button = (
    <IconButton
      aria-label={label ?? messages.showPassword}
      isDisabled={isDisabled}
      isSelected={shown}
      onChange={onChange}
      size="xs"
    >
      {shown ? <VisibilityGlyph /> : <VisibilityOffGlyph />}
    </IconButton>
  )

  // The wrapper is the web's alone, so on iOS and Android the button's
  // `hitSlop` reaches past no parent smaller than itself.
  return Platform.OS === 'web' ? <View {...KEEPS_FOCUS}>{button}</View> : button
}

/**
 * The toggle for the trailing slot. Built by a call rather than written at
 * the prop, which is what react-perf's no-jsx-as-prop is after.
 */
function passwordToggleOf(
  isDisabled: boolean,
  label: string | undefined,
  onChange: (shown: boolean) => void,
  shown: boolean,
) {
  return (
    <PasswordToggle
      isDisabled={isDisabled}
      label={label}
      onChange={onChange}
      shown={shown}
    />
  )
}

// Where the caret is, kept as it moves, then the call site's handler.
function selectionInto(
  selection: { current: null | Selection },
  then: TextInputProps['onSelectionChange'],
): TextInputProps['onSelectionChange'] {
  return (event: TextInputSelectionChangeEvent) => {
    selection.current = event.nativeEvent.selection
    then?.(event)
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
 *
 * A password field takes `passwordToggle`, which draws a show and hide
 * toggle for itself; a one-time code takes `oneTimeCode`, its length:
 *
 * ```tsx
 * <TextField autoComplete="current-password" label="Password" passwordToggle />
 * <TextField label="Code" oneTimeCode={6} />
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
  oneTimeCode,
  onFocus,
  onSelectionChange,
  passwordToggle = false,
  prefix,
  ref,
  showPasswordLabel,
  style,
  suffix,
  trailingIcon,
  validate,
  value,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  variant,
  ...props
}: TextFieldProps) {
  warnConflicts(
    passwordToggle,
    oneTimeCode,
    trailingIcon,
    props.secureTextEntry,
  )
  const id = useId()
  const control = useRef<ComponentRef<typeof TextInput>>(null)
  const [own, setOwn] = useState(defaultValue)
  const current = value ?? own
  const locale = useLocaleOf(undefined)
  const [shown, setShown] = useShownPassword(control)
  const [left, setLeft] = useState(false)
  const length =
    oneTimeCode === undefined ||
    passwordToggle ||
    props.secureTextEntry === true
      ? undefined
      : oneTimeCode
  const maxLength = props.maxLength ?? (characterCount ? length : undefined)
  const validation = useFieldValidation({
    control,
    error,
    isDisabled,
    isEmpty: current === '',
    isReadOnly,
    isRequired,
    name,
    submitted: current,
    validate:
      length === undefined
        ? validate
        : codeValidation(length, codeDigitsFor(length, locale), left, validate),
    value: current,
  })
  const focus = useFieldFocus({
    onBlur: blurThen(
      length === undefined
        ? validation.onBlur
        : () => {
            // Once a one-time code has been left, its length is checked as
            // it changes.
            setLeft(true)
            validation.onBlur()
          },
      onBlur,
    ),
    onFocus,
  })
  const shownError = validation.error

  warnFieldDeprecations('TextField', floatingLabel, variant)

  useImperativeHandle<
    ComponentRef<typeof TextInput> | null,
    ComponentRef<typeof TextInput> | null
  >(inputRef, () => control.current, [])

  return (
    <View ref={ref} style={style}>
      <FieldInputScope
        {...(length === undefined ? undefined : codeInputOf())}
        {...props}
        {...(passwordToggle
          ? { ...PLAIN_TEXT, secureTextEntry: !shown.value }
          : undefined)}
        {...focus.handlers}
        aria-label={label}
        described={describedBy(id, {
          characterLimitLabel,
          description,
          error: shownError,
          locale,
          maxLength,
        })}
        editable={!isDisabled && !isReadOnly}
        leftToRight={length !== undefined}
        numeric={numeric || length !== undefined}
        onChangeText={editInto(
          setOwn,
          onChange,
          validation.onEdit,
          length === undefined
            ? undefined
            : {
                length,
                restart: () => {
                  setLeft(false)
                },
              },
        )}
        onSelectionChange={
          passwordToggle
            ? selectionInto(shown.selection, onSelectionChange)
            : onSelectionChange
        }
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
          trailing={
            passwordToggle
              ? passwordToggleOf(
                  isDisabled,
                  showPasswordLabel,
                  setShown,
                  shown.value,
                )
              : trailingIcon
          }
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
        maxLength={maxLength}
      />
    </View>
  )
}

/**
 * Whether the password shows, the change of it, and where the caret was
 * last. Turning `secureTextEntry` over is not promised to keep the caret:
 * iOS resets the input's text as it turns, which moves the caret to the
 * end. So where it sits is kept as it moves, and put back once the input
 * has turned over, while the input holds focus, since a press on the toggle
 * leaves it there and the caret should be where the reader left it. Android
 * keeps the selection across the change itself, so putting it back there
 * changes nothing, and React Native Web keeps it too.
 */
function useShownPassword(control: {
  readonly current: ComponentRef<typeof TextInput> | null
}) {
  const [value, setValue] = useState(false)
  const selection = useRef<null | Selection>(null)
  // What the input showed when the caret was last put back, so it is put
  // back only once the password has turned over, and not as the field opens.
  const turned = useRef(value)

  useEffect(() => {
    const changed = turned.current !== value
    turned.current = value
    const input = control.current
    const kept = selection.current
    if (
      changed &&
      Platform.OS !== 'web' &&
      input !== null &&
      kept !== null &&
      input.isFocused()
    ) {
      input.setSelection(kept.start, kept.end)
    }
  }, [control, value])

  return [{ selection, value }, setValue] as const
}

// The combinations the two presets refuse. Each still draws something: the
// toggle wins over a trailing icon, since the slot holds one control, and a
// one-time code is left out of a password field, since a code is read back
// rather than kept secret.
function warnConflicts(
  passwordToggle: boolean,
  oneTimeCode: number | undefined,
  trailingIcon: ReactNode,
  secureTextEntry: boolean | undefined,
) {
  // A wrapper forwarding `null` draws nothing there, so it is not a conflict.
  if (passwordToggle && trailingIcon !== undefined && trailingIcon !== null) {
    warnOnce(
      'TextField:passwordToggle:trailingIcon',
      "TextField's passwordToggle takes the trailing slot, so its trailingIcon is not drawn; pass one or the other",
    )
  }
  if (passwordToggle && secureTextEntry === false) {
    warnOnce(
      'TextField:passwordToggle:secureTextEntry',
      "TextField's passwordToggle makes it a password field, so its secureTextEntry={false} is not used; leave secureTextEntry out",
    )
  }
  if (
    oneTimeCode !== undefined &&
    (passwordToggle || secureTextEntry === true)
  ) {
    warnOnce(
      'TextField:oneTimeCode:password',
      "TextField's oneTimeCode is for a code read back from a message, not a password, so it is ignored on a password field",
    )
  }
}

export { TextField }
export type { TextFieldProps }
