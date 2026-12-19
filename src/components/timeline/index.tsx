import type {
  ComponentRef,
  ReactElement,
  ReactNode,
  Ref,
  RefObject,
} from 'react'
import type {
  HostInstance,
  LayoutChangeEvent,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { DisclosureState } from 'react-stately/useDisclosureState'

import {
  Children,
  cloneElement,
  createContext,
  Fragment,
  isValidElement,
  use,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  Text as NativeText,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import { useDisclosureState } from 'react-stately/useDisclosureState'

import type { StatusMarkShape, StatusMarkState } from '../status-mark'

import { warnOnce } from '../../deprecation'
import { ExpandChevron } from '../../disclosure/chevron'
import { OpeningPanel } from '../../disclosure/panel'
import { ClockGlyph } from '../../glyphs'
import { doneCountFor, listSeparatorFor, nowFor } from '../../i18n'
import { useLocaleOf, useMessages } from '../../i18n/provider'
import { usePressFeedback } from '../../press'
import {
  hasContent,
  RowContent,
  rowContentColor,
  rowStyleOf,
  rowStyles,
} from '../../row'
import { scopeFor, useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle, useTypeRole } from '../../typography/roles'
import { StatusMark } from '../status-mark'

// kanso-ui's Timeline: the day in time order, as Kanso's Timeline pattern
// draws it, with rows that have a time, a status mark and a title, a mark for
// now between them, and the part before now folded away. Material Design has
// no timeline, so the rows are Kanso's ListItem row, src/row's `kanso`
// variant, with its 60dp floor, 16dp in, 12dp between the slots, its title
// and its meta line, and a leading slot of the timeline's own. A 1dp
// `divider` hairline runs between every two rows, the disclosure and the
// rows it folds included, and none next to the now mark.
//
// The leading slot is two columns, the same on every row, so the times, the
// marks and the titles line up down the whole timeline: the time in
// `t-figure-small`, Kanso's mono at 13/18 with tabular digits, in `ink-muted`
// at the end of a 72dp column, so the minutes align; then a 16dp column with
// the StatusMark in its middle. 72dp holds "12:45 PM" and every shorter time
// a locale writes at the default text size; a longer one wraps inside the
// column rather than pushing the marks out of line. The 72dp and 16dp
// columns, the 32dp now row, its 24dp pill and its 6dp sides, the 10dp dot
// and the 2dp line are the pattern's own sizes, which no token matches, so
// they are literals here, as on web.
//
// The time column grows with the time's text, as web's, sized in `em`, does:
// 72dp at the default text size, times the device's font scale on iOS and
// Android and times how far the theme sets `t-figure-small` above its
// default, as the large-text story's theme does, and never narrower than
// 72dp. The library puts no cap on font scaling, so the column follows the
// device's whole setting.
//
// **Once that column would be wider than a quarter of the timeline, the whole
// timeline stacks**, as content that no longer fits side by side does at a
// large text size, so the title keeps its room rather than breaking inside a
// word: a quarter keeps about ten times the title's size beside the
// column. Every row stacks the same way: there is no time column, the leading
// slot keeps the mark column alone, and each time moves above its title as
// the row's first line, start-aligned, in the same role and colour. The
// timeline decides from its own width. It reads that width in a layout
// effect, from its view's `offsetWidth`, which React Native's New
// Architecture, the only one from 0.82, answers with the laid-out width
// before the frame is drawn, as a browser does, and the update it sets is
// drawn in that same frame; so the first frame a reader sees is already in
// its final layout. It reads `offsetWidth` rather than
// `getBoundingClientRect()` because the second gives the box as drawn, with
// every transform applied, on React Native as on the web: a timeline in a
// dialog or a sheet that scales in would be read at its scaled width, and
// flip once `onLayout` came. `offsetWidth` is rounded to a whole number, so it
// can differ from `onLayout`'s width by under half a point, which changes the
// layout only at the threshold itself; `getBoundingClientRect()` stands in
// only where a view has no `offsetWidth`. `onLayout` then keeps the width in
// step through a rotation, a split view or a change of text size. The
// window's width stands in only where no width can be read. A timeline
// narrower than four columns, 288dp at the default text size, stacks there
// too. In either layout a time breaks only between its words: every no-break
// space in a written time, U+202F or U+00A0, such as the one a platform puts
// before the day period, is written as a plain one, and only a single word
// wider than its room, such as a day period written out, breaks inside
// itself. A product's own `timeLabel` is drawn as it is given. The reading
// order and every name stay as they are.
//
// The mark for now is a row on the same columns, 32dp tall: in the time
// column, the time in a 24dp pill of `accent` with `on-accent` text, mono at
// 12/16 and 600; across the rest, a 10dp `accent` dot centred on the mark
// column and a 2dp `accent` line from it to the end. A time too long for the
// column, in a long locale, wraps inside the pill, which grows from 24dp to
// hold it, with the dot and the line centred on it. Stacked, the dot keeps
// the mark column and the line the rest, and the pill sits on the line at
// the start of the content column, as wide as its time.
// A screen reader meets it
// in its place among the rows, reading `nowLabel`, "Now, 2:15 pm", while the
// drawn time is hidden from it so it is not read twice. It is not a control
// and takes no focus.
//
// The rows before now that are done fold behind a disclosure at the top, a
// row on the same columns with a clock in the mark column, "Earlier" as its
// title, how many rows it holds as its meta line, "5 done", and a chevron at
// the end, all in `ink-muted` but the title. It is drawn here rather than
// through the library's Disclosure, as web's is, since that one's header is
// the lists page's row rather than Kanso's, and its panel insets what it
// holds, which would pull the earlier rows off the columns. It shares the
// behaviour: React Stately's disclosure state, src/disclosure's chevron and
// its panel, which opens to its own height and snaps under reduced motion.
// The trigger is Kanso's interactive row, a button that says whether it is
// expanded, with Kanso's pressed layer, ripple and inset ring. It is named
// by both its lines, "Earlier, 5 done", joined by the locale's list comma,
// so a screen reader pauses between them.
//
// A row before now that is late, missed, skipped, under way, in need of
// attention or still to come stays in view, above the mark, since the reader
// still has to see it; only what is done folds away. The timeline reads each
// row's `time` and `state` for that, so its rows are its direct children, in
// time order, and it does not sort them.
// Fragments among them are flattened, so rows mapped inside one work; any
// other child is skipped, which a development build warns of, rather than
// breaking the timeline.
//
// **A screen reader reads each row as one element**: its time, its title and
// its supporting line, with the mark hidden as StatusMark's always is. A row's
// action stays an element of its own beside it. React Native has no `<ul>`,
// `<li>` or `<time>`, so on the web the lists and their items take the `list`
// and `listitem` roles instead, and iOS and Android, whose screen readers do
// not announce a list, take none.
//
// The timeline owns no clock. `now` is the product's, which keeps a test the
// same as a device, and every time is written with `Intl.DateTimeFormat` in
// the I18nProvider's locale, in the zone `formatOptions` names, or the
// device's. iOS and Android draw no forced colours, and React Native Web has
// no forced-colour mode of its own to keep the now mark's fills in, so this
// timeline does not repaint them there as web's does.

// How a time is written when the call site says nothing else: the hour and
// two-digit minutes, in the locale's own clock.
const DEFAULT_FORMAT: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
}

// The options that pick a field to write, any of which replaces the default
// hour and minute. The rest, such as `timeZone` or `hourCycle`, say how.
const FIELDS = [
  'dateStyle',
  'day',
  'dayPeriod',
  'fractionalSecondDigits',
  'hour',
  'minute',
  'month',
  'second',
  'timeStyle',
  'weekday',
  'year',
] as const satisfies readonly (keyof Intl.DateTimeFormatOptions)[]

// Text a screen reader reads and nobody sees, which takes no room: on the web
// alone, where the disclosure's comma is drawn this way. It stays inline, at
// no size and clipped away, rather than taken out of the flow: Chromium reads
// an absolutely positioned span as a block of its own and names the button
// "Earlier , 2 done", with a space before the comma. Its line height is 0
// too, since the title's, in pixels, would otherwise stand on the baseline
// and deepen the line. React Native's types name no `clipPath`, which React
// Native Web hands to the DOM as it is.
const UNSEEN = {
  clipPath: 'inset(50%)',
  fontSize: 0,
  lineHeight: 0,
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
} as TextStyle

// The pattern's own sizes; see the comment at the top. The time column is
// its width at the default text size.
const TIME_COLUMN = 72
// How many time columns wide a timeline has to be to draw one; narrower, it
// stacks.
const STACK_AT = 4

// No overrides, as one object for good, so the default theme is resolved
// once; see defaultFigureSize.
const DEFAULT_OVERRIDES = {}

const MARK_COLUMN = 16
const NOW_ROW = 32
const PILL = 24
// The pill's sides: 6dp rather than the 8dp a Kanso pill takes, which is
// what holds "12:45 PM" on one line inside the 72dp column, as on web.
const PILL_INSET = 6
const DOT = 10
const LINE = 2
// The clock in the fold's mark column, a large mark's size.
const CLOCK = 16

// What hides a part from a screen reader on every platform.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

function listItemRole() {
  return Platform.OS === 'web' ? ('listitem' as const) : undefined
}

// The list roles, which only the web's screen readers announce.
function listRole() {
  return Platform.OS === 'web' ? ('list' as const) : undefined
}

const styles = StyleSheet.create({
  // A row's time, title and supporting line, read as one element.
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  // The two leading columns: the time, then the mark.
  lead: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  // The mark column, its mark in the middle.
  markColumn: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
    width: MARK_COLUMN,
  },
  // A row that draws no hairline above it: the first of the timeline, and
  // the row after the now mark, which nothing rules off.
  noHairline: {
    borderTopWidth: 0,
  },
  // A stacked now mark's content column, the pill at its start on the line.
  nowContent: {
    alignItems: 'flex-start',
    flexGrow: 1,
    flexShrink: 1,
    justifyContent: 'center',
    minWidth: 0,
  },
  // The mark column and the line after it, as one run, in what the time
  // column leaves of the row. It shrinks as well as grows, as a row's
  // content does: under React Native's errata Yoga measures a box holding a
  // growing child at the room it is offered rather than at its content, so
  // the track, whose line grows, took the row's whole inner width as its
  // basis, and a track that could not shrink back drew its line past the
  // row's end padding by the time column's width and the gap.
  nowTrack: {
    alignItems: 'center',
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  // The time column, its time at the end so the minutes align. Its width is
  // the timeline's; see `columnOf`.
  timeColumn: {
    alignItems: 'flex-end',
    flexShrink: 0,
  },
})

const stylesOf = themedStyles(({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    content: {
      gap: spacing.kansoMd,
    },
    // The now mark's dot, centred on the mark column.
    dot: {
      backgroundColor: colors.accent,
      borderRadius: radii.kansoPill,
      flexShrink: 0,
      height: DOT,
      marginHorizontal: (MARK_COLUMN - DOT) / 2,
      width: DOT,
    },
    lead: {
      gap: spacing.kansoMd,
    },
    // The now mark's line, from the dot to the end of the row.
    line: {
      backgroundColor: colors.accent,
      borderRadius: LINE / 2,
      flexGrow: 1,
      height: LINE,
      marginStart: -(MARK_COLUMN - DOT) / 2,
    },
    // The now mark: a row on the same columns, 32dp tall, with no hairline
    // between it and the rows either side. Its 4dp above and below are the
    // web's, so a pill that wraps keeps its distance from those rows.
    now: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: spacing.kansoMd,
      minHeight: NOW_ROW,
      paddingHorizontal: spacing.kansoLg,
      paddingVertical: spacing.kansoXs,
    },
    // The pill the now mark's time sits in, `accent`, at least 24dp tall with
    // 6dp either side and 4dp above and below, so a time that wraps keeps
    // clear of its round ends.
    pill: {
      alignItems: 'center',
      backgroundColor: colors.accent,
      borderRadius: radii.kansoPill,
      justifyContent: 'center',
      maxWidth: '100%',
      minHeight: PILL,
      paddingHorizontal: PILL_INSET,
      paddingVertical: spacing.kansoXs,
    },
    // The time in the pill: Kanso's mono at 12/16 and 600, in `on-accent`.
    pillText: {
      color: colors.onAccent,
      fontSize: typography.tCaptionSize,
      fontVariant: ['tabular-nums'],
      fontWeight: '600',
      lineHeight: typography.tCaptionLineHeight,
      textAlign: 'center',
    },
    // A stacked now mark's line, under the pill, from the dot to the end of
    // the row: back across the gap before the content column to the dot's
    // edge, and centred on the pill.
    stackedLine: {
      backgroundColor: colors.accent,
      borderRadius: LINE / 2,
      end: 0,
      height: LINE,
      marginTop: -LINE / 2,
      position: 'absolute',
      start: -(spacing.kansoMd + (MARK_COLUMN - DOT) / 2),
      top: '50%',
    },
    // A stacked row's time, its first line, at the start like the title.
    stackedTime: {
      color: colors.inkMuted,
      fontVariant: ['tabular-nums'],
    },
    // The time as a row draws it, in `ink-muted` at the end of its column and
    // no wider than it, so a word longer than the column, such as a day
    // period written out at a large text size, breaks inside itself there,
    // as web's `overflow-wrap: anywhere` breaks it, rather than reaching
    // under the mark.
    time: {
      color: colors.inkMuted,
      fontVariant: ['tabular-nums'],
      maxWidth: '100%',
      textAlign: 'right',
    },
  }),
)

