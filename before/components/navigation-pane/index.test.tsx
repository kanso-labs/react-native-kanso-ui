import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import { composeStories } from '@storybook/react'
import {
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native'
import { Dimensions, Platform, StyleSheet, Text } from 'react-native'

import type { NavigationPaneItemProps, NavigationPaneSectionProps } from '.'

import { NavigationPane } from '.'
import preview from '../../../.storybook/preview'
import { useIconStyle } from '../../glyphs/icon-style'
import { RouterProvider } from '../../router'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import * as stories from './index.stories'

let mockForced = false

jest.mock('../../field/contrast', () => ({
  ...jest.requireActual<object>('../../field/contrast'),
  useForcedColors: () => mockForced,
}))

const { theme } = scopeFor('light', {})
const { colors, shadows, stateLayerOpacity, typography } = theme

const FADED = withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

const ICON = <Icon />

const NO_ITEMS: ItemOverrides = {}

type ItemOverrides = Partial<
  Record<'first' | 'second' | 'third', Partial<NavigationPaneItemProps>>
>

afterEach(() => {
  Dimensions.set(INITIAL)
  mockForced = false
  jest.restoreAllMocks()
})

// The device's text size, as the platform reports it.
function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...Dimensions.get('screen'), fontScale },
    window: { ...Dimensions.get('window'), fontScale },
  })
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// The first view hidden from a screen reader in a row, outside its state
// layer: the badge's mark.
function dotOf(name: string) {
  const found = hiddenIn(row(name).children.slice(1))
  if (found === undefined) {
    throw new TypeError('expected a mark')
  }
  return found
}

function hiddenIn(nodes: readonly TestNode[]): TestInstance | undefined {
  for (const node of nodes) {
    if (typeof node !== 'string') {
      if (node.props['aria-hidden'] === true) {
        return node
      }
      const inner = hiddenIn(node.children)
      if (inner !== undefined) {
        return inner
      }
    }
  }
  return undefined
}

