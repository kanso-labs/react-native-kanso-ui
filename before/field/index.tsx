import type { ComponentRef, ReactNode, Ref, RefObject } from 'react'
import type {
  HostInstance,
  LayoutChangeEvent,
  StyleProp,
  TextInputProps,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import {
  createContext,
  use,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  AccessibilityInfo,
  I18nManager,
  Text as NativeText,
  Platform,
  Pressable,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native'

import type { Focusable } from '../form'
import type { IconStyle, KansoIconStep } from '../glyphs/icon-style'
import type { ResolvedTheme } from '../theme/scope'

import { useInsideForm } from '../form'
import { ErrorGlyph } from '../glyphs'
import { IconStyleContext } from '../glyphs/icon-style'
import { limitFor } from '../i18n'
import { useLocaleOf, useMessages } from '../i18n/provider'
import { formatCount } from '../number/count'
import { withOpacity } from '../theme/color'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useFontFamily } from '../typography/fonts'
import { useTypeRole, useWeightFace } from '../typography/roles'
import { BORDER, BORDER_ERROR, fieldStylesOf } from './styles'

// The chrome every field shares, as on web: the label above the box, the box
// with the control inside it, and the line of supporting text under it.
// Each field is the parts it renders inside a root of its own, and these are
// not exported from the package.
//
// **It is Kanso's field**, `k-field`, as its TextField and Select pages draw
// it and web's src/field draws it: the label above the box in `t-label` and
// `ink-muted`, always visible and wrapping rather than cut short; one box, 48dp
// on `kanso-surface` with a 1dp `outline` border and Kanso's `radius-md`; the
// value in `t-body` and `ink`, the placeholder in `ink-muted`; and the line
// under the box in `t-caption`, the hint in `ink-muted` or the error in
// `critical`, after Kanso's `error` icon. The metrics are in ./styles.ts.
//
// **The states are the page's.** Hover changes nothing, since a pointer over
// the box changes only the cursor on web. Focus is an `ink` border and a 2dp
// `focus-ring` ring 1dp outside the box, on every focus, since typing goes
// there. An error is a 2dp `critical` border with the message and its icon,
// never the colour alone: the border's width, the icon's shape and the words
// each say it without the red. The label stays `ink-muted`. Disabled fades
// the label, the value or the placeholder, the icons and the description to
// `ink` at Kanso's 38%, and the border to `ink` at 12%. Read-only, which
// Kanso's pages leave out, draws the box on `surface-sunken`, as web's does.
//
// **None of it moves.** Kanso's field has no motion, so the box, the label and
// the line under it change between states at once, and reduced motion has
// nothing to take away.
//
// **The box grows with the device's text size.** Its height is a floor rather
// than a height: Kanso's 48dp less the value's line, plus that line at the
// device's font scale, which is what React Native draws the text at. A larger
// text size makes the box taller rather than running the value out of it.
//
// **Every field hands the box its states itself**, `isDisabled` among them,
// rather than the box reading them off a context only some fields fill, which
// is how three of web's fields stopped fading their disabled labels.

// What a control needs to know about the box around it: the states it takes
// its colours from.
type BoxControl = {
  readonly disabled: boolean
  readonly invalid: boolean
  readonly required: boolean
}

type DescribedBy = Pick<ViewProps, 'accessibilityHint'> & {
  readonly 'aria-describedby'?: string
}

type FieldBoxProps = {
  readonly children?: ReactNode
  /**
   * The control the box focuses when it is pressed anywhere, as the whole
   * of a native text field's box takes a press.
   */
  readonly control?: RefObject<Focusable | null>
  /**
   * What the box holds after the control's column, drawn as it is rather
   * than in an icon's slot, for a part laid out against the box's own
   * edges: a number field's steppers. The column ends where this starts,
   * 12dp before it.
   */
  readonly end?: ReactNode
  /** @default false */
  readonly isDisabled?: boolean
  /** Whether the field has focus, which the box draws. */
  readonly isFocused?: boolean
  /** @default false */
  readonly isInvalid?: boolean
  /**
   * Whether the field can be focused and read but not changed, which draws
   * the box on `surface-sunken`.
   * @default false
   */
  readonly isReadOnly?: boolean
  /**
   * Ends the label in an asterisk, as Kanso's field marks one that must be
   * filled.
   * @default false
   */
  readonly isRequired?: boolean
  /** What the field is for, drawn above the box. */
  readonly label: string
  /** An icon at the start of the box, before the control. */
  readonly leading?: ReactNode
  /**
   * Whether the box takes its height from the control inside it, from
   * Kanso's 48dp, holding it at the top: a token field's or a date range's.
   * `'area'` is a text area's, 96dp at least, as Kanso's page gives it.
   * @default false
   */
  readonly lines?: 'area' | boolean
  /**
   * The box itself, which a field opening a list from it measures to place
   * the list.
   */
  readonly ref?: Ref<HostInstance>
  /** An icon at the end of the box, after the control. */
  readonly trailing?: ReactNode
  /**
   * Makes the box itself the control, for a field holding something chosen
   * rather than typed: a button a screen reader reads by `aria-label`, which
   * a press anywhere on the box runs, in place of a `control` to focus.
   */
  readonly trigger?: FieldTriggerProps
}

/**
 * One piece of what describes a field's control: the text a screen reader
 * hears on iOS and Android, and the id of the element showing it, which the
 * control points at under React Native Web.
 */
type FieldDescriptionPart = {
  readonly id: string
  readonly text: string
}

type FieldInputProps = Omit<
  TextInputProps,
  | 'accessibilityHint'
  | 'cursorColor'
  | 'multiline'
  | 'numberOfLines'
  | 'placeholderTextColor'
  | 'rows'
  | 'selectionColor'
  | 'style'
  | 'underlineColorAndroid'
> & {
  /**
   * Whether a multi-line control grows with the text it holds, from `rows`
   * up. `false` holds it at `rows` and scrolls the text inside.
   * @default true
   */
  readonly autosize?: boolean
  /**
   * The options a field holding several has chosen, written as one list,
   * drawn before the control on its line in the value's own type and cut
   * short with an ellipsis where the line runs out. The control keeps three
   * characters' width beside them at the least, so there is always
   * somewhere to type, and is described by them first.
   */
  readonly chosen?: string
  /** What describes the control, after its prefix and suffix. */
  readonly described?: readonly FieldDescriptionPart[]
  /**
   * Room kept clear at the end of the control's line, where a button in the
   * trailing slot reaches its press target over it, so the text never runs
   * under that target.
   * @default 0
   */
  readonly endRoom?: number
  /**
   * Whether the value reads left to right whatever the layout's direction,
   * as a code of digits does. React Native Web sets `dir="ltr"` on the
   * control and iOS its writing direction, so the value sits at the box's
   * left in either layout. Android lays digits out left to right by itself
   * and aligns them by the layout's direction, so under right to left the
   * value keeps its order and sits at the box's right, its start.
   * @default false
   */
  readonly leftToRight?: boolean
  /**
   * Whether the control holds several lines rather than one, the return key
   * starting a new one.
   * @default false
   */
  readonly multiline?: boolean
  /**
   * The value in the mono face with tabular figures.
   * @default false
   */
  readonly numeric?: boolean
  /** Text before the value on its line, in `ink-muted`. */
  readonly prefix?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof TextInput>>
  /**
   * How many lines a multi-line control shows: the least it shows while it
   * grows, or all it shows when it does not.
   * @default 1
   */
  readonly rows?: number
  /** Text after the value on its line, in `ink-muted`. */
  readonly suffix?: ReactNode
}

type FieldMessageProps = {
  /**
   * Counts the characters, against `maxLength` where there is one.
   * @default false
   */
  readonly characterCount?: boolean
  /** How the limit is said to a screen reader. */
  readonly characterLimitLabel?: string | undefined
  /** The hint, which the error replaces while there is one. */
  readonly description?: string | undefined
  /** The problem with the value, in words. */
  readonly error?: string | undefined
  /** The field's id, as handed to {@link describedBy}. */
  readonly id: string
  /**
   * Whether the field is disabled, which fades the hint and the count with
   * the rest of the field.
   * @default false
   */
  readonly isDisabled?: boolean
  /** How many characters the control holds. */
  readonly length?: number
  readonly maxLength?: number | undefined
}

type FieldMessageTextProps = {
  /** The words. */
  readonly children: ReactNode
  /** The id a control names the words by under React Native Web. */
  readonly id?: string
  /**
   * Fades a hint with a disabled control. An error keeps its colour.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Draws the words as the error: `critical` at weight 500, after Kanso's
   * `error` icon.
   * @default false
   */
  readonly isError?: boolean
}

type FieldStatesProps = {
  readonly children?: ReactNode
  /** @default false */
  readonly isDisabled?: boolean
  /** @default false */
  readonly isInvalid?: boolean
  /** @default false */
  readonly isRequired?: boolean
}

/**
 * What a box that is itself the control is read and pressed as: web's
 * `FieldTrigger`, which covers the box with one press target.
 */
type FieldTriggerProps = {
  /** Whether what the box opens is open, which a screen reader reads. */
  readonly 'aria-expanded'?: boolean
  /** The name a screen reader reads: the label, then the value shown. */
  readonly 'aria-label': string
  /** What describes the box, the line under it, as a control is described. */
  readonly described?: readonly FieldDescriptionPart[]
  readonly onBlur?: () => void
  readonly onFocus?: () => void
  readonly onPress: () => void
  readonly testID?: string
}

type FieldValueProps = {
  /** The value, or the placeholder. */
  readonly children?: ReactNode
  /**
   * Whether nothing has been chosen, so what is drawn is the placeholder,
   * in `ink-muted`.
   * @default false
   */
  readonly isPlaceholder?: boolean
}

/**
 * Which of Material Design's two text fields a field drew, filled or
 * outlined. Kanso has one field, a bordered box, which both values draw.
 * @deprecated Kanso has one field, a bordered box; leave the prop out.
 */
type FieldVariant = 'filled' | 'outlined'

// The control's state as React Native Web hands it to a browser, which reads
// `aria-invalid` and `aria-required` off the input. React Native has neither.
type WebState = {
  readonly 'aria-invalid'?: true
  readonly 'aria-required'?: true
}

// Kanso's 20dp field icon, which the box's icon slots hand what they hold.
const ICON_SIZE = 'kansoIconMd' satisfies KansoIconStep

// A control outside any box.
const OUTSIDE_BOX: BoxControl = {
  disabled: false,
  invalid: false,
  required: false,
}

const BoxContext = createContext<BoxControl>(OUTSIDE_BOX)

// The props a FieldInputScope hands the ScopedFieldInput inside it, and null
// outside one.
const InputContext = createContext<FieldInputProps | null>(null)

// Whether a FieldSegments sits on the line of another, as a date range
// picker's two dates sit on the one line it draws.
const SegmentsLineContext = createContext(false)

const NO_PARTS: readonly FieldDescriptionPart[] = []

/**
 * How a field's control is described by the line under it: the error while
 * there is one, otherwise the description, then the limit where there is a
 * `maxLength`. Hand the result to {@link FieldInput} as `described`, and the
 * same `id` to {@link FieldMessage}.
 */
function describedBy(
  id: string,
  {
    characterLimitLabel,
    description,
    error,
    locale,
    maxLength,
  }: Pick<
    FieldMessageProps,
    'characterLimitLabel' | 'description' | 'error' | 'maxLength'
  > & {
    /**
     * The locale the limit is said in, the field's `useLocaleOf`, or the
     * device's when left out.
     */
    readonly locale?: string
  },
): readonly FieldDescriptionPart[] {
  const ids = idsOf(id)
  const message =
    error === undefined
      ? { id: ids.description, text: description ?? '' }
      : { id: ids.error, text: error }
  const limit = limitOf(maxLength, characterLimitLabel, locale)

  return [
    ...(message.text === '' ? [] : [message]),
    ...(limit === undefined ? [] : [{ id: ids.limit, text: limit }]),
  ]
}

/**
 * Kanso's disabled content: `ink` at its 38%, translucent over whatever the
 * field sits on, as every family on Kanso fades a control's content.
 */
function disabledContentOf({ colors, stateLayerOpacity }: ResolvedTheme) {
  return withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
}

/**
 * The label above the box and the box a control sits in. Pressed anywhere,
 * the box focuses its control, or runs its `trigger` where the box is the
 * control itself. The states it draws are handed to it, since the field
 * around it is what knows them.
 */
function FieldBox({
  children,
  control,
  end,
  isDisabled = false,
  isFocused = false,
  isInvalid = false,
  isReadOnly = false,
  isRequired = false,
  label,
  leading,
  lines = false,
  ref,
  trailing,
  trigger,
}: FieldBoxProps) {
  const theme = useTheme()
  const styles = fieldStylesOf(theme)
  const { fontScale } = useWindowDimensions()
  const messages = useMessages()
  const { colors, sizing, typography } = theme
  const boxControl = useMemo(
    () => ({
      disabled: isDisabled,
      invalid: isInvalid,
      required: isRequired,
    }),
    [isDisabled, isInvalid, isRequired],
  )
  const faded = disabledContentOf(theme)
  const area = lines === 'area'
  const focused = isFocused && !isDisabled
  const slot = heightOf(typography.tBodyLineHeight * fontScale)

  return (
    <View style={styles.field}>
      <FieldLabel isDisabled={isDisabled} isRequired={isRequired}>
        {label}
      </FieldLabel>
      <Pressable
        {...(trigger === undefined
          ? NOT_A_CONTROL
          : triggerOf(trigger, isRequired, messages.required))}
        disabled={isDisabled}
        onPress={trigger?.onPress ?? focusOf(control)}
        ref={ref}
        style={composeStyles<ViewStyle>(
          styles.box,
          trigger === undefined ? undefined : styles.boxTrigger,
          isInvalid ? styles.boxError : undefined,
          leadingPaddingOf(styles, leading, isInvalid),
          trailingPaddingOf(styles, trailing, isInvalid),
          lines === false ? undefined : styles.boxLines,
          area ? styles.boxArea : undefined,
          area && isInvalid ? styles.boxAreaError : undefined,
          isReadOnly ? styles.boxReadOnly : undefined,
          focused ? styles.boxFocused : undefined,
          // An error's border wins over the focused one; the ring stays.
          focused && isInvalid ? borderColorOf(colors.critical) : undefined,
          isDisabled ? styles.boxDisabled : undefined,
          minHeightOf(
            area
              ? 2 * sizing.kansoControlLg
              : sizing.kansoControlLg +
                  typography.tBodyLineHeight * (fontScale - 1),
          ),
        )}
      >
        {leading === undefined ? null : (
          <View
            style={composeStyles<ViewStyle>(
              styles.icon,
              styles.iconLeading,
              lines === false ? undefined : styles.iconLines,
              slot,
            )}
          >
            <IconStyleContext
              value={iconStyleOf(
                isDisabled ? faded : colors.inkMuted,
                theme.sizing,
              )}
            >
              {leading}
            </IconStyleContext>
          </View>
        )}
        <View
          style={composeStyles<ViewStyle>(
            styles.column,
            lines === false ? undefined : styles.columnLines,
          )}
        >
          <BoxContext value={boxControl}>{children}</BoxContext>
        </View>
        {end}
        {trailing === undefined ? null : (
          <View
            style={composeStyles<ViewStyle>(
              styles.icon,
              styles.iconTrailing,
              lines === false ? undefined : styles.iconLines,
              slot,
            )}
          >
            <IconStyleContext
              value={iconStyleOf(isDisabled ? faded : colors.ink, theme.sizing)}
            >
              {trailing}
            </IconStyleContext>
          </View>
        )}
      </Pressable>
    </View>
  )
}

/**
 * The padding inside the box at rest or with an error, for a part laid out
 * against the box's own edges, as a number field's stacked steppers are:
 * `block` above and below the value's line, `inline` at either end, and the
 * `border` they sit inside.
 */
function fieldBoxInsets(
  { sizing, spacing, typography }: ResolvedTheme,
  invalid: boolean,
) {
  const border = invalid ? BORDER_ERROR : BORDER

  return {
    block: (sizing.kansoControlLg - typography.tBodyLineHeight) / 2 - border,
    border,
    inline: spacing.kansoMd + spacing.kanso2xs - border,
  }
}

/**
 * A field's text control, in a {@link FieldBox}, or in {@link FieldStates}
 * inside a container of a field's own. It draws the value in `t-body` and
 * `ink`, a placeholder in `ink-muted`, and both at Kanso's 38% while the
 * field is disabled.
 *
 * iOS and Android have no required state to report, so there a required
 * field's control says so after its name, "Label, required", and React
 * Native Web sets `aria-required` instead.
 *
 * It is described by what it holds chosen, its prefix and its suffix, ahead
 * of what the field hands it in `described`, so a reader hears the options
 * chosen beside the text and the unit the value is read against as a sighted
 * one sees them on the value's line: on iOS and Android as its hint, so the
 * texts drawn beside it are hidden from VoiceOver and TalkBack there rather
 * than read a second time, and under React Native Web through
 * `aria-describedby`, which drops the hint and points at those texts.
 *
 * `multiline` makes it a text area, `rows` lines of `t-body` tall at the
 * least, its text from the top. iOS and Android grow a multi-line input with
 * what it holds by themselves, so a height floor is all `autosize` asks of
 * them, and `autosize={false}` sets the height instead, which they scroll
 * inside. React Native Web's textarea keeps the height it is given, so there
 * the control lies over a hidden copy of `value` that takes the height the
 * text would, as web's text area lies over its replica. A control that grows
 * is therefore handed its `value`.
 */
function FieldInput({
  autosize = true,
  chosen = '',
  described = NO_PARTS,
  endRoom = 0,
  leftToRight = false,
  multiline = false,
  numeric = false,
  prefix,
  rows = 1,
  suffix,
  ...props
}: FieldInputProps) {
  const box = use(BoxContext)
  const theme = useTheme()
  const styles = fieldStylesOf(theme)
  const { fontScale } = useWindowDimensions()
  const role = useTypeRole('tBody')
  const mono = useFontFamily(theme.typography.fontFamilyMono)
  const messages = useMessages()
  const id = useId()
  const { colors, typography } = theme
  const content = box.disabled ? disabledContentOf(theme) : colors.ink
  const muted = box.disabled ? disabledContentOf(theme) : colors.inkMuted
  const caret = box.invalid ? colors.critical : colors.ink
  const affixed = prefix !== undefined || suffix !== undefined
  const holdsChosen = chosen !== ''
  const affixStyle = composeStyles<TextStyle>(
    role,
    styles.affix,
    box.disabled ? colorOf(muted) : undefined,
  )
  // A line as the platform draws it. Android scales a large text size's line
  // height by less than the text size, so a line reckoned from the token
  // times the scale was a third taller than the line drawn at 200%, and a
  // text area showed a line more than it asked for. A multi-line control on
  // iOS and Android measures one line drawn in its type, and is sized from
  // that once it has.
  const [drawnLine, setDrawnLine] = useState<number | undefined>(undefined)
  const measures = multiline && Platform.OS !== 'web'
  const line = drawnLine ?? typography.tBodyLineHeight * fontScale
  const lines = line * (multiline ? rows : 1)
  const copied = multiline && autosize && Platform.OS === 'web'
  const extent = multiline && !autosize ? heightOf(lines) : minHeightOf(lines)

  const control = (
    <TextInput
      {...(Platform.OS === 'web'
        ? leftToRight
          ? LEFT_TO_RIGHT
          : INHERITS_DIRECTION
        : undefined)}
      {...props}
      {...descriptionOf([
        ...affixPart(`${id}-chosen`, holdsChosen ? chosen : undefined),
        ...affixPart(`${id}-prefix`, prefix),
        ...affixPart(`${id}-suffix`, suffix),
        ...described,
      ])}
      {...webStateOf(box)}
      aria-disabled={box.disabled}
      aria-label={requiredName(
        props['aria-label'],
        box.required,
        messages.required,
      )}
      cursorColor={caret}
      multiline={multiline}
      placeholderTextColor={muted}
      // Android paints the selection's highlight in this colour, over the
      // text, so it takes the caret's colour at the highlight's opacity
      // there, with the handles in the caret's own.
      selectionColor={
        Platform.OS === 'android'
          ? withOpacity(caret, SELECTION_OPACITY)
          : caret
      }
      selectionHandleColor={caret}
      style={composeStyles<TextStyle>(
        role,
        multiline || Platform.OS !== 'ios' ? undefined : UNSPACED,
        styles.input,
        colorOf(content),
        numeric ? numericOf(mono) : undefined,
        leftToRight ? WRITTEN_LEFT_TO_RIGHT : undefined,
        multiline ? styles.inputMultiline : undefined,
        copied ? styles.inputOverCopy : extent,
        holdsChosen
          ? beside(CHOSEN_ROOM * typography.tBodySize * fontScale)
          : undefined,
        endRoom === 0 ? undefined : paddingEndOf(endRoom),
      )}
      underlineColorAndroid="transparent"
    />
  )

  if (copied) {
    // The space keeps a final line break a line of the copy, as the control
    // draws one.
    return (
      <View style={styles.copied}>
        <NativeText
          aria-hidden
          style={composeStyles<TextStyle>(role, styles.copy, extent)}
        >
          {`${props.value ?? ''} `}
        </NativeText>
        {control}
      </View>
    )
  }

  const measure = measures ? (
    <NativeText
      aria-hidden
      onLayout={heightTo(setDrawnLine)}
      style={composeStyles<TextStyle>(role, styles.measure)}
    >
      X
    </NativeText>
  ) : null

  if (!affixed && !holdsChosen) {
    return measures ? (
      <>
        {control}
        {measure}
      </>
    ) : (
      control
    )
  }

  return (
    <View
      style={composeStyles<ViewStyle>(
        styles.affixLine,
        multiline || Platform.OS === 'web' ? undefined : CENTRED,
      )}
    >
      {holdsChosen ? (
        <NativeText
          {...(Platform.OS === 'web' ? undefined : HIDDEN)}
          id={`${id}-chosen`}
          numberOfLines={1}
          style={composeStyles<TextStyle>(
            role,
            colorOf(content),
            SHRINKS,
            Platform.OS === 'android'
              ? ellipsisTypeOf(typography, fontScale)
              : undefined,
          )}
        >
          {Platform.OS === 'android' ? (
            <NativeText style={role}>{chosen}</NativeText>
          ) : (
            chosen
          )}
        </NativeText>
      ) : null}
      {prefix === undefined ? null : (
        <Affix id={`${id}-prefix`} style={affixStyle}>
          {prefix}
        </Affix>
      )}
      {control}
      {suffix === undefined ? null : (
        <Affix id={`${id}-suffix`} style={affixStyle}>
          {suffix}
        </Affix>
      )}
      {measure}
    </View>
  )
}

/**
 * Hands a field's control its props from above the box, for the
 * {@link ScopedFieldInput} inside it to read, as web's input reads its
 * value from React Aria's context.
 *
 * Handed to the box as its children instead, the control was a new element
 * on every keystroke, since its `value` is one of its props, and the box and
 * everything it draws re-rendered with each character. Read from here, the
 * box is handed the same children every time and keeps what it drew while
 * the flags it draws by hold; only the control re-renders as it is typed
 * into.
 */
function FieldInputScope({
  children,
  ...props
}: FieldInputProps & { readonly children?: ReactNode }) {
  return <InputContext value={props}>{children}</InputContext>
}

/**
 * A field's label above its box, `k-field__label`: `t-label` in `ink-muted`,
 * wrapping rather than cut short, ending in an asterisk where the field must
 * be filled, and at Kanso's 38% while the field is disabled. An error leaves
 * it as it is: the box's border and the message say the error. Hidden from
 * screen readers, since the control is named by the same words.
 */
function FieldLabel({
  children,
  isDisabled = false,
  isRequired = false,
}: {
  readonly children: string
  readonly isDisabled?: boolean
  readonly isRequired?: boolean
}) {
  const theme = useTheme()
  const styles = fieldStylesOf(theme)
  const role = useTypeRole('tLabel')

  return (
    <NativeText
      aria-hidden
      style={composeStyles<TextStyle>(
        role,
        styles.label,
        isDisabled ? colorOf(disabledContentOf(theme)) : undefined,
      )}
    >
      {children}
      {isRequired ? REQUIRED_MARK : null}
    </NativeText>
  )
}

/**
 * The line under a field: the error while there is one, the description
 * otherwise, and the count of characters at its end. With nothing to show it
 * is out of the flow, so the field ends at its box. Inside a form it is drawn
 * anyway, empty, since a form is where an error arrives after the fact, from
 * a server or on a submission, and every field below this one would
 * otherwise move by the line's height when it does.
 *
 * On iOS and Android the control reads the line out as its hint, so the line
 * itself is hidden from VoiceOver and TalkBack rather than read twice. An
 * error is announced as it arrives, since a hint that changes is not read
 * again: on iOS through `announceForAccessibility`, and on Android, where the
 * error is left reachable for it, by a polite live region around it, which
 * is also what announces it under React Native Web. An error the field opens
 * with is not announced, as a live region in a browser does not read what it
 * was mounted holding.
 *
 * The count is hidden everywhere. It changes on every keystroke, and read
 * back at that rate it is worse than not hearing it, so the limit is said
 * once in the control's description instead.
 */
function FieldMessage({
  characterCount = false,
  characterLimitLabel,
  description,
  error,
  id,
  isDisabled = false,
  length = 0,
  maxLength,
}: FieldMessageProps) {
  const theme = useTheme()
  const styles = fieldStylesOf(theme)
  const role = useTypeRole('tCaption')
  const { fontScale } = useWindowDimensions()
  const ids = idsOf(id)
  const invalid = error !== undefined
  const locale = useLocaleOf(undefined)
  const limit = limitOf(maxLength, characterLimitLabel, locale)
  const insideForm = useInsideForm()
  const collapsed =
    !invalid && description === undefined && !characterCount && !insideForm
  const { colors, typography } = theme

  useErrorAnnouncement(error)

  return (
    <View
      style={composeStyles<ViewStyle>(
        styles.messageLine,
        collapsed
          ? styles.messageLineCollapsed
          : minHeightOf(typography.tCaptionLineHeight * fontScale),
      )}
    >
      <View
        aria-live="polite"
        {...(Platform.OS === 'web' ? ATOMIC : undefined)}
        {...(Platform.OS === 'ios' ? HIDDEN : undefined)}
        // Kept a native view of its own: with layout props alone Fabric would
        // flatten it into its parent, and its live region with it, so TalkBack
        // would hear nothing as its content changes.
        collapsable={false}
        style={invalid && error !== '' ? FILLS : OUT_OF_FLOW}
      >
        {invalid && error !== '' ? (
          <FieldMessageText id={ids.error} isError>
            {error}
          </FieldMessageText>
        ) : null}
      </View>
      {invalid || description === undefined ? null : (
        <View {...(Platform.OS === 'web' ? undefined : HIDDEN)} style={FILLS}>
          <FieldMessageText id={ids.description} isDisabled={isDisabled}>
            {description}
          </FieldMessageText>
        </View>
      )}
      {limit === undefined || Platform.OS !== 'web' ? null : (
        <NativeText id={ids.limit} style={NOT_DRAWN}>
          {limit}
        </NativeText>
      )}
      {characterCount ? (
        <NativeText
          aria-hidden
          style={composeStyles<TextStyle>(
            role,
            colorOf(isDisabled ? disabledContentOf(theme) : colors.inkMuted),
            styles.counter,
          )}
        >
          {countOf(length, maxLength, locale)}
        </NativeText>
      ) : null}
    </View>
  )
}

/**
 * The words of a line under a field or a group of controls, Kanso's
 * `k-field__help`: a hint in `t-caption` and `ink-muted`, at Kanso's 38%
 * beside a disabled control, or the error, `k-field--error .k-field__help`,
 * in `critical` at weight 500 after Kanso's 16dp `error` icon, 4dp apart. The
 * selection family's groups and controls draw their lines through it too,
 * so every line under a control reads alike.
 */
function FieldMessageText({
  children,
  id,
  isDisabled = false,
  isError = false,
}: FieldMessageTextProps) {
  const theme = useTheme()
  const styles = fieldStylesOf(theme)
  const role = useTypeRole('tCaption')
  // Kanso's error weight, `t-label`'s 500, since `t-caption` has no stronger
  // step, in the caption's family's face for that weight.
  const strong = useWeightFace('tCaption', theme.typography.tLabelWeight)
  const { colors, sizing } = theme

  if (!isError) {
    return (
      <NativeText
        id={id}
        style={composeStyles<TextStyle>(
          role,
          colorOf(isDisabled ? disabledContentOf(theme) : colors.inkMuted),
          FILLS,
        )}
      >
        {children}
      </NativeText>
    )
  }

  return (
    <View style={styles.errorRow}>
      <ErrorGlyph
        color={colors.critical}
        size={sizing.kansoIconSm}
        style={styles.errorIcon}
      />
      <NativeText
        id={id}
        style={composeStyles<TextStyle>(
          role,
          colorOf(colors.critical),
          strong,
          FILLS,
        )}
      >
        {children}
      </NativeText>
    </View>
  )
}

/**
 * A date or a time's segments on the value's line of a {@link FieldBox}, in
 * a row: web's `FieldSegments`. One inside another is a row on the outer
 * one's line.
 *
 * `direction` lays the row out in the order a locale writes its parts in,
 * which a browser's bidirectional algorithm gives web's inline segments and
 * a row of views has no other way to take: a date in English reads 9/15/2026
 * in a right-to-left layout too. The row still starts at the layout's start.
 */
function FieldSegments({
  children,
  direction,
}: {
  readonly children?: ReactNode
  readonly direction?: 'ltr' | 'rtl'
}) {
  const onLine = use(SegmentsLineContext)
  const theme = useTheme()
  const styles = fieldStylesOf(theme)

  return (
    <View
      style={composeStyles<ViewStyle>(
        styles.segments,
        rowDirectionOf(direction),
        onLine ? styles.segmentsOfOne : undefined,
      )}
    >
      <SegmentsLineContext value>{children}</SegmentsLineContext>
    </View>
  )
}

/**
 * Hands a control outside a box the states it is drawn in, for a field that
 * draws a container of its own around the control, as SearchField's pill is.
 * The control takes its colours and the state a screen reader reads from
 * these, as it does from the box around it.
 */
function FieldStates({
  children,
  isDisabled = false,
  isInvalid = false,
  isRequired = false,
}: FieldStatesProps) {
  const states = useMemo(
    () => ({
      disabled: isDisabled,
      invalid: isInvalid,
      required: isRequired,
    }),
    [isDisabled, isInvalid, isRequired],
  )

  return <BoxContext value={states}>{children}</BoxContext>
}

/**
 * A field's value where it was chosen rather than typed, on the value's line
 * of a {@link FieldBox} whose `trigger` makes the box the control: `t-body`
 * in `ink`, one line cut short with an ellipsis. Hidden from a screen
 * reader, which reads the value in the trigger's name.
 *
 * `isPlaceholder` says nothing has been chosen, which takes `ink-muted`.
 * Both fade to Kanso's 38% while the box is disabled.
 */
function FieldValue({ children, isPlaceholder = false }: FieldValueProps) {
  const box = use(BoxContext)
  const theme = useTheme()
  const role = useTypeRole('tBody')
  const { colors } = theme
  const color = box.disabled
    ? disabledContentOf(theme)
    : isPlaceholder
      ? colors.inkMuted
      : colors.ink

  return (
    <NativeText
      aria-hidden
      numberOfLines={1}
      style={composeStyles<TextStyle>(role, colorOf(color))}
    >
      {children}
    </NativeText>
  )
}

/**
 * What a field holds on lines that wrap, on the value's line of a
 * {@link FieldBox}: a token field's pills, with its control after them.
 */
function FieldWrap({ children }: { readonly children?: ReactNode }) {
  const theme = useTheme()
  const styles = fieldStylesOf(theme)

  return <View style={styles.wrap}>{children}</View>
}

/**
 * The control a {@link FieldInputScope} around the box describes: a
 * {@link FieldInput} with its props. It takes none of its own, so the element
 * the box is handed stays the same while the control's props change.
 */
function ScopedFieldInput() {
  const props = use(InputContext)

  return props === null ? null : <FieldInput {...props} />
}

/**
 * Tracks whether the control has focus, around the handlers the field was
 * given, which are called after.
 */
function useFieldFocus({
  onBlur,
  onFocus,
}: Pick<TextInputProps, 'onBlur' | 'onFocus'>) {
  const [focused, setFocused] = useState(false)

  return {
    focused,
    handlers: {
      onBlur: ((event) => {
        setFocused(false)
        onBlur?.(event)
      }) satisfies TextInputProps['onBlur'],
      onFocus: ((event) => {
        setFocused(true)
        onFocus?.(event)
      }) satisfies TextInputProps['onFocus'],
    },
  }
}

// What a web-only atomic live region adds, so a changed message is read whole.
// React Native's types carry no `aria-atomic`, which React Native Web takes.
const ATOMIC = { 'aria-atomic': true } as const

// What hides a text the control reads out as its hint from VoiceOver and
// TalkBack: a part of the line under a field, or what is drawn beside the
// control on its line.
const HIDDEN = { 'aria-hidden': true } as const

// What leaves the control's writing direction to the page under React Native
// Web, which gives a TextInput `dir="auto"` otherwise and so aligns a value by
// its own script: a Latin value at the left of a right-to-left field, away
// from its label. Null rather than left out, since left out is what it writes
// `auto` for. React Native's types carry no `dir`.
const INHERITS_DIRECTION = { dir: null } as const

// A control whose value reads left to right in any layout: React Native Web's
// attribute, and the writing direction iOS reads.
const LEFT_TO_RIGHT = { dir: 'ltr' } as const
const WRITTEN_LEFT_TO_RIGHT: TextStyle = { writingDirection: 'ltr' }

// A box around a control of its own: the press lands on the box and moves
// focus to the control, which is what a screen reader and a keyboard reach.
// On Android the box is no node of its own either. A Pressable always hands
// its view an accessibility state, and React Native gives a view with one and
// no name a description made of the text inside it, which made the box a
// TalkBack stop of its own, reading the text on the value's line again, or a
// token field's words between its pills out of their place among them.
//
// Under React Native Web it is no tab stop either. `focusable` alone leaves a
// Pressable at `tabindex="0"` there, so the first Tab landed on the box, in
// the browser's own outline rather than the field's focus, and only the
// second reached the control. `tabIndex` is what React Native Web writes.
const NOT_A_CONTROL = {
  accessible: false,
  focusable: false,
  importantForAccessibility: 'no',
  tabIndex: -1,
} as const

// The limit under React Native Web: in the document for the control to point
// at, and drawn nowhere.
const NOT_DRAWN: TextStyle = { display: 'none' }

// The live region with nothing in it, which takes no place in the line.
const OUT_OF_FLOW: ViewStyle = { position: 'absolute' }

// The error or the description, which takes what the line has free. Android
// lays a line out again once React Native has measured it, and with a
// type's tracking it can need a fraction of a pixel more than the measure
// gave: a short line measured to its own width then lost its last letter to a
// second line out of sight, "ja-JP" drawn as "ja-J". Given the room the line
// leaves, the text is laid out wider than it needs, and draws whole. It starts
// where it did, so nothing moves, and the count stays at the end.
const FILLS: TextStyle = { flexGrow: 1, flexShrink: 1 }

const SHRINKS: TextStyle = { flexShrink: 1 }

// What a one-line control on iOS draws its value without: the type's line
// height. iOS puts a line's room beyond its font's above the glyphs rather
// than either side of them, so a line drew the value below a prefix and a
// suffix, which are text and drawn centred in the same line, measured on an
// iPhone. The control keeps the line as its least height, and iOS centres
// one line down the control.
const UNSPACED: TextStyle = { lineHeight: undefined }

// How a one-line control on iOS and Android lines up with the text beside
// it: centred rather than on a baseline. Yoga reads the control's baseline
// from its value laid out at its top, while both platforms draw one line
// centred down the control, so lining the two up by baseline drew the value
// 2dp below a prefix and a suffix on an iPhone, and 6dp below them on
// Android at twice the text size, where Android draws a line shorter than
// the type's line height scaled. They are one line of the same type, so
// centring them shares their baseline. The web keeps the baseline, which a
// browser reads from the text itself.
const CENTRED: ViewStyle = { alignItems: 'center' }

// How many characters' width a control holding chosen options keeps beside
// them, in its own type's size, web's 3em.
const CHOSEN_ROOM = 3

// The opacity Android's selection highlight is drawn at over the text, so
// the text stays readable through it, as the platform's own highlight is.
const SELECTION_OPACITY = 0.3

// The asterisk after a required field's label, which is how Kanso's field
// marks one. In the label rather than beside it, so it takes the label's
// colour with it.
const REQUIRED_MARK = '*'

/**
 * A prefix or a suffix, `ink-muted` on the value's line. On iOS and Android it
 * is hidden from VoiceOver and TalkBack, which hear it in the control's hint.
 */
function Affix({
  children,
  id,
  style,
}: {
  readonly children: ReactNode
  readonly id: string
  readonly style: StyleProp<TextStyle>
}) {
  return (
    <NativeText
      {...(Platform.OS === 'web' ? undefined : HIDDEN)}
      id={id}
      style={style}
    >
      {children}
    </NativeText>
  )
}

function affixPart(
  id: string,
  affix: ReactNode,
): readonly FieldDescriptionPart[] {
  if (affix === undefined) {
    return []
  }

  return [
    {
      id,
      text:
        typeof affix === 'string' || typeof affix === 'number'
          ? String(affix)
          : '',
    },
  ]
}

// The control beside chosen options: none of the line until they have
// theirs, then whatever is left, and never less than `room`. From its own
// width instead, a browser's input is twenty characters wide however
// little it holds, and the two shrank together, cutting the options short
// with room to spare.
function beside(room: number): TextStyle {
  return { flexBasis: 0, minWidth: room }
}

function borderColorOf(borderColor: string): ViewStyle {
  return { borderColor }
}

function colorOf(color: string): TextStyle {
  return { color }
}

// The count in the locale's digits and grouping, as web writes it in the
// provider's.
function countOf(
  length: number,
  maxLength: number | undefined,
  locale: string,
) {
  return maxLength === undefined
    ? formatCount(length, locale)
    : `${formatCount(length, locale)}/${formatCount(maxLength, locale)}`
}

/**
 * What describes a control by `parts`, as a field's control is described: the
 * ids of the elements showing them under React Native Web, and their text as
 * the hint VoiceOver and TalkBack read out on iOS and Android.
 */
function descriptionOf(
  parts: readonly FieldDescriptionPart[],
): DescribedBy | undefined {
  if (Platform.OS === 'web') {
    return parts.length === 0
      ? undefined
      : { 'aria-describedby': parts.map((part) => part.id).join(' ') }
  }

  const said = parts.map((part) => part.text).filter((text) => text !== '')

  return said.length === 0 ? undefined : { accessibilityHint: said.join(' ') }
}

/**
 * The type of the chosen options' own view on Android, which its ellipsis
 * alone is measured in: `t-body` at the device's text size. React Native
 * hands a Text's view its size unscaled, and Android keeps a line cut short
 * the room for its ellipsis measured in the view's own size while drawing
 * it in the size of the text, so at twice the text size the ellipsis drew
 * twice as wide as the room it was kept and lost its last dot past the
 * view's edge, "First item, ..". Scaled, the room kept is the room drawn in.
 * The options themselves sit in a Text inside, in `t-body`, which React
 * Native scales as it scales any text.
 */
function ellipsisTypeOf(
  typography: ResolvedTheme['typography'],
  fontScale: number,
): TextStyle {
  return {
    fontSize: typography.tBodySize * fontScale,
    letterSpacing: typography.tBodyTracking * fontScale,
  }
}

function focusOf(control: RefObject<Focusable | null> | undefined) {
  return () => {
    control?.current?.focus()
  }
}

function heightOf(height: number): ViewStyle {
  return { height }
}

// Keeps the height a view is laid out at.
function heightTo(set: (height: number) => void) {
  return (event: LayoutChangeEvent) => {
    set(event.nativeEvent.layout.height)
  }
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[ICON_SIZE] }
}