/**
 * The timeline's view as its width is read from it: a `HostInstance` on iOS,
 * Android and the web alike, though a test renderer's stand-in has neither
 * `offsetWidth` nor `getBoundingClientRect`, so the timeline reads each only
 * where it is there.
 */
type Measurable = Partial<
  Pick<HostInstance, 'getBoundingClientRect' | 'offsetWidth'>
>

type TimelineItemProps = {
  /**
   * One control at the end of the row, such as an IconButton for what the
   * row is about. The row itself is not a control.
   */
  readonly action?: ReactNode
  /** The row's title: what is happening at that time. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * What kind of thing the row is, mapped by the product to one of
   * StatusMark's four shapes and kept to that mapping everywhere.
   * @default 'circle'
   */
  readonly shape?: StatusMarkShape
  /**
   * The state the mark shows, one of StatusMark's: `done`, `next`, `late`,
   * `missed`, `skipped`, `caution`, or `now` for the one thing under way,
   * drawn at StatusMark's `md`. A row before the timeline's `now` folds into
   * its earlier part only when it is `done`. The mark is hidden from screen
   * readers, so say the state in `supporting` too.
   * @default 'next'
   */
  readonly state?: StatusMarkState
  readonly style?: StyleProp<ViewStyle>
  /**
   * The line under the title, Kanso's meta line: what kind of thing the row
   * is and its state in words, "First item · done".
   */
  readonly supporting?: ReactNode
  /**
   * When the row is. The timeline places it against `now` by this and
   * writes it in its `formatOptions`, in the I18nProvider's locale.
   */
  readonly time: Date
  /**
   * The product's own words in the time column in place of the time
   * written, such as "Tonight". The row is still placed by `time`.
   */
  readonly timeLabel?: ReactNode
} & Omit<ViewProps, 'children' | 'style'>

type TimelineProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * `Timeline.Item`s, as its direct children, in time order. Fragments
   * among them are flattened; any other child is skipped, with a warning in
   * a development build.
   */
  readonly children?: ReactNode
  /**
   * Whether the earlier part is open when it keeps its own state.
   * @default false
   */
  readonly defaultEarlierExpanded?: boolean
  /**
   * The line beside the earlier part's title, from how many rows it holds.
   * Left unset, the library's own words, "5 done", in the I18nProvider's
   * locale.
   */
  readonly earlierCount?: (count: number) => string
  /**
   * The earlier part's title. Left unset, the library's own word,
   * "Earlier", in the I18nProvider's locale.
   */
  readonly earlierLabel?: string
  /**
   * How every time on the timeline is written, with `Intl.DateTimeFormat` in
   * the I18nProvider's locale: the hour and two-digit minutes unless told
   * otherwise. Options that pick no field, such as `timeZone`, `hourCycle`
   * or `hour12` alone, keep that hour and minute, as `Intl.DateTimeFormat`
   * keeps its own defaults; a field such as `hour`, `weekday` or
   * `timeStyle` replaces them. Name a `timeZone` here to write the times in
   * a zone other than the device's.
   *
   * On iOS and Android, Hermes writes `timeZone`, `hourCycle`, `hour12` and
   * `timeStyle` as a browser does, but not `dayPeriod`: give it an `hour`
   * beside it, and expect Android to leave it out and iOS to draw no "in the
   * morning" forms.
   * @default { hour: 'numeric', minute: '2-digit' }
   */
  readonly formatOptions?: Intl.DateTimeFormatOptions
  /** Whether the earlier part is open, controlled. */
  readonly isEarlierExpanded?: boolean
  /**
   * The moment the now mark stands for, which places it among the rows and
   * decides which fold away. The timeline keeps no clock of its own: move
   * it as time passes.
   */
  readonly now: Date
  /**
   * What a screen reader hears at the now mark, in the product's words.
   * Left unset, the library's own, "Now, 2:15 pm", with the time written as
   * the timeline writes every other. The mark draws the time alone.
   */
  readonly nowLabel?: string
  /** Called with whether the earlier part is open, as it opens or closes. */
  readonly onEarlierExpandedChange?: (isExpanded: boolean) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