// What a row's icon slot hands an icon, written out where a case can read it.
function Icon() {
  const { color, size } = useIconStyle()

  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

// What the icon in a row was handed: its colour, then its size.
function iconOf(name: string) {
  const text: unknown = within(row(name)).getByTestId('icon').props.children
  if (typeof text !== 'string') {
    throw new TypeError('expected the icon to write a string')
  }
  return text
}

// A row's label, the text holding its name.
function labelOf(name: string, label = name) {
  return within(row(name)).getByText(label)
}

// The state layer, which the row draws first.
function layerOf(name: string) {
  return child(child(row(name).children[0]).children[0])
}

// Renders a pane of two rows and a section of one, the first row current
// unless a case says otherwise.
async function renderPane({
  items = NO_ITEMS,
  section,
  selectedRoute = '/first',
}: {
  readonly items?: ItemOverrides
  readonly section?: Partial<NavigationPaneSectionProps>
  readonly selectedRoute?: string
} = {}) {
  return render(
    <Sample items={items} section={section} selectedRoute={selectedRoute} />,
  )
}

// A row by its name, or by the label it starts with: a row's name goes on
// with its count and figure.
function row(name: string) {
  return screen.getByRole('link', { name: startingWith(name) })
}

function Sample({
  items = NO_ITEMS,
  section,
  selectedRoute,
}: {
  readonly items?: ItemOverrides
  readonly section?: Partial<NavigationPaneSectionProps>
  readonly selectedRoute?: string
}) {
  return (
    <NavigationPane
      aria-label="Label"
      selectedRoute={selectedRoute}
      testID="pane"
    >
      <NavigationPane.Item href="/first" icon={ICON} {...items.first}>
        First item
      </NavigationPane.Item>
      <NavigationPane.Item href="/second" icon={ICON} {...items.second}>
        Second item
      </NavigationPane.Item>
      <NavigationPane.Section testID="section" title="Headline" {...section}>
        <NavigationPane.Item href="/third" icon={ICON} {...items.third}>
          Third item
        </NavigationPane.Item>
      </NavigationPane.Section>
    </NavigationPane>
  )
}

function startingWith(name: string) {
  return new RegExp(
    `^${name.replaceAll(/[$()*+.?[\\\]^{|}]/gu, String.raw`\$&`)}(?: |$)`,
    'u',
  )
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

describe('NavigationPane', () => {
  describe('semantics', () => {
    it('is a navigation landmark named by its label, each row a link', async () => {
      await renderPane()

      expect(screen.getByTestId('pane').props).toMatchObject({
        'aria-label': 'Label',
        role: 'navigation',
      })
      expect(screen.getAllByRole('link')).toHaveLength(3)
    })

    it('reports the current row selected on iOS and Android', async () => {
      await renderPane({ selectedRoute: '/second' })

      expect(screen.getByRole('link', { selected: true })).toBe(
        row('Second item'),
      )
      expect(row('First item')).not.toBeSelected()
    })

    it('marks the current row as the page on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderPane({ selectedRoute: '/second' })

      expect(row('Second item').props['aria-current']).toBe('page')
      expect(row('First item').props['aria-current']).toBeUndefined()
      expect(row('Second item').props['aria-selected']).toBeUndefined()
    })

    it('takes `isCurrent` over the match, for a route nested under a row', async () => {
      await renderPane({
        items: { first: { isCurrent: false }, third: { isCurrent: true } },
      })

      expect(screen.getByRole('link', { selected: true })).toBe(
        row('Third item'),
      )
    })

    it('follows a row’s label with its badge’s words', async () => {
      await renderPane({ items: { second: { badge: 3, badgeLabel: '3 new' } } })

      expect(row('Second item 3 new')).toBeTruthy()
    })

    // Everything the row shows is in its name, which is what WCAG's label in
    // name asks, and what axe's check of the Storybook reads.
    it('says a count with no words as its figure, and a figure written as text after it', async () => {
      await renderPane({ items: { second: { badge: 3, trailing: '+01' } } })

      expect(row('Second item 3 +01')).toBeTruthy()
    })

    it('takes the call site’s `aria-label` as it is', async () => {
      await renderPane({
        items: { second: { 'aria-label': 'Label', trailing: '+01' } },
      })

      expect(row('Label')).toBeTruthy()
    })

    // A copy of the heading's words in the group's own name could have
    // TalkBack stop on the group and again on the heading.
    it.each(['android', 'ios'] as const)(
      'leaves a section’s group to its heading on %s, with no name of its own',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        await renderPane()

        const section = screen.getByTestId('section')
        expect(section.props.role).toBe('group')
        expect(section.props['aria-label']).toBeUndefined()
        expect(section.props['aria-labelledby']).toBeUndefined()
        expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
      },
    )

    it('names a section’s group by its heading on the web, by reference', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderPane()

      const section = screen.getByTestId('section')
      const heading = screen.getByRole('heading', { name: 'Headline' })
      expect(section.props.role).toBe('group')
      expect(section.props['aria-label']).toBeUndefined()
      expect(typeof heading.props.id).toBe('string')
      expect(section.props['aria-labelledby']).toBe(heading.props.id)
    })

    // The browser reads `aria-labelledby` ahead of `aria-label`, so the
    // heading's reference beside a call site's name would replace it.
    it.each([
      { labelledBy: undefined, prop: 'aria-label', value: 'Label' },
      { labelledBy: undefined, prop: 'accessibilityLabel', value: 'Label' },
      { labelledBy: 'name', prop: 'aria-labelledby', value: 'name' },
      { labelledBy: undefined, prop: 'accessibilityLabelledBy', value: 'name' },
    ] as const)(
      'keeps a call site’s `$prop` on a section’s group on the web, in place of its heading',
      async ({ labelledBy, prop, value }) => {
        jest.replaceProperty(Platform, 'OS', 'web')
        await renderPane({ section: { [prop]: value } })

        const section = screen.getByTestId('section')
        expect(section.props[prop]).toBe(value)
        expect(section.props['aria-labelledby']).toBe(labelledBy)
      },
    )

    it('says a disabled row is disabled', async () => {
      await renderPane({ items: { second: { isDisabled: true } } })

      expect(row('Second item')).toBeDisabled()
    })
  })

  describe('pressing a row', () => {
    it('goes to its href through the router, after its own handler', async () => {
      const calls: string[] = []
      const navigate = jest.fn((href: string) => {
        calls.push(`navigate ${href}`)
      })
      const onPress = jest.fn(() => {
        calls.push('onPress')
      })
      const sample = { items: { third: { onPress } } }
      await render(
        <RouterProvider navigate={navigate}>
          <Sample {...sample} />
        </RouterProvider>,
      )

      await fireEvent.press(row('Third item'))

      expect(calls).toEqual(['onPress', 'navigate /third'])
    })
  })

  describe('the pane', () => {
    it('is 248dp wide on paper, 20dp above and below its rows and 12dp at either side, the rows 4dp apart', async () => {
      await renderPane()

      expect(styleOf(screen.getByTestId('pane'))).toMatchObject({
        backgroundColor: colors.paper,
        gap: 4,
        paddingHorizontal: 12,
        paddingVertical: 20,
        width: 248,
      })
    })

    it('sets a section’s heading in t-label at 600 in ink-muted, 20dp below and 6dp above its rows', async () => {
      await renderPane()

      expect(
        textStyleOf(screen.getByRole('heading', { name: 'Headline' })),
      ).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        fontWeight: 600,
        lineHeight: typography.tLabelLineHeight,
        marginBottom: 6,
        marginHorizontal: 16,
        marginTop: 20,
      })
    })
  })

  describe('a row', () => {
    it('is at least 44dp on the web, with 12dp corners, 16dp in at its start and 12dp at its end', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderPane()

      expect(styleOf(row('Second item'))).toMatchObject({
        alignItems: 'center',
        borderRadius: 12,
        flexDirection: 'row',
        gap: 12,
        minHeight: 44,
        paddingEnd: 12,
        paddingStart: 16,
      })
    })

    // The pane is a tablet's, used by touch.
    it.each(['android', 'ios'] as const)(
      'is at least the 48dp touch target on %s',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        await renderPane()

        expect(styleOf(row('Second item')).minHeight).toBe(48)
      },
    )

    // An avatar is 28dp, wider than the icon's 22: the box grows to hold it,
    // so the label starts after it rather than under its edge.
    it('holds its icon in a box at least 22dp, which grows to what it holds', async () => {
      await renderPane()

      const box = styleOf(
        child(
          within(row('Second item')).getByTestId('icon').parent ?? undefined,
        ),
      )
      expect(box).toMatchObject({ minHeight: 22, minWidth: 22 })
      expect(box.width).toBeUndefined()
      expect(box.height).toBeUndefined()
    })

    it('draws its icon at 22dp and its label at 14/20 and 500, both in ink-muted', async () => {
      atFontScale(1)
      await renderPane()

      expect(iconOf('Second item')).toBe(`${colors.inkMuted} 22`)
      expect(textStyleOf(labelOf('Second item'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: 14,
        fontWeight: 500,
        letterSpacing: 0,
        lineHeight: 20,
      })
      expect(labelOf('Second item').props.numberOfLines).toBe(1)
    })

    it('wraps its label and grows, padded 8dp, once the text is enlarged', async () => {
      atFontScale(1.3)
      await renderPane()

      expect(labelOf('Second item').props.numberOfLines).toBe(0)
      expect(labelOf('Second item').props.adjustsFontSizeToFit).toBeUndefined()
      expect(styleOf(row('Second item'))).toMatchObject({
        minHeight: 48,
        paddingVertical: 8,
      })
    })

    it('draws no ripple, and Kanso’s layers in ink over the whole row', async () => {
      await renderPane()

      await fireEvent(row('Second item'), 'hoverIn')

      expect(styleOf(layerOf('Second item'))).toMatchObject({
        backgroundColor: colors.ink,
        opacity: stateLayerOpacity.kansoHover,
      })
      expect(child(row('Second item').children[0]).children).toHaveLength(1)
    })

    it('turns its label and icon ink while hovered, focused or pressed', async () => {
      await renderPane()

      await fireEvent(row('Second item'), 'hoverIn')

      expect(textStyleOf(labelOf('Second item')).color).toBe(colors.ink)
      expect(iconOf('Second item')).toBe(`${colors.ink} 22`)
    })

    it('rings itself with Kanso’s ring, 2dp outside', async () => {
      await renderPane()

      await fireEvent(row('Second item'), 'focus')

      expect(styleOf(row('Second item'))).toMatchObject({
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineWidth: 2,
      })
    })

    it('fades a disabled row’s icon, label and figure, with no layer', async () => {
      await renderPane({
        items: { second: { isDisabled: true, trailing: '+01' } },
      })

      await fireEvent(row('Second item'), 'hoverIn')

      expect(iconOf('Second item')).toBe(`${FADED} 22`)
      expect(textStyleOf(labelOf('Second item')).color).toBe(FADED)
      expect(textStyleOf(labelOf('Second item', '+01')).color).toBe(FADED)
      expect(styleOf(layerOf('Second item')).opacity).toBe(0)
    })
  })

  describe('the current row', () => {
    it('is lifted onto the surface with shadow-1', async () => {
      await renderPane()

      expect(styleOf(row('First item'))).toMatchObject({
        backgroundColor: colors.kansoSurface,
        boxShadow: shadows.kanso1,
      })
      expect(styleOf(row('Second item')).backgroundColor).toBeUndefined()
    })

    it('carries the accent selection bar, 3dp by 18dp, 4dp inside its start', async () => {
      await renderPane()

      expect(
        styleOf(
          within(row('First item')).getByTestId('navigation-selection-bar'),
        ),
      ).toMatchObject({
        backgroundColor: colors.accent,
        borderRadius: 2,
        height: 18,
        position: 'absolute',
        start: 4,
        top: '50%',
        width: 3,
      })
      expect(
        within(row('Second item')).queryByTestId('navigation-selection-bar'),
      ).toBeNull()
    })

    it('sets its label in ink at 600, and its icon in ink', async () => {
      await renderPane()

      expect(textStyleOf(labelOf('First item'))).toMatchObject({
        color: colors.ink,
        fontWeight: 600,
      })
      expect(iconOf('First item')).toBe(`${colors.ink} 22`)
    })

    it('draws `currentIcon` in place of `icon`', async () => {
      const current = <Text testID="current-icon">Current</Text>
      await renderPane({
        items: {
          first: { currentIcon: current },
          second: { currentIcon: current },
        },
      })

      expect(within(row('First item')).getByTestId('current-icon')).toBeTruthy()
      expect(
        within(row('Second item')).queryByTestId('current-icon'),
      ).toBeNull()
    })

    it('borders itself in Highlight under forced colours', async () => {
      mockForced = true
      await renderPane()

      expect(styleOf(row('First item'))).toMatchObject({
        borderColor: 'Highlight',
        borderWidth: 2,
      })
    })
  })

  describe('badges and figures', () => {
    it('stands a count at the row’s end, after the label, in the flow and with no ring', async () => {
      await renderPane({
        items: { second: { badge: 3, badgeLabel: '3 new', trailing: '+01' } },
      })

      const parts = row('Second item 3 new').children.map(child)
      const count = within(row('Second item 3 new')).getByTestId(
        'navigation-count',
      )
      const label = parts.indexOf(labelOf('Second item 3 new', 'Second item'))
      const figure = parts.indexOf(labelOf('Second item 3 new', '+01'))
      expect(label).toBeLessThan(parts.indexOf(count))
      expect(parts.indexOf(count)).toBeLessThan(figure)
      expect(styleOf(child(count.children.at(-1)))).toMatchObject({
        backgroundColor: colors.ink,
        boxShadow: 'none',
        position: 'relative',
      })
    })

    it('keeps a dot on the icon’s corner, ringed in the paper', async () => {
      await renderPane({ items: { second: { badge: true } } })

      const mark = dotOf('Second item')
      expect(styleOf(mark)).toMatchObject({
        boxShadow: `0 0 0 2px ${colors.paper}`,
        height: 6,
        position: 'absolute',
      })
    })

    it('rings a dot on the current row in the surface it is lifted onto', async () => {
      await renderPane({ items: { first: { badge: true } } })

      const mark = dotOf('First item')
      expect(styleOf(mark).boxShadow).toBe(`0 0 0 2px ${colors.kansoSurface}`)
    })

    it('sets a trailing figure in mono at 13/18 and 500, ink with tabular figures, at the end', async () => {
      await renderPane({ items: { third: { trailing: '+241.86' } } })

      expect(textStyleOf(labelOf('Third item', '+241.86'))).toMatchObject({
        color: colors.ink,
        fontSize: typography.tLabelSize,
        fontVariant: ['tabular-nums'],
        fontWeight: 500,
        lineHeight: typography.tLabelLineHeight,
        marginStart: 'auto',
      })
    })

    it('draws a figure that is not text as the call site wrote it', async () => {
      await renderPane({
        items: { third: { trailing: <Text testID="own">Own</Text> } },
      })

      expect(within(row('Third item')).getByTestId('own')).toBeTruthy()
    })
  })
})

