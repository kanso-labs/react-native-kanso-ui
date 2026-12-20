import type { ComponentRef, Ref } from 'react'
import type {
  AccessibilityActionEvent,
  StyleProp,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'
import type { Color } from 'react-stately'
import type { ColorWheelState } from 'react-stately/useColorWheelState'

import { useLayoutEffect, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import Svg, { Path } from 'react-native-svg'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import { useColorWheelState } from 'react-stately/useColorWheelState'

import { ColorThumb } from '../../color-thumb'
import { useLatest } from '../../gesture/latest'
import { HIDDEN } from '../../glyphs/hidden'
import { useLocaleOf } from '../../i18n/provider'
import { ADJUSTABLE } from '../../slider'
import { usePickedColor } from '../../swatch'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// kanso-ui's ColorWheel: hue as a ring, with ColorSlider's ringed handle on
// it. No Material Design page draws one, so what is here is web's, each
// choice for web's reason, drawn and pressed as the platform allows.
//
// **The band is the sliders page's 16dp track**, a hue slider's thickness,
// since a hue wheel and a hue slider are one control in two shapes. The
// thickness is a prop and the inner radius is not: it is the thickness in
// from `outerRadius`, so the two cannot disagree, and a band wider than the
// wheel leaves no hole rather than a negative one.
//
// **The ring is slices, and the middle is empty.** react-native-svg has no
// conic gradient, so the band is drawn as 360 slices, one per degree of hue,
// each the hue at its middle and a little wider than its degree, so no seam
// shows between neighbours. React Aria's gradient runs straight between its
// stops, which is what hue at full saturation does, so the slices draw it to
// within half a degree. Nothing is drawn inside the band, so whatever the
// wheel sits over shows through, and a ColorArea or a swatch can sit in it.
//
// **Hue runs as React Aria's does**: 0° at three o'clock, rising clockwise,
// and the same right to left, since a ring has no reading direction.
//
// **A press counts across the 48dp target.** The 16dp band is narrower than
// the target Material Design asks a touch to have, so a press or a drag that
// begins within 24dp of the band's middle, or anywhere on a wider band, moves
// the handle there, and one beginning in the hole or a corner moves nothing.
// Once begun, a drag follows the angle wherever it goes, as web's does. The
// target reaches past the ring's outer edge, and iOS and Android hand a view
// no touch outside its parent, so the wheel's own view reaches that far too,
// with a negative margin as wide, so it takes the room the ring is drawn in
// and no more.
//
// **The handle follows the finger on the UI thread.** The pan and the tap are
// worklets that land the handle on the whole degree React Stately would and
// draw it there by a translation from the wheel's centre, so a busy
// JavaScript thread holds back the colour it shows and what `onChange` hears,
// and not where it is.
//
// **A screen reader adjusts the handle**, named "Hue", or by `aria-label` in
// its place, as React Aria names it, and hears the hue and its name, "200°,
// cyan blue", in the provider's locale. It steps by a degree, past 360 back
// to 0. `onChangeEnd` comes once as a drag, a press or a step ends.
// Disabled, the wheel fades and takes nothing.

type ColorWheelProps = {
  /** What a screen reader calls the wheel, in place of "Hue". */
  readonly 'aria-label'?: string
  /**
   * The colour the wheel starts at, when it keeps its own: a CSS colour
   * string in any notation, or a `Color` from `parseColor`. Red when neither
   * this nor `value` is given.
   */
  readonly defaultValue?: Color | string
  /**
   * Draws the wheel disabled, and takes no presses, drags or screen reader
   * actions.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Called with the colour as its hue moves. */
  readonly onChange?: (value: Color) => void
  /** Called with the colour once a drag, a press or an action has ended. */
  readonly onChangeEnd?: (value: Color) => void
  /**
   * How far the ring reaches from the centre, in dp. The wheel is twice this
   * across.
   * @default 100
   */
  readonly outerRadius?: number
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Lands on the wheel. Its size comes from `outerRadius`. */
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * How wide the band is, in dp. The inner radius is this in from
   * `outerRadius`, so the two cannot disagree.
   * @default 16
   */
  readonly thickness?: number
  /** The colour, for a call site holding it itself with `onChange`. */
  readonly value?: Color | string
}

// A press on the view taking presses, in its own coordinates.
type Press = { readonly x: number; readonly y: number }

const DEFAULT_OUTER_RADIUS = 100
// The sliders page's track, which is what a hue slider draws.
const DEFAULT_THICKNESS = 16

// How far a press moves before it is a drag rather than a tap: Gesture
// Handler's own default distance for a pan, as Slider's.
const SLOP = 10

// The target a press counts across, and the frame a screen reader outlines
// the handle in: the sliders page's 48dp, centred on the band's middle.
const TARGET = 48

// How far past its degree each slice reaches, which covers the hairline a
// renderer can leave between two shapes that only meet.
const OVERLAP = 0.5

// One slice per degree of hue.
const HUES = Array.from({ length: 360 }, (_, hue) => hue)

const styles = StyleSheet.create({
  root: {
    boxSizing: 'border-box',
  },
  // Where the handle sits: the frame centred on the wheel's centre and
  // translated onto the band, with the handle centred in it.
  seat: {
    alignItems: 'center',
    height: TARGET,
    justifyContent: 'center',
    marginStart: -TARGET / 2,
    marginTop: -TARGET / 2,
    position: 'absolute',
    width: TARGET,
  },
  // The handle, taking none of the frame's presses.
  thumb: {
    pointerEvents: 'none',
  },
  // The ring and its handle, inside the reach the wheel's view takes.
  wheel: {
    position: 'absolute',
  },
})

const stylesOf = themedStyles(({ stateLayerOpacity }) =>
  StyleSheet.create({
    disabled: {
      opacity: stateLayerOpacity.disabledContent,
    },
  }),
)

// Runs the step a screen reader asks for, as a move that starts and ends at
// once, so `onChangeEnd` comes once as it does for a key on web.
function adjustOf(state: ColorWheelState, isDisabled: boolean) {
  return (event: AccessibilityActionEvent) => {
    const { actionName } = event.nativeEvent
    if (
      isDisabled ||
      (actionName !== 'increment' && actionName !== 'decrement')
    ) {
      return
    }
    state.setDragging(true)
    if (actionName === 'increment') {
      state.increment(state.step)
    } else {
      state.decrement(state.step)
    }
    state.setDragging(false)
  }
}

/**
 * Hue as a ring, with a handle on it. Its state is React Stately's, as web's
 * is: pass `value` with `onChange` to control it, or `defaultValue`, as a
 * CSS colour string or a `Color` from `parseColor`, which this package
 * re-exports.
 *
 * ```tsx
 * <ColorWheel defaultValue="hsl(200, 100%, 50%)" />
 * ```
 *
 * A wheel moves hue and nothing else, so unlike `ColorSlider` and
 * `ColorArea` it names no channel and there is no space for one to be
 * missing from: a hex value works here.
 *
 * The middle is empty rather than filled, so a `ColorArea` or a
 * `ColorSwatch` can sit inside one. A press on the ring moves the handle
 * there, and a drag carries it round. A screen reader hears "Hue", or
 * `aria-label`, with the value. `style`, `ref` and `testID` land on the
 * wheel, whose size comes from `outerRadius`. With a `testID`, the drag and
 * the press are registered with Gesture Handler as `<testID>-pan` and
 * `<testID>-tap`, which its `getByGestureTestId` finds in a test.
 *
 * Inside a `ColorPicker` it takes the picker's colour where it is given no
 * `value`, and reports a change to the picker before its own `onChange`.
 */
function ColorWheel({
  'aria-label': ariaLabel,
  defaultValue,
  isDisabled = false,
  onChange,
  onChangeEnd,
  outerRadius = DEFAULT_OUTER_RADIUS,
  ref,
  style,
  testID,
  thickness = DEFAULT_THICKNESS,
  value,
}: ColorWheelProps) {
  const own = stylesOf(useTheme())
  const locale = useLocaleOf(undefined)
  const picked = usePickedColor(value, onChange)
  const state = useColorWheelState({
    defaultValue,
    isDisabled,
    onChange: picked.onChange,
    onChangeEnd,
    value: picked.value,
  })
  const innerRadius = Math.max(0, outerRadius - thickness)
  // The middle of the band, which is where the handle rides.
  const thumbRadius = (innerRadius + outerRadius) / 2
  const reach = Math.max(outerRadius - innerRadius, TARGET) / 2
  // How far the target reaches past the ring's outer edge.
  const beyond = Math.max(0, reach - (outerRadius - thumbRadius))
  const { gesture, shown } = useWheelGesture({
    beyond,
    isDisabled,
    outerRadius,
    reach,
    state,
    testID,
    thumbRadius,
  })
  const seat = useSeatStyle(shown, thumbRadius)
  const color = state.value
  const { maxValue, minValue } = color.getChannelRange('hue')

  return (
    <View
      // Faded as one layer while disabled, as web's is: Android otherwise
      // fades each view under it on its own, and the ring shows through the
      // handle drawn over it.
      needsOffscreenAlphaCompositing={isDisabled}
      ref={ref}
      style={composeStyles<ViewStyle>(
        styles.root,
        {
          height: (outerRadius + beyond) * 2,
          margin: -beyond,
          width: (outerRadius + beyond) * 2,
        },
        isDisabled ? own.disabled : undefined,
        style,
      )}
      testID={testID}
    >
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <GestureDetector gesture={gesture}>
          {/* The view a press is read in, the whole of the reach, with the
              ring and its handle inside it. */}
          <View style={StyleSheet.absoluteFill}>
            <View
              style={composeStyles<ViewStyle>(styles.wheel, {
                height: outerRadius * 2,
                start: beyond,
                top: beyond,
                width: outerRadius * 2,
              })}
            >
              <Ring innerRadius={innerRadius} outerRadius={outerRadius} />
              <Animated.View
                accessibilityActions={ADJUSTABLE}
                accessible
                aria-disabled={isDisabled}
                aria-label={ariaLabel ?? color.getChannelName('hue', locale)}
                aria-valuemax={maxValue}
                aria-valuemin={minValue}
                aria-valuenow={state.hue}
                aria-valuetext={`${color.formatChannelValue('hue', locale)}, ${color.getHueName(locale)}`}
                onAccessibilityAction={adjustOf(state, isDisabled)}
                role="slider"
                style={composeStyles<AnimatedStyle<ViewStyle>>(
                  styles.seat,
                  // The centre is as far from either side, so `start` puts it
                  // there in either direction.
                  { start: outerRadius, top: outerRadius },
                  seat,
                )}
              >
                <View style={styles.thumb}>
                  <ColorThumb
                    color={state.getDisplayColor()}
                    dragging={state.isDragging}
                  />
                </View>
              </Animated.View>
            </View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  )
}

/**
 * The hue a press at `degrees` round the wheel lands on, worked out on the UI
 * thread as React Stately's `setHueFromPoint` works it out on the JavaScript
 * one: rounded to a whole step, and past 360 back to 0.
 */
function landingOf(degrees: number, step: number) {
  'worklet'
  const turned = degrees > 360 ? 0 : degrees
  return Math.round((((turned % 360) + 360) % 360) / step) * step
}

// A point `radius` from the wheel's centre at `degrees` of hue, as React
// Aria places hue: 0° at three o'clock, rising clockwise.
function pointOf(outerRadius: number, radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180
  const across = outerRadius + radius * Math.cos(radians)
  const down = outerRadius + radius * Math.sin(radians)
  return `${across.toFixed(3)} ${down.toFixed(3)}`
}

// The band, one slice of it per degree of hue.
function Ring({
  innerRadius,
  outerRadius,
}: {
  readonly innerRadius: number
  readonly outerRadius: number
}) {
  return (
    <Svg
      {...HIDDEN}
      height={outerRadius * 2}
      style={StyleSheet.absoluteFill}
      width={outerRadius * 2}
    >
      {HUES.map((hue) => (
        <Path
          d={sliceOf(hue, innerRadius, outerRadius)}
          fill={`hsl(${hue}, 100%, 50%)`}
          key={hue}
        />
      ))}
    </Svg>
  )
}

// The band's slice for one degree of hue, centred on it: out along the outer
// edge clockwise, in, and back along the inner edge.
function sliceOf(hue: number, innerRadius: number, outerRadius: number) {
  const from = hue - 1 / 2
  const to = hue + 1 / 2 + OVERLAP
  return [
    `M ${pointOf(outerRadius, outerRadius, from)}`,
    `A ${outerRadius} ${outerRadius} 0 0 1 ${pointOf(outerRadius, outerRadius, to)}`,
    `L ${pointOf(outerRadius, innerRadius, to)}`,
    `A ${innerRadius} ${innerRadius} 0 0 0 ${pointOf(outerRadius, innerRadius, from)}`,
    'Z',
  ].join(' ')
}

/**
 * Where the handle is drawn, read from `shown` on the UI thread: translated
 * from the wheel's centre to `radius` out at the hue it holds, 0° at three
 * o'clock and rising clockwise, in screen coordinates, as a ring has no
 * reading direction.
 */
function useSeatStyle(shown: SharedValue<number>, radius: number) {
  return useAnimatedStyle(() => {
    'worklet'
    const radians = (shown.get() * Math.PI) / 180
    return {
      transform: [
        { translateX: Math.cos(radians) * radius },
        { translateY: Math.sin(radians) * radius },
      ],
    }
  })
}

/**
 * The wheel's pan and tap. Each reads a press against the wheel's centre and
 * sets the hue from its angle, and counts only a press that begins within
 * `reach` of the band's middle. The pan holds the wheel as dragged until it
 * lets go, which lifts the handle and is what `onChangeEnd` waits for; the
 * tap moves it and lets it go at once.
 *
 * Both run on the UI thread. Where the handle is drawn is `shown`, the hue a
 * shared value holds, which the gesture writes as the finger moves, landing
 * on the step React Stately would, so the handle follows the finger even
 * while the JavaScript thread is busy. Only a move to another hue is handed
 * to the JavaScript thread, through `scheduleOnRN`, which sets React
 * Stately's state and so calls `onChange`; holding and letting go of the
 * wheel are handed over the same way. Once a render has the state with the
 * wheel let go, its hue is written back to `shown`, unless a drag or a tap
 * has begun since, so a hue set any other way, by a screen reader or a
 * controlled `value`, moves the handle too.
 *
 * One move is in flight at a time. While the JavaScript thread has not run
 * the last one handed over, a move to another hue is kept as `pending`
 * rather than queued, and once that move has run the UI thread hands over
 * the latest press kept, if there is one. So after the JavaScript thread has
 * been busy, React catches up with one move rather than a queue of every hue
 * the finger passed. Holding, letting go and the tap are handed over
 * whatever is in flight, and letting go carries the press still kept, so
 * `onChangeEnd` has the hue the finger left.
 *
 * The gesture is memoised over what configures it, and its JavaScript side
 * reads the state of the latest render through `useLatest`, so the renders a
 * drag causes do not rebuild it.
 */
function useWheelGesture({
  beyond,
  isDisabled,
  outerRadius,
  reach,
  state,
  testID,
  thumbRadius,
}: {
  /** How far the view taking presses reaches past the ring on every side. */
  readonly beyond: number
  readonly isDisabled: boolean
  readonly outerRadius: number
  readonly reach: number
  readonly state: ColorWheelState
  readonly testID: string | undefined
  readonly thumbRadius: number
}) {
  const nextHue = state.hue
  const nextStep = state.step
  const settled = !state.isDragging
  // Whether the pan began on the ring, whether the UI thread holds the hue,
  // through a pan or a tap the JavaScript thread has not taken yet, and
  // whether the pan holds the wheel.
  const held: SharedValue<boolean> = useSharedValue(false)
  const dragging = useSharedValue(false)
  const panning = useSharedValue(false)
  // The hue the handle last landed on, whether a move to a press there is in
  // flight to the JavaScript thread, and the press kept while it is.
  const sent = useSharedValue(-1)
  const inFlight = useSharedValue(false)
  const pending = useSharedValue<null | Press>(null)
  const shown = useSharedValue(nextHue)
  const step = useSharedValue(nextStep)
  const latest = useLatest(state)

  useLayoutEffect(() => {
    step.set(nextStep)
    if (settled) {
      scheduleOnUI(() => {
        'worklet'
        if (!dragging.get()) {
          shown.set(nextHue)
        }
      })
    }
  })

  const gesture = useMemo(() => {
    // The wheel's centre, in the view taking presses.
    const centre = outerRadius + beyond

    function reaches(x: number, y: number) {
      'worklet'
      const distance = Math.hypot(x - centre, y - centre)
      return Math.abs(distance - thumbRadius) <= reach
    }

    // Draws the handle at the hue a press at `x` and `y` lands it on, and
    // says whether that is a hue it was not handed to the JavaScript thread
    // at. The very centre has no angle, and moves nothing.
    function place(x: number, y: number) {
      'worklet'
      const across = x - centre
      const down = y - centre
      if (across === 0 && down === 0) {
        return false
      }
      const degrees = (Math.atan2(down, across) * 180) / Math.PI
      const landed = landingOf((degrees + 360) % 360, step.get())
      shown.set(landed)
      const moved = landed !== sent.get()
      sent.set(landed)
      return moved
    }

    // Sets the hue from a press's place against the centre. The very centre
    // has no angle, and moves nothing.
    function setFrom(now: ColorWheelState, x: number, y: number) {
      const across = x - centre
      const down = y - centre
      const distance = Math.hypot(across, down)
      if (distance > 0) {
        now.setHueFromPoint(across, down, distance)
      }
    }

    function grab(x: number, y: number) {
      const now = latest.get()
      now.setDragging(true)
      setFrom(now, x, y)
    }

    // Once a move has run, hands over the press kept while it was in flight,
    // if the pan still holds the wheel, or says none is in flight.
    function settle() {
      'worklet'
      const next = pending.get()
      pending.set(null)
      if (next !== null && panning.get()) {
        scheduleOnRN(move, next.x, next.y)
      } else {
        inFlight.set(false)
      }
    }

    function move(x: number, y: number) {
      setFrom(latest.get(), x, y)
      scheduleOnUI(settle)
    }

    function release(rest: null | Press) {
      const now = latest.get()
      if (rest !== null) {
        setFrom(now, rest.x, rest.y)
      }
      now.setDragging(false)
    }

    function jump(x: number, y: number) {
      const now = latest.get()
      now.setDragging(true)
      setFrom(now, x, y)
      now.setDragging(false)
      // Unless a drag has taken the hold since the tap, which lets it go itself.
      scheduleOnUI(() => {
        'worklet'
        if (!panning.get()) {
          dragging.set(false)
        }
      })
    }

    // Gesture Handler 3 deprecates these builders for hooks that version 2
    // does not have, and the peer range admits both, so the builders stay
    // while it does.
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- a builder named after its gesture, not a component; see above
    const pan = Gesture.Pan()
      .minDistance(SLOP)
      .enabled(!isDisabled)
      .onBegin(({ x, y }) => {
        'worklet'
        held.set(reaches(x, y))
      })
      .onStart(({ x, y }) => {
        'worklet'
        if (!held.get()) {
          return
        }
        dragging.set(true)
        panning.set(true)
        sent.set(-1)
        inFlight.set(false)
        pending.set(null)
        place(x, y)
        scheduleOnRN(grab, x, y)
      })
      .onUpdate(({ x, y }) => {
        'worklet'
        if (!panning.get() || !place(x, y)) {
          return
        }
        if (inFlight.get()) {
          pending.set({ x, y })
        } else {
          inFlight.set(true)
          scheduleOnRN(move, x, y)
        }
      })
      // A pan the tap beat, or one begun off the ring, never started, and
      // holds nothing to let go.
      .onFinalize(() => {
        'worklet'
        if (panning.get()) {
          const rest = pending.get()
          pending.set(null)
          panning.set(false)
          dragging.set(false)
          scheduleOnRN(release, rest)
        }
      })
    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- as above
    const tap = Gesture.Tap()
      .maxDistance(SLOP)
      .enabled(!isDisabled)
      .onEnd(({ x, y }, success) => {
        'worklet'
        if (success && reaches(x, y)) {
          // Held until the JavaScript thread has taken the tap, so a render
          // before then does not write the old hue back.
          dragging.set(true)
          sent.set(-1)
          place(x, y)
          scheduleOnRN(jump, x, y)
        }
      })

    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- as above
    return Gesture.Race(
      testID === undefined ? pan : pan.withTestId(`${testID}-pan`),
      testID === undefined ? tap : tap.withTestId(`${testID}-tap`),
    )
  }, [
    beyond,
    dragging,
    held,
    inFlight,
    isDisabled,
    latest,
    outerRadius,
    panning,
    pending,
    reach,
    sent,
    shown,
    step,
    testID,
    thumbRadius,
  ])

  return { gesture, shown }
}

export { ColorWheel }
export type { ColorWheelProps }
