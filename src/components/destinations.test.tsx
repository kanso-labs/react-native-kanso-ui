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
import { Button } from './button'
import { Menu } from './menu'
import { NavigationBar } from './navigation-bar'
import { NavigationPane } from './navigation-pane'

// Menu's, NavigationBar's and NavigationPane's move to Kanso, across the
// three: the pairs they draw in every scheme the library is shown in, the
// state layers and the focus ring included, and the ground a badge is
// handed, read off what is drawn rather than off the theme. Each
// component's own suite pins the rest, and what needs layout is pinned in
// Chromium by src/components/destinations-layout.browser.test.tsx.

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

// A press with no point on the page, on a control that measures nothing, so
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

// The states a destination is drawn in, with the event that brings each on.
type PressEvent = 'focus' | 'hoverIn' | 'pressIn' | undefined

const STATES: [string, PressEvent, object][] = [
  ['at rest', undefined, {}],
  ['hovered', 'hoverIn', {}],
  ['focused', 'focus', {}],
  ['pressed', 'pressIn', PRESS],
]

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

// A bar of two destinations, the second current, a count on the first and
// the dot on the second.
async function drawnBar(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <NavigationBar selectedRoute="/second" testID="bar">
      <NavigationBar.Item badge={3} href="/first" icon={PLUS}>
        First item
      </NavigationBar.Item>
      <NavigationBar.Item badge href="/second" icon={PLUS}>
        Second item
      </NavigationBar.Item>
    </NavigationBar>,
  )
}

// An open menu of an item, a critical item and a section.
async function drawnMenu(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <Menu defaultOpen>
      <Button>Open</Button>
      <Menu.Content testID="panel">
        <Menu.Item id="first" leading={PLUS}>
          First item
        </Menu.Item>
        <Menu.Separator />
        <Menu.Item id="second" isCritical leading={PLUS}>
          Second item
        </Menu.Item>
        <Menu.Section header="Headline">
          <Menu.Item id="third">Third item</Menu.Item>
        </Menu.Section>
      </Menu.Content>
    </Menu>,
  )
}

// A pane of two rows, the first current with the dot, the second with a
// count, and a section of one row ending in a figure.
async function drawnPane(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
) {
  await drawn(
    scheme,
    product,
    theme,
    <NavigationPane aria-label="Label" selectedRoute="/first" testID="pane">
      <NavigationPane.Item badge href="/first" icon={PLUS}>
        First item
      </NavigationPane.Item>
      <NavigationPane.Item badge={3} href="/second" icon={PLUS}>
        Second item
      </NavigationPane.Item>
      <NavigationPane.Section title="Headline">
        <NavigationPane.Item href="/third" icon={PLUS} trailing="+01">
          Third item
        </NavigationPane.Item>
      </NavigationPane.Section>
    </NavigationPane>,
  )
}

// What a control is drawn on in a state: its ground, with the state's layer
// laid over it first where the state draws one. The layer is read off what
// `under` holds, the control itself or its pill.
async function engagedGround(
  control: TestInstance,
  ground: string,
  event: PressEvent,
  args: object,
  under: () => TestInstance = () => control,
) {
  if (event === undefined) {
    return ground
  }
  await fireEvent(control, event, args)
  await advance()
  const layer = layerOf(under())
  return composite(
    withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
    ground,
  )
}

