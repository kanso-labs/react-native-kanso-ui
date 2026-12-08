import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import {
  AccessibilityInfo,
  Dimensions,
  Platform,
  StyleSheet,
} from 'react-native'

import type { ProgressRingProps, ProgressRingSize, ProgressRingStatus } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { ProgressRing } from '.'
import { listSeparatorFor } from '../../i18n'
import { I18nProvider } from '../../i18n/provider'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// ProgressRing: what a screen reader hears and when it is told of a change,
// what the ring and its arc draw in each state, how the number and the ring
// grow with the text and fit a longer number, the arc under reduced motion,
// right to left and under forced colours, and the contrast of every mark and
// word in every scheme, read from what is drawn. Its layout in a real
// browser is in layout.browser.test.tsx.

// What the next ring the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// A circle drawn as a plain element, so what the ring hands it reads as
// written, and so does Reanimated's record of the arc's later frames, which
// it keeps on the side in Jest and which react-native-svg's own Circle would
// drop.
jest.mock('react-native-svg', () => {
  const { Component, createElement } =
    jest.requireActual<typeof import('react')>('react')

  class Circle extends Component {
    render() {
      return createElement('Circle', this.props)
    }

    setNativeProps() {}
  }

  return {
    __esModule: true,
    ...jest.requireActual<object>('react-native-svg'),
    Circle,
  }
})

type Channels = {
  readonly b: number
  readonly g: number
  readonly r: number
}

const { theme } = scopeFor('light', {})
const { colors, typography } = theme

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
    ([name, { theme: own }]) =>
      [`the ${name} demo scheme`, 'light', undefined, own] as const,
  ),
]

const STATUSES = ['active', 'paused', 'done'] as const

const TIMER: ProgressRingProps = {
  caption: 'Ends 3:00 pm',
  kind: 'timer',
  label: 'Practice session',
  maxValue: 50,
  statusLabel: 'Running',
  value: 22,
  valueLabel: '28:00',
  valueText: '28 minutes left',
}

const HIDDEN = { includeHiddenElements: true } as const

// Material Symbols' filled pause, as the glyph draws it.
const PAUSE = 'M14 19V5h4v14h-4Zm-8 0V5h4v14H6Z'

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// What the ring says on iOS and Android, stubbed and cleared in every case,
// so what one case says is never heard in the next.
let announce = stubAnnouncements()

beforeEach(() => {
  atFontScale(1)
  announce = stubAnnouncements()
  announce.mockClear()
})

afterEach(() => {
  Dimensions.set(INITIAL)
  Reflect.deleteProperty(globalThis, 'matchMedia')
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function arc() {
  return screen.getByTestId('progress-ring-arc', HIDDEN)
}

// The arc's dash offset: Reanimated's record of the frame it last drew, or
// what it was first drawn with.
function arcOffset() {
  const { props } = arc()
  const record: unknown = props.jestAnimatedProps
  if (typeof record === 'object' && record !== null && 'value' in record) {
    const { value } = record
    if (
      typeof value === 'object' &&
      value !== null &&
      'strokeDashoffset' in value
    ) {
      return Number(value.strokeDashoffset)
    }
  }
  throw new TypeError('expected the arc’s dash offset')
}

function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale },
    window: { ...INITIAL.window, fontScale },
  })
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

function circumferenceOf(diameter: number, stroke: number) {
  return Math.PI * (diameter - stroke)
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(colour: unknown, ground: unknown) {
  const a = luminanceOf(colour)
  const b = luminanceOf(ground)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function drawing() {
  return screen.getByTestId('progress-ring-drawing', HIDDEN)
}

// The web under forced colours, as a browser in that mode reports it.
function forceColors() {
  jest.replaceProperty(Platform, 'OS', 'web')
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({
      addEventListener() {},
      matches: true,
      removeEventListener() {},
    }),
  })
}

// The glyphs the eyebrow opens on.
function glyphs() {
  return screen.queryAllByTestId('progress-ring-glyph', HIDDEN)
}

