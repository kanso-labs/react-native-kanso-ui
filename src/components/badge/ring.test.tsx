/* oxlint-disable typescript/no-deprecated -- reads the deprecated rail's ring until it is removed */
import type { Key } from '@react-types/shared'
import type { ReactElement, ReactNode } from 'react'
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
import { createRef, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Badge } from '.'
import { PersonGlyph } from '../../glyphs'
import { PickerPopup } from '../../picker'
import { ThemeScope } from '../../theme-scope'
import { scopeFor, useTheme } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { Button } from '../button'
import { Card } from '../card'
import { ComboBox } from '../combo-box'
import { Dialog } from '../dialog'
import { List } from '../list'
import { ListBox } from '../list-box'
import { Menu } from '../menu'
import { NavigationBar } from '../navigation-bar'
import { NavigationPane } from '../navigation-pane'
import { NavigationRail } from '../navigation-rail'
import { Popover } from '../popover'
import { SearchView } from '../search-view'
import { Select } from '../select'
import { Sheet } from '../sheet'
import { SpotlightCard } from '../spotlight-card'
import { Table } from '../table'
import { Toolbar } from '../toolbar'

// The ring round a badge is the colour of the fill it sits on, and the mark
// is `ink`, at 3:1 or more against it, in every scheme the library is shown
// in: its own light and dark, the sample product theme over each, and the
// seven demo schemes. Each container with a fill of its own provides it
// through src/ground, overlays among them. A context, unlike a style,
// reaches through a `Modal` or a portal, so an overlay opened from inside a
// container that did not provide its own ground would draw its badges in
// the container's: the last block pins that each overlay's own wins.
//
// SpotlightCard is the one ground that inverts the mark, since its fill is
// `ink` itself in the light scheme: a badge on it is `on-spotlight` with its
// count in `spotlight`, and every container with a fill of its own drawn on
// it, overlays among them, sets the `ink` mark back.

const PRODUCT = demoProductThemes.violet.productTheme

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

const ICON = <PersonGlyph />
const BADGED = (
  <Badge count={3} testID="badge">
    {ICON}
  </Badge>
)
const FIRST: readonly Key[] = ['first']
const NO_OP = () => undefined
const RING = '0 0 0 2px '

type Case = {
  /** What draws the badge, open where it is an overlay. */
  readonly element: (badge: ReactNode) => ReactElement
  /** What opens it once drawn, for an overlay opened by a press. */
  readonly open?: () => Promise<void>
}

function cardWith(badge: ReactNode, variant?: 'filled') {
  return <Card variant={variant}>{badge}</Card>
}

function dialogWith(badge: ReactNode) {
  return (
    <Dialog defaultOpen>
      <Button>Open</Button>
      <Dialog.Content aria-label="Headline">{badge}</Dialog.Content>
    </Dialog>
  )
}

function listWith(badge: ReactNode) {
  return (
    <List aria-label="Label" defaultSelectedKeys={FIRST} selectionMode="single">
      <List.Item id="first" leading={badge}>
        First item
      </List.Item>
      <List.Item id="second">Second item</List.Item>
    </List>
  )
}

function menuWith(badge: ReactNode) {
  return (
    <Menu defaultOpen>
      <Button>Open</Button>
      <Menu.Content>
        <Menu.Item id="first" leading={badge}>
          First item
        </Menu.Item>
      </Menu.Content>
    </Menu>
  )
}

function optionsWith(badge: ReactNode) {
  return [
    <ListBox.Item id="first" key="first" textValue="First item">
      {badge}
    </ListBox.Item>,
  ]
}

// An elevated Card given the filled one's fill through its `style`, which
// differs from its own in every scheme.
function RefilledCard({ children }: { readonly children: ReactNode }) {
  const { colors } = useTheme()
  const refill = useMemo(
    () => ({ backgroundColor: colors.surfaceSunken }),
    [colors.surfaceSunken],
  )

  return <Card style={refill}>{children}</Card>
}

