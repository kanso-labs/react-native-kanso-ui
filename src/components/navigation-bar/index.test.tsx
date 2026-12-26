import type { ReactNode } from 'react'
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
import { Dimensions, I18nManager, StyleSheet, Text } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { NavigationBarItemProps, NavigationTabBarProps } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { NavigationBar, NavigationTabBar } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { RouterProvider } from '../../router'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { breakpoints } from '../../tokens/defaults'

let mockForced = false

jest.mock('../../field/contrast', () => ({
  ...jest.requireActual<object>('../../field/contrast'),
  useForcedColors: () => mockForced,
}))

let mockReducedMotion = false

// Every timing a destination asks Reanimated for, so a case can read which
// duration and curve the indicator moved over.
const mockTimings: unknown[] = []

jest.mock('react-native-reanimated', () => {
  const actual = jest.requireActual<typeof import('react-native-reanimated')>(
    'react-native-reanimated',
  )
  return {
    __esModule: true,
    ...actual,
    useReducedMotion: () => mockReducedMotion,
    withTiming: (...args: Parameters<typeof actual.withTiming>) => {
      mockTimings.push(args[1])
      return actual.withTiming(...args)
    },
  }
})

const { theme } = scopeFor('light', {})
const { colors, motion, stateLayerOpacity, typography } = theme

const FADED = withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// A window a dp short of the medium class, one at its lower bound, and one
// of an expanded window.
const COMPACT = breakpoints.medium - 1
const MEDIUM = breakpoints.medium
const EXPANDED = breakpoints.expanded

const ICON = <Icon />

const CALL_SITE = StyleSheet.create({ bar: { marginTop: 4 } }).bar

const NO_ITEMS: ItemOverrides = {}

// A theme of its own, which nothing else renders under.
const OWN_THEME: KuiTheme = {}

const ROUTES = [
  { key: 'first-key', name: 'first', params: { id: 1 } },
  { key: 'second-key', name: 'second' },
  { key: 'third-key', name: 'third' },
]

// Each route's options, as both navigators hand them over: a title, an icon
// and nothing else, so a case adds only what it is about.
const DESCRIPTORS: NavigationTabBarProps['descriptors'] = {
  'first-key': { options: { tabBarIcon: iconFor, title: 'First item' } },
  'second-key': { options: { tabBarIcon: iconFor, title: 'Second item' } },
  'third-key': { options: { tabBarIcon: iconFor, title: 'Third item' } },
}

type ItemOverrides = Partial<
  Record<'first' | 'second' | 'third', Partial<NavigationBarItemProps>>
>

afterEach(() => {
  Dimensions.set(INITIAL)
  mockForced = false
  mockReducedMotion = false
  mockTimings.length = 0
  jest.useRealTimers()
})

beforeEach(() => {
  jest.useFakeTimers()
})

// The device's text size, as the platform reports it, which Jest's own
// window sets at twice the default.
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

// The count in the large badge on a destination's icon, after the space that
// sets it apart.
function countOf(name: string) {
  return child(markOf(name).children[1])
}

// The fill in a destination's pill, behind its icon.
function fillOf(name: string) {
  return within(tab(name)).getByTestId('navigation-fill')
}