/** Writes a time on the timeline, in its locale and its format. */
type TimeWriter = (time: Date) => string

// From the timeline to its rows: how a time is written.
const TimeWriterContext = createContext<null | TimeWriter>(null)

// From the timeline to its rows, its fold and its now mark: how wide the
// time column is, or `undefined` when the timeline stacks and draws none.
const TimeColumnContext = createContext<number | undefined>(TIME_COLUMN)

// From the timeline to each row: whether it draws no hairline above it, as
// the timeline's first row and the row after the now mark do not.
const FirstInRunContext = createContext(false)

// Hands the timeline's view to its own ref, which its width is read from, and
// to the call site's, and takes both back as the view goes. The timeline
// keeps the one it builds for as long as the call site's ref stays the same,
// since React detaches a ref that changes and attaches the new one at every
// commit, which would hand the call site `null` and the view again on each
// render.
function bothRefs(
  own: RefObject<Measurable | null>,
  theirs: Ref<HostInstance> | undefined,
) {
  return (node: HostInstance) => {
    own.current = node
    const cleanup = typeof theirs === 'function' ? theirs(node) : undefined
    if (theirs != null && typeof theirs !== 'function') {
      theirs.current = node
    }

    return () => {
      own.current = null
      if (typeof cleanup === 'function') {
        cleanup()
      } else if (typeof theirs === 'function') {
        theirs(null)
      } else if (theirs != null) {
        theirs.current = null
      }
    }
  }
}

