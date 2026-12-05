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
import { StyleSheet } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../tokens/defaults'

import { PlusGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { withOpacity } from '../theme/color'
import { scopeFor } from '../theme/scope'
import { demoProductThemes, demoThemes } from '../theming/themes'
import { EmptyState } from './empty-state'
import { IconButton } from './icon-button'
import { Snackbar } from './snackbar'
import { Tooltip } from './tooltip'

// Snackbar's, Tooltip's and EmptyState's move to Kanso, across the three:
// the pairs they draw in every scheme the library is shown in, the buttons'
// state layers and focus rings included, read off what is drawn rather than
// off the theme. Each component's own suite pins the rest, and what needs
// layout is pinned in Chromium by
// src/components/feedback-layout.browser.test.tsx.

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes, each the `--kui-*` map the Storybook draws, in the
// light scheme and the dark one.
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

// A press with no point on the page, on a button that measures nothing, so
// the ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

const PLUS = <PlusGlyph />

const ADD = { label: 'Label', onPress: () => {} }

// The states a button is drawn in, with the event that brings each on.
type ButtonEvent = 'focus' | 'hoverIn' | 'pressIn' | undefined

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

// A snackbar showing a message with an action and a close button, and a
// failure's glyph where asked.
async function drawnSnackbar(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
  tone?: 'failure',
) {
  const queue = new Snackbar.Queue()
  queue.add('Label', {
    action: { label: 'Undo', onPress() {} },
    showCloseButton: true,
    tone,
  })
  await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      <Snackbar queue={queue} testID="region" />
    </ThemeScope>,
  )
  await act(() => {
    jest.advanceTimersByTime(1000)
  })
}

// The colour a glyph under `node` is drawn in.
function glyphColour(node: TestInstance) {
  const glyph = hosts(node).find((each) => each.props.color !== undefined)
  if (glyph === undefined) {
    throw new Error('expected a glyph')
  }
  return glyph.props.color as unknown
}

