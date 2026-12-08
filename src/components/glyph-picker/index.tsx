import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { RadioGroupState } from 'react-stately/useRadioGroupState'

import { createContext, use, useMemo } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { useRadioGroupState } from 'react-stately/useRadioGroupState'

import type { IconStyle } from '../../glyphs/icon-style'

import { IconStyleContext } from '../../glyphs/icon-style'
import { GROUP } from '../../group'
import { usePressFeedback } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// kanso-ui's GlyphPicker: a few glyphs to choose one from, laid out in rows.
// Material Design carries no page for it, so its look is Kanso's, as on web.
//
// **It is a radio group**, as on web: one choice from a few in view. A screen
// reader hears a radio group named by `aria-label` or `aria-labelledby`, and
// each cell a radio named by its `label`, checked or not; the glyph itself is
// hidden, since the label already says it.
//
// **The choice is a ring, not a colour.** The canvas fills the chosen chip
// with `accent-soft`, which tells the choice by colour alone, so the library
// draws a 2dp `ink` ring inside the cell's edge instead, and the glyph and the
// fill do not change. Focus is Kanso's 2dp `focus-ring` outline 2dp outside
// the cell, so a cell chosen and focused shows both rings. A press draws
// Kanso's `ink` pressed layer, a pointer its hover layer, and a disabled cell
// fades its glyph to `kanso-disabled-content`.
//
// **A cell is 48dp square** (`kanso-control-lg`), its corners `kanso-md`, its
// glyph centred at `kanso-icon-lg` in `ink`, read by the glyph through the
// icon style, and the cells wrap onto rows `kanso-sm` apart. Right to left the
// rows run from the right, as a row of views does.
//
// Two departures from web, which the platforms force. There are no arrow
// keys: with a hardware keyboard each cell is a stop of its own, and Space or
// Enter chooses it. And the group takes no `name`, `form`, `isRequired` or
// `isInvalid`, as the library's RadioGroup takes none; the picker draws no
// description or error on web either, and a form puts its own beside it.

/** The ring that marks the chosen cell, inside its edge. */
const RING = 2

const GlyphPickerContext = createContext<null | RadioGroupState>(null)

const stylesOf = themedStyles(
  ({ colors, radii, sizing, spacing, stateLayerOpacity }) =>
    StyleSheet.create({
      cell: {
        alignItems: 'center',
        borderRadius: radii.kansoMd,
        height: sizing.kansoControlLg,
        justifyContent: 'center',
        width: sizing.kansoControlLg,
      },
      disabled: {
        opacity: stateLayerOpacity.kansoDisabledContent,
      },
      picker: {
        alignItems: 'flex-start',
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: spacing.kansoSm,
      },
      ring: {
        borderColor: colors.ink,
        borderRadius: radii.kansoMd,
        borderWidth: RING,
        bottom: 0,
        left: 0,
        pointerEvents: 'none',
        position: 'absolute',
        right: 0,
        top: 0,
      },
    }),
)

type GlyphPickerItemProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'style'
> & {
  /** The glyph, drawn at 24dp in `ink` and hidden from a screen reader. */
  readonly children: ReactNode
  /**
   * Rules the glyph out, so it cannot be chosen.
   * @default false
   */
  readonly isDisabled?: boolean
  /** The cell's name, in the product's words, "Book". */
  readonly label: string
  /** Lands on the view around the cell, the box a layout positions. */
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Lands on the view around the cell, the box a layout positions. */
  readonly style?: StyleProp<ViewStyle>
  /** Lands on the view around the cell, the box a layout positions. */
  readonly testID?: string
  /** What choosing it sets. */
  readonly value: string
}

type GlyphPickerProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The glyphs to choose from, each a `GlyphPicker.Item`. */
  readonly children?: ReactNode
  /** The glyph chosen at first, when the picker keeps its own value. */
  readonly defaultValue?: null | string
  /**
   * Rules out every glyph, so none can be chosen.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Keeps the choice as it is: the cells take focus, and a press chooses
   * nothing.
   * @default false
   */
  readonly isReadOnly?: boolean
  /** Called with the glyph's `value` when another is chosen. */
  readonly onChange?: (value: string) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /** The chosen glyph's `value`, when the call site holds the value. */
  readonly value?: null | string
}

