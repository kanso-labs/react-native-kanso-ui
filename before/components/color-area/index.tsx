import type { ComponentRef, Ref } from 'react'
import type {
  AccessibilityActionEvent,
  LayoutChangeEvent,
  StyleProp,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'
import type { Color, ColorChannel, ColorSpace } from 'react-stately'
import type { ColorAreaState } from 'react-stately/useColorAreaState'

import { useId, useLayoutEffect, useMemo, useState } from 'react'
import { I18nManager, StyleSheet, View } from 'react-native'
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated'
import Svg, { Defs, LinearGradient, Mask, Rect, Stop } from 'react-native-svg'
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets'
import { parseColor } from 'react-stately'
import { useColorAreaState } from 'react-stately/useColorAreaState'

import { ColorThumb } from '../../color-thumb'
import { useLatest } from '../../gesture/latest'
import { HIDDEN } from '../../glyphs/hidden'
import { useLocaleOf } from '../../i18n/provider'
import { snapValueToStep } from '../../number/state'
import { ADJUSTABLE } from '../../slider'
import { usePickedColor } from '../../swatch'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// kanso-ui's ColorArea: two channels of a colour as a plane, one along each
// axis, with ColorSlider's ringed handle where they meet. No Material Design
// page draws one, so what is here is web's own, each choice for web's reason.
//
// **It is square, and takes the width it is given.** A plane has no natural
// size, and one that was not square would give its two channels unequal
// travel, so the same drag would move one further than the other. `style`
// sets its width, and its height follows.
//
// **Its corner is the small one, and it carries no chequer.** The plane is
// opaque across the whole of it, so nothing behind it is ever seen, which is
// why web took its chequer out.
//
// **The plane is React Aria's, layer for layer**, from its
// useColorAreaGradient, in react-native-svg rather than CSS:
//
// - In HSL and HSB it is a gradient along each axis laid one over the other,
//   over a solid hue when hue is the channel neither axis carries. A CSS
//   gradient into `transparent` fades the colour itself out, and an SVG one
//   fades towards whatever colour the transparent stop names, so each fade
//   here keeps its colour and drops its opacity, and lightness's black,
//   transparent and white is two fades meeting at the middle.
// - In RGB React Aria screens one gradient per channel over a solid third,
//   which blends as no SVG paint does. The plane those layers make is the
//   colour with each axis's channel running from its least to its most, which
//   moves along each axis alone, so it is drawn as the row along its bottom
//   with the row along its top over it, faded in from the bottom.
//
// **A channel missing from the value's space throws, as on web.** A hex or
// `rgb()` value is read as RGB, which has no saturation, so
// `xChannel="saturation"` against one throws rather than converting;
// `colorSpace` converts it.
//
// **Alpha belongs on a `ColorSlider` beside the plane, never on an axis, as
// on web.** React Aria paints the plane from the two axis channels and one
// more, the first of the space's colour channels the axes leave over, held
// at the value's own. With alpha on an axis that leaves two colour channels
// over, so the second is never painted: against `rgba(0, 170, 255, 0.6)` with
// red and alpha on the axes, the plane runs from `rgb(0, 170, 0)` to
// `rgb(255, 170, 0)` with no blue anywhere, while the handle shows the light
// blue the value is. Nor does an alpha axis thin the plane, since React
// Aria's layers are opaque. In HSL or HSB it is not even that: React Aria
// draws the saturation and lightness plane instead and says nothing, and so
// does this. Neither throws the way an unknown channel does, which is why it
// is written down here. The `Alpha` story, and ColorPicker, put the alpha on
// a slider holding the same value.
//
// **A screen reader adjusts each channel apart.** React Aria gives the plane
// a hidden range input per channel, and an element here adjusts in one
// direction only, so the handle holds two adjustable halves, the start one
// for the horizontal channel and the end one for the vertical, each named by
// its channel, after `aria-label` when there is one. The halves sit in a
// 48dp frame of their own, around the handle but kept inside the plane:
// centred on a channel at either end of its range, half of the frame lay
// past the plane's edge, and Android clipped the half there to 0dp wide,
// which it leaves out of what a screen reader reaches. Each says its channel's
// value and the colour's name, "100%, light vibrant cyan blue", in the
// provider's locale. A press on the plane moves the handle there and a drag
// carries it, setting both channels together, and `onChangeEnd` comes once
// as it lets go. Disabled, the plane and the handle fade and take nothing.
//
// **The handle follows the finger on the UI thread.** The pan and the tap are
// worklets that land the handle where React Stately would, a whole step of
// each channel along, and draw it there by a translation, so a busy
// JavaScript thread holds back the colour it shows and what `onChange` hears,
// and not where it is.
//
// Under a right-to-left layout the horizontal channel runs from the right,
// as presses are read.

// One channel's range along an axis, which a press is snapped to.
type Axis = {
  readonly max: number
  readonly min: number
  readonly step: number
}

type ColorAreaProps = {
  /**
   * What the plane is for, which a screen reader hears before each channel's
   * name.
   */
  readonly 'aria-label'?: string
  /**
   * The space the channels are read in, when the value is given in another:
   * a hex or `rgb()` value has no saturation until it is read as `hsl` or
   * `hsb`.
   */
  readonly colorSpace?: ColorSpace
  /**
   * The colour the plane starts at, when it keeps its own: a CSS colour
   * string, or a `Color` from `parseColor`. White when neither this nor
   * `value` is given.
   */
  readonly defaultValue?: Color | string
  /**
   * Draws the plane disabled, and takes no presses, drags or screen reader
   * actions.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Called with the colour as either channel moves. */
  readonly onChange?: (value: Color) => void
  /** Called with the colour once a drag, a press or an action has ended. */
  readonly onChangeEnd?: (value: Color) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** Lands on the square, and sets its width; its height follows. */
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /** The colour, for a call site holding it itself with `onChange`. */
  readonly value?: Color | string
  /**
   * The channel along the horizontal axis. The first of the space's
   * channels the vertical one is not, when left out.
   */
  readonly xChannel?: ColorChannel
  /**
   * The channel up the vertical axis. The first of the space's channels the
   * horizontal one is not, when left out.
   */
  readonly yChannel?: ColorChannel
}

type Fade = {
  readonly color: string
  readonly offset: number
  readonly opacity: number
}

// A layer of the plane, bottom first: a fill, or a gradient along one axis,
// which a rising one shows only as far up the plane as it has faded in.
type Layer =
  | {
      readonly axis: 'x' | 'y'
      readonly rising?: boolean
      readonly stops: readonly Fade[]
    }
  | { readonly color: string }

// Where the handle is drawn, as fractions of the way across the plane from
// the start and down it from the top.
type Point = {
  readonly x: number
  readonly y: number
}

// The plane's laid-out size.
type Size = {
  readonly height: number
  readonly width: number
}

// How far a press moves before it is a drag rather than a tap: Gesture
// Handler's own default distance for a pan, as Slider's.
const SLOP = 10

// The frame a screen reader outlines the handle in, the sliders page's 48dp
// target, around the handle.
const TARGET = 48

// The hues React Aria runs a hue axis through.
const HUES = [0, 60, 120, 180, 240, 300, 360]

const BLACK = 'rgb(0, 0, 0)'
const WHITE = 'rgb(255, 255, 255)'

const styles = StyleSheet.create({
  // Where the two halves sit: the handle's frame, side by side across it.
  frame: {
    flexDirection: 'row',
    height: TARGET,
    position: 'absolute',
    width: TARGET,
  },
  // One adjustable half of the frame, the frame's full height. A half holds
  // nothing, and Android leaves a view with no height out of what a screen
  // reader reaches.
  half: {
    alignSelf: 'stretch',
    flexGrow: 1,
  },
  // The plane and the handle, one layer to fade while disabled. A layer
  // drawn offscreen is cut at its own edges, and the handle at an edge of
  // the plane hangs half its frame past it, so the layer reaches that far
  // past the plane on every side, and holds the plane at its own size inside.
  layer: {
    bottom: -TARGET / 2,
    end: -TARGET / 2,
    pointerEvents: 'none',
    position: 'absolute',
    start: -TARGET / 2,
    top: -TARGET / 2,
  },
  layerInset: {
    bottom: TARGET / 2,
    end: TARGET / 2,
    position: 'absolute',
    start: TARGET / 2,
    top: TARGET / 2,
  },
  root: {
    aspectRatio: 1,
    boxSizing: 'border-box',
    width: '100%',
  },
  // Where the handle sits: a frame centred on the plane's start and top
  // corner, translated to the value, the handle centred in it and taking
  // none of the plane's presses.
  seat: {
    alignItems: 'center',
    height: TARGET,
    justifyContent: 'center',
    marginStart: -TARGET / 2,
    marginTop: -TARGET / 2,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
    width: TARGET,
  },
})

const stylesOf = themedStyles(({ radii, stateLayerOpacity }) =>
  StyleSheet.create({
    disabled: {
      opacity: stateLayerOpacity.disabledContent,
    },
    // The plane, clipped to the corner while the handle is free to sit over
    // its edge.
    plane: {
      borderRadius: radii.sm,
      overflow: 'hidden',
      ...StyleSheet.absoluteFill,
    },
  }),
)

// Runs the step a screen reader asks a channel for, as a move that starts
// and ends at once, so `onChangeEnd` comes once as it does for a key on web.
function adjustOf(state: ColorAreaState, axis: 'x' | 'y', isDisabled: boolean) {
  return (event: AccessibilityActionEvent) => {
    const { actionName } = event.nativeEvent
    if (
      isDisabled ||
      (actionName !== 'increment' && actionName !== 'decrement')
    ) {
      return
    }
    const up = actionName === 'increment'
    state.setDragging(true)
    if (axis === 'x') {
      if (up) {
        state.incrementX(state.xChannelStep)
      } else {
        state.decrementX(state.xChannelStep)
      }
    } else if (up) {
      state.incrementY(state.yChannelStep)
    } else {
      state.decrementY(state.yChannelStep)
    }
    state.setDragging(false)
  }
}

// A channel's range along an axis, as the value's space gives it.
function axisOf(state: ColorAreaState, channel: ColorChannel): Axis {
  const { maxValue, minValue, step } = state.value.getChannelRange(channel)
  return { max: maxValue, min: minValue, step }
}

/**
 * Two channels of a colour as a plane, with a handle where they meet. Its
 * state is React Stately's, as web's is: pass `value` with `onChange` to
 * control it, or `defaultValue`, as a CSS colour string or a `Color` from
 * `parseColor`, which this package re-exports.
 *
 * ```tsx
 * <ColorArea
 *   defaultValue="hsl(200, 100%, 50%)"
 *   xChannel="saturation"
 *   yChannel="lightness"
 * />
 * ```
 *
 * **`xChannel` and `yChannel` have to name channels the value's own space
 * has.** A hex or `rgb()` value is read as RGB, which has no saturation, so
 * naming one against it throws rather than converting. Pass `colorSpace` to
 * convert it, or give the value in the space you mean to work in.
 *
 * **Give `alpha` to a `ColorSlider` holding the same value, not to an axis.**
 * On an axis in RGB the plane leaves one of the colour channels out, and so
 * shows colours the value does not have while the handle shows the one it
 * does; in HSL the plane quietly draws saturation and lightness instead, as
 * React Aria's does. Neither says so.
 *
 * A press on the plane moves the handle there, and a drag carries it. A
 * screen reader adjusts each channel apart, through two halves of the
 * handle, each named by its channel. `style`, `ref` and `testID` land on the
 * square, whose width `style` sets. With a `testID`, the drag and the press
 * are registered with Gesture Handler as `<testID>-pan` and `<testID>-tap`,
 * which its `getByGestureTestId` finds in a test.
 *
 * Inside a `ColorPicker` it takes the picker's colour where it is given no
 * `value`, and reports a change to the picker before its own `onChange`.
 */
function ColorArea({
  'aria-label': ariaLabel,
  colorSpace,
  defaultValue,
  isDisabled = false,
  onChange,
  onChangeEnd,
  ref,
  style,
  testID,
  value,
  xChannel,
  yChannel,
}: ColorAreaProps) {
  const own = stylesOf(useTheme())
  const locale = useLocaleOf(undefined)
  const picked = usePickedColor(value, onChange)
  const state = useColorAreaState({
    colorSpace,
    defaultValue,
    isDisabled,
    onChange: picked.onChange,
    onChangeEnd,
    value: picked.value,
    xChannel,
    yChannel,
  })
  const [size, setSize] = useState<Size>({ height: 0, width: 0 })
  const { gesture, shown, sized } = usePlaneGesture({
    isDisabled,
    size,
    state,
    testID,
  })
  const seat = useSeatStyle(shown, sized)
  const { x, y } = state.getThumbPosition()
  const { channels } = state

  return (
    <View
      ref={ref}
      style={composeStyles<ViewStyle>(styles.root, style)}
      testID={testID}
    >
      <GestureHandlerRootView style={StyleSheet.absoluteFill}>
        <GestureDetector gesture={gesture}>
          <View onLayout={sizeTo(setSize)} style={StyleSheet.absoluteFill}>
            <View
              // Faded as one layer while disabled, as web's is: Android
              // otherwise fades each view under it on its own, and the plane
              // shows through the handle drawn over it.
              needsOffscreenAlphaCompositing={isDisabled}
              style={composeStyles<ViewStyle>(
                styles.layer,
                isDisabled ? own.disabled : undefined,
              )}
            >
              <View style={styles.layerInset}>
                <View style={own.plane}>
                  <Plane layers={layersOf(state)} />
                </View>
                <Animated.View
                  style={composeStyles<AnimatedStyle<ViewStyle>>(
                    styles.seat,
                    seat,
                  )}
                >
                  <ColorThumb
                    color={state.getDisplayColor()}
                    dragging={state.isDragging}
                  />
                </Animated.View>
              </View>
            </View>
            <View
              style={composeStyles<ViewStyle>(styles.frame, {
                start: insideOf(x, size.width),
                top: insideOf(y, size.height),
              })}
            >
              <Half
                axis="x"
                channel={channels.xChannel}
                isDisabled={isDisabled}
                label={ariaLabel}
                locale={locale}
                state={state}
              />
              <Half
                axis="y"
                channel={channels.yChannel}
                isDisabled={isDisabled}
                label={ariaLabel}
                locale={locale}
                state={state}
              />
            </View>
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  )
}

// A colour drawn as a stop: opaque, since a stop's opacity is its own.
function cssOf(color: Color) {
  return color.toFormat('rgb').withChannelValue('alpha', 1).toString('css')
}

// A colour fading out along an axis, keeping its colour as it goes.
function fadeOf(color: string): Fade[] {
  return [
    { color, offset: 0, opacity: 1 },
    { color, offset: 1, opacity: 0 },
  ]
}

// One channel's half of the handle's frame, which a screen reader adjusts.
function Half({
  axis,
  channel,
  isDisabled,
  label,
  locale,
  state,
}: {
  readonly axis: 'x' | 'y'
  readonly channel: ColorChannel
  readonly isDisabled: boolean
  readonly label: string | undefined
  readonly locale: string
  readonly state: ColorAreaState
}) {
  const color = state.value
  const name = color.getChannelName(channel, locale)
  const { maxValue, minValue } = color.getChannelRange(channel)

  return (
    <View
      accessibilityActions={ADJUSTABLE}
      accessible
      aria-disabled={isDisabled}
      aria-label={label === undefined ? name : `${label}, ${name}`}
      aria-valuemax={maxValue}
      aria-valuemin={minValue}
      aria-valuenow={color.getChannelValue(channel)}
      aria-valuetext={`${color.formatChannelValue(channel, locale)}, ${state
        .getDisplayColor()
        .getColorName(locale)}`}
      onAccessibilityAction={adjustOf(state, axis, isDisabled)}
      role="slider"
      style={styles.half}
    />
  )
}

// Where the handle's frame starts along an axis `length` long, centred on
// the fraction `at` of it as far as the plane's edges allow.
function insideOf(at: number, length: number) {
  return Math.max(0, Math.min(at * length - TARGET / 2, length - TARGET))
}

/**
 * Where a press at `fraction` of the way along an axis lands the handle, as
 * a fraction of it, worked out on the UI thread as React Stately's
 * `setColorFromPoint` works it out on the JavaScript one: the channel's value
 * there, snapped to a whole step from its least and held within its range.
 */
function landingOf({ max, min, step }: Axis, fraction: number) {
  'worklet'
  if (max <= min) {
    return 0
  }
  const value = min + Math.min(1, Math.max(0, fraction)) * (max - min)
  return (snapValueToStep(value, min, max, step) - min) / (max - min)
}

// React Aria's layers for the plane, from its useColorAreaGradient, bottom
// first rather than CSS's top first.
function layersOf(state: ColorAreaState): Layer[] {
  const { xChannel, yChannel, zChannel } = state.channels
  const space = state.value.getColorSpace()
  const zValue = state.value.getChannelValue(zChannel)

  if (space === 'rgb') {
    // The colour with the third channel's value and each axis's channel at
    // either end, and opaque, as the screened layers come out.
    const corner = (
      xEnd: 'maxValue' | 'minValue',
      yEnd: 'maxValue' | 'minValue',
    ) =>
      cssOf(
        parseColor(BLACK)
          .withChannelValue(zChannel, zValue)
          .withChannelValue(
            xChannel,
            state.value.getChannelRange(xChannel)[xEnd],
          )
          .withChannelValue(
            yChannel,
            state.value.getChannelRange(yChannel)[yEnd],
          ),
      )
    return [
      {
        axis: 'x',
        stops: rowOf(
          corner('minValue', 'minValue'),
          corner('maxValue', 'minValue'),
        ),
      },
      {
        axis: 'x',
        rising: true,
        stops: rowOf(
          corner('minValue', 'maxValue'),
          corner('maxValue', 'maxValue'),
        ),
      },
    ]
  }

  const base = parseColor(
    space === 'hsl' ? 'hsl(0, 100%, 50%)' : 'hsb(0, 100%, 100%)',
  ).withChannelValue(zChannel, zValue)
  const layers: Layer[] = zChannel === 'hue' ? [{ color: cssOf(base) }] : []
  for (const channel of state.value.getColorChannels()) {
    if (channel !== zChannel) {
      layers.push({
        axis: channel === xChannel ? 'x' : 'y',
        stops: stopsOf(channel, base),
      })
    }
  }
  return layers
}

// The plane's layers, painted bottom first, each filling the square.
function Plane({ layers }: { readonly layers: readonly Layer[] }) {
  // A gradient is found by its id, which has to be unique in the page under
  // React Native Web, as the chequer's pattern is.
  const id = `plane${useId()}`
  const reversed = I18nManager.isRTL

  return (
    <Svg {...HIDDEN} height="100%" style={StyleSheet.absoluteFill} width="100%">
      <Defs>
        {layers.some((layer) => 'rising' in layer && layer.rising) ? (
          <>
            {/* How far up the plane a rising layer shows: none of it along the
            bottom and all of it along the top, as a mask's luminance. */}
            <LinearGradient id={`${id}-rise`} x1={0} x2={0} y1={1} y2={0}>
              <Stop offset={0} stopColor={BLACK} />
              <Stop offset={1} stopColor={WHITE} />
            </LinearGradient>
            <Mask id={`${id}-mask`}>
              <Rect fill={`url(#${id}-rise)`} height="100%" width="100%" />
            </Mask>
          </>
        ) : null}
        {layers.map((layer, index) =>
          'stops' in layer ? (
            <LinearGradient
              id={`${id}-${index}`}
              // oxlint-disable-next-line react/no-array-index-key -- a layer's place is its identity
              key={index}
              x1={layer.axis === 'x' && reversed ? 1 : 0}
              x2={layer.axis === 'y' || reversed ? 0 : 1}
              y1={layer.axis === 'y' ? 1 : 0}
              y2={0}
            >
              {layer.stops.map((stop) => (
                <Stop
                  key={`${stop.offset}${stop.color}`}
                  offset={stop.offset}
                  stopColor={stop.color}
                  stopOpacity={stop.opacity}
                />
              ))}
            </LinearGradient>
          ) : null,
        )}
      </Defs>
      {layers.map((layer, index) => (
        <Rect
          fill={'stops' in layer ? `url(#${id}-${index})` : layer.color}
          height="100%"
          // oxlint-disable-next-line react/no-array-index-key -- as above
          key={index}
          mask={
            'rising' in layer && layer.rising ? `url(#${id}-mask)` : undefined
          }
          width="100%"
        />
      ))}
    </Svg>
  )
}

function rowOf(start: string, end: string): Fade[] {
  return [
    { color: start, offset: 0, opacity: 1 },
    { color: end, offset: 1, opacity: 1 },
  ]
}

// Keeps the plane's size as it is laid out.
function sizeTo(set: (size: Size) => void) {
  return ({ nativeEvent }: LayoutChangeEvent) => {
    set({ height: nativeEvent.layout.height, width: nativeEvent.layout.width })
  }
}

// A channel's gradient in HSL or HSB, as React Aria writes each.
function stopsOf(channel: ColorChannel, base: Color): Fade[] {
  if (channel === 'hue') {
    return HUES.map((hue, index) => ({
      color: cssOf(base.withChannelValue('hue', hue)),
      offset: index / (HUES.length - 1),
      opacity: 1,
    }))
  }
  if (channel === 'saturation') {
    return fadeOf(cssOf(base.withChannelValue('saturation', 0)))
  }
  if (channel === 'lightness') {
    // Black, transparent and white: two fades meeting at the middle.
    return [
      { color: BLACK, offset: 0, opacity: 1 },
      { color: BLACK, offset: 0.5, opacity: 0 },
      { color: WHITE, offset: 0.5, opacity: 0 },
      { color: WHITE, offset: 1, opacity: 1 },
    ]
  }
  // Brightness, the one channel left in HSB.
  return fadeOf(BLACK)
}

/**
 * The plane's pan and tap. Each reads a press's place as a fraction of the
 * way across the plane, from the start, and down it, and sets both channels
 * there. The pan holds the plane as dragged until it lets go, which is what
 * lifts the handle and what `onChangeEnd` waits for; the tap moves it and
 * lets it go at once.
 *
 * Both run on the UI thread. Where the handle is drawn is `shown`, a shared
 * value the gesture writes as the finger moves, landing on the step of each
 * channel React Stately would, so the handle follows the finger even while
 * the JavaScript thread is busy. Only a move to another place is handed to
 * the JavaScript thread, through `scheduleOnRN`, which sets React Stately's
 * state and so calls `onChange`; holding and letting go of the plane are
 * handed over the same way. Once a render has the state with the plane let
 * go, its place is written back to `shown`, unless a drag or a tap has
 * begun since, so a colour set any other way, by a screen reader or a
 * controlled `value`, moves the handle too.
 *
 * One move is in flight at a time. While the JavaScript thread has not run
 * the last one handed over, a move to another place is kept as `pending`
 * rather than queued, and once that move has run the UI thread hands over
 * the latest place kept, if there is one. So after the JavaScript thread has
 * been busy, React catches up with one move rather than a queue of every
 * place the finger passed. Holding, letting go and the tap are handed over
 * whatever is in flight, and letting go carries the place still kept, so
 * `onChangeEnd` has the place the finger left.
 *
 * The gesture is memoised over what configures it, and its JavaScript side
 * reads the state of the latest render through `useLatest`, so the renders a
 * drag causes do not rebuild it.
 */
function usePlaneGesture({
  isDisabled,
  size,
  state,
  testID,
}: {
  readonly isDisabled: boolean
  readonly size: Size
  readonly state: ColorAreaState
  readonly testID: string | undefined
}) {
  const { xChannel, yChannel } = state.channels
  const nextAxes = { x: axisOf(state, xChannel), y: axisOf(state, yChannel) }
  const nextShown = state.getThumbPosition()
  const settled = !state.isDragging
  // Whether the UI thread holds the place, through a pan or a tap the
  // JavaScript thread has not taken yet, and whether the pan holds the plane.
  const dragging = useSharedValue(false)
  const panning = useSharedValue(false)
  // The place the handle last landed on, whether a move to a press there is
  // in flight to the JavaScript thread, and the press kept while it is.
  const sent = useSharedValue<Point>({ x: -1, y: -1 })
  const inFlight = useSharedValue(false)
  const pending = useSharedValue<null | Point>(null)
  const axes = useSharedValue(nextAxes)
  const shown = useSharedValue<Point>(nextShown)
  const sized = useSharedValue<Size>(size)
  const latest = useLatest({ state })
  const rtl = I18nManager.isRTL

  useLayoutEffect(() => {
    axes.set(nextAxes)
    sized.set(size)
    if (settled) {
      scheduleOnUI(() => {
        'worklet'
        if (!dragging.get()) {
          shown.set(nextShown)
        }
      })
    }
  })

  const gesture = useMemo(() => {
    // A press's place as fractions of the way across the plane, from the
    // start, and down it, or null before the plane has a size to read it
    // against. A press past an edge reads past it, which landing clamps.
    function pointAt(x: number, y: number): null | Point {
      'worklet'
      const { height, width } = sized.get()
      if (width <= 0 || height <= 0) {
        return null
      }
      const across = x / width
      return { x: rtl ? 1 - across : across, y: y / height }
    }

    // Draws the handle where a press at `point` lands it, and says whether
    // that is a place it was not handed to the JavaScript thread at.
    function place(point: Point) {
      'worklet'
      const { x, y } = axes.get()
      const landed = {
        x: landingOf(x, point.x),
        y: 1 - landingOf(y, 1 - point.y),
      }
      shown.set(landed)
      const last = sent.get()
      const moved = landed.x !== last.x || landed.y !== last.y
      sent.set(landed)
      return moved
    }

    function grab(x: number, y: number) {
      const { state: now } = latest.get()
      now.setDragging(true)
      now.setColorFromPoint(x, y)
    }

    // Once a move has run, hands over the press kept while it was in flight,
    // if the pan still holds the plane, or says none is in flight.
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
      latest.get().state.setColorFromPoint(x, y)
      scheduleOnUI(settle)
    }

    function release(rest: null | Point) {
      const { state: now } = latest.get()
      if (rest !== null) {
        now.setColorFromPoint(rest.x, rest.y)
      }
      now.setDragging(false)
    }

    function jump(x: number, y: number) {
      const { state: now } = latest.get()
      now.setDragging(true)
      now.setColorFromPoint(x, y)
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
      .onStart(({ x, y }) => {
        'worklet'
        const point = pointAt(x, y)
        if (point === null) {
          return
        }
        dragging.set(true)
        panning.set(true)
        sent.set({ x: -1, y: -1 })
        inFlight.set(false)
        pending.set(null)
        place(point)
        scheduleOnRN(grab, point.x, point.y)
      })
      .onUpdate(({ x, y }) => {
        'worklet'
        const point = pointAt(x, y)
        if (!panning.get() || point === null || !place(point)) {
          return
        }
        if (inFlight.get()) {
          pending.set(point)
        } else {
          inFlight.set(true)
          scheduleOnRN(move, point.x, point.y)
        }
      })
      // A pan the tap beat never started, and holds nothing to let go.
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
        const point = pointAt(x, y)
        if (!success || point === null) {
          return
        }
        // Held until the JavaScript thread has taken the tap, so a render
        // before then does not write the old place back.
        dragging.set(true)
        sent.set({ x: -1, y: -1 })
        place(point)
        scheduleOnRN(jump, point.x, point.y)
      })

    // oxlint-disable-next-line react/capitalized-calls, typescript/no-deprecated -- as above
    return Gesture.Race(
      testID === undefined ? pan : pan.withTestId(`${testID}-pan`),
      testID === undefined ? tap : tap.withTestId(`${testID}-tap`),
    )
  }, [
    axes,
    dragging,
    inFlight,
    isDisabled,
    latest,
    panning,
    pending,
    rtl,
    sent,
    shown,
    sized,
    testID,
  ])

  return { gesture, shown, sized }
}

/**
 * Where the handle is drawn, read from `shown` on the UI thread: translated
 * from the plane's start and top corner by the fractions it holds of the
 * plane's size, leftwards under a right-to-left layout, where the start is
 * the right. Hidden until the plane has a size, so it is never drawn at the
 * corner before it is laid out.
 */
function useSeatStyle(shown: SharedValue<Point>, sized: SharedValue<Size>) {
  const rtl = I18nManager.isRTL

  return useAnimatedStyle(() => {
    'worklet'
    const { height, width } = sized.get()
    const { x, y } = shown.get()
    return {
      opacity: width > 0 && height > 0 ? 1 : 0,
      transform: [
        { translateX: (rtl ? -x : x) * width },
        { translateY: y * height },
      ],
    }
  })
}

export { ColorArea }
export type { ColorAreaProps }
