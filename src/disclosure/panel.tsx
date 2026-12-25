import type { ComponentRef, ReactNode, Ref } from 'react'
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { useCallback, useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { useReducedMotion, useReduceMotion, whenFinished } from '../motion'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'

// What opens in place, a Disclosure's panel or a Timeline's earlier part: a
// clip whose height moves on Reanimated, from nothing to the height its
// content reports through `onLayout`, over the medium2 duration on the
// emphasised curve, web's. Whenever the clip holds a height of its own, the
// content lies across the clip's width out of its flow: Yoga lays a child of
// a clip that hides its overflow out no taller than the clip, so content in
// the flow of a clip that is opening from nothing measures nothing but its
// padding on Android, and the panel opens to that. React Native Web lays it
// out at its own height either way. Under reduced motion it opens and closes
// at once.
//
// It closes the same way it opens, which web does not: there the collapsed
// panel takes React Aria's `hidden="until-found"`, which stops its content
// being laid out at once and leaves nothing to shrink, and native has no
// counterpart to it. Once closed, its content is laid out no longer, so
// nothing in it is reached by a press, a key or a screen reader, and it is
// hidden from a screen reader while it closes.

const styles = StyleSheet.create({
  // What the panel's height moves inside.
  clip: {
    overflow: 'hidden',
  },
  // A closed panel's content, which takes no part in layout, presses, keys
  // or a screen reader once its close has run.
  closed: {
    display: 'none',
  },
  // The content while the clip holds a height: across the clip's width and
  // out of its flow, so it lays out at its own height whatever the clip's is,
  // which is what `onLayout` measures.
  measured: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
})

type OpeningPanelProps = {
  /** What the panel shows while it is open. */
  readonly children?: ReactNode
  /** The content's own style, inside the clip: its padding, say. */
  readonly contentStyle?: StyleProp<ViewStyle>
  /** Whether the panel is open, or opening. */
  readonly isExpanded: boolean
  /** The clip's name on iOS and Android, where it takes one. */
  readonly label?: string
  /** The view that names the clip, on the web. */
  readonly labelledBy?: string
  readonly ref?: Ref<ComponentRef<typeof Animated.View>>
  /** The clip's role, when it has one. */
  readonly role?: 'group' | 'region'
  /** The clip's own style. */
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

/**
 * A panel that opens to its content's own height and closes again, at once
 * under reduced motion. Not a component of the library's own and not
 * exported: Disclosure's panel and Timeline's earlier part draw it.
 */
function OpeningPanel({
  children,
  contentStyle,
  isExpanded,
  label,
  labelledBy,
  ref,
  role,
  style,
  testID,
}: OpeningPanelProps) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  // Whether the content is laid out: from the moment the panel opens until
  // its close has run.
  const [shown, setShown] = useState(isExpanded)
  const openness = useSharedValue(isExpanded ? 1 : 0)
  // The content's own height, once it has reported one while laid out. A
  // closed panel's content reports nothing worth keeping, and the handler is
  // there from the start all the same: React Native Web watches a view's size
  // only if it had a handler when it mounted.
  const height = useSharedValue(-1)
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      if (shown) {
        height.set(event.nativeEvent.layout.height)
      }
    },
    [height, shown],
  )

  // Laid out the moment it opens, and at once no longer when it closes with
  // no motion to run.
  if (isExpanded && !shown) {
    setShown(true)
  } else if (!isExpanded && shown && reduceMotion) {
    setShown(false)
  }

  useEffect(() => {
    const target = isExpanded ? 1 : 0

    if (reduceMotion) {
      openness.set(target)
      return undefined
    }

    const timing = {
      duration: motion.durationMedium2,
      easing: Easing.bezier(...motion.easingEmphasized),
      reduceMotion: motionMode,
    }

    if (isExpanded) {
      openness.set(withTiming(target, timing))
      return undefined
    }

    // The content leaves the layout once the close has been drawn.
    const closed = whenFinished(1, () => {
      setShown(false)
    })
    openness.set(withTiming(target, timing, closed.onFinish))

    return closed.cancel
  }, [isExpanded, motion, motionMode, openness, reduceMotion])

  // Open before the content has reported a height, the panel takes the
  // content's own, so a panel that starts open draws it on the first frame;
  // otherwise it is the share of that height the motion has reached.
  const clip = useAnimatedStyle(() => {
    'worklet'
    const measured = height.get()
    const progress = openness.get()

    if (measured < 0) {
      return progress === 1 ? {} : { height: 0 }
    }

    return { height: measured * progress }
  })
  // The content stays in the clip's flow only while the clip takes the
  // content's own height, which is when it holds none to bound it by.
  const flow = useAnimatedStyle(() => {
    'worklet'
    return height.get() < 0 && openness.get() === 1 ? {} : styles.measured
  })

  return (
    <Animated.View
      aria-hidden={!isExpanded}
      aria-label={label}
      aria-labelledby={labelledBy}
      ref={ref}
      role={role}
      style={composeStyles<AnimatedStyle<ViewStyle>>(styles.clip, clip, style)}
      testID={testID}
    >
      <Animated.View
        onLayout={measure}
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          contentStyle,
          flow,
          shown ? undefined : styles.closed,
        )}
      >
        {children}
      </Animated.View>
    </Animated.View>
  )
}

export { OpeningPanel }
export type { OpeningPanelProps }
