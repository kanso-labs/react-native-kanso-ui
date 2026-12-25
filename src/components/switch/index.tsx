import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, ViewProps, ViewStyle } from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'
import type { ToggleState } from 'react-stately/useToggleState'

import { useId, useLayoutEffect, useMemo, useState } from 'react'
import {
  I18nManager,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import { useToggleState } from 'react-stately/useToggleState'

import type { IconStep } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import {
  ControlLabel,
  ControlMessage,
  describedBy,
  LAYER_SIZE,
  messageOf,
  useControlLine,
} from '../../control'
import { controlStylesOf } from '../../control/styles'
import { useLatest } from '../../gesture/latest'
import { CheckGlyph } from '../../glyphs'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { hitSlop, usePressFeedback } from '../../press'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// Kanso's Switch page (`k-switch`), as kanso-ui's Switch draws it: a 52 by
// 32dp pill track with a 2dp edge. Off, the track is `surface-sunken` inside
// an `outline` edge, with a 16dp `outline` handle at its start. On, the track
// fills with `ink`, edge and all, and the handle grows to 22dp of `on-ink` at
// its end. The state shows in shape, the handle's size and place, and in
// fill, an empty or a full track, not in hue, so it reads in greyscale and is
// ink in every product; there is no green and no "On" text. Disabled, the
// track empties, and its edge and the handle drop to `ink` at Kanso's 38%,
// the handle keeping its size and place.
//
// Material Design's expressive forms stay, as the owner asks, in Kanso's
// colours: the pressed handle grows to 28dp and follows a drag, and the
// handle holds the check while on when `icon` asks for it, in `ink`. The
// handle slides and grows over Kanso's 300ms, `durationMedium2`, on its
// spring, `easingSpringFast`, and the colours ease over 150ms,
// `durationShort2`, on the standard curve; reduced motion takes both at once.
//
// The handle sits in Material Design's 40dp state layer, which Kanso's states
// guide keeps: `ink` at Kanso's 8% under a hovering pointer, 10% for a
// keyboard's focus and 12% while pressed, drawn once through src/press's
// `kanso`. The focus ring is Kanso's, 2dp of `focus-ring` 2dp outside the
// track, following its pill. **While any of the three is drawn, or a drag is
// under way, the handle of a switch that is off turns `ink-muted`**, as
// Material Design's off handle darkens in the same states: the layer darkens
// the track around it, and the `outline` handle against that ground fell
// under 3:1 in light, where `ink-muted` holds above 4.5.
//
// Kanso gives a switch no error state, so an invalid switch, one with an
// `error`, takes Kanso's error colour, `critical`, on its edge, and on the
// handle while it is off; on, the track keeps its ink fill and the handle its
// `on-ink`, so the switch still reads as on inside a critical edge. The state
// layer is `critical` either way, and a disabled switch keeps its disabled
// colours.
//
// The handle follows a drag, as the page's pressed switch does: the switch
// flips when it is let go past the middle of the track and springs back when
// it is not. The drag is Gesture Handler's, over the whole track rather than
// only the handle, as a drag on iOS's own switch is. A press that moves less
// than half the travel is still a tap, which the row's `Pressable` takes and
// which flips the switch on its own. Once a drag takes over, Gesture Handler
// ends that press without a tap on iOS and Android, so letting go settles the
// switch once, from where the handle is. React Native Web has nothing to end
// the press with, and the click a pointer's release sends would flip it a
// second time, so there the switch ignores the tap a drag took over.
//
// Under a right-to-left layout the handle starts from the right, and a drag
// toward the left turns the switch on.
//
// Gesture Handler recognises a drag only under its root view, so the switch
// carries one of its own, as its guide asks of a library. An app that wraps
// itself in one already makes this one a plain view. It is the switch's own
// outer view, around the row's `Pressable` rather than inside it: once a press
// is under way, Android hands the `Pressable`'s native view every move made
// over what it holds, so a root inside it never saw the drag, and letting go
// flipped the switch as a tap, whichever way the drag went. Above the
// `Pressable`, the root sees the moves first.
//
// The row, the label and the line under it are src/control's, which Checkbox
// and Radio draw through as well: the label in Kanso's `t-body`, in `ink`,
// the same whichever way the switch is, 12dp after the track. The whole row
// is the `Pressable`, so a press on the label flips the switch, as a press on
// web's label does, and it takes presses over the 48dp target Kanso's page
// asks for, through `hitSlop`. The line under it starts where the label does,
// past the track. A disabled switch's reason, as Kanso's page asks for one,
// is its `description`.

type Paint = {
  readonly fill: string
  readonly glyph: string
  readonly handle: string
  readonly rule: string
}

type SwitchProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * The label, beside the switch. A switch that a row labels some other way
   * leaves it out and passes `aria-label` instead.
   */
  readonly children?: ReactNode
  /**
   * Whether the switch starts on, when it keeps its own state.
   * @default false
   */
  readonly defaultSelected?: boolean
  /**
   * A hint under the label. Replaced by `error` when there is one, so the
   * two never stack.
   */
  readonly description?: string
  /**
   * The problem with the current value, in words. Its presence is what puts
   * the switch in its error state: the line under the label is the error, and
   * the track's edge and the handle of a switch that is off are `critical`.
   */
  readonly error?: string
  /**
   * Draws the check in the handle while the switch is on, the page's "icon on
   * selected switch" form.
   * @default false
   */
  readonly icon?: boolean
  /**
   * Draws the switch disabled, and takes no presses or drags.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Shows the state without letting a press or a drag change it.
   * @default false
   */
  readonly isReadOnly?: boolean
  /**
   * Whether the switch is on, for a call site holding the state itself with
   * `onChange`.
   */
  readonly isSelected?: boolean
  /** Called with the new state whenever a press or a drag changes it. */
  readonly onChange?: (isSelected: boolean) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

// The track's size and its rule, from the page.
const TRACK_WIDTH = 52
const TRACK_HEIGHT = 32
const TRACK_RULE = 2

// The handle's three sizes, Kanso's 16dp off and 22dp on and Material
// Design's 28dp pressed, and the icon's, the icon scale's extra-small step,
// 16dp.
const HANDLE_OFF = 16
const HANDLE_ON = 22
const HANDLE_PRESSED = 28
const ICON_SIZE = 'iconXs' satisfies IconStep

// How far the handle's seat, the pressed handle's 28dp, travels: the track's
// 48dp inside its rule, less the seat. Off, the seat's centre is 16dp from the
// track's start, where Kanso's handle sits, and on, 16dp from its end, a dp
// short of Kanso's 15, so the pressed handle fits inside the track at either
// end.
const TRAVEL = TRACK_WIDTH - 2 * TRACK_RULE - HANDLE_PRESSED

// How far a press moves before it is a drag: half the travel, the platforms'
// own touch slop, as web's is for a finger. A finger drifts several dp on an
// ordinary tap, and a tap inside this flips the switch. A drag past it is past
// the middle too, so it turns the switch over unless it comes back.
const DRAG_SLOP = TRAVEL / 2

const styles = StyleSheet.create({
  // The 52 by 40 the switch takes in the row, the height of the state layer
  // around the handle, with the track centred in it.
  control: {
    flexShrink: 0,
    height: LAYER_SIZE,
    width: TRACK_WIDTH,
  },
  // What the drag is recognised over: the whole of the control.
  drag: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'center',
  },
  // The check, over the handle's centre rather than inside it, so the
  // handle's scale leaves it at its 16dp.
  glyph: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The handle at its largest, the pressed 28dp, which a scale draws at
  // the size the state asks for, so its growth is never a layout change.
  handle: {
    height: HANDLE_PRESSED,
    width: HANDLE_PRESSED,
  },
  // The 40dp state layer, centred on the handle and so on its seat.
  layer: {
    height: LAYER_SIZE,
    position: 'absolute',
    start: (HANDLE_PRESSED - LAYER_SIZE) / 2,
    top: (HANDLE_PRESSED - LAYER_SIZE) / 2,
    width: LAYER_SIZE,
  },
  // The handle's seat, the pressed handle's size, at the start of the track
  // inside its rule. It travels by a translation, so the layout never moves.
  seat: {
    alignItems: 'center',
    height: HANDLE_PRESSED,
    justifyContent: 'center',
    position: 'absolute',
    start: 0,
    top: 0,
    width: HANDLE_PRESSED,
  },
  track: {
    borderWidth: TRACK_RULE,
    height: TRACK_HEIGHT,
    width: TRACK_WIDTH,
  },
})

