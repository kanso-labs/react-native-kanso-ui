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
import { AppBar } from './app-bar'
import { Breadcrumbs } from './breadcrumbs'
import { Tabs } from './tabs'

// AppBar's, Breadcrumbs' and Tabs' move to Kanso, across the three: the
// pairs they draw in every scheme the library is shown in, the tabs' state
// layers and focus ring included, read off what is drawn rather than off the
// theme. Each component's own suite pins the rest, and what needs layout is
// pinned in Chromium by src/components/navigation-layout.browser.test.tsx.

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

// A press with no point on the page, on a button that measures nothing, so
// the ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

const PLUS = <PlusGlyph />

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

// The states a button is drawn in, with the event that brings each on.
type PressEvent = 'focus' | 'hoverIn' | 'pressIn' | undefined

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

// The colour a glyph under `node` is drawn in.
function glyphColour(node: TestInstance) {
  const glyph = hosts(node).find((each) => each.props.color !== undefined)
  if (glyph === undefined) {
    throw new Error('expected a glyph')
  }
  return glyph.props.color as unknown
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

// The colour a text is drawn in, read off the host that draws it, or off
// the nearest text around it that sets one, which a nested text inherits.
function textColour(text: RegExp | string) {
  let node: null | TestInstance = screen.getByText(text, {
    includeHiddenElements: true,
  })
  while (node !== null) {
    const { color } = look(node)
    if (color !== undefined) {
      return color
    }
    node = node.parent
  }
  return undefined
}

const STATES: [string, PressEvent, object][] = [
  ['at rest', undefined, {}],
  ['hovered', 'hoverIn', {}],
  ['focused', 'focus', {}],
  ['pressed', 'pressIn', PRESS],
]

// The bar at its medium size, with a kicker, a subtitle and a leading glyph.
async function drawnBar(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <AppBar
      headline="Headline"
      kicker="Label"
      leading={PLUS}
      size="md"
      subtitle="Supporting line"
      testID="bar"
    />,
  )
}

async function drawnTabs(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <Tabs defaultSelectedKey="first">
      <Tabs.List aria-label="Sections" testID="list">
        <Tabs.Tab icon={PLUS} id="first">
          First item
        </Tabs.Tab>
        <Tabs.Tab icon={PLUS} id="second">
          Second item
        </Tabs.Tab>
      </Tabs.List>
    </Tabs>,
  )
  for (const [index, name] of ['First item', 'Second item'].entries()) {
    const tab = screen.getByRole('tab', { name })
    // oxlint-disable-next-line no-await-in-loop -- each layout is an act of its own
    await fireEvent(tab, 'layout', {
      nativeEvent: { layout: { height: 48, width: 120, x: index * 128, y: 0 } },
    })
    const label = tab.children.at(-1)
    if (label === undefined || typeof label === 'string') {
      throw new TypeError('expected a label view')
    }
    // oxlint-disable-next-line no-await-in-loop -- see above
    await fireEvent(label, 'layout', {
      nativeEvent: { layout: { height: 20, width: 80, x: 8, y: 14 } },
    })
  }
}

// A trail of one link and the page you are on.
async function drawnTrail(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <Breadcrumbs aria-label="Label">
      <Breadcrumbs.Item href="/first">First item</Breadcrumbs.Item>
      <Breadcrumbs.Item>Second item</Breadcrumbs.Item>
    </Breadcrumbs>,
  )
}

// What a tab is drawn on in a state: the page, with the state's layer laid
// over it first where the state draws one.
async function tabGround(
  name: string,
  page: string,
  event: PressEvent,
  args: object,
) {
  if (event === undefined) {
    return page
  }
  const tab = screen.getByRole('tab', { name })
  await fireEvent(tab, event, args)
  await advance()
  const layer = layerOf(tab)
  return composite(
    withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
    page,
  )
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)(
  'the navigation family in %s',
  (_name, scheme, product, theme) => {
    const { colors } = scopeFor(scheme, theme, product).theme
    const page = colors.paper

    describe('AppBar', () => {
      it('is drawn on the paper', async () => {
        await drawnBar(scheme, product, theme)

        expect(look(screen.getByTestId('bar')).backgroundColor).toBe(page)
      })

      it('draws its headline, kicker and subtitle at 4.5:1 on the paper', async () => {
        await drawnBar(scheme, product, theme)

        for (const text of ['Headline', 'Label', 'Supporting line']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      it('draws a slot’s glyph at 3:1 on the paper', async () => {
        await drawnBar(scheme, product, theme)

        expect(
          contrastOf(glyphColour(screen.getByTestId('bar')), page),
        ).toBeGreaterThanOrEqual(3)
      })
    })

    describe('Breadcrumbs', () => {
      it('draws a link and the current page at 4.5:1 on the paper', async () => {
        await drawnTrail(scheme, product, theme)

        expect(textColour('First item')).toBe(colors.inkMuted)
        expect(textColour('Second item')).toBe(colors.ink)
        for (const text of ['First item', 'Second item']) {
          expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
        }
      })

      // The underline is what tells a link from the page it sits beside, so
      // it holds the 3:1 a part of a control needs.
      it('underlines a link in the outline role, at 3:1 on the paper', async () => {
        await drawnTrail(scheme, product, theme)
        const link = look(
          screen.getByText('First item', { includeHiddenElements: true }),
        )

        expect(link.textDecorationLine).toBe('underline')
        expect(link.textDecorationColor).toBe(colors.outline)
        expect(
          contrastOf(link.textDecorationColor, page),
        ).toBeGreaterThanOrEqual(3)
      })
    })

    describe('Tabs', () => {
      describe.each(['First item', 'Second item'])('the %s tab', (name) => {
        it.each(STATES)(
          'draws its label at 4.5:1 %s',
          async (_state, event, args) => {
            await drawnTabs(scheme, product, theme)
            const ground = await tabGround(name, page, event, args)

            expect(contrastOf(textColour(name), ground)).toBeGreaterThanOrEqual(
              4.5,
            )
          },
        )

        it.each(STATES)(
          'draws its icon at 3:1 %s',
          async (_state, event, args) => {
            await drawnTabs(scheme, product, theme)
            const ground = await tabGround(name, page, event, args)

            expect(
              contrastOf(
                glyphColour(screen.getByRole('tab', { name })),
                ground,
              ),
            ).toBeGreaterThanOrEqual(3)
          },
        )
      })

      it('draws the indicator in ink at 3:1 on the paper', async () => {
        await drawnTabs(scheme, product, theme)
        const indicator = screen.getByTestId('tabs-indicator')

        expect(look(indicator).backgroundColor).toBe(colors.ink)
        expect(
          contrastOf(look(indicator).backgroundColor, page),
        ).toBeGreaterThanOrEqual(3)
      })

      it('rings a focused tab at 3:1 against the paper', async () => {
        await drawnTabs(scheme, product, theme)
        const tab = screen.getByRole('tab', { name: 'Second item' })
        await fireEvent(tab, 'focus', {})
        await advance()
        const ring = look(
          screen.getByRole('tab', { name: 'Second item' }),
        ).outlineColor

        expect(ring).toBe(colors.focusRing)
        expect(contrastOf(ring, page)).toBeGreaterThanOrEqual(3)
      })
    })
  },
)
