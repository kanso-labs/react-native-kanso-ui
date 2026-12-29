import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { createRef } from 'react'
import { Dimensions, Platform, Pressable, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { TimelineProps } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Timeline } from '.'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { resolveTheme } from '../../theme/resolve'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// The resolver, watched, so a test can say how often the theme is resolved.
jest.mock('../../theme/resolve', () => {
  const actual = jest.requireActual<typeof import('../../theme/resolve')>(
    '../../theme/resolve',
  )
  return { ...actual, resolveTheme: jest.fn(actual.resolveTheme) }
})

// What the next timeline the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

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

// A press with no point on the page, on a row that measures nothing, so the
// ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

const { theme: light } = scopeFor('light', {})

// The window as Jest sets it, with a font scale of 2, twice the default.
const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// The device's text size, as the platform reports it.
function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale },
    window: { ...INITIAL.window, fontScale },
  })
}

// An action a row holds, standing in for an IconButton.
const ACTION = <Pressable aria-label="Label" role="button" testID="action" />

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

// No overrides: the scheme's own values.
const NO_THEME: KuiTheme = {}

// A day fixed in local time.
const at = (hours: number, minutes = 0) => new Date(2026, 0, 5, hours, minutes)
const NOW = at(14, 15)

// How en-US writes a time on the timeline by default.
const written = (
  time: Date,
  locale = 'en-US',
  options: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' },
) => new Intl.DateTimeFormat(locale, options).format(time)

// Two done rows before now, a late one before now, one under way at now, and
// one still to come.
const DAY = [
  <Timeline.Item
    key="first"
    state="done"
    supporting="First line"
    time={at(8, 4)}
  >
    First item
  </Timeline.Item>,
  <Timeline.Item
    key="second"
    shape="pill"
    state="done"
    supporting="Second line"
    time={at(9, 10)}
  >
    Second item
  </Timeline.Item>,
  <Timeline.Item
    key="third"
    shape="diamond"
    state="late"
    supporting="Third line"
    time={at(11, 20)}
  >
    Third item
  </Timeline.Item>,
  <Timeline.Item
    key="fourth"
    shape="pill"
    state="now"
    supporting="Fourth line"
    time={at(14, 15)}
  >
    Fourth item
  </Timeline.Item>,
  <Timeline.Item
    key="fifth"
    shape="square"
    supporting="Fifth line"
    time={at(15, 0)}
  >
    Fifth item
  </Timeline.Item>,
]

// How Intl.DateTimeFormat writes a time, kept to put back after a test that
// writes every time another way.
const FORMAT = Object.getOwnPropertyDescriptor(
  Intl.DateTimeFormat.prototype,
  'format',
) ?? { configurable: true }

// What a ref to a view receives under React Native's Jest preset: its mock
// of View, which has neither offsetWidth nor getBoundingClientRect, so a
// timeline reads no width from it unless a test gives it one.
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the preset's View is a class
const STAND_IN = (View as unknown as { prototype: object }).prototype

async function advance(milliseconds = 1000) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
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

// How wide the time column is, around a row's time and around the
// pill.
function columns() {
  const row = screen.getByText(written(at(15, 0))).parent
  const pill = pillTime().parent?.parent
  return [row, pill].map((column) =>
    column === null || column === undefined ? undefined : look(column).width,
  )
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

// The fold's trigger.
function disclosure() {
  return screen.getByRole('button')
}

async function drawn(
  props: Partial<TimelineProps> = {},
  {
    locale = 'en-US',
    product,
    scheme = 'light',
    theme = NO_THEME,
  }: {
    readonly locale?: string
    readonly product?: ProductTheme
    readonly scheme?: Scheme
    readonly theme?: KuiTheme
  } = {},
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      <I18nProvider locale={locale}>
        <Timeline now={NOW} testID="timeline" {...props}>
          {props.children ?? DAY}
        </Timeline>
      </I18nProvider>
    </ThemeScope>,
  )
  await advance()
}

// Whether the fold's trigger says it is open.
function expanded() {
  const { accessibilityState, 'aria-expanded': ariaExpanded } = disclosure()
    .props as {
    accessibilityState?: { expanded?: boolean }
    'aria-expanded'?: boolean
  }
  return ariaExpanded ?? accessibilityState?.expanded
}

function hosts(under?: TestInstance): TestInstance[] {
  const found: TestInstance[] = []
  const walk = (node: string | TestNode) => {
    if (typeof node === 'string') {
      return
    }
    found.push(node)
    for (const each of node.children) {
      walk(each)
    }
  }
  const root = under ?? screen.root
  if (root !== null) {
    walk(root)
  }
  return found
}

// Whether a node sits in content that is laid out no longer.
function isClosed(node: TestInstance) {
  for (let up: null | TestInstance = node; up !== null; up = up.parent) {
    if (look(up).display === 'none') {
      return true
    }
  }
  return false
}

