import type { ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'

import type { ResolvedTheme } from '../theme/scope'

import { CheckGlyph, IndeterminateGlyph } from '../glyphs'
import { useReducedMotion, useReduceMotion } from '../motion'
import { withOpacity } from '../theme/color'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'

// The box Kanso's Checkbox page draws (`k-check`), apart from the press
// around it: Checkbox draws it inside its state layer, and a list row that
// selects draws it in its leading slot, where the row is what a screen reader
// hears and presses.
//
// A 20dp box with 6dp corners and a 2dp `outline` edge on `kanso-surface`.
// Checked, it fills with `ink` and shows a tick in `on-ink`; indeterminate,
// the same fill with a bar. A checked box is told by its fill and its mark,
// not by a hue, so it reads in greyscale, and it is ink in every product.
// Disabled, the edge or the fill drops to `ink` at Kanso's 38%, with the mark
// in the surface showing through. Invalid, the edge, or the fill once
// checked, is `critical`, Kanso's error colour, with the tick in
// `on-critical`. The corner is a literal: Kanso's page gives 6dp, a step the
// shape scale does not carry.

/** Which pair of colours the box is drawn in. */
type CheckboxTone = 'error' | 'marked' | 'unmarked'

// The box's side, its rule and its corner, from Kanso's page, and the glyph's
// side, centred over the box, rule included.
const BOX_SIZE = 20
const BOX_CORNER = 6
const BOX_RULE = 2
const GLYPH_SIZE = 18

const styles = StyleSheet.create({
  box: {
    borderRadius: BOX_CORNER,
    borderWidth: BOX_RULE,
    height: BOX_SIZE,
    width: BOX_SIZE,
  },
})

// Where the glyph sits over the box, which the view around both centres. Over
// the box rather than inside it, since a box's children are laid out inside
// its rule and the glyph covers the rule as well.
const glyphs = new Map<number, ViewStyle>()

/**
 * The box and its glyph, centred in a square view `within` across: the
 * Checkbox's 40dp state layer, or a row's 24dp slot.
 */
function CheckboxBox({
  isDisabled = false,
  isIndeterminate = false,
  isSelected,
  tone,
  within,
}: {
  readonly isDisabled?: boolean
  readonly isIndeterminate?: boolean
  readonly isSelected: boolean
  readonly tone?: CheckboxTone
  readonly within: number
}) {
  const theme = useTheme()
  const marked = isSelected || isIndeterminate
  const paint = paintOf(theme, {
    isDisabled,
    marked,
    tone: tone ?? (marked ? 'marked' : 'unmarked'),
  })
  const box = useBoxColors(paint)
  const Glyph = isIndeterminate
    ? IndeterminateGlyph
    : isSelected
      ? CheckGlyph
      : null

  return (
    <>
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(styles.box, box)}
      />
      {Glyph === null ? null : (
        <Glyph color={paint.glyph} size={GLYPH_SIZE} style={glyphAt(within)} />
      )}
    </>
  )
}

// The glyph's place over a box centred `within` across, kept per size so a
// render hands the same style each time.
function glyphAt(within: number): ViewStyle {
  const known = glyphs.get(within)

  if (known !== undefined) {
    return known
  }

  const inset = (within - GLYPH_SIZE) / 2
  const style = { left: inset, position: 'absolute', top: inset } as const

  glyphs.set(within, style)
  return style
}

/**
 * What the box is painted in: its fill, its rule and the glyph's colour, as
 * the header sets them out. Where Kanso draws no rule it is the fill made
 * clear rather than plain transparent black, so the box eases through its own
 * colour rather than through grey.
 */
function paintOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    isDisabled,
    marked,
    tone,
  }: {
    readonly isDisabled: boolean
    readonly marked: boolean
    readonly tone: CheckboxTone
  },
) {
  const disabled = withOpacity(
    colors.ink,
    stateLayerOpacity.kansoDisabledContent,
  )

  if (marked) {
    const fill = isDisabled
      ? disabled
      : tone === 'error'
        ? colors.critical
        : colors.ink
    const glyph = isDisabled
      ? colors.kansoSurface
      : tone === 'error'
        ? colors.onCritical
        : colors.onInk

    return { fill, glyph, rule: withOpacity(fill, 0) }
  }

  const rule = isDisabled
    ? disabled
    : tone === 'error'
      ? colors.critical
      : colors.outline

  return {
    fill: isDisabled
      ? withOpacity(colors.kansoSurface, 0)
      : colors.kansoSurface,
    glyph: colors.onInk,
    rule,
  }
}

// The box's fill and rule, eased to as the state changes.
function useBoxColors({ fill, rule }: { fill: string; rule: string }) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }

  return useAnimatedStyle(() => {
    'worklet'
    return {
      backgroundColor: reduceMotion ? fill : withTiming(fill, timing),
      borderColor: reduceMotion ? rule : withTiming(rule, timing),
    }
  })
}

export type { CheckboxTone }

export { CheckboxBox }
