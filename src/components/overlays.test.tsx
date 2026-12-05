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
import { Dimensions, StyleSheet } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../tokens/defaults'

import { CloseGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { withOpacity } from '../theme/color'
import { scopeFor } from '../theme/scope'
import { demoProductThemes, demoThemes } from '../theming/themes'
import { Button } from './button'
import { Dialog } from './dialog'
import { IconButton } from './icon-button'
import { Sheet } from './sheet'

// Dialog's and Sheet's move to Kanso, across the two: the pairs they draw in
// every scheme the library is shown in, the buttons' state layers and focus
// rings included, read off what is drawn rather than off the theme. Each
// component's own suite pins the rest, and what needs layout is pinned in
// Chromium by src/components/overlays-layout.browser.test.tsx.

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

const CLOSE = <CloseGlyph />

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

// The panel's fill, read off the container `testID` names.
function panelFill() {
  const fill = look(
    screen.getByTestId('panel', { includeHiddenElements: true }),
  ).backgroundColor
  if (typeof fill !== 'string') {
    throw new TypeError('expected the panel to be filled')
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
  'the overlays in %s',
  (_name, scheme, product, theme) => {
    const { colors } = scopeFor(scheme, theme, product).theme

    describe('Dialog', () => {
      const question = (
        <Dialog.Content defaultOpen role="alertdialog" testID="panel">
          <Dialog.Header>
            <Dialog.Title>Headline</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>Supporting line</Dialog.Body>
          <Dialog.Footer>
            <Button variant="text">Cancel</Button>
            <Button>Confirm</Button>
            <Button variant="critical">Delete</Button>
          </Dialog.Footer>
        </Dialog.Content>
      )

      it('draws on Kanso’s surface', async () => {
        await drawn(scheme, product, theme, question)

        expect(panelFill()).toBe(colors.kansoSurface)
      })

      it('draws its title and body at 4.5:1 on the surface', async () => {
        await drawn(scheme, product, theme, question)
        const panel = panelFill()

        expect(textColour('Headline')).toBe(colors.ink)
        expect(textColour('Supporting line')).toBe(colors.inkMuted)
        for (const text of ['Headline', 'Supporting line']) {
          expect(contrastOf(textColour(text), panel)).toBeGreaterThanOrEqual(
            4.5,
          )
        }
      })

      describe.each(['Cancel', 'Confirm', 'Delete'])('%s', (name) => {
        it.each(STATES)(
          'draws its label at 4.5:1 %s',
          async (_state, event, args) => {
            await drawn(scheme, product, theme, question)

            expect(
              await labelContrast(name, panelFill(), event, args),
            ).toBeGreaterThanOrEqual(4.5)
          },
        )
      })

      it('rings a focused answer at 3:1 against the surface', async () => {
        await drawn(scheme, product, theme, question)
        const button = screen.getByRole('button', { name: 'Cancel' })

        await fireEvent(button, 'focus', {})
        await advance()

        expect(look(button).outlineColor).toBe(colors.focusRing)
        expect(
          contrastOf(look(button).outlineColor, panelFill()),
        ).toBeGreaterThanOrEqual(3)
      })
    })

    describe('Sheet', () => {
      // A phone held upright, where the sheet is a bottom sheet with its
      // handle.
      const initial = {
        screen: Dimensions.get('screen'),
        window: Dimensions.get('window'),
      }

      beforeEach(() => {
        Dimensions.set({
          ...initial,
          window: { ...initial.window, height: 800, width: 412 },
        })
      })

      afterEach(() => {
        Dimensions.set(initial)
      })

      const task = (
        <Sheet.Content defaultOpen testID="panel">
          <Sheet.Handle />
          <Sheet.Header>
            <Sheet.Title>Headline</Sheet.Title>
            <IconButton aria-label="Close" slot="close">
              {CLOSE}
            </IconButton>
          </Sheet.Header>
          <Sheet.Body>Supporting line</Sheet.Body>
          <Sheet.Footer>
            <Button>Confirm</Button>
          </Sheet.Footer>
        </Sheet.Content>
      )

      it('draws on Kanso’s surface', async () => {
        await drawn(scheme, product, theme, task)

        expect(panelFill()).toBe(colors.kansoSurface)
      })

      it('draws its title and body at 4.5:1 on the surface', async () => {
        await drawn(scheme, product, theme, task)
        const panel = panelFill()

        expect(textColour('Headline')).toBe(colors.ink)
        for (const text of ['Headline', 'Supporting line']) {
          expect(contrastOf(textColour(text), panel)).toBeGreaterThanOrEqual(
            4.5,
          )
        }
      })

      it('draws its handle in outline, at 3:1 on the surface', async () => {
        await drawn(scheme, product, theme, task)
        const bar = hosts().find(
          (node) =>
            look(node).width === 36 &&
            look(node).height === 4 &&
            look(node).backgroundColor !== undefined,
        )
        if (bar === undefined) {
          throw new Error('expected the handle’s bar')
        }

        expect(look(bar).backgroundColor).toBe(colors.outline)
        expect(
          contrastOf(look(bar).backgroundColor, panelFill()),
        ).toBeGreaterThanOrEqual(3)
      })

      it.each(STATES)(
        'draws its main action’s label at 4.5:1 %s',
        async (_state, event, args) => {
          await drawn(scheme, product, theme, task)

          expect(
            await labelContrast('Confirm', panelFill(), event, args),
          ).toBeGreaterThanOrEqual(4.5)
        },
      )

      it('draws Close’s icon at 3:1 on the surface', async () => {
        await drawn(scheme, product, theme, task)
        const close = screen.getByRole('button', { name: 'Close' })
        const icons = hosts(close)
          .filter((node) => node.type === 'RNSVGSvgView')
          .map((node): unknown => node.props.color)

        expect(icons.length).toBeGreaterThan(0)
        for (const icon of icons) {
          expect(contrastOf(icon, panelFill())).toBeGreaterThanOrEqual(3)
        }
      })
    })
  },
)
