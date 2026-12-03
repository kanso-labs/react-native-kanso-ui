import type { ComponentRef, ReactNode, Ref, RefObject } from 'react'
import type {
  StyleProp,
  TextInput,
  TextInputKeyPressEvent,
  TextInputProps,
  TextInputSubmitEditingEvent,
  ViewStyle,
} from 'react-native'

import {
  use,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'

import type { AutocompleteValue } from '../../autocomplete'
import type { ValidationResult } from '../../form'
import type { IconStyle, KansoIconStep } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import { AutocompleteContext } from '../../autocomplete'
import {
  describedBy,
  disabledContentOf,
  FieldInputScope,
  FieldMessage,
  FieldStates,
  ScopedFieldInput,
  useFieldFocus,
  useIncreasedContrast,
} from '../../field'
import { useFieldValidation } from '../../form'
import { CloseGlyph, SearchGlyph } from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { useMessages } from '../../i18n/provider'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { IconButton } from '../icon-button'

// kanso-ui's SearchField: Kanso's search pill, `k-search`, rather than the
// box the other fields share. 48dp tall, on `surface-sunken`, the pill
// corner, 16dp of padding at either end and 10dp between its parts. The
// search icon is Kanso's 20dp `search` in `ink-muted`, decorative; the value
// is `t-body` in `ink` and the placeholder `ink-muted`, as every field's are;
// and Clear search is the extra-small icon button, 32dp around a 20dp
// `close`, shown only while there is text, its target reaching Kanso's 48dp.
// The pill follows its own width up to 720dp, as web's does, and grows by as
// much as the value's line does at the device's text size. A press anywhere
// on it focuses the control, as a press anywhere on a field's box does.
//
// The states are Kanso's page's. A pointer over it, or a press on it, draws
// nothing, as web's changes only the cursor. Focus rings the whole pill, 2dp
// of `focus-ring` 2dp outside it, since the pill is the control people see;
// the fill does not change. Disabled fades the icon, the value and the
// placeholder to Kanso's disabled `ink` at 38%.
//
// **The fill is a recess, not a 3:1 boundary**, and that is Kanso's page
// rather than an oversight, as web records: `surface-sunken` on `paper` is a
// soft step, about 1.1:1 in light and 1.2:1 in dark. WCAG 2.2's 1.4.11 asks
// 3:1 of the visual information needed to identify a control, and the pill's
// edge is not that here: the search icon, at 3:1 or better in every scheme,
// and the placeholder, at 4.5:1, identify it as a field, which is why the
// icon is never dropped; the label names it to a screen reader, and focus
// draws the 2dp ring, which does hold 3:1. Where the person has asked the
// system for more contrast, Android's high-contrast text, iOS's darker
// system colours or a browser's forced colours, the pill draws a 1dp `ink`
// border, so it keeps an edge there.
//
// Kanso's page names no error state, so an invalid pill takes TextField's: a
// 2dp `critical` border inside the pill, with the message and its `error`
// icon under it. The padding gives the border's width back, so the icon and
// the text stay still.
//
// The label is the control's name and is never drawn, since the pill has no
// place for one: the placeholder is what a person reads.

type SearchBarProps = {
  /** The field's input, between the magnifier and the clear button. */
  readonly children: ReactNode
  readonly clearLabel: string
  /** The control a press on the pill, or on the clear button, focuses. */
  readonly control: RefObject<ComponentRef<typeof TextInput> | null>
  readonly isDisabled: boolean
  readonly isFocused: boolean
  readonly isInvalid: boolean
  readonly isRequired: boolean
  /** Empties the field, from the clear button. */
  readonly onClear: () => void
  /** Whether the field holds anything, which shows the clear button. */
  readonly showsClear: boolean
}

type SearchFieldProps = Omit<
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
  | 'returnKeyType'
  | 'role'
  | 'selectionColor'
  | 'style'
  | 'underlineColorAndroid'
  | 'value'
> & {
  /**
   * The name of the button that clears the field, for a screen reader.
   * Left out, it is the name React Aria gives web's in the `I18nProvider`'s
   * locale, or the device's outside one, "Clear search" in English.
   */
  readonly clearLabel?: string
  /**
   * The value the field opens with, when it keeps its own. Inside an
   * `Autocomplete` the autocomplete's is read instead.
   */
  readonly defaultValue?: string
  /**
   * A hint shown under the pill. Replaced by `error` when there is one, so the
   * two never stack.
   */
  readonly description?: string
  /**
   * The problem with the current value, in words. Its presence is what puts
   * the field in its error state: the message, the error border,
   * and the invalid state a screen reader reads all follow from it. The line
   * under the pill arrives with the message, so the field grows when this
   * does, unless it is inside a `Form`, which keeps the line drawn. It wins
   * over what `validate` and the form say, and holds a `native` form back.
   */
  readonly error?: string
  /**
   * A ref to the field's own `TextInput`, which is what a call site moves
   * focus to. `ref` is the field as a whole.
   */
  readonly inputRef?: Ref<ComponentRef<typeof TextInput>>
  /**
   * Draws the field disabled: it takes no focus and no input, and its clear
   * button no press.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Whether the field has to be filled in, which a screen reader reads: on
   * the web from `aria-required`, and on iOS and Android as a word after the
   * field's name, since neither has a required state. Inside a `native` form, an empty one holds the submission back and shows
   * its error once a submission is tried. The pill draws no label, so there
   * is no asterisk to show it.
   * @default false
   */
  readonly isRequired?: boolean
  /**
   * What the field searches, for a screen reader. The pill draws no label, so
   * this is read and never shown; `placeholder` is what is seen.
   */
  readonly label: string
  /**
   * The name the value is submitted under by the `Form` around the field,
   * and the key its `validationErrors` reach the field by.
   */
  readonly name?: string
  /** Called with the new value as it is edited, and with `''` once cleared. */
  readonly onChange?: (value: string) => void
  /** Called once the field is emptied, from its clear button or Escape. */
  readonly onClear?: () => void
  /** Called with the value when the keyboard's search key submits it. */
  readonly onSubmit?: (value: string) => void
  /** The supporting text in the empty pill, which is what a person reads. */
  readonly placeholder?: string
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Positions and sizes the field as a whole. */
  readonly style?: StyleProp<ViewStyle>
  /**
   * Checks the value, and returns its problem in words, or several, where
   * there is one, and `true`, `null` or `undefined` where there is none.
   * Under the default `aria` validation the error shows as the value
   * changes; inside a `native` form it shows once a submission is tried, or
   * once the field loses focus after an edit, and holds the form back.
   */
  readonly validate?: (value: string) => ValidationResult
  /**
   * The value, when the call site keeps it. Inside an `Autocomplete` the
   * autocomplete's `inputValue` is read instead.
   */
  readonly value?: string
}

// Kanso's 20dp icon, which the search icon is drawn at.
const ICON_SIZE = 'kansoIconMd' satisfies KansoIconStep

// The widest web draws the pill.
const MAX_WIDTH = 720

// How far the focus ring sits outside the pill: Kanso's 2dp, wider than a
// field's 1dp, as web's `kansoRingWithin` draws it.
const RING_OFFSET = 2
const RING_WIDTH = 2

// The pill's edge where the system asks for more contrast, and its error.
const CONTRAST_BORDER = 1
const ERROR_BORDER = 2

const stylesOf = themedStyles(({ colors, radii, spacing, stateLayerOpacity }) =>
  StyleSheet.create({
    bar: {
      alignItems: 'center',
      backgroundColor: colors.surfaceSunken,
      borderColor: 'transparent',
      borderRadius: radii.kansoPill,
      borderWidth: 0,
      flexDirection: 'row',
      // 10dp between the icon, the value and the clear button.
      gap: spacing.kansoSm + spacing.kanso2xs,
      maxWidth: MAX_WIDTH,
      paddingHorizontal: spacing.kansoLg,
    },
    barContrast: {
      borderColor: colors.ink,
      borderWidth: CONTRAST_BORDER,
      paddingHorizontal: spacing.kansoLg - CONTRAST_BORDER,
    },
    // A disabled pill under more contrast keeps its edge, faded with the
    // rest of it, so it is not drawn exactly like one that can be typed into.
    barContrastDisabled: {
      borderColor: withOpacity(
        colors.ink,
        stateLayerOpacity.kansoDisabledContent,
      ),
    },
    // TextField's error: 2dp of `critical`, the padding less the border so
    // nothing inside moves. A disabled pill is never drawn invalid.
    barError: {
      borderColor: colors.critical,
      borderWidth: ERROR_BORDER,
      paddingHorizontal: spacing.kansoLg - ERROR_BORDER,
    },
    // Focus: the ring 2dp outside the pill. An outline rather than a border,
    // so it moves nothing.
    barFocused: {
      outlineColor: colors.focusRing,
      outlineOffset: RING_OFFSET,
      outlineStyle: 'solid',
      outlineWidth: RING_WIDTH,
    },
    // The extra-small button is 32dp, so it stays inside the 48dp pill, and
    // its target reaches the pill's height.
    clear: {
      flexShrink: 0,
    },
  }),
)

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

// Empties the field from its button, and hands focus back to the control, so
// the next keyword is typed straight in.
function clearFrom(
  onClear: () => void,
  control: RefObject<ComponentRef<typeof TextInput> | null>,
) {
  return () => {
    onClear()
    control.current?.focus()
  }
}

// Empties the field: the value goes, its validation is told it was edited,
// and the call site is told twice over, as a change and as a clear.
function clearInto(
  setOwn: (value: string) => void,
  onChange: ((value: string) => void) | undefined,
  onClear: (() => void) | undefined,
  onEdit: () => void,
) {
  return () => {
    setOwn('')
    onEdit()
    onChange?.('')
    onClear?.()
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

function focusOf(control: RefObject<ComponentRef<typeof TextInput> | null>) {
  return () => {
    control.current?.focus()
  }
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[ICON_SIZE] }
}

// Escape empties a field that holds anything, from a hardware keyboard or
// under React Native Web, as it does web's. The call site's own handler is
// called after.
function keyInto(
  clear: (() => void) | undefined,
  onKeyPress: TextInputProps['onKeyPress'],
) {
  return (event: TextInputKeyPressEvent) => {
    if (clear !== undefined && event.nativeEvent.key === 'Escape') {
      clear()
    }
    onKeyPress?.(event)
  }
}

function minHeightOf(minHeight: number): ViewStyle {
  return { minHeight }
}

// Inside an Autocomplete, an edit reaches it as well as the call site, which
// is what makes the list under the field narrow as it is typed into.
function reportTo(
  autocomplete: AutocompleteValue | null,
  onChange: ((value: string) => void) | undefined,
) {
  if (autocomplete === null) {
    return onChange
  }

  return (value: string) => {
    autocomplete.setInputValue(value)
    onChange?.(value)
  }
}

/**
 * The pill around the control: the search icon at the start and the clear
 * button at the end, the ring while focused, and the error's border. A press
 * anywhere on it focuses the control.
 */
function SearchBar({
  children,
  clearLabel,
  control,
  isDisabled,
  isFocused,
  isInvalid,
  isRequired,
  onClear,
  showsClear,
}: SearchBarProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const { fontScale } = useWindowDimensions()
  const { colors, sizing, typography } = theme
  const contrast = useIncreasedContrast()

  return (
    <Pressable
      accessible={false}
      disabled={isDisabled}
      focusable={false}
      onPress={focusOf(control)}
      style={composeStyles<ViewStyle>(
        styles.bar,
        contrast ? styles.barContrast : undefined,
        contrast && isDisabled ? styles.barContrastDisabled : undefined,
        isInvalid && !isDisabled ? styles.barError : undefined,
        isFocused && !isDisabled ? styles.barFocused : undefined,
        minHeightOf(
          sizing.kansoControlLg + typography.tBodyLineHeight * (fontScale - 1),
        ),
      )}
    >
      <IconStyleContext
        value={iconStyleOf(
          isDisabled ? disabledContentOf(theme) : colors.inkMuted,
          theme.sizing,
        )}
      >
        <SearchGlyph />
      </IconStyleContext>
      <FieldStates
        isDisabled={isDisabled}
        isInvalid={isInvalid}
        isRequired={isRequired}
      >
        {children}
      </FieldStates>
      {showsClear ? (
        <IconButton
          aria-label={clearLabel}
          isDisabled={isDisabled}
          onPress={clearFrom(onClear, control)}
          size="xs"
          style={styles.clear}
        >
          <CloseGlyph />
        </IconButton>
      ) : null}
    </Pressable>
  )
}

/**
 * A search bar: a keyword typed into a pill, submitted with the keyboard's
 * search key and cleared with its button. Pass `value` with `onChange` to
 * control it, or `defaultValue` to let it keep its own; `onSubmit` is handed
 * the value when the search key is pressed, and `onClear` is called when the
 * field is emptied.
 *
 * The pill is Kanso's search pill rather than the box the other fields share;
 * the control and the line under it are the field chrome in `src/field`.
 * React Native's own `TextInput` props reach the control; `style` and `ref`
 * are the field as a whole, and `inputRef` the control. Inside an
 * `Autocomplete`, the field shows what the autocomplete holds and reports
 * each edit to it, which filters the list beside it.
 *
 * ```tsx
 * <SearchField label="Label" placeholder="Supporting text" />
 * ```
 */
function SearchField({
  clearLabel: ownClearLabel,
  defaultValue = '',
  description,
  error,
  inputRef,
  isDisabled = false,
  isRequired = false,
  label,
  name,
  onBlur,
  onChange,
  onClear,
  onFocus,
  onKeyPress,
  onSubmit,
  onSubmitEditing,
  ref,
  style,
  validate,
  value,
  ...props
}: SearchFieldProps) {
  const messages = useMessages()
  const clearLabel = ownClearLabel ?? messages.clearSearch
  const id = useId()
  const control = useRef<ComponentRef<typeof TextInput>>(null)
  const autocomplete = use(AutocompleteContext)
  const [own, setOwn] = useState(defaultValue)
  const current = autocomplete?.inputValue ?? value ?? own
  const report = useMemo(
    () => reportTo(autocomplete, onChange),
    [autocomplete, onChange],
  )
  const validation = useFieldValidation({
    control,
    error,
    isDisabled,
    isEmpty: current === '',
    isReadOnly: false,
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
  // In a memo rather than left to the React Compiler, which rebuilds a
  // function handed on to a call as often as that call's own inputs change:
  // handed to the Escape handler, which follows the value, it gave the clear
  // button a new press handler on every keystroke. `report` is in one for
  // the same reason, since this is built from it.
  const clear = useMemo(
    () => clearInto(setOwn, report, onClear, validation.onEdit),
    [report, onClear, validation.onEdit],
  )
  const shownError = validation.error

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
        described={describedBy(id, { description, error: shownError })}
        editable={!isDisabled}
        onChangeText={editInto(setOwn, report, validation.onEdit)}
        onKeyPress={keyInto(
          current === '' || isDisabled ? undefined : clear,
          onKeyPress,
        )}
        onSubmitEditing={submitInto(current, onSubmit, onSubmitEditing)}
        ref={control}
        returnKeyType="search"
        role="searchbox"
        value={current}
      >
        <SearchBar
          clearLabel={clearLabel}
          control={control}
          isDisabled={isDisabled}
          isFocused={focus.focused}
          isInvalid={shownError !== undefined}
          isRequired={isRequired}
          onClear={clear}
          showsClear={current !== ''}
        >
          <ScopedFieldInput />
        </SearchBar>
      </FieldInputScope>
      <FieldMessage
        description={description}
        error={shownError}
        id={id}
        isDisabled={isDisabled}
      />
    </View>
  )
}

// Hands the value to `onSubmit` when the keyboard's search key is pressed,
// and the event to the call site's own handler after.
function submitInto(
  value: string,
  onSubmit: ((value: string) => void) | undefined,
  onSubmitEditing: TextInputProps['onSubmitEditing'],
) {
  return (event: TextInputSubmitEditingEvent) => {
    onSubmit?.(value)
    onSubmitEditing?.(event)
  }
}

export { SearchField }
export type { SearchFieldProps }
