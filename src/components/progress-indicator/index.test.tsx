import type { ComponentRef, ReactElement } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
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
import { createRef } from 'react'
import { I18nManager, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import { ProgressIndicator } from '.'
import { IconStyleContext } from '../../glyphs/icon-style'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next indicator the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// A path drawn as a plain element, so what the indicator hands it reads as
// written, and so does Reanimated's record of an animated path's later frames,
// which it keeps on the side in Jest rather than on the element and which
// react-native-svg's own Path would drop. Reanimated moves a path through
// `setNativeProps`, which has nothing to do here.
jest.mock('react-native-svg', () => {
  const { Component, createElement } =
    jest.requireActual<typeof import('react')>('react')

  class Path extends Component {
    render() {
      return createElement('Path', this.props)
    }

    setNativeProps() {}
  }

  return {
    __esModule: true,
    ...jest.requireActual<object>('react-native-svg'),
    Path,
  }
})

const { theme } = scopeFor('light', {})
const { colors, motion } = theme

// The row a line is laid out in. What the stop and the gap before it take
// from it leaves 300 for the active indicator, the gap after it and the track.
const WIDTH = 308
const ROOM = 300

// A slot's colour, as a button hands its content colour to what it holds.
const SLOT = '#6750a4'
const SLOT_STYLE = { color: SLOT, size: 20 }

// A value with a unit, which the indicator writes as given rather than as a
// share.
const MEGABYTES = { style: 'unit', unit: 'megabyte' } as const

// A full turn, and the flat ring's circle on its 40-unit box.
const TURN = 2 * Math.PI
const CENTRE = 20
const RADIUS = 18
const CIRCUMFERENCE = TURN * RADIUS

// The indeterminate line's bars start this far before the row, as shares of
// it, which is where web's keyframes put them.
const PRIMARY_START = -1.45167
const SECONDARY_START = -0.548889

const OFFSET = { marginTop: 4 }

// A row wider than the wave reaches, where the wavy line whose length is
// unknown draws Material Design's flat bars.
const WIDE = 2100

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// How far round from the top a point is, clockwise, about the flat ring's
// centre or the one given.
function angleOf([x, y]: readonly number[], centre = CENTRE) {
  const angle = Math.atan2(x - centre, centre - y)
  return angle < 0 ? angle + TURN : angle
}

// The ring's paths, the track first when there is one.
function arcs() {
  return pathsIn(indicator())
}

// The indeterminate line's row, the three pieces of its track and its two
// bars.
function bars() {
  const row = child(line().children.at(0))
  return {
    pieces: [0, 1, 2].map((index) => child(row.children.at(index))),
    primary: child(row.children.at(3)),
    row,
    secondary: child(row.children.at(4)),
  }
}

// The buffered line's track, what it fills solid, and its row of dots.
function bufferParts() {
  const { track } = lineParts()
  const dots = child(track.children.at(1))
  return {
    buffered: child(track.children.at(0)),
    row: child(dots.children.at(0)),
    track,
  }
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// Where an arc starts and ends, read off its path.
function endsOf(d: unknown) {
  if (typeof d !== 'string') {
    throw new TypeError('expected a path')
  }
  const numbers = (d.match(/-?\d+(?:\.\d+)?/gu) ?? []).map(Number)
  return [numbers.slice(0, 2), numbers.slice(-2)]
}

function fillOf(element: TestInstance) {
  return styleOf(element).backgroundColor
}

// The frame Reanimated last drew an animated path at, which it records
// beside the path in Jest.
function frameOf(props: Record<string, unknown>) {
  const record: unknown = props.jestAnimatedProps
  if (typeof record === 'object' && record !== null && 'value' in record) {
    const { value } = record
    return typeof value === 'object' ? value : undefined
  }
  return undefined
}

function indicator() {
  return screen.getByRole('progressbar')
}

// Kanso's line: its track, which is the view laid out, and the bar in it.
function kanso() {
  const track = line()
  return { bar: child(track.children.at(0)), track }
}

// Lays the line out at `width`, which is what it draws to.
async function layOut(width = WIDTH) {
  await fireEvent(line(), 'layout', {
    nativeEvent: { layout: { height: 4, width, x: 0, y: 0 } },
  })
  // A style drawn to the new width follows on the next frame.
  await advance(0)
}

// The view a line is measured in: the row the flat line runs along, or the
// taller one a wave runs along.
function line() {
  const [measured] = indicator().queryAll(
    (node) => typeof node.props.onLayout === 'function',
  )
  return child(measured)
}

// The three parts of the determinate line, in order along it.
function lineParts() {
  const row = child(line().children.at(0))
  return {
    active: child(row.children.at(0)),
    stop: child(row.children.at(2)),
    track: child(row.children.at(1)),
  }
}

// What each path in `node` draws now: its own props, with an animated
// path's latest frame over them.
function pathsIn(node: TestInstance) {
  return node
    .queryAll((each) => each.type === 'Path')
    .map((path): Record<string, unknown> =>
      Object.assign({}, path.props, frameOf(path.props)),
    )
}

function pointsOf(d: unknown) {
  if (typeof d !== 'string') {
    throw new TypeError('expected a path')
  }
  const numbers = (d.match(/-?\d+(?:\.\d+)?/gu) ?? []).map(Number)
  const points: number[][] = []
  for (let index = 0; index < numbers.length; index += 2) {
    points.push([numbers[index], numbers[index + 1]])
  }
  return points
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function svgsIn(node: TestInstance) {
  return node.queryAll((each) => each.type.startsWith('RNSVGSvgView'))
}

// A transform's steps, flattened into one object.
function transformOf(style: { transform?: unknown }) {
  const steps: unknown[] = Array.isArray(style.transform) ? style.transform : []
  const merged: Record<string, unknown> = {}
  for (const step of steps) {
    Object.assign(merged, step)
  }
  return merged
}

function withSlot(element: ReactElement) {
  return <IconStyleContext value={SLOT_STYLE}>{element}</IconStyleContext>
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('ProgressIndicator', () => {
  describe('semantics', () => {
    it('is announced as a progress bar named by its label', async () => {
      await render(<ProgressIndicator label="Label" value={40} />)

      expect(screen.getByRole('progressbar', { name: 'Label' })).toBeTruthy()
      expect(screen.getByText('Label')).toBeTruthy()
    })

    it('takes its name from aria-label when nothing shows one', async () => {
      await render(<ProgressIndicator aria-label="Label" value={40} />)

      expect(screen.getByRole('progressbar', { name: 'Label' })).toBeTruthy()
    })

    it('carries its range and its value as a percentage', async () => {
      await render(<ProgressIndicator label="Label" value={40} />)

      expect(indicator().props).toMatchObject({
        'aria-valuemax': 100,
        'aria-valuemin': 0,
        'aria-valuenow': 40,
        'aria-valuetext': '40%',
      })
    })

    it('reads the value as a share of its own range', async () => {
      await render(
        <ProgressIndicator
          label="Label"
          maxValue={20}
          minValue={10}
          value={15}
        />,
      )

      expect(indicator().props).toMatchObject({
        'aria-valuemax': 20,
        'aria-valuemin': 10,
        'aria-valuenow': 15,
        'aria-valuetext': '50%',
      })
    })

    it('clamps a value outside its range', async () => {
      await render(<ProgressIndicator label="Label" value={140} />)

      expect(indicator().props).toMatchObject({
        'aria-valuenow': 100,
        'aria-valuetext': '100%',
      })
    })

    it('writes the value as formatOptions say, in the locale', async () => {
      await render(
        <ProgressIndicator
          formatOptions={MEGABYTES}
          label="Label"
          locale="de-DE"
          maxValue={250}
          showValue
          value={125.5}
        />,
      )
      const written = new Intl.NumberFormat('de-DE', MEGABYTES).format(125.5)

      expect(indicator().props['aria-valuetext']).toBe(written)
      expect(screen.getByText(written)).toBeTruthy()
    })

    it('writes a percentage in the locale', async () => {
      await render(
        <ProgressIndicator label="Label" locale="de-DE" value={40} />,
      )

      expect(indicator().props['aria-valuetext']).toBe(
        new Intl.NumberFormat('de-DE', { style: 'percent' }).format(0.4),
      )
    })

    it('says the value in words given a valueLabel', async () => {
      await render(
        <ProgressIndicator
          label="Label"
          showValue
          value={2}
          valueLabel="Second item"
        />,
      )

      expect(indicator().props['aria-valuetext']).toBe('Second item')
      expect(screen.getByText('Second item')).toBeTruthy()
    })

    it('shows the value beside the label only when asked', async () => {
      await render(<ProgressIndicator label="Label" value={40} />)

      expect(screen.queryByText('40%')).toBeNull()

      await render(<ProgressIndicator label="Label" showValue value={40} />)

      expect(screen.getByText('40%')).toBeTruthy()
    })

    it('lets a long label break inside itself rather than widen the row', async () => {
      await render(<ProgressIndicator label="Label" showValue value={40} />)

      expect(styleOf(screen.getByText('Label'))).toMatchObject({
        flexShrink: 1,
        minWidth: 0,
      })
    })

    it('has no value to announce or show while indeterminate', async () => {
      await render(
        <ProgressIndicator
          isIndeterminate
          label="Label"
          showValue
          value={40}
        />,
      )

      expect(indicator().props['aria-valuenow']).toBeUndefined()
      expect(indicator().props['aria-valuetext']).toBeUndefined()
      expect(screen.queryByText('40%')).toBeNull()
    })

    it('keeps its drawing from screen readers', async () => {
      await render(
        <ProgressIndicator label="Label" value={40} variant="circular" />,
      )
      const [svg] = svgsIn(indicator())

      expect(svg.props).toMatchObject({
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no-hide-descendants',
      })
    })
  })

  describe("as Kanso's line", () => {
    it('fills a 4dp container track with 2dp corners in accent from its start', async () => {
      await render(<ProgressIndicator label="Label" value={40} />)
      await layOut()
      const { bar, track } = kanso()

      expect(styleOf(track)).toMatchObject({
        backgroundColor: colors.container,
        borderRadius: 2,
        height: 4,
        overflow: 'hidden',
      })
      expect(track.children).toHaveLength(1)
      expect(styleOf(bar)).toMatchObject({
        backgroundColor: colors.accent,
        borderRadius: 2,
        left: 0,
      })
      expect(getAnimatedStyle(bar)).toMatchObject({ opacity: 1, width: '40%' })
    })

    it('draws no stop and no gap after the bar', async () => {
      await render(<ProgressIndicator label="Label" value={100} />)
      await layOut()

      expect(kanso().track.children).toHaveLength(1)
      expect(getAnimatedStyle(kanso().bar).width).toBe('100%')
    })

    it('eases to a new value over the medium duration', async () => {
      const { rerender } = await render(
        <ProgressIndicator label="Label" value={40} />,
      )
      await layOut()
      await rerender(<ProgressIndicator label="Label" value={80} />)
      await advance(motion.durationMedium1 / 2)
      const midway = Number.parseFloat(
        String(getAnimatedStyle(kanso().bar).width),
      )

      expect(midway).toBeGreaterThan(40)
      expect(midway).toBeLessThan(80)

      await advance(motion.durationMedium1)

      expect(getAnimatedStyle(kanso().bar).width).toBe('80%')
    })

    it('moves to a new value at once under reduced motion', async () => {
      mockReducedMotion = true
      const { rerender } = await render(
        <ProgressIndicator label="Label" value={40} />,
      )
      await layOut()
      await rerender(<ProgressIndicator label="Label" value={80} />)
      await advance(0)

      expect(getAnimatedStyle(kanso().bar).width).toBe('80%')
    })

    it('takes the colour of its slot under inherit, and a quarter of it for the track', async () => {
      await render(
        withSlot(<ProgressIndicator label="Label" tone="inherit" value={40} />),
      )

      expect(fillOf(kanso().bar)).toBe(SLOT)
      expect(fillOf(kanso().track)).toBe(withOpacity(SLOT, 0.25))
    })

    it('slides a bar 40% of the track across it every 1.4s while indeterminate', async () => {
      await render(<ProgressIndicator isIndeterminate label="Label" />)
      await layOut()
      const start = getAnimatedStyle(kanso().bar)

      expect(start.width).toBe(WIDTH * 0.4)
      expect(transformOf(start).translateX).toBeCloseTo(-WIDTH * 0.4, 5)

      await advance(700)
      const midway = Number(
        transformOf(getAnimatedStyle(kanso().bar)).translateX,
      )

      expect(midway).toBeGreaterThan(-WIDTH * 0.4)
      expect(midway).toBeLessThan(WIDTH)

      // The pass ends a bar and a half past the track's end, and starts again.
      await advance(1400)

      expect(
        Number(transformOf(getAnimatedStyle(kanso().bar)).translateX),
      ).toBeCloseTo(midway, 0)
    })

    it('stands still as the whole track at 66% under reduced motion', async () => {
      mockReducedMotion = true
      await render(<ProgressIndicator isIndeterminate label="Label" />)
      await layOut()
      const still = getAnimatedStyle(kanso().bar)
      await advance(700)

      expect(still).toMatchObject({ opacity: 0.66, width: '100%' })
      expect(transformOf(still).translateX).toBe(0)
      expect(getAnimatedStyle(kanso().bar)).toStrictEqual(still)
    })

    it('stands a wavy line still as Kanso does under reduced motion', async () => {
      mockReducedMotion = true
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut()

      expect(pathsIn(indicator())).toHaveLength(0)
      expect(getAnimatedStyle(kanso().bar)).toMatchObject({
        opacity: 0.66,
        width: '100%',
      })
    })

    it('mirrors the track under a right-to-left layout', async () => {
      await render(<ProgressIndicator isIndeterminate label="Label" />)

      expect(styleOf(kanso().track).transform).toBeUndefined()

      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<ProgressIndicator isIndeterminate label="Label" />)

      expect(styleOf(kanso().track).transform).toEqual([{ scaleX: -1 }])
    })
  })

  describe("as Material Design's line, under the wave", () => {
    it('gives the active indicator its share of what the stop and the gap before it leave', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      await layOut()

      expect(getAnimatedStyle(lineParts().active).width).toBe(ROOM * 0.4)
    })

    // The page's 4dp is a margin after the active indicator and one before
    // the stop, not the row's gap, so it can close beside a part of no width.
    it('keeps the page’s 4 before the stop at every value', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={100} />)
      await layOut()
      const { active, stop } = lineParts()

      expect(styleOf(child(line().children.at(0))).gap).toBeUndefined()
      expect(styleOf(stop)).toMatchObject({ marginStart: 4, width: 4 })
      expect(getAnimatedStyle(active)).toMatchObject({
        marginEnd: 0,
        width: ROOM,
      })
    })

    // An empty line is the whole track from the row's start, with no gap
    // before it for an active indicator that is not there.
    it('starts the track at the start of the row at 0', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={0} />)
      await layOut()

      expect(getAnimatedStyle(lineParts().active)).toMatchObject({
        marginEnd: 0,
        width: 0,
      })
    })

    // Between the ends the gap is never wider than the part either side of
    // it: it grows over the first 4 of the line and closes over the last 4.
    it.each([
      [1.5, 0.5],
      [3, 1],
      [4, 50],
      [3, 99],
      [1.5, 99.5],
    ])('keeps a gap of %f at %f', async (gap, value) => {
      await render(
        <ProgressIndicator label="Label" shape="wavy" value={value} />,
      )
      await layOut()
      const active = getAnimatedStyle(lineParts().active)

      expect(active.marginEnd).toBeCloseTo(gap, 5)
      expect(active.width).toBeCloseTo((ROOM * value) / 100, 5)
    })

    it('eases to a new value over the medium duration', async () => {
      const { rerender } = await render(
        <ProgressIndicator label="Label" shape="wavy" value={40} />,
      )
      await layOut()
      await rerender(
        <ProgressIndicator label="Label" shape="wavy" value={80} />,
      )
      await advance(motion.durationMedium1 / 2)
      const midway = getAnimatedStyle(lineParts().active).width

      expect(midway).toBeGreaterThan(ROOM * 0.4)
      expect(midway).toBeLessThan(ROOM * 0.8)

      await advance(motion.durationMedium1)

      expect(getAnimatedStyle(lineParts().active).width).toBe(ROOM * 0.8)
    })

    it('moves to a new value at once under reduced motion', async () => {
      mockReducedMotion = true
      const { rerender } = await render(
        <ProgressIndicator label="Label" shape="wavy" value={40} />,
      )
      await layOut()
      await rerender(
        <ProgressIndicator label="Label" shape="wavy" value={80} />,
      )
      await advance(0)

      expect(getAnimatedStyle(lineParts().active).width).toBe(ROOM * 0.8)
    })

    it('draws accent over container, with the stop in accent', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      const { active, stop, track } = lineParts()

      expect(fillOf(active)).toBe(colors.accent)
      expect(fillOf(track)).toBe(colors.container)
      expect(fillOf(stop)).toBe(colors.accent)
    })

    it('takes the colour of its slot under inherit, and a quarter of it for the track', async () => {
      await render(
        withSlot(
          <ProgressIndicator
            label="Label"
            shape="wavy"
            tone="inherit"
            value={40}
          />,
        ),
      )
      const { active, stop, track } = lineParts()

      expect(fillOf(active)).toBe(SLOT)
      expect(fillOf(track)).toBe(withOpacity(SLOT, 0.25))
      expect(fillOf(stop)).toBe(SLOT)
    })

    it('takes ink under inherit outside a slot', async () => {
      await render(
        <ProgressIndicator
          label="Label"
          shape="wavy"
          tone="inherit"
          value={40}
        />,
      )

      expect(fillOf(lineParts().active)).toBe(colors.ink)
    })
  })

  describe('buffered', () => {
    it('fills the track solid up to the buffer and dots it beyond', async () => {
      await render(<ProgressIndicator buffer={70} label="Label" value={30} />)
      await layOut()
      const { buffered, row, track } = bufferParts()

      // The buffer's share of what the value leaves: 40 of the 70 left.
      expect(styleOf(buffered).width).toBe(`${(40 / 70) * 100}%`)
      expect(fillOf(buffered)).toBe(colors.container)
      expect(fillOf(track)).toBeUndefined()
      // One more dot than the row has room for, so it stays full as they
      // scroll.
      expect(row.children).toHaveLength(Math.ceil(WIDTH / 10) + 1)
      expect(fillOf(child(row.children.at(0)))).toBe(colors.container)
    })

    it('reads the buffer on the value’s own scale', async () => {
      await render(
        <ProgressIndicator
          buffer={18}
          label="Label"
          maxValue={20}
          minValue={10}
          value={15}
        />,
      )

      expect(styleOf(bufferParts().buffered).width).toBe('60%')
    })

    it('scrolls the dots one pitch toward the start of the line', async () => {
      await render(<ProgressIndicator buffer={70} label="Label" value={30} />)
      await layOut()
      await advance(125)

      expect(
        transformOf(getAnimatedStyle(bufferParts().row)).translateX,
      ).toBeCloseTo(-5, 0)
    })

    it('scrolls them the other way under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<ProgressIndicator buffer={70} label="Label" value={30} />)
      await layOut()
      await advance(125)

      expect(
        transformOf(getAnimatedStyle(bufferParts().row)).translateX,
      ).toBeCloseTo(5, 0)
    })

    it('stops the dots under reduced motion', async () => {
      mockReducedMotion = true
      await render(<ProgressIndicator buffer={70} label="Label" value={30} />)
      await layOut()
      await advance(125)

      expect(
        transformOf(getAnimatedStyle(bufferParts().row)).translateX,
      ).toBeCloseTo(0, 5)
    })

    it('ignores the buffer while indeterminate', async () => {
      await render(
        <ProgressIndicator buffer={70} isIndeterminate label="Label" />,
      )

      // Kanso's sliding bar, and no buffer's dots.
      expect(kanso().track.children).toHaveLength(1)
    })
  })

  describe("indeterminate, as Material Design's bars", () => {
    it('starts its two bars before the row, at Material’s smallest scale', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)
      const { primary, secondary } = bars()

      expect(transformOf(getAnimatedStyle(primary))).toEqual({
        scaleX: 0.08,
        translateX: PRIMARY_START * WIDE,
      })
      expect(transformOf(getAnimatedStyle(secondary))).toEqual({
        scaleX: 0.08,
        translateX: SECONDARY_START * WIDE,
      })
    })

    it('sweeps them across the row and starts again every two seconds', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)
      await advance(1000)
      const midway = transformOf(getAnimatedStyle(bars().primary))

      expect(midway.translateX).toBeGreaterThan(PRIMARY_START * WIDE)
      expect(midway.scaleX).toBeGreaterThan(0.08)

      // A tenth of the way into the next pass the primary bar has not yet
      // begun to move, as Material's keyframes hold it for a fifth.
      await advance(1200)

      expect(transformOf(getAnimatedStyle(bars().primary)).translateX).toBe(
        PRIMARY_START * WIDE,
      )
    })

    it('draws its bars and track in the tone’s colours', async () => {
      await render(
        withSlot(
          <ProgressIndicator
            isIndeterminate
            label="Label"
            shape="wavy"
            tone="inherit"
          />,
        ),
      )
      await layOut(WIDE)
      const { pieces, primary, secondary } = bars()

      expect(fillOf(primary)).toBe(SLOT)
      expect(fillOf(secondary)).toBe(SLOT)
      for (const piece of pieces) {
        expect(fillOf(piece)).toBe(withOpacity(SLOT, 0.25))
      }
    })

    it('scales its bars from their own start', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)

      expect(styleOf(bars().primary).transformOrigin).toBe('left center')
    })

    // The determinate line keeps a 4dp gap between its parts, and the
    // indeterminate one keeps it between each bar and the track, at every
    // moment of a pass.
    it('leaves the track 4dp clear of each bar as they cross the row', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)

      // What is drawn at twenty moments of a pass: the stretch of the row
      // each bar that shows covers, and each piece of the track.
      const frames: { drawn: number[][]; taken: number[][] }[] = []
      await act(() => {
        for (let moment = 0; moment < 20; moment += 1) {
          const { pieces, primary, secondary } = bars()
          const taken = [primary, secondary]
            .map((bar) => {
              const moved = transformOf(getAnimatedStyle(bar))
              const start = Number(moved.translateX)
              const end = start + Number(moved.scaleX) * WIDE
              return [Math.max(0, start), Math.min(WIDE, end)]
            })
            .filter(([from, to]) => to > from)
          const drawn = pieces
            .map((piece) => {
              const { left, width } = getAnimatedStyle(piece)
              return [Number(left), Number(left) + Number(width)]
            })
            .filter(([from, to]) => to > from)
          frames.push({ drawn, taken })
          jest.advanceTimersByTime(100)
        }
      })

      expect(frames.some(({ taken }) => taken.length > 0)).toBe(true)
      for (const { drawn, taken } of frames) {
        // No piece reaches within 4dp of a bar.
        for (const [from, to] of drawn) {
          for (const [start, end] of taken) {
            expect(to <= start - 4 + 0.5 || from >= end + 4 - 0.5).toBe(true)
          }
        }
        // And every point of the row is a piece's or a bar's and its gap.
        for (let x = 0.5; x < WIDE; x += 1) {
          const inPiece = drawn.some(([from, to]) => x >= from && x <= to)
          const nearBar = taken.some(
            ([start, end]) => x >= start - 4 - 0.5 && x <= end + 4 + 0.5,
          )
          expect(inPiece || nearBar).toBe(true)
        }
      }
    })

    it('mirrors the row under a right-to-left layout', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)

      expect(styleOf(bars().row).transform).toBeUndefined()

      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut(WIDE)

      expect(styleOf(bars().row).transform).toEqual([{ scaleX: -1 }])
    })
  })

  describe('wavy, as a line', () => {
    it('stands a 10dp row with the line through its middle', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)

      expect(styleOf(line())).toMatchObject({
        height: 10,
        justifyContent: 'center',
      })
    })

    it('draws a wave over the active indicator, and hides the flat one under it', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      await layOut()
      const [wave] = pathsIn(line())
      const points = pointsOf(wave.d)

      // From half a stroke in to the active indicator's end less half a
      // stroke, so its round caps end where the flat one would.
      expect(points.at(0)).toEqual([2, 5])
      expect(points.at(-1)?.[0]).toBe(2 + ROOM * 0.4 - 4)
      expect(wave).toMatchObject({
        opacity: 1,
        stroke: colors.primary,
        strokeLinecap: 'round',
        strokeWidth: 4,
      })
      expect(getAnimatedStyle(lineParts().active).opacity).toBe(0)
    })

    it.each([10, 95])('lies flat at %d', async (value) => {
      await render(
        <ProgressIndicator label="Label" shape="wavy" value={value} />,
      )
      await layOut()

      expect(pathsIn(line())[0].opacity).toBe(0)
      expect(getAnimatedStyle(lineParts().active).opacity).toBe(1)
    })

    it('crossfades the wave as the value crosses where it stands', async () => {
      const { rerender } = await render(
        <ProgressIndicator label="Label" shape="wavy" value={5} />,
      )
      await layOut()
      await rerender(
        <ProgressIndicator label="Label" shape="wavy" value={50} />,
      )
      await advance(motion.durationMedium1 / 2)
      const opacity = getAnimatedStyle(lineParts().active).opacity

      expect(opacity).toBeGreaterThan(0)
      expect(opacity).toBeLessThan(1)

      await advance(motion.durationMedium1)

      expect(getAnimatedStyle(lineParts().active).opacity).toBe(0)
    })

    it('draws flat under reduced motion', async () => {
      mockReducedMotion = true
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      await layOut()

      expect(svgsIn(indicator())).toHaveLength(0)
      expect(styleOf(line()).height).toBe(10)
      expect(getAnimatedStyle(lineParts().active).opacity).toBe(1)
    })

    it('draws flat once the row is wider than the wave reaches', async () => {
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      await layOut(2049)

      expect(svgsIn(indicator())).toHaveLength(0)
    })

    it('mirrors the wave under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(<ProgressIndicator label="Label" shape="wavy" value={40} />)
      await layOut()

      expect(styleOf(svgsIn(indicator())[0]).transform).toEqual([
        { scaleX: -1 },
      ])
    })

    it('draws its indeterminate bars as stretches of a shorter wave', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" shape="wavy" />,
      )
      await layOut()
      const row = child(line().children.at(0))
      const drawn: number[][] = []
      await act(() => {
        for (let time = 0; time < 2000; time += 250) {
          jest.advanceTimersByTime(250)
          for (const { d } of pathsIn(line())) {
            drawn.push(...(d === '' ? [] : pointsOf(d)))
          }
        }
      })

      // The track alone, with no flat bars over it.
      expect(row.children).toHaveLength(1)
      expect(pathsIn(line())).toHaveLength(2)
      expect(drawn.length).toBeGreaterThan(0)
      // Every point on a 20dp wave rising from half a stroke in, and never
      // outside the row.
      for (const [x, y] of drawn) {
        expect(x).toBeGreaterThanOrEqual(2)
        expect(x).toBeLessThanOrEqual(2 + WIDTH)
        expect(y).toBeCloseTo(5 - 3 * Math.sin((TURN * (x - 2)) / 20), 2)
      }
    })
  })

  describe('as a ring', () => {
    it('is 40 across, or the diameter given', async () => {
      await render(
        <ProgressIndicator label="Label" value={40} variant="circular" />,
      )

      expect(svgsIn(indicator())[0].props).toMatchObject({
        bbHeight: 40,
        bbWidth: 40,
        vbHeight: 40,
        vbWidth: 40,
      })

      await render(
        <ProgressIndicator
          diameter="20px"
          label="Label"
          value={40}
          variant="circular"
        />,
      )

      expect(svgsIn(indicator())[0].props).toMatchObject({
        bbHeight: 20,
        bbWidth: 20,
        vbWidth: 40,
      })
    })

    it('runs its active arc clockwise from the top for its share of the way', async () => {
      await render(
        <ProgressIndicator label="Label" value={25} variant="circular" />,
      )
      const [, active] = arcs()
      const [start, end] = endsOf(active.d)

      expect(start).toEqual([20, 2])
      expect(end).toEqual([38, 20])
      expect(active).toMatchObject({
        stroke: colors.accent,
        strokeLinecap: 'round',
        strokeWidth: 4,
      })
    })

    // Both arcs end in round caps, half the 4 stroke past each end, so the
    // ends stand 8 apart to leave the page's 4 between what is drawn.
    it('leaves the page’s gap between the caps either side of the track', async () => {
      await render(
        <ProgressIndicator label="Label" value={25} variant="circular" />,
      )
      const [track] = arcs()
      const [start, end] = endsOf(track.d)

      expect(angleOf(start)).toBeCloseTo((CIRCUMFERENCE / 4 + 8) / RADIUS, 2)
      expect(angleOf(end)).toBeCloseTo(TURN - 8 / RADIUS, 2)
      expect(track).toMatchObject({
        stroke: colors.container,
        strokeLinecap: 'round',
      })
    })

    // Empty, the ring is the whole track from the top, with no dot of an
    // active arc and no gap for one, as web's ring draws it.
    it.each(['flat', 'wavy'] as const)(
      'draws an empty %s ring as the whole track',
      async (shape) => {
        await render(
          <ProgressIndicator
            label="Label"
            shape={shape}
            value={0}
            variant="circular"
          />,
        )
        const [track, ...active] = arcs()
        const [start, end] = endsOf(track.d)
        const centre = CENTRE

        expect(angleOf(start, centre)).toBeCloseTo(0, 2)
        expect(angleOf(end, centre)).toBeCloseTo(TURN, 2)
        for (const arc of active) {
          expect(arc.d).toBe('')
        }
      },
    )

    // Near 0 the gap is no longer than the active arc, so the ring grows out
    // of the whole track rather than out of a dot between its ends.
    it('shrinks the gap with the active arc near 0', async () => {
      await render(
        <ProgressIndicator label="Label" value={2} variant="circular" />,
      )
      const [track] = arcs()
      const [start, end] = endsOf(track.d)
      const length = CIRCUMFERENCE * 0.02

      expect(angleOf(start)).toBeCloseTo((length * 2) / RADIUS, 2)
      expect(angleOf(end)).toBeCloseTo(TURN - length / RADIUS, 2)
    })

    // Full, the track has nothing to draw, and draws no dot at the top.
    it('draws a full ring as the active arc alone', async () => {
      await render(
        <ProgressIndicator label="Label" value={100} variant="circular" />,
      )
      const [track, active] = arcs()

      expect(track.d).toBe('')
      expect(angleOf(endsOf(active.d)[1])).toBeCloseTo(TURN, 2)
    })

    it('eases to a new value over the long duration', async () => {
      const { rerender } = await render(
        <ProgressIndicator label="Label" value={25} variant="circular" />,
      )
      await rerender(
        <ProgressIndicator label="Label" value={50} variant="circular" />,
      )
      await advance(motion.durationLong2 / 2)
      const midway = angleOf(endsOf(arcs()[1].d)[1])

      expect(midway).toBeGreaterThan(TURN / 4)
      expect(midway).toBeLessThan(TURN / 2)

      await advance(motion.durationLong2)

      expect(endsOf(arcs()[1].d)[1]).toEqual([20, 38])
    })

    it('moves to a new value at once under reduced motion', async () => {
      mockReducedMotion = true
      const { rerender } = await render(
        <ProgressIndicator label="Label" value={25} variant="circular" />,
      )
      await rerender(
        <ProgressIndicator label="Label" value={50} variant="circular" />,
      )
      await advance(0)

      expect(endsOf(arcs()[1].d)[1]).toEqual([20, 38])
    })

    it('draws one arc over a full ring of track while indeterminate, from three o’clock', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" variant="circular" />,
      )
      const paths = arcs()
      const [start, end] = endsOf(paths[0].d)
      const rings = indicator().queryAll((node) => node.type === 'RNSVGCircle')

      expect(paths).toHaveLength(1)
      expect(rings).toHaveLength(1)
      expect(rings[0].props).toMatchObject({ r: RADIUS })
      expect(rings[0].props.stroke).toBeDefined()
      expect(start).toEqual([38, 20])
      // Material's shortest arc.
      expect(angleOf(end) - angleOf(start)).toBeCloseTo(TURN * 0.08, 2)
    })

    it('grows its arc as it turns', async () => {
      await render(
        <ProgressIndicator isIndeterminate label="Label" variant="circular" />,
      )
      await advance(333)
      const [start, end] = endsOf(arcs()[0].d)
      const sweep = angleOf(end) - angleOf(start)

      expect(angleOf(start)).not.toBeCloseTo(TURN / 4, 1)
      expect(sweep < 0 ? sweep + TURN : sweep).toBeGreaterThan(TURN * 0.08)
    })

    it('turns a quarter arc once every 2.4s under reduced motion', async () => {
      mockReducedMotion = true
      await render(
        <ProgressIndicator isIndeterminate label="Label" variant="circular" />,
      )
      const sweepOf = () => {
        const [start, end] = endsOf(arcs()[0].d)
        const sweep = angleOf(end) - angleOf(start)
        return {
          start: angleOf(start),
          sweep: sweep < 0 ? sweep + TURN : sweep,
        }
      }
      const first = sweepOf()
      await advance(600)
      const quarterOn = sweepOf()

      expect(first.sweep).toBeCloseTo(TURN / 4, 2)
      expect(quarterOn.sweep).toBeCloseTo(TURN / 4, 2)
      // A quarter of 2.4s turns it a quarter of the way round.
      const turned = quarterOn.start - first.start
      expect(turned < 0 ? turned + TURN : turned).toBeCloseTo(TURN / 4, 1)
    })

    it('stands its arc and track in the tone’s colours', async () => {
      await render(
        withSlot(
          <ProgressIndicator
            label="Label"
            tone="inherit"
            value={25}
            variant="circular"
          />,
        ),
      )
      const [track, active] = arcs()

      expect(active.stroke).toBe(SLOT)
      expect(track.stroke).toBe(withOpacity(SLOT, 0.25))
    })

    it('stays its own size rather than the room it is given', async () => {
      await render(
        <ProgressIndicator label="Label" value={25} variant="circular" />,
      )

      expect(styleOf(indicator()).alignItems).toBe('flex-start')
    })
  })

  describe('wavy, as a ring', () => {
    it("is 40 across, as Kanso's range stops there, with a wave over the active arc", async () => {
      await render(
        <ProgressIndicator
          label="Label"
          shape="wavy"
          value={40}
          variant="circular"
        />,
      )
      const [, flat, wave] = arcs()
      const reaches = pointsOf(wave.d).map(([x, y]) =>
        Math.hypot(x - CENTRE, y - CENTRE),
      )

      expect(svgsIn(indicator())[0].props).toMatchObject({
        bbWidth: 40,
        vbWidth: 40,
      })
      expect(flat.opacity).toBe(0)
      expect(wave.opacity).toBe(1)
      // Material's 48dp wave scaled by 40/48: the circle 16.7 out, and the
      // wave 1.3 either side of it.
      expect(Math.max(...reaches)).toBeCloseTo(18, 1)
      expect(Math.min(...reaches)).toBeCloseTo(15.4, 1)
    })

    it('lies flat near either end of the way', async () => {
      await render(
        <ProgressIndicator
          label="Label"
          shape="wavy"
          value={5}
          variant="circular"
        />,
      )
      const [, flat, wave] = arcs()

      expect(flat.opacity).toBe(1)
      expect(wave.opacity).toBe(0)
    })

    it('draws flat under reduced motion', async () => {
      mockReducedMotion = true
      await render(
        <ProgressIndicator
          label="Label"
          shape="wavy"
          value={40}
          variant="circular"
        />,
      )
      const paths = arcs()

      expect(paths).toHaveLength(2)
      expect(paths[1].opacity).toBe(1)
    })

    it('runs its wave round while indeterminate, over no flat arc', async () => {
      await render(
        <ProgressIndicator
          isIndeterminate
          label="Label"
          shape="wavy"
          variant="circular"
        />,
      )
      const [flat, wave] = arcs()

      expect(flat.opacity).toBe(0)
      expect(wave.opacity).toBe(1)
    })
  })

  it('draws tone="primary" as the accent, with a warning in development', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined)
    await render(<ProgressIndicator label="Label" tone="primary" value={40} />)
    await layOut()

    expect(fillOf(kanso().bar)).toBe(colors.accent)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(
        `ProgressIndicator's tone="primary" is deprecated`,
      ),
    )

    warn.mockClear()
    await render(<ProgressIndicator label="Label" value={40} />)

    expect(warn).not.toHaveBeenCalled()
  })

  it('puts the style, ref and testID on the indicator as a whole', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <ProgressIndicator
        label="Label"
        ref={ref}
        style={OFFSET}
        testID="indicator"
        value={40}
      />,
    )

    expect(screen.getByTestId('indicator')).toBe(indicator())
    expect(styleOf(indicator())).toMatchObject(OFFSET)
    expect(typeof ref.current?.measure).toBe('function')
  })
})