function idsOf(id: string) {
  return {
    description: `${id}-description`,
    error: `${id}-error`,
    limit: `${id}-limit`,
  }
}

// The padding at the box's start beside a leading icon, at rest or inside an
// error's border.
function leadingPaddingOf(
  styles: ReturnType<typeof fieldStylesOf>,
  leading: ReactNode,
  invalid: boolean,
) {
  if (leading === undefined) {
    return undefined
  }

  return invalid ? styles.boxLeadingError : styles.boxLeading
}

/**
 * The limit in words where there is one: the field's own, or the library's
 * in `locale`.
 */
function limitOf(
  maxLength: number | undefined,
  label: string | undefined,
  locale: string | undefined,
) {
  if (maxLength === undefined) {
    return undefined
  }

  return label ?? limitFor(maxLength, locale)
}

function minHeightOf(minHeight: number): ViewStyle {
  return { minHeight }
}

function numericOf(fontFamily: string | undefined): TextStyle {
  return { fontFamily, fontVariant: ['tabular-nums'] }
}

function paddingEndOf(paddingEnd: number): TextStyle {
  return { paddingEnd }
}

/**
 * A required field's control's name on iOS and Android, which have no
 * required state to report: its own, then the locale's word for required,
 * "Label, required". React Native Web sets `aria-required` instead, which the
 * browser says, so there and for a field that is not required it is the
 * name as it was.
 */
