/* oxlint-disable eslint/no-await-in-loop -- a drag is a run of scrolls, each after the last */
import type { ComponentRef } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type * as Reanimated from 'react-native-reanimated'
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
import { createRef } from 'react'
import { Dimensions, StyleSheet, Text } from 'react-native'
import Animated, { getAnimatedStyle } from 'react-native-reanimated'

import type { AppBarProps } from '../components/app-bar'

import { AppBar } from '../components/app-bar'
import { scopeFor } from '../theme/scope'
import { useAppBarCollapse } from './useAppBarCollapse'

// Reanimated scrolls nothing under Jest, so what it is asked to is kept.
jest.mock('react-native-reanimated', () => ({
  ...jest.requireActual<typeof Reanimated>('react-native-reanimated'),
  __esModule: true,
  scrollTo: (_ref: unknown, _x: number, y: number) => {
    mockScrollTo(y)
  },
  useReducedMotion: () => mockReducedMotion,
}))

const { motion, spacing, typography } = scopeFor('light', {}).theme

// A large bar's page head: 140dp less the 56dp top bar.
const HEAD = 84
// The view that scrolls, which is as tall whatever the bar does, in dp.
const VIEWPORT = 600
const LONG = 2000

// Where a large headline hands over to the small one: from a quarter to 65%
// of its line under the top bar, the line starting 8dp below it, and as tall
// as the device's text size makes it, which is twice its own under Jest.
const LINE = typography.tDisplayLineHeight * Dimensions.get('window').fontScale
const FROM = spacing.kansoSm + 0.25 * LINE
const TO = spacing.kansoSm + 0.65 * LINE

// Where the scroll view stands, which a `scrollTo` moves as a device does.
let at = 0
const scrollTo = jest.fn((y: number) => {
  at = y
})
let mockReducedMotion = false
let mockScrollTo = scrollTo
let content = LONG

// How much of the bar's height the scroll has taken.
function collapsed() {
  const { transform } = getAnimatedStyle(screen.getByTestId('app-bar-paper'))
  const first: unknown = Array.isArray(transform) ? transform[0] : undefined
  if (
    typeof first !== 'object' ||
    first === null ||
    !('translateY' in first) ||
    typeof first.translateY !== 'number'
  ) {
    throw new TypeError('expected the paper to be moved')
  }
  return -first.translateY
}

async function drag(...offsets: number[]) {
  await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
  for (const offset of offsets) {
    await scroll(offset)
  }
  await fireEvent(scroller(), 'scrollEndDrag', eventAt(at))
}

function eventAt(offset: number) {
  return {
    nativeEvent: {
      contentInset: { bottom: 0, left: 0, right: 0, top: 0 },
      contentOffset: { x: 0, y: offset },
      contentSize: { height: content, width: 400 },
      layoutMeasurement: { height: VIEWPORT, width: 400 },
      zoomScale: 1,
    },
  }
}

