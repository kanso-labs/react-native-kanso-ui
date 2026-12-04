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
import { Text as NativeText, Platform, StyleSheet } from 'react-native'

import type { ProductTheme, Scheme } from '../tokens/defaults'
import type { AvatarTone } from './avatar'
import type { ListItemDensity } from './list-item'

import { PersonGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { withOpacity } from '../theme/color'
import { scopeFor } from '../theme/scope'
import { demoProductThemes } from '../theming/themes'
import { Avatar } from './avatar'
import { Badge } from './badge'
import { Card } from './card'
import { List } from './list'
import { ListItem } from './list-item'
import { Separator } from './separator'
import { Table } from './table'

// The content family's move to Kanso, across the family: the pairs it draws
// in every scheme the library is shown in, state layers and the focus ring
// included, read off what is drawn rather than off the theme; what a screen
// reader is told; the rows' targets; the ring a badge takes from the ground
// it sits on; and the deprecated props. Each component's own suite pins the
// rest, and what needs layout is pinned in Chromium by
// src/components/content-layout.browser.test.tsx.

// The library's own light and dark, and the sample product theme over each.
const PRODUCT = demoProductThemes.violet.productTheme

const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
])[] = [
  ['light', 'light', undefined],
  ['dark', 'dark', undefined],
  ['a product theme in light', 'light', PRODUCT],
  ['a product theme in dark', 'dark', PRODUCT],
]

// A press with no point on the page, on a row that measures nothing, so the
// ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

const ICON = <PersonGlyph />

// Hoisted so neither is new on every render, which is what react-perf's
// array and JSX rules are after.
const FIRST = ['first']
const BADGED = <Badge count={3}>{ICON}</Badge>
const OWN_WORDS = <OwnWords />
const SUNKEN = {
  backgroundColor: scopeFor('light', {}).theme.colors.surfaceSunken,
}

/** An `rgba()` colour's channels, or a `#rrggbb` or `#rrggbbaa` one's. */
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

/**
 * WCAG's contrast ratio between a colour and the opaque ground it sits on,
 * the colour laid over the ground first if it is not opaque.
 */
function contrastOf(colour: unknown, ground: string) {
  const a = luminanceOf(composite(colour, ground))
  const b = luminanceOf(ground)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

async function drawn(
  scheme: Scheme,
  product: ProductTheme | undefined,
  element: ReactElement,
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme}>
      {element}
    </ThemeScope>,
  )
  await advance()
}

// The first host drawn with a background of `colour`.
function filled(colour: string): TestInstance {
  const found = hosts().find((node) => look(node).backgroundColor === colour)
  if (found === undefined) {
    throw new Error(`expected a view filled with ${colour}`)
  }
  return found
}

// A browser whose forced-colours query matches, as Windows High Contrast
// makes it.
function forceColours() {
  jest.replaceProperty(Platform, 'OS', 'web')
  stubForcedColours()
}

// Every host view and text under the root, or under a node, in the order
// they are drawn.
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

