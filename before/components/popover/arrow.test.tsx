import type { ComponentRef } from 'react'
import type {
  HostInstance,
  MeasureInWindowOnSuccessCallback,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useRef } from 'react'
import {
  Dimensions,
  I18nManager,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import type { PopoverContentProps, PopoverSide } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { Popover } from '.'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { Button } from '../button'

// A popover's arrow: drawn only when asked for, on the panel's edge facing
// the trigger on each side, aimed at the trigger's middle as the panel
// shifts and flips, mirrored in a right-to-left layout, part of the panel's
// surface in every scheme, and outlined under forced colours on the web. The
// drawn shape, which Jest cannot lay out, is read in Chromium in
// ./arrow.browser.test.tsx.

type Frame = readonly [x: number, y: number, width: number, height: number]

// What React Native's Jest preset draws a View as: a class component holding
// its props, with the native methods on its prototype.
type MockedView = Pick<HostInstance, 'measureInWindow'> & {
  readonly props: ViewProps
}

let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, shadows, spacing } = theme

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

// Where `measureInWindow` reports each view: the trigger in the middle of a
// 400 by 800 window, one at its bottom edge, two near or at its left edge,
// one wider than the rest, and the overlay layer filling the window.
const FRAMES: Readonly<Record<string, Frame>> = {
  bottomEdge: [180, 760, 40, 30],
  leftEdge: [0, 300, 10, 40],
  nearLeft: [20, 300, 60, 40],
  trigger: [180, 300, 40, 40],
  wide: [100, 300, 120, 40],
}
const LAYER: Frame = [0, 0, 400, 800]

// The width every case lays the panel out at unless it names another.
const PANEL_WIDTH = 200

// How far the point reaches past the panel's edge, which the panel moves
// further from its trigger.
const REACH = 9

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product colour over each, and
// every demo scheme the Theming pages draw the library in.
const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
  KuiTheme,
])[] = [
  ['light', 'light', undefined, {}],
  ['dark', 'dark', undefined, {}],
  ['the sample product colour in light', 'light', PRODUCT, {}],
  ['the sample product colour in dark', 'dark', PRODUCT, {}],
  ...Object.entries(demoThemes).map(
    ([name, { theme: map }]) =>
      [`the ${name} demo scheme`, 'light', undefined, map] as const,
  ),
]

function arrow() {
  return screen.getByTestId('popover-arrow', { includeHiddenElements: true })
}

function diamond() {
  return screen.getByTestId('popover-arrow-diamond', {
    includeHiddenElements: true,
  })
}

// Answers the browser's forced-colours media query with `matches`.
function forceColors(matches: boolean) {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    value: () => ({
      addEventListener() {},
      matches,
      removeEventListener() {},
    }),
  })
}

function isMockedView(value: unknown): value is MockedView {
  return (
    typeof value === 'object' && value !== null && 'measureInWindow' in value
  )
}

// Reports the panel's size, which is what places it.
async function laidOut(width = PANEL_WIDTH, height = 100) {
  await fireEvent(panel(), 'layout', {
    nativeEvent: { layout: { height, width, x: 0, y: 0 } },
  })
}

// The middle of the frame `at` names, along the edge the arrow sits on.
function middleOf(at: string, across: boolean) {
  const [x, y, width, height] = FRAMES[at] ?? LAYER

  return across ? x + width / 2 : y + height / 2
}

function panel() {
  return screen.getByTestId('panel')
}

// The panel's left edge in the window, whichever of `left` and `right` holds
// it.
function panelLeft() {
  const { left, right } = styleOf(panel())

  return Number(left ?? right)
}

