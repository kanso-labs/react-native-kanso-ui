import type { ReactElement } from 'react'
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
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Platform, StyleSheet } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { KuiTheme, ProductTheme, Scheme } from '../tokens/defaults'
import type { StatusMarkSize, StatusMarkState } from './status-mark'

import { CheckGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { withOpacity } from '../theme/color'
import { scopeFor } from '../theme/scope'
import { demoProductThemes, demoThemes } from '../theming/themes'
import { InlineAlert } from './inline-alert'
import { LoadingIndicator } from './loading-indicator'
import { Meter } from './meter'
import { ProgressIndicator } from './progress-indicator'
import { StatusMark } from './status-mark'

// The status family's move to Kanso, across the family: the pairs it draws
// in every scheme the library is shown in, the action's state layers
// included, read off what is drawn rather than off the theme; what reduced
// motion leaves of a wait; and what forced colours keep. Each component's
// own suite pins the rest, and what needs layout is pinned in Chromium by
// src/components/status-layout.browser.test.tsx.

// What the next indicator the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// An svg shape drawn as a plain element, so its fill and stroke read as
// written; react-native-svg's own hand the native side a number.
jest.mock('react-native-svg', () => {
  const { Component, createElement } =
    jest.requireActual<typeof import('react')>('react')

  function plain(name: string) {
    return class extends Component {
      render() {
        return createElement(name, this.props)
      }

      setNativeProps() {}
    }
  }

  return {
    __esModule: true,
    ...jest.requireActual<object>('react-native-svg'),
    Circle: plain('Circle'),
    Line: plain('Line'),
    Path: plain('Path'),
    Rect: plain('Rect'),
  }
})

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes, each the `--kui-*` map the Storybook draws.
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

const TONES = ['caution', 'critical', 'info', 'positive'] as const

// A glyph of the call site's, for a mark with none of its own.
const CHECK = <CheckGlyph />

const MARK_STATES = [
  'caution',
  'done',
  'late',
  'missed',
  'next',
  'now',
  'skipped',
] as const

const RETRY = { label: 'Try again' }

// A press with no point on the page, on a button that measures nothing, so
// the ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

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

async function drawn(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
  element: ReactElement,
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      {element}
    </ThemeScope>,
  )
  await advance()
}

// The first host drawn with a background of `colour`.
function filled(colour: string, under?: TestInstance): TestInstance {
  const found = hosts(under).find(
    (node) => look(node).backgroundColor === colour,
  )
  if (found === undefined) {
    throw new Error(`expected a view filled with ${colour}`)
  }
  return found
}

// The colour of the svg a glyph draws in, under `under` or anywhere.
function glyphColours(under?: TestInstance): unknown[] {
  return hosts(under)
    .filter((node) => node.type === 'RNSVGSvgView')
    .map((node): unknown => node.props.color)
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

// The status mark's own colour, as drawn: its fill, its border, or the
// stroke of the outline an svg draws inside it.
function markColour(): unknown {
  const style = markOf()
  const drawnOutline = hosts(screen.getByTestId('status')).find(
    (node) => node.type === 'Rect' && node.props.fill === 'none',
  )
  return (
    style.backgroundColor ?? style.borderColor ?? drawnOutline?.props.stroke
  )
}

// The look of the status mark, the hidden view inside the row.
function markOf(): TextStyle & ViewStyle {
  const mark = hosts(screen.getByTestId('status')).find(
    (node) => node.props['aria-hidden'] === true,
  )
  return look(mark ?? { props: {} })
}

// The fill of each of a segmented meter's segments, in order: the track's
// children, the views that grow to share it.
function segmentFills(): string[] {
  const track = hosts().find(
    (node) =>
      node.children.length > 1 &&
      node.children.every(
        (child) => typeof child !== 'string' && look(child).flexGrow === 1,
      ),
  )
  if (track === undefined) {
    throw new Error('expected a segmented track')
  }
  return track.children.map((child) =>
    typeof child === 'string' ? '' : String(look(child).backgroundColor),
  )
}

// What each svg shape of a kind draws in: its fill or its stroke.
function shapes(type: string, paint: 'fill' | 'stroke'): unknown[] {
  return hosts()
    .filter((node) => node.type === type)
    .map((node): unknown => node.props[paint])
}

function stubForcedColours(matches = true) {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({
      addEventListener: () => undefined,
      matches,
      removeEventListener: () => undefined,
    }),
  })
}

