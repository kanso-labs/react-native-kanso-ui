import type { ComponentRef, Key, ReactNode, Ref } from 'react'
import type {
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { useCallback, useState } from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'

import { warnOnce } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { CheckGlyph } from '../../glyphs'
import { GROUP } from '../../group'
import { listSeparatorFor } from '../../i18n'
import { useLocaleOf } from '../../i18n/provider'
import { formatCount } from '../../number/count'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import {
  familyStyle,
  nativeWeight,
  useTypeRole,
  useWeightFace,
} from '../../typography/roles'

// A small series drawn as bars, as kanso-ui's BarChart draws it: the last
// seven days, a few weeks, a handful of builds. Kanso has no chart page, and
// Material Design none for a chart of this size, so the measurements are the
// ones Kanso's design canvas draws its week of bars at, and the type and
// colour roles are Kanso's.
//
// - One column per item, sharing the width equally, Kanso's `sm` step apart.
//   A column holds a plot 140dp tall, with the bar standing at its foot, and
//   under it the value and then the label, `xs` apart. The canvas draws that
//   last gap at 6dp, between two steps of the scale; the library takes the
//   step, so a scheme that moves the spacing moves it too.
// - The bar is up to 28dp wide, with 6dp corners at its top and 2dp at its
//   foot, in `ink`. Its height is its share of the scale across 120dp; the
//   20dp above that is room for the check over a full bar. A value of zero
//   still draws a 2dp stub, so an empty item reads as an item rather than a
//   gap in the series.
// - The current item, the one that is now, is in `accent`, and its label is
//   bold in `ink`. The accent is colour alone, so the label says it in words
//   too: the call site names the current item "Today" rather than "Sa".
// - The goal, when there is one, is a 2dp dashed rule in `outline` across the
//   plot at the goal's height, drawn over the bars, and every bar at or past
//   it carries a 14dp check in `ink` above it, 6dp clear. Met is told by the
//   check, not by a colour. The rule is a row of 6dp dashes 4dp apart rather
//   than a dashed border, which Android draws only on a view bordered on
//   every side, so iOS, Android and the web draw the same rule.
// - The value is in the mono face with tabular figures, the label in the
//   plain one, both at `t-caption`'s 12/16 at 500; the value in `ink`, the
//   label in `ink-muted`.
// - The legend under the bars names the dashed rule and the check, in
//   `t-caption` and `ink-muted`, `md` below them and `lg` between its two
//   entries, where the canvas draws 14dp.
// - A value that is not a number, infinite or below zero is drawn and
//   written as zero, with a warning in development, so one bad value cannot
//   collapse the scale every other bar is drawn against. What a screen
//   reader hears is what the drawing shows.
//
// Where the columns cannot hold their words, a three-digit value at the
// largest text sizes in a phone's width, a long label, a long series, the
// chart turns into rows rather than clipping them: one row per item, the
// label at its start, the bar growing from the start along the rest of the
// row with the check past its end, and the value at the row's end. The goal
// is then a dashed rule down the rows. What decides it is a measure, so it is
// the same rule for every cause: the widest value or label, each laid out on
// one line in a copy nobody sees, against a column's share of the chart's
// width. The first render draws columns, and the chart measures itself once
// laid out and again whenever its width or its words change size, which a
// device's text size does. It never scrolls.
//
// React Native has no grid and no `max-content`, so the rows line up by that
// same measure: every row's label is as wide as the widest label, up to 40%
// of the chart, and every value as wide as the widest value, up to 30%, `md`
// apart, and a label or value past its share wraps over lines rather than
// pushing the bar and the value out of the chart. The track between them
// takes the rest.
//
// A screen reader reads each item as one element, in order: its label, its
// value, and the goal's "met" words where it met the goal, "Mo, 100 min, Goal
// met", joined by the locale's list comma, which is a plain ", " where Hermes
// has no `Intl.ListFormat`. The items sit in a container named by the
// chart's `label` and the goal's words, which the web's screen readers
// announce as a list. On iOS and Android the current item reports itself
// selected, React Native's nearest state to `aria-current`, which VoiceOver
// and TalkBack say as "selected"; on the web it carries `aria-current`. That
// is why the current item should say "Today" in its label. The drawing inside
// each item, the legend and the goal rule are hidden, since the items say all
// they say.
//
// Right to left, the columns follow the layout's direction, as a row of views
// does, so the first item is at the right, and the rows draw their bars from
// the right. The check is not mirrored. Nothing moves: the bars are drawn at
// their height rather than growing into it, so reduced motion asks nothing
// of the chart.
//
// Under forced colours on the web, as Windows High Contrast sets them, the
// mode paints over a fill and keeps a border, so the bars and the dashes are
// drawn as borders of their whole thickness, which the mode draws in its text
// colour, and the check in `CanvasText`. The current bar keeps its bold label
// to tell it. Neither iOS nor Android forces colours.

// The plot's measurements, from the canvas: the room a full bar stands in,
// the check above it and the gap under the check, the bar's widest and its
// thickness in a row, the stub a zero value draws, and the rule's dashes.
const PLOT = 120
const CHECK = 14
const CHECK_GAP = 6
const BAR = 28
const ROW_BAR = 16
const STUB = 2
const RULE = 2
const DASH = 6
const DASH_GAP = 4
const LEGEND_RULE = 20
// The rows' shares of the chart's width: a label's at most, and a value's.
const LABEL_SHARE = 0.4
const VALUE_SHARE = 0.3

// How many dashes a rule down a row draws: more than the tallest row takes,
// since the row clips the rest. A row is a wrapped label or value tall at
// most, which a few dozen lines of the largest text hold.
const DOWN_DASHES = 160

// What hides a part from a screen reader on every platform.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

const TABULAR: TextStyle['fontVariant'] = ['tabular-nums']

type BarChartGoal = {
  /**
   * The legend's words for the dashed rule, such as "100 min goal". The name
   * a screen reader hears the chart by carries them too, after its `label`.
   */
  readonly label: string
  /**
   * The legend's words for the check over a bar that met the goal, such as
   * "Goal met". A screen reader hears them after the value of every item
   * that met it.
   */
  readonly metLabel: string
  /**
   * Where the rule is drawn. An item at or past it has met the goal. A goal
   * below zero is drawn as zero, and one that is not a number or infinite
   * is left out, each with a warning in development.
   */
  readonly value: number
}

type BarChartItem = {
  /**
   * React's key for the item, for a series whose items move. Defaults to
   * its index.
   */
  readonly id?: Key
  /**
   * Whether this is the one item that is now, drawn in the accent with its
   * label bold. Say it in the label too, as "Today", since the accent is
   * colour alone, and VoiceOver and TalkBack say the item is "selected"
   * rather than current.
   */
  readonly isCurrent?: boolean
  /**
   * The words under the bar, such as "Mo", which a screen reader hears
   * first for the item.
   */
  readonly label: string
  /**
   * The item's value, zero and up. A value below zero, not a number or
   * infinite is drawn and written as zero, with a warning in development.
   */
  readonly value: number
}

type BarChartProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * How a value is written, under its bar and in what a screen reader hears
   * alike, such as `(minutes) => \`${minutes} min\``. Defaults to the
   * locale's plain number.
   */
  readonly formatValue?: (value: number) => string
  /**
   * The goal: a dashed rule across the bars at its value, a check over every
   * bar that reached it, and a legend naming both. Without it the chart
   * draws none of the three.
   */
  readonly goal?: BarChartGoal
  /**
   * The bars, in reading order. A chart is for a small series, up to a
   * couple of weeks; a longer series wants another kind of chart. Whether
   * it draws columns or rows is decided by its width and its words, not by
   * the count.
   */
  readonly items: readonly BarChartItem[]
  /**
   * The chart's name, such as "Minutes read, last 7 days", which a screen
   * reader hears before the items. It is not drawn, since the heading
   * around a chart already says it.
   */
  readonly label: string
  /**
   * The value a full-height bar stands for, so two charts can share a
   * scale. Defaults to the largest of the values and the goal. A bar past
   * it, and the goal's rule, are drawn at full height. One that is not
   * above zero, or not finite, is ignored with a warning in development.
   */
  readonly maxValue?: number
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

type Form = 'columns' | 'rows'

// The widths the measure has read, by item index: each label's and each
// value's, on one line.
type Widths = {
  readonly labels: readonly (number | undefined)[]
  readonly values: readonly (number | undefined)[]
}

const NO_WIDTHS: Widths = { labels: [], values: [] }

const styles = StyleSheet.create({
  // One item's column: the plot with its bar, then the value and the label.
  column: {
    alignItems: 'center',
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
  // The columns side by side, their plots level at the top.
  columns: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  dash: {
    flexShrink: 0,
  },
  // The rule across the columns, at the goal's height; see `acrossOf`.
  goalAcross: {
    end: 0,
    flexDirection: 'row',
    height: RULE,
    overflow: 'hidden',
    position: 'absolute',
    start: 0,
  },
  // The rule's piece in one row, at the goal's place along the track. The
  // rows sit flush, so the pieces meet into one rule down the chart.
  goalDown: {
    bottom: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    width: RULE,
  },
  legendEntry: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  legendRule: {
    flexDirection: 'row',
    height: RULE,
    overflow: 'hidden',
    width: LEGEND_RULE,
  },
  // The room a column's bar stands in, with the check above a met bar.
  plot: {
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: CHECK_GAP,
    height: PLOT + CHECK + CHECK_GAP,
    justifyContent: 'flex-end',
  },
  root: {
    minWidth: 0,
  },
  // One item's row: the label, the bar along its track, the value.
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  // Holds the copies the measure reads: wide enough that none wraps, at no
  // size, and clipped away.
  ruler: {
    height: 0,
    left: 0,
    opacity: 0,
    overflow: 'hidden',
    position: 'absolute',
    top: 0,
    width: 0,
  },
  rulerInner: {
    alignItems: 'flex-start',
    width: 100_000,
  },
  // Wraps the columns or the rows, so the rule across can be placed over
  // them.
  stage: {
    position: 'relative',
  },
  // A row's track: the bar from the start, the check past its end, and the
  // goal's piece.
  track: {
    alignItems: 'center',
    alignSelf: 'stretch',
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    gap: CHECK_GAP,
  },
  // A row's value, at the row's end.
  valueRow: {
    alignItems: 'flex-end',
  },
})

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    bar: {
      backgroundColor: colors.ink,
      borderBottomEndRadius: 2,
      borderBottomStartRadius: 2,
      borderTopEndRadius: 6,
      borderTopStartRadius: 6,
      maxWidth: BAR,
      width: '100%',
    },
    barCurrent: {
      backgroundColor: colors.accent,
    },
    // In a row the bar lies along the row, so its rounded end is the end
    // rather than the top, and its length is its share of the track rather
    // than a column's 28dp. The cap is lifted with a value rather than
    // `undefined`, which React Native Web leaves the column's cap in place
    // for.
    barRow: {
      borderBottomEndRadius: 6,
      borderBottomStartRadius: 2,
      borderTopEndRadius: 6,
      borderTopStartRadius: 2,
      height: ROW_BAR,
      maxWidth: '100%',
    },
    column: {
      gap: spacing.kansoXs,
    },
    columns: {
      gap: spacing.kansoSm,
    },
    dash: {
      backgroundColor: colors.outline,
    },
    label: {
      color: colors.inkMuted,
    },
    labelCurrent: {
      color: colors.ink,
    },
    legend: {
      alignItems: 'center',
      columnGap: spacing.kansoLg,
      flexDirection: 'row',
      flexWrap: 'wrap',
      marginTop: spacing.kansoMd,
      rowGap: spacing.kansoXs,
    },
    legendEntry: {
      gap: spacing.kansoXs,
    },
    legendText: {
      color: colors.inkMuted,
    },
    row: {
      gap: spacing.kansoMd,
    },
    track: {
      minHeight: spacing.kanso3xl,
      paddingVertical: spacing.kansoXs,
    },
    value: {
      color: colors.ink,
    },
  }),
)

