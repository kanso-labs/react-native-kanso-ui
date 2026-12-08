import type { DateValue } from '@internationalized/date'
import type { ReactElement } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  CalendarDate,
  getDayOfWeek,
  ZonedDateTime,
} from '@internationalized/date'
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { Dimensions, StyleSheet } from 'react-native'

import type { CalendarMarker, CalendarMarkerKind, CalendarProps } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Calendar } from '.'
import { listSeparatorFor } from '../../i18n'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// Calendar's marked days: the kinds' marks under the numbers, their words in
// the days' names, and the legend. The rest of the calendar is pinned in
// index.test.tsx; this file renders it inside a ThemeScope, so a mark's
// colour is read in every scheme.

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes.
const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
  KuiTheme,
])[] = [
  ['light', 'light', undefined, {}],
  ['dark', 'dark', undefined, {}],
  ['a product theme in light', 'light', PRODUCT, {}],
  ['a product theme in dark', 'dark', PRODUCT, {}],
  ...Object.entries(demoThemes).map(
    ([name, { theme }]) =>
      [`the ${name} demo scheme`, 'light', undefined, theme] as const,
  ),
]

const { theme: light } = scopeFor('light', {})

// September 2026, as the calendar's other tests show it. It opens on a
// Tuesday, so an English week starting on Sunday begins in August, and its
// last week runs into October.
const SEPTEMBER = new CalendarDate(2026, 9, 15)

// The day the clock reads, outside September so no date is outlined.
const NOW = new Date(2026, 9, 17, 12)

// Two kinds told apart by shape, as web's stories mark them.
const KINDS: Readonly<Record<string, CalendarMarkerKind>> = {
  late: { label: 'Was due', shape: 'dashes', tone: 'caution' },
  session: { label: 'Session', shape: 'dot' },
}

// The 3rd was due, the 9th carries both kinds, given in the other order and
// one of them twice, the 15th is the date held, and the 1st of October is in
// the grid's last week as a copy of October's own.
const MARKERS: readonly CalendarMarker[] = [
  { date: new CalendarDate(2026, 9, 3), kind: 'late' },
  { date: new CalendarDate(2026, 9, 9), kind: 'session' },
  { date: new CalendarDate(2026, 9, 9), kind: 'late' },
  { date: new CalendarDate(2026, 9, 9), kind: 'session' },
  { date: new CalendarDate(2026, 9, 15), kind: 'session' },
  { date: new CalendarDate(2026, 9, 26), kind: 'late' },
  { date: new CalendarDate(2026, 9, 28), kind: 'session' },
  { date: new CalendarDate(2026, 10, 1), kind: 'session' },
]

const NO_THEME: KuiTheme = {}

// The calendar, which is the element rendered inside the scope.
function calendarOf() {
  const calendar = screen.root
    ?.queryAll(
      (node) => node.props.role === 'group' && typeof node.type === 'string',
    )
    .at(0)
  if (calendar === undefined) {
    throw new TypeError('expected the calendar')
  }
  return calendar
}

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/iu.exec(
    colour,
  )
  if (hex !== null) {
    const [, r = '0', g = '0', b = '0', a = 'ff'] = hex
    return {
      a: Number.parseInt(a, 16) / 255,
      b: Number.parseInt(b, 16),
      g: Number.parseInt(g, 16),
      r: Number.parseInt(r, 16),
    }
  }
  const functional =
    /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/u.exec(
      colour,
    )
  if (functional !== null) {
    const [, r = '0', g = '0', b = '0', a = '1'] = functional
    return { a: Number(a), b: Number(b), g: Number(g), r: Number(r) }
  }
  throw new Error(`expected an rgba() or #rrggbb colour, got ${colour}`)
}

// The colour a mark is drawn in: a dot's fill, or its dashes'.
function colourOfMark(mark: TestInstance): unknown {
  const own = look(mark).backgroundColor
  if (own !== undefined) {
    return own
  }
  const dash = mark.children.at(0)
  if (dash === undefined || typeof dash === 'string') {
    throw new TypeError('expected a dash')
  }
  return look(dash).backgroundColor
}

