import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, View, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Profiler, useCallback, useState } from 'react'
import {
  AccessibilityInfo,
  Dimensions,
  Platform,
  StyleSheet,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type {
  ReorderableListItem,
  ReorderableListMove,
  ReorderableListProps,
} from '.'
import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { landing, ReorderableList, scrollStep } from '.'
import { I18nProvider } from '../../i18n/provider'
import { TARGET_SIZE } from '../../press'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// ReorderableList: what a screen reader hears of each row, the move buttons
// and the accessibility actions that stand in for the drag, what a move
// calls and announces and where focus goes after it, a drag from first touch
// to drop or cancel, reduced motion, right to left, larger text, and the
// contrast of every word and glyph in every scheme, read from what is drawn.
// Its layout in a real browser is in layout.browser.test.tsx.

// What the next list the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

type Channels = {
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

const ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'First item' },
  { id: 'second', label: 'Second item' },
  { id: 'third', label: 'Third item' },
  { id: 'fourth', label: 'Fourth item' },
  { id: 'fifth', label: 'Fifth item' },
]

// Arabic names, for right to left.
const ARABIC_ROWS: readonly ReorderableListItem[] = [
  { id: 'first', label: 'العنصر الأول' },
  { id: 'second', label: 'العنصر الثاني' },
]

// Twenty rows, a list taller than the scroll view it sits in.
const MANY: readonly ReorderableListItem[] = Array.from(
  { length: 20 },
  (_, index) => ({ id: index, label: `Item ${String(index + 1)}` }),
)

// Each row as a device lays it out: the canvas's 64dp, one under another.
const ROW_HEIGHT = 64

const HIDDEN = { includeHiddenElements: true }

const INITIAL = {
  screen: Dimensions.get('screen'),
  window: Dimensions.get('window'),
}

const OS = Platform.OS

beforeEach(() => {
  jest.useFakeTimers({ doNotFake: ['setImmediate'] })
  mockReducedMotion = false
  // React Native's preset already mocks AccessibilityInfo, so a spy on it is
  // that mock, with the calls of every earlier case unless they are cleared.
  jest.clearAllMocks()
  // Jest's own window reports twice the default text size; every case
  // starts at the default and the one about larger text sets it itself.
  atFontScale(1)
})

afterEach(() => {
  Dimensions.set(INITIAL)
  Platform.OS = OS
  jest.useRealTimers()
  jest.restoreAllMocks()
})

