import type {
  AccessibilityActionEvent,
  AccessibilityActionInfo,
  DimensionValue,
  KeyDownEvent,
  LayoutChangeEvent,
} from 'react-native'
import type { SharedValue } from 'react-native-reanimated'
import type { SliderState } from 'react-stately/useSliderState'

import { useLayoutEffect, useMemo, useState } from 'react'
import { I18nManager, StyleSheet } from 'react-native'
import { Gesture } from 'react-native-gesture-handler'
import { useAnimatedStyle, useSharedValue } from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'

import { useLatest } from '../gesture/latest'

// What a slider and a colour slider share: the press and the drag along the
// track, the frame a screen reader adjusts a handle in and the steps it asks
// for. Both keep React Stately's slider state, a colour slider's being one
// over a channel, so each reads and moves its value the same way.

// How far a press moves along the track before it is a drag rather than a
// tap, and across it before it is someone scrolling past: Gesture Handler's
// own default distance for a pan.
const SLOP = 10
const SLOP_RANGE: [number, number] = [-SLOP, SLOP]

// The width a screen reader frames a handle in, the page's 48dp target,
// centred on the handle. Presses reach the track rather than this frame, so
// it decides nothing but what a screen reader outlines.
const TARGET = 48

// What a screen reader can ask of a handle: a step up, or a step down.
const ADJUSTABLE: readonly AccessibilityActionInfo[] = [
  { name: 'increment' },
  { name: 'decrement' },
]

const seats = StyleSheet.create({
  // What carries a handle along the track: a view the track's own length,
  // over the whole strip, which `useSeatStyle` translates by a percentage of
  // that length. It takes no touch of its own.
  carrier: {
    bottom: 0,
    end: 0,
    pointerEvents: 'box-none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // A zero-sized view at the strip's start edge, which `useDirection` reads
  // the layout's direction from.
  marker: {
    height: 0,
    position: 'absolute',
    start: 0,
    top: 0,
    width: 0,
  },
  // Where a handle sits in its carrier: a frame the target's width, centred
  // on the carrier's start, or its bottom standing up, across the whole
  // strip, with the handle centred in it.
  seat: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    marginStart: -TARGET / 2,
    position: 'absolute',
    start: 0,
    top: 0,
    width: TARGET,
  },
  seatVertical: {
    alignItems: 'center',
    bottom: 0,
    end: 0,
    height: TARGET,
    justifyContent: 'center',
    marginBottom: -TARGET / 2,
    position: 'absolute',
    start: 0,
  },
})

// What a key asks a handle for under React Native Web, as React Aria's handle
// reads the keys on web: an arrow is a step, up and right raising the value
// and down and left lowering it, with right and left swapped under a
// right-to-left layout, whichever way the slider runs; Page Up and Page Down
// are React Stately's larger step; Home and End are the handle's ends.
type KeyMove =
  | 'decrement'
  | 'end'
  | 'home'
  | 'increment'
  | 'pageDown'
  | 'pageUp'

// Runs the step a screen reader asks a handle for, as a move that starts and
// ends at once, so `onChangeEnd` comes once as it does for a key on web.
function adjustOf(state: SliderState, index: number) {
  return (event: AccessibilityActionEvent) => {
    const { actionName } = event.nativeEvent
    if (actionName !== 'increment' && actionName !== 'decrement') {
      return
    }
    state.setThumbDragging(index, true)
    if (actionName === 'increment') {
      state.incrementThumb(index)
    } else {
      state.decrementThumb(index)
    }
    state.setThumbDragging(index, false)
  }
}

const KEY_MOVES: Readonly<Record<string, KeyMove>> = {
  ArrowDown: 'decrement',
  ArrowLeft: 'decrement',
  ArrowRight: 'increment',
  ArrowUp: 'increment',
  End: 'end',
  Home: 'home',
  PageDown: 'pageDown',
  PageUp: 'pageUp',
}

// What the UI thread reads to place a press: the slider's ends, its step and
// every handle's value, as of the latest render.
type Shape = {
  readonly max: number
  readonly min: number
  readonly step: number
  readonly values: readonly number[]
}

