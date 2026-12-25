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
  renderHook,
  screen,
} from '@testing-library/react-native'
import { useCallback, useState } from 'react'
import { AccessibilityInfo } from 'react-native'
import {
  getAnimatedStyle,
  ReducedMotionConfig,
  ReduceMotion,
} from 'react-native-reanimated'

import type { ReorderableListMove } from '../components/reorderable-list'

import { useReducedMotion, useReduceMotion, whenFinished } from '.'
import { ReorderableList } from '../components/reorderable-list'
import { Skeleton } from '../components/skeleton'
import { ExpandChevron } from '../disclosure/chevron'

// What Reanimated read of the setting as the app started.
let mockAtLaunch = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockAtLaunch,
}))

// The listener the module handed React Native as it loaded, which these tests
// call as the platform does when the setting changes. The module keeps the
// last change it heard for the rest of the file, so the tests run in order:
// the first sees no change at all.
const [, listener] =
  jest
    .mocked(AccessibilityInfo)
    .addEventListener.mock.calls.find(
      ([event]) => event === 'reduceMotionChanged',
    ) ?? []

// How many times the module asked for the setting as it loaded, read before
// any test runs, since restoring the mocks after one clears their calls.
const queriedAtLoad =
  jest.mocked(AccessibilityInfo).isReduceMotionEnabled.mock.calls.length

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

async function changeTo(reduced: boolean) {
  if (typeof listener !== 'function') {
    throw new TypeError('expected a reduceMotionChanged listener')
  }
  const change: (value: boolean) => void = listener
  await act(() => {
    change(reduced)
  })
}

// A chevron on a device that started with reduced motion: Reanimated's
// ReduceMotion.System default keeps that launch reading, which the config
// stands for here.
function chevron(isExpanded: boolean) {
  return (
    <>
      <ReducedMotionConfig mode={ReduceMotion.Always} />
      <ExpandChevron isExpanded={isExpanded} />
    </>
  )
}

// The skeleton's opacity, which its fade moves.
function opacity(): unknown {
  return getAnimatedStyle(screen.getByTestId('skeleton')).opacity
}

// A list that takes each move it reports.
function Ordered() {
  const [items, setItems] = useState([
    { id: 'first', label: 'First item' },
    { id: 'second', label: 'Second item' },
  ])
  const onMove = useCallback((move: ReorderableListMove) => {
    setItems((current) =>
      move.keys.flatMap((key) => current.filter((item) => item.id === key)),
    )
  }, [])
  return <ReorderableList aria-label="Order" items={items} onMove={onMove} />
}

// The callback reaches the JavaScript thread through `scheduleOnRN`, which
// the worklets mock queues as a microtask, and Jest's fake timers hold it.
async function settled() {
  await act(() => {
    jest.runAllTicks()
  })
}

// How far the chevron is turned: the view around the glyph's svg.
function turn(): unknown {
  const turned = screen.root
    ?.queryAll((each) => each.type.startsWith('RNSVGSvgView'))
    .at(0)?.parent
  if (turned === null || turned === undefined) {
    throw new TypeError('expected the chevron')
  }
  const { transform }: { transform?: unknown } = getAnimatedStyle(turned)
  return transform
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockAtLaunch = false
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('useReducedMotion', () => {
  it('asks for the setting as it loads, which creates the native module', () => {
    expect(queriedAtLoad).toBe(1)
  })

  it('answers with what Reanimated read at launch until the setting changes', async () => {
    mockAtLaunch = true
    const { result } = await renderHook(() => ({
      mode: useReduceMotion(),
      reduced: useReducedMotion(),
    }))

    expect(result.current).toEqual({
      mode: ReduceMotion.System,
      reduced: true,
    })
  })

  it('follows the setting as it changes, without a remount', async () => {
    const { result } = await renderHook(() => ({
      mode: useReduceMotion(),
      reduced: useReducedMotion(),
    }))

    expect(result.current.reduced).toBe(false)

    await changeTo(true)

    expect(result.current).toEqual({
      mode: ReduceMotion.Always,
      reduced: true,
    })

    await changeTo(false)

    expect(result.current).toEqual({
      mode: ReduceMotion.Never,
      reduced: false,
    })
  })
})

describe('a component on the screen as the setting changes', () => {
  it("stops a skeleton's fade, and starts it again", async () => {
    await render(<Skeleton testID="skeleton" />)

    await advance(750)

    expect(opacity()).toBeLessThan(1)

    await changeTo(true)
    await advance(750)

    expect(opacity()).toBe(1)

    await changeTo(false)
    await advance(750)

    expect(opacity()).toBeLessThan(1)
  })

  it('runs a timed transition once reduced motion is turned off', async () => {
    // The config says, in development, that it overrides the setting.
    jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { rerender } = await render(chevron(false))

    await changeTo(true)
    await changeTo(false)
    await rerender(chevron(true))
    await advance(50)

    expect(turn()).not.toEqual([{ rotate: '90deg' }])

    await advance(500)

    expect(turn()).toEqual([{ rotate: '90deg' }])
  })

  it('slides the rows of a list once reduced motion is turned off', async () => {
    mockAtLaunch = true
    await changeTo(true)
    await changeTo(false)
    await render(<Ordered />)

    await fireEvent.press(
      screen.getByRole('button', { name: 'Move First item down' }),
    )

    const layouts =
      screen.root
        ?.queryAll((each) => each.props.layout !== undefined)
        .map((each): unknown => each.props.layout) ?? []
    expect(layouts).not.toHaveLength(0)
    for (const layout of layouts) {
      expect(layout).toMatchObject({ reduceMotionV: ReduceMotion.Never })
    }
  })
})

describe('whenFinished', () => {
  it('runs once every animation it was handed has ended, and not before', async () => {
    const then = jest.fn()
    const { onFinish } = whenFinished(2, then)

    onFinish(true)
    await settled()

    expect(then).not.toHaveBeenCalled()

    onFinish(true)
    await settled()

    expect(then).toHaveBeenCalledTimes(1)
  })

  it('counts an animation something else took over as ended', async () => {
    const then = jest.fn()
    const { onFinish } = whenFinished(1, then)

    onFinish(false)
    await settled()

    expect(then).toHaveBeenCalledTimes(1)
  })

  it('runs nothing once cancelled', async () => {
    const then = jest.fn()
    const { cancel, onFinish } = whenFinished(1, then)

    cancel()
    onFinish(false)
    await settled()

    expect(then).not.toHaveBeenCalled()
  })
})
