import type { DateDuration } from '@internationalized/date'
import type { ComponentRef, Ref } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type {
  DateValue,
  CalendarProps as StatelyCalendarProps,
} from 'react-stately/useCalendarState'

import { createCalendar } from '@internationalized/date'
import { useMemo } from 'react'
import { View } from 'react-native'
import { useCalendarState } from 'react-stately/useCalendarState'

import type {
  CalendarMarker,
  CalendarMarkerKind,
  CalendarMarkerShape,
  CalendarMarkerTone,
} from '../../calendar/markers'

import { CalendarFrame, useRootStyle, visibleRangeOf } from '../../calendar'
import {
  markedDays,
  MarkedDaysContext,
  MarkerLegend,
} from '../../calendar/markers'
import { GROUP } from '../../group'
import { useLocaleOf } from '../../i18n/provider'
import { composeStyles } from '../../theme/styles'

// kanso-ui's Calendar, the date pickers page's docked calendar: a month grid
// with a circle on the selected date and an outline on today. Its values are
// that page's: a 360dp container on the high surface container, 48dp date
// cells with a 40dp state layer inside them, body large for both the weekday
// row and the dates, and primary for the selected circle and for today's
// outline. The parts are in src/calendar.
//
// The state is React Stately's `useCalendarState`, which web's React Aria
// calendar is built on, over `@internationalized/date`, so the selection,
// the bounds and the locale's calendar, first day of the week and digits
// behave as they do on web.
//
// The page's container is 456dp tall, which this does not take: that height
// is a picker's, counting a headline and an action row the calendar itself
// does not draw. What is held instead is the grid, at six weeks, the most any
// month occupies, so the calendar keeps its height as the month moves and a
// shorter month leaves its last rows empty.
//
// `showMonthYearMenus` draws the page's docked header instead of one heading:
// the month's menu button between the chevrons that step it and the year's
// after them, each opening its list where the grid was, as web's does. The
// page draws the lists there, and a calendar inside a picker is already in
// a panel, so a menu over it would be a panel over a panel.
//
// Five things are this component's own, as on web.
//
// **The year menu has no chevrons of its own.** The page draws a pair either
// side of it that step a year; the year list reaches any year within a
// century of the one shown in one press, or any the bounds allow where they
// are closer.
//
// **The cell is a circle in a square.** The page gives the date a 48dp
// container and a 40dp state layer, which is a 40dp circle with 4dp of room
// around it. The circle is the pressable, centred in a 48dp column and a 48dp
// row, and its `hitSlop` reaches the 4dp past it on every side, so the whole
// square takes the press. The chevrons and the menu buttons reach a 48dp
// target the same way.
//
// **It narrows to its container.** The page's docked calendar is 360dp, and
// a compact window leaves 328dp between its margins, so the calendar is 360
// at most and the columns share whatever is left below that.
//
// **A date from the month either side is faded because it is disabled**, as
// React Aria disables those dates: the page's 38% either way. A date
// `isDateUnavailable` rules out is struck through at full contrast instead,
// since a reader can still land on it and has to read it.
//
// **Today reads as today whether or not it is selected.** The page gives it
// an outline and the primary label; selected gives it a filled circle and
// the on-primary label. A selected today takes the fill.
//
// **`visibleDuration` shows more than one month**, each in a grid of its own,
// side by side from the expanded window size up and one under another below
// it, as web's sit, since two side by side come to 720dp with the padding.
// The container widens to hold them side by side. Stacked, each month is
// named over its grid, since the heading names them all at once, and takes
// the height of its own weeks, so a short month leaves no gap before the
// next one's name; a calendar of one, and months side by side, keep six
// weeks of room so the calendar holds its height from month to month. Only
// its `months` is read, as web draws whole months alone, and with more than
// one the header is the plain one whatever `showMonthYearMenus` says, since
// the menus name the first month alone.
//
// Web's month changes at once. Here **the weeks slide in** from the side the
// new month comes from, Material Design's shared axis transition, and change
// at once under reduced motion.
//
// **Marked days** are the library's own, as on web: the page draws a date
// only as plain, today, selected or disabled. A product passes the kinds of
// mark it uses in `markerKinds`, each with its words and a shape, and the
// days that carry them in `markers`. The shape is what tells kinds apart,
// never the colour alone, which only supports it.
//
// - **Dashes** are a 14 × 3dp run of 3dp dashes with 2dp gaps, rounded at
//   their ends; a **dot** is a 4dp circle. Both are the component's own
//   sizes, web's. They sit 4dp above the foot of the date's 40dp circle,
//   centred, inside it, so they cover neither today's outline, the selected
//   fill, nor the focus ring, and the cell keeps its 48dp pitch. A day with
//   both draws them side by side, 2dp apart, in `markerKinds` order.
// - **At a large text size the date grows taller**, which web's does not:
//   the device's font scale grows the number and nothing else, where a
//   browser's zoom grows the circle with it. Once the number's line leaves
//   no room for a mark under it inside the 40dp circle, every date in the
//   grid takes that room, as a capsule rather than a circle, since its
//   column cannot widen, and its row grows with it, so a mark always sits
//   under the number rather than on it. At the default size nothing
//   changes, and the 48dp target stays the least a date takes.
// - On a plain date a mark takes its kind's tone: on surface variant, or
//   the caution role. A selected or disabled date draws it in its own text
//   colour instead, which keeps it 3:1 on the fill and fades it with the
//   number. A date `isDateUnavailable` rules out keeps the tone, as its
//   number keeps its contrast.
// - A date from the month either side carries no mark, since its own
//   month's grid draws it.
// - A marked day's name is the date's followed by each kind's words, joined
//   by the locale's list joiner, which is ", " where that joiner is white
//   space alone, as Thai's is, or where Hermes has no `Intl.ListFormat`:
//   "Wednesday, September 9, 2026, Was due, Session". Arabic's is " و".
//   The marks themselves are hidden from assistive technology.
// - `showMarkerLegend` lists each kind under the months, its mark then its
//   words, in body small. React Native has no list role, so each entry is
//   read as its words, after the grid; it takes no focus.
//
// Marks change nothing a reader can do: focus, selection and the keys are
// the same on a marked day as on any other.
//
// **The locale is the `I18nProvider`'s**, as web reads it from React Aria's,
// unless the `locale` prop names another, and the device's under neither. The
// words the calendar writes, its chevrons' names and its dates', are React
// Aria's in that locale.