/** A colour laid over an opaque ground at its own alpha, as seen. */
function composite(colour: unknown, ground: unknown): string {
  const top = channelsOf(colour)
  const under = channelsOf(ground)
  const mix = (one: number, two: number) =>
    Math.round(one * top.a + two * (1 - top.a))
      .toString(16)
      .padStart(2, '0')

  return `#${mix(top.r, under.r)}${mix(top.g, under.g)}${mix(top.b, under.b)}`
}

/** WCAG's contrast ratio, the colour laid over the ground first. */
function contrastOf(colour: unknown, ground: unknown) {
  const opaque = composite(ground, '#ffffff')
  const a = luminanceOf(composite(colour, opaque))
  const b = luminanceOf(opaque)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function dateStartingWith(name: string): TestInstance {
  const found = screen
    .getAllByRole('button')
    .filter((button) => nameOf(button).startsWith(name))
  const date = found.at(0)
  if (found.length !== 1 || date === undefined) {
    throw new Error(`expected one date named ${name}…, found ${found.length}`)
  }
  return date
}

async function drawn(
  props: Partial<CalendarProps> = {},
  {
    locale = 'en-US',
    product,
    scheme = 'light',
    theme = NO_THEME,
  }: {
    locale?: string
    product?: ProductTheme
    scheme?: Scheme
    theme?: KuiTheme
  } = {},
): Promise<void> {
  const element: ReactElement = (
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      <Calendar
        aria-label="Label"
        defaultValue={SEPTEMBER}
        locale={locale}
        markerKinds={KINDS}
        markers={MARKERS}
        {...props}
      />
    </ThemeScope>
  )
  await render(element)
}

function isWeekend(date: DateValue) {
  const day = getDayOfWeek(date, 'en-US')
  return day === 0 || day === 6
}

// A legend entry's mark, inside the hidden view at the entry's start.
function legendMarkOf(entry: TestNode | undefined): TestInstance {
  if (entry === undefined || typeof entry === 'string') {
    throw new TypeError('expected an entry')
  }
  const hidden = entry.children.at(0)
  if (hidden === undefined || typeof hidden === 'string') {
    throw new TypeError('expected a mark')
  }
  expect(hidden.props['aria-hidden']).toBe(true)
  const mark = hidden.children.at(0)
  if (mark === undefined || typeof mark === 'string') {
    throw new TypeError('expected a mark')
  }
  return mark
}

// The legend's view: the one holding each kind's words.
function legendOf() {
  const word = screen.getByText('Was due')
  let node: null | TestInstance = word
  while (node !== null && look(node).flexWrap !== 'wrap') {
    node = node.parent
  }
  if (node === null) {
    throw new TypeError('expected the legend')
  }
  return node
}

// One sRGB channel, from 0 to 255, as linear light.
function linearOf(channel: number) {
  const c = channel / 255
  return c <= 0.039_28 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: string) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

// The marks a date draws, each kind's in order, or none.
function marksOf(date: TestInstance): readonly TestInstance[] {
  const row = date
    .queryAll(
      (node) =>
        typeof node.type === 'string' &&
        node.props['aria-hidden'] === true &&
        look(node).position === 'absolute' &&
        look(node).bottom !== undefined,
    )
    .at(0)
  return row === undefined
    ? []
    : row.children.filter(
        (mark): mark is TestInstance => typeof mark !== 'string',
      )
}

// The row a date's marks sit in.
function marksRowOf(date: TestInstance): TestInstance {
  const mark = marksOf(date).at(0)
  if (mark?.parent == null) {
    throw new TypeError('expected marks')
  }
  return mark.parent
}

function nameOf(element: TestInstance) {
  const name: unknown = element.props.accessibilityLabel
  return typeof name === 'string' ? name : ''
}

const WINDOW = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// The device's text size, as the platform reports it. Jest's own window sets
// it at twice the default, so the calendar is drawn at the default unless a
// test asks for another.
function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...WINDOW.screen, fontScale },
    window: { ...WINDOW.window, fontScale },
  })
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW })
  atFontScale(1)
})

