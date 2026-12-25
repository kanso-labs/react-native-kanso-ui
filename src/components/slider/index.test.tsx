import type { ComponentRef } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  DeviceEventEmitter,
  I18nManager,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import { State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Slider } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { I18nProvider } from '../../i18n/provider'
import { animatedKeysOf } from '../../testing/animated'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next slider the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// What the UI thread has handed the JavaScript thread and is held back, as a
// busy JavaScript thread holds it, while a test sets this to a list.
let mockHeld: (() => void)[] | undefined

jest.mock('react-native-worklets', () => {
  const actual = jest.requireActual<{
    scheduleOnRN: (
      run: (...args: unknown[]) => void,
      ...args: unknown[]
    ) => void
  }>('react-native-worklets/src/mock')
  return {
    __esModule: true,
    ...actual,
    scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => {
      if (mockHeld === undefined) {
        actual.scheduleOnRN(run, ...args)
      } else {
        mockHeld.push(() => {
          run(...args)
        })
      }
    },
  }
})

const { theme } = scopeFor('light', {})
const { colors, motion, radii, spacing, stateLayerOpacity, typography } = theme

const DISABLED_CONTENT = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContent,
)
const DISABLED_CONTAINER = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContainer,
)

// The track's length in every test that lays it out, so a press's place
// reads as a share of a hundred: 4dp a step.
const LENGTH = 400
const VERTICAL_LENGTH = 240

// Across the strip, where a press lands: inside its 48dp.
const ACROSS = 20

// One frame at sixty a second.
const FRAME = 16

// Hoisted so each is one stable value per render, which is what react-perf's
// rules are after: two ranges, two handles a step apart, the names of a
// range's handles, a format, and two styles from outside.
const RANGE = [20, 60]
const QUARTERS = [25, 75]
const NEAR = [50, 60]
const THUMB_LABELS = ['Start', 'End']
const PERCENT: Intl.NumberFormatOptions = { style: 'percent' }
const OFFSET = { marginTop: 4 }
const SHORTER = { height: 160 }

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The view a press is read along, which is the one the track's length is
// measured on, rather than the marker the direction is read from.
function area() {
  const found = findAll(
    screen.getByTestId('slider'),
    (node) => Boolean(node.props.onLayout) && !isMarker(node),
  )
  if (found.length !== 1) {
    throw new TypeError('expected one measured view')
  }
  return child(found.at(0))
}

// Asks a handle for an action, as a screen reader does.
async function ask(actionName: string, index = 0) {
  await fireEvent(
    child(screen.getAllByRole('slider').at(index)),
    'accessibilityAction',
    { nativeEvent: { actionName } },
  )
}

// The callbacks of the gesture registered under `testID`, which the detector
// takes into the handler it attached first from each gesture it is handed.
function callbacksOf(testID: string) {
  const gesture = getByGestureTestId(testID)
  return 'handlers' in gesture ? gesture.handlers : undefined
}

// What carries a handle's frame along the track.
function carrierOf(index = 0) {
  const carriers = area()
    .children.map(child)
    .filter((each) =>
      each.children.some(
        (inner) => typeof inner !== 'string' && inner.props.role === 'slider',
      ),
    )
  return child(carriers.at(index))
}

function child(element: null | TestNode | undefined) {
  if (
    element === null ||
    element === undefined ||
    typeof element === 'string'
  ) {
    throw new TypeError('expected a view')
  }
  return element
}

// A pan carried through to its end with Gesture Handler's own helper: begun
// at the first place, moved through the rest, and let go at the last.
async function drag(...along: number[]) {
  const [first = 0] = along
  const last = along.at(-1) ?? first
  await act(() => {
    fireGestureHandler(getByGestureTestId('slider-pan'), [
      { state: State.BEGAN, x: first, y: ACROSS },
      ...along.map((x) => ({ state: State.ACTIVE, x, y: ACROSS })),
      { state: State.END, x: last, y: ACROSS },
    ])
  })
  // The gesture runs on the UI thread and hands each move to the
  // JavaScript thread after it, which the next frame runs.
  await advance(0)
}

function findAll(
  node: TestNode,
  matches: (node: Exclude<TestNode, string>) => boolean,
): Exclude<TestNode, string>[] {
  if (typeof node === 'string') {
    return []
  }
  return [
    ...(matches(node) ? [node] : []),
    ...node.children.flatMap((each) => findAll(each, matches)),
  ]
}

// Focuses a handle as React Native Web does, its element saying whether the
// focus came from the keyboard, as a browser's `:focus-visible` does.
async function focus(fromKeyboard: boolean, index = 0) {
  await fireEvent(child(screen.getAllByRole('slider').at(index)), 'focus', {
    currentTarget: { matches: () => fromKeyboard },
  })
}

// A thumb's frame, the view placed along the track.
function frameOf(index = 0) {
  return child(screen.getAllByRole('slider').at(index))
}

