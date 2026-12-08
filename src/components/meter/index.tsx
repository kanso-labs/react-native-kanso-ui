import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  DimensionValue,
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { useCallback, useId, useState } from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'
import Svg, { Defs, Pattern, Rect } from 'react-native-svg'

import type { ResolvedTheme } from '../../theme/scope'

import { warnDeprecated } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { CheckCircleGlyph, ErrorGlyph } from '../../glyphs'
import { HIDDEN } from '../../glyphs/hidden'
import { countOfFor, lateFor, listSeparatorFor } from '../../i18n'
import { useLocaleOf } from '../../i18n/provider'
import { fillOf, IndicatorLabels, readingOf } from '../../indicator'
import { stylesOf as indicatorStylesOf } from '../../indicator/styles'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Kanso's Meter page (`k-meter`), as kanso-ui's Meter draws it: how much of a
// known total is done or used. A head row holds the label at its start and
// the value at its end, the row ProgressIndicator draws too, from
// `src/indicator`, and under it a 4dp track in `container` with 2dp corners,
// filled from the start in `accent` for the value's share. Kanso's page draws
// no stop at the end and no gap after the fill, and neither does this: the
// written value says how far, so the bar's length is never the only cue.
//
// The page's variants are props here, as on web.
//
// - `segments` draws one segment per item, up to eight, 2dp apart, each a
//   2dp-cornered piece of the track. Done ones take the tone, the rest
//   `container`. It is for a small count, where a continuous fill would make
//   the reader estimate a share of something that is whole numbers.
// - `late` hatches that many segments after the done ones in `caution` and
//   `caution-stripe`, 2dp stripes at 135°, drawn as an svg pattern since
//   React Native has no repeating gradient. The hatch is a pattern, so it
//   reads without colour, and the caption turns `caution` at weight 700 to
//   say "late" in words, which the page asks for beside every hatched
//   segment. kanso-ui-core holds `caution` at 4.5:1 on `paper` and
//   `kanso-surface` in every scheme, the grounds a meter sits on. With no
//   caption of the call site's, the meter writes the library's own, "1 late",
//   so a hatch is never drawn without its word.
// - `tone="ink"` fills in `ink`, for a bar that compares people rather than
//   counting towards a goal, which is the one place the page lets go of the
//   accent.
// - `size="lg"` is the page's thick meter, 8dp with 4dp corners, for a share
//   of a whole.
// - `target` draws the page's marker, 2dp across the track at that value: in
//   the fill's own content colour where it crosses the fill, and in `ink`
//   where it falls on the empty track, so it always shows. A target at the
//   value itself would put the marker across the fill's end, half on each,
//   where neither colour holds 3:1 against both; it is drawn wholly inside
//   the fill's end there instead, in the fill's content colour, which holds
//   against the fill it lies on. Drawn on the track beside the fill, in
//   `ink`, it would abut an `ink` or `accent` fill of its own colour and
//   read as the fill running 2dp further. A target at an empty meter's
//   start has no fill to lie in, and is drawn on the track, in `ink`, and so
//   is one at a fill narrower than the marker, once the track is measured,
//   which the marker would cover whole and run past.
//
// `negative` and `positive` are kept from before the move, as on web: a
// measurement can be good or bad where progress is not, and the call site
// decides which. They fill in Kanso's `negative` and `positive`, and each
// draws a glyph before the value at Kanso's 16dp small icon, an exclamation
// mark in a filled circle and a check in one, so the tone reads without its
// colour; the two circles are one outline with a different mark inside.
//
// The fill does not move to a new value, as the page says: a meter reports a
// value, and one that slid to each new value would draw something no one
// asked for. So nothing here animates, and reduced motion asks nothing of it.
//
// The role is `progressbar`, as Kanso's page and kanso-ui's Meter take: ARIA's
// `meter` is closer in meaning, but screen readers announce it unevenly, and
// React Native has no other value role, so the two libraries expose the same
// thing. A meter with a `target` keeps that role, where Kanso's page gives
// two values `img` and the whole sentence as its label: `img` drops the
// value, its bounds and its changes. The target reaches a screen reader in
// words instead, which is why `target` asks for it in `caption` or
// `valueLabel`.
//
// The value a screen reader hears is `valueLabel`, unless `valueText` says
// what is heard apart from what is drawn. A segmented meter draws its value
// in figures, "2/4", which a screen reader would read as a fraction or a
// date, so with neither prop it says the count in the library's own words
// instead, "2 of 4, 1 late", the page's sentence. Every locale says its
// count in words, "4件中2件" in Japanese, "4 közül 2" in Hungarian, "2
// neljästä" in Finnish, and how many are late in its own plural forms,
// joined by the locale's own list comma.
//
// The caption describes the meter: under React Native Web through
// `aria-describedby`, and on iOS and Android as part of its value, after it,
// "2 of 4, Target 3". A hint would be read after the value too, but VoiceOver
// and TalkBack both let a reader turn hints off, and the caption carries what
// the bar shows and the number does not, such as the target. The library's
// sentence already says how many are late, so the caption the meter writes
// for itself is drawn for a sighted reader and left out of the description,
// rather than heard twice. A caption of the call site's, or the library's
// beside a value text of the call site's, describes the meter as any caption
// does.
//
// Under forced colours on the web, as Windows High Contrast sets them, the
// mode paints over a fill and keeps a border, so the fill and the done
// segments are drawn as borders of their whole thickness, the track and the
// empty and late segments keep a 1dp edge, and the marker is a border too.
// The hatch is drawn in the mode's own `CanvasText` and `Canvas`, as web
// redraws it, so a late segment still reads as stripes rather than as an
// empty one.
// Neither iOS nor Android forces colours.

