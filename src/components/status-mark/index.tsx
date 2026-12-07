import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'

import { Children } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'

import { useForcedColors } from '../../field/contrast'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Kanso's status mark (`k-mark`, with its `k-status` label), as kanso-ui's
// StatusMark draws it: a small shape before the words that say what a row is
// and what state it is in. Material Design has no counterpart; the shapes are
// Material Design's expressive ones, and the label follows the status line
// Kanso draws it in.
//
// The shape is the type, and each product maps its own types to the four: a
// 10dp circle, a 14 by 8 pill with 4dp corners, an 8dp square turned 45° with
// 1.5dp corners and 1dp either side, so it takes the room its corners reach,
// and a 9dp square with 2.5dp corners. `size="lg"`, for a legend, a key or an
// empty state, draws them at 16, 22 by 12, 12 with 2dp either side, and 14.
// The sizes are web's, which fall between the steps of any scale, as the
// marks' own measures. The fill is the state: `done` is filled `ink`, `next`
// is empty inside a 1.5dp `ink` border, `late` is `caution` and `now` is
// `accent`, the one thing happening now and the only place the accent goes.
//
// Done, late and now differ in colour alone, so the label says the state in
// words, and the mark is hidden from assistive technology: a screen reader
// reads "First item · late", never a shape. A mark with no label stands
// beside words a row already draws, such as its supporting line.
//
// The label is `ink-muted` in `t-label`'s size and line height at weight
// 400, 8dp after the mark, which is centred on the label as a whole, as
// Kanso's `k-status` centres it: on a label that wraps, the mark sits between
// its lines. The label is one text, so the row holds two items, the mark and
// the words: an element inside the label, such as a figure in `Code`, stays
// in the run of text with its spaces, and iOS reads the label as one element.
// Children that render nothing — `false`, an empty string — draw no label and
// no gap, so the mark stands alone. Kanso's preview writes "· " at the start
// of a label's state, and the stories here do too; the component writes no
// separator.
//
// Under forced colours on the web a fill is painted over as the canvas, so a
// filled mark is drawn as a border reaching its middle, in the state's
// colour, which the mode keeps and recolours, as Meter's fill is; `next`
// keeps its own border. iOS and Android keep the fill.

const NEXT_BORDER = 1.5

type StatusMarkProps = {
  /**
   * The words beside the mark: the type and the state, such as "First item ·
   * late". Leave it out only where the row around the mark already says
   * both.
   */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * What kind of thing the row is, mapped by the product to one of the four
   * shapes and kept to that mapping everywhere. Defaults to `circle`.
   */
  readonly shape?: StatusMarkShape | undefined
  /**
   * `md`, the default, for rows and status lines, and `lg` for legends, keys
   * and empty states.
   */
  readonly size?: StatusMarkSize | undefined
  /**
   * The state the fill shows: `done`, the default, filled `ink`; `next`,
   * outlined; `late`, `caution`; and `now`, `accent`, for the one thing
   * happening now. Say the state in the label too.
   */
  readonly state?: StatusMarkState | undefined
  readonly style?: StyleProp<ViewStyle>
} & Omit<ViewProps, 'children' | 'style'>

type StatusMarkShape = 'circle' | 'diamond' | 'pill' | 'square'

type StatusMarkSize = 'lg' | 'md'

type StatusMarkState = 'done' | 'late' | 'next' | 'now'

// Each shape at each size: its width, height, corner, and the room either
// side of a turned square.
const SHAPES = {
  circle: { lg: [16, 16, 8, 0], md: [10, 10, 5, 0] },
  diamond: { lg: [12, 12, 2, 2], md: [8, 8, 1.5, 1] },
  pill: { lg: [22, 12, 6, 0], md: [14, 8, 4, 0] },
  square: { lg: [14, 14, 3.5, 0], md: [9, 9, 2.5, 0] },
} as const satisfies Record<
  StatusMarkShape,
  Record<StatusMarkSize, readonly [number, number, number, number]>
>

const COLORS = {
  done: 'ink',
  late: 'caution',
  next: 'ink',
  now: 'accent',
} as const

const styles = StyleSheet.create({
  diamond: { transform: [{ rotate: '45deg' }] },
  mark: { flexGrow: 0, flexShrink: 0 },
  root: { alignItems: 'center', flexDirection: 'row' },
})

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    label: {
      color: colors.inkMuted,
      flexShrink: 1,
      minWidth: 0,
    },
    root: { gap: spacing.kansoSm },
  }),
)

function markStyleOf(
  [width, height, corner, room]: readonly [number, number, number, number],
  color: string,
  state: StatusMarkState,
  forced: boolean,
): ViewStyle {
  const shape = {
    borderRadius: corner,
    height,
    marginHorizontal: room,
    width,
  }
  if (state === 'next') {
    return { ...shape, borderColor: color, borderWidth: NEXT_BORDER }
  }
  return forced
    ? { ...shape, borderColor: color, borderWidth: Math.min(width, height) / 2 }
    : { ...shape, backgroundColor: color }
}

function rendersNothing(children: ReactNode) {
  return Children.toArray(children).every((child) => child === '')
}

/**
 * A small shape before a label that says what kind of thing a row is and
 * what state it is in. The shape is the type and the fill the state; the
 * label says both in words, and the mark itself is hidden from assistive
 * technology. It is never a target: the row around it is.
 *
 * ```tsx
 * <StatusMark shape="square" state="late">First item · late</StatusMark>
 * ```
 */
function StatusMark({
  children,
  shape = 'circle',
  size = 'md',
  state = 'done',
  style,
  ...props
}: StatusMarkProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const labelRole = useTypeRole('tLabel')
  // `t-label` at the regular weight, in its family's face for that weight
  // rather than the role's 500.
  const regular = useWeightFace('tLabel', theme.typography.weightRegular)
  const forced = useForcedColors()
  const mark = (
    <View
      aria-hidden
      style={composeStyles<ViewStyle>(
        styles.mark,
        markStyleOf(
          SHAPES[shape][size],
          theme.colors[COLORS[state]],
          state,
          forced,
        ),
        shape === 'diamond' ? styles.diamond : undefined,
      )}
    />
  )

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(styles.root, own.root, style)}
    >
      {mark}
      {rendersNothing(children) ? null : (
        <NativeText
          style={composeStyles<TextStyle>(labelRole, own.label, regular)}
        >
          {children}
        </NativeText>
      )}
    </View>
  )
}

export type {
  StatusMarkProps,
  StatusMarkShape,
  StatusMarkSize,
  StatusMarkState,
}

export { StatusMark }
