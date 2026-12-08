import type { DateValue } from '@internationalized/date'
import type { Meta, StoryObj } from '@storybook/react'

import {
  CalendarDate,
  getDayOfWeek,
  getLocalTimeZone,
  today,
} from '@internationalized/date'
import { StyleSheet, View } from 'react-native'

import type { CalendarMarker, CalendarMarkerKind } from '.'

import { Calendar } from '.'
import { atWidth, largeText, rightToLeft } from '../../theming/samples'

// Fixed months, so every story reads the same whenever it is opened. The
// calendar outlines today wherever it falls in view, so a fixed view holds
// still only once the month lies before today: September 2026, as web's
// stories show. The `Today` story is the one that asks for the real date,
// since what it shows is the outline today carries.
const SEPTEMBER = new CalendarDate(2026, 9, 15)
const MAX = new CalendarDate(2026, 9, 24)
const MIN = new CalendarDate(2026, 9, 8)

// Every story pins its locale, as Currency's do: without one the calendar is
// written in whatever locale the device or the browser is set to.
const LOCALE = 'en-US'

const styles = StyleSheet.create({
  // A compact window's content: 360dp less its two 16dp margins.
  compact: {
    width: 328,
  },
  locales: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
  },
})

// Two kinds of mark, told apart by shape, as web's stories mark them: the
// dashes a step that was due takes, in the caution tone, and the dot a
// session takes. The 9th carries both, the 15th is the date held, and the 1st
// of October's copy in the last week draws nothing, since October's own grid
// draws it.
const MARKER_KINDS: Readonly<Record<string, CalendarMarkerKind>> = {
  late: { label: 'Was due', shape: 'dashes', tone: 'caution' },
  session: { label: 'Session', shape: 'dot' },
}

// The same kinds in German's long compound words, which the legend wraps.
const LONG_MARKER_KINDS: Readonly<Record<string, CalendarMarkerKind>> = {
  late: {
    label: 'Überschrittener Fälligkeitstermin',
    shape: 'dashes',
    tone: 'caution',
  },
  session: { label: 'Wiederholungsveranstaltung', shape: 'dot' },
}

const MARKERS: readonly CalendarMarker[] = [
  { date: new CalendarDate(2026, 9, 3), kind: 'late' },
  { date: new CalendarDate(2026, 9, 9), kind: 'late' },
  { date: new CalendarDate(2026, 9, 9), kind: 'session' },
  { date: new CalendarDate(2026, 9, 15), kind: 'session' },
  { date: new CalendarDate(2026, 9, 22), kind: 'session' },
  { date: new CalendarDate(2026, 10, 1), kind: 'session' },
]

function isWeekend(date: DateValue) {
  const day = getDayOfWeek(date, LOCALE)
  return day === 0 || day === 6
}

const meta = {
  args: {
    'aria-label': 'Label',
    defaultValue: SEPTEMBER,
    locale: LOCALE,
  },
  component: Calendar,
  title: 'Components/Calendar',
} satisfies Meta<typeof Calendar>

type Story = StoryObj<typeof meta>

const Default: Story = {}

// Its own story because the outline today carries is the one state that
// cannot be pinned to a fixed month: it moves with the day the story is read
// on, which is the point of it.
const Today: Story = {
  args: {
    defaultFocusedValue: today(getLocalTimeZone()),
    defaultValue: undefined,
  },
}

// Bounds change what a date looks like rather than where it is. A date
// outside `minValue` and `maxValue` fades to 38% and takes no press; one
// `isDateUnavailable` rules out, weekends here, is struck through at full
// contrast instead, since a reader can still land on it and has to read it.
const Bounded: Story = {
  args: {
    isDateUnavailable: isWeekend,
    maxValue: MAX,
    minValue: MIN,
  },
}

// The docked date picker's header: the month and the year as menu buttons,
// each opening its list in the grid's place, for a date far from the one
// shown.
const MonthAndYearMenus: Story = {
  args: {
    showMonthYearMenus: true,
  },
}

// Two months at once, for a date that may fall in either: side by side in an
// expanded window, one under the other below it, and the header naming both.
const TwoMonths: Story = {
  args: {
    visibleDuration: { months: 2 },
  },
}

// In a compact window's 328dp, under the page's 360dp docked calendar. The
// columns share what is left, so the calendar fits rather than running past
// the window's edge.
const Compact: Story = {
  render: (args) => (
    <View style={styles.compact}>
      <Calendar {...args} />
    </View>
  ),
}

// The same month in three more locales: German starts its week on Monday,
// Japanese writes its weekdays in kanji, and Arabic as Egypt writes it starts
// on Saturday and draws Arabic-Indic digits.
const Locales: Story = {
  render: (args) => (
    <View style={styles.locales}>
      <Calendar {...args} locale="de-DE" />
      <Calendar {...args} locale="ja-JP" />
      <Calendar {...args} locale="ar-EG" />
    </View>
  ),
}

// Marked days with their legend. Each kind is drawn by its shape under the
// number, inside the date's circle, so today's outline, the selected fill and
// the focus ring all stay whole; a marked day's name adds the kind's words,
// "Wednesday, September 9, 2026, Was due, Session".
const Marked: Story = {
  args: {
    markerKinds: MARKER_KINDS,
    markers: MARKERS,
    showMarkerLegend: true,
  },
}

// The same marks at a phone's width.
const MarkedOnAPhone: Story = {
  ...Marked,
  decorators: [atWidth('phone')],
}

// The same marks at a tablet's width, where the calendar keeps the page's
// 360dp.
const MarkedOnATablet: Story = {
  ...Marked,
  decorators: [atWidth('tablet')],
}

// German's long compound words in the legend, at a phone's width: the
// entries wrap onto rows of their own and nothing leaves the calendar.
const MarkedLongWords: Story = {
  args: {
    ...Marked.args,
    locale: 'de-DE',
    markerKinds: LONG_MARKER_KINDS,
  },
  decorators: [atWidth('phone')],
}

// Marked days right to left, as Egypt writes Arabic: the grid turned over,
// the marks still centred under their numbers, and the legend running from
// the right.
const MarkedRightToLeft: Story = {
  args: { ...Marked.args, locale: 'ar-EG' },
  decorators: [rightToLeft],
}

// Twice the text at a phone's width: the legend's words grow and wrap, and
// the marks keep their size under the numbers.
const MarkedLargeText: Story = {
  ...Marked,
  decorators: [atWidth('phone'), largeText],
}

export {
  Bounded,
  Compact,
  Default,
  Locales,
  Marked,
  MarkedLargeText,
  MarkedLongWords,
  MarkedOnAPhone,
  MarkedOnATablet,
  MarkedRightToLeft,
  MonthAndYearMenus,
  Today,
  TwoMonths,
}

export default meta