/** The most segments the page draws; past that a count reads better whole. */
const MAX_SEGMENTS = 8

// The page's measures: the track's thickness and corners at each size, the
// space between segments, the marker's width and the hatch's stripes.
const SIZES = {
  lg: { corner: 4, thickness: 8 },
  md: { corner: 2, thickness: 4 },
} as const
const SEGMENT_GAP = 2
const MARKER = 2
const STRIPE = 2

type Colors = ResolvedTheme['colors']

type DrawnTone = Exclude<MeterTone, 'primary'>

type MeterProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * A short line under the bar, in `t-caption` and `ink-muted`, which a
   * screen reader hears as the meter's description: on the web through
   * `aria-describedby`, and on iOS and Android after the value, as part of
   * it. With `late` set it is drawn in `caution` at weight 700, and it should
   * say how many are late in words: left unset, it is the library's own
   * "1 late", in the I18nProvider's locale. `null` draws no caption at all.
   */
  readonly caption?: null | string
  /**
   * How the value reads.
   * @default { style: 'percent' }
   */
  readonly formatOptions?: Intl.NumberFormatOptions
  /**
   * What is being measured, shown above the bar. A screen reader reads it as
   * the meter's name; a meter whose surroundings name it takes `aria-label`
   * instead and leaves this out.
   */
  readonly label?: string
  /**
   * How many segments after the done ones are late, drawn hatched in
   * `caution`. Read only with `segments`. The meter says it in words twice
   * over unless told otherwise: in the caption, "1 late", and in the value a
   * screen reader hears, "2 of 4, 1 late".
   */
  readonly late?: number
  /**
   * The BCP 47 locale the value is written in. Defaults to the
   * `I18nProvider`'s, or the device's outside one.
   */
  readonly locale?: string
  /**
   * The top of the scale.
   * @default 100
   */
  readonly maxValue?: number
  /**
   * The bottom of the scale.
   * @default 0
   */
  readonly minValue?: number
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * Draws one segment per item rather than a continuous fill, for a count of
   * up to eight. The segments the value fills are done; pass `maxValue` as
   * the count and `value` as how many are done. The value is then drawn as
   * the count, "2/4", and heard as "2 of 4", unless `valueLabel` or
   * `valueText` says otherwise.
   */
  readonly segments?: number
  /**
   * Whether the value is shown beside the label.
   * @default true
   */
  readonly showValue?: boolean
  /**
   * How thick the bar is: `md` is Kanso's 4dp meter, `lg` its thick 8dp one,
   * for a share of a whole.
   * @default 'md'
   */
  readonly size?: MeterSize
  readonly style?: StyleProp<ViewStyle>
  /**
   * A value on the meter's scale to mark across the bar with a 2dp line, such
   * as a target or an even share. Not drawn on a segmented meter. A screen
   * reader hears no marker, so name the target in words: in `caption`, which
   * describes the meter, as "Target 50%", or in `valueLabel`, as "64%, target
   * 50%".
   */
  readonly target?: number
  /**
   * Which colour fills the bar. `accent` is Kanso's, for progress towards a
   * goal; `ink` is for a bar that compares people rather than counting
   * towards something. `negative` and `positive` say the value is bad or
   * good, and each draws a glyph before the value, an exclamation mark for
   * `negative` and a check for `positive`, so the tone reads without its
   * colour. A screen reader hears neither glyph, so say the status in `label`
   * or `valueLabel` as well.
   *
   * `primary` is deprecated: it is Material Design's name for what is now
   * `accent`, and draws the accent, with a warning in development.
   * @default 'accent'
   */
  readonly tone?: MeterTone
  /**
   * The measurement, between `minValue` and `maxValue`.
   * @default 0
   */
  readonly value?: number
  /** The value as words, in place of the number `formatOptions` writes. */
  readonly valueLabel?: string
  /**
   * What a screen reader hears as the value, where it should differ from what
   * is drawn: the product's own words, such as "2 of 4 steps, 1 late", beside
   * a drawn "2/4". Nothing drawn changes. Left unset, a segmented meter says
   * its count in the library's words, "2 of 4, 1 late", and any other meter
   * says the value it draws.
   */
  readonly valueText?: string
}