const stylesOf = themedStyles(({ radii, spacing }) =>
  StyleSheet.create({
    handle: {
      borderRadius: radii.circle,
    },
    // Past the track and its 12dp gap rather than the 40dp layer a checkbox
    // draws, so the line starts where the label's text does.
    messages: {
      marginStart: TRACK_WIDTH + spacing.kansoMd,
    },
    track: {
      borderRadius: radii.pill,
    },
  }),
)

// A press's flip, unless a drag took the press over. Built by a call rather
// than declared in the component, which is what react-perf's
// jsx-no-new-function-as-prop is after.
function flipOf(state: ToggleState, took: SharedValue<boolean>) {
  return () => {
    if (took.get()) {
      took.set(false)
      return
    }
    state.toggle()
  }
}

/**
 * What the switch is painted in: the track's fill and rule, the handle and
 * the icon, as the header sets them out. Where Kanso draws no fill or no rule
 * it is the colour beside it made clear rather than plain transparent black,
 * so the switch eases through its own colour rather than through grey.
 * `active` is a switch hovered, focused, pressed or dragged, under its state
 * layer.
 */
function paintOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    active,
    invalid,
    isDisabled,
    on,
  }: {
    readonly active: boolean
    readonly invalid: boolean
    readonly isDisabled: boolean
    readonly on: boolean
  },
): Paint {
  if (isDisabled) {
    const disabled = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )

    return {
      fill: withOpacity(on ? colors.ink : colors.surfaceSunken, 0),
      glyph: colors.kansoSurface,
      handle: disabled,
      rule: disabled,
    }
  }

  if (on) {
    return {
      fill: colors.ink,
      glyph: colors.ink,
      handle: colors.onInk,
      rule: invalid ? colors.critical : colors.ink,
    }
  }

  return {
    fill: colors.surfaceSunken,
    glyph: colors.ink,
    handle: invalid
      ? colors.critical
      : active
        ? colors.inkMuted
        : colors.outline,
    rule: invalid ? colors.critical : colors.outline,
  }
}