// The first badge mark under `node`.
function firstMark(node: TestInstance) {
  const mark = marksIn(node).at(0)
  if (mark === undefined) {
    throw new Error('expected a badge')
  }
  return mark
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
// background and an opacity of its own, other than a fill at rest.
function layerOf(pressable: TestInstance): TextStyle & ViewStyle {
  const layer = hosts(pressable)
    .filter((node) => node.props.testID !== 'navigation-fill')
    .map((node) => look(node))
    .find(
      (style) =>
        style.backgroundColor !== undefined &&
        typeof style.opacity === 'number' &&
        style.opacity > 0,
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

// The marks of the badges under `node`, the views hidden from a screen
// reader with a fill of their own.
function marksIn(node: TestInstance) {
  return hosts(node).filter(
    (each) =>
      each.props['aria-hidden'] === true &&
      look(each).backgroundColor !== undefined,
  )
}

// The pill a bar destination holds its icon in, after its label.
function pillOf(name: string) {
  const pill = screen.getByRole('tab', { name }).children.at(-1)
  if (pill === undefined || typeof pill === 'string') {
    throw new TypeError('expected the pill')
  }
  return pill
}

// The ring a mark wears, read off its box shadow, `0 0 0 2px <colour>`.
function ringOf(mark: TestInstance) {
  const shadow = look(mark).boxShadow
  return typeof shadow === 'string'
    ? shadow.replace(/^0 0 0 2px /u, '')
    : undefined
}

// A pane row by the label its name starts with: the name goes on with the
// row's count and figure.
function startingWith(label: string) {
  return new RegExp(`^${label}(?: |$)`, 'u')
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

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)(
  'the navigation destinations in %s',
  (_name, scheme, product, theme) => {
    const { colors } = scopeFor(scheme, theme, product).theme
    const page = colors.paper
    const surface = colors.kansoSurface

    describe('NavigationBar', () => {
      it('is drawn on Kanso’s surface', async () => {
        await drawnBar(scheme, product, theme)

        expect(look(screen.getByTestId('bar')).backgroundColor).toBe(surface)
      })

      describe.each([
        ['the destination at rest', 'First item', surface],
        ['the current destination', 'Second item', colors.ink],
      ])('%s', (_which, name, pill) => {
        it.each(STATES)(
          'draws its label at 4.5:1 on the bar %s',
          async (_state, event, args) => {
            await drawnBar(scheme, product, theme)
            const tab = screen.getByRole('tab', { name })
            await engagedGround(tab, surface, event, args, () => pillOf(name))

            expect(
              contrastOf(textColour(name), surface),
            ).toBeGreaterThanOrEqual(4.5)
          },
        )

        it.each(STATES)(
          'draws its icon at 3:1 in its pill %s',
          async (_state, event, args) => {
            await drawnBar(scheme, product, theme)
            const tab = screen.getByRole('tab', { name })
            const ground = await engagedGround(
              tab,
              composite(pill, surface),
              event,
              args,
              () => pillOf(name),
            )

            expect(
              contrastOf(glyphColour(pillOf(name)), ground),
            ).toBeGreaterThanOrEqual(3)
          },
        )
      })

      it('fills the current pill in ink at 3:1 on the bar', async () => {
        await drawnBar(scheme, product, theme)

        expect(contrastOf(colors.ink, surface)).toBeGreaterThanOrEqual(3)
        expect(
          look(
            hosts(pillOf('Second item')).find(
              (node) => node.props.testID === 'navigation-fill',
            ) ?? pillOf('Second item'),
          ).backgroundColor,
        ).toBe(colors.ink)
      })

      it('rings each badge in the bar’s surface, the mark at 3:1 against it', async () => {
        await drawnBar(scheme, product, theme)
        const marks = marksIn(screen.getByTestId('bar'))

        expect(marks).toHaveLength(2)
        for (const mark of marks) {
          expect(ringOf(mark)).toBe(surface)
          expect(
            contrastOf(look(mark).backgroundColor, surface),
          ).toBeGreaterThanOrEqual(3)
        }
      })

      it('draws a count at 4.5:1 on its mark', async () => {
        await drawnBar(scheme, product, theme)
        const mark = firstMark(screen.getByRole('tab', { name: 'First item' }))

        expect(
          contrastOf(textColour('3'), look(mark).backgroundColor),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it('rings a focused destination at 3:1 against the bar', async () => {
        await drawnBar(scheme, product, theme)
        await fireEvent(
          screen.getByRole('tab', { name: 'Second item' }),
          'focus',
        )
        await advance()
        const ring = look(
          screen.getByRole('tab', { name: 'Second item' }),
        ).outlineColor

        expect(ring).toBe(colors.focusRing)
        expect(contrastOf(ring, surface)).toBeGreaterThanOrEqual(3)
      })
    })

    describe('NavigationPane', () => {
      it('is drawn on the paper', async () => {
        await drawnPane(scheme, product, theme)

        expect(look(screen.getByTestId('pane')).backgroundColor).toBe(page)
      })

      describe.each([
        ['the row at rest', 'Second item', page],
        ['the current row', 'First item', surface],
      ])('%s', (_which, name, ground) => {
        it.each(STATES)(
          'draws its label at 4.5:1 %s',
          async (_state, event, args) => {
            await drawnPane(scheme, product, theme)
            const row = screen.getByRole('link', { name: startingWith(name) })
            const under = await engagedGround(row, ground, event, args)

            expect(contrastOf(textColour(name), under)).toBeGreaterThanOrEqual(
              4.5,
            )
          },
        )

        it.each(STATES)(
          'draws its icon at 3:1 %s',
          async (_state, event, args) => {
            await drawnPane(scheme, product, theme)
            const row = screen.getByRole('link', { name: startingWith(name) })
            const under = await engagedGround(row, ground, event, args)

            expect(
              contrastOf(
                glyphColour(
                  screen.getByRole('link', { name: startingWith(name) }),
                ),
                under,
              ),
            ).toBeGreaterThanOrEqual(3)
          },
        )
      })

      it('lifts the current row onto Kanso’s surface', async () => {
        await drawnPane(scheme, product, theme)

        expect(
          look(screen.getByRole('link', { name: 'First item' }))
            .backgroundColor,
        ).toBe(surface)
      })

      it('draws the selection bar in accent at 3:1 on the current row', async () => {
        await drawnPane(scheme, product, theme)
        const bar = screen.getByTestId('navigation-selection-bar')

        expect(look(bar).backgroundColor).toBe(colors.accent)
        expect(contrastOf(colors.accent, surface)).toBeGreaterThanOrEqual(3)
      })

      it('sets a section’s heading at 4.5:1 on the paper', async () => {
        await drawnPane(scheme, product, theme)

        expect(contrastOf(textColour('Headline'), page)).toBeGreaterThanOrEqual(
          4.5,
        )
      })

      it('sets a trailing figure at 4.5:1 on the paper', async () => {
        await drawnPane(scheme, product, theme)

        expect(contrastOf(textColour('+01'), page)).toBeGreaterThanOrEqual(4.5)
      })

      it('rings the dot on the current row in its surface, at 3:1 against it', async () => {
        await drawnPane(scheme, product, theme)
        const dot = firstMark(screen.getByRole('link', { name: 'First item' }))

        expect(ringOf(dot)).toBe(surface)
        expect(
          contrastOf(look(dot).backgroundColor, surface),
        ).toBeGreaterThanOrEqual(3)
      })

      it('stands the count on the paper with no ring, at 3:1 against it', async () => {
        await drawnPane(scheme, product, theme)
        const mark = firstMark(
          screen.getByRole('link', { name: startingWith('Second item') }),
        )

        expect(look(mark).boxShadow).toBe('none')
        expect(
          contrastOf(look(mark).backgroundColor, page),
        ).toBeGreaterThanOrEqual(3)
        expect(
          contrastOf(textColour('3'), look(mark).backgroundColor),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it('rings a focused row at 3:1 against the paper', async () => {
        await drawnPane(scheme, product, theme)
        await fireEvent(
          screen.getByRole('link', { name: startingWith('Second item') }),
          'focus',
        )
        await advance()
        const ring = look(
          screen.getByRole('link', { name: startingWith('Second item') }),
        ).outlineColor

        expect(ring).toBe(colors.focusRing)
        expect(contrastOf(ring, page)).toBeGreaterThanOrEqual(3)
      })
    })

    describe('Menu', () => {
      it('is drawn on Kanso’s surface', async () => {
        await drawnMenu(scheme, product, theme)

        expect(look(screen.getByTestId('panel')).backgroundColor).toBe(surface)
      })

      describe.each(['First item', 'Second item'])('the %s item', (name) => {
        it.each(STATES)(
          'draws its label at 4.5:1 %s',
          async (_state, event, args) => {
            await drawnMenu(scheme, product, theme)
            const item = screen.getByRole('menuitem', { name })
            const under = await engagedGround(item, surface, event, args)

            expect(contrastOf(textColour(name), under)).toBeGreaterThanOrEqual(
              4.5,
            )
          },
        )

        it.each(STATES)(
          'draws its icon at 3:1 %s',
          async (_state, event, args) => {
            await drawnMenu(scheme, product, theme)
            const item = screen.getByRole('menuitem', { name })
            const under = await engagedGround(item, surface, event, args)

            expect(
              contrastOf(
                glyphColour(screen.getByRole('menuitem', { name })),
                under,
              ),
            ).toBeGreaterThanOrEqual(3)
          },
        )
      })

      it('sets a section’s heading at 4.5:1 on the surface', async () => {
        await drawnMenu(scheme, product, theme)

        expect(
          contrastOf(textColour('Headline'), surface),
        ).toBeGreaterThanOrEqual(4.5)
      })

      it('rings a focused item inside its edge, at 3:1 against its focus layer', async () => {
        await drawnMenu(scheme, product, theme)
        const item = screen.getByRole('menuitem', { name: 'First item' })
        const under = await engagedGround(item, surface, 'focus', {})
        const ring = look(
          screen.getByRole('menuitem', { name: 'First item' }),
        ).outlineColor

        expect(ring).toBe(colors.focusRing)
        expect(contrastOf(ring, under)).toBeGreaterThanOrEqual(3)
      })
    })
  },
)