type MeterSize = 'lg' | 'md'

type MeterTone = 'accent' | 'ink' | 'negative' | 'positive' | 'primary'

// Each tone's fill, and the colour a marker takes where it crosses it.
const FILLS = {
  accent: ['accent', 'onAccent'],
  ink: ['ink', 'onInk'],
  negative: ['negative', 'onNegative'],
  positive: ['positive', 'onPositive'],
} as const satisfies Record<DrawnTone, readonly [keyof Colors, keyof Colors]>

const styles = StyleSheet.create({
  // Kanso's hatch, filling the late segment it is drawn in.
  hatch: StyleSheet.absoluteFill,
  // The marker: 2dp across the track, placed by `markerOf`.
  marker: {
    bottom: 0,
    position: 'absolute',
    top: 0,
    width: MARKER,
  },
  segment: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  // The track: a row the fill or the segments are laid in, which clips the
  // fill and the marker to its corners.
  track: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    gap: SEGMENT_GAP,
    overflow: 'hidden',
  },
})

const stylesOf = themedStyles(({ colors }) =>
  StyleSheet.create({
    caption: { color: colors.inkMuted },
    // Kanso's `k-meter__caption--caution`, the words beside a hatched
    // segment.
    captionLate: {
      color: colors.caution,
    },
    empty: { backgroundColor: colors.container },
  }),
)

// A corner, built by a call rather than written inline at the prop, which is
// what react-perf's no-new-object-as-prop is after; the same for the helpers
// below.
function cornerOf(corner: number): ViewStyle {
  return { borderRadius: corner }
}

/**
 * How the meter is described by its caption: by the caption's id under React
 * Native Web, and by its words after the value on iOS and Android, where the
 * caption itself is hidden rather than read twice.
 */
function describedBy(caption: string | undefined, id: string, text: string) {
  if (caption === undefined) {
    return { 'aria-valuetext': text }
  }
  return Platform.OS === 'web'
    ? { 'aria-describedby': id, 'aria-valuetext': text }
    : { 'aria-valuetext': `${text}, ${caption}` }
}

// The 1dp edge a part keeps under forced colours.
function edgeOf(color: string): ViewStyle {
  return { borderColor: color, borderWidth: 1 }
}

/**
 * Kanso's hatch: 2dp stripes of `caution` and `caution-stripe` at 135°, or of
 * the mode's own colours under forced colours.
 */
function Hatch({ forced }: { readonly forced: boolean }) {
  const { colors } = useTheme()
  // A pattern is found by its id, unique in the page under React Native Web,
  // as src/chequer's is.
  const id = `hatch${useId()}`

  return (
    <Svg {...HIDDEN} height="100%" style={styles.hatch} width="100%">
      <Defs>
        <Pattern
          height={STRIPE * 2}
          id={id}
          patternTransform="rotate(45)"
          patternUnits="userSpaceOnUse"
          width={STRIPE * 2}
        >
          <Rect
            fill={forced ? 'Canvas' : colors.cautionStripe}
            height={STRIPE * 2}
            width={STRIPE * 2}
          />
          <Rect
            fill={forced ? 'CanvasText' : colors.caution}
            height={STRIPE * 2}
            width={STRIPE}
          />
        </Pattern>
      </Defs>
      <Rect fill={`url(#${id})`} height="100%" width="100%" />
    </Svg>
  )
}