type CalendarProps<T extends DateValue = DateValue> = Pick<
  StatelyCalendarProps<T>,
  | 'defaultFocusedValue'
  | 'defaultValue'
  | 'firstDayOfWeek'
  | 'focusedValue'
  | 'isDateUnavailable'
  | 'isDisabled'
  | 'isReadOnly'
  | 'maxValue'
  | 'minValue'
  | 'onChange'
  | 'onFocusChange'
  | 'value'
> & {
  /**
   * The calendar's name. The month shown, or the months, is added to it, as
   * React Aria adds it on web.
   */
  readonly 'aria-label'?: string
  /**
   * The BCP 47 locale the calendar is written in: its month and weekday
   * names, its digits, its first day of the week and its calendar system.
   * Defaults to the `I18nProvider`'s, or the device's outside one.
   */
  readonly locale?: string
  /**
   * The kinds of mark the calendar draws, keyed by the product's own id.
   * Their order is the legend's, and the order a marked day's words are
   * said in. Pass the same object from render to render, declared outside
   * the component or memoised: a new one rebuilds every day's marks, and
   * every date is drawn again.
   * @default {}
   */
  readonly markerKinds?: Readonly<Record<string, CalendarMarkerKind>>
  /**
   * The marked days. A day may carry several kinds, each drawn and named
   * once; a kind missing from `markerKinds` is skipped, with a warning in
   * development. Marks change nothing a reader can do: focus, selection and
   * the keys are the same on a marked day as on any other. Pass the same
   * array from render to render, memoised, as with `markerKinds`.
   * @default []
   */
  readonly markers?: readonly CalendarMarker[]
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * Draws the legend under the months: each kind's mark, then its `label`.
   * @default false
   */
  readonly showMarkerLegend?: boolean
  /**
   * Whether the header draws the month and the year as menu buttons, each
   * opening a list of them in the grid's place, as the docked date picker's
   * header does, rather than one heading between the chevrons. For a date
   * far from the one shown, such as a date of birth: the year list runs a
   * century either side of the year shown, or to `minValue` and `maxValue`
   * where they are closer.
   * @default false
   */
  readonly showMonthYearMenus?: boolean
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * How many months the calendar shows at once, and moves by: side by side
   * from the expanded window size up, one under another below it, each
   * named over its weeks. Only `months` is read.
   * @default { months: 1 }
   */
  readonly visibleDuration?: DateDuration
}

/**
 * A month calendar for picking a date. The value is an
 * `@internationalized/date` value, as on web: pass `value` with `onChange` to
 * control it, or `defaultValue` to let it keep its own.
 *
 * ```tsx
 * import { getLocalTimeZone, today } from '@internationalized/date'
 *
 * <Calendar aria-label="Label" defaultValue={today(getLocalTimeZone())} />
 * ```
 *
 * `minValue` and `maxValue` bound it, and `isDateUnavailable` rules
 * individual dates out. Name it with `aria-label`; the month shown is added
 * to the name.
 *
 * `style`, `ref` and `testID` land on the container.
 */
function Calendar<T extends DateValue = DateValue>({
  'aria-label': ariaLabel,
  locale,
  markerKinds,
  markers,
  ref,
  showMarkerLegend = false,
  showMonthYearMenus = false,
  style,
  testID,
  visibleDuration,
  ...props
}: CalendarProps<T>) {
  const writtenIn = useLocaleOf(locale)
  const months = Math.max(1, visibleDuration?.months ?? 1)
  const rootStyle = useRootStyle(months)
  const state = useCalendarState<T>({
    ...props,
    createCalendar,
    locale: writtenIn,
    visibleDuration: { months },
  })
  const month = visibleRangeOf(state, writtenIn, true)
  const marked = useMemo(
    () => markedDays(markerKinds, markers),
    [markerKinds, markers],
  )

  return (
    <View
      {...GROUP}
      aria-label={ariaLabel === undefined ? month : `${ariaLabel}, ${month}`}
      ref={ref}
      role="group"
      style={composeStyles<ViewStyle>(rootStyle, style)}
      testID={testID}
    >
      <MarkedDaysContext value={marked}>
        <CalendarFrame
          firstDayOfWeek={props.firstDayOfWeek}
          locale={writtenIn}
          months={months}
          showMonthYearMenus={showMonthYearMenus}
          state={state}
        />
      </MarkedDaysContext>
      {showMarkerLegend &&
      markerKinds !== undefined &&
      Object.keys(markerKinds).length > 0 ? (
        <MarkerLegend kinds={markerKinds} />
      ) : null}
    </View>
  )
}

export type {
  CalendarMarker,
  CalendarMarkerKind,
  CalendarMarkerShape,
  CalendarMarkerTone,
  CalendarProps,
}

export { Calendar }