function requiredName<Name extends string | undefined>(
  name: Name,
  required: boolean,
  word: string,
): Name | string {
  return required && Platform.OS !== 'web' && name !== undefined
    ? `${name}, ${word}`
    : name
}

// A row laid out in `direction`. Where that is not the layout's, the row's
// first part sits at its far side, so its parts are packed toward the end of
// the row, which is the layout's start.
function rowDirectionOf(
  direction: 'ltr' | 'rtl' | undefined,
): undefined | ViewStyle {
  if (direction === undefined) {
    return undefined
  }

  return direction === (I18nManager.isRTL ? 'rtl' : 'ltr')
    ? { direction }
    : { direction, justifyContent: 'flex-end' }
}

// The padding at the box's end beside a trailing icon, at rest or inside an
// error's border.
function trailingPaddingOf(
  styles: ReturnType<typeof fieldStylesOf>,
  trailing: ReactNode,
  invalid: boolean,
) {
  if (trailing === undefined) {
    return undefined
  }

  return invalid ? styles.boxTrailingError : styles.boxTrailing
}

/**
 * The box as the control: a button named by the trigger, and said to be
 * required where it is, and described by the line under the field, which a
 * keyboard and a screen reader reach.
 */
function triggerOf(
  { described = NO_PARTS, onPress: _onPress, ...trigger }: FieldTriggerProps,
  required: boolean,
  word: string,
) {
  return {
    ...trigger,
    ...descriptionOf(described),
    'aria-label': requiredName(trigger['aria-label'], required, word),
    role: 'button' as const,
  }
}