// The marker at `share` of the track, over a fill reaching `filled`: centred
// on its value, except at the fill's end — see the comment at the top.
// `across` is the track's width once it is measured.
function markerOf(
  share: number,
  filled: number,
  colors: { readonly fill: string; readonly track: string },
  forced: boolean,
  across: null | number,
): ViewStyle {
  const fillWidth = across === null ? filled : (filled / 100) * across
  const holds = across === null ? filled > 0 : fillWidth >= MARKER
  const onFill = share === filled ? holds : share < filled
  const color = onFill ? colors.fill : colors.track
  const marginStart = share === filled ? (onFill ? -MARKER : 0) : -MARKER / 2
  const start: DimensionValue = `${share}%`

  return forced
    ? { borderColor: color, borderStartWidth: MARKER, marginStart, start }
    : { backgroundColor: color, marginStart, start }
}

/**
 * How much of a known total is done or used: a share of a goal, items done
 * out of a few, a share of a whole. Pass `value` between `minValue` and
 * `maxValue`, and `formatOptions` or `valueLabel` to say how the number
 * reads, in `locale`. `segments` draws a small count one segment per item,
 * with `late` hatching the ones that are late, and `target` marks a value
 * across the bar. A segmented meter says its count in words, "2 of 4, 1
 * late", and writes "1 late" under the hatch, both in the locale's words;
 * `valueText` and `caption` take the product's own. For work the app is
 * doing, reach for ProgressIndicator instead: a meter has no indeterminate
 * state, because a measurement always has a value.
 *
 * ```tsx
 * <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />
 * ```
 *
 * A screen reader hears it as a progress bar named by its label, with its
 * value as `valueText`, `valueLabel` or `formatOptions` writes it and
 * `caption` as its description. `style`, `ref` and `testID` land on the
 * meter as a whole, which is the view a layout positions.
 */
