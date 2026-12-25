import type { ComponentRef, ReactNode, Ref } from 'react'
import type { PressableProps, StyleProp, View, ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { useState } from 'react'

import {
  AnimatedPressable,
  toggleState,
  useButtonAction,
  useSlotTrigger,
} from '../../button'
import {
  ChipGlyph,
  ChipLabel,
  measureThen,
  paintOf,
  targetOf,
  useCheck,
  useEasedColors,
} from '../../chip'
import { stylesOf } from '../../chip/styles'
import { warnDeprecated } from '../../deprecation'
import { TARGET_SIZE, usePressFeedback } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles } from '../../theme/styles'

// Kanso's Chip page (`k-chip`), as kanso-ui's Chip draws it. The pill is
// src/chip's, shared with ChipGroup's chip as on web, which sets out its
// measurements, colours, motion and target. `variant` picks the chip:
//
// - **A filter chip**, the default, is a toggle that reports its state as a
//   toggle Button does. Selected, it fills with `ink`, its label turns
//   `on-ink`, and the check stands before the label: two cues, one of them a
//   shape. It keeps the check's room while unselected, so selecting it moves
//   nothing.
// - **An assist chip** is an action, with a leading icon and no selected
//   state, so nothing is reported as selected and nothing ever is.
//
// Two things Material Design had and Kanso does not keep working,
// deprecated, and warn once in development: `elevated`, which raised the
// chip on a container of its own, draws the outlined chip, and
// `variant="suggestion"` draws the assist chip, the label of which is `ink`
// like every other chip's.
//
// The press is Kanso's: its state layers in the label's colour at 8%, 10%
// and 12%, drawn once, and its focus ring, 2dp of `focus-ring` 2dp outside
// the pill. The target departs from Kanso's 48dp up and down, as web's does;
// src/chip says why.
//
// **A chip placed directly inside an overlay is its trigger**, as a Button
// is, and as any React Aria pressable is on web: it fills the default slot
// src/button's slots.ts sets out, so a press inside `Menu`, `Popover`,
// `Dialog` or `Sheet` opens it, a menu's `trigger="longPress"` opens from a
// held press, the chip says whether what it opens is open, and an anchored
// overlay is placed against it. A filter chip there still changes its state
// with each press, as web's toggle does.

/** An assist or suggestion chip: an action, drawn as a plain button. */
type ChipActionProps = ChipBaseProps & {
  readonly defaultSelected?: never
  readonly isSelected?: never
  readonly onChange?: never
  /**
   * `assist` for an action the chip's context suggests, which is never
   * selected. `suggestion` is deprecated: it draws the assist chip, and warns
   * in development; use `assist`.
   */
  readonly variant: 'assist' | 'suggestion'
}