// A press's choice, after the call site's own `onPress`. React Stately's
// state refuses it in a read-only or disabled group. Built by a call rather
// than declared in the component, which is what react-perf's
// jsx-no-new-function-as-prop is after; the React Compiler memoises the result
// on its inputs.
function chooseThen(
  state: RadioGroupState,
  value: string,
  onPress: PressableProps['onPress'],
) {
  return (event: Parameters<NonNullable<PressableProps['onPress']>>[0]) => {
    onPress?.(event)
    state.setSelectedValue(value)
  }
}

/**
 * A few glyphs to choose one from, in rows of 48dp cells. Pass `value` with
 * `onChange` to control it, or `defaultValue`.
 *
 * ```tsx
 * <GlyphPicker aria-label="Glyph" defaultValue="book">
 *   <GlyphPicker.Item label="Book" value="book">
 *     <BookIcon />
 *   </GlyphPicker.Item>
 *   <GlyphPicker.Item label="Flag" value="flag">
 *     <FlagIcon />
 *   </GlyphPicker.Item>
 * </GlyphPicker>
 * ```
 *
 * The chosen cell carries an `ink` ring inside its edge. A screen reader
 * hears a radio group named by `aria-label` or `aria-labelledby`, one of
 * which it needs, and each cell a radio named by its `label`.
 *
 * The picker draws no description and no error message: a form puts its own
 * beside it and ties them to the group, through `accessibilityHint` or a
 * labelled neighbour. `style`, `ref` and `testID` land on the group.
 */
function GlyphPicker({
  children,
  defaultValue,
  isDisabled = false,
  isReadOnly = false,
  onChange,
  style,
  value,
  ...props
}: GlyphPickerProps) {
  const own = stylesOf(useTheme())
  const state = useRadioGroupState({
    defaultValue,
    isDisabled,
    isReadOnly,
    onChange,
    value,
  })

  return (
    <View
      {...GROUP}
      {...props}
      aria-disabled={isDisabled || undefined}
      role="radiogroup"
      style={composeStyles<ViewStyle>(own.picker, style)}
    >
      <GlyphPickerContext value={state}>{children}</GlyphPickerContext>
    </View>
  )
}

/**
 * One glyph in a {@link GlyphPicker}, which chooses its `value` when
 * pressed: a radio named by its `label`, drawing its glyph at 24dp in `ink`.
 *
 * `style`, `ref` and `testID` land on the view around the cell, the box a
 * layout positions; the other props land on the cell, which takes focus.
 */
function GlyphPickerItem({
  children,
  isDisabled: ownDisabled = false,
  label,
  onPress,
  ref,
  style,
  testID,
  value,
  ...props
}: GlyphPickerItemProps) {
  const theme = useTheme()
  const state = use(GlyphPickerContext)

  if (state === null) {
    throw new Error(
      'A GlyphPicker.Item is drawn inside a GlyphPicker, which holds its choice.',
    )
  }

  const own = stylesOf(theme)
  const { colors, radii, sizing } = theme
  const isDisabled = ownDisabled || state.isDisabled
  const isSelected = state.selectedValue === value
  const feedback = usePressFeedback({
    color: colors.ink,
    corners: { borderRadius: radii.kansoMd },
    disabled: isDisabled,
    kanso: true,
  })
  const icon = useMemo<IconStyle>(
    () => ({ color: colors.ink, size: sizing.kansoIconLg }),
    [colors.ink, sizing.kansoIconLg],
  )

  return (
    <View ref={ref} style={style} testID={testID}>
      <Pressable
        aria-checked={isSelected}
        aria-disabled={isDisabled}
        aria-label={label}
        role="radio"
        {...props}
        {...feedback.handlers}
        disabled={isDisabled}
        onPress={chooseThen(state, value, onPress)}
        style={composeStyles<ViewStyle>(own.cell, feedback.ring)}
      >
        {feedback.layer}
        <View
          accessibilityElementsHidden
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={isDisabled ? own.disabled : undefined}
        >
          <IconStyleContext value={icon}>{children}</IconStyleContext>
        </View>
        {isSelected ? <View style={own.ring} /> : null}
      </Pressable>
    </View>
  )
}

GlyphPicker.Item = GlyphPickerItem

export { GlyphPicker, GlyphPickerItem }
export type { GlyphPickerItemProps, GlyphPickerProps }
