import type { ReactNode } from 'react'
import type {
  Insets,
  LayoutChangeEvent,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { I18nManager, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'

import type { IconStyle } from '../glyphs/icon-style'
import type { ResolvedTheme } from '../theme/scope'

import { useShown } from '../control/shown'
import { CheckGlyph } from '../glyphs'
import { IconStyleContext } from '../glyphs/icon-style'
import { useReducedMotion, useReduceMotion } from '../motion'
import { TARGET_SIZE } from '../press'
import { withOpacity } from '../theme/color'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useTypeRole, useWeightFace } from '../typography/roles'
import { CHECK_SHIFT, GLYPH_SIZE, styles, stylesOf } from './styles'

// The pill Kanso's Chip page draws (`k-chip`), shared by Chip and ChipGroup's
// chip so the two cannot drift, as web's `src/chip` is. Not a component of the
// library's own and not exported from the package. A 32dp pill with a 1dp
// `outline` edge and nothing behind it, 12dp of inline padding, and the label
// in `t-body-small`'s 14dp at weight 500 in `ink`. An icon is Kanso's 18dp,
// tucked 2dp into the padding, 6dp before the label, in the label's colour.
//
// **Selected, the pill fills with `ink`**, its edge the same, the label
// turns `on-ink`, and the check stands before the label: the fill and the
// check are the two cues, and the check is a shape, so a selection reads in
// greyscale. Selected is ink in every product: Kanso's page says not to
// colour chips, so a product's accent never reaches one. There is no shadow:
// Material Design's elevated chip is deprecated and draws the outlined one.
//
// **A selection moves nothing.** A chip that can be selected and has no icon
// of its own keeps the check's slot at its leading end, whether or not it is
// drawing it, so the chip keeps its width. Unselected, its label is drawn
// back by half the room the slot takes, its 18dp less the 2dp tuck and the
// 6dp gap after it, `(18 − 2 + 6) / 2`, 11dp, so a bare label sits in the
// middle of its pill. Beside a remove button the label stays where the slot
// leaves it, since the end is the button's. A chip given an icon keeps its
// width the same way, since the check takes the icon's place in the same
// slot. A chip that can never be selected, an assist chip or one in a group
// that does not select, has no room to keep.
//
// **The check fades in and out**, and a bare label slides over to make way
// for it, over `durationShort2` on the standard curve with the fill, as on
// web, and at once under reduced motion. Web opens the slot and eases the
// padding, which a browser lays out again on every frame; here the slot is
// always open, and the check and the label move by an opacity and a transform
// alone, so no frame of it waits on a layout. Where the check takes an icon's
// place it does so at once, as on web.
//
// **The label is one line, cut short with an ellipsis.** The chip is never
// wider than what holds it, which leaves the label a width to be cut at, and
// a screen reader still reads all of it.
//
// The fill, the edge and the label's colour ease over `durationShort2` on the
// standard curve, and change at once under reduced motion.
//
// **A disabled chip is translucent**, its content `ink` at Kanso's 38% and
// its edge `ink` at 12%, over whatever is behind it; a selected one keeps a
// fill of `ink` at 12% and its check, so it still reads as selected. Kanso's
// page draws no disabled chip and asks for one that cannot apply to be left
// out, so this is for the call site that keeps one.
//
// The state layers, the ripple and the focus ring are src/press's, through
// its `kanso`: the label's colour at Kanso's 8%, 10% and 12%, the press drawn
// once, and Kanso's ring, 2dp of `focus-ring` 2dp outside the pill.
//
// **The target departs from Kanso's 48dp, as web's does.** Across, it is the
// chip's width or 48dp, whichever is wider, centred on the chip. Up and down
// it reaches half the 8dp that chips wrap apart, not the 8dp a 48dp target
// would ask: a full reach would lay one row's target over the next one's, and
// a press just under one chip could go to the chip below it. Halfway, two
// rows' targets meet in the middle of the gap.
//
// TokenField's token keeps the pill as it was before the family moved, from
// `tokenPaintOf` and src/chip/styles's `tokenStylesOf`: Material Design's
// input chip, in outline variant round nothing, or the secondary container
// once selected, its label in label large. A token is part of a field rather
// than of the selection family, and moves with the fields.

/** How a chip's check is drawn, and the label beside it, from `useCheck`. */
type Check = {
  /** Whether the check has been drawn, and so is still there to fade. */
  readonly drawn: boolean
  /** The label's shift, for a label the check moves. */
  readonly label: AnimatedStyle<TextStyle> | undefined
  /** The check's opacity. */
  readonly mark: AnimatedStyle<ViewStyle>
}

/** The colours a chip draws in one state. */
type Paint = {
  /** The label's colour. */
  readonly content: string
  readonly fill: string
  /** The glyph's colour, the check's or an icon's. */
  readonly glyph: string
  /** The state layer's and the ripple's colour. */
  readonly layer: string
  readonly rule: string
}

const CHECK = <CheckGlyph />

/**
 * What a chip draws before its label: its own icon, which the check takes the
 * place of while it is selected, or the slot a selectable chip with no icon
 * keeps for its check. Nothing for a chip with neither. The slot hands the
 * glyph its colour and size through `useIconStyle()`.
 */
function ChipGlyph({
  check,
  disabled,
  icon,
  selectable,
  selected,
}: {
  readonly check: Check
  readonly disabled: boolean
  readonly icon: ReactNode
  readonly selectable: boolean
  readonly selected: boolean
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const bare = !hasIcon(icon)

  if (bare && !selectable) {
    return null
  }

  // A check fading out keeps the colour it was drawn in, since the fill it
  // sits on is fading with it.
  const { glyph: color } = paintOf(theme, {
    disabled,
    selected: selected || bare,
  })

  return (
    <IconStyleContext value={iconStyleOf(color, theme.sizing)}>
      <View style={composeStyles<ViewStyle>(own.glyph, own.glyphStart)}>
        {bare ? (
          check.drawn ? (
            <Animated.View style={check.mark}>{CHECK}</Animated.View>
          ) : null
        ) : selected ? (
          CHECK
        ) : (
          icon
        )}
      </View>
    </IconStyleContext>
  )
}

/**
 * The label a chip draws, on one line and cut short with an ellipsis, in the
 * colour `useEasedColors` eases: Kanso's, or label large for a `token`.
 * `shift` is where `useCheck` draws it.
 */
function ChipLabel({
  children,
  color,
  shift,
  token = false,
}: {
  readonly children: ReactNode
  readonly color: AnimatedStyle<TextStyle>
  readonly shift?: AnimatedStyle<TextStyle>
  readonly token?: boolean
}) {
  const theme = useTheme()
  const role = useTypeRole(token ? 'labelLarge' : 'tBodySmall')
  // Kanso's label: `t-body-small`'s 14dp at weight 500, in the face for
  // 500 rather than the role's 400.
  const medium = useWeightFace('tBodySmall', theme.typography.weightMedium)

  return (
    <Animated.Text
      numberOfLines={1}
      style={composeStyles<AnimatedStyle<TextStyle>>(
        role,
        token ? undefined : medium,
        styles.label,
        color,
        shift,
      )}
    >
      {children}
    </Animated.Text>
  )
}

/** Whether a chip was given an icon, whose place the check takes. */
function hasIcon(icon: ReactNode): boolean {
  return icon !== undefined && icon !== null
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[GLYPH_SIZE] }
}

/**
 * Records a chip's width for its target, then calls the call site's own
 * `onLayout`. Built by a call rather than declared in a component, which is
 * what react-perf's jsx-no-new-function-as-prop is after; the React Compiler
 * memoises the result on its inputs.
 */
function measureThen(
  setWidth: (width: number) => void,
  onLayout: ((event: LayoutChangeEvent) => void) | null | undefined,
) {
  return (event: LayoutChangeEvent) => {
    setWidth(event.nativeEvent.layout.width)
    onLayout?.(event)
  }
}

/**
 * The colours a chip draws, as the header sets them out. Transparent is
 * written as the colour it eases to or from at no opacity, since Reanimated
 * reads `transparent` as black at none and an ease from it would darken on
 * the way.
 */
function paintOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    disabled,
    selected,
  }: {
    readonly disabled: boolean
    readonly selected: boolean
  },
): Paint {
  const clearFill = withOpacity(colors.ink, 0)

  if (disabled) {
    const content = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )
    const container = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContainer,
    )

    return {
      content,
      fill: selected ? container : clearFill,
      glyph: content,
      layer: colors.ink,
      rule: selected ? withOpacity(colors.ink, 0) : container,
    }
  }

  if (selected) {
    return {
      content: colors.onInk,
      fill: colors.ink,
      glyph: colors.onInk,
      layer: colors.onInk,
      rule: colors.ink,
    }
  }

  return {
    content: colors.ink,
    fill: clearFill,
    glyph: colors.ink,
    layer: colors.ink,
    rule: colors.outline,
  }
}