// Whether a node is hidden from a screen reader, by itself or a view around
// it.
function isHidden(node: TestInstance) {
  for (let up: null | TestInstance = node; up !== null; up = up.parent) {
    if (
      up.props['aria-hidden'] === true ||
      up.props.importantForAccessibility === 'no-hide-descendants'
    ) {
      return true
    }
  }
  return false
}

// The timeline laid out `width` wide.
async function laidOut(width: number) {
  await fireEvent(screen.getByTestId('timeline'), 'layout', {
    nativeEvent: { layout: { height: 400, width, x: 0, y: 0 } },
  })
}

// The state layer a pressable draws: the first host under it with a
// background and an opacity of its own.
function layerOf(pressable: TestInstance): TextStyle & ViewStyle {
  const layer = hosts(pressable)
    .map((node) => look(node))
    .find(
      (style) =>
        style.backgroundColor !== undefined && style.opacity !== undefined,
    )
  if (layer === undefined) {
    throw new Error('expected a state layer')
  }
  return layer
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: string) {
  const { b, g, r } = channelsOf(colour)
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((value) => {
    const channel = value / 255

    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

// Every view `width` wide as it is read before the first frame is drawn, as
// a device's views are, the timeline's being the one that reads it: laid out
// that wide, as `offsetWidth` gives it, rounded, and drawn that wide, as
// `getBoundingClientRect()` gives it. `box` is the drawn width with the
// transforms around it applied, where those leave it narrower than its layout.
function measuresAs(width: number, box = width) {
  Object.defineProperty(STAND_IN, 'offsetWidth', {
    configurable: true,
    get: () => Math.round(width),
  })
  Object.defineProperty(STAND_IN, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ height: 400, width: box, x: 0, y: 0 }),
  })
}

// What a node is named, on whichever prop its host carries it.
function nameOf(node: TestInstance): string | undefined {
  const { accessibilityLabel, 'aria-label': ariaLabel } = node.props as {
    accessibilityLabel?: string
    'aria-label'?: string
  }
  return ariaLabel ?? accessibilityLabel
}

// The now mark: the element a screen reader reads as now.
function nowMark() {
  const mark = hosts().find(
    (node) =>
      node.props.accessible === true &&
      typeof node.props['aria-label'] === 'string' &&
      node.props.role !== 'button',
  )
  if (mark === undefined) {
    throw new Error('expected the now mark')
  }
  return mark
}

// The time drawn in the now mark's pill.
function pillTime() {
  return within(nowMark()).getByText(written(NOW), {
    includeHiddenElements: true,
  })
}

// What a screen reader meets, in order: each element it stops at, read as
// its label or the text it holds that is not hidden. A closed fold's rows
// are not laid out, so they are not met.
function readingOrder() {
  return hosts()
    .filter(
      (node) =>
        (node.props.accessible === true || node.props.role === 'button') &&
        !isHidden(node) &&
        !isClosed(node),
    )
    .map((node) => nameOf(node) ?? textOf(node))
}

// The row a text is in: the row's own view, which draws the hairline.
function rowOf(text: string) {
  const row = screen.getByText(text, { includeHiddenElements: true }).parent
    ?.parent?.parent
  if (row == null) {
    throw new Error(`expected the row of ${text}`)
  }
  return row
}

// A timeline at twice the text size, laid out 360dp wide, where it stacks.
async function stacked() {
  atFontScale(2)
  await drawn({ defaultEarlierExpanded: true })
  await laidOut(360)
}

// The text a node holds that a screen reader reads, joined by spaces.
function textOf(node: TestInstance): string {
  const parts: string[] = []
  const walk = (each: string | TestNode, hidden: boolean) => {
    if (typeof each === 'string') {
      if (!hidden) {
        parts.push(each)
      }
      return
    }
    const hides =
      hidden ||
      each.props['aria-hidden'] === true ||
      each.props.importantForAccessibility === 'no-hide-descendants'
    for (const child of each.children) {
      walk(child, hides)
    }
  }
  walk(node, false)
  return parts.join(' ')
}

// Every time written as `text`, as a platform's formatter might write it.
// afterEach puts the formatter back.
function writesAs(text: string) {
  Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', {
    configurable: true,
    get: () => () => text,
  })
}

beforeEach(() => {
  // The default text size, which the time column's 72dp is drawn for.
  atFontScale(1)
  jest.useFakeTimers()
  mockReducedMotion = false
})