// The handle nearest a press at `value`, as React Aria picks it on web: the
// first handle past it or the last before it, whichever is closer, and the
// one past it when the two are as close.
function closestThumb(values: readonly number[], value: number) {
  'worklet'
  const split = values.findIndex((each) => value - each < 0)
  if (split === 0) {
    return 0
  }
  if (split === -1) {
    return values.length - 1
  }
  const lastBefore = values[split - 1] ?? value
  const firstPast = values[split] ?? value
  return Math.abs(lastBefore - value) < Math.abs(firstPast - value)
    ? split - 1
    : split
}

// Where each handle is drawn, as a fraction of the way along the track.
function fractionsOf(state: SliderState): number[] {
  return state.values.map((_, index) => state.getThumbPercent(index))
}

// The move a key asks for, with right and left swapped under a right-to-left
// layout, or undefined for a key a handle takes no move from.
function keyMoveOf(key: string, rtl: boolean): KeyMove | undefined {
  if (rtl && key === 'ArrowLeft') {
    return 'increment'
  }
  if (rtl && key === 'ArrowRight') {
    return 'decrement'
  }
  return KEY_MOVES[key]
}

/**
 * The keys a handle takes under React Native Web, where it is focused from
 * the keyboard: the arrows, Page Up and Page Down, Home and End, each run as
 * a move that starts and ends at once, as a screen reader's step is, so
 * `onChangeEnd` comes once a key. A range's handle moves itself alone, within
 * the bounds its neighbours set, which React Stately keeps. A key it moves by
 * is kept from the page, which would otherwise scroll. A disabled slider
 * takes none.
 */
function keysOf(state: SliderState, index: number) {
  return (event: KeyDownEvent) => {
    const move = keyMoveOf(event.nativeEvent.key, I18nManager.isRTL)
    if (move === undefined || state.isDisabled) {
      return
    }
    event.preventDefault()
    state.setThumbDragging(index, true)
    switch (move) {
      case 'decrement': {
        state.decrementThumb(index)
        break
      }
      case 'end': {
        state.setThumbValue(index, state.getThumbMaxValue(index))
        break
      }
      case 'home': {
        state.setThumbValue(index, state.getThumbMinValue(index))
        break
      }
      case 'increment': {
        state.incrementThumb(index)
        break
      }
      case 'pageDown': {
        state.decrementThumb(index, state.pageSize)
        break
      }
      case 'pageUp': {
        state.incrementThumb(index, state.pageSize)
        break
      }
    }
    state.setThumbDragging(index, false)
  }
}

/**
 * The fraction of the track a handle lands on when a press at `fraction`
 * moves it, worked out on the UI thread as React Stately's `setThumbPercent`
 * works it out on the JavaScript one: the value at that place, held between
 * the handle's neighbours, or the slider's ends, and snapped to the step
 * counted from the lower of the two, as its `snapValueToStep` does.
 */
function landingOf(shape: Shape, index: number, fraction: number) {
  'worklet'
  const { max, min, step, values } = shape
  if (max <= min) {
    return 0
  }
  const lower = index > 0 ? (values[index - 1] ?? min) : min
  const upper = index < values.length - 1 ? (values[index + 1] ?? max) : max
  const value = min + Math.min(1, Math.max(0, fraction)) * (max - min)
  let landed = value
  if (step > 0) {
    const remainder = (value - lower) % step
    landed =
      Math.abs(remainder) * 2 >= step
        ? value + Math.sign(remainder) * (step - Math.abs(remainder))
        : value - remainder
  }
  if (landed < lower) {
    landed = lower
  } else if (landed > upper) {
    landed =
      step > 0 ? lower + Math.floor((upper - lower) / step) * step : upper
  }
  return (landed - min) / (max - min)
}

// Keeps the track's length along its axis as it is laid out.
function lengthTo(set: (length: number) => void, vertical: boolean) {
  return ({ nativeEvent }: LayoutChangeEvent) => {
    set(vertical ? nativeEvent.layout.height : nativeEvent.layout.width)
  }
}

