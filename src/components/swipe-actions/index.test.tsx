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
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { useCallback, useMemo, useState } from 'react'
import {
  AccessibilityInfo,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { SwipeAction, SwipeActionsProps, SwipeSide } from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { SwipeActions } from '.'
import { ClockGlyph, CloseGlyph } from '../../glyphs'
import { Ground } from '../../ground'
import { touchedScreen } from '../../swipe'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'
import { Dialog } from '../dialog'
import { ListItem } from '../list-item'

// What the next row the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes.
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

// A press with no point on the page, on an action that measures nothing, so
// the ripple waits and the pressed layer is what is drawn.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

const { theme: light } = scopeFor('light', {})

// How wide the row and each side's actions are laid out, and one frame at
// sixty a second.
const ROW = 360
const PANEL = 176
const FRAME = 16

const NO_THEME: KuiTheme = {}

// A press the row's menu button stands in for.
const NOTHING = () => undefined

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

// A drag carried through to its end with Gesture Handler's own helper, across
// `translationX` dp, let go moving at `velocityX`.
async function drag(
  translationX: number,
  { testID = 'row', velocityX = 0 } = {},
) {
  await act(() => {
    fireGestureHandler(getByGestureTestId(`${testID}-swipe`), [
      { state: State.BEGAN, translationX: 0, velocityX: 0 },
      { state: State.ACTIVE, translationX: translationX / 2, velocityX },
      { state: State.ACTIVE, translationX, velocityX },
      { state: State.END, translationX, velocityX },
    ])
  })
  // The settle reaches the row's state a frame later, and a controlled row's
  // owner answers it on the render after.
  await advance()
  await advance()
}

// Every action of both sides: wait, then delete; and done, at the start.
const END: readonly SwipeAction[] = [
  { icon: <ClockGlyph />, label: 'Remind me later', onAction: jest.fn() },
  {
    icon: <CloseGlyph />,
    label: 'Delete',
    onAction: jest.fn(),
    tone: 'critical',
  },
]

// An action's button, found though it is hidden from a screen reader.
function actionOf(label: string): TestInstance {
  const text = screen.getByText(label, { includeHiddenElements: true })
  let node: null | TestInstance = text
  while (node !== null && node.props.onClick === undefined) {
    node = node.parent
  }
  if (node === null) {
    throw new Error(`expected ${label} to be a button`)
  }
  return node
}

function Controlled({
  onChange,
}: {
  readonly onChange: (side: null | SwipeSide) => void
}) {
  const [revealed, setRevealed] = useState<null | SwipeSide>('end')
  const close = useCallback(() => {
    setRevealed(null)
  }, [])
  const change = useCallback(
    (side: null | SwipeSide) => {
      onChange(side)
      setRevealed(side)
    },
    [onChange],
  )
  return (
    <>
      <Text onPress={close}>Close it</Text>
      <SwipeActions
        endActions={END}
        onRevealedChange={change}
        revealed={revealed}
        testID="row"
      >
        <Row />
      </SwipeActions>
    </>
  )
}

async function drawn(
  props: Partial<SwipeActionsProps> = {},
  {
    product,
    rtl = false,
    scheme = 'light',
    theme = NO_THEME,
  }: {
    readonly product?: ProductTheme
    readonly rtl?: boolean
    readonly scheme?: Scheme
    readonly theme?: KuiTheme
  } = {},
) {
  const result = await render(
    <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
      <View testID="elsewhere" />
      <SwipeActions endActions={END} testID="row" {...props}>
        {props.children ?? <Row />}
      </SwipeActions>
    </ThemeScope>,
  )
  await laidOut('row', { rtl })
  return result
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

async function laidOut(
  testID: string,
  { content = 56, rtl = false }: { content?: number; rtl?: boolean } = {},
) {
  const row = screen.getByTestId(testID)
  await fireEvent(row, 'layout', layout(ROW, 60))
  const probe = hosts(row).find(
    (node) => look(node).width === 0 && look(node).position === 'absolute',
  )
  if (probe !== undefined) {
    await fireEvent(probe, 'layout', layout(0, 0, rtl ? ROW : 0))
  }
  for (const panel of panelsOf(row)) {
    // oxlint-disable-next-line no-await-in-loop -- each layout is an act of its own
    await fireEvent(panel, 'layout', layout(PANEL, 60))
    for (const action of panel.children) {
      if (typeof action !== 'string') {
        const column = action.children.find(
          (part): part is TestInstance =>
            typeof part !== 'string' && look(part).gap !== undefined,
        )
        if (column !== undefined) {
          // oxlint-disable-next-line no-await-in-loop -- see above
          await fireEvent(column, 'layout', layout(72, content))
        }
      }
    }
  }
}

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

// Lays the row out as a device would: `ROW` wide, each side's actions
// `PANEL` wide and their content `content` tall, and the writing direction
// read from where the row's start lies.
// A layout event of a view `width` by `height`, `x` from its parent's start.
function layout(width: number, height: number, x = 0) {
  return { nativeEvent: { layout: { height, width, x, y: 0 } } }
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

// The end's actions' panel.
function panelOf(testID = 'row'): TestInstance {
  const panel = panelsOf(screen.getByTestId(testID)).at(0)
  if (panel === undefined) {
    throw new Error('expected the actions')
  }
  return panel
}

// The views holding each side's actions.
function panelsOf(row: TestInstance) {
  return hosts(row).filter(
    (node) =>
      node.props['aria-hidden'] === true &&
      node.props.importantForAccessibility === 'no-hide-descendants',
  )
}

// A row as a product draws it, with the menu that holds the same actions.
function Row({ name = 'Headline' }: { readonly name?: string }) {
  const menu = useMemo(
    () => (
      <Pressable
        accessibilityLabel={`More for ${name}`}
        onPress={NOTHING}
        role="button"
      />
    ),
    [name],
  )
  return (
    <ListItem supporting="Supporting line" trailing={menu}>
      {name}
    </ListItem>
  )
}

// The view the row slides in, over its actions.
function slidOf(testID = 'row'): TestInstance {
  const slid = hosts(screen.getByTestId(testID)).find(
    (node) =>
      node.props.jestAnimatedStyle !== undefined && look(node).flexGrow === 1,
  )
  if (slid === undefined) {
    throw new Error('expected the sliding row')
  }
  return slid
}

// Where the row stands, as drawn: its translation across.
function standing(testID = 'row') {
  const slid = slidOf(testID)
  const { transform }: { transform?: unknown } = getAnimatedStyle(slid)
  const first: unknown = Array.isArray(transform) ? transform.at(0) : undefined

  return typeof first === 'object' &&
    first !== null &&
    'translateX' in first &&
    typeof first.translateX === 'number'
    ? first.translateX
    : 0
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  // The timers a touch leaves to clear what it marked, before the next test.
  jest.runOnlyPendingTimers()
  jest.useRealTimers()
  jest.clearAllMocks()
})

// More actions than a side draws.
const THREE: readonly SwipeAction[] = [
  ...END,
  { icon: <ClockGlyph />, label: 'Third', onAction: () => {} },
]

// The cover an open row draws over its content, or `undefined`: the one view
// hidden from assistive technology and out of the tab order.
function coverOf() {
  return hosts(screen.getByTestId('row')).find(
    (node) =>
      node.props.importantForAccessibility === 'no-hide-descendants' &&
      node.props.tabIndex === -1,
  )
}

describe('SwipeActions', () => {
  describe('what a screen reader reaches', () => {
    it('reads the row as it would without the part: no role, name or stop of its own', async () => {
      await drawn()
      const row = screen.getByTestId('row')

      expect(row.props.role).toBeUndefined()
      expect(row.props.accessibilityRole).toBeUndefined()
      expect(row.props.accessible).toBeUndefined()
      expect(row.props['aria-label']).toBeUndefined()
      expect(
        screen.getByRole('button', { name: 'More for Headline' }),
      ).toBeTruthy()
    })

    it('hides the revealed buttons, closed or open, and keeps them out of focus', async () => {
      await drawn({ defaultRevealed: 'end' })
      const panel = panelOf()

      expect(panel.props).toMatchObject({
        accessibilityElementsHidden: true,
        'aria-hidden': true,
        importantForAccessibility: 'no-hide-descendants',
      })
      expect(screen.queryByText('Delete')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
      expect(actionOf('Delete').props).toMatchObject({
        focusable: false,
        tabIndex: -1,
      })
    })

    it('offers the actions as no accessibility actions, which the menu holds', async () => {
      await drawn()

      for (const node of hosts(screen.getByTestId('row'))) {
        expect(node.props.accessibilityActions).toBeUndefined()
      }
    })

    it('draws no cover while a screen reader runs, and draws it again once it stops', async () => {
      // The preset's own mocks, which a spy hands back, so each is told once.
      jest
        .spyOn(AccessibilityInfo, 'isScreenReaderEnabled')
        .mockResolvedValueOnce(true)
      let changed: ((running: boolean) => void) | undefined
      jest
        .spyOn(AccessibilityInfo, 'addEventListener')
        .mockImplementationOnce((_event, listener) => {
          changed = listener
          return { remove: jest.fn() }
        })
      await drawn({ defaultRevealed: 'end' })
      await advance()

      expect(coverOf()).toBeUndefined()

      await act(() => {
        changed?.(false)
      })
      expect(coverOf()).toBeDefined()

      await act(() => {
        changed?.(true)
      })
      expect(coverOf()).toBeUndefined()
    })

    it('keeps the cover an open row draws over its content from a screen reader', async () => {
      await drawn({ defaultRevealed: 'end' })
      const cover = coverOf()

      expect(cover?.props).toMatchObject({
        accessibilityElementsHidden: true,
        accessible: false,
        'aria-hidden': true,
        focusable: false,
        importantForAccessibility: 'no-hide-descendants',
        tabIndex: -1,
      })
    })
  })

  describe('the swipe', () => {
    it('opens past half the actions’ width, and settles at their width', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange })

      await drag(-(PANEL / 2 + 1))

      expect(onRevealedChange).toHaveBeenCalledWith('end')
      expect(standing()).toBe(-PANEL)
    })

    it('closes again when let go short of half the width', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange })

      await drag(-(PANEL / 2 - 1))

      expect(onRevealedChange).not.toHaveBeenCalled()
      expect(standing()).toBe(0)
    })

    it('opens on a fling short of half, and closes on a fling back from open', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange })

      await drag(-20, { velocityX: -900 })
      expect(onRevealedChange).toHaveBeenLastCalledWith('end')
      expect(standing()).toBe(-PANEL)

      await drag(20, { velocityX: 900 })
      expect(onRevealedChange).toHaveBeenLastCalledWith(null)
      expect(standing()).toBe(0)
    })

    it('follows the finger no further than the actions’ width', async () => {
      await drawn()
      const { handlerTag } = getByGestureTestId('row-swipe')

      await act(() => {
        fireGestureHandler(getByGestureTestId('row-swipe'), [
          { state: State.BEGAN, translationX: 0 },
          { state: State.ACTIVE, translationX: -300 },
        ])
      })
      await advance(FRAME)

      expect(handlerTag).toBeDefined()
      expect(standing()).toBeGreaterThanOrEqual(-PANEL)
    })

    it('opens no side without actions', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange })

      await drag(200, { velocityX: 900 })

      expect(onRevealedChange).not.toHaveBeenCalled()
      expect(standing()).toBe(0)
    })

    it('reveals the start’s actions by swiping toward the end', async () => {
      const onRevealedChange = jest.fn()
      await drawn({
        endActions: [],
        onRevealedChange,
        startActions: END.slice(0, 1),
      })

      await drag(PANEL)

      expect(onRevealedChange).toHaveBeenCalledWith('start')
      expect(standing()).toBe(PANEL)
    })

    it('leaves a mostly vertical drag to the scroll view, and waits for 10dp across', async () => {
      await drawn()

      expect(getByGestureTestId('row-swipe').config).toMatchObject({
        activeOffsetXEnd: 10,
        activeOffsetXStart: -10,
        failOffsetYEnd: 10,
        failOffsetYStart: -10,
      })
    })

    it('takes no swipe while disabled, and closes an open row', async () => {
      const onRevealedChange = jest.fn()
      await drawn({
        defaultRevealed: 'end',
        isDisabled: true,
        onRevealedChange,
      })
      await advance()

      expect(getByGestureTestId('row-swipe').config).toMatchObject({
        enabled: false,
      })
      expect(standing()).toBe(0)
    })
  })

  describe('closing', () => {
    it('stays open for a touch on its own action inside a dialog, which passes two hosts', async () => {
      const onRevealedChange = jest.fn()
      await render(
        <ThemeScope>
          <Dialog isOpen>
            <Dialog.Content>
              <SwipeActions
                defaultRevealed="end"
                endActions={END}
                onRevealedChange={onRevealedChange}
                testID="row"
              >
                <Row />
              </SwipeActions>
            </Dialog.Content>
          </Dialog>
        </ThemeScope>,
      )
      await laidOut('row')
      await advance()
      const screens = hosts().filter(
        (node) => node.props.onTouchStart === touchedScreen,
      )
      expect(screens.length).toBeGreaterThanOrEqual(2)

      // The touch, bubbling up from the action through the row, the dialog's
      // host and the app's.
      await fireEvent(actionOf('Delete'), 'touchStart')
      for (const host of screens.toReversed()) {
        // oxlint-disable-next-line no-await-in-loop -- one host after another
        await fireEvent(host, 'touchStart')
      }

      expect(onRevealedChange).not.toHaveBeenCalled()
      expect(standing()).toBe(-PANEL)
    })

    it('leaves a touch on an open row’s content to the row, so a refusing owner hears one close a tap', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange, revealed: 'end' })
      await advance()
      const cover = coverOf()
      if (cover === undefined) {
        throw new Error('expected the cover')
      }

      for (let tap = 0; tap < 2; tap += 1) {
        // The touch passes the row, then reaches the screen's host, then
        // presses the cover.
        // oxlint-disable-next-line no-await-in-loop -- one tap after another
        await fireEvent(cover, 'touchStart')
        // oxlint-disable-next-line no-await-in-loop -- see above
        await fireEvent(screen.getByTestId('elsewhere'), 'touchStart')
        // oxlint-disable-next-line no-await-in-loop -- see above
        await fireEvent.press(cover)
        // oxlint-disable-next-line no-await-in-loop -- see above
        await advance()
      }

      expect(onRevealedChange.mock.calls).toEqual([[null], [null]])
    })

    it('closes when it is disabled, says so, and stays closed when enabled again', async () => {
      const onRevealedChange = jest.fn()
      const { rerender } = await drawn({
        defaultRevealed: 'end',
        onRevealedChange,
      })
      await advance()
      const draw = (isDisabled: boolean) => (
        <ThemeScope scheme="light" theme={NO_THEME}>
          <View testID="elsewhere" />
          <SwipeActions
            defaultRevealed="end"
            endActions={END}
            isDisabled={isDisabled}
            onRevealedChange={onRevealedChange}
            testID="row"
          >
            <Row />
          </SwipeActions>
        </ThemeScope>
      )

      await rerender(draw(true))
      await advance()
      expect(onRevealedChange).toHaveBeenCalledWith(null)
      expect(standing()).toBe(0)

      await rerender(draw(false))
      await advance()
      expect(onRevealedChange).toHaveBeenCalledTimes(1)
      expect(standing()).toBe(0)
      expect(coverOf()).toBeUndefined()
    })

    it('closes as an action is pressed, and calls it', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ defaultRevealed: 'end', onRevealedChange })
      await advance()
      expect(standing()).toBe(-PANEL)

      await fireEvent.press(actionOf('Delete'))
      await advance()

      expect(END[1]?.onAction).toHaveBeenCalledTimes(1)
      expect(onRevealedChange).toHaveBeenCalledWith(null)
      expect(standing()).toBe(0)
    })

    it('closes on a touch anywhere else on the screen, which a scroll begins with', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ defaultRevealed: 'end', onRevealedChange })
      await advance()

      await fireEvent(screen.getByTestId('elsewhere'), 'touchStart')
      await advance()

      expect(onRevealedChange).toHaveBeenCalledWith(null)
      expect(standing()).toBe(0)
    })

    it('stays open for a touch on its own actions', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ defaultRevealed: 'end', onRevealedChange })
      await advance()

      await fireEvent(actionOf('Delete'), 'touchStart')
      // The same touch, reaching the screen as it bubbles up.
      await fireEvent(screen.getByTestId('elsewhere'), 'touchStart')

      expect(onRevealedChange).not.toHaveBeenCalled()
      expect(standing()).toBe(-PANEL)
    })

    it('closes rather than pressing the row when its own content is tapped', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ defaultRevealed: 'end', onRevealedChange })
      await advance()
      const cover = coverOf()
      if (cover === undefined) {
        throw new Error('expected the cover')
      }

      await fireEvent.press(cover)
      await advance()

      expect(onRevealedChange).toHaveBeenCalledWith(null)
      expect(
        hosts(screen.getByTestId('row')).some(
          (node) => node.props.importantForAccessibility === 'no',
        ),
      ).toBe(false)
    })

    it('keeps one row open: another row’s swipe closes the first', async () => {
      const first = jest.fn()
      await render(
        <ThemeScope>
          <SwipeActions
            defaultRevealed="end"
            endActions={END}
            onRevealedChange={first}
            testID="first"
          >
            <Row name="First item" />
          </SwipeActions>
          <SwipeActions endActions={END} testID="second">
            <Row name="Second item" />
          </SwipeActions>
        </ThemeScope>,
      )
      await laidOut('first')
      await laidOut('second')
      await advance()

      await drag(-PANEL, { testID: 'second' })

      expect(first).toHaveBeenCalledWith(null)
      expect(standing('first')).toBe(0)
      expect(standing('second')).toBe(-PANEL)
    })

    it('follows a controlled side, and asks to change it', async () => {
      const onChange = jest.fn()
      await render(
        <ThemeScope>
          <Controlled onChange={onChange} />
        </ThemeScope>,
      )
      await laidOut('row')
      await advance()
      expect(standing()).toBe(-PANEL)

      await fireEvent.press(screen.getByText('Close it'))
      await advance()
      expect(standing()).toBe(0)
      expect(onChange).not.toHaveBeenCalled()

      await drag(-PANEL)
      expect(onChange).toHaveBeenLastCalledWith('end')
      expect(standing()).toBe(-PANEL)
    })
    it('goes back to the side its owner keeps when the owner does not take the change', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange, revealed: null })

      await drag(-PANEL)

      expect(onRevealedChange).toHaveBeenCalledWith('end')
      expect(standing()).toBe(0)
    })
  })

  describe('motion', () => {
    it('settles on Kanso’s spring, over durationMedium2', async () => {
      await drawn()
      await drag(-PANEL, { velocityX: 0 })
      expect(standing()).toBe(-PANEL)

      await act(() => {
        fireGestureHandler(getByGestureTestId('row-swipe'), [
          { state: State.BEGAN, translationX: 0 },
          { state: State.ACTIVE, translationX: PANEL / 2 + 10 },
          { state: State.END, translationX: PANEL / 2 + 10 },
        ])
      })
      // Kanso's fast spring overshoots its mark before it comes to rest.
      const seen: number[] = []
      for (
        let elapsed = 0;
        elapsed < light.motion.durationMedium2;
        elapsed += FRAME
      ) {
        // oxlint-disable-next-line no-await-in-loop -- each frame is an act of its own
        await advance(FRAME)
        seen.push(standing())
      }

      expect(Math.min(...seen)).toBeGreaterThan(-PANEL)
      expect(Math.max(...seen)).toBeGreaterThan(0)
      await advance(light.motion.durationMedium2)
      expect(standing()).toBe(0)
    })

    it('moves straight to open or closed under reduced motion', async () => {
      mockReducedMotion = true
      await drawn()

      await act(() => {
        fireGestureHandler(getByGestureTestId('row-swipe'), [
          { state: State.BEGAN, translationX: 0 },
          { state: State.ACTIVE, translationX: -PANEL },
          { state: State.END, translationX: -PANEL },
        ])
      })
      await advance(FRAME)

      expect(standing()).toBe(-PANEL)

      await fireEvent(screen.getByTestId('elsewhere'), 'touchStart')
      await advance(FRAME)

      expect(standing()).toBe(0)
    })
  })

  describe('right to left', () => {
    it('takes the end’s actions from the left: a swipe to the right opens them', async () => {
      const onRevealedChange = jest.fn()
      await drawn({ onRevealedChange }, { rtl: true })

      await drag(PANEL / 2 + 1)

      expect(onRevealedChange).toHaveBeenCalledWith('end')
      expect(standing()).toBe(PANEL)
    })

    it('lays the end’s actions at the inline end, which flips with the direction', async () => {
      await drawn()
      const panel = panelOf()

      expect(look(panel)).toMatchObject({
        end: 0,
        position: 'absolute',
      })
      expect(look(panel).left).toBeUndefined()
      expect(look(panel).right).toBeUndefined()
    })
  })

  describe('what it draws', () => {
    it('draws two actions on a side at most, and says so of the rest', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await drawn({
        endActions: [
          ...END,
          { icon: <ClockGlyph />, label: 'Third', onAction: jest.fn() },
        ],
      })

      expect(
        screen.queryByText('Third', { includeHiddenElements: true }),
      ).toBeNull()
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining('two endActions at most'),
      )
      warn.mockRestore()
    })

    it('says so once for a row, however often it draws', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      const { rerender } = await drawn({ endActions: THREE })
      for (const revealed of ['end', null, 'end'] as const) {
        // oxlint-disable-next-line no-await-in-loop -- one render after another
        await rerender(
          <ThemeScope scheme="light" theme={NO_THEME}>
            <View testID="elsewhere" />
            <SwipeActions endActions={THREE} revealed={revealed} testID="row">
              <Row />
            </SwipeActions>
          </ThemeScope>,
        )
      }

      expect(
        warn.mock.calls.filter(([message]) =>
          String(message).includes('two endActions at most'),
        ),
      ).toHaveLength(1)
      warn.mockRestore()
    })

    it('gives every action a target past 48dp: the row’s height, and 88dp across at least', async () => {
      await drawn()
      const panel = panelOf()

      expect(look(panel)).toMatchObject({
        bottom: 0,
        top: 0,
      })
      for (const label of ['Remind me later', 'Delete']) {
        expect(look(actionOf(label)).minWidth).toBe(88)
        expect(actionOf(label).props.hitSlop).toBeUndefined()
      }
    })

    it('draws the icon at Kanso’s 24dp over its word in t-label', async () => {
      await drawn()
      const word = screen.getByText('Delete', { includeHiddenElements: true })

      expect(look(word)).toMatchObject({
        fontSize: light.typography.tLabelSize,
        lineHeight: light.typography.tLabelLineHeight,
      })
      expect(
        hosts(actionOf('Delete')).some(
          (node) =>
            look(node).width === light.sizing.kansoIconLg &&
            look(node).height === light.sizing.kansoIconLg,
        ),
      ).toBe(true)
    })

    it('slides the row on the ground it sits on, with a divider line at its moving edge', async () => {
      await drawn()
      const slid = slidOf()

      expect(look(slid).backgroundColor).toBe(light.colors.paper)
      expect(
        hosts(slid).some(
          (node) =>
            look(node).backgroundColor === light.colors.divider &&
            look(node).width === 1,
        ),
      ).toBe(true)

      await render(
        <ThemeScope>
          <Ground fill={light.colors.surface}>
            <SwipeActions endActions={END} testID="carded">
              <Row />
            </SwipeActions>
          </Ground>
        </ThemeScope>,
      )
      expect(look(slidOf('carded')).backgroundColor).toBe(light.colors.surface)
    })

    it('never truncates a word: an action grows to its share of the row less 48dp, and the row stands as tall as it', async () => {
      await render(
        <ThemeScope theme={LARGE_TEXT}>
          <SwipeActions endActions={END} testID="row">
            <Row />
          </SwipeActions>
        </ThemeScope>,
      )
      await laidOut('row', { content: 120 })

      for (const label of ['Remind me later', 'Delete']) {
        const word = screen.getByText(label, { includeHiddenElements: true })
        expect(word.props.numberOfLines).toBeUndefined()
        expect(look(word).fontSize).toBe(light.typography.tLabelSize * 2)
        expect(look(actionOf(label)).maxWidth).toBe((ROW - 48) / 2)
      }
      expect(look(screen.getByTestId('row')).minHeight).toBe(120)
    })
  })
})