function hidden(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

function opacityOf(testID: string) {
  return Number(getAnimatedStyle(hidden(testID)).opacity)
}

function paddingFor({ bottom, top }: { bottom: number; top: number }) {
  return { paddingBottom: bottom, paddingTop: top }
}

function paddingOf(edge: 'paddingBottom' | 'paddingTop') {
  return styleOf(scroller().props.contentContainerStyle)[edge]
}

async function run(ms = 0) {
  await act(() => {
    jest.advanceTimersByTime(ms)
  })
}

function Screen({
  initialOffset,
  ...props
}: Partial<AppBarProps> & { readonly initialOffset?: number }) {
  const { bar, contentInset, scrollView } = useAppBarCollapse({ initialOffset })

  return (
    <>
      <AppBar headline="Headline" size="lg" testID="bar" {...props} {...bar} />
      <Animated.ScrollView
        {...scrollView}
        contentContainerStyle={paddingFor(contentInset)}
        testID="scroller"
      >
        <Text>Supporting line</Text>
      </Animated.ScrollView>
    </>
  )
}

async function scroll(offset: number) {
  at = offset
  await fireEvent.scroll(scroller(), eventAt(offset))
  await run()
}

function scroller(): TestInstance {
  return screen.getByTestId('scroller')
}

// The screen laid out, over content `height` tall before the bar's room.
async function show(
  props: Parameters<typeof Screen>[0] = {},
  height = LONG - HEAD,
) {
  content = height + HEAD
  await render(<Screen {...props} />)
  await run()
  await fireEvent(scroller(), 'layout', {
    nativeEvent: { layout: { height: VIEWPORT, width: 400, x: 0, y: 0 } },
  })
  await fireEvent(scroller(), 'contentSizeChange', 400, content)
  await run()
}

function styleOf(style: unknown): ViewStyle {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a rendered view's props are untyped
  return StyleSheet.flatten([style as StyleProp<ViewStyle>]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
  at = 0
  mockReducedMotion = false
  mockScrollTo = scrollTo
  scrollTo.mockClear()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('useAppBarCollapse', () => {
  describe('the bar', () => {
    it.each([
      [-40, 0],
      [0, 0],
      [1, 1],
      [30, 30],
      [HEAD - 1, HEAD - 1],
      [HEAD, HEAD],
      [900, HEAD],
    ])('at an offset of %d has collapsed by %d', async (offset, by) => {
      await show()

      await scroll(offset)

      expect(collapsed()).toBe(by)
    })

    it('opens again only at the top, with the scroll', async () => {
      await show()

      await scroll(900)
      await scroll(HEAD)
      expect(collapsed()).toBe(HEAD)

      await scroll(HEAD - 10)
      expect(collapsed()).toBe(HEAD - 10)
    })

    // What keeps the content still: the bar takes the top bar's height of the
    // column whatever the scroll, and the content starts lower by the rest.
    it('never changes size, and starts the content under its head', async () => {
      await show()
      const before = styleOf(screen.getByTestId('bar').props.style)

      await scroll(40)
      await scroll(900)

      const after = styleOf(screen.getByTestId('bar').props.style)
      expect(before).toMatchObject({ marginBottom: -HEAD })
      expect(after).toEqual(before)
      expect(paddingOf('paddingTop')).toBe(HEAD)
    })

    it('opens collapsed on a screen that opens scrolled', async () => {
      await render(<Screen initialOffset={400} />)

      expect(collapsed()).toBe(HEAD)
      expect(opacityOf('app-bar-small')).toBe(1)
      expect(opacityOf('app-bar-large-words')).toBe(0)
      expect(screen.getAllByRole('heading')).toHaveLength(1)
    })

    it('draws the hairline over the last 8dp of the collapse', async () => {
      await show()

      await scroll(HEAD - 8)
      expect(opacityOf('app-bar-rule')).toBe(0)

      await scroll(HEAD - 4)
      expect(opacityOf('app-bar-rule')).toBe(0.5)

      await scroll(HEAD)
      expect(opacityOf('app-bar-rule')).toBe(1)
    })

    it('draws the hairline of a small bar once anything is scrolled', async () => {
      await show({ size: 'sm' })
      expect(opacityOf('app-bar-rule')).toBe(0)

      await scroll(1)

      expect(opacityOf('app-bar-rule')).toBe(1)
      expect(paddingOf('paddingTop')).toBe(0)
    })

    it('slides a fill of the call site’s own with its paper', async () => {
      await show({ style: { backgroundColor: 'red', paddingEnd: 8 } })

      const bar = styleOf(screen.getByTestId('bar').props.style)
      expect(bar).toMatchObject({ paddingEnd: 8 })
      expect(bar).not.toHaveProperty('backgroundColor')
      expect(
        getAnimatedStyle(screen.getByTestId('app-bar-paper')),
      ).toMatchObject({ backgroundColor: 'red' })
    })
  })

  describe('the headline', () => {
    it('is always readable: the two add to one at every offset', async () => {
      await show()

      for (let offset = 0; offset <= HEAD; offset += 1) {
        await scroll(offset)
        const large = opacityOf('app-bar-large-words')
        const small = opacityOf('app-bar-small')

        expect(large + small).toBeCloseTo(1)
      }
    })

    // Where a bar can be left under reduced motion.
    it('is one headline at full strength wherever the handover is not', async () => {
      await show()

      for (let offset = 0; offset <= HEAD; offset += 1) {
        if (offset > FROM && offset < TO) {
          continue
        }
        await scroll(offset)

        expect([
          opacityOf('app-bar-large-words'),
          opacityOf('app-bar-small'),
        ]).toEqual(offset <= FROM ? [1, 0] : [0, 1])
      }
    })

    it('hands over by where the first line was laid out', async () => {
      await show({ kicker: 'Kicker' })
      await fireEvent(hidden('app-bar-large-words'), 'layout', {
        nativeEvent: { layout: { height: 104, width: 400, x: 0, y: 40 } },
      })

      await scroll(40 + 0.25 * LINE)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0)

      await scroll(40 + 0.45 * LINE)
      expect(opacityOf('app-bar-small')).toBeCloseTo(0.5)
    })

    it('is one heading of one name, before, at and after the handover', async () => {
      await show({ subtitle: 'Supporting line of the bar' })

      for (const offset of [0, FROM, TO, HEAD, 900, 0]) {
        await scroll(offset)

        expect(screen.getAllByRole('heading')).toHaveLength(1)
        expect(screen.getByRole('heading', { name: 'Headline' })).toBeTruthy()
        expect(screen.getAllByText('Supporting line of the bar')).toHaveLength(
          1,
        )
      }
    })

    it('hands the ref on to the headline a screen reader finds', async () => {
      const headlineRef = createRef<ComponentRef<typeof Text>>()
      await show({ headlineRef })
      const large = headlineRef.current

      await scroll(HEAD)
      expect(headlineRef.current).not.toBeNull()
      expect(headlineRef.current).not.toBe(large)

      await scroll(0)
      expect(headlineRef.current).toBe(large)
    })
  })

  describe('let go halfway', () => {
    it.each([
      [30, 0],
      [HEAD / 2 - 1, 0],
      [HEAD / 2, HEAD],
      [60, HEAD],
    ])('at %d settles at %d', async (offset, end) => {
      await show()

      await drag(10, offset)
      await run(50 + motion.durationMedium1 + 50)

      expect(at).toBeCloseTo(end)
    })

    it('settles over the motion token, not at once', async () => {
      await show()

      await drag(60)
      await run(50 + motion.durationMedium1 / 4)

      expect(at).toBeGreaterThan(60)
      expect(at).toBeLessThan(HEAD)
    })

    it('leaves a bar at either end, and a screen past it, alone', async () => {
      await show()

      for (const offset of [0, HEAD, 900]) {
        await drag(offset)
        await run(1000)
      }

      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('gives way to a new touch at once', async () => {
      await show()
      await drag(60)
      await run(100)
      const taken = at

      await fireEvent(scroller(), 'scrollBeginDrag', eventAt(at))
      scrollTo.mockClear()
      await run(1000)

      expect(taken).toBeGreaterThan(60)
      expect(scrollTo).not.toHaveBeenCalled()
    })

    it('waits for a fling to end, which passes through without a stop', async () => {
      await show()

      await drag(10)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      for (const offset of [30, 60, 200]) {
        await scroll(offset)
        await run(100)
      }
      await fireEvent(scroller(), 'momentumScrollEnd', eventAt(at))
      await run(1000)

      expect(scrollTo).not.toHaveBeenCalled()
      expect(at).toBe(200)
    })

    it('settles where a fling dies inside the head', async () => {
      await show()

      await drag(10)
      await fireEvent(scroller(), 'momentumScrollBegin', eventAt(at))
      await scroll(60)
      await run(1000)
      expect(scrollTo).not.toHaveBeenCalled()

      await fireEvent(scroller(), 'momentumScrollEnd', eventAt(at))
      await run(1000)

      expect(at).toBeCloseTo(HEAD)
    })

    it('rests where it is under reduced motion, and still follows the scroll', async () => {
      mockReducedMotion = true
      await show()

      await drag(30)
      await run(1000)

      expect(collapsed()).toBe(30)
      expect(scrollTo).not.toHaveBeenCalled()
    })
  })

  describe('the room at the end', () => {
    it.each([
      ['fits under the expanded bar', VIEWPORT - HEAD, 0],
      ['overflows it by a little', VIEWPORT - HEAD + 10, HEAD - 10],
      ['overflows it by the head', VIEWPORT, 0],
      ['is long', LONG, 0],
    ])('of content that %s', async (_name, height, room) => {
      await show({}, height)

      expect(paddingOf('paddingBottom')).toBe(room)
    })

    it('stays put once it is drawn into the content', async () => {
      await show({}, VIEWPORT - HEAD + 10)

      await fireEvent(
        scroller(),
        'contentSizeChange',
        400,
        VIEWPORT + 10 + (HEAD - 10),
      )

      expect(paddingOf('paddingBottom')).toBe(HEAD - 10)
    })

    it('comes from the scroll for a view whose layout is not handed over', async () => {
      content = VIEWPORT + 10
      await render(<Screen />)

      await scroll(5)

      expect(paddingOf('paddingBottom')).toBe(HEAD - 10)
    })
  })

  it('keeps the content where it is as a collapsed head grows', async () => {
    await show()
    await scroll(400)

    await fireEvent(hidden('app-bar-head'), 'layout', {
      nativeEvent: { layout: { height: HEAD + LINE, width: 400, x: 0, y: 56 } },
    })
    await run()

    expect(paddingOf('paddingTop')).toBe(HEAD + LINE)
    expect(at).toBe(400 + LINE)
  })
})