function Meter({
  'aria-label': ariaLabel,
  caption,
  formatOptions,
  label,
  late,
  locale,
  maxValue = 100,
  minValue = 0,
  segments,
  showValue = true,
  size = 'md',
  style,
  target,
  tone = 'accent',
  value = 0,
  valueLabel,
  valueText,
  ...props
}: MeterProps) {
  if (tone === 'primary') {
    warnDeprecated(
      'Meter',
      'tone="primary"',
      'draws the accent. Write tone="accent"',
    )
  }
  const theme = useTheme()
  const own = stylesOf(theme)
  const captionRole = useTypeRole('tCaption')
  // The late caption's bold, in the caption's family's face for that weight.
  const bold = useWeightFace('tCaption', theme.typography.weightBold)
  const forced = useForcedColors()
  // The track's width, which tells a fill too narrow to hold the marker at
  // its end; see the comment at the top.
  const [across, setAcross] = useState<null | number>(null)
  const measureTrack = useCallback((event: LayoutChangeEvent) => {
    setAcross(event.nativeEvent.layout.width)
  }, [])
  const writtenIn = useLocaleOf(locale)
  const captionId = useId()
  const drawn: DrawnTone = tone === 'primary' ? 'accent' : tone
  const reading = readingOf({
    formatOptions,
    locale: writtenIn,
    maxValue,
    minValue,
    value,
    valueLabel,
  })
  // A segmented meter counts items, so its value reads as Kanso writes it,
  // done out of the count, rather than as a percentage, unless `valueLabel`
  // says otherwise.
  const numbers = new Intl.NumberFormat(writtenIn)
  const text =
    valueLabel === undefined && segments !== undefined
      ? `${numbers.format(reading.value - minValue)}/${numbers.format(maxValue - minValue)}`
      : reading.text
  const range = maxValue - minValue
  const targetShare =
    target === undefined || range === 0
      ? undefined
      : Math.min(100, Math.max(0, ((target - minValue) / range) * 100))
  const count =
    segments === undefined
      ? undefined
      : Math.min(MAX_SEGMENTS, Math.max(1, Math.round(segments)))
  // How many segments the value fills, of the count drawn.
  const done =
    count === undefined ? 0 : Math.round((reading.percentage / 100) * count)
  // How many are late, as many as the count leaves room for after the done
  // ones, which is as many as the bar can hatch.
  const lateCount =
    count === undefined
      ? 0
      : Math.min(Math.max(0, Math.round(late ?? 0)), count - done)
  // What a screen reader hears; see the comment at the top.
  const ownWords = valueLabel === undefined && segments !== undefined
  const spoken =
    valueText ??
    (ownWords
      ? [
          countOfFor(reading.value - minValue, range, writtenIn),
          ...(lateCount > 0 ? [lateFor(lateCount, writtenIn)] : []),
        ].join(listSeparatorFor(writtenIn))
      : text)
  const ownCaption = caption === undefined && lateCount > 0
  const shownCaption = ownCaption ? lateFor(lateCount, writtenIn) : caption
  const hasCaption =
    shownCaption !== undefined && shownCaption !== null && shownCaption !== ''
  // The library's caption beside the library's sentence says nothing the
  // value has not; see the comment at the top.
  const describes =
    hasCaption && !(ownCaption && valueText === undefined && ownWords)
  const { corner, thickness } = SIZES[size]
  const [fillRole, onFillRole] = FILLS[drawn]
  const fill = theme.colors[fillRole]

  return (
    <View
      accessible
      aria-label={label ?? ariaLabel}
      aria-valuemax={maxValue}
      aria-valuemin={minValue}
      aria-valuenow={reading.value}
      role="progressbar"
      {...describedBy(describes ? shownCaption : undefined, captionId, spoken)}
      {...props}
      style={composeStyles<ViewStyle>(indicatorStylesOf(theme).root, style)}
    >
      <IndicatorLabels
        label={label}
        status={statusOf(drawn, theme)}
        value={showValue ? text : undefined}
      />
      <View
        onLayout={targetShare === undefined ? undefined : measureTrack}
        style={composeStyles<ViewStyle>(
          styles.track,
          trackOf(thickness, corner),
          count === undefined ? own.empty : undefined,
          count === undefined && forced ? edgeOf(theme.colors.ink) : undefined,
        )}
      >
        {count === undefined ? (
          <>
            <View
              style={composeStyles<ViewStyle>(
                partOf(`${reading.percentage}%`, corner),
                forced ? solidOf(fill, thickness) : fillOf(fill),
              )}
            />
            {targetShare === undefined ? null : (
              <View
                style={composeStyles<ViewStyle>(
                  styles.marker,
                  markerOf(
                    targetShare,
                    reading.percentage,
                    {
                      fill: theme.colors[onFillRole],
                      track: theme.colors.ink,
                    },
                    forced,
                    across,
                  ),
                )}
              />
            )}
          </>
        ) : (
          Array.from({ length: count }, (_, index) => {
            const isDone = index < done
            const isLate = !isDone && index < done + lateCount
            return (
              <View
                key={index}
                style={composeStyles<ViewStyle>(
                  styles.segment,
                  cornerOf(corner),
                  isDone ? fillOf(fill) : undefined,
                  isDone && forced ? solidOf(fill, thickness) : undefined,
                  !isDone && !isLate ? own.empty : undefined,
                  !isDone && forced ? edgeOf(theme.colors.ink) : undefined,
                )}
              >
                {isLate ? <Hatch forced={forced} /> : null}
              </View>
            )
          })
        )}
      </View>
      {hasCaption ? (
        <NativeText
          aria-hidden={Platform.OS === 'web' && describes ? undefined : true}
          nativeID={captionId}
          style={composeStyles<TextStyle>(
            captionRole,
            own.caption,
            lateCount > 0 ? [own.captionLate, bold] : undefined,
          )}
        >
          {shownCaption}
        </NativeText>
      ) : null}
    </View>
  )
}

// The continuous fill, from the track's start for the value's share.
function partOf(width: DimensionValue, corner: number): ViewStyle {
  return { borderRadius: corner, height: '100%', width }
}

// A part drawn as a border of its whole thickness, which forced colours keep.
function solidOf(color: string, thickness: number): ViewStyle {
  return { borderColor: color, borderTopWidth: thickness }
}

// The glyph a tone draws before the value; see the comment at the top.
function statusOf(tone: DrawnTone, theme: ResolvedTheme): ReactNode {
  const size = theme.sizing.kansoIconSm
  if (tone === 'negative') {
    return <ErrorGlyph color={theme.colors.negative} size={size} />
  }
  if (tone === 'positive') {
    return <CheckCircleGlyph color={theme.colors.positive} size={size} />
  }
  return undefined
}

function trackOf(thickness: number, corner: number): ViewStyle {
  return { borderRadius: corner, height: thickness }
}

export { Meter }
export type { MeterProps, MeterSize, MeterTone }