// The 40dp state layer round a thumb, behind it in its frame.
function haloOf(index = 0) {
  return child(child(screen.getAllByRole('slider').at(index)).children.at(0))
}

// A pan a test can look at before it ends. `fireGestureHandler` carries a
// gesture through to its end in one call, so these send the same events one
// at a time, on the channel the helper sends a gesture's events on, with a
// frame between each as a device has.
function heldDrag() {
  const { handlerTag } = getByGestureTestId('slider-pan')
  const send = async (name: string, event: object) => {
    await act(() => {
      DeviceEventEmitter.emit(name, { handlerTag, ...event })
    })
    // What the UI thread hands the JavaScript thread, then a frame.
    await advance(0)
    await advance(FRAME)
  }
  let at: number | undefined

  return {
    begin: async (x: number) => {
      await send('onGestureHandlerStateChange', {
        oldState: State.UNDETERMINED,
        state: State.BEGAN,
        x,
        y: ACROSS,
      })
    },
    end: async () => {
      await send('onGestureHandlerStateChange', {
        oldState: State.ACTIVE,
        state: State.END,
        x: at,
        y: ACROSS,
      })
    },
    move: async (x: number) => {
      const started = at !== undefined
      at = x
      await (started
        ? send('onGestureHandlerEvent', { state: State.ACTIVE, x, y: ACROSS })
        : send('onGestureHandlerStateChange', {
            oldState: State.BEGAN,
            state: State.ACTIVE,
            x,
            y: ACROSS,
          }))
    },
  }
}

// Whether a view is a stop, a 4dp dot.
// The zero-sized view at the strip's start the direction is read from.
function isMarker(view: Exclude<TestNode, string>) {
  const { height, width } = styleOf(view)
  return height === 0 && width === 0
}

function isStop(view: Exclude<TestNode, string>) {
  const { height, width } = styleOf(view)
  return height === 4 && width === 4
}

// The track laid out at a length along its axis.
async function layOut(length = LENGTH, vertical = false) {
  await fireEvent(area(), 'layout', {
    nativeEvent: {
      layout: {
        height: vertical ? length : 44,
        width: vertical ? 44 : length,
        x: 0,
        y: 0,
      },
    },
  })
}

// The marker laid out where a layout puts the strip's start: at its right
// edge when `rtl`.
async function layOutMarker(rtl: boolean, length = LENGTH) {
  const marker = findAll(screen.getByTestId('slider'), isMarker).at(0)
  await fireEvent(child(marker), 'layout', {
    nativeEvent: { layout: { height: 0, width: 0, x: rtl ? length : 0, y: 0 } },
  })
}

// The track's two parts, the whole of it and the accent part inside it.
function partsOf() {
  const track = child(
    area()
      .children.map(child)
      .find((each) => styleOf(each).overflow === 'hidden'),
  )
  return [track, child(track.children.at(0))]
}

// Where a handle's carrier is translated along the track, as a percentage of
// the track's length.
function placeOf(index = 0) {
  return transformOf(carrierOf(index))
}

// Presses a key on a handle, as React Native Web hands it the browser's key,
// and hands back the event, to read whether the page was kept from it.
async function press(key: string, index = 0) {
  const event = { nativeEvent: { key }, preventDefault: jest.fn() }
  await fireEvent(
    child(screen.getAllByRole('slider').at(index)),
    'keyDown',
    event,
  )
  return event
}

// An icon that draws the slot it is handed, as an app's own icon reads it.
function Probe() {
  const { color, size } = useIconStyle()
  return <View style={probeOf(color, size)} testID="icon" />
}

function probeOf(color: unknown, size: number): ViewStyle {
  return { backgroundColor: String(color), height: size, width: size }
}