const CASES: Readonly<Record<string, Case>> = {
  'a Card': {
    element: (badge) => cardWith(badge),
  },
  'a Card filled by its style': {
    element: (badge) => <RefilledCard>{badge}</RefilledCard>,
  },
  'a ComboBox list': {
    element: (badge) => <ComboBox label="Label" options={optionsWith(badge)} />,
    open: async () => {
      await fireEvent.press(
        screen.getByRole('button', { name: 'Show suggestions Label' }),
      )
    },
  },
  'a Dialog': {
    element: dialogWith,
  },
  'a filled Card': {
    element: (badge) => cardWith(badge, 'filled'),
  },
  'a Menu': {
    element: menuWith,
  },
  'a NavigationBar': {
    element: () => (
      <NavigationBar selectedRoute="/second">
        <NavigationBar.Item badge href="/first" icon={ICON}>
          First item
        </NavigationBar.Item>
        <NavigationBar.Item href="/second" icon={ICON}>
          Second item
        </NavigationBar.Item>
      </NavigationBar>
    ),
  },
  'a NavigationPane': {
    element: () => (
      <NavigationPane aria-label="Label" selectedRoute="/second">
        <NavigationPane.Item badge href="/first" icon={ICON}>
          First item
        </NavigationPane.Item>
        <NavigationPane.Item href="/second" icon={ICON}>
          Second item
        </NavigationPane.Item>
      </NavigationPane>
    ),
  },
  'a NavigationRail': {
    element: () => (
      <NavigationRail aria-label="Label" selectedRoute="/second">
        <NavigationRail.Item badge href="/first" icon={ICON}>
          First item
        </NavigationRail.Item>
        <NavigationRail.Item href="/second" icon={ICON}>
          Second item
        </NavigationRail.Item>
      </NavigationRail>
    ),
  },
  "a picker's surface": {
    element: (badge) => (
      <PickerPopup
        anchor={createRef()}
        close={NO_OP}
        isOpen
        label="Label"
        trigger={null}
      >
        {badge}
      </PickerPopup>
    ),
  },
  'a Popover': {
    element: (badge) => (
      <Popover defaultOpen>
        <Button>Open</Button>
        <Popover.Content>{badge}</Popover.Content>
      </Popover>
    ),
  },
  'a SearchView': {
    element: (badge) => (
      <SearchView defaultOpen>
        <Button>Open</Button>
        <SearchView.Content label="Label">{badge}</SearchView.Content>
      </SearchView>
    ),
  },
  'a selected List row': {
    element: listWith,
  },
  'a selected Table row': {
    element: (badge) => (
      <Table
        aria-label="Label"
        defaultSelectedKeys={FIRST}
        selectionMode="single"
      >
        <Table.Header>
          <Table.Column id="name">Label</Table.Column>
        </Table.Header>
        <Table.Body>
          <Table.Row id="first">
            <Table.Cell>{badge}</Table.Cell>
          </Table.Row>
          <Table.Row id="second">
            <Table.Cell>Second item</Table.Cell>
          </Table.Row>
        </Table.Body>
      </Table>
    ),
  },
  'a Select list': {
    element: (badge) => (
      <Select defaultOpen label="Label" options={optionsWith(badge)} />
    ),
  },
  'a Sheet': {
    element: (badge) => (
      <Sheet defaultOpen>
        <Button>Open</Button>
        <Sheet.Content aria-label="Headline">{badge}</Sheet.Content>
      </Sheet>
    ),
  },
  'a Toolbar': {
    element: (badge) => <Toolbar aria-label="Label">{badge}</Toolbar>,
  },
  'a vibrant Toolbar': {
    element: (badge) => (
      <Toolbar aria-label="Label" tone="vibrant">
        {badge}
      </Toolbar>
    ),
  },
}

// Overlays opened from inside a container whose fill differs from theirs:
// each badge rings in the overlay's own fill, not the container's.
const OPENED_INSIDE: Readonly<Record<string, Case>> = {
  'a Dialog opened from a filled Card': {
    element: (badge) => cardWith(dialogWith(badge), 'filled'),
  },
  'a Dialog opened from a selected List row': {
    element: (badge) => listWith(dialogWith(badge)),
  },
  'a Menu opened from a filled Card': {
    element: (badge) => cardWith(menuWith(badge), 'filled'),
  },
  'a Menu opened from a selected List row': {
    element: (badge) => listWith(menuWith(badge)),
  },
}

