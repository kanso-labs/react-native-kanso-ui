import type { DateValue } from '@internationalized/date'
import type { ColorValue, ViewStyle } from 'react-native'

import { toCalendarDate } from '@internationalized/date'
import { createContext } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'

import type { ResolvedTheme } from '../theme/scope'

import { listSeparatorFor } from '../i18n'
import { withOpacity } from '../theme/color'
import { useTheme } from '../theme/scope'
import { composeStyles, themedStyles } from '../theme/styles'
import { useTypeRole } from '../typography/roles'

// The marks Calendar draws under a marked day's number, and the legend that
// names them, as kanso-ui draws them. Their sizes are the component's own,
// named in src/components/calendar/index.tsx: a 14 × 3dp run of 3dp dashes
// with 2dp gaps, and a 4dp dot, 4dp above the foot of the date's 40dp
// circle. At a large text size the date grows taller rather than letting the
// number reach them, as dateSizesOf in ./styles says. React Native has no
// gradient to draw the run with, so it is three 3dp views 2dp apart, in a
// 14dp box rounded at its ends, which leaves the last 1dp empty as web's
// repeating gradient does.

/** A day that carries a kind of mark, named by its key in `markerKinds`. */
type CalendarMarker = {
  /**
   * The day to mark. A `ZonedDateTime` marks the date in its own time zone,
   * not in the calendar's, so a time late in one zone marks the day it falls
   * on there.
   */
  readonly date: DateValue
  readonly kind: string
}

/** One kind of mark, in the product's words. */
type CalendarMarkerKind = {
  /**
   * The product's words for the kind, "Was due". Drawn in the legend, and
   * added to the name of every day that carries the kind.
   */
  readonly label: string
  /**
   * What is drawn under the day's number. The shape is what tells kinds
   * apart, so two kinds in one calendar take two shapes.
   */
  readonly shape: CalendarMarkerShape
  /**
   * The colour on a plain date. A selected or disabled date draws its marks
   * in its own text colour, whatever the tone.
   * @default 'neutral'
   */
  readonly tone?: CalendarMarkerTone
}

/** What a marked day's mark looks like: a run of dashes, or a dot. */
type CalendarMarkerShape = 'dashes' | 'dot'

/**
 * The colour a mark takes on a plain date, which only supports its shape.
 * `neutral` is the calendar's quieter text role, on surface variant;
 * `caution` is the role a late thing takes.
 */
type CalendarMarkerTone = 'caution' | 'neutral'

/** A kind a day carries, with its key in `markerKinds`. */
type HeldKind = CalendarMarkerKind & { readonly id: string }

/** The kinds each marked day carries, keyed by its ISO date. */
type MarkedDays = ReadonlyMap<string, readonly HeldKind[]>

// The web's sizes, the component's own: the run of dashes and the dot.
const DASH = 3
const DASHES_WIDE = 14
const DOT = 4
const DASH_ENDS = 2

// The room the tallest mark takes under a date's number, which the date
// keeps clear as the text grows: the dot's.
const MARK_ROOM = Math.max(DASH, DOT)

const NO_KINDS: readonly HeldKind[] = []

const NO_MARKS: MarkedDays = new Map()

// What a date's cell reads its marks from. A context rather than a prop,
// since the grid draws the cells for Calendar and RangeCalendar alike, and
// only Calendar takes marks.
const MarkedDaysContext = createContext<MarkedDays>(NO_MARKS)

// The marks are hidden from assistive technology, which hears the kinds'
// words in the date's name and the legend's text instead.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    dash: {
      height: DASH,
      width: DASH,
    },
    // The run of dashes, rounded at its two ends and clipping the dashes to
    // them.
    dashes: {
      borderRadius: DASH_ENDS,
      flexDirection: 'row',
      gap: spacing.xxs,
      height: DASH,
      overflow: 'hidden',
      width: DASHES_WIDE,
    },
    dot: {
      borderRadius: radii.circle,
      height: DOT,
      width: DOT,
    },
    // The legend: one entry per kind, wrapping, centred under the months,
    // 16dp between entries.
    legend: {
      alignItems: 'center',
      columnGap: spacing.lg,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      rowGap: spacing.xs,
    },
    // An entry: the kind's mark, then its words 4dp after it, which wrap
    // inside the entry rather than running past the calendar.
    legendEntry: {
      alignItems: 'center',
      flexDirection: 'row',
      flexShrink: 1,
      gap: spacing.xs,
      minWidth: 0,
    },
    legendText: {
      color: colors.onSurfaceVariant,
      flexShrink: 1,
    },
    // The row the marks sit in, centred under the number inside the circle,
    // 2dp apart, so it covers neither today's outline nor the focus ring,
    // and moves nothing in the cell.
    marks: {
      alignItems: 'center',
      bottom: spacing.xs,
      end: 0,
      flexDirection: 'row',
      gap: spacing.xxs,
      justifyContent: 'center',
      pointerEvents: 'none',
      position: 'absolute',
      start: 0,
    },
    // A mark drawn on its own, at the start of a legend entry.
    marksInline: {
      alignItems: 'center',
      flexDirection: 'row',
      pointerEvents: 'none',
    },
  }),
)

/**
 * The colour of a date's marks: its kind's tone on a plain date, and the
 * date's own text colour on a filled or a disabled one, which keeps it
 * readable on the fill and fades it with the number. The shape still says
 * which kind it is.
 */
function colourOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  tone: CalendarMarkerTone | undefined,
  date: { readonly isDisabled: boolean; readonly isFilled: boolean },
): ColorValue {
  if (date.isFilled) {
    return colors.onPrimary
  }
  if (date.isDisabled) {
    return withOpacity(colors.onSurface, stateLayerOpacity.disabledContent)
  }
  return tone === 'caution' ? colors.caution : colors.onSurfaceVariant
}