afterEach(() => {
  Reflect.deleteProperty(STAND_IN, 'getBoundingClientRect')
  Reflect.deleteProperty(STAND_IN, 'offsetWidth')
  Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', FORMAT)
  Dimensions.set(INITIAL)
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Timeline', () => {
  describe('where the rows go', () => {
    it('places the now mark between the rows by time, and folds the done ones', async () => {
      await drawn()

      expect(readingOrder()).toEqual([
        'Earlier, 2 done',
        `${written(at(11, 20))} Third item Third line`,
        `Now, ${written(NOW)}`,
        `${written(at(14, 15))} Fourth item Fourth line`,
        `${written(at(15, 0))} Fifth item Fifth line`,
      ])
    })

    it('shows the done rows before now once the fold is opened', async () => {
      await drawn()
      await fireEvent.press(disclosure())
      await advance()

      expect(readingOrder()).toEqual([
        'Earlier, 2 done',
        `${written(at(8, 4))} First item First line`,
        `${written(at(9, 10))} Second item Second line`,
        `${written(at(11, 20))} Third item Third line`,
        `Now, ${written(NOW)}`,
        `${written(at(14, 15))} Fourth item Fourth line`,
        `${written(at(15, 0))} Fifth item Fifth line`,
      ])
    })

    it('draws no disclosure with nothing done before now', async () => {
      await drawn({ children: DAY.slice(2) })

      expect(screen.queryByRole('button')).toBeNull()
      expect(readingOrder()[0]).toBe(
        `${written(at(11, 20))} Third item Third line`,
      )
    })

    it('puts the mark at the top when every row is later', async () => {
      await drawn({ children: DAY.slice(4) })

      expect(readingOrder()).toEqual([
        `Now, ${written(NOW)}`,
        `${written(at(15, 0))} Fifth item Fifth line`,
      ])
    })

    it('puts the mark at the end when every row is earlier', async () => {
      await drawn({ children: DAY.slice(2, 3) })

      expect(readingOrder()).toEqual([
        `${written(at(11, 20))} Third item Third line`,
        `Now, ${written(NOW)}`,
      ])
    })

    it.each(['caution', 'late', 'missed', 'next', 'now', 'skipped'] as const)(
      'keeps a %s row before now in view, above the mark',
      async (state) => {
        await drawn({
          children: [
            <Timeline.Item key="row" state={state} time={at(10)}>
              Headline
            </Timeline.Item>,
          ],
        })

        expect(screen.queryByRole('button')).toBeNull()
        expect(readingOrder()).toEqual([
          `${written(at(10))} Headline`,
          `Now, ${written(NOW)}`,
        ])
      },
    )

    it('draws a hairline between every two rows, and none next to the now mark', async () => {
      await drawn({ defaultEarlierExpanded: true })

      expect(look(disclosure()).borderTopWidth ?? 0).toBe(0)
      for (const ruled of [
        'First item',
        'Second item',
        'Third item',
        'Fifth item',
      ]) {
        expect(look(rowOf(ruled)).borderTopWidth).toBe(1)
        expect(look(rowOf(ruled)).borderTopColor).toBe(light.colors.divider)
      }
      expect(look(rowOf('Fourth item')).borderTopWidth).toBe(0)
      expect(look(nowMark()).borderTopWidth ?? 0).toBe(0)
      expect(look(nowMark()).borderBottomWidth ?? 0).toBe(0)
    })

    it('draws no hairline above the first row with nothing folded', async () => {
      await drawn({ children: DAY.slice(2) })

      expect(look(rowOf('Third item')).borderTopWidth).toBe(0)
      expect(look(rowOf('Fifth item')).borderTopWidth).toBe(1)
    })
  })

  describe('what a screen reader reads', () => {
    it('reads each row as one element, its mark hidden', async () => {
      await drawn()
      const content = screen.getByText('Third item').parent?.parent

      expect(content?.props.accessible).toBe(true)
      const elements = hosts().filter(
        (node) =>
          node.props.accessible === true && node.props.role !== 'button',
      )

      expect(
        elements.flatMap((node) =>
          hosts(node).filter(
            (inner) => inner !== node && inner.props.accessible === true,
          ),
        ),
      ).toEqual([])
      expect(
        hosts().filter(
          (node) =>
            node.props.role === undefined &&
            node.props['aria-hidden'] === true &&
            node.props.style !== undefined,
        ).length,
      ).toBeGreaterThanOrEqual(3)
    })

    it("keeps a row's action an element of its own", async () => {
      await drawn({
        children: [
          <Timeline.Item action={ACTION} key="row" time={at(15)}>
            Headline
          </Timeline.Item>,
        ],
      })
      const action = screen.getByTestId('action')

      for (let up = action.parent; up !== null; up = up.parent) {
        expect(up.props.accessible).not.toBe(true)
      }
    })

    it('reads the now mark as now and the time, with the drawn time hidden', async () => {
      await drawn()
      const mark = nowMark()
      const pill = screen.getAllByText(written(NOW), {
        includeHiddenElements: true,
      })

      expect(mark.props['aria-label']).toBe(`Now, ${written(NOW)}`)
      expect(mark.props.focusable).toBe(false)
      expect(mark.props.role).toBeUndefined()
      expect(pill.some((node) => isHidden(node))).toBe(true)
    })

    it("reads the product's own words at the mark", async () => {
      await drawn({ nowLabel: 'Current time' })

      expect(nowMark().props['aria-label']).toBe('Current time')
    })

    it('names the disclosure by its title and how many it holds, and says whether it is open', async () => {
      await drawn()

      expect(nameOf(disclosure())).toBe('Earlier, 2 done')
      expect(textOf(disclosure())).toBe('Earlier 2 done')
      expect(expanded()).toBe(false)
      await fireEvent.press(disclosure())

      expect(expanded()).toBe(true)
    })

    it('names the disclosure on the web by what it holds, with the comma unseen', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await drawn()
      const comma = screen.getByText(',')

      expect(nameOf(disclosure())).toBeUndefined()
      expect(textOf(disclosure())).toBe('Earlier ,   2 done')
      // Hidden inline, at no size and clipped: an absolutely positioned span
      // is a block to Chromium, which then names the button "Earlier , 2
      // done". The name Chromium computes is pinned in layout.browser.test.
      expect(look(comma)).toEqual(
        expect.objectContaining({ clipPath: 'inset(50%)', fontSize: 0 }),
      )
      expect(look(comma)).not.toHaveProperty('position')
    })

    it("hides the space before Arabic's list comma with it on the web, where a plain one could break the line", async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await drawn({}, { locale: 'ar-AE' })
      const comma = screen.getByText(' و', { normalizer: (text) => text })

      expect(look(comma)).toEqual(
        expect.objectContaining({ clipPath: 'inset(50%)', fontSize: 0 }),
      )
      expect(textOf(disclosure())).toBe('سابقًا  و تم إنجاز اثنين')
    })

    it.each([
      ['en-US', 'Earlier, 2 done'],
      ['ar-AE', 'سابقًا وتم إنجاز اثنين'],
      ['ja-JP', 'これより前、2件完了'],
    ])(
      'joins the title and the count with the list comma of %s',
      async (locale, name) => {
        await drawn({}, { locale })

        expect(nameOf(disclosure())).toBe(name)
      },
    )

    it("names the disclosure in the product's own words", async () => {
      await drawn({
        earlierCount: (count) => `${String(count)} finished`,
        earlierLabel: 'This morning',
      })

      expect(nameOf(disclosure())).toBe('This morning, 2 finished')
    })

    it('hides the clock and the chevron', async () => {
      await drawn()
      const svgs = hosts(disclosure()).filter((node) =>
        node.type.includes('Svg'),
      )

      expect(svgs.length).toBeGreaterThanOrEqual(2)
      expect(svgs.every((node) => isHidden(node))).toBe(true)
      expect(textOf(disclosure())).toBe('Earlier 2 done')
    })

    it('takes the list roles on the web alone', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await drawn({ defaultEarlierExpanded: true })

      expect(hosts().filter((node) => node.props.role === 'list')).toHaveLength(
        2,
      )
      expect(
        hosts().filter((node) => node.props.role === 'listitem'),
      ).toHaveLength(6)
    })

    it('takes no list roles on iOS and Android', async () => {
      await drawn({ defaultEarlierExpanded: true })

      expect(
        hosts().filter(
          (node) =>
            node.props.role === 'list' || node.props.role === 'listitem',
        ),
      ).toEqual([])
    })
  })

  describe('time', () => {
    it('writes every time and the mark in the locale', async () => {
      await drawn({ defaultEarlierExpanded: true }, { locale: 'de-DE' })

      expect(screen.getByText(written(at(8, 4), 'de-DE'))).toBeTruthy()
      expect(nowMark().props['aria-label']).toBe('Jetzt, 14:15')
      expect(nameOf(disclosure())).toBe('Früher, 2 erledigt')
    })

    it('writes the times as it is told', async () => {
      const options = {
        hour: '2-digit',
        hourCycle: 'h23',
        minute: '2-digit',
      } as const
      await drawn({ formatOptions: options })

      expect(screen.getByText('15:00')).toBeTruthy()
      expect(nowMark().props['aria-label']).toBe('Now, 14:15')
    })

    it('writes the times in the zone it is given', async () => {
      const options = {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      } as const
      await drawn({ formatOptions: options })

      expect(nowMark().props['aria-label']).toBe(
        `Now, ${written(NOW, 'en-US', options)}`,
      )
      expect(written(NOW, 'en-US', options)).not.toBe(
        written(NOW, 'en-US', { ...options, timeZone: 'UTC' }),
      )
    })

    it.each<[string, Intl.DateTimeFormatOptions]>([
      ['a zone alone', { timeZone: 'Asia/Kolkata' }],
      ['a clock alone', { hourCycle: 'h23' }],
      ['hour12 alone', { hour12: false }],
    ])(
      'keeps the hour and minute for options that pick no field: %s',
      async (_name, options) => {
        await drawn({ formatOptions: options })

        expect(nowMark().props['aria-label']).toBe(
          `Now, ${written(NOW, 'en-US', { hour: 'numeric', minute: '2-digit', ...options })}`,
        )
      },
    )

    it.each([
      ['a narrow no-break space', '\u202F'],
      ['a no-break space', '\u00A0'],
    ])(
      'writes a plain space where the platform writes %s before the day period, so the time can break there',
      async (_name, space) => {
        writesAs(`11:20${space}AM`)
        await drawn({
          children: [
            <Timeline.Item key="row" time={at(15)}>
              Headline
            </Timeline.Item>,
            <Timeline.Item
              key="own"
              time={at(16)}
              timeLabel={`Label${space}text`}
            >
              Headline
            </Timeline.Item>,
          ],
        })

        expect(readingOrder()).toEqual([
          'Now, 11:20 AM',
          '11:20 AM Headline',
          `Label${space}text Headline`,
        ])
        expect(
          within(nowMark()).getByText('11:20 AM', {
            includeHiddenElements: true,
          }),
        ).toBeTruthy()
      },
    )

    it('replaces the hour and minute with a field of its own', async () => {
      await drawn({ formatOptions: { weekday: 'long' } })

      expect(nowMark().props['aria-label']).toBe('Now, Monday')
    })

    it("draws the product's own words in the time column, placed by its time", async () => {
      await drawn({
        children: [
          <Timeline.Item key="row" time={at(21)} timeLabel="Tonight">
            Headline
          </Timeline.Item>,
        ],
      })

      expect(readingOrder()).toEqual([
        `Now, ${written(NOW)}`,
        'Tonight Headline',
      ])
    })
  })

  describe('its children', () => {
    it('flattens Fragments among the rows', async () => {
      await drawn({
        children: (
          <>
            <>{DAY.slice(2, 4)}</>
            {DAY[4]}
          </>
        ),
      })

      expect(readingOrder()).toEqual([
        `${written(at(11, 20))} Third item Third line`,
        `Now, ${written(NOW)}`,
        `${written(at(14, 15))} Fourth item Fourth line`,
        `${written(at(15, 0))} Fifth item Fifth line`,
      ])
    })

    it('skips any other child, with a warning in development', async () => {
      const warn = jest
        .spyOn(console, 'warn')
        .mockImplementation(() => undefined)
      await drawn({
        children: ['Label', <Pressable key="other" testID="other" />, DAY[4]],
      })

      expect(screen.queryByTestId('other')).toBeNull()
      expect(screen.queryByText('Label')).toBeNull()
      expect(readingOrder()).toEqual([
        `Now, ${written(NOW)}`,
        `${written(at(15, 0))} Fifth item Fifth line`,
      ])
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Timeline'))
    })
  })

  describe('the earlier part', () => {
    it('reports the open state to a controlling call site, and follows it', async () => {
      const changed = jest.fn<(isExpanded: boolean) => void>()
      await drawn({
        isEarlierExpanded: false,
        onEarlierExpandedChange: changed,
      })
      await fireEvent.press(disclosure())

      expect(changed).toHaveBeenCalledWith(true)
      expect(expanded()).toBe(false)
    })

    it('opens on its own from defaultEarlierExpanded', async () => {
      await drawn({ defaultEarlierExpanded: true })

      expect(expanded()).toBe(true)
      expect(screen.getByText('First item')).toBeTruthy()
    })

    it('opens over medium2 and snaps under reduced motion', async () => {
      await drawn()
      await fireEvent.press(disclosure())
      const clip = screen.getByText('First item', {
        includeHiddenElements: true,
      })
      let panel: null | TestInstance = clip
      while (panel !== null && look(panel).overflow !== 'hidden') {
        panel = panel.parent
      }
      if (panel === null) {
        throw new Error('expected the panel')
      }

      expect(getAnimatedStyle(panel)).toEqual(
        expect.objectContaining({ height: 0 }),
      )

      mockReducedMotion = true
      await drawn()
      await fireEvent.press(disclosure())

      expect(screen.getByText('First item')).toBeTruthy()
    })

    it("draws Kanso's pressed layer on the trigger", async () => {
      await drawn()
      await fireEvent(disclosure(), 'pressIn', PRESS)
      await advance()
      const layer = layerOf(disclosure())

      expect(layer.backgroundColor).toBe(light.colors.ink)
      expect(layer.opacity).toBe(light.stateLayerOpacity.kansoPressed)
    })
  })

  describe('what it draws', () => {
    it('lines up the times, the marks and the titles', async () => {
      await drawn({ defaultEarlierExpanded: true })
      const time = screen.getByText(written(at(15, 0)))
      const column = time.parent
      const mark = column?.parent?.children[1]

      expect(look(time)).toEqual(
        expect.objectContaining({
          color: light.colors.inkMuted,
          fontSize: light.typography.tFigureSmallSize,
          fontVariant: ['tabular-nums'],
          lineHeight: light.typography.tFigureSmallLineHeight,
          maxWidth: '100%',
          textAlign: 'right',
        }),
      )
      expect(column === null ? {} : look(column)).toEqual(
        expect.objectContaining({ alignItems: 'flex-end', width: 72 }),
      )
      expect(typeof mark === 'object' ? look(mark) : {}).toEqual(
        expect.objectContaining({ width: 16 }),
      )
      expect(look(rowOf('Fifth item'))).toEqual(
        expect.objectContaining({
          minHeight: light.sizing.kansoRow,
          paddingHorizontal: light.spacing.kansoLg,
        }),
      )
    })

    it('draws the now mark as a pill, a dot and a line in the accent', async () => {
      await drawn()
      const pillText = pillTime()
      const pill = pillText.parent
      const shapes = hosts(nowMark()).map((node) => look(node))

      expect(look(nowMark())).toEqual(
        expect.objectContaining({
          minHeight: 32,
          paddingHorizontal: light.spacing.kansoLg,
          paddingVertical: light.spacing.kansoXs,
        }),
      )
      expect(pill === null ? {} : look(pill)).toEqual(
        expect.objectContaining({
          backgroundColor: light.colors.accent,
          borderRadius: light.radii.kansoPill,
          maxWidth: '100%',
          minHeight: 24,
          paddingHorizontal: 6,
          paddingVertical: light.spacing.kansoXs,
        }),
      )
      expect(look(pillText)).toEqual(
        expect.objectContaining({
          color: light.colors.onAccent,
          fontSize: light.typography.tCaptionSize,
          fontWeight: '600',
          lineHeight: light.typography.tCaptionLineHeight,
        }),
      )
      expect(shapes).toContainEqual(
        expect.objectContaining({
          backgroundColor: light.colors.accent,
          height: 10,
          width: 10,
        }),
      )
      expect(shapes).toContainEqual(
        expect.objectContaining({
          backgroundColor: light.colors.accent,
          flexGrow: 1,
          height: 2,
        }),
      )
    })

    it('lets a long time wrap inside the pill rather than cutting it off', async () => {
      await drawn({
        formatOptions: {
          dayPeriod: 'long',
          hour: 'numeric',
          minute: '2-digit',
        },
      })
      const text = within(nowMark()).getByText(
        written(NOW, 'en-US', {
          dayPeriod: 'long',
          hour: 'numeric',
          minute: '2-digit',
        }),
        { includeHiddenElements: true },
      )

      expect(text.props.numberOfLines).toBeUndefined()
      expect(look(nowMark()).alignItems).toBe('center')
    })

    describe('the time column', () => {
      it.each([360, 768])(
        'is 72dp at the default text size, %idp wide',
        async (width) => {
          await drawn()
          await laidOut(width)

          expect(columns()).toEqual([72, 72])
        },
      )

      it('is never narrower than 72dp, at a font scale below the default', async () => {
        atFontScale(0.85)
        await drawn()
        await laidOut(360)

        expect(columns()).toEqual([72, 72])
      })

      it("grows with the device's font scale while it stays under a quarter of the timeline", async () => {
        atFontScale(1.3)
        await drawn()
        await laidOut(768)

        expect(columns()).toEqual([72 * 1.3, 72 * 1.3])
      })

      it('stacks at 1.5 times the text in a 360dp timeline, where the column would take more than a quarter', async () => {
        atFontScale(1.5)
        await drawn()
        await laidOut(360)

        expect(columns()).toEqual([undefined, undefined])
      })

      it('grows with the size the theme sets the time in', async () => {
        await drawn({}, { theme: LARGE_TEXT })
        await laidOut(768)

        expect(columns()).toEqual([144, 144])
      })

      it('stays side by side at twice the text in a 768dp timeline, and stacks in a 360dp one', async () => {
        atFontScale(2)
        await drawn()
        await laidOut(768)

        expect(columns()).toEqual([144, 144])
        await laidOut(360)

        expect(columns()).toEqual([undefined, undefined])
      })

      it('stacks at twice the size the theme sets the time in, 360dp wide', async () => {
        await drawn({}, { theme: LARGE_TEXT })
        await laidOut(360)

        expect(columns()).toEqual([undefined, undefined])
      })

      it('stacks a timeline narrower than four columns, even at the default text size', async () => {
        await drawn()
        await laidOut(288)

        expect(columns()).toEqual([72, 72])
        await laidOut(287)

        expect(columns()).toEqual([undefined, undefined])
      })

      it.each<[string, number, number, number]>([
        ['a 412dp Android window at 1.3 times the text', 412, 1.3, 372],
        ["a 390pt iPhone at iOS's largest standard size", 390, 1.353, 358],
        ['a 393pt iPhone at the same size', 393, 1.353, 361],
      ])(
        'draws its first frame stacked when it is narrower than the window: %s, %ipt wide at %f, the timeline %i wide',
        async (_name, window, fontScale, width) => {
          Dimensions.set({
            screen: { ...INITIAL.screen, fontScale, width: window },
            window: { ...INITIAL.window, fontScale, width: window },
          })
          measuresAs(width)
          await drawn()

          // No layout event has come: the width was read before the frame.
          expect(columns()).toEqual([undefined, undefined])
          await laidOut(width)

          expect(columns()).toEqual([undefined, undefined])
        },
      )

      it('draws its first frame side by side when its own width has room, whatever the window', async () => {
        Dimensions.set({
          screen: { ...INITIAL.screen, fontScale: 2, width: 360 },
          window: { ...INITIAL.window, fontScale: 2, width: 360 },
        })
        measuresAs(768)
        await drawn()

        expect(columns()).toEqual([144, 144])
      })

      it('decides its first frame from its laid-out width, not from a container scaling in around it', async () => {
        Dimensions.set({
          screen: { ...INITIAL.screen, fontScale: 2, width: 360 },
          window: { ...INITIAL.window, fontScale: 2, width: 360 },
        })
        // A dialog scaling in from 90%: laid out 600 wide, room for the
        // 144dp column, and drawn 540 wide, which has none.
        measuresAs(600, 540)
        await drawn()

        expect(columns()).toEqual([144, 144])
        await laidOut(600)

        expect(columns()).toEqual([144, 144])
      })

      it('reads its drawn box where its view has no offsetWidth', async () => {
        Dimensions.set({
          screen: { ...INITIAL.screen, fontScale: 2, width: 360 },
          window: { ...INITIAL.window, fontScale: 2, width: 360 },
        })
        measuresAs(768)
        Reflect.deleteProperty(STAND_IN, 'offsetWidth')
        await drawn()

        expect(columns()).toEqual([144, 144])
      })

      it.each([
        [360, [undefined, undefined]],
        [768, [144, 144]],
      ])(
        "starts from the window's width, %idp, where it can read none of its own",
        async (width, expected) => {
          Dimensions.set({
            screen: { ...INITIAL.screen, fontScale: 2, width },
            window: { ...INITIAL.window, fontScale: 2, width },
          })
          await drawn()

          expect(columns()).toEqual(expected)
        },
      )

      it("hands its view to the call site's ref", async () => {
        const ref = createRef<ComponentRef<typeof View>>()
        await drawn({ ref })

        expect(ref.current).toEqual(
          expect.objectContaining({
            props: expect.objectContaining({ testID: 'timeline' }),
          }),
        )
      })

      it("hands its view to a call site's callback ref once, however often it renders, and takes it back once", async () => {
        const ref = jest.fn<(view: ComponentRef<typeof View> | null) => void>()
        const tree = (now: Date) => (
          <ThemeScope scheme="light" theme={NO_THEME}>
            <I18nProvider locale="en-US">
              <Timeline now={now} ref={ref} testID="timeline">
                {DAY}
              </Timeline>
            </I18nProvider>
          </ThemeScope>
        )
        await render(tree(NOW))
        await screen.rerender(tree(new Date(NOW.getTime() + 60_000)))
        await laidOut(768)
        await laidOut(360)
        await screen.rerender(tree(new Date(NOW.getTime() + 120_000)))

        // Each call as `view` or `null`: a view's own value is too large for
        // a failure to print. The test above pins which view it is.
        const handed = () =>
          ref.mock.calls.map(([view]) => (view === null ? null : 'view'))

        expect(handed()).toEqual(['view'])
        await screen.unmount()

        expect(handed()).toEqual(['view', null])
      })

      it('resolves the default theme no more than once, however often it renders', async () => {
        await drawn()
        jest.mocked(resolveTheme).mockClear()
        await laidOut(768)
        await laidOut(360)
        await laidOut(768)

        expect(resolveTheme).not.toHaveBeenCalled()
      })

      it("hands a layout on to the call site's own handler", async () => {
        const onLayout = jest.fn()
        await drawn({ onLayout })
        await laidOut(360)

        expect(onLayout).toHaveBeenCalledTimes(1)
      })
    })

    describe('stacked', () => {
      it("writes each row's time above its title, at the start, in the time's role and colour", async () => {
        await stacked()
        const time = screen.getByText(written(at(15, 0)))
        const title = screen.getByText('Fifth item')
        const lines = time.parent?.children ?? []

        expect(title.parent).toBe(time.parent)
        expect(lines.indexOf(time)).toBe(0)
        expect(lines.indexOf(title)).toBe(1)
        expect(look(time)).toEqual(
          expect.objectContaining({
            color: light.colors.inkMuted,
            fontSize: light.typography.tFigureSmallSize,
            fontVariant: ['tabular-nums'],
            lineHeight: light.typography.tFigureSmallLineHeight,
          }),
        )
        expect(look(time).textAlign).toBeUndefined()
      })

      it('keeps the mark column alone in the leading slot, on every row and the fold', async () => {
        await stacked()

        for (const text of ['Earlier', 'First item', 'Fifth item']) {
          const row = screen.getByText(text).parent?.parent
          if (row == null) {
            throw new Error(`expected the row of ${text}`)
          }
          // The widths the row sets, other than its press layers'.
          const widths = hosts(row)
            .map((node) => look(node))
            .filter((style) => style.position !== 'absolute')
            .map((style) => style.width)
            .filter((width) => typeof width === 'number')

          expect(widths).toContain(16)
          expect(Math.max(...widths)).toBeLessThan(72)
        }
      })

      it('sits the pill on the line at the start of the content column, the dot in the mark column', async () => {
        await stacked()
        const pill = pillTime().parent
        const content = pill?.parent
        const line = content?.children.find(
          (child) => typeof child !== 'string' && child !== pill,
        )
        const track = content?.parent?.children ?? []
        const dotColumn = track.find(
          (child) => typeof child !== 'string' && child !== content,
        )

        expect(
          content === null ? {} : look(content ?? pill ?? nowMark()),
        ).toEqual(
          expect.objectContaining({ alignItems: 'flex-start', flexGrow: 1 }),
        )
        expect(content?.children.indexOf(line ?? '')).toBe(0)
        expect(
          typeof line === 'string' || line === undefined ? {} : look(line),
        ).toEqual(
          expect.objectContaining({
            backgroundColor: light.colors.accent,
            end: 0,
            height: 2,
            position: 'absolute',
            start: -(light.spacing.kansoMd + 3),
            top: '50%',
          }),
        )
        expect(
          typeof dotColumn === 'string' || dotColumn === undefined
            ? {}
            : look(dotColumn),
        ).toEqual(expect.objectContaining({ width: 16 }))
        expect(
          typeof dotColumn === 'string' || dotColumn === undefined
            ? undefined
            : hosts(dotColumn).map((node) => look(node).width),
        ).toEqual([16, 10])
      })

      it('reads the same as side by side: the same stops, in the same order, with the same names', async () => {
        atFontScale(2)
        await drawn({ defaultEarlierExpanded: true })
        await laidOut(768)
        const sideBySide = readingOrder()
        await laidOut(360)

        expect(columns()).toEqual([undefined, undefined])
        expect(readingOrder()).toEqual(sideBySide)
      })

      it('lays nothing out by one side alone, so it mirrors right to left', async () => {
        await stacked()
        const PAIRS = [
          ['left', 'right'],
          ['marginLeft', 'marginRight'],
          ['paddingLeft', 'paddingRight'],
          ['borderLeftWidth', 'borderRightWidth'],
        ] as const

        for (const node of hosts(screen.getByTestId('timeline'))) {
          const style = look(node)
          if (style.position === 'absolute' && style.opacity !== undefined) {
            continue
          }
          for (const [one, other] of PAIRS) {
            expect(style[one]).toBe(style[other])
          }
          expect(style.textAlign).not.toBe('left')
        }
      })
    })

    it('lays nothing out by one side alone, so it mirrors right to left', async () => {
      await drawn({ defaultEarlierExpanded: true })
      const PAIRS = [
        ['left', 'right'],
        ['marginLeft', 'marginRight'],
        ['paddingLeft', 'paddingRight'],
        ['borderLeftWidth', 'borderRightWidth'],
      ] as const

      for (const node of hosts(screen.getByTestId('timeline'))) {
        const style = look(node)
        // The press layers, the ripple at the press's own point among them,
        // are the shared press feedback's, not the timeline's layout.
        if (style.position === 'absolute' && style.opacity !== undefined) {
          continue
        }
        for (const [one, other] of PAIRS) {
          expect(style[one]).toBe(style[other])
        }
      }
    })
  })
})