// The colour a text is drawn in: its own host's, or, for a text nested in
// another that sets none of its own, the nearest one around it that does,
// as a nested text inherits its parent's on every platform.
function inheritedColour(text: string): unknown {
  let node: null | TestInstance = screen.getByText(text)
  while (node !== null) {
    const { color } = look(node)
    if (color !== undefined) {
      return color
    }
    node = node.parent
  }
  throw new Error(`expected a colour around ${text}`)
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

// The state layer a pressable draws, laid over the ground under it.
function layerOver(pressable: TestInstance, ground: string): string {
  const layer = layerOf(pressable)

  return composite(
    withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
    ground,
  )
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

/** WCAG's relative luminance of an opaque `#rrggbb` colour. */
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

// The badge's mark: the host filled with `ink` that wears a ring, or none.
function markOf(ink: string): TextStyle & ViewStyle {
  const found = hosts()
    .map((node) => look(node))
    .find(
      (style) =>
        style.backgroundColor === ink &&
        style.borderRadius !== undefined &&
        style.boxShadow !== undefined,
    )
  if (found === undefined) {
    throw new Error('expected a mark')
  }
  return found
}

// A component that draws words of its own, which cannot be read off it.
function OwnWords() {
  return <NativeText>Headline</NativeText>
}

// A component that draws other words than its children, as a translation
// wrapper given fallback text does.
function Translated(_props: { readonly children: string }) {
  return <NativeText>Title</NativeText>
}

// The hairline's host, which a role query does not reach, since a
// separator is not an element a screen reader stops on.
function separatorOf(): TestInstance {
  const found = hosts().find((node) => node.props.role === 'separator')
  if (found === undefined) {
    throw new Error('expected a separator')
  }
  return found
}

// A `matchMedia` whose every query matches, or, with `matches` false, none.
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

// A text's colour, read off the host that draws it: the one shown, or, when
// `hidden` is left on, one a screen reader skips as well, such as the text
// a control reads as its name.
function textColour(text: string, hidden = true) {
  return look(screen.getByText(text, { includeHiddenElements: hidden })).color
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)('the content family in %s', (_name, scheme, product) => {
  const { colors, stateLayerOpacity } = scopeFor(scheme, {}, product).theme
  const page = colors.paper

  describe('text, 4.5:1 against what it sits on', () => {
    it.each([
      ['neutral', 'Ada Lovelace', 'AL'],
      ['ink', 'Ada Lovelace', 'AL'],
      ['accent', 'Label', 'L'],
    ] satisfies [AvatarTone, string, string][])(
      "draws a %s avatar's initials on its circle",
      async (tone, name, initials) => {
        await drawn(scheme, product, <Avatar name={name} tone={tone} />)
        const circle = look(screen.getByRole('img'))

        expect(
          contrastOf(textColour(initials), String(circle.backgroundColor)),
        ).toBeGreaterThanOrEqual(4.5)
      },
    )

    it("draws a badge's count on its mark", async () => {
      await drawn(scheme, product, <Badge count={3}>{ICON}</Badge>)

      expect(contrastOf(textColour('3'), colors.ink)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(filled(colors.ink)).toBeDefined()
    })

    it("draws the now line's label on its pill", async () => {
      await drawn(scheme, product, <Separator label="Now" />)
      const pill = filled(colors.accent)

      expect(
        contrastOf(textColour('Now'), String(look(pill).backgroundColor)),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a time nested in the now line's label on its pill, as its doc writes it", async () => {
      await drawn(
        scheme,
        product,
        <Separator
          label={
            <>
              Now · <NativeText>14:32</NativeText>
            </>
          }
        />,
      )
      const pill = filled(colors.accent)

      expect(
        contrastOf(
          inheritedColour('14:32'),
          String(look(pill).backgroundColor),
        ),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a row's title, meta line and trail on the paper", async () => {
      await drawn(
        scheme,
        product,
        <ListItem
          overline="Overline"
          supporting="Supporting line"
          trailing="+01.00"
        >
          Headline
        </ListItem>,
      )

      for (const text of [
        'Headline',
        'Overline',
        'Supporting line',
        '+01.00',
      ]) {
        expect(contrastOf(textColour(text), page)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('draws a row in a card on the card', async () => {
      await drawn(
        scheme,
        product,
        <Card padding="none" variant="outlined">
          <ListItem supporting="Supporting line">Headline</ListItem>
        </Card>,
      )
      const card = String(look(filled(colors.kansoSurface)).backgroundColor)

      expect(contrastOf(textColour('Headline'), card)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(
        contrastOf(textColour('Supporting line'), card),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a pressed row's title over its pressed layer", async () => {
      await drawn(
        scheme,
        product,
        <ListItem interactive supporting="Supporting line">
          Headline
        </ListItem>,
      )
      const row = screen.getByRole('button')
      await fireEvent(row, 'pressIn', PRESS)
      const pressed = layerOver(row, page)

      expect(layerOf(row).opacity).toBe(stateLayerOpacity.kansoPressed)
      expect(
        contrastOf(textColour('Headline'), pressed),
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(textColour('Supporting line'), pressed),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a selected List row's title on its accent-soft", async () => {
      await drawn(
        scheme,
        product,
        <List
          aria-label="Label"
          defaultSelectedKeys={FIRST}
          selectionMode="multiple"
        >
          <List.Item id="first" supporting="Supporting line">
            First item
          </List.Item>
          <List.Item id="second">Second item</List.Item>
        </List>,
      )
      const fill = String(look(filled(colors.accentSoft)).backgroundColor)

      expect(contrastOf(textColour('First item'), fill)).toBeGreaterThanOrEqual(
        4.5,
      )
      expect(
        contrastOf(textColour('Supporting line'), fill),
      ).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(textColour('Second item'), page),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a table's caption, headers and cells, and its selected row", async () => {
      await drawn(
        scheme,
        product,
        <Table
          caption="Headline"
          defaultSelectedKeys={FIRST}
          selectionMode="multiple"
        >
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
              Label
            </Table.Column>
            <Table.Column align="end" id="colValue">
              Value
            </Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
              <Table.Cell align="end">01</Table.Cell>
            </Table.Row>
            <Table.Row id="second">
              <Table.Cell>Second item</Table.Cell>
              <Table.Cell align="end">02</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )
      const fill = String(look(filled(colors.accentSoft)).backgroundColor)

      // The shown text, past the column words measured off screen.
      for (const text of ['Headline', 'Label', 'Value', 'Second item', '02']) {
        expect(
          contrastOf(textColour(text, false), page),
        ).toBeGreaterThanOrEqual(4.5)
      }
      for (const text of ['First item', '01']) {
        expect(
          contrastOf(textColour(text, false), fill),
        ).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  describe('boundaries and indicators, 3:1 against what is around them', () => {
    it("draws the now line's rule on the paper", async () => {
      await drawn(scheme, product, <Separator label="Now" />)

      expect(contrastOf(colors.accent, page)).toBeGreaterThanOrEqual(3)
      expect(
        hosts().filter((node) => look(node).backgroundColor === colors.accent),
      ).toHaveLength(2)
    })

    it("draws a row's focus ring inside it", async () => {
      await drawn(scheme, product, <ListItem interactive>Headline</ListItem>)
      const row = screen.getByRole('button')
      await fireEvent(row, 'focus')
      const { outlineColor, outlineOffset, outlineWidth } = look(row)

      expect(outlineWidth).toBe(2)
      expect(outlineOffset).toBe(-2)
      expect(contrastOf(outlineColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws an interactive outlined card's border on the paper", async () => {
      await drawn(
        scheme,
        product,
        <Card interactive variant="outlined">
          <NativeText>Label</NativeText>
        </Card>,
      )
      const { borderColor, borderWidth } = look(screen.getByRole('button'))

      expect(borderWidth).toBe(1)
      expect(contrastOf(borderColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws an interactive card's focus ring around it", async () => {
      await drawn(
        scheme,
        product,
        <Card interactive>
          <NativeText>Label</NativeText>
        </Card>,
      )
      const card = screen.getByRole('button')
      await fireEvent(card, 'focus')
      const { outlineColor, outlineWidth } = look(card)

      expect(outlineWidth).toBe(2)
      expect(contrastOf(outlineColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws a table row's focus ring inside it", async () => {
      await drawn(
        scheme,
        product,
        <Table aria-label="Label" onRowAction={jest.fn()}>
          <Table.Header>
            <Table.Column id="colName" isRowHeader>
              Label
            </Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )
      const row = screen.getByRole('button', { name: /First item/ })
      await fireEvent(row, 'focus')
      const { outlineColor, outlineOffset, outlineWidth } = look(row)

      expect(outlineWidth).toBe(2)
      expect(outlineOffset).toBe(-2)
      expect(contrastOf(outlineColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws a badge's mark against the paper, ringed in it", async () => {
      await drawn(scheme, product, <Badge count={3}>{ICON}</Badge>)
      const mark = markOf(colors.ink)

      expect(contrastOf(colors.ink, page)).toBeGreaterThanOrEqual(3)
      expect(mark.boxShadow).toBe(`0 0 0 2px ${page}`)
    })

    it("draws a resizable table's column edge on the paper", async () => {
      await drawn(
        scheme,
        product,
        <Table aria-label="Label" resizable>
          <Table.Header>
            <Table.Column id="colName" isRowHeader resizable>
              Label
            </Table.Column>
            <Table.Column id="colValue">Value</Table.Column>
          </Table.Header>
          <Table.Body>
            <Table.Row id="first">
              <Table.Cell>First item</Table.Cell>
              <Table.Cell>01</Table.Cell>
            </Table.Row>
          </Table.Body>
        </Table>,
      )
      const edge = filled(colors.outline)

      expect(
        contrastOf(look(edge).backgroundColor, page),
      ).toBeGreaterThanOrEqual(3)
    })
  })
})

describe('the ring a badge takes from its ground', () => {
  const { colors } = scopeFor('light', {}).theme

  it.each([
    ['a card', 'elevated', colors.kansoSurface],
    ['an outlined card', 'outlined', colors.kansoSurface],
  ] satisfies [string, 'elevated' | 'outlined', string][])(
    'rings in the fill of %s',
    async (_name, variant, ground) => {
      await drawn(
        'light',
        undefined,
        <Card variant={variant}>
          <Badge count={3}>{ICON}</Badge>
        </Card>,
      )

      expect(markOf(colors.ink).boxShadow).toBe(`0 0 0 2px ${ground}`)
    },
  )

  it("rings in a selected List row's accent-soft", async () => {
    await drawn(
      'light',
      undefined,
      <List
        aria-label="Label"
        defaultSelectedKeys={FIRST}
        selectionMode="single"
      >
        <List.Item id="first" trailing={BADGED}>
          First item
        </List.Item>
      </List>,
    )

    expect(markOf(colors.ink).boxShadow).toBe(`0 0 0 2px ${colors.accentSoft}`)
  })

  it("rings in a List's own background, in an unselected row", async () => {
    await drawn(
      'light',
      undefined,
      <List aria-label="Label" style={SUNKEN}>
        <List.Item id="first" trailing={BADGED}>
          First item
        </List.Item>
      </List>,
    )

    expect(markOf(colors.ink).boxShadow).toBe(
      `0 0 0 2px ${colors.surfaceSunken}`,
    )
  })

  it('rings in the fill of the Card a List sits in', async () => {
    await drawn(
      'light',
      undefined,
      <Card padding="none">
        <List aria-label="Label">
          <List.Item id="first" trailing={BADGED}>
            First item
          </List.Item>
        </List>
      </Card>,
    )

    expect(markOf(colors.ink).boxShadow).toBe(
      `0 0 0 2px ${colors.kansoSurface}`,
    )
  })

  it('wears none in the line', async () => {
    await drawn('light', undefined, <Badge count={3} />)

    expect(markOf(colors.ink).boxShadow).toBe('none')
  })
})

describe('forced colours on the web', () => {
  const { colors } = scopeFor('light', {}).theme

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'matchMedia')
  })

  it('draws no border on a mark, a rule or a card otherwise', async () => {
    // A browser that is asked and says no, so a check that read the query's
    // presence rather than its answer would draw the borders here.
    jest.replaceProperty(Platform, 'OS', 'web')
    stubForcedColours(false)
    await drawn(
      'light',
      undefined,
      <>
        <Badge>{ICON}</Badge>
        <Separator label="Now" />
        <Separator />
        <Card interactive>
          <NativeText>Label</NativeText>
        </Card>
      </>,
    )
    const bordered = hosts().filter((node) => {
      const style = look(node)
      return (
        (style.borderWidth ?? 0) > 0 ||
        (style.borderTopWidth ?? 0) > 0 ||
        (style.borderStartWidth ?? 0) > 0
      )
    })

    expect(bordered).toHaveLength(0)
  })

  it("borders the badge's dot, whose fill the mode paints over", async () => {
    forceColours()
    await drawn('light', undefined, <Badge>{ICON}</Badge>)
    const dot = hosts()
      .map((node) => look(node))
      .find((style) => style.backgroundColor === colors.ink)

    expect(dot).toMatchObject({ borderColor: colors.ink, borderWidth: 1 })
  })

  it("draws the now line's pill and rule as borders", async () => {
    forceColours()
    await drawn('light', undefined, <Separator label="Now" />)
    const [pill, rule] = hosts()
      .map((node) => look(node))
      .filter((style) => style.backgroundColor === colors.accent)

    expect(pill.borderWidth).toBe(1)
    expect(rule).toMatchObject({ borderTopWidth: 2, height: 2 })
  })

  it('draws the hairline as a border', async () => {
    forceColours()
    await drawn('light', undefined, <Separator />)

    expect(look(separatorOf())).toMatchObject({
      borderTopWidth: 1,
      height: 1,
    })
  })

  it('borders an interactive card, keeping its content where it was', async () => {
    forceColours()
    await drawn(
      'light',
      undefined,
      <Card interactive>
        <NativeText>Label</NativeText>
      </Card>,
    )
    const { theme } = scopeFor('light', {})

    expect(look(screen.getByRole('button'))).toMatchObject({
      borderWidth: 1,
      padding: theme.spacing.kansoLg - 1,
    })
  })

  it.each(['ios', 'android'] as const)(
    'leaves %s alone, which forces no colours',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      stubForcedColours()
      await drawn(
        'light',
        undefined,
        <>
          <Badge>{ICON}</Badge>
          <Separator label="Now" />
          <Separator />
          <Card interactive>
            <NativeText>Label</NativeText>
          </Card>
        </>,
      )
      const bordered = hosts().filter((node) => {
        const style = look(node)
        return (
          (style.borderWidth ?? 0) > 0 ||
          (style.borderTopWidth ?? 0) > 0 ||
          (style.borderStartWidth ?? 0) > 0
        )
      })

      expect(bordered).toHaveLength(0)
    },
  )
})

describe('what a screen reader is told', () => {
  it("names an avatar by the person's name, and hides a decorative one", async () => {
    await drawn('light', undefined, <Avatar name="Ada Lovelace" />)

    expect(screen.getByRole('img', { name: 'Ada Lovelace' })).toBeTruthy()

    await drawn('light', undefined, <Avatar decorative name="Ada Lovelace" />)

    expect(screen.queryByRole('img')).toBeNull()
  })

  it("reads a badge's label in place of its count", async () => {
    await drawn('light', undefined, <Badge count={3} label="3 new" />)

    expect(screen.getByText('3 new')).toBeTruthy()
    expect(screen.queryByText('3')).toBeNull()
  })

  it('names an interactive row by its text, title first', async () => {
    await drawn(
      'light',
      undefined,
      <ListItem interactive supporting="Supporting line">
        Headline
      </ListItem>,
    )

    expect(
      screen.getByRole('button', { name: /^Headline.*Supporting line/u }),
    ).toBeTruthy()
  })

  it('says a disabled row is disabled', async () => {
    await drawn(
      'light',
      undefined,
      <ListItem interactive isDisabled>
        Headline
      </ListItem>,
    )

    expect(screen.getByRole('button', { disabled: true })).toBeTruthy()
  })

  it('names a table by its caption', async () => {
    await drawn(
      'light',
      undefined,
      <Table caption="Headline">
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )
    const caption = screen.getByText('Headline')
    const labelled = hosts().find(
      (node) => node.props['aria-labelledby'] !== undefined,
    )

    expect(caption.props.nativeID).toBeDefined()
    expect(labelled?.props['aria-labelledby']).toBe(caption.props.nativeID)
  })

  it('names a table by its caption on iOS, which has no labelledby', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    await drawn(
      'light',
      undefined,
      <Table caption="Headline">
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )
    const labelled = hosts().find(
      (node) => node.props['aria-labelledby'] !== undefined,
    )

    expect(labelled?.props['aria-label']).toBe('Headline')
  })

  it('names a table on iOS by the words of a caption written in elements', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    await drawn(
      'light',
      undefined,
      <Table
        caption={
          <>
            Head<NativeText>line</NativeText> {2}
          </>
        }
      >
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )
    const labelled = hosts().find(
      (node) => node.props['aria-labelledby'] !== undefined,
    )

    expect(labelled?.props['aria-label']).toBe('Headline 2')
  })

  it('names a table on iOS past an icon in its caption', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    await drawn(
      'light',
      undefined,
      <Table
        caption={
          <>
            Headline {ICON}
          </>
        }
      >
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )
    const labelled = hosts().find(
      (node) => node.props['aria-labelledby'] !== undefined,
    )

    expect(labelled?.props['aria-label']).toBe('Headline')
  })

  it("warns on iOS rather than trust a component's children as its words", async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    await drawn(
      'light',
      undefined,
      <Table caption={<Translated>Headline</Translated>}>
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )
    const labelled = hosts().find(
      (node) => node.props['aria-labelledby'] !== undefined,
    )

    expect(labelled?.props['aria-label']).toBeUndefined()
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('on iOS the table has no name'),
    )
    warn.mockRestore()
  })

  it('warns on iOS when a caption draws words that cannot be read off it', async () => {
    jest.replaceProperty(Platform, 'OS', 'ios')
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    await drawn(
      'light',
      undefined,
      <Table caption={OWN_WORDS}>
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('on iOS the table has no name'),
    )
    warn.mockRestore()
  })

  it("keeps a table's own label over its caption", async () => {
    await drawn(
      'light',
      undefined,
      <Table aria-label="Label" caption="Headline">
        <Table.Header>
          <Table.Column id="colName" isRowHeader>
            Label
          </Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>First item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>,
    )

    expect(
      hosts().some((node) => node.props['aria-labelledby'] !== undefined),
    ).toBe(false)
    expect(hosts().some((node) => node.props['aria-label'] === 'Label')).toBe(
      true,
    )
  })

  it("reads the now line's label as text, with the space before a nested time", async () => {
    await drawn(
      'light',
      undefined,
      <Separator
        label={
          <>
            Now <NativeText>10:24</NativeText>
          </>
        }
      />,
    )

    expect(screen.getByText('Now 10:24')).toBeTruthy()
  })
})

describe('targets', () => {
  const { sizing } = scopeFor('light', {}).theme

  it.each([
    ['default', sizing.kansoRow],
    ['compact', sizing.kansoRowCompact],
  ] satisfies [ListItemDensity, number][])(
    'gives an interactive %s row at least 24dp in layout',
    async (density, height) => {
      await drawn(
        'light',
        undefined,
        <ListItem density={density} interactive>
          Headline
        </ListItem>,
      )
      const row = screen.getByRole('button')

      expect(look(row).minHeight).toBe(height)
      expect(height).toBeGreaterThanOrEqual(24)
      expect(row.props.hitSlop).toBeUndefined()
    },
  )
})

describe('the deprecated props', () => {
  it("warns of Avatar's Material Design tones, and draws neutral", async () => {
    const { colors } = scopeFor('light', {}).theme
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    await drawn(
      'light',
      undefined,
      <Avatar name="Ada Lovelace" tone="primary" />,
    )

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Avatar\'s tone="primary" is deprecated'),
    )
    expect(look(screen.getByRole('img')).backgroundColor).toBe(colors.container)
  })

  it("warns of Card's filled variant", async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    await drawn('light', undefined, <Card variant="filled">{null}</Card>)

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Card\'s variant="filled" is deprecated'),
    )
  })
})