// What a button's container is drawn on: its own fill, or the panel's where
// it has none of its own.
function groundOf(button: TestInstance, panel: string): string {
  const fill = look(button).backgroundColor
  return typeof fill === 'string' && fill !== 'transparent'
    ? composite(fill, panel)
    : panel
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

// The snackbar's strip, the region's one child while a message is up.
function stripFill() {
  const region = screen.getByTestId('region')
  const strip = region.children.at(0)
  if (strip === undefined || typeof strip === 'string') {
    throw new TypeError('expected a strip')
  }
  const fill = look(strip).backgroundColor
  if (typeof fill !== 'string') {
    throw new TypeError('expected the strip to be filled')
  }
  return fill
}

// The colour a text is drawn in, read off the host that draws it.
function textColour(text: RegExp | string) {
  return look(screen.getByText(text, { includeHiddenElements: true })).color
}

const STATES: [string, ButtonEvent, object][] = [
  ['at rest', undefined, {}],
  ['hovered', 'hoverIn', {}],
  ['focused', 'focus', {}],
  ['pressed', 'pressIn', PRESS],
]

/**
 * A button's label against what it is drawn on in a state: its ground, with
 * the state's layer laid over it first where the state draws one.
 */
async function labelContrast(
  name: string,
  panel: string,
  event: ButtonEvent,
  args: object,
) {
  const button = screen.getByRole('button', { name })
  const ground = groundOf(button, panel)

  if (event === undefined) {
    return contrastOf(textColour(name), ground)
  }

  await fireEvent(button, event, args)
  await advance()
  const layer = layerOf(button)
  const under = composite(
    withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
    ground,
  )

  return contrastOf(textColour(name), under)
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)(
  'the feedback family in %s',
  (_name, scheme, product, theme) => {
    const { colors } = scopeFor(scheme, theme, product).theme

    describe('Snackbar', () => {
      it('draws its message at 4.5:1 on the ink strip', async () => {
        await drawnSnackbar(scheme, product, theme)

        expect(stripFill()).toBe(colors.ink)
        expect(textColour('Label')).toBe(colors.onInk)
        expect(
          contrastOf(textColour('Label'), stripFill()),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it.each(STATES)(
        'draws its action at 4.5:1 %s',
        async (_state, event, args) => {
          await drawnSnackbar(scheme, product, theme)

          expect(textColour('Undo')).toBe(colors.accentOnInk)
          expect(
            await labelContrast('Undo', stripFill(), event, args),
          ).toBeGreaterThanOrEqual(4.5)
        },
      )

      it.each(STATES)(
        'draws its close glyph at 3:1 %s',
        async (_state, event, args) => {
          await drawnSnackbar(scheme, product, theme)
          const close = screen.getByRole('button', { name: 'Close' })
          let ground = stripFill()
          if (event !== undefined) {
            await fireEvent(close, event, args)
            await advance()
            const layer = layerOf(close)
            ground = composite(
              withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
              ground,
            )
          }

          expect(glyphColour(close)).toBe(colors.onInk)
          expect(contrastOf(glyphColour(close), ground)).toBeGreaterThanOrEqual(
            3,
          )
        },
      )

      it.each(['Undo', 'Close'])(
        'rings a focused %s at 3:1 against the strip',
        async (name) => {
          await drawnSnackbar(scheme, product, theme)
          await fireEvent(screen.getByRole('button', { name }), 'focus', {})
          await advance()
          const ring = look(screen.getByRole('button', { name })).outlineColor

          expect(ring).toBe(colors.accentOnInk)
          expect(contrastOf(ring, stripFill())).toBeGreaterThanOrEqual(3)
        },
      )

      it('draws a failure glyph at 3:1 on the strip', async () => {
        await drawnSnackbar(scheme, product, theme, 'failure')
        const region = screen.getByTestId('region')

        expect(
          contrastOf(glyphColour(region), stripFill()),
        ).toBeGreaterThanOrEqual(3)
      })
    })

    describe('Tooltip', () => {
      it('draws its label at 4.5:1 on ink', async () => {
        await drawn(
          scheme,
          product,
          theme,
          <Tooltip defaultOpen label="Add" testID="tooltip">
            <IconButton aria-label="Add">{PLUS}</IconButton>
          </Tooltip>,
        )
        const fill = look(
          screen.getByTestId('tooltip', { includeHiddenElements: true }),
        ).backgroundColor

        expect(fill).toBe(colors.ink)
        expect(contrastOf(textColour('Add'), fill)).toBeGreaterThanOrEqual(4.5)
      })
    })

    describe('EmptyState', () => {
      const page = colors.paper

      it('draws its title and line at 4.5:1 on the paper', async () => {
        await drawn(
          scheme,
          product,
          theme,
          <EmptyState
            action={ADD}
            description="Supporting line"
            title="Headline"
          />,
        )

        for (const text of ['Headline', 'Supporting line']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      describe.each(['first', 'status'] as const)('the %s button', (kind) => {
        it.each(STATES)(
          'draws its label at 4.5:1 %s',
          async (_state, event, args) => {
            await drawn(
              scheme,
              product,
              theme,
              <EmptyState
                action={ADD}
                description="Supporting line"
                kind={kind}
                title="Headline"
              />,
            )

            expect(
              await labelContrast('Label', page, event, args),
            ).toBeGreaterThanOrEqual(4.5)
          },
        )
      })

      it('draws the row glyph and the check at 3:1', async () => {
        await drawn(
          scheme,
          product,
          theme,
          <>
            <EmptyState
              description="Supporting line"
              size="inline"
              testID="row"
            />
            <EmptyState
              description="Supporting line"
              kind="done"
              testID="done"
            />
          </>,
        )

        expect(
          contrastOf(glyphColour(screen.getByTestId('done')), page),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(colors.ink, composite(colors.container, page)),
        ).toBeGreaterThanOrEqual(3)
      })
    })
  },
)
