import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'

import {
  checkPath,
  closePath,
  gridSize,
  minusPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { Children, useId } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'
import Svg, {
  ClipPath,
  Defs,
  Line,
  Path,
  Pattern,
  Rect,
} from 'react-native-svg'

import type { IconStyle } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import { useForcedColors } from '../../field/contrast'
import { HIDDEN } from '../../glyphs/hidden'
import { IconStyleContext, useIconStyle } from '../../glyphs/icon-style'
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
// `size="xl"` is a 24dp box that holds a glyph: a 24dp circle, a 24dp square
// with 5dp corners, a 24 by 14 pill with 7dp corners and 5dp above and below,
// and a 16dp square turned 45° with 3dp corners and 4dp all round, so a row of
// mixed shapes lines up. The sizes are web's, which fall between the steps of
// any scale, as the marks' own measures, and stay as they are at every text
// size: a mark is a graphic, not text.
//
// Shape and state are independent: any shape takes any state. The state is
// drawn as Kanso's canvas draws it:
//
// - `done` is filled `ink`; `now` is filled `accent`, the one thing happening
//   now and the only place the accent goes; `caution`, something that needs
//   attention without being late, is filled `caution`.
// - `next` is empty inside an `ink` outline.
// - `late` is a `caution` outline over Kanso's hatch: stripes of `caution` and
//   `caution-stripe` at 135°, 2dp wide, 2dp apart, or 3dp apart at `xl`, as
//   the canvas's `sm-late` and `dm-late` draw them, so late reads by its
//   pattern and not by its colour alone.
// - `missed` is an `ink` outline crossed by one stroke from its top right to
//   its bottom left, and `skipped` an `ink-muted` outline with a bar across
//   its middle; at `xl` the glyph says it instead of the stroke.
//
// The outlines are 1.5dp, and 2dp at `xl`; the stroke and the bar are as
// thick as the outline. React Native has no repeating gradient, so the
// hatch, the stroke and the bar are drawn with react-native-svg, clipped to
// the shape, as Meter draws its hatch. The diamond is a square turned 45°, so
// the bar and the stripes are drawn turned back inside it, and read on screen
// as they do on the other shapes: the bar level and the stripes at 135°. The
// stroke runs upright there, from the top corner to the bottom one: at the
// other shapes' angle it would run parallel to two of the diamond's edges and
// read as one of late's stripes, and upright it is a line through two
// corners, as it is on the other shapes.
//
// At `xl` a state has a glyph, drawn in the middle of the mark: `done` a
// check in `on-ink`, `missed` a cross in `ink` and `skipped` a minus in
// `ink-muted`, kanso-ui-core's `checkPath`, `closePath` and `minusPath`, the
// paths kanso-ui draws. core publishes them at Material Symbols' regular
// weight, so each is drawn with a stroke of one grid unit in its own colour,
// with round joins, which draws it at about weight 700, as the canvas's
// glyphs are, and as kanso-ui thickens them. They are svg rather than an icon
// font, so the two libraries draw the same glyph and no font has to load. The
// glyph is 16dp in a circle or a square, 14 in a pill and 12 in a diamond,
// turned back upright there. `glyph` replaces the state's own with the call
// site's, which reads the slot's colour and size through `useIconStyle()`,
// and `null` draws none; `next`, `now` and `caution` have none of their own,
// and draw a call site's in `ink`, `on-accent` and `on-ink`. A late mark's
// hatch leaves no room for one, and the smaller sizes none either, so
// `glyph` is ignored there. None of it mirrors in right to left: a check, a
// cross and a stroke say the same thing in either direction.
//
// Done, now and caution differ in colour alone, so the label says the state
// in words, and the mark, glyph included, is hidden from assistive
// technology: a screen reader reads "First item · late", never a shape.
// A mark with no label stands beside words a row already draws, such as its
// supporting line.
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
// colour, which the mode keeps and recolours to `CanvasText`, as Meter's fill
// is; `now`'s border is `Highlight`, a system colour the mode keeps, as
// Navigation's current destination is, and `next` keeps its own border. What
// is drawn in svg takes the mode's own colours, as Meter's hatch does: the
// outlines, the stroke and the hatch's stripes `CanvasText` over `Canvas`, and
// `skipped`'s outline and bar `GrayText`, at every size. The glyph is
// `HighlightText` on `now`, `Canvas` on the other filled marks, whose fill is
// the mode's `CanvasText` border, and the outline's colour inside one. iOS
// and Android keep the fill.

// The outline, and the stroke and bar drawn as thick, at `md` and `lg` and at
// `xl`.
const OUTLINE = 1.5
const OUTLINE_XL = 2

// The hatch's stripes and the gap between them; the gap is 3dp at `xl`.
const STRIPE = 2
const STRIPE_GAP_XL = 3

type Colors = ResolvedTheme['colors']

type StatusMarkProps = {
  /**
   * The words beside the mark: the type and the state, such as "First item ·
   * late". Leave it out only where the row around the mark already says
   * both.
   */
  readonly children?: ReactNode
  /**
   * The icon drawn inside an `xl` mark in place of the state's own: `done`
   * draws a check, `missed` a cross and `skipped` a minus, and the others
   * none. `null`, `false` or `''` draws none. Replacing or removing the
   * glyph on `missed` or `skipped` leaves an outline that reads like `next`,
   * and the words beside the mark tell them apart. It takes the slot's colour
   * and size through `useIconStyle()`, as the library's other icon slots hand
   * them, and keeps that size at every text size: a string cannot stand
   * directly in a `View` on iOS and Android, so an icon drawn as text goes
   * inside a `Text` with `allowFontScaling={false}`. The pill and the diamond
   * fit their glyph with some inset, so a glyph whose ink runs to the edge of
   * its square can cross their outline. Ignored with `late` and at `md` and
   * `lg`.
   */
  readonly glyph?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * What kind of thing the row is, mapped by the product to one of the four
   * shapes and kept to that mapping everywhere. Defaults to `circle`.
   */
  readonly shape?: StatusMarkShape | undefined
  /**
   * `md`, the default, for rows and status lines; `lg` for legends, keys and
   * empty states; and `xl`, a 24dp mark that holds a glyph.
   */
  readonly size?: StatusMarkSize | undefined
  /**
   * How the thing stands: `done`, the default, filled `ink`; `next`,
   * outlined; `now`, `accent`, for the one thing happening now; `late`,
   * hatched in `caution`; `missed`, outlined and crossed; `skipped`,
   * outlined in `ink-muted` with a bar; and `caution`, filled `caution`, for
   * something that needs attention but is not late. Say the state in the
   * label too.
   */
  readonly state?: StatusMarkState | undefined
  readonly style?: StyleProp<ViewStyle>
} & Omit<ViewProps, 'children' | 'style'>

type StatusMarkShape = 'circle' | 'diamond' | 'pill' | 'square'

type StatusMarkSize = 'lg' | 'md' | 'xl'

type StatusMarkState =
  | 'caution'
  | 'done'
  | 'late'
  | 'missed'
  | 'next'
  | 'now'
  | 'skipped'

// Each shape at each size: its width, height and corner, and the room beside
// and above it, which a turned square takes for its corners and an `xl` mark
// to fill its 24dp box.
const SHAPES = {
  circle: {
    lg: [16, 16, 8, 0, 0],
    md: [10, 10, 5, 0, 0],
    xl: [24, 24, 12, 0, 0],
  },
  diamond: {
    lg: [12, 12, 2, 2, 0],
    md: [8, 8, 1.5, 1, 0],
    xl: [16, 16, 3, 4, 4],
  },
  pill: {
    lg: [22, 12, 6, 0, 0],
    md: [14, 8, 4, 0, 0],
    xl: [24, 14, 7, 0, 5],
  },
  square: {
    lg: [14, 14, 3.5, 0, 0],
    md: [9, 9, 2.5, 0, 0],
    xl: [24, 24, 5, 0, 0],
  },
} as const satisfies Record<
  StatusMarkShape,
  Record<StatusMarkSize, readonly [number, number, number, number, number]>
>

// The glyph's side in each shape at `xl`.
const GLYPH_SIZES = {
  circle: 16,
  diamond: 12,
  pill: 14,
  square: 16,
} as const satisfies Record<StatusMarkShape, number>

// How each state is drawn, and in what: a fill, an outline, or, in svg, an
// outline over the hatch, crossed by a stroke or with a bar.
const DRAWN = {
  caution: ['fill', 'caution'],
  done: ['fill', 'ink'],
  late: ['hatch', 'caution'],
  missed: ['slash', 'ink'],
  next: ['outline', 'ink'],
  now: ['fill', 'accent'],
  skipped: ['bar', 'inkMuted'],
} as const satisfies Record<
  StatusMarkState,
  readonly ['bar' | 'fill' | 'hatch' | 'outline' | 'slash', keyof Colors]
>

type GlyphState = Exclude<StatusMarkState, 'late'>

// The colour a glyph is drawn in on each state that takes one.
const GLYPH_COLORS = {
  caution: 'onInk',
  done: 'onInk',
  missed: 'ink',
  next: 'ink',
  now: 'onAccent',
  skipped: 'inkMuted',
} as const satisfies Record<GlyphState, keyof Colors>

// The same under forced colours, in the mode's own: `HighlightText` on
// `now`'s `Highlight`, `Canvas` on the other fills, which the mode draws in
// `CanvasText`, and the outline's colour inside one.
const FORCED_GLYPH_COLORS = {
  caution: 'Canvas',
  done: 'Canvas',
  missed: 'CanvasText',
  next: 'CanvasText',
  now: 'HighlightText',
  skipped: 'GrayText',
} as const satisfies Record<GlyphState, string>

// Each state's own glyph, the path of kanso-ui-core's it draws.
const GLYPH_PATHS: Partial<Record<GlyphState, string>> = {
  done: checkPath,
  missed: closePath,
  skipped: minusPath,
}

const styles = StyleSheet.create({
  diamond: { transform: [{ rotate: '45deg' }] },
  // A glyph in a diamond, turned back upright.
  glyph: { transform: [{ rotate: '-45deg' }] },
  mark: {
    alignItems: 'center',
    flexGrow: 0,
    flexShrink: 0,
    justifyContent: 'center',
  },
  root: { alignItems: 'center', flexDirection: 'row' },
  svg: StyleSheet.absoluteFill,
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

type Measures = {
  readonly corner: number
  readonly height: number
  readonly outline: number
  readonly width: number
}

/**
 * The outline, the hatch, the stroke or the bar of a mark drawn in svg: the
 * outline inset by half its thickness so it lies inside the shape, the rest
 * clipped to the shape. Inside a turned diamond each is turned back.
 */
function Drawing({
  color,
  corner,
  forced,
  height,
  kind,
  muted,
  outline,
  stripeGap,
  turned,
  width,
}: Measures & {
  readonly color: string
  readonly forced: boolean
  readonly kind: 'bar' | 'hatch' | 'outline' | 'slash'
  // Drawn in `GrayText` under forced colours, as `skipped` is at every size.
  readonly muted: boolean
  readonly stripeGap: number
  readonly turned: boolean
}) {
  const { colors } = useTheme()
  // A pattern and a clip are found by their ids, unique in the page under
  // React Native Web, as Meter's hatch is.
  const id = useId()
  const hatch = `hatch${id}`
  const clip = `clip${id}`
  const stroke = forced ? (muted ? 'GrayText' : 'CanvasText') : color
  const period = STRIPE + stripeGap
  const line = lineOf(kind, width, height, turned)

  return (
    <Svg {...HIDDEN} height={height} style={styles.svg} width={width}>
      <Defs>
        {kind === 'hatch' ? (
          <Pattern
            height={period}
            id={hatch}
            // The diamond is turned already, so its stripes are not.
            patternTransform={turned ? undefined : 'rotate(45)'}
            patternUnits="userSpaceOnUse"
            width={period}
          >
            <Rect
              fill={forced ? 'Canvas' : colors.cautionStripe}
              height={period}
              width={period}
            />
            <Rect
              fill={forced ? 'CanvasText' : colors.caution}
              height={period}
              width={STRIPE}
            />
          </Pattern>
        ) : null}
        {line === undefined ? null : (
          <ClipPath id={clip}>
            <Rect height={height} rx={corner} ry={corner} width={width} />
          </ClipPath>
        )}
      </Defs>
      {kind === 'hatch' ? (
        <Rect
          fill={`url(#${hatch})`}
          height={height}
          rx={corner}
          ry={corner}
          width={width}
        />
      ) : null}
      {line === undefined ? null : (
        <Line
          clipPath={`url(#${clip})`}
          stroke={stroke}
          strokeWidth={outline}
          x1={line[0]}
          x2={line[2]}
          y1={line[1]}
          y2={line[3]}
        />
      )}
      <Rect
        fill="none"
        height={height - outline}
        rx={corner - outline / 2}
        ry={corner - outline / 2}
        stroke={stroke}
        strokeWidth={outline}
        // Inset by half the stroke so it falls inside the box, through a
        // transform rather than `x` and `y`: react-native-svg's `RectProps`
        // redeclares those two without a comment of its own, so they take the
        // `@deprecated` of the translate props of the same names.
        transform={[{ translateX: outline / 2 }, { translateY: outline / 2 }]}
        width={width - outline}
      />
    </Svg>
  )
}

/**
 * A state's own glyph: kanso-ui-core's path on its 24-unit grid, in the
 * slot's colour and size, thickened by a stroke of one grid unit with round
 * joins to about weight 700.
 */
function Glyph({ path }: { readonly path: string }) {
  const { color, size } = useIconStyle()

  return (
    <Svg
      {...HIDDEN}
      color={color}
      fill="currentColor"
      height={size}
      viewBox={`0 0 ${gridSize} ${gridSize}`}
      width={size}
    >
      <Path
        d={path}
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth={1}
      />
    </Svg>
  )
}

/**
 * The glyph an `xl` mark draws: the call site's, or the state's own, in the
 * slot's colour and size; `null` when there is none.
 */
function glyphOf(
  state: GlyphState,
  glyph: ReactNode,
  shape: StatusMarkShape,
  forced: boolean,
  colors: Colors,
): ReactNode {
  const path = GLYPH_PATHS[state]
  const drawn =
    glyph === undefined ? (
      path === undefined ? null : (
        <Glyph path={path} />
      )
    ) : (
      glyph
    )
  if (drawn === null || rendersNothing(drawn)) {
    return null
  }
  return (
    <IconStyleContext value={glyphStyleOf(state, shape, forced, colors)}>
      {drawn}
    </IconStyleContext>
  )
}

/** The colour and size the glyph slot hands what it draws. */
function glyphStyleOf(
  state: GlyphState,
  shape: StatusMarkShape,
  forced: boolean,
  colors: Colors,
): IconStyle {
  return {
    color: forced ? FORCED_GLYPH_COLORS[state] : colors[GLYPH_COLORS[state]],
    size: GLYPH_SIZES[shape],
  }
}

/**
 * Where the stroke or the bar runs, from one end to the other, at `md` and
 * `lg`: the stroke from the top right to the bottom left and the bar level
 * through the middle, as the screen shows them. In a turned diamond the
 * stroke runs upright on screen, from the top corner to the bottom one, which
 * is the square's own diagonal from its top left, and the bar runs level, the
 * square's other diagonal.
 */
function lineOf(
  kind: 'bar' | 'hatch' | 'outline' | 'slash',
  width: number,
  height: number,
  turned: boolean,
): readonly [number, number, number, number] | undefined {
  if (kind === 'slash') {
    return turned ? [0, 0, width, height] : [width, 0, 0, height]
  }
  if (kind === 'bar') {
    return turned ? [0, height, width, 0] : [0, height / 2, width, height / 2]
  }
  return undefined
}

function markStyleOf(
  [width, height, corner, beside, above]: readonly [
    number,
    number,
    number,
    number,
    number,
  ],
  kind: 'bar' | 'fill' | 'hatch' | 'outline' | 'slash',
  color: string,
  outline: number,
  forced: boolean,
): ViewStyle {
  const shape = {
    borderRadius: corner,
    height,
    marginHorizontal: beside,
    marginVertical: above,
    width,
  }
  if (kind === 'outline') {
    return { ...shape, borderColor: color, borderWidth: outline }
  }
  if (kind !== 'fill') {
    return shape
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
 * what state it is in. The shape is the type and the drawing the state; the
 * label says both in words, and the mark itself is hidden from assistive
 * technology. At `size="xl"` it holds a glyph, the state's own or `glyph`.
 * It is never a target: the row around it is.
 *
 * ```tsx
 * <StatusMark shape="square" state="late">First item · late</StatusMark>
 * ```
 */
function StatusMark({
  children,
  glyph,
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
  const measured = SHAPES[shape][size]
  const [width, height, corner] = measured
  const [kind, colorKey] = DRAWN[state]
  const color = theme.colors[colorKey]
  // `now` keeps a `Highlight` border under forced colours, a system colour
  // the mode leaves as it is; every other fill is recoloured `CanvasText`.
  const markColor = forced && state === 'now' ? 'Highlight' : color
  const outline = size === 'xl' ? OUTLINE_XL : OUTLINE
  const turned = shape === 'diamond'
  // At `xl` the glyph says missed and skipped, so the stroke and the bar give
  // way to it and the outline stands alone.
  const drawn =
    size === 'xl' && (kind === 'bar' || kind === 'slash') ? 'outline' : kind
  const inner =
    size !== 'xl' || state === 'late'
      ? null
      : glyphOf(state, glyph, shape, forced, theme.colors)
  const mark = (
    <View
      aria-hidden
      style={composeStyles<ViewStyle>(
        styles.mark,
        markStyleOf(
          measured,
          kind === 'fill' || kind === 'outline' ? kind : 'hatch',
          markColor,
          outline,
          forced,
        ),
        turned ? styles.diamond : undefined,
      )}
    >
      {kind === 'fill' || kind === 'outline' ? null : (
        <Drawing
          color={color}
          corner={corner}
          forced={forced}
          height={height}
          kind={drawn === 'fill' ? 'outline' : drawn}
          muted={state === 'skipped'}
          outline={outline}
          stripeGap={size === 'xl' ? STRIPE_GAP_XL : STRIPE}
          turned={turned}
          width={width}
        />
      )}
      {inner === null ? null : (
        <View style={turned ? styles.glyph : undefined}>{inner}</View>
      )}
    </View>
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