afterEach(() => {
  Dimensions.set(WINDOW)
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Calendar’s marked days', () => {
  describe('names', () => {
    it('adds each kind’s words to a marked day’s name, in markerKinds order, each once', async () => {
      await drawn()

      expect(
        screen.getByRole('button', {
          name: 'Wednesday, September 9, 2026, Was due, Session',
        }),
      ).toBeEnabled()
      expect(
        screen.getByRole('button', {
          name: 'Thursday, September 3, 2026, Was due',
        }),
      ).toBeEnabled()
    })

    it('keeps the date’s own words where they were, the selection among them', async () => {
      await drawn()

      expect(
        screen.getByRole('button', {
          name: 'Tuesday, September 15, 2026 selected, Session',
        }),
      ).toBeEnabled()
    })

    it('leaves an unmarked day’s name as it was', async () => {
      await drawn()

      expect(
        screen.getByRole('button', { name: 'Wednesday, September 16, 2026' }),
      ).toBeEnabled()
    })

    it('joins the words with the locale’s list joiner, Arabic’s “ و”', async () => {
      await drawn({}, { locale: 'ar-EG' })
      const comma = listSeparatorFor('ar-EG')
      expect(comma).toBe(' و')

      const ninth = screen
        .getAllByRole('button')
        .find((button) =>
          nameOf(button).endsWith(`${comma}Was due${comma}Session`),
        )

      expect(ninth).toBeDefined()
    })

    it('joins them with a plain comma where Hermes has no Intl.ListFormat', async () => {
      const { ListFormat } = Intl
      // Hermes's Intl, which has no ListFormat.
      Reflect.deleteProperty(Intl, 'ListFormat')
      try {
        await drawn({}, { locale: 'fa-IR' })

        const ninth = screen
          .getAllByRole('button')
          .find((button) => nameOf(button).endsWith(', Was due, Session'))

        expect(ninth).toBeDefined()
      } finally {
        Object.defineProperty(Intl, 'ListFormat', {
          configurable: true,
          value: ListFormat,
          writable: true,
        })
      }
    })

    it('joins them with a comma where the locale’s joiner is white space alone, as Thai’s is', async () => {
      expect(listSeparatorFor('th-TH').trim()).toBe('')
      await drawn({}, { locale: 'th-TH' })

      const ninth = screen
        .getAllByRole('button')
        .find((button) => nameOf(button).endsWith(', Was due, Session'))

      expect(ninth).toBeDefined()
    })

    it('marks a ZonedDateTime’s date in its own time zone, not the calendar’s', async () => {
      // 08:30 on the 11th in Tokyo, which is still 23:30 on the 10th in
      // UTC, the calendar's zone, and marks the 11th, the day it falls on in
      // Tokyo.
      await drawn({
        markers: [
          {
            date: new ZonedDateTime(
              2026,
              9,
              11,
              'Asia/Tokyo',
              9 * 3_600_000,
              8,
              30,
            ),
            kind: 'late',
          },
        ],
      })

      expect(marksOf(dateStartingWith('Friday, September 11'))).toHaveLength(1)
      expect(marksOf(dateStartingWith('Thursday, September 10'))).toHaveLength(
        0,
      )
    })

    it('names no kind on a copy of a neighbouring month’s date', async () => {
      await drawn()

      expect(
        screen.getByRole('button', { name: 'Thursday, October 1, 2026' }),
      ).toBeDisabled()
    })

    it('skips a kind missing from markerKinds, with a warning in development', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await drawn({
        markers: [{ date: new CalendarDate(2026, 9, 10), kind: 'unknown' }],
      })

      expect(
        screen.getByRole('button', { name: 'Thursday, September 10, 2026' }),
      ).toBeEnabled()
      expect(marksOf(dateStartingWith('Thursday, September 10'))).toHaveLength(
        0,
      )
      expect(warn).toHaveBeenCalledWith(
        'Calendar: the marker kind "unknown" is not in markerKinds, so its day is drawn without it.',
      )
    })

    it('warns once for a missing kind, however often the calendar draws', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const markers = [{ date: new CalendarDate(2026, 9, 10), kind: 'unheard' }]
      await drawn({ markers })
      await drawn({ markers })

      expect(
        warn.mock.calls.filter(([message]) =>
          String(message).includes('"unheard"'),
        ),
      ).toHaveLength(1)
    })

    it('warns, in development, where two kinds share a shape, and draws both', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const error = jest.spyOn(console, 'error')
      await drawn({
        markerKinds: {
          first: { label: 'Label', shape: 'dot' },
          second: { label: 'Label', shape: 'dot', tone: 'caution' },
        },
        markers: [
          { date: new CalendarDate(2026, 9, 10), kind: 'first' },
          { date: new CalendarDate(2026, 9, 10), kind: 'second' },
        ],
      })

      expect(warn).toHaveBeenCalledWith(
        'Calendar: the marker kinds "first" and "second" share the shape "dot", and a shape is what tells kinds apart.',
      )
      // Each mark is keyed by its kind's key, so two kinds alike in shape and
      // words are both drawn, with no duplicate key.
      expect(marksOf(dateStartingWith('Thursday, September 10'))).toHaveLength(
        2,
      )
      expect(
        error.mock.calls.filter(([message]) => String(message).includes('key')),
      ).toHaveLength(0)
    })

    it('hides the marks from assistive technology', async () => {
      await drawn()

      expect(
        marksRowOf(dateStartingWith('Wednesday, September 9')).props,
      ).toMatchObject({
        accessibilityElementsHidden: true,
        'aria-hidden': true,
        importantForAccessibility: 'no-hide-descendants',
      })
    })
  })

  describe('what is drawn', () => {
    it('draws a day’s kinds side by side, in markerKinds order, by shape', async () => {
      await drawn()
      const marks = marksOf(dateStartingWith('Wednesday, September 9'))
      const dashes = marks.at(0)
      const dot = marks.at(1)
      if (dashes === undefined || dot === undefined) {
        throw new Error('expected two marks')
      }

      expect(look(dashes)).toMatchObject({
        borderRadius: 2,
        flexDirection: 'row',
        gap: light.spacing.xxs,
        height: 3,
        overflow: 'hidden',
        width: 14,
      })
      expect(dashes.children).toHaveLength(3)
      for (const dash of dashes.children) {
        if (typeof dash === 'string') {
          throw new TypeError('expected a dash')
        }
        expect(look(dash)).toMatchObject({ height: 3, width: 3 })
      }
      expect(look(dot)).toMatchObject({
        borderRadius: light.radii.circle,
        height: 4,
        width: 4,
      })
    })

    it('sits the marks inside the date’s circle, 4dp above its foot, centred, 2dp apart, taking no touch', async () => {
      await drawn()
      const date = dateStartingWith('Wednesday, September 9')

      expect(look(marksRowOf(date))).toMatchObject({
        alignItems: 'center',
        bottom: light.spacing.xs,
        end: 0,
        flexDirection: 'row',
        gap: light.spacing.xxs,
        justifyContent: 'center',
        pointerEvents: 'none',
        position: 'absolute',
        start: 0,
      })
      expect(look(marksRowOf(date)).left).toBeUndefined()
      expect(look(date)).toMatchObject({
        height: light.sizing.controlSm,
        width: light.sizing.controlSm,
      })
    })

    it('draws no mark on a copy of a neighbouring month’s date', async () => {
      await drawn()

      expect(marksOf(dateStartingWith('Thursday, October 1'))).toHaveLength(0)
    })

    it('draws each kind in its tone on a plain date', async () => {
      await drawn()
      const [dashes, dot] = marksOf(dateStartingWith('Wednesday, September 9'))

      expect(colourOfMark(dashes)).toBe(light.colors.caution)
      expect(colourOfMark(dot)).toBe(light.colors.onSurfaceVariant)
    })

    it('draws the selected date’s mark in its own on-primary, whatever the tone', async () => {
      await drawn({
        markers: [{ date: SEPTEMBER, kind: 'late' }],
      })
      const [mark] = marksOf(dateStartingWith('Tuesday, September 15'))

      expect(colourOfMark(mark)).toBe(light.colors.onPrimary)
    })

    it('fades a disabled date’s mark with its number', async () => {
      await drawn({ minValue: new CalendarDate(2026, 9, 5) })
      const [mark] = marksOf(dateStartingWith('Thursday, September 3'))

      expect(colourOfMark(mark)).toBe(
        withOpacity(
          light.colors.onSurface,
          light.stateLayerOpacity.disabledContent,
        ),
      )
    })

    it('keeps the tone on a date isDateUnavailable rules out, as its number keeps its contrast', async () => {
      await drawn({ isDateUnavailable: isWeekend })
      const [mark] = marksOf(dateStartingWith('Saturday, September 26'))

      expect(colourOfMark(mark)).toBe(light.colors.caution)
    })
  })

  describe('what a reader can do', () => {
    it('picks a marked day as any other', async () => {
      const onChange = jest.fn()
      await drawn({ onChange })

      await fireEvent.press(dateStartingWith('Wednesday, September 9'))

      expect(onChange).toHaveBeenCalledWith(new CalendarDate(2026, 9, 9))
      expect(
        screen.getByRole('button', {
          name: 'Wednesday, September 9, 2026 selected, Was due, Session',
        }),
      ).toBeEnabled()
    })

    it('rules a marked day out as any other', async () => {
      await drawn({ isDateUnavailable: isWeekend })

      expect(dateStartingWith('Saturday, September 26')).toBeDisabled()
    })
  })

  describe('the legend', () => {
    it('draws nothing without showMarkerLegend', async () => {
      await drawn()

      expect(screen.queryByText('Was due')).toBeNull()
      expect(screen.queryByText('Session')).toBeNull()
    })

    it('lists each kind after the grid, in markerKinds order, read as its words and taking no focus', async () => {
      await drawn({ showMarkerLegend: true })
      const legend = legendOf()
      const words = legend.queryAll(
        (node) => typeof node.type === 'string' && node.type === 'Text',
      )

      expect(words.map((word): unknown => word.props.children)).toEqual([
        'Was due',
        'Session',
      ])
      expect(legend.parent).toBe(calendarOf())
      expect(calendarOf().children.at(-1)).toBe(legend)
      expect(
        legend.queryAll(
          (node) =>
            node.props.role !== undefined ||
            node.props.accessible === true ||
            node.props.focusable === true,
        ),
      ).toHaveLength(0)
    })

    it('draws each entry’s mark at its size and tone, hidden, then its words', async () => {
      await drawn({ showMarkerLegend: true })
      const legend = legendOf()
      const first = legendMarkOf(legend.children.at(0))
      const second = legendMarkOf(legend.children.at(1))

      expect(look(first)).toMatchObject({ height: 3, width: 14 })
      expect(colourOfMark(first)).toBe(light.colors.caution)
      expect(look(second)).toMatchObject({ height: 4, width: 4 })
      expect(colourOfMark(second)).toBe(light.colors.onSurfaceVariant)
    })

    it('sets its words in body small, on surface variant, wrapping and centred, 16dp between entries', async () => {
      await drawn({ showMarkerLegend: true })
      const word = screen.getByText('Was due')

      expect(look(word)).toMatchObject({
        color: light.colors.onSurfaceVariant,
        flexShrink: 1,
        fontSize: light.typography.bodySmallSize,
      })
      expect(word.props.numberOfLines).toBeUndefined()
      expect(look(legendOf())).toMatchObject({
        columnGap: light.spacing.lg,
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        rowGap: light.spacing.xs,
      })
    })

    it('grows its words with a large text size, and the marks keep theirs', async () => {
      await drawn({ showMarkerLegend: true }, { theme: LARGE_TEXT })
      const { theme } = scopeFor('light', LARGE_TEXT)
      const [dashes] = marksOf(dateStartingWith('Wednesday, September 9'))

      expect(look(screen.getByText('Was due')).fontSize).toBe(
        theme.typography.bodySmallSize,
      )
      expect(theme.typography.bodySmallSize).toBeGreaterThan(
        light.typography.bodySmallSize,
      )
      expect(look(dashes)).toMatchObject({
        height: 3,
        width: 14,
      })
    })

    it('keeps a date 40dp at the default text size, room enough for the number and a mark', async () => {
      await drawn()
      const date = look(dateStartingWith('Wednesday, September 9'))

      expect(date.height).toBe(light.sizing.controlSm)
      expect(light.typography.bodyLargeLineHeight + 2 * (4 + 4)).toBe(
        light.sizing.controlSm,
      )
    })

    it('grows every date taller with a large text size, so its marks stay under the number', async () => {
      await drawn({}, { theme: LARGE_TEXT })
      const { theme } = scopeFor('light', LARGE_TEXT)
      const line = theme.typography.bodyLargeLineHeight
      const marked = look(dateStartingWith('Wednesday, September 9'))
      const plain = look(dateStartingWith('Thursday, September 10'))
      // The number is centred in the date, and the marks sit 4dp above its
      // foot, the dot 4dp tall: the number's line ends where they start.
      const height = Number(marked.height)

      expect(height).toBe(line + 2 * (4 + 4))
      expect(height).toBeGreaterThan(light.sizing.controlSm)
      expect((height + line) / 2).toBeLessThanOrEqual(height - 4 - 4)
      expect(plain.height).toBe(height)
      expect(marked.width).toBe(light.sizing.controlSm)
    })

    it('grows the dates and their rows with the device’s font scale too', async () => {
      atFontScale(2)
      await drawn()
      const line = light.typography.bodyLargeLineHeight * 2
      const date = dateStartingWith('Wednesday, September 9')

      expect(look(date).height).toBe(line + 2 * (4 + 4))
      expect(look(date.parent?.parent ?? date).height).toBe(
        line + 2 * (4 + 4) + 8,
      )
    })
  })
})