// An open popover, its panel placed beside the view named `at`.
function Placed({
  at = 'trigger',
  content,
}: {
  readonly at?: string
  readonly content?: Partial<PopoverContentProps>
}) {
  const anchor = useRef<ComponentRef<typeof View>>(null)

  return (
    <>
      <View ref={anchor} testID={at} />
      <Popover defaultOpen>
        <Button>Open</Button>
        <Popover.Content arrow testID="panel" triggerRef={anchor} {...content}>
          <Popover.Title>Headline</Popover.Title>
          <Popover.Description>Supporting line</Popover.Description>
        </Popover.Content>
      </Popover>
    </>
  )
}

async function renderPlaced(
  props: Parameters<typeof Placed>[0] = {},
  size: readonly [number, number] = [200, 100],
) {
  await render(
    <ThemeScope>
      <Placed {...props} />
    </ThemeScope>,
  )
  await laidOut(...size)
}

// The right edge of the frame `at` names, in the window.
function rightEdgeOf(at: string) {
  const [x, , width] = FRAMES[at] ?? LAYER

  return x + width
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
  const metrics = { fontScale: 1, height: 800, scale: 1, width: 400 }
  Dimensions.set({ screen: metrics, window: metrics })
  const prototype: unknown = View.prototype

  if (!isMockedView(prototype)) {
    throw new TypeError('expected the View the Jest preset mocks')
  }

  jest.spyOn(prototype, 'measureInWindow').mockImplementation(function measure(
    this: MockedView,
    callback: MeasureInWindowOnSuccessCallback,
  ) {
    callback(...(FRAMES[this.props.testID ?? ''] ?? LAYER))
  })
})