type ChipBaseProps = Omit<PressableProps, 'children' | 'disabled' | 'style'> & {
  /**
   * The chip's label. Required: the page draws no chip without one, and a
   * chip with none is an empty button to a screen reader.
   */
  readonly children: ReactNode
  /**
   * Kanso's chip is outlined and casts no shadow, so this draws the outlined
   * chip, and warns in development.
   * @default false
   * @deprecated Leave it out.
   */
  readonly elevated?: boolean
  /**
   * An icon before the label, in Kanso's 18dp slot and the label's colour,
   * which the slot hands it through `useIconStyle()`. A filter chip's check
   * takes its place while the chip is selected, so the chip keeps its width.
   */
  readonly icon?: ReactNode
  /**
   * Draws the chip disabled, and takes no presses.
   * @default false
   */
  readonly isDisabled?: boolean
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

/** A filter chip: a two-state button, the default. */
type ChipFilterProps = ChipBaseProps & {
  /**
   * Whether the chip starts selected, when it keeps its own state.
   * @default false
   */
  readonly defaultSelected?: boolean
  /**
   * Whether the chip is selected, when the call site holds the state. Pass
   * it with `onChange`.
   */
  readonly isSelected?: boolean
  /** Called with the new state when the chip is pressed, after `onPress`. */
  readonly onChange?: (isSelected: boolean) => void
  /**
   * A filter chip, a two-state button.
   * @default 'filter'
   */
  readonly variant?: 'filter'
}

type ChipProps = ChipActionProps | ChipFilterProps

/** Which of the chips page's chips a Chip is. */
type ChipVariant = 'assist' | 'filter' | 'suggestion'

/**
 * A chip. By default a filter chip, which is a two-state button reporting
 * its state as a toggle Button does: pass `isSelected` with `onChange` to
 * control it, or `defaultSelected` to let it keep its own state.
 *
 * ```tsx
 * <Chip defaultSelected>Label</Chip>
 * ```
 *
 * `variant="assist"` draws Kanso's assist chip instead: a plain button,
 * pressed with `onPress`, never selected.
 *
 * A chip placed directly inside `Menu`, `Popover`, `Dialog` or `Sheet` is its
 * trigger, as a `Button` is, and a press on it opens what it is placed in.
 *
 * A column stretches a chip across it, as it does any view; a row of chips is
 * a row that wraps. `style`, `ref` and `testID` land on the `Pressable`.
 */
function Chip({
  accessibilityHint,
  children,
  defaultSelected,
  delayLongPress,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn and to keep the deprecated prop working
  elevated = false,
  hitSlop,
  icon,
  isDisabled = false,
  isSelected,
  onBlur,
  onChange,
  onFocus,
  onHoverIn,
  onHoverOut,
  onLayout,
  onLongPress,
  onPress,
  onPressIn,
  onPressOut,
  ref,
  style,
  variant = 'filter',
  ...props
}: ChipProps) {
  const theme = useTheme()
  // Until the chip is measured it takes no reach across, rather than one
  // sized for a chip of no width.
  const [width, setWidth] = useState(TARGET_SIZE)

  const isToggle = variant === 'filter'
  const action = useButtonAction({
    defaultSelected,
    href: undefined,
    isSelected,
    isToggle,
    onChange,
    onPress,
    slot: 'default',
    type: undefined,
  })
  const {
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    onLongPress: longPress,
    onPressIn: pressIn,
    onPressOut: pressOut,
    ...triggerProps
  } = useSlotTrigger({
    accessibilityHint,
    delayLongPress,
    href: undefined,
    onHoverIn,
    onHoverOut,
    onLongPress,
    onPressIn,
    onPressOut,
    ref,
    slot: undefined,
  })
  if (elevated) {
    warnDeprecated('Chip', 'elevated', 'draws the outlined chip. Leave it out')
  }
  if (variant === 'suggestion') {
    warnDeprecated(
      'Chip',
      'variant="suggestion"',
      'draws the assist chip. Use variant="assist"',
    )
  }

  const paint = paintOf(theme, {
    disabled: isDisabled,
    selected: action.selected,
  })
  const eased = useEasedColors(paint)
  const check = useCheck({
    icon,
    removable: false,
    selectable: isToggle,
    selected: action.selected,
  })

  const feedback = usePressFeedback({
    color: paint.layer,
    corners: { borderRadius: theme.radii.kansoPill },
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    onPressIn: pressIn,
    onPressOut: pressOut,
  })

  return (
    <AnimatedPressable
      role="button"
      {...(isToggle ? toggleState(action.selected) : undefined)}
      {...props}
      {...triggerProps}
      {...feedback.handlers}
      disabled={isDisabled}
      hitSlop={hitSlop ?? targetOf(width, theme.spacing.kansoSm)}
      onLayout={measureThen(setWidth, onLayout)}
      onLongPress={longPress}
      onPress={action.onPress}
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        stylesOf(theme).pill,
        eased.container,
        feedback.ring,
        style,
      )}
    >
      {feedback.layer}
      <ChipGlyph
        check={check}
        disabled={isDisabled}
        icon={icon}
        selectable={isToggle}
        selected={action.selected}
      />
      <ChipLabel color={eased.label} shift={check.label}>
        {children}
      </ChipLabel>
    </AnimatedPressable>
  )
}

export { Chip }
export type { ChipActionProps, ChipFilterProps, ChipProps, ChipVariant }