// The rule across the columns, its top at the goal's height in the plot.
function acrossOf(share: number): ViewStyle {
  return { top: PLOT + CHECK + CHECK_GAP - Math.round(share * PLOT) - 1 }
}

// A row's bar, its width its share of the track, and under forced colours
// drawn as a border of its whole thickness.
function barAlongOf(width: number, forced: boolean): ViewStyle {
  return forced
    ? { backgroundColor: 'transparent', borderTopWidth: ROW_BAR, width }
    : { width }
}

/**
 * A small series drawn as bars, with an optional goal: a dashed rule at its
 * value, a check over every bar that reached it, and a legend for both. One
 * item can be the current one, in the accent. A screen reader reads each
 * item in turn, its label, its value and whether it met the goal, under the
 * chart's `label`.
 *
 * ```tsx
 * <BarChart
 *   formatValue={(minutes) => `${minutes} min`}
 *   goal={{ label: '100 min goal', metLabel: 'Goal met', value: 100 }}
 *   items={[
 *     { label: 'Mo', value: 100 },
 *     { label: 'Tu', value: 72 },
 *     { isCurrent: true, label: 'Today', value: 40 },
 *   ]}
 *   label="Minutes read, last 7 days"
 * />
 * ```
 *
 * `style`, `ref` and `testID` land on the chart as a whole, which is the
 * view a layout positions.
 */