afterEach(() => {
  mockReducedMotion = false
  Dimensions.set(INITIAL)
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe("a popover's arrow", () => {
  it('is not drawn without `arrow`, and the panel clips to its corner as before', async () => {
    await renderPlaced({ content: { arrow: false } })

    expect(
      screen.queryByTestId('popover-arrow', { includeHiddenElements: true }),
    ).toBeNull()
    expect(styleOf(panel()).overflow).toBe('hidden')
    expect(styleOf(panel()).top).toBe(340 + spacing.sm)
  })

  it('is not drawn until the panel has been placed', async () => {
    await render(
      <ThemeScope>
        <Placed />
      </ThemeScope>,
    )

    expect(
      screen.queryByTestId('popover-arrow', { includeHiddenElements: true }),
    ).toBeNull()
  })

  it('is a 14dp square with a 2dp corner, turned 45°, in the panel’s fill and shadow', async () => {
    await renderPlaced()

    expect(styleOf(diamond())).toMatchObject({
      backgroundColor: colors.surfaceContainer,
      borderRadius: 2,
      boxShadow: shadows.elevation2,
      height: 14,
      transform: [{ rotate: '45deg' }],
      width: 14,
    })
  })

  it('lets the point out past the panel’s edge, and clips the content to the corner', async () => {
    await renderPlaced()

    const scroll = panel().children.find(
      (node) => typeof node !== 'string' && node !== arrow(),
    )

    expect(styleOf(panel()).overflow).toBe('visible')
    expect(panel().children.at(0)).toBe(arrow())
    expect(
      typeof scroll === 'string' || scroll === undefined
        ? undefined
        : styleOf(scroll),
    ).toMatchObject({ borderRadius: theme.radii.md, overflow: 'hidden' })
  })

  it('takes the fill the call site gives the panel', async () => {
    await renderPlaced({ content: { style: { backgroundColor: '#123456' } } })

    expect(styleOf(diamond()).backgroundColor).toBe('#123456')
  })

  it('is hidden from a screen reader, which reads the panel as before', async () => {
    await renderPlaced()

    expect(arrow().props['aria-hidden']).toBe(true)
    expect(arrow().props.importantForAccessibility).toBe('no-hide-descendants')
    expect(screen.queryByTestId('popover-arrow')).toBeNull()
    expect(panel().props.role).toBe('dialog')
  })

  describe('on each side', () => {
    it('sits on the top edge, pointing up at the trigger, on `bottom`', async () => {
      await renderPlaced({ content: { side: 'bottom' } })

      const centre = middleOf('trigger', true) - panelLeft()

      expect(styleOf(panel()).top).toBe(340 + spacing.sm + REACH)
      expect(styleOf(arrow())).toMatchObject({
        height: 40,
        left: centre - 40,
        overflow: 'hidden',
        top: -40,
        width: 80,
      })
      expect(styleOf(diamond())).toMatchObject({ left: 33, top: 33 })
    })

    it('sits on the bottom edge, pointing down at the trigger, on `top`', async () => {
      await renderPlaced({ content: { side: 'top' } })

      const centre = middleOf('trigger', true) - panelLeft()

      expect(styleOf(panel()).top).toBe(300 - spacing.sm - REACH - 100)
      expect(styleOf(arrow())).toMatchObject({
        bottom: -40,
        height: 40,
        left: centre - 40,
      })
      expect(styleOf(diamond())).toMatchObject({ left: 33, top: -7 })
    })

    it('sits on the left edge, pointing left at the trigger, on `right`', async () => {
      await renderPlaced({ content: { side: 'right' } }, [120, 100])

      const centre = middleOf('trigger', false) - Number(styleOf(panel()).top)

      expect(panelLeft()).toBe(220 + spacing.sm + REACH)
      expect(styleOf(arrow())).toMatchObject({
        height: 80,
        left: -40,
        top: centre - 40,
        width: 40,
      })
      expect(styleOf(diamond())).toMatchObject({ left: 33, top: 33 })
    })

    it('sits on the right edge, pointing right at the trigger, on `left`', async () => {
      await renderPlaced({ content: { side: 'left' } }, [120, 100])

      const centre = middleOf('trigger', false) - Number(styleOf(panel()).top)

      expect(panelLeft()).toBe(180 - spacing.sm - REACH - 120)
      expect(styleOf(arrow())).toMatchObject({
        right: -40,
        top: centre - 40,
        width: 40,
      })
      expect(styleOf(diamond())).toMatchObject({ left: -7, top: 33 })
    })
  })

  describe('as the panel moves to fit the window', () => {
    it('comes round to the top edge with a panel flipped from `top` to below', async () => {
      await renderPlaced(
        { at: 'trigger', content: { side: 'top' } },
        [200, 400],
      )

      expect(Number(styleOf(panel()).top)).toBeGreaterThan(340)
      expect(styleOf(arrow()).top).toBe(-40)
      expect(styleOf(arrow()).bottom).toBeUndefined()
    })

    it('comes round to the bottom edge with a panel flipped from `bottom` to above', async () => {
      await renderPlaced({ at: 'bottomEdge', content: { side: 'bottom' } })

      expect(Number(styleOf(panel()).top)).toBeLessThan(760)
      expect(styleOf(arrow()).bottom).toBe(-40)
    })

    it('stays on the trigger’s middle on a panel shifted along its side', async () => {
      await renderPlaced({ at: 'nearLeft' })

      const centre = middleOf('nearLeft', true) - panelLeft()

      // Centred on the trigger, the panel would start at -50.
      expect(panelLeft()).toBeGreaterThan(-50)
      expect(styleOf(arrow()).left).toBe(centre - 40)
    })

    it('sits in the middle of an edge too short to keep 16dp from both ends', async () => {
      await renderPlaced({ content: { side: 'right' } }, [120, 40])

      expect(styleOf(arrow()).top).toBe(20 - 40)
    })

    it('stops 16dp past its half width from the end of the edge', async () => {
      await renderPlaced({ at: 'leftEdge' })

      expect(middleOf('leftEdge', true) - panelLeft()).toBeLessThan(23)
      expect(styleOf(arrow()).left).toBe(23 - 40)
    })
  })

  describe('in a right-to-left layout', () => {
    beforeEach(() => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
    })

    it('stays on the trigger’s middle with `start` lined up at the right, named by `right` where React Native swaps the sides', async () => {
      jest.replaceProperty(I18nManager, 'doLeftAndRightSwapInRTL', true)
      await renderPlaced({ at: 'wide', content: { align: 'start' } })

      // Swapped, `right` holds the panel's physical left edge.
      const physicalLeft = Number(styleOf(panel()).right)

      expect(physicalLeft + PANEL_WIDTH).toBe(rightEdgeOf('wide'))
      expect(styleOf(arrow()).right).toBe(
        middleOf('wide', true) - physicalLeft - 40,
      )
      expect(styleOf(arrow()).left).toBeUndefined()
      expect(styleOf(diamond()).right).toBe(33)
    })

    it('names the physical sides as they are where an app turns the swap off', async () => {
      jest.replaceProperty(I18nManager, 'doLeftAndRightSwapInRTL', false)
      await renderPlaced({ at: 'wide', content: { align: 'end' } })

      const physicalLeft = Number(styleOf(panel()).left)

      const [triggerLeft] = FRAMES.wide

      // `end` in a right-to-left layout is the trigger's left edge.
      expect(physicalLeft).toBe(triggerLeft)
      expect(styleOf(arrow()).left).toBe(
        middleOf('wide', true) - physicalLeft - 40,
      )
    })
  })

  it('is drawn once placed under reduced motion too', async () => {
    mockReducedMotion = true
    await renderPlaced()
    await act(() => {
      jest.advanceTimersByTime(0)
    })

    expect(arrow()).toBeTruthy()
  })

  describe('under forced colours on the web', () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'web')
      forceColors(true)
    })

    afterEach(() => {
      Reflect.deleteProperty(globalThis, 'matchMedia')
    })

    it('outlines the two edges of the point facing away from the panel', async () => {
      await renderPlaced({ content: { side: 'bottom' } })

      expect(styleOf(diamond())).toMatchObject({
        borderColor: 'CanvasText',
        borderLeftWidth: 1,
        borderTopWidth: 1,
      })
      expect(styleOf(diamond()).borderRightWidth).toBeUndefined()
      expect(styleOf(diamond()).borderBottomWidth).toBeUndefined()
      // Its clip starts at the outer side of the panel's 1dp edge, so the
      // point covers the edge where the two cross.
      expect(styleOf(panel()).borderWidth).toBe(1)
      expect(styleOf(arrow()).top).toBe(-41)
    })

    it.each([
      ['top', 'borderBottomWidth', 'borderRightWidth'],
      ['right', 'borderBottomWidth', 'borderLeftWidth'],
      ['left', 'borderTopWidth', 'borderRightWidth'],
    ] satisfies readonly (readonly [PopoverSide, string, string])[])(
      'outlines the point’s outward edges on `%s`',
      async (side, one, two) => {
        await renderPlaced({ content: { side } }, [120, 100])

        expect(styleOf(diamond())).toMatchObject({ [one]: 1, [two]: 1 })
      },
    )

    it('draws no outline when the mode is off', async () => {
      forceColors(false)
      await renderPlaced()

      expect(styleOf(diamond()).borderTopWidth).toBeUndefined()
      expect(styleOf(arrow()).top).toBe(-40)
    })
  })

  describe.each(SCHEMES)('in %s', (_name, scheme, product, map) => {
    it('takes the panel’s fill and shadow as drawn', async () => {
      const scoped = scopeFor(scheme, map, product).theme
      await render(
        <ThemeScope productTheme={product} scheme={scheme} theme={map}>
          <Placed />
        </ThemeScope>,
      )
      await laidOut()

      expect(styleOf(diamond()).backgroundColor).toBe(
        styleOf(panel()).backgroundColor,
      )
      expect(styleOf(diamond()).boxShadow).toBe(styleOf(panel()).boxShadow)
      expect(styleOf(diamond()).boxShadow).toBe(scoped.shadows.elevation2)
    })
  })
})