// The stops along the track, in the order they are drawn: the start's, the
// steps inside, then the end's.
function stops() {
  return area().children.map(child).filter(isStop).map(styleOf)
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

async function tap(x: number, y = ACROSS) {
  await act(() => {
    fireGestureHandler(getByGestureTestId('slider-tap'), [
      { state: State.BEGAN, x, y },
      { state: State.ACTIVE, x, y },
      { state: State.END, x, y },
    ])
  })
  await advance(0)
}

// A thumb's own view inside its frame.
function thumbOf(index = 0) {
  return child(child(screen.getAllByRole('slider').at(index)).children.at(1))
}

// An animated view's transform as it stands, in order, each entry's number
// rounded, and a percentage kept as one.
function transformOf(element: null | TestNode | undefined) {
  const { transform } = getAnimatedStyle(child(element))
  if (!Array.isArray(transform)) {
    return []
  }
  return transform.map((entry: Record<string, number | string>) =>
    Object.fromEntries(
      Object.entries(entry).map(([name, value]) => [
        name,
        typeof value === 'number'
          ? Number(value.toFixed(6))
          : `${Number(Number.parseFloat(value).toFixed(6))}%`,
      ]),
    ),
  )
}

const ICON = <Probe />

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockHeld = undefined
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('Slider', () => {
  describe('semantics', () => {
    it('is an adjustable control named by its label, with its value', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      const handle = screen.getByRole('slider', { name: 'Label' })
      expect(handle).toHaveAccessibilityValue({
        max: 100,
        min: 0,
        now: 40,
        text: '40',
      })
      expect(handle.props.accessibilityActions).toStrictEqual([
        { name: 'increment' },
        { name: 'decrement' },
      ])
      expect(handle).not.toBeDisabled()
    })

    it('hides the label it draws, which every handle already says', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      const label = screen.getByText('Label', { includeHiddenElements: true })
      // The head row it sits in is hidden, the value with it.
      expect(label.parent?.props['aria-hidden']).toBe(true)
      expect(styleOf(label)).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
      })
    })

    it('takes its name from aria-label when no label is drawn', async () => {
      await render(
        <Slider aria-label="Volume" defaultValue={40} testID="slider" />,
      )

      expect(screen.getByRole('slider', { name: 'Volume' })).toBeOnTheScreen()
      // The head row still shows the value, which Kanso's page says should
      // never be hidden.
      expect(
        screen.getByText('40', { includeHiddenElements: true }),
      ).toBeOnTheScreen()
    })

    it("names a range's handles by their own labels, then the slider's", async () => {
      await render(
        <Slider
          defaultValue={RANGE}
          label="Label"
          thumbLabels={THUMB_LABELS}
        />,
      )

      // Each handle's bounds are its neighbour's value, so the two keep their
      // order, as React Aria's do.
      expect(
        screen.getByRole('slider', { name: 'Start Label' }),
      ).toHaveAccessibilityValue({ max: 60, min: 0, now: 20, text: '20' })
      expect(
        screen.getByRole('slider', { name: 'End Label' }),
      ).toHaveAccessibilityValue({ max: 100, min: 20, now: 60, text: '60' })
    })

    it('reads its value in the format and the locale it is given', async () => {
      await render(
        <I18nProvider locale="de-DE">
          <Slider
            defaultValue={0.4}
            formatOptions={PERCENT}
            label="Label"
            maxValue={1}
            step={0.01}
          />
        </I18nProvider>,
      )

      expect(screen.getByRole('slider')).toHaveAccessibilityValue({
        text: new Intl.NumberFormat('de-DE', { style: 'percent' }).format(0.4),
      })
    })

    it('is announced as disabled', async () => {
      await render(<Slider defaultValue={40} isDisabled label="Label" />)

      expect(screen.getByRole('slider')).toBeDisabled()
    })
  })

  describe('a screen reader', () => {
    it('moves a handle a step at a time, and ends each move', async () => {
      const onChange = jest.fn()
      const onChangeEnd = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          step={10}
        />,
      )

      await ask('increment')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 50 })
      expect(onChange.mock.calls).toStrictEqual([[50]])
      expect(onChangeEnd.mock.calls).toStrictEqual([[50]])

      await ask('decrement')
      await ask('decrement')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 30 })
      expect(onChange.mock.calls).toStrictEqual([[50], [40], [30]])
      expect(onChangeEnd.mock.calls).toStrictEqual([[50], [40], [30]])
    })

    it('stops at the ends', async () => {
      await render(
        <Slider defaultValue={99} label="Label" maxValue={100} step={1} />,
      )

      await ask('increment')
      await ask('increment')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 100 })
    })

    it("keeps a range's handles in order", async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={NEAR}
          label="Label"
          onChange={onChange}
          step={10}
          thumbLabels={THUMB_LABELS}
        />,
      )

      await ask('increment', 0)
      await ask('increment', 0)
      expect(
        screen.getByRole('slider', { name: 'Start Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
      expect(onChange.mock.calls).toStrictEqual([[[60, 60]]])
    })

    it('ignores an action it does not know', async () => {
      const onChange = jest.fn()
      const onChangeEnd = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          onChangeEnd={onChangeEnd}
        />,
      )

      await ask('activate')
      expect(onChange).not.toHaveBeenCalled()
      expect(onChangeEnd).not.toHaveBeenCalled()
    })

    it('moves nothing while disabled', async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          isDisabled
          label="Label"
          onChange={onChange}
        />,
      )

      await ask('increment')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
      expect(onChange).not.toHaveBeenCalled()
    })

    it('leaves a held value where the call site holds it', async () => {
      const onChange = jest.fn()
      await render(<Slider label="Label" onChange={onChange} value={40} />)

      await ask('increment')
      expect(onChange.mock.calls).toStrictEqual([[41]])
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
    })
  })

  // Under React Native Web a handle takes focus from the keyboard and moves
  // by the keys React Aria's does on web. The Storybook's Vitest project
  // takes story files alone, so these read the key handler React Native Web
  // hands the handle's element.
  describe('the keyboard, on the web', () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'web')
    })

    it('steps by the arrows, and ends each move', async () => {
      const onChange = jest.fn()
      const onChangeEnd = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          step={10}
        />,
      )

      const right = await press('ArrowRight')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 50 })
      expect(right.preventDefault).toHaveBeenCalledTimes(1)
      await press('ArrowUp')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 60 })
      await press('ArrowLeft')
      await press('ArrowDown')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
      expect(onChange.mock.calls).toStrictEqual([[50], [60], [50], [40]])
      expect(onChangeEnd.mock.calls).toStrictEqual([[50], [60], [50], [40]])
    })

    it('goes to the ends on Home and End', async () => {
      await render(
        <Slider defaultValue={40} label="Label" maxValue={80} minValue={20} />,
      )

      await press('Home')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 20 })
      await press('End')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 80 })
    })

    it('takes the larger step on Page Up and Page Down', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      await press('PageUp')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 50 })
      await press('PageDown')
      await press('PageDown')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 30 })
    })

    it('swaps right and left under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Slider defaultValue={40} label="Label" />)

      await press('ArrowLeft')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 41 })
      await press('ArrowRight')
      await press('ArrowRight')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 39 })
      await press('ArrowUp')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
    })

    it("moves a range's handle alone, within the other's bound", async () => {
      await render(
        <Slider
          defaultValue={NEAR}
          label="Label"
          step={10}
          thumbLabels={THUMB_LABELS}
        />,
      )

      await press('End', 0)
      expect(
        screen.getByRole('slider', { name: 'Start Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
      await press('Home', 1)
      expect(
        screen.getByRole('slider', { name: 'End Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
      await press('ArrowRight', 1)
      expect(
        screen.getByRole('slider', { name: 'Start Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
      expect(
        screen.getByRole('slider', { name: 'End Label' }),
      ).toHaveAccessibilityValue({ now: 70 })
    })

    it('takes no key while disabled, and leaves the page the key', async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          isDisabled
          label="Label"
          onChange={onChange}
        />,
      )

      const right = await press('ArrowRight')
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
      expect(onChange).not.toHaveBeenCalled()
      expect(right.preventDefault).not.toHaveBeenCalled()
    })

    it('leaves a key it takes no move from to the page', async () => {
      const onChange = jest.fn()
      await render(
        <Slider defaultValue={40} label="Label" onChange={onChange} />,
      )

      const tab = await press('Tab')
      expect(onChange).not.toHaveBeenCalled()
      expect(tab.preventDefault).not.toHaveBeenCalled()
    })

    // On iOS and Android a handle is moved by a screen reader's actions, and
    // is no Tab stop of its own, nor does a hardware keyboard's key reach it.
    it('hands a handle no key handler on a device', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await render(<Slider defaultValue={40} label="Label" />)

      const { onKeyDown, tabIndex } = screen.getByRole('slider').props
      expect(onKeyDown).toBeUndefined()
      expect(tabIndex).toBeUndefined()
    })

    it('makes a handle a Tab stop, and none while disabled', async () => {
      await render(<Slider defaultValue={40} label="Label" />)
      expect(screen.getByRole('slider').props.tabIndex).toBe(0)

      await render(<Slider defaultValue={40} isDisabled label="Label" />)
      expect(screen.getByRole('slider').props.tabIndex).toBe(-1)
    })

    // Kanso's ring, on the thumb, and its 10% focus layer round it, which is
    // why the thumb's frame keeps the browser's own ring off.
    it('rings the thumb and lays its focus layer once focused from the keyboard', async () => {
      await render(<Slider defaultValue={40} label="Label" />)
      expect(styleOf(screen.getByRole('slider'))).toMatchObject({
        outlineStyle: 'solid',
        outlineWidth: 0,
      })
      expect(styleOf(haloOf()).opacity).toBe(0)

      await focus(true)
      expect(styleOf(thumbOf())).toMatchObject({
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })
      expect(styleOf(haloOf()).opacity).toBe(stateLayerOpacity.kansoFocus)

      await fireEvent(screen.getByRole('slider'), 'blur', {})
      expect(styleOf(thumbOf()).outlineWidth).toBeUndefined()
      expect(styleOf(haloOf()).opacity).toBe(0)
    })

    it('draws none of it when focus came from a press', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      await focus(false)

      expect(styleOf(thumbOf()).outlineWidth).toBeUndefined()
      expect(styleOf(haloOf()).opacity).toBe(0)
    })

    it('draws none of it while disabled', async () => {
      await render(<Slider defaultValue={40} isDisabled label="Label" />)

      await focus(true)

      expect(styleOf(thumbOf()).outlineWidth).toBeUndefined()
      expect(styleOf(haloOf()).opacity).toBe(0)
    })
  })

  describe('the track', () => {
    it('moves the handle to a press, and ends the move', async () => {
      const onChange = jest.fn()
      const onChangeEnd = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          testID="slider"
        />,
      )
      await layOut()

      await tap(300)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 75 })
      expect(onChange.mock.calls).toStrictEqual([[75]])
      expect(onChangeEnd.mock.calls).toStrictEqual([[75]])
    })

    it('lands a press on the nearest step', async () => {
      await render(
        <Slider defaultValue={40} label="Label" step={10} testID="slider" />,
      )
      await layOut()

      await tap(290)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 70 })
    })

    it('carries the handle along a drag, and ends it once on letting go', async () => {
      const onChange = jest.fn()
      const onChangeEnd = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          testID="slider"
        />,
      )
      await layOut()

      await drag(200, 240, 280)
      expect(onChange.mock.calls).toStrictEqual([[50], [60], [70]])
      expect(onChangeEnd.mock.calls).toStrictEqual([[70]])
    })

    it('stops a drag at the ends of the track', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()

      await drag(200, -50)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 0 })
      await drag(200, LENGTH + 50)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 100 })
    })

    it("moves a range's nearest handle, the one past a press on a tie", async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={RANGE}
          label="Label"
          onChange={onChange}
          testID="slider"
        />,
      )
      await layOut()

      await tap(300)
      await tap(100)
      // 50 is as near 25 as it is 75, so the handle past it moves.
      await tap(200)
      await tap(40)
      expect(onChange.mock.calls).toStrictEqual([
        [[20, 75]],
        [[25, 75]],
        [[25, 50]],
        [[10, 50]],
      ])
    })

    it("never carries a range's handle past the other", async () => {
      await render(
        <Slider
          defaultValue={RANGE}
          label="Label"
          testID="slider"
          thumbLabels={THUMB_LABELS}
        />,
      )
      await layOut()

      await drag(80, 360)
      expect(
        screen.getByRole('slider', { name: 'Start Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
      expect(
        screen.getByRole('slider', { name: 'End Label' }),
      ).toHaveAccessibilityValue({ now: 60 })
    })

    it('reads a press from the right under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()

      await tap(100)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 75 })
    })

    it('reads a vertical press from the bottom', async () => {
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          testID="slider"
        />,
      )
      await layOut(VERTICAL_LENGTH, true)

      await tap(ACROSS, 60)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 75 })
    })

    it('reads no press before the track has a length', async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          testID="slider"
        />,
      )

      await tap(300)
      await drag(200, 300)
      expect(onChange).not.toHaveBeenCalled()
    })

    it('takes a drag along the track, and leaves one across it', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      expect(getByGestureTestId('slider-pan').config).toMatchObject({
        activeOffsetXEnd: 10,
        activeOffsetXStart: -10,
        enabled: true,
        failOffsetYEnd: 10,
        failOffsetYStart: -10,
      })
      expect(getByGestureTestId('slider-tap').config).toMatchObject({
        enabled: true,
        maxDist: 10,
      })
    })

    it('swaps the axes when vertical', async () => {
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          testID="slider"
        />,
      )

      expect(getByGestureTestId('slider-pan').config).toMatchObject({
        activeOffsetYEnd: 10,
        activeOffsetYStart: -10,
        failOffsetXEnd: 10,
        failOffsetXStart: -10,
      })
    })

    it('takes no press while disabled', async () => {
      await render(
        <Slider defaultValue={40} isDisabled label="Label" testID="slider" />,
      )

      expect(getByGestureTestId('slider-pan').config).toMatchObject({
        enabled: false,
      })
      expect(getByGestureTestId('slider-tap').config).toMatchObject({
        enabled: false,
      })
    })

    it('registers its gestures under no test ID unless given one', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      expect(() => getByGestureTestId('undefined-pan')).toThrow(
        "Handler with id: 'undefined-pan' cannot be found",
      )
      expect(() => getByGestureTestId('undefined-tap')).toThrow(
        "Handler with id: 'undefined-tap' cannot be found",
      )
    })
  })

  describe('while dragged', () => {
    // The drag runs on the UI thread, so the handle follows the finger
    // while the JavaScript thread is busy, as a heavy `onChange` keeps it,
    // and React's state catches up once that thread is free.
    it('follows the finger while the JavaScript thread is busy', async () => {
      const onChange = jest.fn()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          onChange={onChange}
          testID="slider"
        />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(160)
      await held.move(200)
      await held.move(240)

      expect(placeOf()).toEqual([{ translateX: '60%' }])
      expect(transformOf(partsOf().at(1))).toEqual([
        { translateX: '-20%' },
        { scaleX: 0.6 },
      ])
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 40 })
      expect(onChange).not.toHaveBeenCalled()

      // Let go before the JavaScript thread is free: the handle stays where
      // the finger left it rather than going back to the old value.
      await held.end()
      expect(placeOf()).toEqual([{ translateX: '60%' }])

      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await advance(FRAME)

      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 60 })
      expect(onChange).toHaveBeenLastCalledWith(60)
      expect(placeOf()).toEqual([{ translateX: '60%' }])
    })

    it('hands the JavaScript thread a move only when it lands on another step', async () => {
      await render(
        <Slider defaultValue={40} label="Label" step={10} testID="slider" />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(160)
      await held.move(170)
      await held.move(176)
      await held.move(178)
      await held.move(200)

      // The hold of the handle with its first place, then one move for
      // 50: the moves that stayed on 40 hand nothing over.
      expect(mockHeld).toHaveLength(2)
      expect(placeOf()).toEqual([{ translateX: '50%' }])
      await held.end()
    })

    it('runs its callbacks on the UI thread', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      expect(getByGestureTestId('slider-pan').config.runOnJS).not.toBe(true)
      expect(getByGestureTestId('slider-tap').config.runOnJS).not.toBe(true)
    })

    it('moves the handle for a value set any other way', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      await ask('increment')
      await advance(FRAME)
      expect(placeOf()).toEqual([{ translateX: '41%' }])

      await ask('decrement')
      await ask('decrement')
      await advance(FRAME)
      expect(placeOf()).toEqual([{ translateX: '39%' }])
    })

    // Every move sets React state and renders the slider again, and a
    // gesture built in render was a new one each time, which Gesture
    // Handler's detector set up again on every move. The detector keeps the
    // handler it first attached and takes each new gesture's callbacks into
    // it, so the callbacks are what tell one gesture from the next.
    it('hands its detector the same gesture from move to move', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()

      const held = heldDrag()
      await held.begin(160)
      await held.move(200)
      const first = callbacksOf('slider-pan')
      expect(first).toBeDefined()
      await held.move(240)
      await held.move(280)

      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 70 })
      expect(callbacksOf('slider-pan')).toBe(first)
      await held.end()
    })

    // Material Design's expressive press, kept in Kanso's form.
    it('grows the thumb to 28dp and lays its pressed layer until it is let go', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()
      expect(getAnimatedStyle(thumbOf())).toMatchObject({
        height: 24,
        width: 24,
      })

      const held = heldDrag()
      await held.begin(160)
      await held.move(200)
      await advance(motion.durationShort2)
      expect(getAnimatedStyle(thumbOf())).toMatchObject({
        height: 28,
        width: 28,
      })
      expect(styleOf(haloOf()).opacity).toBe(stateLayerOpacity.kansoPressed)

      await held.end()
      await advance(motion.durationShort2)
      expect(getAnimatedStyle(thumbOf())).toMatchObject({
        height: 24,
        width: 24,
      })
      expect(styleOf(haloOf()).opacity).toBe(0)
    })

    it('eases the growth rather than jumping', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()

      const held = heldDrag()
      await held.begin(160)
      await held.move(200)
      const { width } = getAnimatedStyle(thumbOf())
      expect(width).toBeGreaterThan(24)
      expect(width).toBeLessThan(28)
      await held.end()
    })

    it('grows the thumb at once under reduced motion', async () => {
      mockReducedMotion = true
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut()

      const held = heldDrag()
      await held.begin(160)
      await held.move(200)

      expect(getAnimatedStyle(thumbOf())).toMatchObject({ width: 28 })
      await held.end()
    })
  })

  describe('the head row', () => {
    it("sets the value in the mono face at Kanso's 14dp and weight 500, in ink", async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      const value = screen.getByText('40', { includeHiddenElements: true })
      expect(value.props.numberOfLines).toBe(1)
      expect(styleOf(value)).toMatchObject({
        color: colors.ink,
        fontSize: typography.tBodySmallSize,
        fontWeight: typography.weightMedium,
        lineHeight: typography.tBodySmallLineHeight,
      })
    })

    it("keeps Kanso's small step between the label and the value", async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      const value = screen.getByText('40', { includeHiddenElements: true })
      expect(styleOf(child(value.parent ?? undefined))).toMatchObject({
        columnGap: spacing.kansoSm,
      })
    })

    it('follows the value as it moves', async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      await ask('increment')

      expect(
        screen.getByText('41', { includeHiddenElements: true }),
      ).toBeOnTheScreen()
    })

    it("reads a range as both its ends, as React Aria's output joins them", async () => {
      await render(<Slider defaultValue={RANGE} label="Label" />)

      expect(
        screen.getByText('20 – 60', { includeHiddenElements: true }),
      ).toBeOnTheScreen()
    })

    it('drops the value to ink muted while disabled', async () => {
      await render(<Slider defaultValue={40} isDisabled label="Label" />)

      expect(
        styleOf(screen.getByText('40', { includeHiddenElements: true })),
      ).toMatchObject({ color: colors.inkMuted })
    })
  })

  describe('the placement', () => {
    it('carries a thumb along the track by a percentage of its length', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      expect(styleOf(carrierOf())).toMatchObject({
        bottom: 0,
        end: 0,
        start: 0,
        top: 0,
      })
      expect(styleOf(frameOf())).toMatchObject({ marginStart: -24, start: 0 })
      expect(placeOf()).toEqual([{ translateX: '40%' }])
      expect(animatedKeysOf(carrierOf())).toEqual(['transform'])
      expect(animatedKeysOf(child(partsOf()[1]))).toEqual(['transform'])
    })

    it('keeps the thumb and the accent part in place when the track is laid out again', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)
      await layOut(LENGTH)
      await advance(FRAME)
      const before = [placeOf(), transformOf(partsOf()[1])]

      await layOut(LENGTH / 2)
      await advance(FRAME)

      expect([placeOf(), transformOf(partsOf()[1])]).toEqual(before)
      // A press is read against the new length.
      await tap(150)
      expect(screen.getByRole('slider')).toHaveAccessibilityValue({ now: 75 })
    })

    it('mirrors the translations under an app-wide right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      expect(placeOf()).toEqual([{ translateX: '-40%' }])
      expect(transformOf(partsOf()[1])).toEqual([
        { translateX: '30%' },
        { scaleX: 0.4 },
      ])
    })

    it('reads right to left from the layout, as a view around it sets it', async () => {
      await render(
        <Slider defaultValue={RANGE} label="Label" testID="slider" />,
      )
      await layOut()
      await layOutMarker(true)
      await advance(FRAME)

      expect(placeOf(0)).toEqual([{ translateX: '-20%' }])
      expect(placeOf(1)).toEqual([{ translateX: '-60%' }])
      expect(transformOf(partsOf()[1])).toEqual([
        { translateX: '10%' },
        { scaleX: 0.4 },
      ])
      // A press is read from the right too.
      await tap(380)
      expect(screen.getAllByRole('slider').at(0)).toHaveAccessibilityValue({
        now: 5,
      })

      await layOutMarker(false)
      await advance(FRAME)
      expect(placeOf(1)).toEqual([{ translateX: '60%' }])
    })

    it('carries a vertical thumb up the track', async () => {
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          testID="slider"
        />,
      )

      expect(styleOf(frameOf())).toMatchObject({ bottom: 0, marginBottom: -24 })
      expect(placeOf()).toEqual([{ translateY: '-40%' }])
    })
  })

  describe('the parts', () => {
    it('fills up to the thumb in accent, over a 6dp track in container', async () => {
      await render(<Slider defaultValue={40} label="Label" testID="slider" />)

      const [track, active] = partsOf()
      expect(styleOf(child(track))).toMatchObject({
        backgroundColor: colors.container,
        borderRadius: 3,
        end: '0%',
        height: 6,
        overflow: 'hidden',
        start: '0%',
        top: 21,
      })
      // The whole track's length, scaled to the 40% up to the thumb about
      // its centre and moved from the track's centre to the part's, at 20%.
      expect(styleOf(child(active))).toMatchObject({
        backgroundColor: colors.accent,
        bottom: 0,
        end: 0,
        start: 0,
        top: 0,
      })
      expect(styleOf(child(active)).borderRadius).toBeUndefined()
      expect(transformOf(active)).toEqual([
        { translateX: '-30%' },
        { scaleX: 0.4 },
      ])
    })

    it('fills a range between its thumbs', async () => {
      await render(
        <Slider defaultValue={RANGE} label="Label" testID="slider" />,
      )

      expect(styleOf(child(partsOf().at(1)))).toMatchObject({
        backgroundColor: colors.accent,
      })
      expect(transformOf(partsOf().at(1))).toEqual([
        { translateX: '-10%' },
        { scaleX: 0.4 },
      ])
    })

    it("draws the thumb in ink, in a 3dp ring of Kanso's surface, raised", async () => {
      await render(<Slider defaultValue={40} label="Label" />)

      expect(styleOf(thumbOf())).toMatchObject({
        backgroundColor: colors.ink,
        borderColor: colors.kansoSurface,
        borderRadius: radii.circle,
        borderWidth: 3,
        boxShadow: theme.shadows.kanso1,
      })
      expect(styleOf(haloOf())).toMatchObject({
        backgroundColor: colors.ink,
        borderRadius: radii.circle,
        height: 40,
        width: 40,
      })
    })

    it('greys the parts and the thumb out while disabled, and flattens the thumb', async () => {
      await render(
        <Slider defaultValue={40} isDisabled label="Label" testID="slider" />,
      )

      const [track, active] = partsOf()
      expect(styleOf(child(track)).backgroundColor).toBe(DISABLED_CONTAINER)
      expect(styleOf(child(active)).backgroundColor).toBe(DISABLED_CONTENT)
      expect(styleOf(thumbOf())).toMatchObject({
        backgroundColor: DISABLED_CONTENT,
        boxShadow: 'none',
      })
    })

    it('runs a vertical track up from the bottom', async () => {
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          testID="slider"
        />,
      )

      expect(styleOf(child(partsOf().at(0)))).toMatchObject({
        start: 21,
        width: 6,
      })
      expect(transformOf(partsOf().at(1))).toEqual([
        { translateY: '30%' },
        { scaleY: 0.4 },
      ])
    })
  })

  describe('the stops', () => {
    it('draws none without showStops', async () => {
      await render(<Slider defaultValue={50} label="Label" testID="slider" />)
      await layOut()

      expect(stops()).toHaveLength(0)
    })

    // The two ends are centred in the track's round ends, 1dp in; the steps
    // inside are centred on their places, by the track's length.
    it('draws a stop at every step, on accent up to the thumb and ink muted past it', async () => {
      await render(
        <Slider
          defaultValue={50}
          label="Label"
          showStops
          step={25}
          testID="slider"
        />,
      )
      await layOut()

      expect(stops()).toEqual([
        expect.objectContaining({ backgroundColor: colors.onAccent, start: 1 }),
        expect.objectContaining({
          backgroundColor: colors.onAccent,
          start: 98,
        }),
        expect.objectContaining({
          backgroundColor: colors.onAccent,
          start: 198,
        }),
        expect.objectContaining({
          backgroundColor: colors.inkMuted,
          start: 298,
        }),
        expect.objectContaining({
          backgroundColor: colors.inkMuted,
          start: 395,
        }),
      ])
      expect(stops().at(0)).toMatchObject({
        borderRadius: radii.circle,
        top: 22,
      })
    })

    it('places the steps inside and the far end only once the track has a length', async () => {
      await render(
        <Slider
          defaultValue={50}
          label="Label"
          showStops
          step={25}
          testID="slider"
        />,
      )

      expect(stops()).toHaveLength(1)
    })

    it('greys the stops out while disabled', async () => {
      await render(
        <Slider
          defaultValue={50}
          isDisabled
          label="Label"
          showStops
          step={50}
          testID="slider"
        />,
      )
      await layOut()

      expect(stops().map((stop) => stop.backgroundColor)).toEqual([
        colors.kansoSurface,
        colors.kansoSurface,
        DISABLED_CONTENT,
      ])
    })

    it("puts a range's stops on the accent between its thumbs", async () => {
      await render(
        <Slider
          defaultValue={QUARTERS}
          label="Label"
          showStops
          step={25}
          testID="slider"
        />,
      )
      await layOut()

      expect(stops().map((stop) => stop.backgroundColor)).toEqual([
        colors.inkMuted,
        colors.onAccent,
        colors.onAccent,
        colors.onAccent,
        colors.inkMuted,
      ])
    })

    it('runs the stops up a vertical track', async () => {
      await render(
        <Slider
          defaultValue={50}
          label="Label"
          orientation="vertical"
          showStops
          step={50}
          testID="slider"
        />,
      )
      await layOut(VERTICAL_LENGTH, true)

      expect(stops()).toEqual([
        expect.objectContaining({ bottom: 1, start: 22 }),
        expect.objectContaining({ bottom: 118 }),
        expect.objectContaining({ bottom: 235 }),
      ])
    })
  })

  describe('the deprecated props', () => {
    it("draws every size at Kanso's one size, and warns", async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <Slider defaultValue={40} label="Label" size="xl" testID="slider" />,
      )

      expect(styleOf(child(partsOf().at(0)))).toMatchObject({ height: 6 })
      expect(getAnimatedStyle(thumbOf())).toMatchObject({ width: 24 })
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('size="xl"'))
    })

    it('draws no icon, and warns', async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
        <Slider defaultValue={40} icon={ICON} label="Label" />,
      )

      expect(screen.queryByTestId('icon')).toBeNull()
      expect(warn).toHaveBeenCalledWith(expect.stringContaining("'s icon"))
    })
  })

  describe('the call site', () => {
    it("lands style, ref and testID on the slider's own view", async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          ref={ref}
          style={OFFSET}
          testID="slider"
        />,
      )

      const root = screen.getByTestId('slider')
      expect(styleOf(root)).toMatchObject({
        gap: spacing.kansoSm,
        marginTop: 4,
        width: '100%',
      })
      expect(ref.current).not.toBeNull()
    })

    it('gives a vertical slider a height, which style replaces', async () => {
      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          testID="slider"
        />,
      )
      expect(styleOf(screen.getByTestId('slider'))).toMatchObject({
        height: 240,
      })

      await render(
        <Slider
          defaultValue={40}
          label="Label"
          orientation="vertical"
          style={SHORTER}
          testID="slider"
        />,
      )
      expect(styleOf(screen.getByTestId('slider'))).toMatchObject({
        height: 160,
      })
    })
  })
})