function BarChart({
  formatValue,
  goal: goalAsked,
  items,
  label,
  maxValue,
  style,
  ...props
}: BarChartProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const locale = useLocaleOf(undefined)
  const separator = listSeparatorFor(locale)
  const write = formatValue ?? ((value: number) => formatCount(value, locale))
  const captionRole = useTypeRole('tCaption')
  const bold = useWeightFace('tCaption', theme.typography.weightBold)
  const mono = familyStyle(
    useFontFamily(
      theme.typography.tFigureSmallFont,
      nativeWeight(theme.typography.tCaptionWeight),
    ),
  )
  const [width, setWidth] = useState<null | number>(null)
  const [widths, setWidths] = useState<Widths>(NO_WIDTHS)
  const count = items.length

  // A goal that is not a number or infinite is left out, as though none were
  // given; one below zero is a goal of zero, which every item meets.
  const goal =
    goalAsked === undefined || !Number.isFinite(goalAsked.value)
      ? undefined
      : { ...goalAsked, value: Math.max(0, goalAsked.value) }

  if (__DEV__) {
    if (goalAsked !== undefined && !Number.isFinite(goalAsked.value)) {
      warnOnce(
        `BarChart:goal:${String(goalAsked.value)}`,
        `BarChart's goal ${String(goalAsked.value)} is not a number the chart can draw, so the chart draws no goal.`,
      )
    } else if (goalAsked !== undefined && goalAsked.value < 0) {
      warnOnce(
        `BarChart:goal:${String(goalAsked.value)}`,
        `BarChart's goal ${String(goalAsked.value)} is below zero, so it is drawn as zero and every item meets it.`,
      )
    }
    for (const item of items) {
      if (!(Number.isFinite(item.value) && item.value >= 0)) {
        warnOnce(
          `BarChart:value:${item.label}:${String(item.value)}`,
          `BarChart's item "${item.label}" has the value ${String(item.value)}, which is drawn and written as zero.`,
        )
      }
    }
    if (
      maxValue !== undefined &&
      !(Number.isFinite(maxValue) && maxValue > 0)
    ) {
      warnOnce(
        `BarChart:maxValue:${String(maxValue)}`,
        `BarChart's maxValue ${String(maxValue)} is not above zero, so the chart scales to its values instead.`,
      )
    }
  }

  const measureStage = useCallback((event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width
    setWidth((known) => (known === next ? known : next))
  }, [])

  const measureWord = useCallback(
    (kind: keyof Widths, index: number, next: number) => {
      setWidths((known) => {
        const list = withWidth(known[kind], index, next)
        return list === known[kind] ? known : { ...known, [kind]: list }
      })
    },
    [],
  )

  const values = items.map((item) => drawnValue(item.value))
  const scale =
    maxValue !== undefined && Number.isFinite(maxValue) && maxValue > 0
      ? maxValue
      : Math.max(goal?.value ?? 0, ...values)
  const shareOf = (value: number) =>
    scale > 0 && Number.isFinite(scale)
      ? Math.min(1, drawnValue(value) / scale)
      : 0
  const hasMet = (value: number) =>
    goal !== undefined && drawnValue(value) >= goal.value
  const goalShare = goal === undefined ? 0 : shareOf(goal.value)
  const caption =
    goal === undefined ? label : [label, goal.label].join(separator)

  // Whether the widest value or label fits a column's share of the width;
  // see the comment at the top. Columns until both are known.
  const gap = theme.spacing.kansoSm
  const widestLabel = widestOf(widths.labels, count)
  const widestValue = widestOf(widths.values, count)
  const form: Form =
    width === null ||
    count === 0 ||
    widestLabel === undefined ||
    widestValue === undefined ||
    Math.max(widestLabel, widestValue) <= (width - gap * (count - 1)) / count
      ? 'columns'
      : 'rows'

  const labelStyle = (item: BarChartItem) =>
    composeStyles<TextStyle>(
      captionRole,
      own.label,
      item.isCurrent === true ? own.labelCurrent : undefined,
      item.isCurrent === true ? bold : undefined,
    )
  const valueStyle = composeStyles<TextStyle>(captionRole, mono, own.value, {
    fontVariant: TABULAR,
  })

  // What a screen reader hears for an item; see the comment at the top.
  const spokenOf = (item: BarChartItem) =>
    [
      item.label,
      write(drawnValue(item.value)),
      ...(hasMet(item.value) && goal !== undefined ? [goal.metLabel] : []),
    ].join(separator)

  // The view holding the items, which names them; see the comment at the
  // top. It holds the items alone, as a list on the web must, and is kept a
  // view of its own on Android, where Fabric would otherwise flatten it and
  // its name with it.
  const listProps = {
    ...GROUP,
    'aria-label': caption,
    role: Platform.OS === 'web' ? ('list' as const) : ('group' as const),
    testID: 'bar-chart-items',
  }

  const check = (testID: string) => (
    <CheckGlyph
      color={forced ? 'CanvasText' : theme.colors.ink}
      size={CHECK}
      testID={testID}
    />
  )

  // The copies the measure reads, each on one line at its own width.
  const ruler =
    count === 0 ? null : (
      <View
        {...HIDDEN}
        pointerEvents="none"
        style={styles.ruler}
        testID="bar-chart-ruler"
      >
        <View style={styles.rulerInner}>
          {items.map((item, index) => (
            <Ruled
              index={index}
              key={`label${String(item.id ?? index)}`}
              kind="labels"
              onWidth={measureWord}
              style={labelStyle(item)}
            >
              {item.label}
            </Ruled>
          ))}
          {items.map((item, index) => (
            <Ruled
              index={index}
              key={`value${String(item.id ?? index)}`}
              kind="values"
              onWidth={measureWord}
              style={valueStyle}
            >
              {write(drawnValue(item.value))}
            </Ruled>
          ))}
        </View>
      </View>
    )

  let drawing: ReactNode = null
  if (count > 0 && form === 'columns') {
    drawing = (
      <>
        <View
          {...listProps}
          style={composeStyles<ViewStyle>(styles.columns, own.columns)}
        >
          {items.map((item, index) => {
            const height = Math.max(
              STUB,
              Math.round(shareOf(item.value) * PLOT),
            )
            return (
              <View
                accessible
                aria-label={spokenOf(item)}
                key={item.id ?? index}
                style={composeStyles<ViewStyle>(styles.column, own.column)}
                testID="bar-chart-item"
                {...itemPropsOf(item)}
              >
                <View {...HIDDEN} style={styles.plot}>
                  {hasMet(item.value) ? check('bar-chart-check') : null}
                  <View
                    style={composeStyles<ViewStyle>(
                      own.bar,
                      item.isCurrent === true ? own.barCurrent : undefined,
                      barOf(height, forced),
                    )}
                    testID="bar-chart-bar"
                  />
                </View>
                <NativeText {...HIDDEN} style={valueStyle}>
                  {write(drawnValue(item.value))}
                </NativeText>
                <NativeText {...HIDDEN} style={labelStyle(item)}>
                  {item.label}
                </NativeText>
              </View>
            )
          })}
        </View>
        {goal === undefined ? null : (
          <View
            {...HIDDEN}
            pointerEvents="none"
            style={composeStyles<ViewStyle>(
              styles.goalAcross,
              acrossOf(goalShare),
            )}
            testID="bar-chart-goal"
          >
            <Dashes
              across
              count={Math.ceil((width ?? 0) / (DASH + DASH_GAP)) + 1}
              forced={forced}
            />
          </View>
        )}
      </>
    )
  } else if (count > 0 && width !== null) {
    const rowGap = theme.spacing.kansoMd
    const labelWidth = Math.min(
      Math.ceil(widestLabel ?? 0),
      width * LABEL_SHARE,
    )
    const valueWidth = Math.min(
      Math.ceil(widestValue ?? 0),
      width * VALUE_SHARE,
    )
    const track = Math.max(0, width - labelWidth - valueWidth - rowGap * 2)
    // The room a full bar takes along the track, leaving the check's.
    const room = Math.max(0, track - CHECK - CHECK_GAP)
    drawing = (
      <View {...listProps}>
        {items.map((item, index) => (
          <View
            accessible
            aria-label={spokenOf(item)}
            key={item.id ?? index}
            style={composeStyles<ViewStyle>(styles.row, own.row)}
            testID="bar-chart-item"
            {...itemPropsOf(item)}
          >
            <NativeText
              {...HIDDEN}
              style={composeStyles<TextStyle>(
                labelStyle(item),
                widthOf(labelWidth),
              )}
            >
              {item.label}
            </NativeText>
            <View
              {...HIDDEN}
              style={composeStyles<ViewStyle>(styles.track, own.track)}
            >
              <View
                style={composeStyles<ViewStyle>(
                  own.bar,
                  own.barRow,
                  item.isCurrent === true ? own.barCurrent : undefined,
                  barAlongOf(
                    Math.max(STUB, room * shareOf(item.value)),
                    forced,
                  ),
                )}
                testID="bar-chart-bar"
              />
              {hasMet(item.value) ? check('bar-chart-check') : null}
              {goal === undefined ? null : (
                <View
                  pointerEvents="none"
                  style={composeStyles<ViewStyle>(
                    styles.goalDown,
                    downOf(room, goalShare),
                  )}
                  testID="bar-chart-goal"
                >
                  <Dashes across={false} count={DOWN_DASHES} forced={forced} />
                </View>
              )}
            </View>
            <View
              {...HIDDEN}
              style={composeStyles<ViewStyle>(
                styles.valueRow,
                widthOf(valueWidth),
              )}
            >
              <NativeText style={valueStyle}>
                {write(drawnValue(item.value))}
              </NativeText>
            </View>
          </View>
        ))}
      </View>
    )
  }

  return (
    <View {...props} style={composeStyles<ViewStyle>(styles.root, style)}>
      <View
        onLayout={measureStage}
        style={styles.stage}
        testID="bar-chart-stage"
      >
        {drawing ?? <View {...listProps} />}
      </View>
      {ruler}
      {goal === undefined || count === 0 ? null : (
        <View
          {...HIDDEN}
          style={composeStyles<ViewStyle>(own.legend)}
          testID="bar-chart-legend"
        >
          <View
            style={composeStyles<ViewStyle>(
              styles.legendEntry,
              own.legendEntry,
            )}
          >
            <View style={styles.legendRule} testID="bar-chart-legend-rule">
              <Dashes across count={2} forced={forced} />
            </View>
            <NativeText
              style={composeStyles<TextStyle>(captionRole, own.legendText)}
            >
              {goal.label}
            </NativeText>
          </View>
          <View
            style={composeStyles<ViewStyle>(
              styles.legendEntry,
              own.legendEntry,
            )}
          >
            {check('bar-chart-legend-check')}
            <NativeText
              style={composeStyles<TextStyle>(captionRole, own.legendText)}
            >
              {goal.metLabel}
            </NativeText>
          </View>
        </View>
      )}
    </View>
  )
}