// The fold's chevron, turned or not, in `ink-muted`. A call rather than JSX
// written at the prop, which is what react-perf's jsx-no-jsx-as-prop is
// after; the React Compiler memoises the result on its inputs.
function chevronFor(isExpanded: boolean, color: string) {
  return <ExpandChevron color={color} isExpanded={isExpanded} />
}

// How wide the time column is, or `undefined` when the timeline stacks; see
// the comment at the top. `fontScale` is the device's, `figureSize` the size
// the theme sets the time in and `width` the timeline's.
function columnOf(fontScale: number, figureSize: number, width: number) {
  const column = Math.max(
    TIME_COLUMN,
    TIME_COLUMN * fontScale * (figureSize / defaultFigureSize()),
  )
  return column > width / STACK_AT ? undefined : column
}

// The size `t-figure-small` is at by default, which the time column's 72dp
// is drawn for. The type is the same in both schemes and under every product
// theme, so it is read once, from the light defaults, through an overrides
// object that is always the same one, which scopeFor keeps its resolved
// theme for, rather than resolving the whole theme on every render.
function defaultFigureSize() {
  return scopeFor('light', DEFAULT_OVERRIDES).theme.typography.tFigureSmallSize
}

// The fold over the rows before now that are done; see the comment at the
// top.
function EarlierPart({
  children,
  defaultExpanded,
  isExpanded,
  label,
  onExpandedChange,
  supporting,
}: {
  readonly children: ReactNode
  readonly defaultExpanded: boolean | undefined
  readonly isExpanded: boolean | undefined
  readonly label: string
  readonly onExpandedChange: ((isExpanded: boolean) => void) | undefined
  readonly supporting: string
}) {
  const locale = useLocaleOf(undefined)
  const state = useDisclosureState({
    defaultExpanded,
    isExpanded,
    onExpandedChange,
  })
  const theme = useTheme()
  const feedback = usePressFeedback({
    color: rowContentColor(theme, { variant: 'kanso' }),
    kanso: true,
  })

  return (
    <View>
      <Pressable
        aria-expanded={state.isExpanded}
        aria-label={
          Platform.OS === 'web'
            ? undefined
            : triggerNameOf(label, supporting, locale)
        }
        onPress={toggleOf(state)}
        role="button"
        {...feedback.handlers}
        style={composeStyles<ViewStyle>(
          rowStyleOf(theme, { variant: 'kanso' }),
          feedback.ring,
          feedback.ring === undefined ? undefined : rowStyles.ring,
        )}
      >
        {feedback.layer}
        <RowContent
          leading={foldLead()}
          supporting={supporting}
          trailing={chevronFor(state.isExpanded, theme.colors.inkMuted)}
          variant="kanso"
        >
          {label}
          {Platform.OS === 'web' ? unseenSeparator(locale) : null}
        </RowContent>
      </Pressable>
      <OpeningPanel isExpanded={state.isExpanded}>
        <View role={listRole()}>{children}</View>
      </OpeningPanel>
    </View>
  )
}