function percentOf(fraction: number): DimensionValue {
  return `${fraction * 100}%`
}

function shapeOf(state: SliderState): Shape {
  return {
    max: state.getThumbMaxValue(state.values.length - 1),
    min: state.getThumbMinValue(0),
    step: state.step,
    values: state.values,
  }
}

/**
 * Which way the strip runs, read from where its layout puts a marker with
 * `start: 0`: at its left edge left to right, and at its right edge right
 * to left, whether the app or a view around the slider set the direction.
 * Until the marker is laid out it is the app's direction, which is already
 * right for a slider in the app's own direction, left to right or right to
 * left; a slider mounted inside a view that sets the other direction draws
 * its first frame mirrored, until the marker's layout arrives.
 */
function useDirection() {
  const [rtl, setRtl] = useState(I18nManager.isRTL)
  const onLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    setRtl(nativeEvent.layout.x > 0)
  }
  return { onLayout, rtl }
}

/**
 * Where a handle sits along the track, read from `shown` on the UI thread, so
 * it follows a drag whatever the JavaScript thread is doing: its carrier,
 * which is the track's length, translated by the fraction of that length,
 * toward the end, or up standing up. A translation goes by the screen's
 * left and right rather than the layout's start and end, so it is mirrored
 * right to left. The style holds `transform` alone, a non-layout prop:
 * no frame is a Yoga layout, and with Reanimated's synchronous UI props
 * flags on it is written straight to the view. A percentage is resolved
 * against the carrier's size where the view is drawn, so a track that
 * resizes keeps its handle in place in the same layout pass.
 */
function useSeatStyle(
  shown: SharedValue<readonly number[]>,
  index: number,
  vertical: boolean,
  rtl: boolean,
) {
  return useAnimatedStyle(() => {
    'worklet'
    const share = (shown.get()[index] ?? 0) * 100
    return vertical
      ? { transform: [{ translateY: `${-share}%` }] }
      : { transform: [{ translateX: `${rtl ? -share : share}%` }] }
  })
}

/**
 * The track's pan and tap. Each reads a press's place as a fraction of the
 * track, from the start or, vertical, from the bottom, and moves the handle
 * nearest it there. The pan holds that handle as dragged until it lets go,
 * which is what brings up its indicator and narrows it, and what
 * `onChangeEnd` waits for; the tap moves it and lets it go at once.
 *
 * Both run on the UI thread. Where each handle is drawn is `shown`, a shared
 * value the gesture writes as the finger moves, landing on the step React
 * Stately would, so the handle follows the finger even while the JavaScript
 * thread is busy. Only a move to another value is handed to the JavaScript
 * thread, through `scheduleOnRN`, which sets React Stately's state and so
 * calls `onChange`; holding and letting go of a handle are handed over the
 * same way. Once a render has the state with no handle dragged, its values
 * are written back to `shown`, unless a drag has begun since, so a value set
 * any other way, by a key, a screen reader or a controlled `value`, moves
 * the handle too.
 *
 * The gesture is memoised over what configures it, and its JavaScript side
 * reads the state of the latest render through `useLatest`, so the renders a
 * drag causes do not rebuild it.
 */