// The colour a text is drawn in, read off the host that draws it.
function textColour(text: RegExp | string) {
  return look(screen.getByText(text, { includeHiddenElements: true })).color
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)(
  'the status family in %s',
  (_name, scheme, product, theme) => {
    const { colors, stateLayerOpacity } = scopeFor(scheme, theme, product).theme
    const page = colors.paper

    describe('text, 4.5:1 against what it sits on', () => {
      it("draws a meter's label, value and caption on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <Meter caption="Supporting line" label="Label" value={40} />,
        )

        for (const text of ['Label', '40%', 'Supporting line']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it("draws a late meter's figures and its own caution caption on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
        )

        expect(textColour('1 late')).toBe(colors.caution)
        for (const text of ['Label', '2/4', '1 late']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it("draws a progress indicator's label and value on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <ProgressIndicator label="Label" showValue value={40} />,
        )

        for (const text of ['Label', '40%']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it.each(TONES)(
        "draws a %s inline alert's lead and detail on its fill",
        async (tone) => {
          await drawn(
            scheme,
            product,
            theme,
            <InlineAlert testID="alert" title="Late" tone={tone}>
              Supporting line.
            </InlineAlert>,
          )
          const fill = look(screen.getByTestId('alert')).backgroundColor

          expect(
            contrastOf(textColour(/Supporting line/u), fill),
          ).toBeGreaterThanOrEqual(4.5)
        },
      )

      it("draws an inline alert's action label on its button, at rest and pressed", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <InlineAlert action={RETRY} tone="critical">
            Supporting line.
          </InlineAlert>,
        )
        const button = screen.getByRole('button', { name: 'Try again' })
        const container = look(button).backgroundColor

        expect(
          contrastOf(textColour('Try again'), container),
        ).toBeGreaterThanOrEqual(4.5)

        await fireEvent(button, 'pressIn', PRESS)
        await advance()
        const layer = layerOf(button)
        const pressed = composite(
          withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
          composite(container, page),
        )

        expect(Number(layer.opacity)).toBeCloseTo(
          stateLayerOpacity.kansoPressed,
          5,
        )
        expect(
          contrastOf(textColour('Try again'), pressed),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it("draws a status mark's label on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <StatusMark state="late">First item · late</StatusMark>,
        )

        expect(
          contrastOf(textColour('First item · late'), page),
        ).toBeGreaterThanOrEqual(4.5)
      })
    })

    describe('graphics, 3:1 against what they sit on', () => {
      it.each(['accent', 'ink', 'negative', 'positive'] as const)(
        "draws a %s meter's fill and glyph on the paper",
        async (tone) => {
          await drawn(
            scheme,
            product,
            theme,
            <Meter label="Label" tone={tone} value={40} />,
          )

          expect(
            contrastOf(look(filled(colors[tone])).backgroundColor, page),
          ).toBeGreaterThanOrEqual(3)
          for (const colour of glyphColours()) {
            expect(contrastOf(colour, page)).toBeGreaterThanOrEqual(3)
          }
        },
      )

      // A done segment says how far a count has come, so it stands apart
      // from an empty one beside it and from the paper.
      it.each(['accent', 'ink', 'negative', 'positive'] as const)(
        'draws a done %s segment apart from an empty one and the paper',
        async (tone) => {
          await drawn(
            scheme,
            product,
            theme,
            <Meter
              label="Label"
              maxValue={4}
              segments={4}
              tone={tone}
              value={2}
            />,
          )
          const [done, , , empty] = segmentFills()

          expect(done).toBe(colors[tone])
          expect(empty).toBe(colors.container)
          expect(contrastOf(done, empty)).toBeGreaterThanOrEqual(3)
          expect(contrastOf(done, page)).toBeGreaterThanOrEqual(3)
        },
      )

      it("draws a late segment's caution stripe apart from an empty segment", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
        )
        const [, , , empty] = segmentFills()
        // The stripe: the pattern's half-width rect, drawn over its ground.
        const stripes = hosts()
          .filter(
            (node) =>
              node.type === 'Rect' &&
              Number(node.props.width) < Number(node.props.height),
          )
          .map((node): unknown => node.props.fill)

        expect(empty).toBe(colors.container)
        expect(stripes.length).toBeGreaterThan(0)
        for (const stripe of stripes) {
          expect(contrastOf(stripe, empty)).toBeGreaterThanOrEqual(3)
        }
      })

      it("draws a late segment's hatch on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
        )
        const stripes = shapes('Rect', 'fill').filter(
          (fill) => typeof fill === 'string' && !fill.startsWith('url('),
        )

        expect(stripes).toContain(colors.caution)
        expect(contrastOf(colors.caution, page)).toBeGreaterThanOrEqual(3)
      })

      it('draws a target marker against the fill and the track it crosses', async () => {
        await drawn(
          scheme,
          product,
          theme,
          <>
            <Meter label="Label" target={50} tone="ink" value={64} />
            <Meter label="Label" target={80} value={64} />
            <Meter label="Label" target={64} value={64} />
            <Meter label="Label" target={100} value={100} />
          </>,
        )
        const markers = hosts()
          .map((node) => look(node))
          .filter((style) => style.width === 2 && style.start !== undefined)

        // A target at the value lies wholly inside the fill's end, a full
        // one included, so each is drawn against one ground.
        expect(
          markers.map((style) => [style.backgroundColor, style.marginStart]),
        ).toEqual([
          [colors.onInk, -1],
          [colors.ink, -1],
          [colors.onAccent, -2],
          [colors.onAccent, -2],
        ])
        // Against the fill each marker on it touches, not only against the
        // track: a marker at the value in `ink` beside an `ink` or `accent`
        // fill is 1:1 against it, which this would have caught.
        for (const [style, fill] of [
          [markers[0], colors.ink],
          [markers[2], colors.accent],
          [markers[3], colors.accent],
        ] as const) {
          expect(
            contrastOf(style.backgroundColor, fill),
          ).toBeGreaterThanOrEqual(3)
        }
        expect(contrastOf(colors.onInk, colors.ink)).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(colors.onAccent, colors.accent),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(colors.ink, composite(colors.container, page)),
        ).toBeGreaterThanOrEqual(3)
      })

      it("draws a progress indicator's bar and ring on the paper", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <>
            <ProgressIndicator aria-label="Label" value={40} />
            <ProgressIndicator
              aria-label="Label"
              value={40}
              variant="circular"
            />
          </>,
        )
        const [, arc] = shapes('Path', 'stroke')

        expect(
          contrastOf(look(filled(colors.accent)).backgroundColor, page),
        ).toBeGreaterThanOrEqual(3)
        expect(arc).toBe(colors.accent)
        expect(contrastOf(arc, page)).toBeGreaterThanOrEqual(3)
      })

      // Under reduced motion the still bar is all a sighted reader sees of
      // the wait, so it is held to a graphic's 3:1 against the page, over
      // the track it lies on.
      it('draws the still bar under reduced motion at 3:1 on the paper', async () => {
        mockReducedMotion = true
        await drawn(
          scheme,
          product,
          theme,
          <ProgressIndicator aria-label="Label" isIndeterminate />,
        )
        const track = look(filled(colors.container)).backgroundColor
        const bar = filled(colors.accent)
        const seen = composite(
          withOpacity(colors.accent, Number(getAnimatedStyle(bar).opacity)),
          composite(track, page),
        )

        expect(getAnimatedStyle(bar)).toMatchObject({
          opacity: 0.66,
          width: '100%',
        })
        expect(contrastOf(seen, page)).toBeGreaterThanOrEqual(3)
      })

      it("draws a loading indicator's shape on the paper and on its disc", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <>
            <LoadingIndicator aria-label="Label" />
            <LoadingIndicator aria-label="Label" contained />
          </>,
        )
        const [bare, contained] = shapes('Path', 'fill')

        expect(bare).toBe(colors.accent)
        expect(contrastOf(bare, page)).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(contained, composite(colors.container, page)),
        ).toBeGreaterThanOrEqual(3)
      })

      it.each(TONES)(
        "draws a %s inline alert's icon on its fill",
        async (tone) => {
          await drawn(
            scheme,
            product,
            theme,
            <InlineAlert testID="alert" tone={tone}>
              Supporting line.
            </InlineAlert>,
          )
          const alert = screen.getByTestId('alert')
          const [icon] = glyphColours(alert)

          expect(
            contrastOf(icon, look(alert).backgroundColor),
          ).toBeGreaterThanOrEqual(3)
        },
      )

      it("draws an inline alert's action button apart from the alert's fill", async () => {
        await drawn(
          scheme,
          product,
          theme,
          <InlineAlert action={RETRY} testID="alert" tone="info">
            Supporting line.
          </InlineAlert>,
        )
        const fill = composite(
          look(screen.getByTestId('alert')).backgroundColor,
          page,
        )
        const button = look(screen.getByRole('button', { name: 'Try again' }))

        expect(contrastOf(button.backgroundColor, fill)).toBeGreaterThanOrEqual(
          3,
        )
      })

      // Read off what is drawn: a fill, a border, or the outline an svg
      // draws, for every state at a row's size and at the glyph's.
      it.each(
        (['md', 'xl'] as const).flatMap((size) =>
          MARK_STATES.map((state) => [state, size] as const),
        ),
      )('draws a %s status mark at %s on the paper', async (state, size) => {
        await drawn(
          scheme,
          product,
          theme,
          <StatusMark size={size} state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(contrastOf(markColour(), page)).toBeGreaterThanOrEqual(3)
      })

      // Each glyph against what it sits on: the fill of a filled mark, and
      // the paper inside an outline. `now` and `caution` have none of their
      // own, so a call site's stands in, as it does for next.
      it.each(MARK_STATES.filter((state) => state !== 'late'))(
        "draws a %s status mark's glyph at xl on what it sits on",
        async (state) => {
          await drawn(
            scheme,
            product,
            theme,
            <StatusMark
              glyph={
                state === 'now' || state === 'caution' || state === 'next'
                  ? CHECK
                  : undefined
              }
              size="xl"
              state={state}
              testID="status"
            >
              First item
            </StatusMark>,
          )
          const ground = markOf().backgroundColor ?? page
          const glyphs = glyphColours(screen.getByTestId('status')).filter(
            (colour) => colour !== undefined,
          )

          expect(glyphs).toHaveLength(1)
          for (const colour of glyphs) {
            expect(contrastOf(colour, ground)).toBeGreaterThanOrEqual(3)
          }
        },
      )
    })
  },
)