// Lays the ring out `width` wide, as a device does once it is drawn.
async function layOut(width: number) {
  await fireEvent(ring(), 'layout', {
    nativeEvent: { layout: { height: width, width, x: 0, y: 0 } },
  })
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function liveRegions() {
  return screen.container.queryAll(
    (node) => node.props['aria-live'] === 'polite',
  )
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

function number() {
  return screen.getByTestId('progress-ring-number', HIDDEN)
}

// How far the drawn number's farthest corner reaches past the inside edge of
// the stroke, in a ring `width` across at `fontScale`, from the size and line
// height the number is given and Roboto Mono's advance, 0.6em a character:
// at most zero when it is clear of it.
function overlapOfStroke(
  size: ProgressRingSize,
  width: number,
  fontScale: number,
) {
  const { fontSize = 0, lineHeight = 0 } = look(number())
  const characters = String(number().props.children).length
  const halfWidth = (fontSize * fontScale * 0.6 * characters) / 2
  const halfHeight = (lineHeight * fontScale) / 2
  const stroke = (size === 'md' ? 14 / 280 : 16 / 340) * width
  return Math.hypot(halfWidth, halfHeight) - (width / 2 - stroke)
}

function paths() {
  return (
    screen.root
      ?.queryAll((node) => node.type === 'RNSVGPath')
      .map((node): unknown => node.props.d) ?? []
  )
}

function ring() {
  return screen.getByTestId('ring')
}

function Ring(props: Partial<ProgressRingProps>) {
  return <ProgressRing testID="ring" {...TIMER} {...props} />
}

function stubAnnouncements() {
  return jest
    .spyOn(AccessibilityInfo, 'announceForAccessibilityWithOptions')
    .mockImplementation(() => {})
}

function track() {
  return screen.getByTestId('progress-ring-track', HIDDEN)
}

// Every word drawn inside the ring, in order.
function words(): TestInstance[] {
  return ring().queryAll(
    (node) =>
      node.type === 'Text' &&
      typeof node.props.children === 'string' &&
      node.props.children !== '',
  )
}

describe('ProgressRing', () => {
  describe('as a timer', () => {
    it('is one element with the timer role, and no live region, so it does not speak as it counts', async () => {
      await render(<Ring />)

      expect(ring().props.role).toBe('timer')
      expect(ring().props['aria-live']).toBe('off')
      expect(ring().props.accessible).toBe(true)
    })

    it('is named by its label, state, spoken value and line under it', async () => {
      await render(<Ring />)

      expect(ring().props['aria-label']).toBe(
        'Practice session, Running, 28 minutes left, Ends 3:00 pm',
      )
    })

    it('says the drawn value where no spoken one is given, and leaves out what is missing', async () => {
      await render(
        <Ring
          caption={undefined}
          statusLabel={undefined}
          valueText={undefined}
        />,
      )

      expect(ring().props['aria-label']).toBe('Practice session, 28:00')
    })

    it('joins its words with the locale’s joiner', async () => {
      await render(
        <I18nProvider locale="ar-EG">
          <Ring caption={undefined} />
        </I18nProvider>,
      )

      const separator = listSeparatorFor('ar-EG')
      expect(ring().props['aria-label']).toBe(
        ['Practice session', 'Running', '28 minutes left'].join(separator),
      )
    })
  })

  describe('as an amount', () => {
    it('is a progress bar named by its label, with its scale, value and value text', async () => {
      await render(
        <Ring
          caption="Goal 10,000"
          kind="amount"
          label="Steps"
          maxValue={10_000}
          statusLabel="Today"
          value={6420}
          valueLabel="6,420"
          valueText={undefined}
        />,
      )

      expect(ring().props).toMatchObject({
        'aria-label': 'Steps',
        'aria-valuemax': 10_000,
        'aria-valuemin': 0,
        'aria-valuenow': 6420,
        'aria-valuetext': 'Today, 6,420, Goal 10,000',
        role: 'progressbar',
      })
    })

    it('holds the value it reports to its scale', async () => {
      await render(<Ring kind="amount" maxValue={50} value={80} />)

      expect(ring().props['aria-valuenow']).toBe(50)
    })
  })

  describe('the drawing and the words inside', () => {
    it('hides the drawing and the words from assistive technology', async () => {
      await render(<Ring />)

      expect(screen.queryByText('28:00')).toBeNull()
      expect(screen.getByText('28:00', HIDDEN)).toBeTruthy()
      expect(drawing().props.accessibilityElementsHidden).toBe(true)
    })

    it('sets the number in its style, in ink with tabular figures', async () => {
      await render(<Ring />)

      expect(look(number())).toMatchObject({
        color: colors.ink,
        fontSize: typography.tFigureHeroSize,
        fontVariant: ['tabular-nums'],
        letterSpacing: typography.tFigureHeroTracking,
        lineHeight: typography.tFigureHeroLineHeight,
      })
      expect(number().props.numberOfLines).toBeUndefined()
    })

    it('sets the eyebrow in t-label and the line under in t-body-small, both in ink-muted', async () => {
      await render(<Ring />)

      const [eyebrow, , caption] = words()
      expect(look(eyebrow)).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
      })
      expect(look(caption)).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tBodySmallSize,
      })
    })

    it.each<[ProgressRingSize, number, number, number]>([
      ['md', 280, 14, typography.tFigureHeroSize],
      ['lg', 340, 16, typography.tFigureHeroLargeSize],
    ])(
      'draws %s %sdp across with a %sdp stroke',
      async (size, diameter, stroke, fontSize) => {
        await render(<Ring size={size} />)

        expect(look(ring()).width).toBe(diameter)
        expect(track().props.strokeWidth).toBe(stroke)
        expect(track().props.r).toBe((diameter - stroke) / 2)
        expect(look(number()).fontSize).toBe(fontSize)
      },
    )
  })

  describe('states', () => {
    it('runs the arc from the top for the value’s share, with round caps', async () => {
      await render(<Ring />)

      const length = circumferenceOf(280, 14)
      expect(arc().props.strokeDasharray).toBe(
        `${String(length)} ${String(length)}`,
      )
      expect(arcOffset()).toBeCloseTo(length * (1 - 22 / 50), 5)
      expect(arc().props.strokeLinecap).toBe('round')
      expect(look(drawing()).transform).toEqual([{ rotate: '-90deg' }])
    })

    it('draws no arc at nothing, and the track alone', async () => {
      await render(<Ring value={0} />)

      expect(screen.queryByTestId('progress-ring-arc', HIDDEN)).toBeNull()
      expect(track().props.stroke).toBe(colors.container)
    })

    it('opens the eyebrow on the accent pill while active, its word unbolded', async () => {
      await render(<Ring />)

      const pill = ring().queryAll(
        (node) => look(node).backgroundColor === colors.accent,
      )
      expect(pill.length).toBeGreaterThan(0)
      expect(glyphs()).toHaveLength(0)
      expect(look(words()[0]).color).toBe(colors.inkMuted)
    })

    it('draws a pause glyph in ink, and the word in ink at 600, while paused', async () => {
      await render(<Ring status="paused" statusLabel="Paused" />)

      expect(paths()).toContain(PAUSE)
      expect(glyphs().map((glyph): unknown => glyph.props.color)).toEqual([
        colors.ink,
      ])
      const word = look(words()[0])
      expect(word.color).toBe(colors.ink)
      expect(String(word.fontWeight)).toBe('600')
    })

    it('draws the whole ring in ink with a check when done, whatever the value', async () => {
      await render(<Ring status="done" statusLabel="Done" value={5} />)

      expect(arcOffset()).toBeCloseTo(0, 5)
      expect(arc().props.strokeLinecap).toBe('butt')
      expect(arc().props.stroke).toBe(colors.ink)
      expect(paths()).not.toContain(PAUSE)
      expect(glyphs()).toHaveLength(1)
    })

    it('draws the arc in the accent while active and in ink while paused', async () => {
      await render(<Ring />)
      expect(arc().props.stroke).toBe(colors.accent)

      await screen.rerender(<Ring status="paused" statusLabel="Paused" />)
      expect(arc().props.stroke).toBe(colors.ink)
    })
  })

  describe('announcing a change of state', () => {
    it('says nothing as it mounts, nor when only the value moves', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await render(<Ring />)
      await screen.rerender(<Ring value={30} />)

      expect(announce.mock.calls).toEqual([])
    })

    it('says a new state once, queued, in its label and the eyebrow’s words', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await render(<Ring />)
      await screen.rerender(<Ring status="paused" statusLabel="Paused" />)
      await screen.rerender(
        <Ring status="paused" statusLabel="Paused" value={23} />,
      )

      expect(announce.mock.calls).toEqual([
        ['Practice session, Paused', { queue: true }],
      ])
    })

    it('says it through a polite live region beside the ring on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(<Ring />)

      expect(liveRegions()).toHaveLength(1)
      expect(screen.queryByText('Practice session, Done')).toBeNull()
      await screen.rerender(<Ring status="done" statusLabel="Done" />)

      expect(screen.getByText('Practice session, Done')).toBeTruthy()
      expect(announce).not.toHaveBeenCalled()
    })
  })

  describe('a longer number', () => {
    it('sets "28:00" at its style’s size at rest', async () => {
      await render(<Ring />)
      await layOut(280)

      expect(look(number()).fontSize).toBe(typography.tFigureHeroSize)
    })

    it.each<[ProgressRingSize, number, number]>([
      ['md', 280, typography.tFigureHeroSize],
      ['lg', 340, typography.tFigureHeroLargeSize],
    ])(
      'sets "10,000" at its style’s size at rest in %s, clear of the stroke',
      async (size, diameter, styleSize) => {
        await render(<Ring size={size} valueLabel="10,000" />)
        await layOut(diameter)

        expect(look(number()).fontSize).toBe(styleSize)
        expect(overlapOfStroke(size, diameter, 1)).toBeLessThanOrEqual(0)
      },
    )

    it.each<[ProgressRingSize, number]>([
      ['md', 280],
      ['lg', 340],
    ])(
      'sets "1:28:00" smaller in %s, to what fits the ring, clear of the stroke',
      async (size, diameter) => {
        await render(<Ring size={size} valueLabel="1:28:00" />)
        await layOut(diameter)

        const { fontSize = 0, lineHeight = 0 } = look(number())
        expect(fontSize).toBeCloseTo((diameter * 0.83) / (7 * 0.6), 5)
        expect(overlapOfStroke(size, diameter, 1)).toBeLessThanOrEqual(0)
        expect(lineHeight / fontSize).toBeCloseTo(
          size === 'md'
            ? typography.tFigureHeroLineHeight / typography.tFigureHeroSize
            : typography.tFigureHeroLargeLineHeight /
                typography.tFigureHeroLargeSize,
          5,
        )
      },
    )

    it('lets the number take more of the ring than the words above and below it', async () => {
      await render(<Ring valueLabel="1:28:00" />)

      expect(look(number()).maxWidth).toBeUndefined()
      for (const word of [words()[0], words()[2]]) {
        expect(look(word).maxWidth ?? look(word.parent!).maxWidth).toBe('76%')
      }
    })
  })

  describe('enlarged text', () => {
    it('grows with the device’s font scale, and draws its number at the style’s size', async () => {
      atFontScale(2)
      await render(<Ring />)

      expect(look(ring())).toMatchObject({ maxWidth: '100%', width: 560 })
      await layOut(560)
      expect(look(number()).fontSize).toBe(typography.tFigureHeroSize)
    })

    it('grows with the theme’s number size', async () => {
      await render(
        <ThemeScope theme={LARGE_TEXT}>
          <Ring />
        </ThemeScope>,
      )

      expect(look(ring()).width).toBe(560)
    })

    it('sets the number to what fits a ring held to a phone’s width, with nothing cut', async () => {
      atFontScale(2)
      await render(<Ring valueLabel="1:28:00" />)
      await layOut(320)

      const { fontSize = 0, lineHeight = 0 } = look(number())
      // Drawn at twice the size it is given, as the device scales it.
      expect(fontSize * 2).toBeCloseTo((320 * 0.83) / (7 * 0.6), 5)
      expect(overlapOfStroke('md', 320, 2)).toBeLessThanOrEqual(0)
      expect(lineHeight).toBeLessThan(typography.tFigureHeroLineHeight)
      for (const word of words()) {
        expect(word.props.numberOfLines).toBeUndefined()
      }
    })
  })

  describe('motion', () => {
    it('moves the arc to a new value over the short duration', async () => {
      jest.useFakeTimers()
      await render(<Ring value={10} />)
      await screen.rerender(<Ring value={40} />)
      await advance(16)

      const length = circumferenceOf(280, 14)
      const midway = arcOffset()
      expect(midway).toBeLessThan(length * (1 - 10 / 50))
      expect(midway).toBeGreaterThan(length * (1 - 40 / 50))

      await advance(theme.motion.durationShort3)
      expect(arcOffset()).toBeCloseTo(length * (1 - 40 / 50), 3)
    })

    it('holds still under reduced motion: the arc is at its new value on the next frame', async () => {
      jest.useFakeTimers()
      mockReducedMotion = true
      await render(<Ring value={10} />)
      await screen.rerender(<Ring value={40} />)
      await advance(16)

      expect(arcOffset()).toBeCloseTo(
        circumferenceOf(280, 14) * (1 - 40 / 50),
        5,
      )
    })
  })

  describe('right to left', () => {
    it('runs the arc clockwise from twelve, unmirrored, with the words in the layout’s direction', async () => {
      await render(
        <I18nProvider locale="ar-EG">
          <Ring valueLabel="٢٨:٠٠" />
        </I18nProvider>,
      )

      expect(look(drawing()).transform).toEqual([{ rotate: '-90deg' }])
      expect(arc().props.strokeDasharray).toBeDefined()
      expect(screen.getByText('٢٨:٠٠', HIDDEN)).toBeTruthy()
    })
  })

  describe('forced colours, on the web build', () => {
    it.each<[ProgressRingStatus, string]>([
      ['active', 'Highlight'],
      ['paused', 'CanvasText'],
      ['done', 'CanvasText'],
    ])(
      'draws the arc %s in %s, over the track in GrayText',
      async (status, colour) => {
        forceColors()
        await render(<Ring status={status} />)
        await act(async () => {})

        expect(arc().props.stroke).toBe(colour)
        expect(track().props.stroke).toBe('GrayText')
      },
    )

    it('draws the glyph in CanvasText', async () => {
      forceColors()
      await render(<Ring status="paused" statusLabel="Paused" />)
      await act(async () => {})

      expect(glyphs().map((glyph): unknown => glyph.props.color)).toEqual([
        'CanvasText',
      ])
    })
  })

  describe('contrast, read from what is drawn', () => {
    it.each(SCHEMES)(
      'holds the arc to 3:1 on the track and the page, every glyph to 3:1 and every word to 4.5:1 in %s',
      async (_, scheme, productTheme, own) => {
        const { theme: resolved } = scopeFor(scheme, own, productTheme)
        const page = [resolved.colors.paper, resolved.colors.kansoSurface]
        for (const status of STATUSES) {
          // oxlint-disable-next-line no-await-in-loop -- one state after another
          await render(
            <ThemeScope productTheme={productTheme} scheme={scheme} theme={own}>
              <Ring status={status} statusLabel="Label" />
            </ThemeScope>,
          )

          // Count the marks and words before reading them, so a missing one
          // fails.
          const drawn = glyphs()
          expect(drawn).toHaveLength(status === 'active' ? 0 : 1)
          expect(words().map((word): unknown => word.props.children)).toEqual([
            'Label',
            '28:00',
            'Ends 3:00 pm',
          ])
          const stroke: unknown = arc().props.stroke
          for (const ground of [track().props.stroke, ...page]) {
            expect(contrastOf(stroke, ground)).toBeGreaterThanOrEqual(3)
          }
          for (const ground of page) {
            for (const glyph of drawn) {
              expect(
                contrastOf(glyph.props.color, ground),
              ).toBeGreaterThanOrEqual(3)
            }
            for (const word of words()) {
              expect(
                contrastOf(look(word).color, ground),
              ).toBeGreaterThanOrEqual(4.5)
            }
          }
        }
      },
    )
  })
})