/**
 * A switch that turns a setting on or off, with its label and optionally a
 * description or an error under it. Its state is React Stately's, as web's
 * is: pass `isSelected` with `onChange` to control it, or `defaultSelected` to
 * let it keep its own. A switch takes effect as it is flipped, which is what
 * sets it apart from a checkbox in a form.
 *
 * ```tsx
 * <Switch defaultSelected description="Supporting line">
 *   Label
 * </Switch>
 * ```
 *
 * A screen reader hears it as a switch named by its label, on or off,
 * followed by the line under it. A press anywhere on the track or the label
 * flips it, and the handle can be dragged across the track, settling on
 * whichever side it is let go. `style`, `ref` and `testID` land on the view
 * holding the row and the line under it, which is the element a layout
 * positions. With a `testID`, the drag is registered with Gesture Handler as
 * `<testID>-drag`, which its `getByGestureTestId` finds in a test.
 */
function Switch({
  'aria-label': ariaLabel,
  children,
  defaultSelected,
  description,
  error,
  icon = false,
  isDisabled = false,
  isReadOnly = false,
  isSelected,
  onChange,
  style,
  testID,
  ...props
}: SwitchProps) {
  const theme = useTheme()
  const line = useControlLine()
  const own = stylesOf(theme)
  const state = useToggleState({
    defaultSelected,
    isReadOnly,
    isSelected,
    onChange,
  })
  const messageId = useId()

  const { colors, radii } = theme
  const on = state.isSelected
  const interactive = !isDisabled && !isReadOnly
  const invalid = error !== undefined
  const drag = useHandleDrag({ enabled: interactive, on, state, testID })

  const feedback = usePressFeedback({
    color: invalid ? colors.critical : colors.ink,
    corners: { borderRadius: radii.circle },
    disabled: !interactive,
    disc: LAYER_SIZE,
    kanso: true,
    onPressIn: drag.onPressIn,
  })
  const active =
    interactive &&
    (drag.dragging ||
      feedback.hovered ||
      feedback.pressed ||
      feedback.ring !== undefined)
  const paint = paintOf(theme, { active, invalid, isDisabled, on })
  const size =
    drag.dragging || feedback.pressed
      ? HANDLE_PRESSED
      : on
        ? HANDLE_ON
        : HANDLE_OFF
  const motion = useSwitchMotion(paint, {
    landing: drag.landing,
    offset: drag.offset,
    on,
    size,
  })

  return (
    <GestureHandlerRootView
      {...props}
      style={composeStyles<ViewStyle>(style)}
      testID={testID}
    >
      <Pressable
        aria-checked={on}
        aria-label={ariaLabel}
        role="switch"
        {...describedBy(messageId, messageOf(description, error))}
        {...feedback.handlers}
        disabled={isDisabled}
        hitSlop={hitSlop(LAYER_SIZE, TRACK_WIDTH)}
        onPress={drag.pressOf(state)}
        style={composeStyles<ViewStyle>(
          controlStylesOf(theme).row,
          controlStylesOf(theme).wide,
        )}
      >
        <View style={composeStyles<ViewStyle>(styles.control, line.control)}>
          <GestureDetector gesture={drag.gesture}>
            <View style={styles.drag}>
              <Animated.View
                style={composeStyles<AnimatedStyle<ViewStyle>>(
                  styles.track,
                  own.track,
                  motion.track,
                  feedback.ring,
                )}
              >
                <Animated.View
                  style={composeStyles<AnimatedStyle<ViewStyle>>(
                    styles.seat,
                    motion.seat,
                  )}
                >
                  <View style={styles.layer}>{feedback.layer}</View>
                  <Animated.View
                    style={composeStyles<AnimatedStyle<ViewStyle>>(
                      styles.handle,
                      own.handle,
                      motion.handle,
                    )}
                  />
                  {icon && on ? (
                    <View style={styles.glyph}>
                      <CheckGlyph
                        color={paint.glyph}
                        size={theme.sizing[ICON_SIZE]}
                      />
                    </View>
                  ) : null}
                </Animated.View>
              </Animated.View>
            </View>
          </GestureDetector>
        </View>
        <ControlLabel isDisabled={isDisabled} line={line}>
          {children}
        </ControlLabel>
      </Pressable>
      <ControlMessage
        description={description}
        error={error}
        id={messageId}
        isDisabled={isDisabled}
        style={own.messages}
      />
    </GestureHandlerRootView>
  )
}

