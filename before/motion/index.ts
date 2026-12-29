import type { AnimationCallback } from 'react-native-reanimated'

import { useSyncExternalStore } from 'react'
import { AccessibilityInfo } from 'react-native'
import {
  ReduceMotion,
  useReducedMotion as useReducedMotionAtLaunch,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

// Whether the platform asks for reduced motion, as it is now. Reanimated reads
// the setting once, as the app starts: its `useReducedMotion()` returns that
// reading for good, and `ReduceMotion.System`, the default every `withTiming`
// and `withRepeat` takes, keeps it too. So turning on "Remove animations" on
// Android, or Reduce Motion on iOS, left every animation at full motion until
// a restart. React Native reports each change after that as
// `reduceMotionChanged`, and React Native Web as a change of the
// `prefers-reduced-motion` query, so the library listens from the moment this
// module loads, and no change is missed while no component is on the screen.
// Reanimated's reading answers until the first change, since it is made
// synchronously as the app starts, where `isReduceMotionEnabled()` answers a
// frame late. Internal: nothing here is exported from the package.

/** The setting since it last changed, or `undefined` while it never has. */
let changed: boolean | undefined
const listeners = new Set<() => void>()

function follow(reduced: boolean) {
  if (changed === reduced) {
    return
  }
  changed = reduced
  for (const listener of listeners) {
    listener()
  }
}

AccessibilityInfo.addEventListener('reduceMotionChanged', follow)

// Listening alone calls nothing native. Android creates React Native's
// accessibility module, which is what watches the setting and sends
// `reduceMotionChanged`, only when JavaScript first calls one of its methods,
// and it takes the setting as it is then as its starting point, so a change
// made before it exists is never sent. A screen holding only, say, a Skeleton
// would call none, so the module asks once here, which creates it, on iOS as
// well. The answer is not used: it differs from Reanimated's launch reading
// only for a change made in the frames between launch and this call, and
// taking it would also overrule every test that sets the launch reading
// through Reanimated's `useReducedMotion`, since React Native's test mock
// always answers that reduced motion is off.
AccessibilityInfo.isReduceMotionEnabled().catch(() => undefined)

function read() {
  return changed
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * Whether the platform asks for reduced motion, following the setting as it
 * changes while the app runs.
 */
function useReducedMotion(): boolean {
  const atLaunch = useReducedMotionAtLaunch()
  return useSyncExternalStore(subscribe, read, read) ?? atLaunch
}

/**
 * The `reduceMotion` to hand an animation: Reanimated's own `System` while
 * the setting is the one it read at launch, which also leaves an app's
 * `ReducedMotionConfig` in charge, and `Always` or `Never` once the setting
 * has changed, which Reanimated would not see. Once the platform setting has
 * changed, it wins over an app's `ReducedMotionConfig`.
 */
function useReduceMotion(): ReduceMotion {
  const now = useSyncExternalStore(subscribe, read, read)
  if (now === undefined) {
    return ReduceMotion.System
  }
  return now ? ReduceMotion.Always : ReduceMotion.Never
}

/**
 * Runs `then` once each of `count` animations has run to its end, for a
 * surface that leaves the tree, or settles, when its exit has been drawn.
 * Hand `onFinish` to each animation as its callback, and call `cancel` from
 * the effect's cleanup.
 *
 * The end is the animation's own callback, which Reanimated calls on the UI
 * thread once it has applied the last value, so the surface stays until
 * then however late that thread's frames run, and `scheduleOnRN` hands the
 * call to the JavaScript thread. A timer of the exit's duration would run on
 * the JavaScript thread's clock instead, which knows nothing of the frames
 * drawn, and could take the surface away before its last frames, or hold it
 * after them when the timer fires late. Under reduced motion Reanimated ends
 * the animation on its first frame, and calls the callback then.
 *
 * An animation that is replaced or stopped calls its callback too, with
 * `finished` false, and that counts as its end. A surface that opens again
 * before its exit ends has called `cancel` by then, from the effect's
 * cleanup, so it stays. Anything else that takes the value over mid-exit,
 * such as a drag that settles as the sheet closes, would otherwise hold a
 * closed surface in the tree for good.
 */
function whenFinished(count: number, then: () => void) {
  let left = count
  let live = true
  const finish = () => {
    left -= 1
    if (left === 0 && live) {
      then()
    }
  }
  const onFinish: AnimationCallback = () => {
    'worklet'
    scheduleOnRN(finish)
  }

  return {
    cancel: () => {
      live = false
    },
    onFinish,
  }
}

export { useReducedMotion, useReduceMotion, whenFinished }