describe('the status family under forced colours on the web', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web')
    stubForcedColours()
  })

  it('edges an inline alert where its fill is painted over', async () => {
    await render(
      <InlineAlert testID="alert" tone="caution">
        Supporting line.
      </InlineAlert>,
    )
    await advance()

    expect(look(screen.getByTestId('alert'))).toMatchObject({
      borderWidth: 1,
      paddingEnd: 15,
      paddingTop: 11,
    })
  })

  it('draws a filled status mark as a border reaching its middle', async () => {
    await render(
      <StatusMark state="now" testID="status">
        First item
      </StatusMark>,
    )
    await advance()
    const mark = hosts(screen.getByTestId('status')).find(
      (node) => node.props['aria-hidden'] === true,
    ) ?? { props: {} }

    expect(look(mark)).toMatchObject({
      borderColor: 'Highlight',
      borderWidth: 5,
      height: 10,
    })
    expect(look(mark).backgroundColor).toBeUndefined()
  })

  it.each(['done', 'caution'] satisfies StatusMarkState[])(
    'leaves a filled %s status mark to the mode, not in Highlight',
    async (state) => {
      await render(<StatusMark state={state} testID="status" />)
      await advance()
      const mark = hosts(screen.getByTestId('status')).find(
        (node) => node.props['aria-hidden'] === true,
      ) ?? { props: {} }

      expect(look(mark).borderColor).not.toBe('Highlight')
      expect(look(mark).borderWidth).toBe(5)
    },
  )

  it.each([
    ['late', 'md', 'CanvasText', ['Canvas', 'CanvasText']],
    ['missed', 'md', 'CanvasText', []],
    ['skipped', 'md', 'GrayText', []],
    ['late', 'xl', 'CanvasText', ['Canvas', 'CanvasText']],
    ['missed', 'xl', 'CanvasText', []],
    ['skipped', 'xl', 'GrayText', []],
  ] satisfies [StatusMarkState, StatusMarkSize, string, string[]][])(
    "draws a %s status mark's outline, stroke and hatch at %s in the mode's own colours",
    async (state, size, edge, stripes) => {
      await render(<StatusMark size={size} state={state} testID="status" />)
      await advance()

      expect(
        shapes('Rect', 'fill').filter(
          (fill) =>
            typeof fill === 'string' &&
            !fill.startsWith('url(') &&
            fill !== 'none',
        ),
      ).toEqual(stripes)
      expect(
        [...shapes('Rect', 'stroke'), ...shapes('Line', 'stroke')].filter(
          (stroke) => stroke !== undefined,
        ),
      ).toEqual(state === 'late' || size === 'xl' ? [edge] : [edge, edge])
    },
  )

  it.each([
    ['done', 'Canvas'],
    ['caution', 'Canvas'],
    ['now', 'HighlightText'],
    ['next', 'CanvasText'],
    ['missed', 'CanvasText'],
    ['skipped', 'GrayText'],
  ] satisfies [StatusMarkState, string][])(
    "draws a %s status mark's glyph in the mode's own %s",
    async (state, colour) => {
      await render(
        <StatusMark glyph={CHECK} size="xl" state={state} testID="status" />,
      )
      await advance()

      expect(
        glyphColours(screen.getByTestId('status')).filter(
          (each) => each !== undefined,
        ),
      ).toEqual([colour])
    },
  )

  it("redraws a late segment's hatch in the mode's own colours", async () => {
    await render(
      <Meter label="Label" late={1} maxValue={4} segments={4} value={2} />,
    )
    await advance()
    const stripes = shapes('Rect', 'fill').filter(
      (fill) => typeof fill !== 'string' || !fill.startsWith('url('),
    )

    expect(stripes).toEqual(['Canvas', 'CanvasText'])
  })

  it('keeps every fill as it is when the browser says no', async () => {
    stubForcedColours(false)
    await render(
      <>
        <InlineAlert testID="alert">Supporting line.</InlineAlert>
        <StatusMark testID="status">First item</StatusMark>
      </>,
    )
    await advance()

    expect(look(screen.getByTestId('alert')).borderWidth).toBeUndefined()
    expect(
      hosts(screen.getByTestId('status')).every(
        (node) => look(node).borderWidth === undefined,
      ),
    ).toBe(true)
  })
})