/**
 * The target the header sets out: half the gap chips wrap apart above and
 * below, and across, whatever brings the chip up to 48dp wide. `gap` is the
 * gap the chips wrap apart by, Kanso's 8dp, or a token's.
 */
function targetOf(width: number, gap: number): Insets {
  const across = Math.max(0, (TARGET_SIZE - width) / 2)
  const reach = gap / 2

  return { bottom: reach, left: across, right: across, top: reach }
}

/**
 * TokenField's colours, the pill as it was before the family moved: outline
 * variant round nothing, or the secondary container pair once selected, and
 * on surface at the disabled opacities while disabled.
 */
function tokenPaintOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    disabled,
    selected,
  }: {
    readonly disabled: boolean
    readonly selected: boolean
  },
): Paint {
  const clearFill = withOpacity(colors.secondaryContainer, 0)
  const clearRule = withOpacity(colors.outlineVariant, 0)

  if (disabled) {
    const content = withOpacity(
      colors.onSurface,
      stateLayerOpacity.disabledContent,
    )
    const container = withOpacity(
      colors.onSurface,
      stateLayerOpacity.disabledContainer,
    )

    return {
      content,
      fill: selected ? container : clearFill,
      glyph: content,
      layer: colors.onSurface,
      rule: selected ? clearRule : container,
    }
  }

  if (selected) {
    return {
      content: colors.onSecondaryContainer,
      fill: colors.secondaryContainer,
      glyph: colors.onSecondaryContainer,
      layer: colors.onSecondaryContainer,
      rule: clearRule,
    }
  }

  return {
    content: colors.onSurfaceVariant,
    fill: clearFill,
    glyph: colors.primary,
    layer: colors.onSurface,
    rule: colors.outlineVariant,
  }
}