describe.each(SCHEMES)(
  'Calendar’s marks in %s',
  (_name, scheme, product, theme) => {
    it('holds each tone’s mark at 3:1 on the container, the mark on the fill at 3:1, and the legend at 4.5:1', async () => {
      await drawn({ showMarkerLegend: true }, { product, scheme, theme })
      const container = look(calendarOf()).backgroundColor
      const [dashes, dot] = marksOf(dateStartingWith('Wednesday, September 9'))
      const held = dateStartingWith('Tuesday, September 15')
      const [onFill] = marksOf(held)

      // Counted first, so no ratio is read from a list with nothing in it.
      expect(marksOf(dateStartingWith('Wednesday, September 9'))).toHaveLength(
        2,
      )
      expect(marksOf(held)).toHaveLength(1)
      expect(container).toBeDefined()
      expect(
        contrastOf(colourOfMark(dashes), container),
      ).toBeGreaterThanOrEqual(3)
      expect(contrastOf(colourOfMark(dot), container)).toBeGreaterThanOrEqual(3)
      expect(
        contrastOf(colourOfMark(onFill), look(held).backgroundColor),
      ).toBeGreaterThanOrEqual(3)
      expect(
        contrastOf(look(screen.getByText('Was due')).color, container),
      ).toBeGreaterThanOrEqual(4.5)
    })
  },
)