// A column's bar, its height its share of the plot, and under forced colours
// drawn as a border of its whole height.
function barOf(height: number, forced: boolean): ViewStyle {
  return forced
    ? { backgroundColor: 'transparent', borderTopWidth: height, height }
    : { height }
}

/** A dashed rule of `count` dashes, across or down. */
function Dashes({
  across,
  count,
  forced,
}: {
  readonly across: boolean
  readonly count: number
  readonly forced: boolean
}) {
  const own = stylesOf(useTheme())
  const dash = composeStyles<ViewStyle>(
    styles.dash,
    own.dash,
    dashOf(across, forced),
  )
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={dash} testID="bar-chart-dash" />
      ))}
    </>
  )
}

// One dash of a rule, `across` or down, and under forced colours drawn as a
// border of its whole thickness.
function dashOf(across: boolean, forced: boolean): ViewStyle {
  const size = across
    ? { height: RULE, marginEnd: DASH_GAP, width: DASH }
    : { height: DASH, marginBottom: DASH_GAP, width: RULE }
  if (!forced) {
    return size
  }
  return across
    ? { ...size, backgroundColor: 'transparent', borderTopWidth: RULE }
    : { ...size, backgroundColor: 'transparent', borderStartWidth: RULE }
}

// The rule's piece in a row, at the goal's place along the track's room for
// a bar.
function downOf(room: number, share: number): ViewStyle {
  return { start: room * share - RULE / 2 }
}