/**
 * The handle following a drag across the track, and settling from where it
 * is let go: on past the middle, off before it. `offset` is where the drag
 * has put the handle's seat while one is under way, measured from the start
 * of the track, and nothing otherwise, when the seat rests at the end the
 * switch is on.
 *
 * The drag is recognised once it has moved `DRAG_SLOP` across the track. It
 * runs on the UI thread, since following the finger moves `offset` alone, a
 * shared value, so the handle keeps up with the finger while the JavaScript
 * thread is busy. Only what sets React state is handed to the JavaScript
 * thread, through `scheduleOnRN`: that a drag began and ended, which grows
 * and shrinks the handle, and the switch flipping where it is let go. The
 * gesture is memoised over what configures it, and the JavaScript side reads
 * the switch's state of the latest render through `useLatest`, so the
 * renders a drag starts and ends do not rebuild it.
 */
function useHandleDrag({
  enabled,
  on,
  state,
  testID,
}: {
  readonly enabled: boolean
  readonly on: boolean
  readonly state: ToggleState
  readonly testID: string | undefined
}) {
  const [dragging, setDragging] = useState(false)
  const offset = useSharedValue<null | number>(null)
  // Whether a drag has taken over the press in flight, whose click React
  // Native Web would otherwise turn into a second flip. Cleared by the next
  // press rather than by that click, which a touch dragged far enough never
  // sends. A shared value rather than a ref: the gesture's callbacks are
  // built while rendering, and the React Compiler lets no ref reach them.
  const took = useSharedValue(false)

  // Where the press began across the track. Gesture Handler measures its
  // translation from where the drag was recognised, past the slop, so the
  // distance is taken from here instead, as web's is from the press.
  const began = useSharedValue(0)

  // The end a drag let the seat go toward, from the moment it is let go on
  // the UI thread until a render has the switch's state after it, so the seat
  // heads there at once rather than back to the end the switch was at while
  // the JavaScript thread catches up.
  const landing = useSharedValue<null | number>(null)

  const latest = useLatest({ on, state })
  const rtl = I18nManager.isRTL
  const web = Platform.OS === 'web'
  const gesture = useMemo(() => {
    // Puts the seat where the drag has carried it, from the end it started
    // at, and no further than either end.
    function follow(x: number) {
      'worklet'
      const along = rtl ? began.get() - x : x - began.get()
      const from = on ? TRAVEL : 0
      offset.set(Math.min(TRAVEL, Math.max(0, from + along)))
    }

    // Flips the switch when the drag let the seat go past the middle from
    // the end it started at.
    function settle(stopped: number) {
      const { on: was, state: now } = latest.get()
      if (stopped > TRAVEL / 2 !== was) {
        now.setSelected(!was)
      }
    }

    // Gesture Handler 3 deprecates this builder for hooks that version 2
    // does not have, and the peer range admits both, so the builder stays
    // while it does.
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see above
    const pan = Gesture.Pan()
      .activeOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .enabled(enabled)
      .onBegin(({ x }) => {
        'worklet'
        began.set(x)
      })
      .onStart(({ x }) => {
        'worklet'
        took.set(web)
        scheduleOnRN(setDragging, true)
        follow(x)
      })
      .onUpdate(({ x }) => {
        'worklet'
        follow(x)
      })
      .onEnd((_event, success) => {
        'worklet'
        const stopped = offset.get()
        if (success && stopped !== null) {
          landing.set(stopped > TRAVEL / 2 ? TRAVEL : 0)
          scheduleOnRN(settle, stopped)
        }
      })
      .onFinalize(() => {
        'worklet'
        offset.set(null)
        scheduleOnRN(setDragging, false)
      })

    return testID === undefined ? pan : pan.withTestId(`${testID}-drag`)
  }, [began, enabled, landing, latest, offset, on, rtl, testID, took, web])

  // Once a render has the drag over, and with it any flip it made, the seat
  // goes back to resting where the switch says, unless a drag has begun since.
  useLayoutEffect(() => {
    if (!dragging) {
      scheduleOnUI(() => {
        'worklet'
        if (offset.get() === null) {
          landing.set(null)
        }
      })
    }
  })

  return {
    dragging,
    gesture,
    landing,
    offset,
    onPressIn: () => {
      took.set(false)
    },
    pressOf: (toggle: ToggleState) => flipOf(toggle, took),
  }
}