function useTrackGesture({
  isDisabled,
  length,
  rtl,
  state,
  testID,
  vertical,
}: {
  readonly isDisabled: boolean
  readonly length: number
  readonly rtl: boolean
  readonly state: SliderState
  readonly testID: string | undefined
  readonly vertical: boolean
}) {
  // Which handle the pan holds, or -1, and the fraction it was last handed
  // to the JavaScript thread at.
  const dragged = useSharedValue(-1)
  const sent = useSharedValue(-1)
  const shape = useSharedValue<Shape>(shapeOf(state))
  const shown = useSharedValue<readonly number[]>(fractionsOf(state))
  const latest = useLatest({ state })
  const settled = !state.values.some((_, index) => state.isThumbDragging(index))
  const nextShape = shapeOf(state)
  const nextShown = fractionsOf(state)

  useLayoutEffect(() => {
    shape.set(nextShape)
    if (settled) {
      scheduleOnUI(() => {
        'worklet'
        if (dragged.get() < 0) {
          shown.set(nextShown)
        }
      })
    }
  })

  const gesture = useMemo(() => {
    // A press's place as a fraction of the way along the track, or null
    // before the track has a length to read it against.
    function fractionAt(x: number, y: number) {
      'worklet'
      if (length <= 0) {
        return null
      }
      const share = (vertical ? y : x) / length
      if (vertical) {
        return 1 - share
      }
      return rtl ? 1 - share : share
    }

    // Draws a handle at the fraction a press lands it on, and says whether
    // that is a place it was not handed to the JavaScript thread at.
    function place(index: number, fraction: number) {
      'worklet'
      const landed = landingOf(shape.get(), index, fraction)
      const next = [...shown.get()]
      next[index] = landed
      shown.set(next)
      const moved = landed !== sent.get()
      sent.set(landed)
      return moved
    }

    // The handle nearest a press, as React Aria picks it on web.
    function nearest(fraction: number) {
      'worklet'
      const { max, min, values } = shape.get()
      const value = min + Math.min(1, Math.max(0, fraction)) * (max - min)
      return closestThumb(values, value)
    }

    function grab(index: number, fraction: number) {
      const { state: now } = latest.get()
      now.setThumbDragging(index, true)
      now.setThumbPercent(index, fraction)
    }

    function move(index: number, fraction: number) {
      latest.get().state.setThumbPercent(index, fraction)
    }

    function release(index: number) {
      latest.get().state.setThumbDragging(index, false)
    }

    function jump(index: number, fraction: number) {
      const { state: now } = latest.get()
      now.setThumbDragging(index, true)
      now.setThumbPercent(index, fraction)
      now.setThumbDragging(index, false)
    }

    // Gesture Handler 3 deprecates these builders for hooks that version 2
    // does not have, and the peer range admits both, so the builders stay
    // while it does.
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see above
    const drag = Gesture.Pan()
    // Taken once it moves along the track, and let go to a scroll view once
    // it moves across it first.
    const oriented = vertical
      ? drag.activeOffsetY(SLOP_RANGE).failOffsetX(SLOP_RANGE)
      : drag.activeOffsetX(SLOP_RANGE).failOffsetY(SLOP_RANGE)
    const pan = oriented
      .enabled(!isDisabled)
      .onStart(({ x, y }) => {
        'worklet'
        const fraction = fractionAt(x, y)
        if (fraction === null) {
          return
        }
        const index = nearest(fraction)
        dragged.set(index)
        sent.set(-1)
        place(index, fraction)
        scheduleOnRN(grab, index, fraction)
      })
      .onUpdate(({ x, y }) => {
        'worklet'
        const index = dragged.get()
        const fraction = fractionAt(x, y)
        if (index >= 0 && fraction !== null && place(index, fraction)) {
          scheduleOnRN(move, index, fraction)
        }
      })
      .onFinalize(() => {
        'worklet'
        const index = dragged.get()
        if (index >= 0) {
          dragged.set(-1)
          scheduleOnRN(release, index)
        }
      })
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- as above
    const tap = Gesture.Tap()
      .maxDistance(SLOP)
      .enabled(!isDisabled)
      .onEnd(({ x, y }, success) => {
        'worklet'
        const fraction = fractionAt(x, y)
        if (!success || fraction === null) {
          return
        }
        const index = nearest(fraction)
        sent.set(-1)
        place(index, fraction)
        scheduleOnRN(jump, index, fraction)
      })

    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- as above
    return Gesture.Race(
      testID === undefined ? pan : pan.withTestId(`${testID}-pan`),
      testID === undefined ? tap : tap.withTestId(`${testID}-tap`),
    )
  }, [
    dragged,
    isDisabled,
    latest,
    length,
    rtl,
    sent,
    shape,
    shown,
    testID,
    vertical,
  ])

  return { gesture, shown }
}

export {
  ADJUSTABLE,
  adjustOf,
  closestThumb,
  keysOf,
  lengthTo,
  percentOf,
  seats,
  SLOP_RANGE,
  useDirection,
  useSeatStyle,
  useTrackGesture,
}