// The device's text size, as the platform reports it.
function atFontScale(fontScale: number) {
  Dimensions.set({
    screen: { ...INITIAL.screen, fontScale },
    window: { ...INITIAL.window, fontScale },
  })
}

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${colour}`)
  }
  const [, r = '0', g = '0', b = '0'] = hex
  return {
    b: Number.parseInt(b, 16),
    g: Number.parseInt(g, 16),
    r: Number.parseInt(r, 16),
  }
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(colour: unknown, ground: unknown) {
  const a = luminanceOf(colour)
  const b = luminanceOf(ground)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

/** Whether an element is drawn and announced disabled. */
function disabledOf(node: TestInstance): boolean {
  const state: unknown = node.props.accessibilityState
  return (
    typeof state === 'object' &&
    state !== null &&
    'disabled' in state &&
    state.disabled === true
  )
}

// A finger on the handle of row `index`, then moved `dy` down, as React
// Native's responder system reports it to the handle's PanResponder.
async function drag(index: number, dy: number) {
  const handle = nth(handles(), index)
  const startY = index * ROW_HEIGHT + ROW_HEIGHT / 2
  await fireEvent(handle, 'responderGrant', touch(startY, startY, 1))
  await fireEvent(handle, 'responderMove', touch(startY, startY + dy, 2))
  return handle
}

// What focus was sent to first: a button's name, or a row's actions. Jest's
// host views are class instances carrying the props they were drawn with.
function focusedOn(focus: { mock: { calls: unknown[][] } }): unknown {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the preset's View is a class
  const target = focus.mock.calls.at(0)?.[0] as
    | undefined
    | { props: Record<string, unknown> }
  if (target === undefined) {
    return undefined
  }
  const { accessibilityActions, accessibilityLabel } = target.props
  const label = accessibilityLabel ?? target.props['aria-label']
  if (label !== undefined) {
    return label
  }
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what the row hands its view
  return (accessibilityActions as readonly { label: string }[]).map(
    (action) => action.label,
  )
}

function handles() {
  return screen.getAllByTestId('reorderable-list-handle', HIDDEN)
}

function items() {
  return screen.getAllByTestId('reorderable-list-item')
}

// Where row `index` of rows at `tops`, `heights` tall, lands moved `offset`.
function landingOf(
  tops: readonly number[],
  heights: readonly number[],
  index: number,
  offset: number,
) {
  return landing({ heights, index, to: index, tops }, offset)
}

// Lays every row out, one under another, as a device does once it is drawn.
async function layOut(count = ROWS.length) {
  await fireEvent(screen.getByTestId('reorderable-list-rows'), 'layout', {
    nativeEvent: {
      layout: { height: count * ROW_HEIGHT, width: 560, x: 0, y: 0 },
    },
  })
  for (const [index, row] of rows().entries()) {
    // oxlint-disable-next-line no-await-in-loop -- one layout after another
    await fireEvent(row, 'layout', {
      nativeEvent: {
        layout: { height: ROW_HEIGHT, width: 560, x: 0, y: index * ROW_HEIGHT },
      },
    })
  }
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function look(node: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: unknown) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

/** An element's own name, however the component hands it to the host. */
function nameOf(node: TestInstance): unknown {
  return node.props.accessibilityLabel ?? node.props['aria-label']
}

function names() {
  return screen.getAllByTestId('reorderable-list-name')
}

function nth(list: readonly TestInstance[], index: number): TestInstance {
  const found = list.at(index)
  if (found === undefined) {
    throw new TypeError(`expected an element at ${String(index)}`)
  }
  return found
}

/** The list as a product holds it: its own order, which each move changes. */
function Ordered({
  onMove: report,
  ...props
}: Omit<ReorderableListProps, 'onMove'> & {
  readonly onMove?: (move: ReorderableListMove) => void
}) {
  const [order, setOrder] = useState(props.items)
  const onMove = useCallback(
    (move: ReorderableListMove) => {
      setOrder((current) => {
        const byId = new Map(current.map((item) => [item.id, item]))
        return move.keys.flatMap((key) => byId.get(key) ?? [])
      })
      report?.(move)
    },
    [report],
  )
  return <ReorderableList {...props} items={order} onMove={onMove} />
}

function positions() {
  return screen.getAllByTestId('reorderable-list-position')
}

async function renderList(
  onMove?: (move: ReorderableListMove) => void,
  props: Partial<ReorderableListProps> = {},
) {
  await render(
    <Ordered aria-label="Order" items={ROWS} onMove={onMove} {...props} />,
  )
  await layOut(props.items?.length)
}

// What a handle's responder answers the responder system, which Testing
// Library fires no event for.
function respond(node: TestInstance, name: string, event: object): unknown {
  const handler: unknown = node.props[name]
  if (typeof handler !== 'function') {
    throw new TypeError(`expected ${name} to be a handler`)
  }
  return Reflect.apply(handler, undefined, [event])
}

function rows() {
  return screen.getAllByTestId('reorderable-list-row')
}

function shiftOf(index: number) {
  const { transform } = getAnimatedStyle(nth(rows(), index))
  const first: unknown = Array.isArray(transform) ? transform.at(0) : undefined
  return typeof first === 'object' && first !== null && 'translateY' in first
    ? first.translateY
    : undefined
}

/** What a screen reader says of an element: its own name, or its words. */
function spoken(node: TestInstance): string {
  const label: unknown = node.props['aria-label']
  if (typeof label === 'string') {
    return label
  }
  return node
    .queryAll((each) => each.type === 'Text')
    .map((each) => textOf(each))
    .join(' ')
}

function status() {
  return screen.getByTestId('reorderable-list-status-text')
}

function textOf(node: TestInstance): string {
  return node.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('')
}

// A single finger at `pageY`, having been at `fromY`, as the responder
// system's touch history records it at `time`.
function touch(fromY: number, pageY: number, time: number) {
  return {
    nativeEvent: { pageX: 10, pageY },
    touchHistory: {
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: time,
      numberActiveTouches: 1,
      touchBank: [
        {
          currentPageX: 10,
          currentPageY: pageY,
          currentTimeStamp: time,
          previousPageX: 10,
          previousPageY: fromY,
          previousTimeStamp: time - 1,
          startPageX: 10,
          startPageY: fromY,
          startTimeStamp: time - 1,
          touchActive: true,
        },
      ],
    },
  }
}

describe('ReorderableList', () => {
  describe('what a screen reader hears', () => {
    it('is a named list of rows, each its name and place as one element', async () => {
      await renderList()

      const list = screen.getByTestId('reorderable-list-rows')
      expect(list.props.role).toBe('list')
      expect(list.props['aria-label']).toBe('Order')
      expect(list.props.collapsable).toBe(false)
      expect(rows().map((row): unknown => row.props.role)).toEqual(
        ROWS.map(() => 'listitem'),
      )
      expect(items().map((item): unknown => item.props.accessible)).toEqual(
        ROWS.map(() => true),
      )
      expect(items().map((item) => spoken(item))).toEqual([
        'First item 1 of 5',
        'Second item 2 of 5',
        'Third item 3 of 5',
        'Fourth item 4 of 5',
        'Fifth item 5 of 5',
      ])
    })

    it('names each row’s move buttons and disables the two at the ends', async () => {
      await renderList()

      const up = screen.getAllByRole('button', { name: /^Move .* up$/u })
      const down = screen.getAllByRole('button', { name: /^Move .* down$/u })
      expect(up.map((button) => nameOf(button))).toEqual(
        ROWS.map(({ label }) => `Move ${label} up`),
      )
      expect(down.map((button) => nameOf(button))).toEqual(
        ROWS.map(({ label }) => `Move ${label} down`),
      )
      expect(up.map((button) => disabledOf(button))).toEqual([
        true,
        false,
        false,
        false,
        false,
      ])
      expect(down.map((button) => disabledOf(button))).toEqual([
        false,
        false,
        false,
        false,
        true,
      ])
    })

    it('hides the handle, a finger’s alone, from assistive technology', async () => {
      await renderList()

      expect(handles()).toHaveLength(ROWS.length)
      for (const handle of handles()) {
        expect(handle.props.importantForAccessibility).toBe(
          'no-hide-descendants',
        )
        expect(handle.props.accessibilityElementsHidden).toBe(true)
      }
      expect(screen.queryAllByTestId('reorderable-list-handle')).toHaveLength(0)
    })

    it('gives each row move up and move down actions, leaving out an end’s', async () => {
      await renderList()

      expect(
        items().map((item): unknown => item.props.accessibilityActions),
      ).toEqual([
        [{ label: 'Move First item down', name: 'moveDown' }],
        [
          { label: 'Move Second item up', name: 'moveUp' },
          { label: 'Move Second item down', name: 'moveDown' },
        ],
        [
          { label: 'Move Third item up', name: 'moveUp' },
          { label: 'Move Third item down', name: 'moveDown' },
        ],
        [
          { label: 'Move Fourth item up', name: 'moveUp' },
          { label: 'Move Fourth item down', name: 'moveDown' },
        ],
        [{ label: 'Move Fifth item up', name: 'moveUp' }],
      ])
    })

    it('keeps an empty, polite status line under the rows at rest', async () => {
      await renderList()

      expect(status().props.role).toBe('status')
      expect(status().props.accessibilityLiveRegion).toBe('polite')
      expect(textOf(status())).toBe('')
    })

    it('takes an empty name as none', async () => {
      await renderList(undefined, { 'aria-label': '' })

      const list = screen.getByTestId('reorderable-list-rows')
      expect(list.props['aria-label']).toBeUndefined()
    })
  })

  describe('a press of a move button', () => {
    it('asks for the move with every id in the new order', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      await renderList(onMove)

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move Second item down' }),
      )

      expect(onMove).toHaveBeenCalledTimes(1)
      expect(onMove).toHaveBeenCalledWith({
        from: 1,
        id: 'second',
        keys: ['first', 'third', 'second', 'fourth', 'fifth'],
        to: 2,
      })
      expect(names().map((name) => textOf(name))).toEqual([
        'First item',
        'Third item',
        'Second item',
        'Fourth item',
        'Fifth item',
      ])
    })

    it.each(['ios', 'android'] as const)(
      'announces the row’s new place once on %s',
      async (os) => {
        Platform.OS = os
        const announce = jest.spyOn(
          AccessibilityInfo,
          'announceForAccessibility',
        )
        await renderList()

        await fireEvent.press(
          screen.getByRole('button', { name: 'Move Fourth item up' }),
        )

        expect(announce.mock.calls).toEqual([['Fourth item: now 3 of 5.']])
      },
    )

    it('says the move through a live region under React Native Web', async () => {
      Platform.OS = 'web'
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList()

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move First item down' }),
      )

      expect(announce).not.toHaveBeenCalled()
      expect(screen.getByText('First item: now 2 of 5.')).toBeOnTheScreen()
    })

    it('leaves focus on the button that moved the row', async () => {
      const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderList()

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move Second item down' }),
      )

      expect(focus).toHaveBeenCalledTimes(1)
      expect(focus.mock.calls.at(0)?.[1]).toBe('focus')
      expect(focusedOn(focus)).toBe('Move Second item down')
    })

    it('sends focus to the other arrow once the row reaches an end', async () => {
      const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderList()

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move Second item up' }),
      )

      const up = screen.getByRole('button', { name: 'Move Second item up' })
      expect(disabledOf(up)).toBe(true)
      expect(focusedOn(focus)).toBe('Move Second item down')
    })

    it('leaves focus alone where the product keeps its order', async () => {
      const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      await render(
        <ReorderableList aria-label="Order" items={ROWS} onMove={onMove} />,
      )

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move Second item down' }),
      )
      expect(onMove).toHaveBeenCalledTimes(1)
      // A later render, for any other reason, does not pull focus back.
      await screen.rerender(
        <ReorderableList aria-label="Other" items={ROWS} onMove={onMove} />,
      )

      expect(focus).not.toHaveBeenCalled()
    })

    // A row's name is the product's, so neither a `$` pattern nor a
    // placeholder in it is read as anything but text.
    it('writes a name with $ patterns and placeholders as it is', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList(undefined, {
        items: [
          { id: 'odd', label: "A $& B $' {position}" },
          { id: 'plain', label: 'Plain' },
        ],
      })

      await fireEvent.press(
        screen.getByRole('button', { name: "Move A $& B $' {position} down" }),
      )

      expect(announce).toHaveBeenLastCalledWith(
        "A $& B $' {position}: now 2 of 2.",
      )
    })

    it('replaces the words a call site gives', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList(undefined, {
        labels: {
          moved: (name, position) => `${name} is ${position}`,
          moveDown: (name) => `Lower ${name}`,
          position: (position, count) => `${String(position)}/${String(count)}`,
        },
      })

      expect(spoken(nth(items(), 0))).toBe('First item 1/5')
      await fireEvent.press(
        screen.getByRole('button', { name: 'Lower First item' }),
      )

      expect(announce).toHaveBeenCalledWith('First item is 2/5')
    })
  })

  describe('an accessibility action', () => {
    it('moves the row and puts focus back on the row itself', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent')
      await renderList(onMove)

      await fireEvent(nth(items(), 2), 'accessibilityAction', {
        nativeEvent: { actionName: 'moveUp' },
      })

      expect(onMove).toHaveBeenCalledWith(
        expect.objectContaining({ from: 2, id: 'third', to: 1 }),
      )
      // The row's own element, which names no button: its actions are the
      // moved row's.
      expect(focusedOn(focus)).toEqual([
        'Move Third item up',
        'Move Third item down',
      ])
    })

    it('does nothing for an action the row does not name', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      await renderList(onMove)

      await fireEvent(nth(items(), 0), 'accessibilityAction', {
        nativeEvent: { actionName: 'activate' },
      })
      await fireEvent(nth(items(), 0), 'accessibilityAction', {
        nativeEvent: { actionName: 'moveUp' },
      })

      expect(onMove).not.toHaveBeenCalled()
    })
  })

  describe('a drag on the handle', () => {
    it('lifts the row once the finger has moved 4dp, not before', async () => {
      await renderList()
      const handle = nth(handles(), 1)

      await fireEvent(handle, 'responderGrant', touch(96, 96, 1))
      await fireEvent(handle, 'responderMove', touch(96, 99, 2))
      expect(textOf(status())).toBe('')

      await fireEvent(handle, 'responderMove', touch(99, 101, 3))
      expect(textOf(nth(positions(), 1))).toBe('2 of 5 · moving')
      expect(textOf(status())).toBe(
        'Moving Second item: now 2 of 5. Let go to drop it here.',
      )
    })

    it('claims the move from a scroller around it and keeps it', async () => {
      await renderList()
      const handle = nth(handles(), 0)

      expect(
        respond(handle, 'onMoveShouldSetResponderCapture', {
          touchHistory: touch(0, 10, 1).touchHistory,
        }),
      ).toBe(true)
      await drag(0, 40)
      expect(respond(handle, 'onResponderTerminationRequest', {})).toBe(false)
    })

    it('passes a row once its edge is past that row’s middle', async () => {
      await renderList()

      // 31dp down leaves the first row's bottom edge short of the second
      // row's middle; 33dp takes it past.
      await drag(0, 31)
      expect(textOf(status())).toContain('now 1 of 5')
      await fireEvent(
        nth(handles(), 0),
        'responderMove',
        touch(31 + 32, 33 + 32, 3),
      )
      expect(textOf(status())).toContain('now 2 of 5')
      expect(textOf(nth(positions(), 0))).toBe('2 of 5 · moving')
      expect(textOf(nth(positions(), 1))).toBe('1 of 5')
    })

    it('slides the rows it passes aside and follows the finger', async () => {
      await renderList()

      await drag(0, 140)
      jest.advanceTimersByTime(1000)

      expect(shiftOf(0)).toBe(140)
      expect([1, 2, 3, 4].map((index) => shiftOf(index))).toEqual([
        -ROW_HEIGHT,
        -ROW_HEIGHT,
        0,
        0,
      ])
    })

    it('drops the row where it lands, with one move', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList(onMove)

      const handle = await drag(0, 140)
      await fireEvent(handle, 'responderRelease', touch(172, 172, 3))

      expect(onMove).toHaveBeenCalledTimes(1)
      expect(onMove).toHaveBeenCalledWith({
        from: 0,
        id: 'first',
        keys: ['second', 'third', 'first', 'fourth', 'fifth'],
        to: 2,
      })
      expect(announce).toHaveBeenLastCalledWith('First item: now 3 of 5.')
      expect(textOf(status())).toBe('')
      jest.advanceTimersByTime(1000)
      expect(rows().map((_, index) => shiftOf(index))).toEqual(
        ROWS.map(() => 0),
      )
    })

    // The first row dragged 140dp lands third, whose place is 128dp down:
    // it is drawn 12dp past it as the finger lets go.
    it('slides the dropped row into its place, the others already in theirs', async () => {
      await renderList()

      const handle = await drag(0, 140)
      await fireEvent(handle, 'responderRelease', touch(172, 172, 3))

      expect([0, 1, 3, 4].map((index) => shiftOf(index))).toEqual([0, 0, 0, 0])
      expect(textOf(nth(names(), 2))).toBe('First item')
      jest.advanceTimersByTime(16)
      const sliding = shiftOf(2) ?? 0
      expect(sliding).toBeGreaterThan(0)
      expect(sliding).toBeLessThan(12)
      jest.advanceTimersByTime(1000)
      expect(shiftOf(2)).toBe(0)
    })

    // A shift set from JavaScript reaches the screen after the commit it is
    // set in, so a view the drag shifted would be drawn for a frame in the
    // new order with its old shift: two rows gone and an empty place.
    it('draws the rows a drop moves by new views, each starting at its new place', async () => {
      await renderList()
      const before = rows()

      const handle = await drag(0, 140)
      await fireEvent(handle, 'responderRelease', touch(172, 172, 3))

      const after = rows()
      for (const index of [0, 1, 2]) {
        expect(nth(after, index)).not.toBe(nth(before, index))
      }
      expect(nth(after, 3)).toBe(nth(before, 3))
      expect(nth(after, 4)).toBe(nth(before, 4))
      // What the new order's commit itself draws, before any frame runs.
      expect(after.map((row) => look(row).transform)).toEqual([
        [{ translateY: 0 }],
        [{ translateY: 0 }],
        [{ translateY: 12 }],
        [{ translateY: 0 }],
        [{ translateY: 0 }],
      ])
    })

    it('draws a row the finger carries without drawing the list again', async () => {
      const onRender = jest.fn()
      await render(
        <Profiler id="list" onRender={onRender}>
          <Ordered aria-label="Order" items={ROWS} />
        </Profiler>,
      )
      await layOut()

      // Each move 4dp on from the last, from 10dp down to 30dp.
      const handle = await drag(0, 10)
      onRender.mockClear()
      for (const step of [1, 2, 3, 4, 5]) {
        const y = 42 + step * 4
        // oxlint-disable-next-line no-await-in-loop -- one move after another
        await fireEvent(handle, 'responderMove', touch(y - 4, y, 2 + step))
      }
      jest.advanceTimersByTime(0)
      expect(onRender).not.toHaveBeenCalled()
      expect(shiftOf(0)).toBe(30)

      // Past the second row's middle the row lands somewhere new, which the
      // list draws once.
      await fireEvent(handle, 'responderMove', touch(62, 72, 8))
      expect(onRender).toHaveBeenCalledTimes(1)
      expect(textOf(status())).toContain('now 2 of 5')
    })

    it('slides a row the platform cancels back to where it began', async () => {
      await renderList()

      const handle = await drag(1, 20)
      await fireEvent(handle, 'responderTerminate', touch(116, 116, 3))
      jest.advanceTimersByTime(16)

      const sliding = shiftOf(1) ?? 0
      expect(sliding).toBeGreaterThan(0)
      expect(sliding).toBeLessThan(20)
    })

    it('asks for no move after a drag that ends where it began', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      await renderList(onMove)

      const handle = await drag(2, 10)
      await fireEvent(handle, 'responderRelease', touch(170, 170, 3))

      expect(onMove).not.toHaveBeenCalled()
    })

    it('puts the row back when the platform takes the touch away', async () => {
      const onMove = jest.fn<(move: ReorderableListMove) => void>()
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList(onMove)

      const handle = await drag(0, 140)
      await fireEvent(handle, 'responderTerminate', touch(172, 172, 3))

      expect(onMove).not.toHaveBeenCalled()
      expect(announce).toHaveBeenLastCalledWith('First item: now 1 of 5.')
      expect(names().map((name) => textOf(name))).toEqual(
        ROWS.map(({ label }) => label),
      )
      expect(textOf(status())).toBe('')
    })

    it('holds the row inside the list', async () => {
      await renderList()

      await drag(0, -200)
      jest.advanceTimersByTime(1000)
      expect(shiftOf(0)).toBe(0)

      await fireEvent(nth(handles(), 0), 'responderMove', touch(0, 2000, 3))
      jest.advanceTimersByTime(1000)
      expect(shiftOf(0)).toBe(4 * ROW_HEIGHT)
      expect(textOf(status())).toContain('now 5 of 5')
    })

    it('says each new place once on iOS, which has no live region', async () => {
      Platform.OS = 'ios'
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList()

      const handle = await drag(0, 10)
      await fireEvent(handle, 'responderMove', touch(42, 44, 3))
      await fireEvent(handle, 'responderMove', touch(44, 100, 4))

      expect(announce.mock.calls).toEqual([
        ['Moving First item: now 1 of 5. Let go to drop it here.'],
        ['Moving First item: now 2 of 5. Let go to drop it here.'],
      ])
    })

    it('leaves Android to the live region during a drag', async () => {
      Platform.OS = 'android'
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      await renderList()

      await drag(0, 100)

      expect(announce).not.toHaveBeenCalled()
      expect(status().props.accessibilityLiveRegion).toBe('polite')
    })

    it('turns the scroll view’s scrolling off from the touch until it lifts', async () => {
      const setNativeProps = jest.fn()
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the parts of a ScrollView the list calls
      const scrollRef = {
        current: {
          getInnerViewRef: () => null,
          measureInWindow: jest.fn(),
          scrollTo: jest.fn(),
          setNativeProps,
        },
      } as unknown as ReorderableListProps['scrollRef']
      await renderList(undefined, { scrollRef })

      const handle = await drag(0, 40)
      expect(setNativeProps.mock.calls).toEqual([[{ scrollEnabled: false }]])
      await fireEvent(handle, 'responderRelease', touch(72, 72, 3))
      expect(setNativeProps.mock.calls.at(-1)).toEqual([
        { scrollEnabled: true },
      ])
    })
  })

  describe('a drag near its scroll view’s edge', () => {
    it('scrolls the view and keeps the row under the finger, until it lifts', async () => {
      const scrollTo = jest.fn<(options: { y: number }) => void>()
      const content = {
        measure: (
          callback: (x: number, y: number, w: number, h: number) => void,
        ) => {
          callback(0, 0, 360, 2000)
        },
      }
      // A view 500dp tall, 100dp down the window, over 2000dp of content
      // with the list at its top.
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the parts of a ScrollView the list calls
      const scrollRef = {
        current: {
          getInnerViewRef: () => content,
          measureInWindow: (
            callback: (x: number, y: number, w: number, h: number) => void,
          ) => {
            callback(0, 100, 360, 500)
          },
          scrollTo,
          setNativeProps: jest.fn(),
        },
      } as unknown as ReorderableListProps['scrollRef']
      const ref = (root: ComponentRef<typeof View> | null) => {
        if (root === null) {
          return
        }
        jest.spyOn(root, 'measureInWindow').mockImplementation((callback) => {
          callback(0, 100, 360, MANY.length * ROW_HEIGHT)
        })
        jest.spyOn(root, 'measureLayout').mockImplementation((_, callback) => {
          callback(0, 0, 360, MANY.length * ROW_HEIGHT)
        })
      }
      await renderList(undefined, { items: MANY, ref, scrollRef })

      // The finger 10dp above the view's bottom edge, 38dp into its 48dp:
      // 13dp a frame.
      const handle = await drag(0, 558)
      // React Native's preset draws a frame on a zero-delay timer, so each
      // millisecond of fake time is a frame here.
      await act(async () => {
        jest.advanceTimersByTime(3)
        await Promise.resolve()
      })

      const scrolled = scrollTo.mock.calls.map(([options]) => options.y)
      expect(scrolled.slice(0, 3)).toEqual([13, 26, 39])
      const last = scrolled.at(-1) ?? 0
      expect(shiftOf(0)).toBe(558 + last)

      await fireEvent(handle, 'responderRelease', touch(590, 590, 3))
      const calls = scrollTo.mock.calls.length
      jest.advanceTimersByTime(200)
      expect(scrollTo.mock.calls).toHaveLength(calls)
    })
  })

  describe('where a row lands and how fast its scroller scrolls', () => {
    const tops = [0, 64, 128, 192]
    const heights = [64, 64, 64, 64]

    it('lands past a row’s middle, by either edge', () => {
      expect(landingOf(tops, heights, 0, 32)).toBe(0)
      expect(landingOf(tops, heights, 0, 33)).toBe(1)
      expect(landingOf(tops, heights, 0, 97)).toBe(2)
      expect(landingOf(tops, heights, 3, -32)).toBe(3)
      expect(landingOf(tops, heights, 3, -33)).toBe(2)
      expect(landingOf(tops, heights, 3, -500)).toBe(0)
      expect(landingOf(tops, heights, 1, 500)).toBe(3)
    })

    it('scrolls only within 48dp of an edge, faster closer to it', () => {
      const box = { bottom: 600, top: 100 }

      expect(scrollStep(300, box)).toBe(0)
      expect(scrollStep(148, box)).toBe(0)
      expect(scrollStep(124, box)).toBe(-8)
      expect(scrollStep(100, box)).toBe(-16)
      expect(scrollStep(40, box)).toBe(-16)
      expect(scrollStep(552, box)).toBe(0)
      expect(scrollStep(576, box)).toBe(8)
      expect(scrollStep(700, box)).toBe(16)
    })
  })

  describe('motion', () => {
    it('slides the rows a press moved, over the motion token', async () => {
      await renderList()

      await fireEvent.press(
        screen.getByRole('button', { name: 'Move First item down' }),
      )

      const { theme } = scopeFor('light', {}, undefined)
      const layouts =
        screen.root
          ?.queryAll((node) => node.props.layout !== undefined)
          .map((node): unknown => node.props.layout) ?? []
      expect(layouts).toHaveLength(ROWS.length)
      for (const layout of layouts) {
        expect(layout).toMatchObject({
          durationV: theme.motion.durationShort3,
          easingV: { bezier: [...theme.motion.easingStandard] },
        })
      }
    })

    it('opens the gap over the motion token, not at once', async () => {
      await renderList()

      await drag(0, 40)
      jest.advanceTimersByTime(16)

      const shift = shiftOf(1) ?? 0
      expect(shift).toBeLessThan(0)
      expect(shift).toBeGreaterThan(-ROW_HEIGHT)
    })

    it('jumps every row to its place under reduced motion', async () => {
      mockReducedMotion = true
      await renderList()

      await drag(0, 40)
      jest.advanceTimersByTime(0)
      expect(shiftOf(1)).toBe(-ROW_HEIGHT)

      await fireEvent(nth(handles(), 0), 'responderRelease', touch(72, 72, 3))
      await fireEvent.press(
        screen.getByRole('button', { name: 'Move Third item up' }),
      )
      expect(
        screen.root?.queryAll((node) => node.props.layout !== undefined) ?? [],
      ).toHaveLength(0)
    })
  })

  describe('layout', () => {
    it('draws each row at least 64dp tall, a divider above all but the first', async () => {
      const { theme } = scopeFor('light', {}, undefined)
      await renderList()

      expect(rows().map((row) => look(row).minHeight)).toEqual(
        ROWS.map(() => 64),
      )
      expect(rows().map((row) => look(row).borderTopWidth)).toEqual(
        ROWS.map(() => 1),
      )
      expect(rows().map((row) => look(row).borderTopColor)).toEqual([
        'transparent',
        theme.colors.divider,
        theme.colors.divider,
        theme.colors.divider,
        theme.colors.divider,
      ])
    })

    it('holds each control in a 48dp cell of its own', async () => {
      await renderList()

      const button = screen.getByRole('button', {
        name: 'Move First item down',
      })
      const cell = button.parent
      expect(cell === null ? {} : look(cell)).toMatchObject({
        height: TARGET_SIZE,
        width: TARGET_SIZE,
      })
      expect(look(nth(handles(), 0))).toMatchObject({
        height: TARGET_SIZE,
        width: TARGET_SIZE,
      })
    })

    it('draws the lifted row on the surface inside an accent outline', async () => {
      const { theme } = scopeFor('light', {}, undefined)
      await renderList()

      await drag(1, 10)

      expect(look(nth(rows(), 1))).toMatchObject({
        backgroundColor: theme.colors.kansoSurface,
        borderRadius: theme.radii.kansoLg,
        borderTopColor: 'transparent',
        marginHorizontal: -8,
        outlineColor: theme.colors.accent,
        outlineWidth: 2,
        paddingHorizontal: 8,
      })
      // The row drawn under the lifted one loses its divider too.
      expect(look(nth(rows(), 2)).borderTopColor).toBe('transparent')
    })

    it('sets the name, the place and the status in their type roles', async () => {
      const { theme } = scopeFor('light', {}, undefined)
      const { typography } = theme
      await renderList()
      await drag(0, 10)

      expect(look(nth(names(), 0))).toMatchObject({
        color: theme.colors.ink,
        fontSize: typography.tBodyStrongSize,
      })
      expect(look(nth(positions(), 0))).toMatchObject({
        color: theme.colors.inkMuted,
        fontSize: typography.tLabelSize,
      })
      expect(look(status())).toMatchObject({
        color: theme.colors.ink,
        fontSize: typography.tBodySmallSize,
      })
    })

    it('draws a row’s glyph at 24dp in ink', async () => {
      const { theme } = scopeFor('light', {}, undefined)
      const { CalendarGlyph } =
        jest.requireActual<typeof import('../../glyphs')>('../../glyphs')
      await renderList(undefined, {
        items: [
          { id: 'one', label: 'One', leading: <CalendarGlyph testID="g" /> },
          { id: 'two', label: 'Two' },
        ],
      })

      expect(
        screen.getAllByTestId('reorderable-list-leading', HIDDEN),
      ).toHaveLength(1)
      const glyph = screen.getByTestId('g', HIDDEN)
      expect(glyph.props.bbWidth ?? glyph.props.width).toBe(24)
      expect(glyph.props.color).toBe(theme.colors.ink)
    })
  })

  describe('larger text', () => {
    it('cuts no name, place or status short at twice the text', async () => {
      atFontScale(2)
      await renderList(undefined, {
        items: [
          { id: 'one', label: 'Benachrichtigungseinstellungen' },
          { id: 'two', label: 'Kalenderfreigabeberechtigungen' },
        ],
      })
      await drag(0, 10)

      const words = screen.root?.queryAll((node) => node.type === 'Text') ?? []
      expect(words.length).toBeGreaterThan(4)
      for (const word of words) {
        expect(word.props.numberOfLines).toBeUndefined()
        expect(word.props.ellipsizeMode).toBeUndefined()
      }
      for (const name of names()) {
        expect(look(name).height).toBeUndefined()
      }
    })
  })

  describe('right to left', () => {
    it('lays every row out by the direction, with no side of its own', async () => {
      await render(
        <I18nProvider locale="ar-EG">
          <Ordered aria-label="الترتيب" items={ARABIC_ROWS} />
        </I18nProvider>,
      )

      const own = [
        ...rows(),
        ...items(),
        ...handles(),
        ...names(),
        ...positions(),
      ]
      for (const node of own) {
        const style = look(node)
        for (const side of [
          'left',
          'right',
          'marginLeft',
          'marginRight',
          'paddingLeft',
          'paddingRight',
        ] as const) {
          expect(style[side]).toBeUndefined()
        }
      }
      expect(look(nth(rows(), 0)).flexDirection).toBe('row')
      expect(textOf(nth(positions(), 0))).toBe('١ من ٢')
    })
  })

  describe('contrast, read from what is drawn', () => {
    it.each(SCHEMES)(
      'holds every word to 4.5:1 and every glyph to 3:1 in %s',
      async (_, scheme, productTheme, theme) => {
        const { theme: resolved } = scopeFor(scheme, theme, productTheme)
        const grounds = [resolved.colors.paper, resolved.colors.kansoSurface]
        await render(
          <ThemeScope productTheme={productTheme} scheme={scheme} theme={theme}>
            <Ordered aria-label="Order" items={ROWS} />
          </ThemeScope>,
        )
        await layOut()
        await drag(1, 10)

        // The lifted row's accent outline, a boundary held to 3:1 against
        // its own ground and the page's.
        const outline = look(nth(rows(), 1)).outlineColor
        expect(outline).toBe(resolved.colors.accent)
        for (const ground of grounds) {
          expect(contrastOf(outline, ground)).toBeGreaterThanOrEqual(3)
        }

        // Count the words before reading them, so a missing one fails.
        expect(names()).toHaveLength(ROWS.length)
        expect(positions()).toHaveLength(ROWS.length)
        const words = [...names(), ...positions(), status()]
        const glyphs =
          screen.root?.queryAll(
            (node) =>
              typeof node.props.color === 'string' &&
              node.props.fill === 'currentColor',
          ) ?? []
        // A handle and two arrows a row, and the status line's swap.
        expect(glyphs).toHaveLength(ROWS.length * 3 + 1)
        // All but the first row's up and the last row's down, which WCAG
        // leaves out as disabled, are drawn in ink.
        const enabled = glyphs.filter(
          (glyph) => glyph.props.color === resolved.colors.ink,
        )
        expect(enabled).toHaveLength(glyphs.length - 2)

        for (const ground of grounds) {
          for (const word of words) {
            expect(contrastOf(look(word).color, ground)).toBeGreaterThanOrEqual(
              4.5,
            )
          }
          for (const glyph of enabled) {
            expect(
              contrastOf(glyph.props.color, ground),
            ).toBeGreaterThanOrEqual(3)
          }
        }
      },
    )
  })
})
