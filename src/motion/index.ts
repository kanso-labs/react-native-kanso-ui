import { useSyncExternalStore } from 'react'
import { AccessibilityInfo } from 'react-native'
import {
  ReduceMotion,
  useReducedMotion as useReducedMotionAtLaunch,
} from 'react-native-reanimated'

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

export { useReducedMotion, useReduceMotion }