describe.each(SCHEMES)('a Timeline in %s', (_name, scheme, product, theme) => {
  const { colors, stateLayerOpacity } = scopeFor(scheme, theme, product).theme
  const page = colors.paper

  it('draws the now line and dot at 3:1 on the paper, and its time at 4.5:1 on the pill', async () => {
    await drawn({}, { product, scheme, theme })
    const pillText = pillTime()
    const pill = pillText.parent

    expect(contrastOf(colors.accent, page)).toBeGreaterThanOrEqual(3)
    expect(
      contrastOf(
        look(pillText).color,
        pill === null ? page : look(pill).backgroundColor,
      ),
    ).toBeGreaterThanOrEqual(4.5)
  })

  it("sets the rows' time, title and supporting line at 4.5:1 on the paper", async () => {
    await drawn({}, { product, scheme, theme })

    for (const text of [written(at(15, 0)), 'Fifth item', 'Fifth line']) {
      expect(
        contrastOf(look(screen.getByText(text)).color, page),
      ).toBeGreaterThanOrEqual(4.5)
    }
  })

  it("sets the disclosure's title, count and clock readably, pressed too", async () => {
    await drawn({}, { product, scheme, theme })
    await fireEvent(disclosure(), 'pressIn', PRESS)
    await advance()
    const layer = layerOf(disclosure())
    const ground = composite(
      withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
      page,
    )

    expect(layer.opacity).toBe(stateLayerOpacity.kansoPressed)
    for (const text of ['Earlier', '2 done']) {
      expect(
        contrastOf(look(screen.getByText(text)).color, ground),
      ).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrastOf(colors.inkMuted, ground)).toBeGreaterThanOrEqual(3)
  })
})
