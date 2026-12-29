import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, Platform, StyleSheet } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { BarChart } from '.'
import { listSeparatorFor } from '../../i18n'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// BarChart: what a screen reader hears, what each bar, check, rule and word
// draws, the values it cannot draw, the turn from columns into rows that its
// measure makes, and the contrast of every mark and word in every scheme,
// read from what is drawn. Its layout in a real browser is in
// layout.browser.test.tsx.

type Channels = {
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

// A week of minutes read, the last day the current one.
const WEEK = [
  { label: 'Su', value: 0 },
  { label: 'Mo', value: 100 },
  { label: 'Tu', value: 125 },
  { label: 'We', value: 75 },
  { label: 'Th', value: 100 },
  { label: 'Fr', value: 50 },
  { isCurrent: true, label: 'Today', value: 72 },
]

const GOAL = { label: '100 min goal', metLabel: 'Goal met', value: 100 }

const HIDDEN = { includeHiddenElements: true } as const

const NO_ITEMS: readonly { label: string; value: number }[] = []

// Values the chart cannot draw, and one it can.
const BAD_VALUES = [
  { label: 'A', value: -5 },
  { label: 'B', value: Number.NaN },
  { label: 'C', value: Number.POSITIVE_INFINITY },
  { label: 'D', value: 50 },
]

const GOAL_BELOW_ZERO = { ...GOAL, value: -1 }

const GOAL_NOT_A_NUMBER = { ...GOAL, value: Number.NaN }

afterEach(() => {
  jest.restoreAllMocks()
})

function bars() {
  return screen.getAllByTestId('bar-chart-bar', HIDDEN)
}

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${colour}`)
  }
  const [, r = '0', g = '0', b = '0'] = hex
  return {
    b: Number.parseInt(b, 16),
    g: Number.parseInt(g, 16),
    r: Number.parseInt(r, 16),
  }
}

function checks() {
  return screen.queryAllByTestId('bar-chart-check', HIDDEN)
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(colour: unknown, ground: unknown) {
  const a = luminanceOf(colour)
  const b = luminanceOf(ground)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function dashes() {
  return screen.queryAllByTestId('bar-chart-dash', HIDDEN)
}

function items() {
  return screen.getAllByTestId('bar-chart-item')
}

// Lays the chart out `width` wide with every label and value `word` wide,
// as a device does once the chart is drawn.
async function layOut(width: number, word: number, count = WEEK.length) {
  await fireEvent(screen.getByTestId('bar-chart-stage', HIDDEN), 'layout', {
    nativeEvent: { layout: { height: 200, width, x: 0, y: 0 } },
  })
  for (const kind of ['labels', 'values']) {
    for (let index = 0; index < count; index += 1) {
      // oxlint-disable-next-line no-await-in-loop -- one layout after another
      await fireEvent(
        screen.getByTestId(`bar-chart-ruler-${kind}-${String(index)}`, HIDDEN),
        'layout',
        { nativeEvent: { layout: { height: 16, width: word, x: 0, y: 0 } } },
      )
    }
  }
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function look(node: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: unknown) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

function minutes(value: number) {
  return `${String(value)} min`
}

// The words an item draws, hidden behind the one element a screen reader
// reads.
function nth(list: readonly TestInstance[], index: number): TestInstance {
  const found = list.at(index)
  if (found === undefined) {
    throw new TypeError(`expected an element at ${String(index)}`)
  }
  return found
}

// Every text the chart draws, the copies the measure reads included.
function texts() {
  return screen.root?.queryAll((node) => node.type === 'Text') ?? []
}

function textsIn(item: TestInstance) {
  return item.queryAll(
    (node) =>
      typeof node.type === 'string' &&
      node.type === 'Text' &&
      typeof node.props.children === 'string',
  )
}

function Week(props: Partial<Parameters<typeof BarChart>[0]>) {
  return (
    <BarChart
      formatValue={minutes}
      goal={GOAL}
      items={WEEK}
      label="Minutes read, last 7 days"
      {...props}
    />
  )
}

describe('BarChart', () => {
  describe('what a screen reader hears', () => {
    it('names the items by the label and the goal, joined by the list comma', async () => {
      await render(<Week />)

      expect(screen.getByTestId('bar-chart-items').props['aria-label']).toBe(
        'Minutes read, last 7 days, 100 min goal',
      )
    })

    it('keeps the named container a view of its own on Android, in columns, in rows and empty', async () => {
      await render(<Week />)
      expect(screen.getByTestId('bar-chart-items').props.collapsable).toBe(
        false,
      )

      // A word wider than a column turns the chart into rows.
      await layOut(360, 46)
      expect(look(nth(bars(), 0)).height).toBe(16)
      expect(screen.getByTestId('bar-chart-items').props.collapsable).toBe(
        false,
      )

      await screen.rerender(<Week items={NO_ITEMS} />)
      expect(screen.getByTestId('bar-chart-items').props.collapsable).toBe(
        false,
      )
    })

    it('names them by the label alone without a goal', async () => {
      await render(<Week goal={undefined} />)

      expect(screen.getByTestId('bar-chart-items').props['aria-label']).toBe(
        'Minutes read, last 7 days',
      )
    })

    it('reads each item as one element: label, value, and the met words where it met the goal', async () => {
      await render(<Week />)

      expect(items().map((item): unknown => item.props['aria-label'])).toEqual([
        'Su, 0 min',
        'Mo, 100 min, Goal met',
        'Tu, 125 min, Goal met',
        'We, 75 min',
        'Th, 100 min, Goal met',
        'Fr, 50 min',
        'Today, 72 min',
      ])
      for (const item of items()) {
        expect(item.props.accessible).toBe(true)
        expect(item.props.accessibilityRole).toBe('text')
      }
    })

    it('reports the current item selected, and no other', async () => {
      await render(<Week />)

      expect(
        items().map((item): unknown => item.props.accessibilityState),
      ).toEqual([
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        { selected: true },
      ])
    })

    it('is a list on the web, its items list items, the current one aria-current', async () => {
      const os = Platform.OS
      Platform.OS = 'web'
      try {
        await render(<Week />)

        expect(screen.getByTestId('bar-chart-items').props.role).toBe('list')
        expect(items().map((item): unknown => item.props.role)).toEqual(
          WEEK.map(() => 'listitem'),
        )
        expect(
          items().map((item): unknown => item.props['aria-current']),
        ).toEqual([
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          'true',
        ])
      } finally {
        Platform.OS = os
      }
    })

    it('hides the drawn words and the legend, which the items already say', async () => {
      await render(<Week />)

      expect(screen.queryByText('100 min')).toBeNull()
      expect(screen.queryByText('Goal met')).toBeNull()
      expect(screen.queryByTestId('bar-chart-legend')).toBeNull()
      expect(screen.getByTestId('bar-chart-legend', HIDDEN)).toBeTruthy()
      expect(screen.getAllByText('100 min', HIDDEN).length).toBeGreaterThan(0)
    })

    it('writes the values in the locale’s digits when given no format', async () => {
      await render(
        <I18nProvider locale="ar-EG">
          <Week formatValue={undefined} />
        </I18nProvider>,
      )

      const comma = listSeparatorFor('ar-EG')
      expect(items().at(1)?.props['aria-label']).toBe(
        ['Mo', '١٠٠', 'Goal met'].join(comma),
      )
    })

    it('joins with a plain comma where Hermes has no Intl.ListFormat', async () => {
      const format = Object.getOwnPropertyDescriptor(Intl, 'ListFormat')
      Reflect.deleteProperty(Intl, 'ListFormat')
      try {
        await render(
          <I18nProvider locale="ja-JP">
            <Week />
          </I18nProvider>,
        )

        expect(items().at(1)?.props['aria-label']).toBe('Mo, 100 min, Goal met')
      } finally {
        if (format !== undefined) {
          Object.defineProperty(Intl, 'ListFormat', format)
        }
      }
    })
  })

  describe('what it draws', () => {
    it('draws each bar its share of the 120dp plot, a zero a 2dp stub', async () => {
      await render(<Week />)

      expect(bars().map((bar): unknown => look(bar).height)).toEqual([
        2, 96, 120, 72, 96, 48, 69,
      ])
    })

    it('draws a check over every bar that met the goal, and none elsewhere', async () => {
      await render(<Week />)

      expect(checks()).toHaveLength(3)
    })

    it('draws the goal rule across the plot at the goal’s height', async () => {
      await render(<Week />)

      // 140dp of plot, the goal 96dp up, the 2dp rule centred on it.
      expect(look(screen.getByTestId('bar-chart-goal', HIDDEN)).top).toBe(43)
    })

    it('draws no rule, no check and no legend without a goal', async () => {
      await render(<Week goal={undefined} />)

      expect(checks()).toEqual([])
      expect(dashes()).toEqual([])
      expect(screen.queryByTestId('bar-chart-legend', HIDDEN)).toBeNull()
    })

    it('scales to maxValue, a bar past it at full height', async () => {
      await render(<Week maxValue={100} />)

      expect(bars().map((bar): unknown => look(bar).height)).toEqual([
        2, 120, 120, 90, 120, 60, 86,
      ])
    })

    it('draws an empty series as the named items alone', async () => {
      await render(<Week items={NO_ITEMS} />)

      expect(screen.getByTestId('bar-chart-items').props['aria-label']).toBe(
        'Minutes read, last 7 days, 100 min goal',
      )
      expect(screen.queryAllByTestId('bar-chart-item')).toEqual([])
      expect(dashes()).toEqual([])
      expect(screen.queryByTestId('bar-chart-legend', HIDDEN)).toBeNull()
    })
  })

  describe('values it cannot draw', () => {
    it('draws and writes a value below zero, not a number or infinite as zero, with a warning', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(<Week items={BAD_VALUES} />)

      expect(items().map((item): unknown => item.props['aria-label'])).toEqual([
        'A, 0 min',
        'B, 0 min',
        'C, 0 min',
        'D, 50 min',
      ])
      expect(bars().map((bar): unknown => look(bar).height)).toEqual([
        2, 2, 2, 60,
      ])
      expect(warn).toHaveBeenCalledTimes(3)
    })

    it('draws a goal below zero as zero, which every item meets', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(<Week goal={GOAL_BELOW_ZERO} />)

      expect(checks()).toHaveLength(WEEK.length)
    })

    it('leaves out a goal that is not a number, with a warning', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(<Week goal={GOAL_NOT_A_NUMBER} />)

      expect(checks()).toEqual([])
      expect(screen.getByTestId('bar-chart-items').props['aria-label']).toBe(
        'Minutes read, last 7 days',
      )
      expect(warn).toHaveBeenCalledTimes(1)
    })

    it('ignores a maxValue not above zero, with a warning', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(<Week maxValue={0} />)

      expect(look(nth(bars(), 2)).height).toBe(120)
      expect(warn).toHaveBeenCalledTimes(1)
    })
  })

  describe('columns and rows', () => {
    it('draws columns while every word fits a column', async () => {
      await render(<Week />)
      await layOut(360, 40)

      expect(screen.getAllByTestId('bar-chart-check', HIDDEN)).toHaveLength(3)
      expect(look(nth(bars(), 1)).height).toBe(96)
    })

    it('turns into rows when one word is wider than a column', async () => {
      await render(<Week />)
      // (360 - 6 × 8) / 7 is about 44.6dp a column.
      await layOut(360, 46)

      // A row's bar lies along it, 16dp thick, its length its share.
      expect(look(nth(bars(), 0)).height).toBe(16)
      expect(items()).toHaveLength(WEEK.length)
      expect(items().at(1)?.props['aria-label']).toBe('Mo, 100 min, Goal met')
    })

    it('draws each row’s bar its share of the track, past a column’s 28dp', async () => {
      await render(<Week />)
      await layOut(360, 46)

      // The longest bar, 125, takes the whole room beside the check, far past
      // a column's 28dp; every other is its share of it, and a zero a stub.
      const lengths = bars().map((bar) => Number(look(bar).width))
      const longest = Math.max(...lengths)
      expect(longest).toBeGreaterThan(200)
      for (const [index, { value }] of WEEK.entries()) {
        expect(nth(bars(), index)).toBeTruthy()
        expect(lengths[index]).toBeCloseTo(
          value === 0 ? 2 : (longest * value) / 125,
          5,
        )
      }
      for (const bar of bars()) {
        expect(look(bar).maxWidth).toBe('100%')
      }
    })

    it('gives every row the widest label, capped at 40% of the chart', async () => {
      await render(<Week />)
      await layOut(300, 200)

      expect(look(nth(textsIn(nth(items(), 0)), 0)).width).toBe(120)
    })

    it('never truncates a word, in either form', async () => {
      await render(<Week />)
      for (const text of texts()) {
        expect(text.props.numberOfLines).toBeUndefined()
      }
      await layOut(360, 300)
      for (const text of texts()) {
        expect(text.props.numberOfLines).toBeUndefined()
      }
    })

    it('runs the rule down the rows at the goal’s place along the track', async () => {
      await render(<Week />)
      await layOut(400, 60)

      // A 400dp row: 60dp label, 60dp value, 12dp twice between, so a 256dp
      // track, of which 236dp is room for a bar past the check's 20.
      const goals = screen.getAllByTestId('bar-chart-goal', HIDDEN)
      const down = goals.filter((goal) => look(goal).start !== undefined)
      expect(down).toHaveLength(WEEK.length)
      expect(look(nth(down, 0)).start).toBeCloseTo(236 * (100 / 125) - 1)
    })
  })

  describe('right to left', () => {
    it('lays out by the direction: rows of views, placed from the start', async () => {
      await render(<Week />)

      const columns = screen.getByTestId('bar-chart-items')
      expect(look(columns).flexDirection).toBe('row')
      await layOut(360, 300)
      for (const goal of screen.getAllByTestId('bar-chart-goal', HIDDEN)) {
        expect(look(goal).left).toBeUndefined()
        expect(look(goal).right).toBeUndefined()
      }
    })

    it('keeps the items in their order, and the check unmirrored', async () => {
      await render(<Week />)

      expect(items().at(0)?.props['aria-label']).toBe('Su, 0 min')
      for (const check of checks()) {
        expect(look(check).transform).toBeUndefined()
      }
    })
  })

  describe('motion', () => {
    it('draws each bar at its height at once, reduced motion or not', async () => {
      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(true)
      await render(<Week />)
      const reduced = bars().map((bar): unknown => look(bar).height)

      jest
        .spyOn(AccessibilityInfo, 'isReduceMotionEnabled')
        .mockResolvedValue(false)
      await render(<Week />)

      expect(bars().map((bar): unknown => look(bar).height)).toEqual(reduced)
      expect(reduced).toEqual([2, 96, 120, 72, 96, 48, 69])
    })
  })

  describe('contrast, read from what is drawn', () => {
    it.each(SCHEMES)(
      'holds every mark to 3:1 and every word to 4.5:1 in %s',
      async (_, scheme, productTheme, theme) => {
        const { theme: resolved } = scopeFor(scheme, theme, productTheme)
        const grounds = [resolved.colors.paper, resolved.colors.kansoSurface]
        await render(
          <ThemeScope productTheme={productTheme} scheme={scheme} theme={theme}>
            <Week />
          </ThemeScope>,
        )

        // Count the marks before reading them, so a missing one fails.
        expect(bars()).toHaveLength(WEEK.length)
        expect(checks()).toHaveLength(3)
        expect(dashes().length).toBeGreaterThan(0)
        const legendChecks = screen.getAllByTestId(
          'bar-chart-legend-check',
          HIDDEN,
        )
        expect(legendChecks).toHaveLength(1)
        const words = items().flatMap((item) => textsIn(item))
        expect(words).toHaveLength(WEEK.length * 2)
        const legend = screen.getByTestId('bar-chart-legend', HIDDEN)
        const legendWords = textsIn(legend)
        expect(legendWords).toHaveLength(2)

        const marks = [
          ...bars().map((bar) => look(bar).backgroundColor),
          ...dashes().map((dash) => look(dash).backgroundColor),
          ...[...checks(), ...legendChecks].map(
            (check): unknown => check.props.color,
          ),
        ]
        for (const ground of grounds) {
          for (const mark of marks) {
            expect(contrastOf(mark, ground)).toBeGreaterThanOrEqual(3)
          }
          for (const word of [...words, ...legendWords]) {
            expect(contrastOf(look(word).color, ground)).toBeGreaterThanOrEqual(
              4.5,
            )
          }
        }
      },
    )
  })
})