describe.each(SCHEMES)(
  'a SwipeActions in %s',
  (_name, scheme, product, theme) => {
    const { colors, stateLayerOpacity } = scopeFor(scheme, theme, product).theme

    it.each([
      ['Remind me later', 'neutral'],
      ['Delete', 'critical'],
    ])(
      'sets %s’s word at 4.5:1 on its %s fill, at rest and pressed',
      async (label, tone) => {
        await drawn({ defaultRevealed: 'end' }, { product, scheme, theme })
        const button = actionOf(label)
        const fill = look(button).backgroundColor
        const word = look(
          screen.getByText(label, { includeHiddenElements: true }),
        ).color

        expect(fill).toBe(
          tone === 'critical' ? colors.critical : colors.container,
        )
        expect(contrastOf(word, fill)).toBeGreaterThanOrEqual(4.5)

        await fireEvent(button, 'pressIn', PRESS)
        await advance(FRAME)
        const layer = layerOf(button)
        const pressed = composite(
          withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
          fill,
        )

        expect(layer.opacity).toBe(stateLayerOpacity.kansoPressed)
        expect(layer.backgroundColor).toBe(word)
        expect(contrastOf(word, pressed)).toBeGreaterThanOrEqual(4.5)
      },
    )
  },
)

// The menu it needs is the row's own; this pins that the part leaves the row's
// content to the row, whatever it holds.
describe('the row it holds', () => {
  it('draws whatever row it is given', async () => {
    const custom: ReactNode = <Text>Own row</Text>
    await drawn({ children: custom })

    expect(screen.getByText('Own row')).toBeTruthy()
  })
})