// A scope pinned to a scheme of its own, inside a container whose fill it
// paints over: each badge rings in the scope's own `ring`, with its `ink`
// mark, not in the container's fill.
const PINNED_INSIDE: Readonly<
  Record<string, (badge: ReactNode) => ReactElement>
> = {
  'a filled Card': (badge) => cardWith(badge, 'filled'),
  'a selected List row': (badge) => listWith(badge),
}

function spotlightWith(badge: ReactNode) {
  return <SpotlightCard title="Headline">{badge}</SpotlightCard>
}

// Containers with a fill of their own, drawn on a SpotlightCard: each
// replaces the card's inverted ground whole, so its badges draw the `ink`
// mark ringed in its own fill rather than the card's mark.
const ON_SPOTLIGHT: Readonly<Record<string, Case>> = {
  'a Card on a SpotlightCard': {
    element: (badge) => spotlightWith(cardWith(badge)),
  },
  'a Dialog opened from a SpotlightCard': {
    element: (badge) => spotlightWith(dialogWith(badge)),
  },
  'a Menu opened from a SpotlightCard': {
    element: (badge) => spotlightWith(menuWith(badge)),
  },
  'a selected List row on a SpotlightCard': {
    element: (badge) => spotlightWith(listWith(badge)),
  },
  'a Toolbar on a SpotlightCard': {
    element: (badge) =>
      spotlightWith(<Toolbar aria-label="Label">{badge}</Toolbar>),
  },
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

async function advance() {
  await act(() => {
    jest.advanceTimersByTime(1000)
  })
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(one: string, two: string) {
  const a = luminanceOf(one)
  const b = luminanceOf(two)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// The colour the mark's count is drawn in: the first text inside it that
// names one.
function countIn(mark: TestInstance): string | undefined {
  for (const each of mark.children) {
    if (typeof each === 'string') {
      continue
    }
    const { color } = look(each)
    if (typeof color === 'string') {
      return color
    }
    const inner = countIn(each)
    if (inner !== undefined) {
      return inner
    }
  }
  return undefined
}

async function drawn(
  scheme: Scheme,
  product: ProductTheme | undefined,
  theme: KuiTheme,
  { element, open }: Case,
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      {element(BADGED)}
    </ThemeScope>,
  )
  await advance()
  if (open !== undefined) {
    await open()
    await advance()
  }
}

// The fill drawn under a node: the background of the nearest view around it
// that paints an opaque one. Read from what is drawn rather than named from
// a token, so a container whose fill changes while the ground it provides
// does not fails here. A translucent fill, a state layer's or a disabled
// container's, is passed over, since what shows through it is what lies
// under it.
function groundUnder(node: TestInstance) {
  for (let up = node.parent; up !== null; up = up.parent) {
    const { backgroundColor } = look(up)
    if (
      typeof backgroundColor === 'string' &&
      /^#[\da-f]{6}$/iu.test(backgroundColor)
    ) {
      return backgroundColor
    }
  }
  throw new Error('expected a fill drawn under the mark')
}

function hosts(): TestInstance[] {
  const found: TestInstance[] = []
  const walk = (node: TestNode) => {
    if (typeof node === 'string') {
      return
    }
    found.push(node)
    for (const each of node.children) {
      walk(each)
    }
  }
  if (screen.root !== null) {
    walk(screen.root)
  }
  return found
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: string) {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${colour}`)
  }
  const [lr = 0, lg = 0, lb = 0] = hex
    .slice(1)
    .map((part) => Number.parseInt(part, 16) / 255)
    .map((channel) =>
      channel <= 0.039_28
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4,
    )

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

// The one mark over an icon drawn, by the ring it wears: its ring, its fill,
// and the fill drawn under it.
function ringed() {
  const marks = hosts().filter(
    (node) =>
      node.props['aria-hidden'] === true &&
      ringOf(node)?.startsWith(RING) === true,
  )
  expect(marks).toHaveLength(1)
  const [mark] = marks

  return {
    count: countIn(mark),
    fill: String(look(mark).backgroundColor),
    ground: groundUnder(mark),
    ring: (ringOf(mark) ?? '').slice(RING.length),
  }
}

function ringOf(node: TestInstance) {
  const { boxShadow } = look(node)
  return typeof boxShadow === 'string' ? boxShadow : undefined
}

describe.each(SCHEMES)('a badge in %s', (_, scheme, product, theme) => {
  const { colors } = scopeFor(scheme, theme, product).theme

  describe.each(Object.entries(CASES))('in %s', (_name, sample) => {
    it("rings in the container's fill, the ink mark at 3:1 on it", async () => {
      await drawn(scheme, product, theme, sample)

      const { fill, ground, ring } = ringed()
      expect(ring).toBe(ground)
      expect(fill).toBe(colors.ink)
      expect(contrastOf(fill, ring)).toBeGreaterThanOrEqual(3)
    })
  })

  describe.each(Object.entries(OPENED_INSIDE))('in %s', (_name, sample) => {
    it("rings in the overlay's own fill, the ink mark at 3:1 on it", async () => {
      await drawn(scheme, product, theme, sample)

      const { fill, ground, ring } = ringed()
      expect(ring).toBe(ground)
      expect(fill).toBe(colors.ink)
      expect(contrastOf(fill, ring)).toBeGreaterThanOrEqual(3)
    })
  })

  describe.each(Object.entries(PINNED_INSIDE))(
    'in a scope with a scheme of its own inside %s',
    (_name, around) => {
      const inner: Scheme = scheme === 'light' ? 'dark' : 'light'
      const pinned = scopeFor(inner, theme, product).theme.colors

      it("rings in the scope's own ring, the ink mark at 3:1 on it", async () => {
        await render(
          <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
            {around(<ThemeScope scheme={inner}>{BADGED}</ThemeScope>)}
          </ThemeScope>,
        )
        await advance()

        const { fill, ring } = ringed()
        expect(ring).toBe(pinned.ring)
        expect(fill).toBe(pinned.ink)
        expect(contrastOf(fill, ring)).toBeGreaterThanOrEqual(3)
      })
    },
  )

  describe('on a SpotlightCard', () => {
    it('rings in the spotlight, the mark inverted to on-spotlight', async () => {
      await drawn(scheme, product, theme, { element: spotlightWith })

      const { count, fill, ground, ring } = ringed()
      expect(ground).toBe(colors.spotlight)
      expect(ring).toBe(ground)
      expect(fill).toBe(colors.onSpotlight)
      expect(count).toBe(colors.spotlight)
      expect(contrastOf(fill, ring)).toBeGreaterThanOrEqual(3)
      expect(contrastOf(String(count), fill)).toBeGreaterThanOrEqual(4.5)
    })

    it('keeps the inverted mark inside a scope with only a product theme', async () => {
      await drawn(scheme, product, theme, {
        element: (badge) =>
          spotlightWith(
            <ThemeScope productTheme={PRODUCT}>{badge}</ThemeScope>,
          ),
      })

      const { fill, ground, ring } = ringed()
      expect(ground).toBe(colors.spotlight)
      expect(ring).toBe(ground)
      expect(fill).toBe(colors.onSpotlight)
    })

    it("draws the scope's own ink mark inside a scope with a scheme of its own", async () => {
      const inner: Scheme = scheme === 'light' ? 'dark' : 'light'
      const pinned = scopeFor(inner, theme, product).theme.colors
      await drawn(scheme, product, theme, {
        element: (badge) =>
          spotlightWith(<ThemeScope scheme={inner}>{badge}</ThemeScope>),
      })

      const { fill, ring } = ringed()
      expect(ring).toBe(pinned.ring)
      expect(fill).toBe(pinned.ink)
    })

    describe.each(Object.entries(ON_SPOTLIGHT))('in %s', (_name, sample) => {
      it("rings in the container's own fill, the ink mark at 3:1 on it", async () => {
        await drawn(scheme, product, theme, sample)

        const { fill, ground, ring } = ringed()
        expect(ring).toBe(ground)
        expect(fill).toBe(colors.ink)
        expect(contrastOf(fill, ring)).toBeGreaterThanOrEqual(3)
      })
    })
  })

  it('rings in the theme’s ring where no container provides a fill', async () => {
    await render(
      <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
        <View>{BADGED}</View>
        <Text>Label</Text>
      </ThemeScope>,
    )

    const { fill, ring } = ringed()
    expect(ring).toBe(colors.ring)
    expect(fill).toBe(colors.ink)
  })
})