// The clock in the fold's mark column, in `ink-muted`.
function FoldClock() {
  const theme = useTheme()

  return <ClockGlyph color={theme.colors.inkMuted} size={CLOCK} />
}

// The fold's two leading columns: no time, and a clock in the mark column.
// Built by calls rather than written inline at the prop, which is what
// react-perf's jsx-no-jsx-as-prop is after; the React Compiler memoises each
// on its inputs.
function foldLead() {
  return (
    <Lead time={undefined}>
      <FoldClock />
    </Lead>
  )
}

// Whether a child is a timeline's row.
function isItem(child: unknown): child is ReactElement<TimelineItemProps> {
  return isValidElement(child) && child.type === TimelineItem
}

// The two leading columns, the time and the mark, which every row and the
// fold draw so they line up; the mark's alone when the timeline stacks.
function Lead({
  children,
  time,
}: {
  readonly children: ReactNode
  /**
   * The time written, `t-figure-small` in `ink-muted`; none on the fold,
   * nor on a stacked row, which writes it above its title.
   */
  readonly time: ReactNode
}) {
  const own = stylesOf(useTheme())
  const figure = useTypeRole('tFigureSmall')
  const column = use(TimeColumnContext)

  return (
    <View style={composeStyles<ViewStyle>(styles.lead, own.lead)}>
      {column === undefined ? null : (
        <View style={timeColumnOf(column)}>
          {time === undefined ? null : (
            <NativeText style={composeStyles<TextStyle>(figure, own.time)}>
              {time}
            </NativeText>
          )}
        </View>
      )}
      <View style={styles.markColumn}>{children}</View>
    </View>
  )
}

// Keeps the timeline's width as it is laid out, and hands the event on to the
// call site. Built by a call rather than declared in the component, which is
// what react-perf's jsx-no-new-function-as-prop is after; the React Compiler
// memoises the result on its inputs.
function measured(
  set: (width: number) => void,
  then: ((event: LayoutChangeEvent) => void) | undefined,
) {
  return (event: LayoutChangeEvent) => {
    set(event.nativeEvent.layout.width)
    then?.(event)
  }
}