// What a destination's slot hands an icon, written out where a case can
// read it.
function Icon() {
  const { color, size } = useIconStyle()

  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

// The parameters of a tab icon, written out as the icon.
function iconFor({
  color,
  focused,
  size,
}: {
  readonly color: string
  readonly focused: boolean
  readonly size: number
}): ReactNode {
  return (
    <Text testID="icon">{`${color} ${String(size)}${focused ? ' focused' : ''}`}</Text>
  )
}

// What the icon in a destination was handed: its colour, then its size.
function iconOf(name: string) {
  const text: unknown = within(tab(name)).getByTestId('icon').props.children
  if (typeof text !== 'string') {
    throw new TypeError('expected the icon to write a string')
  }
  return text
}

// The slot holding a destination's icon, and the badge on it.
function iconSlotOf(name: string) {
  return child(pillOf(name).children.at(-1))
}

// A destination's label, which comes first in the tree.
function labelOf(name: string) {
  return child(
    tab(name).children.find(
      (node) => typeof node !== 'string' && node.type === 'Text',
    ),
  )
}

// The badge's mark on a destination's icon. The large badge over a corner is
// held in a pin.
function markOf(name: string) {
  const last = pinOf(name)
  return last.props['aria-hidden'] === true ? last : child(last.children[0])
}

// The 56dp by 32dp pill a destination holds its icon, its fill and its
// layers in, after its label.
function pillOf(name: string) {
  return child(tab(name).children.at(-1))
}

// What follows a destination's icon in its badge: the mark, or the pin
// holding the large badge.
function pinOf(name: string) {
  return child(child(iconSlotOf(name).children[0]).children[1])
}

// Renders a bar of three destinations, the second one current unless a case
// says otherwise.
async function renderBar({
  items = NO_ITEMS,
  selectedRoute = '/second',
  width = COMPACT,
}: {
  readonly items?: ItemOverrides
  readonly selectedRoute?: string
  readonly width?: number
} = {}) {
  resize(width)
  return render(<Sample items={items} selectedRoute={selectedRoute} />)
}

// Renders the tab bar adapter over the three routes, as Expo Router hands
// them over, the given one focused.
async function renderExpoTabs({
  defaultPrevented = false,
  index = 0,
}: {
  readonly defaultPrevented?: boolean
  readonly index?: number
} = {}) {
  const emit = jest.fn<(event: unknown) => unknown>(() => ({
    defaultPrevented,
  }))
  const navigateToTab = jest.fn<(routeKey: string) => void>()
  const tabs = {
    descriptors: DESCRIPTORS,
    emitter: { emit },
    navigateToTab,
    state: { index, routes: ROUTES },
    testID: 'bar',
  }
  resize(COMPACT)
  await render(<NavigationTabBar {...tabs} />)
  return { emit, navigateToTab }
}

// Renders the tab bar adapter over the three routes, as React Navigation
// hands them over, the given one focused.
async function renderTabs({
  defaultPrevented = false,
  descriptors = DESCRIPTORS,
  index = 0,
  width = COMPACT,
}: {
  readonly defaultPrevented?: boolean
  readonly descriptors?: NavigationTabBarProps['descriptors']
  readonly index?: number
  readonly width?: number
} = {}) {
  const emit = jest.fn<(event: unknown) => unknown>(() => ({
    defaultPrevented,
  }))
  const navigate = jest.fn<(name: string, params?: object) => void>()
  const tabs = {
    descriptors,
    navigation: { emit, navigate },
    state: { index, routes: ROUTES },
    testID: 'bar',
  }
  resize(width)
  await render(<NavigationTabBar {...tabs} />)
  return { emit, navigate }
}

// The window as the platform reports it when it changes, which is what the
// size class follows. The text size a case set stays as it is.
function resize(width: number) {
  Dimensions.set({
    screen: Dimensions.get('screen'),
    window: { ...Dimensions.get('window'), width },
  })
}

// The row the destinations are laid out in, inside the safe area.
function rowOf() {
  return child(safeAreaOf().children[0])
}

// The safe area, inside the provider of its own it reads its insets from,
// after the hairline.
function safeAreaOf() {
  return child(child(screen.getByTestId('bar').children.at(-1)).children[0])
}

function Sample({
  items = NO_ITEMS,
  selectedRoute,
}: {
  readonly items?: ItemOverrides
  readonly selectedRoute?: string
}) {
  return (
    <NavigationBar selectedRoute={selectedRoute} testID="bar">
      <NavigationBar.Item href="/first" icon={ICON} {...items.first}>
        First item
      </NavigationBar.Item>
      <NavigationBar.Item href="/second" icon={ICON} {...items.second}>
        Second item
      </NavigationBar.Item>
      <NavigationBar.Item href="/third" icon={ICON} {...items.third}>
        Third item
      </NavigationBar.Item>
    </NavigationBar>
  )
}

// How opaque a destination's fill is, once the frame has run.
async function shownOf(name: string) {
  await act(() => {
    jest.advanceTimersByTime(0)
  })
  return getAnimatedStyle(fillOf(name)).opacity
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function tab(name: string) {
  return screen.getByRole('tab', { name })
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// How much of its whole width a destination's fill is drawn at, once the
// frame has run.
async function widthOf(name: string): Promise<number> {
  await act(() => {
    jest.advanceTimersByTime(0)
  })
  const drawn = JSON.stringify(getAnimatedStyle(fillOf(name)).transform)
  return Number(/"scaleX":([\d.]+)/.exec(drawn)?.[1])
}

describe('NavigationBar', () => {
  describe('semantics', () => {
    it('is a tab list of its destinations, each a tab named by its label', async () => {
      await renderBar()

      expect(screen.getByTestId('bar').props.role).toBe('tablist')
      expect(screen.getAllByRole('tab')).toHaveLength(3)
      expect(tab('First item')).toBeTruthy()
      expect(tab('Third item')).toBeTruthy()
    })

    it('selects the destination whose href is the selected route', async () => {
      await renderBar({ selectedRoute: '/third' })

      expect(screen.getByRole('tab', { selected: true })).toBe(
        tab('Third item'),
      )
      expect(tab('First item')).not.toBeSelected()
      expect(tab('Second item')).not.toBeSelected()
    })

    it('selects nothing for a route no destination has', async () => {
      await renderBar({ selectedRoute: '/elsewhere' })

      expect(screen.queryByRole('tab', { selected: true })).toBeNull()
    })

    it('takes `isCurrent` over the match, for a route nested under one', async () => {
      await renderBar({
        items: { first: { isCurrent: true }, second: { isCurrent: false } },
        selectedRoute: '/second',
      })

      expect(screen.getByRole('tab', { selected: true })).toBe(
        tab('First item'),
      )
    })

    it('follows its label with the badge’s words in its name', async () => {
      await renderBar({ items: { first: { badge: 3, badgeLabel: '3 new' } } })

      expect(tab('First item 3 new')).toBeTruthy()
    })

    it('leaves the badge’s words out once the badge is gone', async () => {
      await renderBar({
        items: { first: { badge: false, badgeLabel: '3 new' } },
      })

      expect(tab('First item')).toBeTruthy()
    })

    it('takes a name of its own over the label and the badge’s words', async () => {
      await renderBar({
        items: {
          first: { 'aria-label': 'Label', badge: 3, badgeLabel: '3 new' },
        },
      })

      expect(tab('Label')).toBeTruthy()
    })

    it('says a disabled destination is disabled', async () => {
      await renderBar({ items: { first: { isDisabled: true } } })

      expect(tab('First item')).toBeDisabled()
    })
  })

  describe('pressing a destination', () => {
    it('goes to its href through the router, after its own handler', async () => {
      const calls: string[] = []
      const navigate = jest.fn((href: string) => {
        calls.push(`navigate ${href}`)
      })
      const onPress = jest.fn(() => {
        calls.push('onPress')
      })
      const sample = { items: { third: { onPress } } }
      resize(COMPACT)
      await render(
        <RouterProvider navigate={navigate}>
          <Sample {...sample} />
        </RouterProvider>,
      )

      await fireEvent.press(tab('Third item'))

      expect(calls).toEqual(['onPress', 'navigate /third'])
    })

    it('goes nowhere while disabled', async () => {
      const navigate = jest.fn()
      const sample = { items: { third: { isDisabled: true } } }
      resize(COMPACT)
      await render(
        <RouterProvider navigate={navigate}>
          <Sample {...sample} />
        </RouterProvider>,
      )

      await fireEvent.press(tab('Third item'))

      expect(navigate).not.toHaveBeenCalled()
    })
  })

  describe('the bar', () => {
    it('is Kanso’s surface, at least 72dp tall: 8dp above, 12dp below, 4dp at either end', async () => {
      await renderBar()

      expect(styleOf(screen.getByTestId('bar')).backgroundColor).toBe(
        colors.kansoSurface,
      )
      expect(styleOf(rowOf())).toMatchObject({
        flexDirection: 'row',
        minHeight: 72,
        paddingBottom: 12,
        paddingHorizontal: 4,
        paddingTop: 8,
      })
    })

    it('draws a 1dp divider hairline over its top edge, inside its height', async () => {
      await renderBar()

      expect(
        styleOf(screen.getByTestId('navigation-bar-hairline')),
      ).toMatchObject({
        backgroundColor: colors.divider,
        height: 1,
        position: 'absolute',
        top: 0,
      })
    })

    it('draws the hairline as a border in the mode’s text colour under forced colours', async () => {
      mockForced = true
      await renderBar()

      expect(screen.queryByTestId('navigation-bar-hairline')).toBeNull()
      expect(styleOf(screen.getByTestId('bar'))).toMatchObject({
        borderTopColor: 'CanvasText',
        borderTopWidth: 1,
      })
    })

    it('keeps its destinations clear of the bottom and the sides', async () => {
      await renderBar()

      expect(child(screen.getByTestId('bar').children.at(-1)).type).toBe(
        'RNCSafeAreaProvider',
      )
      expect(safeAreaOf().type).toBe('RNCSafeAreaView')
      expect(safeAreaOf().props.edges).toEqual({
        bottom: 'additive',
        left: 'additive',
        right: 'additive',
        top: 'off',
      })
    })

    it('paints its surface around the inset', async () => {
      await renderBar()

      expect(styleOf(safeAreaOf()).backgroundColor).toBeUndefined()
    })

    it('lands the call site’s style on the bar', async () => {
      resize(COMPACT)
      await render(<NavigationBar style={CALL_SITE} testID="bar" />)

      expect(styleOf(screen.getByTestId('bar'))).toMatchObject({
        backgroundColor: colors.kansoSurface,
        marginTop: 4,
      })
    })

    // Kanso puts the same destinations in a NavigationPane on a wide screen,
    // so the bar has no wider form.
    it.each([COMPACT, MEDIUM, EXPANDED])(
      'keeps the same form in a window %pdp wide',
      async (width) => {
        await renderBar({ width })

        expect(styleOf(tab('First item'))).toMatchObject({
          flexDirection: 'column-reverse',
          flexGrow: 1,
        })
        expect(screen.getByTestId('bar').children).toHaveLength(2)
      },
    )
  })

  describe('a destination', () => {
    it('takes an equal column of the bar, at least 52dp tall, 4dp in from either side', async () => {
      await renderBar()

      expect(styleOf(tab('First item'))).toMatchObject({
        alignItems: 'center',
        borderRadius: 12,
        flexBasis: 0,
        flexGrow: 1,
        gap: 4,
        minHeight: 52,
        minWidth: 0,
        paddingHorizontal: 4,
      })
    })

    it('holds its icon in a 56dp by 32dp pill, rounded to half its height', async () => {
      await renderBar()

      expect(styleOf(pillOf('First item'))).toMatchObject({
        borderRadius: 16,
        height: 32,
        width: 56,
      })
      expect(within(iconSlotOf('First item')).getByTestId('icon')).toBeTruthy()
    })

    it('puts the label first in the tree, drawn under the pill', async () => {
      await renderBar({ items: { first: { badge: 3 } } })

      expect(child(tab('First item').children[0])).toBe(labelOf('First item'))
      expect(styleOf(tab('First item')).flexDirection).toBe('column-reverse')
    })

    it('draws `currentIcon` while current, and `icon` otherwise', async () => {
      const current = <Text testID="current-icon">Current</Text>
      await renderBar({
        items: {
          first: { currentIcon: current },
          second: { currentIcon: current },
        },
      })

      expect(
        within(tab('Second item')).getByTestId('current-icon'),
      ).toBeTruthy()
      expect(within(tab('First item')).queryByTestId('current-icon')).toBeNull()
      expect(within(tab('First item')).getByTestId('icon')).toBeTruthy()
    })
  })

  describe('colours', () => {
    it('fills the current pill with ink and draws its icon in on-ink', async () => {
      await renderBar()

      expect(styleOf(fillOf('Second item')).backgroundColor).toBe(colors.ink)
      expect(await shownOf('Second item')).toBe(1)
      expect(iconOf('Second item')).toBe(`${colors.onInk} 24`)
    })

    it('sets the current label in ink at 700', async () => {
      await renderBar()

      expect(textStyleOf(labelOf('Second item'))).toMatchObject({
        color: colors.ink,
        fontWeight: 700,
      })
    })

    it('draws every other in ink-muted, its label at 500, its pill unfilled', async () => {
      await renderBar()

      expect(iconOf('First item')).toBe(`${colors.inkMuted} 24`)
      expect(textStyleOf(labelOf('First item'))).toMatchObject({
        color: colors.inkMuted,
        fontWeight: 500,
      })
      expect(await shownOf('First item')).toBe(0)
    })

    it('fades a disabled destination’s icon and label, current or not', async () => {
      await renderBar({ items: { second: { isDisabled: true } } })

      expect(iconOf('Second item')).toBe(`${FADED} 24`)
      expect(textStyleOf(labelOf('Second item'))).toMatchObject({
        color: FADED,
        fontWeight: 500,
      })
    })

    it('borders the current pill in Highlight under forced colours', async () => {
      mockForced = true
      await renderBar()

      expect(styleOf(pillOf('Second item'))).toMatchObject({
        borderColor: 'Highlight',
        borderWidth: 2,
      })
      expect(styleOf(pillOf('First item')).borderWidth).toBeUndefined()
    })
  })

  describe('the label', () => {
    it('is set in t-caption, on one line', async () => {
      atFontScale(1)
      await renderBar()

      expect(textStyleOf(labelOf('First item'))).toMatchObject({
        fontSize: typography.tCaptionSize,
        lineHeight: typography.tCaptionLineHeight,
      })
      expect(labelOf('First item').props.numberOfLines).toBe(1)
    })

    // An ellipsis would cut the name a reader asked to see larger, so a
    // label takes the lines it needs, as web's does.
    it('wraps, centred, once the text is enlarged', async () => {
      atFontScale(1.3)
      await renderBar()

      // Across the whole destination, so Android lays it out at the width
      // it measured it at (#851).
      expect(textStyleOf(labelOf('First item'))).toMatchObject({
        alignSelf: 'stretch',
        textAlign: 'center',
      })
      // From the top, the end of the reversed column, so the pills stay on
      // one line when one label wraps onto more lines than another.
      expect(styleOf(tab('First item'))).toMatchObject({
        flexDirection: 'column-reverse',
        justifyContent: 'flex-end',
      })
    })

    // Android's hyphenation broke words that fit whole, so a label breaks
    // between its words alone, a line a word at most. A word wider than the
    // destination would take a line more, and the label shrinks to fit
    // instead.
    it('wraps an enlarged label between its words, shrinking it to keep a word whole', async () => {
      atFontScale(1.3)
      await renderBar()

      expect(labelOf('First item').props).toMatchObject({
        adjustsFontSizeToFit: true,
        android_hyphenationFrequency: 'none',
        numberOfLines: 2,
      })
    })

    it('gives an enlarged label a line for each word it can break between', async () => {
      atFontScale(1.3)
      resize(COMPACT)
      await render(
        <NavigationBar selectedRoute="/first">
          <NavigationBar.Item href="/first" icon={ICON}>
            Long-form label text
          </NavigationBar.Item>
          <NavigationBar.Item href="/second" icon={ICON}>
            {'Joined label'}
          </NavigationBar.Item>
          <NavigationBar.Item href="/third" icon={ICON}>
            {'Zero​width'}
          </NavigationBar.Item>
        </NavigationBar>,
      )

      expect(labelOf('Long-form label text').props.numberOfLines).toBe(4)
      expect(labelOf('Joined label').props.numberOfLines).toBe(1)
      expect(labelOf('Zero​width').props.numberOfLines).toBe(2)
    })

    it('lets an enlarged label that is not a string wrap as it needs', async () => {
      atFontScale(1.3)
      resize(COMPACT)
      await render(
        <NavigationBar selectedRoute="/first">
          <NavigationBar.Item aria-label="Label" href="/first" icon={ICON}>
            <Text>Label</Text>
          </NavigationBar.Item>
        </NavigationBar>,
      )

      expect(labelOf('Label').props.numberOfLines).toBeUndefined()
      expect(labelOf('Label').props.adjustsFontSizeToFit).toBeUndefined()
    })

    it('does not shrink a label at the device’s own text size', async () => {
      atFontScale(1)
      await renderBar()

      expect(labelOf('First item').props.adjustsFontSizeToFit).toBeUndefined()
    })
  })

  describe('the fill', () => {
    it('grows from its centre behind a destination as it becomes current, over long2 on the emphasized curve', async () => {
      await renderBar()
      expect(await widthOf('First item')).toBeCloseTo(0.4)
      expect(await shownOf('First item')).toBe(0)

      mockTimings.length = 0
      await screen.rerender(<Sample selectedRoute="/first" />)

      // One move for the destination left and one for the one opened.
      const move = expect.objectContaining({
        duration: motion.durationLong2,
        easing: expect.objectContaining({
          bezier: [...motion.easingEmphasized],
        }),
      })
      expect(mockTimings).toEqual([move, move])

      const start = await widthOf('First item')
      await act(() => {
        jest.advanceTimersByTime(motion.durationLong2 / 5)
      })
      const early = await widthOf('First item')
      await act(() => {
        jest.advanceTimersByTime(motion.durationLong2 / 5)
      })
      const late = await widthOf('First item')

      expect(start).toBeLessThan(early)
      expect(early).toBeLessThan(late)
      expect(late).toBeLessThan(1)

      await act(() => {
        jest.advanceTimersByTime(motion.durationLong2)
      })

      expect(await widthOf('First item')).toBe(1)
      expect(await shownOf('First item')).toBe(1)
    })

    it('shrinks back behind the destination it leaves, and out of sight', async () => {
      await renderBar()
      expect(await widthOf('Second item')).toBe(1)

      await screen.rerender(<Sample selectedRoute="/first" />)
      await act(() => {
        jest.advanceTimersByTime(motion.durationLong2 / 5)
      })

      const midway = await widthOf('Second item')
      expect(midway).toBeGreaterThan(0.4)
      expect(midway).toBeLessThan(1)

      await act(() => {
        jest.advanceTimersByTime(motion.durationLong2)
      })

      expect(await widthOf('Second item')).toBeCloseTo(0.4)
      expect(await shownOf('Second item')).toBe(0)
    })

    it('moves at once under reduced motion', async () => {
      mockReducedMotion = true
      await renderBar()

      await screen.rerender(<Sample selectedRoute="/first" />)

      expect(await shownOf('First item')).toBe(1)
      expect(await widthOf('First item')).toBe(1)
      expect(await shownOf('Second item')).toBe(0)
      expect(mockTimings).toEqual([])
    })
  })

  describe('feedback', () => {
    it('lays Kanso’s layers on the pill in ink-muted', async () => {
      await renderBar()

      await fireEvent(tab('First item'), 'hoverIn')

      const layer = child(pillOf('First item').children[1])
      expect(layer.props.importantForAccessibility).toBe('no-hide-descendants')
      expect(styleOf(child(layer.children[0]))).toMatchObject({
        backgroundColor: colors.inkMuted,
        opacity: stateLayerOpacity.kansoHover,
      })
    })

    it('lays them in on-ink over the current pill', async () => {
      await renderBar()

      await fireEvent(tab('Second item'), 'hoverIn')

      const layer = child(pillOf('Second item').children[1])
      expect(styleOf(child(layer.children[0])).backgroundColor).toBe(
        colors.onInk,
      )
    })

    it('rings the whole destination with Kanso’s ring, 2dp outside', async () => {
      await renderBar()

      await fireEvent(tab('First item'), 'focus')

      expect(styleOf(tab('First item'))).toMatchObject({
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineWidth: 2,
      })
      expect(styleOf(pillOf('First item')).outlineWidth).toBeUndefined()
    })

    it('draws no layer on a disabled destination', async () => {
      await renderBar({ items: { first: { isDisabled: true } } })

      await fireEvent(tab('First item'), 'hoverIn')

      const layer = child(pillOf('First item').children[1])
      expect(styleOf(child(layer.children[0])).opacity).toBe(0)
    })
  })

  describe('badges', () => {
    it('draws the small dot for `true`, ringed in the bar’s own surface', async () => {
      await renderBar({ items: { first: { badge: true } } })

      expect(styleOf(markOf('First item'))).toMatchObject({
        backgroundColor: colors.ink,
        boxShadow: `0 0 0 2px ${colors.kansoSurface}`,
        end: 0,
        height: 6,
        position: 'absolute',
        top: 0,
        width: 6,
      })
      expect(markOf('First item').children).toHaveLength(0)
    })

    it('rings a count over the current pill in the bar’s surface too', async () => {
      await renderBar({ items: { second: { badge: 3 } } })

      expect(styleOf(markOf('Second item')).boxShadow).toBe(
        `0 0 0 2px ${colors.kansoSurface}`,
      )
    })

    it('draws Kanso’s count holding a number, on the icon’s corner', async () => {
      await renderBar({ items: { first: { badge: 3 } } })

      expect(styleOf(markOf('First item'))).toMatchObject({
        backgroundColor: colors.ink,
        minHeight: 20,
        minWidth: 20,
        paddingHorizontal: 6,
      })
      expect(styleOf(pinOf('First item'))).toMatchObject({
        end: 12,
        position: 'absolute',
      })
      expect(countOf('First item').children).toEqual(['3'])
    })

    it('caps a count at 999+', async () => {
      await renderBar({ items: { first: { badge: 1000 } } })

      expect(countOf('First item').children).toEqual(['999+'])
    })

    it('hides the badge from a screen reader, so the label stays the name', async () => {
      await renderBar({ items: { first: { badge: 3 } } })

      expect(markOf('First item').props['aria-hidden']).toBe(true)
      expect(tab('First item')).toBeTruthy()
    })

    it('draws nothing for `false`', async () => {
      await renderBar({ items: { first: { badge: false } } })

      expect(iconSlotOf('First item').children).toHaveLength(1)
      expect(within(iconSlotOf('First item')).getByTestId('icon')).toBeTruthy()
    })
  })

  describe('in a right-to-left layout', () => {
    it('places the badge from its end, which the layout turns over', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      const sample = { items: { first: { badge: 3 }, second: { badge: true } } }
      resize(COMPACT)
      await render(
        <ThemeScope theme={OWN_THEME}>
          <Sample {...sample} />
        </ThemeScope>,
      )

      expect(styleOf(pinOf('First item'))).toMatchObject({ end: 12 })
      expect(styleOf(markOf('Second item'))).toMatchObject({ end: 0 })
      expect(styleOf(pinOf('First item')).right).toBeUndefined()
      expect(styleOf(markOf('Second item')).right).toBeUndefined()
      expect(styleOf(rowOf()).flexDirection).toBe('row')
    })
  })
})

describe('NavigationTabBar', () => {
  it('draws a destination per route, named by its title, the focused one selected', async () => {
    await renderTabs({ index: 1 })

    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByRole('tab', { selected: true })).toBe(tab('Second item'))
  })

  it('follows the focused route as the navigator moves', async () => {
    const tabs = {
      descriptors: DESCRIPTORS,
      navigation: { emit: jest.fn(), navigate: jest.fn() },
      testID: 'bar',
    }
    const first = { ...tabs, state: { index: 0, routes: ROUTES } }
    const third = { ...tabs, state: { index: 2, routes: ROUTES } }
    resize(COMPACT)
    await render(<NavigationTabBar {...first} />)

    await screen.rerender(<NavigationTabBar {...third} />)

    expect(screen.getByRole('tab', { selected: true })).toBe(tab('Third item'))
  })

  it('labels a route by its name where it has no title', async () => {
    await renderTabs({
      descriptors: { ...DESCRIPTORS, 'third-key': { options: {} } },
    })

    expect(tab('third')).toBeTruthy()
  })

  it('labels a route by its tab bar label over its title', async () => {
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'third-key': { options: { tabBarLabel: 'Label', title: 'Title' } },
      },
    })

    expect(tab('Label')).toBeTruthy()
  })

  it('hands a label function the title, colour, focus and position', async () => {
    const tabBarLabel = jest.fn(() => 'Drawn')
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'first-key': { options: { tabBarLabel, title: 'First item' } },
      },
    })

    expect(tabBarLabel).toHaveBeenLastCalledWith({
      children: 'First item',
      color: colors.ink,
      focused: true,
      position: 'below-icon',
    })
    expect(tab('First item')).toBeTruthy()
    expect(labelOf('First item').children).toEqual(['Drawn'])
  })

  it('draws each icon at 24dp in the destination’s colour', async () => {
    await renderTabs()

    expect(iconOf('First item')).toBe(`${colors.onInk} 24 focused`)
    expect(iconOf('Second item')).toBe(`${colors.inkMuted} 24`)
  })

  it('names a route by its accessibility label, and lands its test id', async () => {
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'first-key': {
          options: {
            tabBarAccessibilityLabel: 'First item, 3 new',
            tabBarButtonTestID: 'first-tab',
            title: 'First item',
          },
        },
      },
    })

    expect(screen.getByTestId('first-tab')).toBe(tab('First item, 3 new'))
  })

  it.each<[number | string, string]>([
    [3, '3'],
    ['12', '12'],
  ])('draws a badge of %p as its count', async (badge, count) => {
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'second-key': {
          options: {
            tabBarBadge: badge,
            tabBarIcon: iconFor,
            title: 'Second item',
          },
        },
      },
    })

    expect(countOf('Second item').children).toEqual([count])
  })

  it('draws any other string as the small dot', async () => {
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'second-key': {
          options: {
            tabBarBadge: 'New',
            tabBarIcon: iconFor,
            title: 'Second item',
          },
        },
      },
    })

    expect(styleOf(markOf('Second item'))).toMatchObject({ height: 6 })
    expect(markOf('Second item').children).toHaveLength(0)
  })

  it('draws no badge for an empty string', async () => {
    await renderTabs({
      descriptors: {
        ...DESCRIPTORS,
        'second-key': {
          options: {
            tabBarBadge: '',
            tabBarIcon: iconFor,
            title: 'Second item',
          },
        },
      },
    })

    expect(iconSlotOf('Second item').children).toHaveLength(1)
  })

  describe('on React Navigation', () => {
    it('reports a press, then navigates to the route', async () => {
      const { emit, navigate } = await renderTabs()

      await fireEvent.press(tab('Second item'))

      expect(emit).toHaveBeenCalledWith({
        canPreventDefault: true,
        target: 'second-key',
        type: 'tabPress',
      })
      expect(navigate).toHaveBeenCalledWith('second', undefined)
    })

    it('passes the route’s params on', async () => {
      const { navigate } = await renderTabs({ index: 2 })

      await fireEvent.press(tab('First item'))

      expect(navigate).toHaveBeenCalledWith('first', { id: 1 })
    })

    it('stays where a listener prevents the press', async () => {
      const { emit, navigate } = await renderTabs({ defaultPrevented: true })

      await fireEvent.press(tab('Second item'))

      expect(emit).toHaveBeenCalled()
      expect(navigate).not.toHaveBeenCalled()
    })

    it('reports a press on the focused route without moving', async () => {
      const { emit, navigate } = await renderTabs()

      await fireEvent.press(tab('First item'))

      expect(emit).toHaveBeenCalledWith(
        expect.objectContaining({ target: 'first-key', type: 'tabPress' }),
      )
      expect(navigate).not.toHaveBeenCalled()
    })

    it('reports a long press', async () => {
      const { emit, navigate } = await renderTabs()

      await fireEvent(tab('Third item'), 'longPress')

      expect(emit).toHaveBeenCalledWith({
        target: 'third-key',
        type: 'tabLongPress',
      })
      expect(navigate).not.toHaveBeenCalled()
    })
  })

  describe('on Expo Router', () => {
    it('reports a press, then navigates to the route’s key', async () => {
      const { emit, navigateToTab } = await renderExpoTabs()

      await fireEvent.press(tab('Third item'))

      expect(emit).toHaveBeenCalledWith({
        canPreventDefault: true,
        target: 'third-key',
        type: 'tabPress',
      })
      expect(navigateToTab).toHaveBeenCalledWith('third-key')
    })

    it('stays where a listener prevents the press', async () => {
      const { emit, navigateToTab } = await renderExpoTabs({
        defaultPrevented: true,
      })

      await fireEvent.press(tab('Third item'))

      expect(emit).toHaveBeenCalled()
      expect(navigateToTab).not.toHaveBeenCalled()
    })
  })
})