// The two stories that lead rows with avatars turn off axe's
// label-content-name-mismatch, which counts the avatars' initials as drawn
// words. That is right only while the initials are hidden from a screen
// reader and every other word a row draws is in its name, which this holds
// them to, so the switched-off rule cannot hide a real mismatch.
describe('the stories that turn off label-content-name-mismatch', () => {
  const composed = composeStories(stories, preview)

  it.each(['CurrentProject', 'WithSection'] as const)(
    'keeps %s’s avatars hidden, and every other word a row draws in its name',
    async (name) => {
      const Story = composed[name]
      await render(<Story />)

      const rows = screen.getAllByRole('link')
      // The avatars' initials, two capitals, the one text a row draws that
      // its name leaves out.
      const initials = rows.flatMap((link) =>
        link
          .queryAll((node) => node.type === 'Text')
          .filter((text) => /^[A-Z]{1,2}$/u.test(wordsOf(text)))
          .map((text) => ({ link, text })),
      )
      expect(initials.length).toBeGreaterThan(0)

      for (const { link, text } of initials) {
        expect(hiddenAbove(text, link)).toBe(true)
      }
      for (const link of rows) {
        const label: unknown =
          link.props.accessibilityLabel ?? link.props['aria-label']
        if (typeof label !== 'string') {
          throw new TypeError('expected every row to be named')
        }
        const shown = link
          .queryAll((node) => node.type === 'Text')
          .filter((text) => !hiddenAbove(text, link))
          .map((text) => wordsOf(text))
          .filter((words) => words !== '')
        for (const words of shown) {
          expect(label).toContain(words)
        }
      }
    },
  )
})

// Whether a node, or a node between it and `top`, is hidden from a screen
// reader.
function hiddenAbove(node: TestInstance, top: TestInstance) {
  let at: null | TestInstance = node
  while (at !== null && at !== top) {
    if (
      at.props['aria-hidden'] === true ||
      at.props.accessibilityElementsHidden === true ||
      at.props.importantForAccessibility === 'no-hide-descendants'
    ) {
      return true
    }
    at = at.parent
  }
  return false
}

// The words a host text draws directly, its string children joined.
function wordsOf(text: TestInstance) {
  return text.children
    .filter((part): part is string => typeof part === 'string')
    .join('')
    .trim()
}
