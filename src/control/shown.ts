import type { SharedValue } from 'react-native-reanimated'

import { useEffect, useState } from 'react'
import { Easing, useSharedValue, withTiming } from 'react-native-reanimated'

import { useReducedMotion, useReduceMotion } from '../motion'
import { useTheme } from '../theme/scope'

// How far a selection's mark is shown, for the marks that fade as their
// control changes state: Checkbox's tick and bar, and Chip's check. Internal:
// nothing here is exported from the package.

type Shown = {
  /**
   * Whether to render the mark: from the first time it is shown, and from
   * then on, so one leaving is still there to fade, and a control never
   * selected holds no glyph it does not draw.
   */
  readonly drawn: boolean
  /** 0 while the mark is hidden, and 1 while it is shown. */
  readonly progress: SharedValue<number>
}

/**
 * A mark's way in and out, over `durationShort2` on the standard curve, the
 * ones its control's fill eases on, or at once under reduced motion. A mark
 * shown as its control mounts is there from the first frame.
 */
function useShown(shown: boolean): Shown {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const progress = useSharedValue(shown ? 1 : 0)
  const [drawn, setDrawn] = useState(shown)

  if (shown && !drawn) {
    setDrawn(true)
  }

  useEffect(() => {
    const target = shown ? 1 : 0

    progress.set(
      reduceMotion
        ? target
        : withTiming(target, {
            duration: motion.durationShort2,
            easing: Easing.bezier(...motion.easingStandard),
            reduceMotion: motionMode,
          }),
    )
  }, [motion, motionMode, progress, reduceMotion, shown])

  return { drawn, progress }
}

export { useShown }
export type { Shown }