/**
 * A chip's check on its way in and out, and the label it moves: a bare label,
 * on a chip that can be selected and carries neither an icon nor a remove
 * button, sits back in the middle of its pill while there is no check.
 */
function useCheck({
  icon,
  removable,
  selectable,
  selected,
}: {
  readonly icon: ReactNode
  readonly removable: boolean
  readonly selectable: boolean
  readonly selected: boolean
}): Check {
  const { drawn, progress } = useShown(selected)
  const back = I18nManager.isRTL ? CHECK_SHIFT : -CHECK_SHIFT

  const mark = useAnimatedStyle(() => {
    'worklet'
    return { opacity: progress.get() }
  })
  const label = useAnimatedStyle(() => {
    'worklet'
    return { transform: [{ translateX: back * (1 - progress.get()) }] }
  })

  return {
    drawn,
    label: selectable && !removable && !hasIcon(icon) ? label : undefined,
    mark,
  }
}

/**
 * The container's fill and rule and the label's colour, easing to the paint
 * they are given, or there at once under reduced motion.
 */
function useEasedColors({ content, fill, rule }: Paint) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }

  const container = useAnimatedStyle(() => {
    'worklet'
    return {
      backgroundColor: reduceMotion ? fill : withTiming(fill, timing),
      borderColor: reduceMotion ? rule : withTiming(rule, timing),
    }
  })
  const label = useAnimatedStyle(() => {
    'worklet'
    return { color: reduceMotion ? content : withTiming(content, timing) }
  })

  return { container, label }
}

export {
  ChipGlyph,
  ChipLabel,
  measureThen,
  paintOf,
  targetOf,
  tokenPaintOf,
  useCheck,
  useEasedColors,
}
export type { Paint }