/** The kinds' and the shapes' warnings already given, each given once. */
const warned = new Set<string>()

function dayKey(date: DateValue) {
  return toCalendarDate(date).toString()
}

function fillOf(color: ColorValue): ViewStyle {
  return { backgroundColor: color }
}

/**
 * What joins a day's name and its kinds' words: the locale's list joiner, or
 * ", " where that is white space alone, as Thai's is, or where Hermes has no
 * `Intl.ListFormat`. Arabic's is " و".
 */
function joinerFor(locale: string) {
  const joiner = listSeparatorFor(locale)
  return joiner.trim() === '' ? ', ' : joiner
}

/** The kinds `date` carries, in `markerKinds` order. */
function kindsOf(marked: MarkedDays, date: DateValue) {
  return marked.get(dayKey(date)) ?? NO_KINDS
}

/** One kind's mark, in `color`. */
function Mark({
  color,
  shape,
}: {
  readonly color: ColorValue
  readonly shape: CalendarMarkerShape
}) {
  const own = stylesOf(useTheme())
  const fill = fillOf(color)

  if (shape === 'dot') {
    return <View style={composeStyles<ViewStyle>(own.dot, fill)} />
  }

  const dash = composeStyles<ViewStyle>(own.dash, fill)
  return (
    <View style={own.dashes}>
      <View style={dash} />
      <View style={dash} />
      <View style={dash} />
    </View>
  )
}

// The marked days as a lookup by date, each day's kinds in `markerKinds`
// order and each kind once. Keyed by the date in the Gregorian calendar,
// which is what `toString` writes whatever calendar the value was made in,
// so a day passed in one calendar system is found in a grid drawn in
// another.
function markedDays(
  kinds: Readonly<Record<string, CalendarMarkerKind>> | undefined,
  markers: readonly CalendarMarker[] | undefined,
): MarkedDays {
  if (kinds !== undefined) {
    warnSharedShapes(kinds)
  }
  if (kinds === undefined || markers === undefined || markers.length === 0) {
    return NO_MARKS
  }
  const order = Object.keys(kinds)
  const known = new Set(order)
  const byDay = new Map<string, Set<string>>()
  for (const { date, kind } of markers) {
    if (!known.has(kind)) {
      warnOnce(
        `Calendar: the marker kind "${kind}" is not in markerKinds, so its day is drawn without it.`,
      )
      continue
    }
    const day = dayKey(date)
    const held = byDay.get(day) ?? new Set<string>()
    held.add(kind)
    byDay.set(day, held)
  }
  return new Map(
    [...byDay].map(([day, held]) => [
      day,
      order
        .filter((key) => held.has(key))
        .map((key): HeldKind => Object.assign({ id: key }, kinds[key])),
    ]),
  )
}

/**
 * The legend under the months: each kind's mark at its size and tone, then
 * its words, in the field's supporting type, body small, on surface variant.
 * React Native has no list role, so each entry is read as its words alone,
 * in reading order after the grid; it takes no focus.
 */
function MarkerLegend({
  kinds,
}: {
  readonly kinds: Readonly<Record<string, CalendarMarkerKind>>
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const role = useTypeRole('bodySmall')
  const text = composeStyles(role, own.legendText)

  return (
    <View style={own.legend}>
      {Object.entries(kinds).map(([key, kind]) => (
        <View key={key} style={own.legendEntry}>
          <View {...HIDDEN} style={own.marksInline}>
            <Mark
              color={colourOf(theme, kind.tone, NOT_HELD)}
              shape={kind.shape}
            />
          </View>
          <NativeText style={text}>{kind.label}</NativeText>
        </View>
      ))}
    </View>
  )
}

/**
 * The marks of a date's kinds, side by side under its number, in kind order.
 */
function Marks({
  isDisabled,
  isFilled,
  kinds,
}: {
  readonly isDisabled: boolean
  readonly isFilled: boolean
  readonly kinds: readonly HeldKind[]
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const date = { isDisabled, isFilled }

  return (
    <View {...HIDDEN} style={own.marks}>
      {kinds.map((kind) => (
        <Mark
          color={colourOf(theme, kind.tone, date)}
          key={kind.id}
          shape={kind.shape}
        />
      ))}
    </View>
  )
}

/** Warns, in development, once for each message. */
function warnOnce(message: string) {
  if (__DEV__ && !warned.has(message)) {
    warned.add(message)
    console.warn(message)
  }
}

/**
 * Warns where two kinds share a shape: kinds are told apart by their shape,
 * and a tone only adds to it.
 */
function warnSharedShapes(kinds: Readonly<Record<string, CalendarMarkerKind>>) {
  const byShape = new Map<CalendarMarkerShape, string>()
  for (const [key, { shape }] of Object.entries(kinds)) {
    const first = byShape.get(shape)
    if (first === undefined) {
      byShape.set(shape, key)
    } else {
      warnOnce(
        `Calendar: the marker kinds "${first}" and "${key}" share the shape "${shape}", and a shape is what tells kinds apart.`,
      )
    }
  }
}

// A legend entry's mark, which takes its kind's tone as a plain date's does.
const NOT_HELD = { isDisabled: false, isFilled: false }

export {
  joinerFor,
  kindsOf,
  MARK_ROOM,
  markedDays,
  MarkedDaysContext,
  MarkerLegend,
  Marks,
  NO_KINDS,
}
export type {
  CalendarMarker,
  CalendarMarkerKind,
  CalendarMarkerShape,
  CalendarMarkerTone,
  HeldKind,
  MarkedDays,
}