// The track's colours, the seat's travel and the handle's size and colour,
// eased to as the state changes: the colours over `durationShort2` on the
// standard curve, and the travel and the size over `durationMedium2` on
// Kanso's spring. While a drag is under way the seat follows it at once, and
// once it ends the seat springs from wherever it was let go, toward the end
// the drag landed on until the switch's state has caught up.
//
// The travel and the size are transforms, a translation and a scale, so no
// frame of them is a Yoga layout, and the handle's animated style holds only
// non-layout props, which Reanimated can write straight to the view when an
// app turns on its synchronous UI props flags. Without those flags a frame
// still goes through a shadow tree commit, which a React commit pauses, as a
// change of width would. The handle is laid out
// at the pressed 28dp and scaled down to the size it is drawn at, and the
// check is drawn over it rather than inside it, so it stays 16dp whatever
// the handle's size.
function useSwitchMotion(
  { fill, handle, rule }: Paint,
  {
    landing,
    offset,
    on,
    size,
  }: {
    readonly landing: SharedValue<null | number>
    readonly offset: SharedValue<null | number>
    readonly on: boolean
    readonly size: number
  },
) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }
  const spring = {
    duration: motion.durationMedium2,
    easing: Easing.bezier(...motion.easingSpringFast),
    reduceMotion: motionMode,
  }
  // A translation is not mirrored under a right-to-left layout, though the
  // seat's start is, so the seat travels the other way there.
  const direction = I18nManager.isRTL ? -1 : 1
  const rest = on ? TRAVEL : 0

  const track = useAnimatedStyle(() => {
    'worklet'
    return {
      backgroundColor: reduceMotion ? fill : withTiming(fill, timing),
      borderColor: reduceMotion ? rule : withTiming(rule, timing),
    }
  })
  const seat = useAnimatedStyle(() => {
    'worklet'
    const dragged = offset.get()
    const to = (landing.get() ?? rest) * direction
    return {
      transform: [
        {
          translateX:
            dragged !== null
              ? dragged * direction
              : reduceMotion
                ? to
                : withTiming(to, spring),
        },
      ],
    }
  })
  const scale = size / HANDLE_PRESSED
  const handleMotion = useAnimatedStyle(() => {
    'worklet'
    return {
      backgroundColor: reduceMotion ? handle : withTiming(handle, timing),
      transform: [{ scale: reduceMotion ? scale : withTiming(scale, spring) }],
    }
  })

  return { handle: handleMotion, seat, track }
}

export { Switch }
export type { SwitchProps }