// The value an item is drawn and written at: its own where it is a number
// of zero or more, zero otherwise.
function drawnValue(value: number) {
  return Number.isFinite(value) && value > 0 ? value : 0
}

// What makes an item one element a screen reader reads; see the comment at
// the top.
function itemPropsOf(item: BarChartItem) {
  return Platform.OS === 'web'
    ? {
        'aria-current': item.isCurrent === true ? ('true' as const) : undefined,
        role: 'listitem' as const,
      }
    : {
        accessibilityRole: 'text' as const,
        accessibilityState:
          item.isCurrent === true ? { selected: true } : undefined,
        focusable: false,
      }
}

/** A copy of a label or value the measure reads, on one line. */
function Ruled({
  children,
  index,
  kind,
  onWidth,
  style,
}: {
  readonly children: string
  readonly index: number
  readonly kind: keyof Widths
  readonly onWidth: (kind: keyof Widths, index: number, width: number) => void
  readonly style: StyleProp<TextStyle>
}) {
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      onWidth(kind, index, event.nativeEvent.layout.width)
    },
    [index, kind, onWidth],
  )
  return (
    <NativeText
      onLayout={measure}
      style={style}
      testID={`bar-chart-ruler-${kind}-${String(index)}`}
    >
      {children}
    </NativeText>
  )
}

// The widest of the widths read, or undefined while any is still unread.
function widestOf(widths: readonly (number | undefined)[], count: number) {
  let widest = 0
  for (let index = 0; index < count; index += 1) {
    const width = widths[index]
    if (width === undefined) {
      return undefined
    }
    widest = Math.max(widest, width)
  }
  return widest
}

// A width the rows give every label or every value.
function widthOf(width: number): ViewStyle {
  return { width }
}

function withWidth(
  widths: readonly (number | undefined)[],
  index: number,
  width: number,
) {
  if (widths[index] === width) {
    return widths
  }
  const next = [...widths]
  next[index] = width
  return next
}

export { BarChart }
export type { BarChartGoal, BarChartItem, BarChartProps }
