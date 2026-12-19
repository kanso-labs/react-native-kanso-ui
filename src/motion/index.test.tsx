import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, render, renderHook, screen } from '@testing-library/react-native'
import { AccessibilityInfo } from 'react-native'
import {
  getAnimatedStyle,
  ReducedMotionConfig,
  ReduceMotion,
} from 'react-native-reanimated'

import { useReducedMotion, useReduceMotion } from '.'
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
})