// The mark for now, in its place among the rows; see the comment at the top.
function NowMark({
  label,
  time,
}: {
  readonly label: string
  readonly time: string
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const mono = familyStyle(useFontFamily(theme.typography.fontFamilyMono, 600))
  const column = use(TimeColumnContext)
  const pill = (
    <View style={own.pill}>
      <NativeText style={composeStyles<TextStyle>(mono, own.pillText)}>
        {time}
      </NativeText>
    </View>
  )

  return (
    <View
      accessible
      aria-label={label}
      focusable={Platform.OS === 'web' ? undefined : false}
      role={listItemRole()}
      style={own.now}
    >
      {column === undefined ? (
        <>
          <View {...HIDDEN} style={styles.markColumn}>
            <View style={own.dot} />
          </View>
          <View {...HIDDEN} style={styles.nowContent}>
            <View style={own.stackedLine} />
            {pill}
          </View>
        </>
      ) : (
        <>
          <View {...HIDDEN} style={timeColumnOf(column)}>
            {pill}
          </View>
          <View {...HIDDEN} style={styles.nowTrack}>
            <View style={own.dot} />
            <View style={own.line} />
          </View>
        </>
      )}
    </View>
  )
}

// A written time with a plain space wherever the formatter put a no-break
// one, U+202F or U+00A0, as Android's ICU does before the day period, "11:20
// AM". A no-break space gives Android's line breaker no place to break, so
// a time too long for its room would break inside a number; a plain one
// breaks between the words, as web writes it. A product's own `timeLabel` is
// drawn as it is given.
function plainSpaced(written: string) {
  return written.replaceAll(/[\u00A0\u202F]/gu, ' ')
}

// A row's two leading columns: its time, written, and its StatusMark.
function rowLead(
  shape: StatusMarkShape,
  state: StatusMarkState,
  time: ReactNode,
) {
  return (
    <Lead time={time}>
      <StatusMark shape={shape} state={state} />
    </Lead>
  )
}

// The timeline's rows: its `Timeline.Item`s, with Fragments flattened and
// anything else skipped, which a development build warns of.
function rowsOf(
  children: ReactNode,
  prefix = '',
): ReactElement<TimelineItemProps>[] {
  return Children.toArray(children).flatMap((child) => {
    if (isItem(child)) {
      // Keyed by the fragments around it as well, so two fragments' rows
      // never share a key.
      return prefix === ''
        ? [child]
        : [cloneElement(child, { key: `${prefix}${String(child.key)}` })]
    }
    if (
      isValidElement<{ readonly children?: ReactNode }>(child) &&
      child.type === Fragment
    ) {
      return rowsOf(child.props.children, `${prefix}${String(child.key)}/`)
    }
    warnOnce(
      'Timeline:children',
      'Timeline draws its Timeline.Items alone, as its direct children or inside a Fragment; it skipped a child that is neither.',
    )
    return []
  })
}

// A run of rows, each with a hairline above it but the first, when the run
// opens the timeline or follows the now mark, which nothing rules off.
function runOf(
  items: readonly ReactElement<TimelineItemProps>[],
  opensBare: boolean,
) {
  return items.map((item, index) => (
    <FirstInRunContext key={item.key} value={opensBare && index === 0}>
      {item}
    </FirstInRunContext>
  ))
}

// The time column at `width`, its time at the end. Built by a call, which
// the React Compiler memoises on its input.
function timeColumnOf(width: number) {
  return composeStyles<ViewStyle>(styles.timeColumn, { width })
}

/**
 * The day in time order: rows with a time, a status mark and a title, a mark
 * for now between them, and the done rows before now folded behind a
 * disclosure that says how many it holds. Pass `now`, and `Timeline.Item`s
 * in time order as its direct children; the timeline places the mark and
 * folds the earlier part itself, and writes every time in the
 * I18nProvider's locale.
 *
 * ```tsx
 * <Timeline now={now}>
 *   <Timeline.Item state="done" supporting="First item · done" time={eight}>
 *     Headline
 *   </Timeline.Item>
 *   <Timeline.Item shape="square" supporting="Second item · next" time={three}>
 *     Headline
 *   </Timeline.Item>
 * </Timeline>
 * ```
 *
 * Put it under a heading that names it. `style`, `ref` and `testID` land on
 * the timeline as a whole.
 */
function Timeline({
  children,
  defaultEarlierExpanded,
  earlierCount,
  earlierLabel,
  formatOptions = DEFAULT_FORMAT,
  isEarlierExpanded,
  now,
  nowLabel,
  onEarlierExpandedChange,
  onLayout,
  ref,
  ...props
}: TimelineProps) {
  const locale = useLocaleOf(undefined)
  const messages = useMessages()
  const dimensions = useWindowDimensions()
  const figureSize = useTheme().typography.tFigureSmallSize
  // The timeline's width, which decides whether it stacks: read before the
  // first frame is drawn and kept as it is laid out, and the window's only
  // where none can be read; see the comment at the top.
  const [width, setWidth] = useState<number | undefined>(undefined)
  const own = useRef<Measurable>(null)
  const column = columnOf(
    dimensions.fontScale,
    figureSize,
    width ?? dimensions.width,
  )
  const write = useMemo<TimeWriter>(() => {
    const formatter = new Intl.DateTimeFormat(
      locale,
      timeOptionsOf(formatOptions),
    )
    return (time) => plainSpaced(formatter.format(time))
  }, [formatOptions, locale])

  const combined = useMemo(() => bothRefs(own, ref), [ref])

  // The laid-out width, which leaves out any transform, as `onLayout`'s does;
  // the drawn box only where a view has no `offsetWidth`. See the comment at
  // the top.
  useLayoutEffect(() => {
    const view = own.current
    const read = view?.offsetWidth ?? view?.getBoundingClientRect?.().width
    if (read !== undefined && read > 0) {
      setWidth(read)
    }
  }, [])

  // Where each row goes; see the comment at the top.
  const items = rowsOf(children)
  const before = (item: ReactElement<TimelineItemProps>) =>
    item.props.time.getTime() < now.getTime()
  const earlier = items.filter(
    (item) => before(item) && item.props.state === 'done',
  )
  const inView = items.filter((item) => !earlier.includes(item))
  const firstAfter = inView.findIndex((item) => !before(item))
  const markAt = firstAfter === -1 ? inView.length : firstAfter

  const nowTime = write(now)

  return (
    <TimeWriterContext value={write}>
      <TimeColumnContext value={column}>
        <View {...props} onLayout={measured(setWidth, onLayout)} ref={combined}>
          {earlier.length === 0 ? null : (
            <EarlierPart
              defaultExpanded={defaultEarlierExpanded}
              isExpanded={isEarlierExpanded}
              label={earlierLabel ?? messages.earlier}
              onExpandedChange={onEarlierExpandedChange}
              supporting={
                earlierCount === undefined
                  ? doneCountFor(earlier.length, locale)
                  : earlierCount(earlier.length)
              }
            >
              {runOf(earlier, false)}
            </EarlierPart>
          )}
          <View role={listRole()}>
            {runOf(inView.slice(0, markAt), earlier.length === 0)}
            <NowMark
              label={nowLabel ?? nowFor(nowTime, locale)}
              time={nowTime}
            />
            {runOf(inView.slice(markAt), true)}
          </View>
        </View>
      </TimeColumnContext>
    </TimeWriterContext>
  )
}

/**
 * One row of a timeline: its time, a StatusMark, a title with a line under
 * it, and one control at the end. Its timeline places it by `time` and
 * folds it away with the earlier part when it is before now and done.
 */
function TimelineItem({
  action,
  children,
  shape = 'circle',
  state = 'next',
  style,
  supporting,
  time,
  timeLabel,
  ...props
}: TimelineItemProps) {
  const write = use(TimeWriterContext)
  const firstInRun = use(FirstInRunContext)
  const isStacked = use(TimeColumnContext) === undefined
  const theme = useTheme()
  const own = stylesOf(theme)
  const figure = useTypeRole('tFigureSmall')
  const written = timeLabel ?? write?.(time) ?? time.toISOString()

  return (
    <View
      role={listItemRole()}
      {...props}
      style={composeStyles<ViewStyle>(
        rowStyleOf(theme, { hasHairline: true, variant: 'kanso' }),
        firstInRun ? styles.noHairline : undefined,
        style,
      )}
    >
      <View
        accessible
        style={composeStyles<ViewStyle>(styles.content, own.content)}
      >
        <RowContent
          leading={rowLead(shape, state, isStacked ? undefined : written)}
          overline={isStacked ? written : undefined}
          overlineStyle={composeStyles<TextStyle>(figure, own.stackedTime)}
          supporting={supporting}
          variant="kanso"
        >
          {children}
        </RowContent>
      </View>
      {hasContent(action) ? <View style={rowStyles.slot}>{action}</View> : null}
    </View>
  )
}

// The options a timeline writes its times with: the default hour and
// minute, unless the call site's options pick a field of their own.
function timeOptionsOf(
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormatOptions {
  return FIELDS.some((field) => options[field] !== undefined)
    ? options
    : { ...DEFAULT_FORMAT, ...options }
}

// A press's toggle. Built by a call rather than declared in the component,
// which is what react-perf's jsx-no-new-function-as-prop is after; the React
// Compiler memoises the result on its input.
function toggleOf(state: DisclosureState) {
  return () => {
    state.toggle()
  }
}

// The earlier part's name on iOS and Android: its title and its count,
// joined by the locale's list comma, so a screen reader pauses between the
// two lines. On the web the button is named by what it holds instead, with
// that comma drawn unseen after the title: a name of its own that is not
// the text drawn fails axe's label-content-name-mismatch, since the two
// lines are drawn with no comma between them.
function triggerNameOf(label: string, count: string, locale: string) {
  return `${label}${listSeparatorFor(locale)}${count}`
}

// The list comma between the disclosure's two lines on the web, where the
// trigger is named by its content: the comma unseen, with any space before
// it, such as Arabic's " و" starts with, since a plain space there is a
// place to break the line, which leaves an empty line under a title that
// ends near its edge. A space after it, such as the one after ", ", stays
// plain text, which collapses at the end of the line, so the name keeps the
// space where the comma has one.
function unseenSeparator(locale: string) {
  const [, comma = '', after = ''] =
    /^(.*?)(\s*)$/su.exec(listSeparatorFor(locale)) ?? []

  return (
    <>
      <NativeText style={UNSEEN}>{comma}</NativeText>
      {after}
    </>
  )
}

Timeline.Item = TimelineItem

export { Timeline, TimelineItem }
export type { TimelineItemProps, TimelineProps }
