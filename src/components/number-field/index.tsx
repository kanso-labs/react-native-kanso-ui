import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  BlurEvent,
  StyleProp,
  TextInput,
  TextInputProps,
  TextInputSubmitEditingEvent,
  ViewStyle,
} from 'react-native'

import { useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'

// oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
import type { FieldVariant } from '../../field'
import type { ValidationResult } from '../../form'
import type { IconStyle, KansoIconStep } from '../../glyphs/icon-style'
import type { NumberFieldState } from '../../number/state'
import type { ResolvedTheme } from '../../theme/scope'

import {
  describedBy,
  disabledContentOf,
  FieldBox,
  fieldBoxInsets,
  FieldInput,
  FieldMessage,
  useFieldFocus,
  warnFieldDeprecations,
} from '../../field'
import { useFieldValidation } from '../../form'
import { MinusGlyph, PlusGlyph } from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { messagesFor } from '../../i18n'
import { useLocaleOf } from '../../i18n/provider'
import { keyboardFor } from '../../number/keyboard'
import { useNumberFieldState } from '../../number/state'
import { usePressFeedback } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { IconButton } from '../icon-button'

// kanso-ui's NumberField: Kanso's text field holding a number, drawn through
// the field chrome in src/field as TextField is, with the value in the mono
// face and tabular figures by default and two steppers at the box's end.
// Kanso has no page of its own for it, so it takes TextField's metrics and
// states, and its steppers take Kanso's icon button colours and layers: an
// `ink` glyph at Kanso's 20dp over `ink` layers at 8%, 10% and 12%, drawn
// once, with Kanso's `focus-ring` inside the stepper, and the glyph at 38%
// where the value cannot step further.
//
// The steppers come in web's two layouts. Stacked, the plus over the minus,
// they are a column flush with the box's end inside its border, and with
// its outer top and bottom, each half of the box's height and 32dp wide, 8dp
// past the end of the value. Side by side, they are extra-small icon buttons,
// 8dp apart and 12dp from the end where Kanso puts a field's icons, centred
// on the box.
// Either way a tap steps once, on release, and a hold keeps stepping until
// the press ends or the value reaches its bound, as React Aria's steppers do
// for a touch, and the box shows focus while a stepper has it, as web's does.
//
// **The stacked pair departs from Kanso's 48dp target**, as web's does, and
// it is the layout rather than an oversight. The box is 48dp tall, so two
// 48dp targets inside it would overlap across most of their height, and a
// press in the overlap would go to whichever came last rather than to the
// glyph under the finger. Stepping up when a reader meant to step down is
// worse than a target that is short. So each stepper's target is half the
// box, at least 32 by 24, past WCAG 2.2 AA's least target of 24 by 24: the
// column reaches over the box's top and bottom border, and each stepper pads
// its outer edge by the border's width, so what it draws, its layers and its
// ring, stays inside the border, 23dp tall, or 22 under an error's 2dp
// border. The target is the stepper's own box rather than a `hitSlop` past
// it, since Android delivers no touch outside a view's parent. A touch-first
// layout that wants Kanso's whole 48dp has `steppers="horizontal"`, where
// each is an extra-small icon button with the target its own.
//
// The value is React Stately's, through src/number: a keystroke is kept only
// where the text could still become a number in the field's locale and
// format, and the text is read, clamped to the range, snapped to the step
// and written back formatted when the field loses focus or the return key is
// pressed, as web's is on blur and Enter. The keyboard is the one that types
// what the field takes: a minus where the range reaches below zero, and a
// decimal separator where the format shows a fraction. On iOS a minus is on
// the numbers and punctuation keyboard alone, so a field that takes one gets
// that.
//
// **The locale is the `I18nProvider`'s**, as web reads it from React Aria's,
// unless the `locale` prop names another, and the device's under neither. It
// decides how the value is written and read, so a field in a German app reads
// "1.234,5" as 1234.5.
//
// A stepper press is announced on iOS and Android, by the value it leaves,
// since VoiceOver and TalkBack stay on the stepper rather than reading the
// field again.

type NumberFieldProps = Omit<
  TextInputProps,
  | 'accessibilityHint'
  | 'accessibilityLabel'
  | 'aria-disabled'
  | 'aria-label'
  | 'autoComplete'
  | 'autoCorrect'
  | 'children'
  | 'cursorColor'
  | 'defaultValue'
  | 'editable'
  | 'inputMode'
  | 'keyboardType'
  | 'maxLength'
  | 'multiline'
  | 'numberOfLines'
  | 'onChange'
  | 'onChangeText'
  | 'placeholder'
  | 'placeholderTextColor'
  | 'readOnly'
  | 'selectionColor'
  | 'spellCheck'
  | 'style'
  | 'underlineColorAndroid'
  | 'value'
> & {
  /**
   * The name of the stepper that lowers the value, for a screen reader. Left
   * out, it is the name React Aria gives web's in the `I18nProvider`'s
   * locale, or the device's outside one, around the field's own label:
   * "Decrease Label" in English.
   */
  readonly decrementLabel?: string
  /** The value the field opens with, when it keeps its own. */
  readonly defaultValue?: number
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
   * what `validate` and the form say, and holds a `native` form back.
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
   * How the value is written and read: a currency, a percentage, a unit, a
   * number of fraction digits. It also decides what can be typed.
   */
  readonly formatOptions?: Intl.NumberFormatOptions
  /**
   * The name of the stepper that raises the value, for a screen reader. Left
   * out, it is the name React Aria gives web's in the `I18nProvider`'s
   * locale, or the device's outside one, around the field's own label:
   * "Increase Label" in English.
   */
  readonly incrementLabel?: string
  /**
   * A ref to the field's own `TextInput`, which is what a call site moves
   * focus to, after a server's error, say. `ref` is the field as a whole.
   */
  readonly inputRef?: Ref<ComponentRef<typeof TextInput>>
  /**
   * Draws the field disabled: it takes no focus, no input and no steps.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Shows the value and takes focus, but takes no input and no steps.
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
   * What the field is for, and the name a screen reader reads for it.
   * Required, since a field with no label is a box nobody can name.
   */
  readonly label: string
  /**
   * The BCP 47 locale the value is written and read in. Defaults to the
   * `I18nProvider`'s, or the device's outside one.
   */
  readonly locale?: string
  /** The highest value the field takes. A committed value is clamped to it. */
  readonly maxValue?: number
  /** The lowest value the field takes. A committed value is clamped to it. */
  readonly minValue?: number
  /**
   * The name the value is submitted under by the `Form` around the field,
   * and the key its `validationErrors` reach the field by. The form submits
   * the number written out, such as `1234.5`, and `''` for an empty field.
   */
  readonly name?: string
  /**
   * Renders the value in the mono face with tabular figures, for amounts and
   * other numbers meant to be compared down a column. On by default, since a
   * number field holds nothing else.
   * @default true
   */
  readonly numeric?: boolean
  /**
   * Called with the committed value, once it is read from what was typed or
   * stepped to. `NaN` is an empty field.
   */
  readonly onChange?: (value: number) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The amount the steppers move the value by, and the multiple of it, from
   * `minValue`, that a committed value snaps to.
   */
  readonly step?: number
  /**
   * How the two steppers sit at the end of the box: stacked, the plus over
   * the minus, flush with the box's edge, or side by side as extra-small
   * icon buttons.
   * @default 'vertical'
   */
  readonly steppers?: 'horizontal' | 'vertical'
  /** Positions and sizes the field as a whole. */
  readonly style?: StyleProp<ViewStyle>
  /**
   * Checks the value, `NaN` for an empty field, and returns its problem in
   * words, or several, where there is one, and `true`, `null` or `undefined`
   * where there is none. Under the default `aria` validation the error shows
   * as the value changes; inside a `native` form it shows once a submission
   * is tried, or once the field loses focus after an edit, and holds the form
   * back.
   */
  readonly validate?: (value: number) => ValidationResult
  /** The value, when the call site keeps it. `NaN` is an empty field. */
  readonly value?: number
  /**
   * Which of Material Design's two text fields to draw. Kanso has one, a
   * bordered box, which both values draw, so this changes nothing and warns
   * in development.
   * @deprecated Kanso has one field, a bordered box; leave the prop out.
   */
  // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop names the deprecated type
  readonly variant?: FieldVariant
}

// What a stepper hands its control so a tap steps once and a hold keeps
// stepping.
type Spin = {
  readonly onPress: () => void
  readonly onPressIn: () => void
  readonly onPressOut: () => void
}

type StepperProps = Spin & {
  readonly 'aria-label': string
  readonly border: number
  readonly children: ReactNode
  readonly isDisabled: boolean
  readonly onBlur: () => void
  readonly onFocus: () => void
  readonly place: 'bottom' | 'top'
}

type SteppersProps = {
  readonly canDecrement: boolean
  readonly canIncrement: boolean
  readonly decrementLabel: string
  readonly incrementLabel: string
  readonly inline: boolean
  readonly invalid: boolean
  readonly onBlur: () => void
  readonly onDecrement: () => void
  readonly onFocus: () => void
  readonly onIncrement: () => void
}

// A stacked stepper's width, and the glyph it draws: Kanso's 20dp icon. The
// width is drawn here rather than taken from a button, since the smallest
// icon button is 32dp tall and two of those do not fit the column.
const STEPPER_WIDTH = 32
const GLYPH_SIZE = 'kansoIconMd' satisfies KansoIconStep

// How long a stepper is held before it starts stepping on its own, and how
// often it steps after that: React Aria's timings for a stepper held by
// touch.
const SPIN_DELAY = 600
const SPIN_INTERVAL = 60

const stylesOf = themedStyles(({ radii, spacing }) =>
  StyleSheet.create({
    // One stacked stepper's target: half the column, over the box's border.
    //
    // The target is what takes focus, and its face draws the ring, so a
    // browser's own ring round the whole target would be a second treatment
    // for one focus, over the box's border. Solid as well as no width: a
    // browser's ring is the `auto` style, which ignores the width.
    stepper: {
      flexBasis: 0,
      flexGrow: 1,
      outlineStyle: 'solid',
      outlineWidth: 0,
      width: STEPPER_WIDTH,
    },
    // The column takes the box's end corners, inside its 1dp border.
    stepperBottom: {
      borderBottomEndRadius: radii.kansoMd - 1,
    },
    // What a stacked stepper draws, inside the box's border: its layers, its
    // ring and its glyph in the middle.
    stepperFace: {
      alignItems: 'center',
      flexGrow: 1,
      justifyContent: 'center',
    },
    // The ring inside the stepper, as web draws it, since outside it would
    // fall over the box's edge and the other stepper.
    stepperRing: {
      outlineOffset: -2,
    },
    // Stacked: the column reaches out of the box's padding to sit flush with
    // its end inside the border, and over the border at its top and bottom,
    // 8dp after the value rather than the box's 12. The reach is worked out
    // where it renders, since an error's border takes a pixel of the padding.
    steppers: {
      alignSelf: 'stretch',
      flexDirection: 'column',
      marginStart: spacing.kansoSm - spacing.kansoMd,
    },
    // Side by side: 8dp apart, which is how far each button's target reaches
    // past it, and 12dp from the box's outer end, where Kanso puts a field's
    // icons, centred on the box and taking no more of its height than the
    // value's line. The margins are worked out where they render, since the
    // line follows the device's text size.
    steppersInline: {
      alignSelf: 'center',
      flexDirection: 'row',
      gap: spacing.kansoSm,
      marginStart: spacing.kansoSm - spacing.kansoMd,
    },
    stepperTop: {
      borderTopEndRadius: radii.kansoMd - 1,
    },
  }),
)

// The field's own blur handling, then the call site's.
function blurThen(
  onBlur: () => void,
  then: ((event: BlurEvent) => void) | undefined,
) {
  return (event: BlurEvent) => {
    onBlur()
    then?.(event)
  }
}

// Reads the text as the field's value, then hands the event on.
function commitBefore<Event>(
  state: NumberFieldState,
  handler: ((event: Event) => void) | undefined,
) {
  return (event: Event) => {
    state.commit()
    handler?.(event)
  }
}

// The text typed, kept only where it could still become a number, and
// reported to the field's validation as an edit.
function editInto(state: NumberFieldState, onEdit: () => void) {
  return (text: string) => {
    if (state.validate(text)) {
      state.setInputValue(text)
      onEdit()
    }
  }
}

function glyphOf(color: string, sizing: ResolvedTheme['sizing']): IconStyle {
  return { color, size: sizing[GLYPH_SIZE] }
}

// The margins that give the steppers their place: above and below, and at
// the box's end.
function marginsOf(vertical: number, end: number): ViewStyle {
  return { marginEnd: end, marginVertical: vertical }
}

/**
 * A labelled number input with steppers, Kanso's text field holding a
 * number. Pass `value` with `onChange` to control it, or `defaultValue` to
 * let it keep its own; `onChange` is handed the committed number, `NaN` for
 * an empty field. `minValue`, `maxValue` and `step` shape it, and
 * `formatOptions` says how it reads, in `locale`: a currency, a percentage,
 * a unit.
 *
 * React Native's own `TextInput` props, the return key among them, reach the
 * control; `style` and `ref` are the field as a whole, and `inputRef` the
 * control.
 *
 * ```tsx
 * <NumberField defaultValue={1234.5} label="Label" />
 * ```
 */
function NumberField({
  decrementLabel,
  defaultValue,
  description,
  error,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  floatingLabel,
  formatOptions,
  incrementLabel,
  inputRef,
  isDisabled = false,
  isReadOnly = false,
  isRequired = false,
  label,
  locale,
  maxValue,
  minValue,
  name,
  numeric = true,
  onBlur,
  onChange,
  onFocus,
  onSubmitEditing,
  ref,
  returnKeyType = 'done',
  step,
  steppers = 'vertical',
  style,
  validate,
  value,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  variant,
  ...props
}: NumberFieldProps) {
  const id = useId()
  const control = useRef<ComponentRef<typeof TextInput>>(null)
  const writtenIn = useLocaleOf(locale)
  const state = useNumberFieldState({
    defaultValue,
    formatOptions,
    isDisabled,
    isReadOnly,
    locale: writtenIn,
    maxValue,
    minValue,
    onChange,
    step,
    value,
  })
  const empty = Number.isNaN(state.numberValue)
  const validation = useFieldValidation({
    control,
    error,
    isDisabled,
    isEmpty: empty,
    isReadOnly,
    isRequired,
    name,
    submitted: empty ? '' : String(state.numberValue),
    validate,
    value: state.numberValue,
  })
  const shownError = validation.error
  const focus = useFieldFocus({
    onBlur: commitBefore<BlurEvent>(state, blurThen(validation.onBlur, onBlur)),
    onFocus,
  })
  const announced = useStepAnnouncement(state.inputValue)
  // The box is focused while focus is anywhere in it, a stepper's included,
  // as web's is through `:focus-within`.
  const [stepperFocused, setStepperFocused] = useState(false)

  warnFieldDeprecations('NumberField', floatingLabel, variant)

  useImperativeHandle<
    ComponentRef<typeof TextInput> | null,
    ComponentRef<typeof TextInput> | null
  >(inputRef, () => control.current, [])

  return (
    <View ref={ref} style={style}>
      <FieldBox
        control={control}
        end={steppersOf({
          canDecrement: state.canDecrement,
          canIncrement: state.canIncrement,
          decrementLabel:
            decrementLabel ??
            messagesFor(writtenIn).decrease.replace('{label}', label),
          incrementLabel:
            incrementLabel ??
            messagesFor(writtenIn).increase.replace('{label}', label),
          inline: steppers === 'horizontal',
          invalid: shownError !== undefined,
          onBlur: () => {
            setStepperFocused(false)
          },
          onDecrement: announced(stepThen(state.decrement, validation.onEdit)),
          onFocus: () => {
            setStepperFocused(true)
          },
          onIncrement: announced(stepThen(state.increment, validation.onEdit)),
        })}
        isDisabled={isDisabled}
        isFocused={focus.focused || stepperFocused}
        isInvalid={shownError !== undefined}
        isReadOnly={isReadOnly}
        isRequired={isRequired}
        label={label}
      >
        <FieldInput
          {...props}
          {...focus.handlers}
          aria-label={label}
          autoComplete="off"
          autoCorrect={false}
          described={describedBy(id, { description, error: shownError })}
          editable={!isDisabled && !isReadOnly}
          keyboardType={keyboardFor(writtenIn, formatOptions, minValue)}
          numeric={numeric}
          onChangeText={editInto(state, validation.onEdit)}
          onSubmitEditing={commitBefore<TextInputSubmitEditingEvent>(
            state,
            onSubmitEditing,
          )}
          ref={control}
          returnKeyType={returnKeyType}
          spellCheck={false}
          value={state.inputValue}
        />
      </FieldBox>
      <FieldMessage
        description={description}
        error={shownError}
        id={id}
        isDisabled={isDisabled}
      />
    </View>
  )
}

/**
 * One of the stacked pair: half the column, its outer edge over the box's
 * `border`, and inside that Kanso's `ink` glyph, and its layers and ring, the
 * ring inside it. Disabled at the end of the range, where the glyph fades to
 * Kanso's 38%.
 */
function Stepper({
  'aria-label': ariaLabel,
  border,
  children,
  isDisabled,
  onBlur,
  onFocus,
  onPress,
  onPressIn,
  onPressOut,
  place,
}: StepperProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const { colors } = theme
  const corner = place === 'top' ? styles.stepperTop : styles.stepperBottom
  const feedback = usePressFeedback({
    color: colors.ink,
    corners: corner,
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onPressIn,
    onPressOut,
  })

  return (
    <Pressable
      {...feedback.handlers}
      aria-label={ariaLabel}
      disabled={isDisabled}
      onPress={onPress}
      role="button"
      style={composeStyles<ViewStyle>(
        styles.stepper,
        place === 'top' ? { paddingTop: border } : { paddingBottom: border },
      )}
    >
      <View
        style={composeStyles<ViewStyle>(
          styles.stepperFace,
          corner,
          feedback.ring,
          feedback.ring === undefined ? undefined : styles.stepperRing,
        )}
      >
        {feedback.layer}
        <IconStyleContext
          value={glyphOf(
            isDisabled ? disabledContentOf(theme) : colors.ink,
            theme.sizing,
          )}
        >
          {children}
        </IconStyleContext>
      </View>
    </Pressable>
  )
}

/**
 * The two steppers at the box's end, stacked or side by side, each
 * disabled where it would not move the value.
 */
function Steppers({
  canDecrement,
  canIncrement,
  decrementLabel,
  incrementLabel,
  inline,
  invalid,
  onBlur,
  onDecrement,
  onFocus,
  onIncrement,
}: SteppersProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const { fontScale } = useWindowDimensions()
  const { sizing, spacing, typography } = theme
  const insets = fieldBoxInsets(theme, invalid)
  const up = useSpin(onIncrement, canIncrement)
  const down = useSpin(onDecrement, canDecrement)

  if (inline) {
    return (
      <View
        style={composeStyles<ViewStyle>(
          styles.steppersInline,
          marginsOf(
            (typography.tBodyLineHeight * fontScale - sizing.kansoControlSm) /
              2,
            spacing.kansoMd - insets.border - insets.inline,
          ),
        )}
      >
        <IconButton
          {...down}
          aria-label={decrementLabel}
          isDisabled={!canDecrement}
          onBlur={onBlur}
          onFocus={onFocus}
          size="xs"
        >
          <MinusGlyph />
        </IconButton>
        <IconButton
          {...up}
          aria-label={incrementLabel}
          isDisabled={!canIncrement}
          onBlur={onBlur}
          onFocus={onFocus}
          size="xs"
        >
          <PlusGlyph />
        </IconButton>
      </View>
    )
  }

  return (
    <View
      style={composeStyles<ViewStyle>(
        styles.steppers,
        marginsOf(-insets.block - insets.border, -insets.inline),
      )}
    >
      <Stepper
        {...up}
        aria-label={incrementLabel}
        border={insets.border}
        isDisabled={!canIncrement}
        onBlur={onBlur}
        onFocus={onFocus}
        place="top"
      >
        <PlusGlyph />
      </Stepper>
      <Stepper
        {...down}
        aria-label={decrementLabel}
        border={insets.border}
        isDisabled={!canDecrement}
        onBlur={onBlur}
        onFocus={onFocus}
        place="bottom"
      >
        <MinusGlyph />
      </Stepper>
    </View>
  )
}

// The steppers as the box's end, built by a call rather than written at the
// prop, which is what react-perf's no-jsx-as-prop is after.
function steppersOf(props: SteppersProps) {
  return <Steppers {...props} />
}

/**
 * A stepper's press handlers: a tap steps once, when it is released, and a
 * hold keeps stepping, from `SPIN_DELAY` on and every `SPIN_INTERVAL` after,
 * until the press ends or the value reaches its bound. A hold steps nothing
 * more on release, and a press the finger slides off steps nothing at all,
 * as React Aria's stepper does for a touch.
 */
// A stepper's step, reported to the field's validation as an edit.
function stepThen(step: () => void, onEdit: () => void) {
  return () => {
    step()
    onEdit()
  }
}

function useSpin(step: () => void, canStep: boolean): Spin {
  // The step and whether it can move, as of the last render, since a hold
  // steps from timers that outlive the render that started them.
  const latest = useRef({ canStep, step })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const spun = useRef(false)

  useEffect(() => {
    latest.current = { canStep, step }
  })
  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )

  const tick = () => {
    if (!latest.current.canStep) {
      return
    }
    spun.current = true
    latest.current.step()
    timer.current = setTimeout(tick, SPIN_INTERVAL)
  }

  return {
    onPress: () => {
      if (!spun.current) {
        latest.current.step()
      }
    },
    onPressIn: () => {
      clearTimeout(timer.current)
      spun.current = false
      timer.current = setTimeout(tick, SPIN_DELAY)
    },
    onPressOut: () => {
      clearTimeout(timer.current)
    },
  }
}

/**
 * Says the field's text after a stepper press, once the field has written
 * it, on iOS and Android, where the screen reader stays on the stepper.
 * Wrap each step in what it returns.
 */
function useStepAnnouncement(text: string) {
  const pending = useRef(false)

  useEffect(() => {
    if (pending.current) {
      pending.current = false
      AccessibilityInfo.announceForAccessibility(text)
    }
  }, [text])

  return (step: () => void) => () => {
    pending.current = Platform.OS === 'ios' || Platform.OS === 'android'
    step()
  }
}

export { NumberField }
export type { NumberFieldProps }