/**
 * Says an error on iOS as it arrives, where a live region says nothing. An
 * error the field opened with is not said, and neither is one that has not
 * changed.
 */
function useErrorAnnouncement(error: string | undefined) {
  const said = useRef(error)

  useEffect(() => {
    if (
      Platform.OS === 'ios' &&
      error !== undefined &&
      error !== '' &&
      error !== said.current
    ) {
      AccessibilityInfo.announceForAccessibility(error)
    }
    said.current = error
  }, [error])
}

function webStateOf(box: BoxControl): undefined | WebState {
  if (Platform.OS !== 'web') {
    return undefined
  }

  return {
    ...(box.invalid ? { 'aria-invalid': true } : undefined),
    ...(box.required ? { 'aria-required': true } : undefined),
  }
}

export { FieldChevron } from './chevron'
export { useIncreasedContrast } from './contrast'
export { warnFieldDeprecations } from './deprecated'

export {
  describedBy,
  descriptionOf,
  disabledContentOf,
  FieldBox,
  fieldBoxInsets,
  FieldInput,
  FieldInputScope,
  FieldLabel,
  FieldMessage,
  FieldMessageText,
  FieldSegments,
  FieldStates,
  FieldValue,
  FieldWrap,
  requiredName,
  ScopedFieldInput,
  useErrorAnnouncement,
  useFieldFocus,
}
export type {
  FieldBoxProps,
  FieldDescriptionPart,
  FieldInputProps,
  FieldMessageProps,
  FieldMessageTextProps,
  FieldStatesProps,
  FieldTriggerProps,
  FieldValueProps,
  // oxlint-disable-next-line typescript/no-deprecated -- the deprecated props' type, exported until they go
  FieldVariant,
}
