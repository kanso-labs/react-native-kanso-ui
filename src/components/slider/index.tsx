import type { ComponentRef, ReactNode, Ref } from 'react'
import type { FocusEvent, StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { AnimatedStyle, SharedValue } from 'react-native-reanimated'
import type { SliderState } from 'react-stately/useSliderState'

import { NumberFormatter } from '@internationalized/number'
import { useState } from 'react'
import {
  I18nManager,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'
import {
  GestureDetector,
  GestureHandlerRootView,
} from 'react-native-gesture-handler'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'
import { useSliderState } from 'react-stately/useSliderState'

import { warnDeprecated } from '../../deprecation'
import { useLocaleOf } from '../../i18n/provider'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { TARGET_SIZE } from '../../press'
import { stylesOf as pressStylesOf } from '../../press/styles'
import {
  ADJUSTABLE,
  adjustOf,
  keysOf,
  lengthTo,
  percentOf,
  seats,
  useSeatStyle,
  useTrackGesture,
} from '../../slider'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle, nativeWeight, useTypeRole } from '../../typography/roles'

// Kanso's Slider page (`k-slider`), as kanso-ui's Slider draws it. A head row
// holds the label, Kanso's legend, `t-label` in `ink-muted`, at its start, and
// the value at its end, in the mono face at 14dp and weight 500 in `ink`,
// always shown, since Kanso's page says the value should never be hidden.
// Under it, 8dp down, a 6dp track with 3dp corners: the part up to the thumb
// in `accent`, the one place Kanso's selection family lets a product's accent
// in, and the rest in `container`. The thumb is a 24dp `ink` circle in a 3dp
// `kanso-surface` ring, raised by `shadow-kanso-1`, centred in a 48dp strip
// that is the slider's press target. A range is the same track with two
// thumbs and the accent between them, and its value reads as both ends.
//
// The thumb's states lay `ink` round it in Material Design's 40dp state
// layer, which Kanso's states guide keeps, as a halo 8dp wide: Kanso's 10%
// for a keyboard's focus and 12% while it is dragged. The focus ring is
// Kanso's, 2dp of `focus-ring` 2dp outside the thumb. That departs from
// Kanso's page, whose ring goes round the whole 48dp row, as web's does: on
// the thumb it says which of a range's two thumbs has focus, which a ring
// round the row cannot. Material Design's expressive press is kept, as the
// owner asks, in Kanso's form: the thumb grows to 28dp while it is dragged,
// over `durationShort2` on the standard curve, and at once under reduced
// motion. A thumb has no hover layer: React Native hands a view no hover,
// and the thumb is no `Pressable`.
//
// Disabled, the accent part and the thumb drop to `ink` at Kanso's 38%, and
// the rest of the track to `ink` at 12%. The value drops to `ink-muted`
// rather than to 38%: it is text a reader may still want, and `ink-muted`
// holds 4.5:1 on the page while still reading quieter than `ink`.
//
// `showStops` keeps Material Design's stops: a 4dp dot at every step, in
// `on-accent` on the accent part and `ink-muted` on the rest, so the reader
// can see where the thumb can land, the two at the ends centred in the
// track's round ends. Without it the track draws no dot.
//
// Two things Material Design had and Kanso does not keep working,
// deprecated, and warn once in development. `size` past `xs` drew a thicker
// track, up to 96dp; Kanso's slider has one size, and every `size` draws it.
// `icon` drew an icon inset in a thick track's active part, which a 6dp track
// has no room for, so it is not drawn. The value indicator that rose over the
// thumb while it moved is gone too, since the value is always in the head
// row.
//
// **The state is React Stately's `useSliderState`**, the one web's React Aria
// keeps, with a `NumberFormatter` in the provider's locale, so the steps, the
// thumbs of a range keeping their order and what each thumb reads as behave
// as they do on web.
//
// **A press on the track moves the thumb nearest it there.** Gesture
// Handler's pan takes a drag once it has moved 10dp along the track, and its
// tap a press that moved less, so a slider inside a scroll view still lets a
// drag across the track's axis scroll it. The pan follows the finger from
// where it took over, and `onChangeEnd` comes once, when it lets go. The
// drag and the press run on the UI thread, and the thumbs and the accent part
// are placed from a shared value they write, landing on the step React
// Stately would, so they keep up with the finger while the JavaScript thread
// is busy; the value, `onChange` and the head row follow from React's render
// as each move lands on another step. Dragging is never the
// only way, as Kanso's page asks: a press on the track moves the thumb there,
// and a screen reader's actions and the keys step it.
//
// **Each thumb is an adjustable control to a screen reader**, named by its
// entry in `thumbLabels` and then the slider's label, as React Aria names a
// range's thumbs, with its value in the formatter's words and an increment
// and a decrement action that move it a step. The head row is hidden from a
// screen reader, since every thumb already says what it holds.
//
// **Under React Native Web a thumb is a Tab stop** and takes the keys React
// Aria's does: the arrows by a step, Page Up and Page Down by React Stately's
// larger step, and Home and End to its ends, which `keysOf` in src/slider
// reads. Focused from the keyboard, which `:focus-visible` says, it draws its
// focus layer and Kanso's ring. Its frame keeps the browser's own ring off,
// since the thumb draws one. A disabled thumb is no Tab stop. iOS and Android
// keep the screen reader's actions alone.
//
// Vertical, the same parts run up the track, with the accent part rising from
// the bottom, under the same head row.
//
// Under a right-to-left layout the track's start is its right end, as web's
// is: the parts are placed from their logical edges, and a press reads its
// place from the right.

// An element a selector can be matched against, as a browser hands one.
type Matchable = { readonly matches: (selector: string) => boolean }

type SliderProps = {
  /**
   * The slider's name for a screen reader, when no `label` is drawn: a
   * slider that a row labels some other way leaves `label` out and passes
   * this instead.
   */
  readonly 'aria-label'?: string
  /** The value the slider starts at, when it keeps its own. */
  readonly defaultValue?: number | number[]
  /**
   * How the value reads, in the head row and to a screen reader, in the
   * provider's locale. Give it the unit, so the value says "25 min" rather
   * than "25".
   */
  readonly formatOptions?: Intl.NumberFormatOptions
  /**
   * Material Design's inset icon, which Kanso's 6dp track has no room for,
   * so nothing is drawn, and it warns in development.
   * @deprecated Name what the slider sets in `label` instead.
   */
  readonly icon?: ReactNode
  /**
   * Draws the slider disabled, and takes no presses, drags or screen reader
   * actions.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * What the slider sets. A slider that a row labels some other way leaves
   * it out and passes `aria-label` instead.
   */
  readonly label?: string
  /**
   * The largest value.
   * @default 100
   */
  readonly maxValue?: number
  /**
   * The smallest value.
   * @default 0
   */
  readonly minValue?: number
  /** Called with the value as it moves. */
  readonly onChange?: (value: number | number[]) => void
  /** Called with the value once a drag, a press or an action has ended. */
  readonly onChangeEnd?: (value: number | number[]) => void
  /**
   * Along which axis the thumb moves. A vertical slider is 240dp tall until
   * `style` says otherwise.
   * @default 'horizontal'
   */
  readonly orientation?: 'horizontal' | 'vertical'
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * A stop at every step, Material Design's stops configuration, so the
   * reader can see where the thumb can land. Meant for a slider with a
   * handful of steps: each stop is a 4dp dot, and a fine step draws a crowd
   * of them.
   * @default false
   */
  readonly showStops?: boolean
  /**
   * Deprecated: Kanso's slider has one size, a 6dp track in a 48dp strip
   * with a 24dp thumb, which every `size` draws. `sm`, `md`, `lg` and `xl`
   * warn in development; leave it out.
   * @default 'xs'
   */
  readonly size?: SliderSize
  /**
   * The distance between two values the thumb can land on.
   * @default 1
   */
  readonly step?: number
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * A name for each thumb of a range slider, in order, since two thumbs
   * named by the same label cannot be told apart.
   */
  readonly thumbLabels?: readonly string[]
  /**
   * The value, for a call site holding it itself with `onChange`: a number
   * for one thumb, or an array of numbers for a thumb each.
   */
  readonly value?: number | number[]
}

/** The sizes Material Design's slider took, all drawn at Kanso's one size. */
type SliderSize = 'lg' | 'md' | 'sm' | 'xl' | 'xs'

// What a thumb's element is handed under React Native Web: its focus and
// blur, its keys, and its place in the tab order.
type WebHandleProps = {
  readonly onBlur: () => void
  readonly onFocus: (event: FocusEvent) => void
  readonly onKeyDown: ReturnType<typeof keysOf>
  readonly tabIndex: -1 | 0
}

// Kanso's measurements, which are constants of the component rather than
// steps of the consumer's spacing scale, as on web: the track and its corner,
// the thumb, its ring and its dragged size, the 40dp state layer round it, a
// stop, and the 48dp strip the thumbs are placed along.
const TRACK = 6
const TRACK_CORNER = TRACK / 2
const THUMB = 24
const THUMB_DRAGGED = 28
const THUMB_RING = 3
const HALO = 40
const STOP = 4
const STRIP = TARGET_SIZE
/** A vertical slider's height when the call site gives it none. */
const VERTICAL_HEIGHT = 240

// Between a range's two values in the head row, as React Aria's output joins
// them on web.
const RANGE_JOIN = ' – '

// The track's own part, the whole of its length.
const WHOLE: Part = { active: false, end: 0, name: 'track', start: 0 }

// Hoisted so a slider without stops hands its stops one stable array, which
// is what react-perf's no-new-array-as-prop is after.
const NO_STEPS: readonly number[] = []

const styles = StyleSheet.create({
  // The accent part, a plain strip across the track, its ends placed by
  // `useActiveEnds`.
  accent: {
    bottom: 0,
    position: 'absolute',
    top: 0,
  },
  accentVertical: {
    end: 0,
    position: 'absolute',
    start: 0,
  },
  // What a press is read along: the whole of the track's strip.
  area: {
    flexGrow: 1,
  },
  // A thumb's frame under React Native Web, which takes focus while the
  // thumb in it draws the ring: solid as well as no width, since a browser's
  // own ring is the `auto` style, which ignores the width.
  frameUnringed: {
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  // The 40dp state layer, centred on the thumb by its frame, behind it.
  halo: {
    height: HALO,
    position: 'absolute',
    width: HALO,
  },
  // The label at the start, the value at the end, on one baseline.
  head: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // The track, placed along the strip from its logical edges, clipping the
  // accent part inside it to its round ends.
  part: {
    overflow: 'hidden',
    position: 'absolute',
  },
  // A slider fills the width it is given, as web's does.
  root: {
    width: '100%',
  },
  // A vertical slider needs a height to run along; this is the one a call
  // site gets without asking, and `style` sets another.
  rootVertical: {
    height: VERTICAL_HEIGHT,
  },
  // A stop: 4dp, centred across the track.
  stop: {
    height: STOP,
    position: 'absolute',
    width: STOP,
  },
  thumb: {
    borderWidth: THUMB_RING,
  },
  // The value takes the room it needs, and the label what is left.
  value: {
    flexShrink: 0,
  },
})

const stylesOf = themedStyles(
  ({ colors, radii, shadows, spacing, stateLayerOpacity, typography }) => {
    const disabledContent = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )

    return StyleSheet.create({
      active: {
        backgroundColor: colors.accent,
      },
      activeDisabled: {
        backgroundColor: disabledContent,
      },
      halo: {
        backgroundColor: colors.ink,
        borderRadius: radii.circle,
      },
      // At least `kanso-sm` between the label and the value.
      head: {
        columnGap: spacing.kansoSm,
      },
      inactive: {
        backgroundColor: colors.container,
      },
      inactiveDisabled: {
        backgroundColor: withOpacity(
          colors.ink,
          stateLayerOpacity.kansoDisabledContainer,
        ),
      },
      // Kanso's legend: `t-label` in `ink-muted`.
      label: {
        color: colors.inkMuted,
        flexShrink: 1,
      },
      root: {
        gap: spacing.kansoSm,
      },
      stop: {
        backgroundColor: colors.inkMuted,
        borderRadius: radii.circle,
      },
      // A stop on the accent part.
      stopActive: {
        backgroundColor: colors.onAccent,
      },
      stopActiveDisabled: {
        backgroundColor: colors.kansoSurface,
      },
      stopDisabled: {
        backgroundColor: disabledContent,
      },
      thumb: {
        backgroundColor: colors.ink,
        borderColor: colors.kansoSurface,
        borderRadius: radii.circle,
        boxShadow: shadows.kanso1,
      },
      thumbDisabled: {
        backgroundColor: disabledContent,
        boxShadow: 'none',
      },
      // The value: mono, `t-body-small`'s 14 on 20, at weight 500, in `ink`.
      value: {
        color: colors.ink,
        fontSize: typography.tBodySmallSize,
        fontWeight: nativeWeight(typography.weightMedium),
        lineHeight: typography.tBodySmallLineHeight,
      },
      valueDisabled: {
        color: colors.inkMuted,
      },
    })
  },
)

/** One end of a part, as a fraction of the track's length from that end. */
type Part = {
  readonly active: boolean
  readonly end: number
  readonly name: 'active' | 'track'
  readonly start: number
}

// Where a part's ends lie along the track, each on a logical edge, so a
// right-to-left layout starts the track from the right.
function endsOf({ end, start }: Part, vertical: boolean): ViewStyle {
  return vertical
    ? { bottom: percentOf(start), top: percentOf(end) }
    : { end: percentOf(end), start: percentOf(start) }
}

// Whether focus came from the keyboard, read off the element React Native
// Web hands a focus event, which a browser matches against `:focus-visible`.
// React Native types the target as a node of its own, so the element is
// recognised by what it can do.
function focusVisibleOn(target: unknown): boolean {
  return isMatchable(target) && target.matches(':focus-visible')
}

// One thumb: the frame a screen reader adjusts, the state layer round the
// thumb, and the thumb.
function Handle({
  index,
  length,
  name,
  shown,
  state,
  vertical,
}: {
  readonly index: number
  readonly length: number
  readonly name: string | undefined
  readonly shown: SharedValue<readonly number[]>
  readonly state: SliderState
  readonly vertical: boolean
}) {
  const theme = useTheme()
  const seat = useSeatStyle(shown, index, vertical, length)
  const own = stylesOf(theme)
  // Whether the thumb has focus from the keyboard, under React Native Web.
  const [focusVisible, setFocusVisible] = useState(false)
  const ringed = focusVisible && !state.isDisabled
  const dragged = state.isThumbDragging(index) && !state.isDisabled
  const growth = useThumbMotion(dragged)
  const layer = dragged
    ? theme.stateLayerOpacity.kansoPressed
    : ringed
      ? theme.stateLayerOpacity.kansoFocus
      : 0

  return (
    <Animated.View
      {...(Platform.OS === 'web'
        ? webHandleOf(state, index, setFocusVisible)
        : undefined)}
      accessibilityActions={ADJUSTABLE}
      accessible
      aria-disabled={state.isDisabled}
      aria-label={name}
      aria-valuemax={state.getThumbMaxValue(index)}
      aria-valuemin={state.getThumbMinValue(index)}
      aria-valuenow={state.getThumbValue(index)}
      aria-valuetext={state.getThumbValueLabel(index)}
      onAccessibilityAction={adjustOf(state, index)}
      role="slider"
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        vertical ? seats.seatVertical : seats.seat,
        seat,
        Platform.OS === 'web' ? styles.frameUnringed : undefined,
      )}
    >
      <View
        style={composeStyles<ViewStyle>(styles.halo, own.halo, {
          opacity: layer,
        })}
      />
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.thumb,
          own.thumb,
          state.isDisabled ? own.thumbDisabled : undefined,
          ringed ? pressStylesOf(theme).kansoRing : undefined,
          growth,
        )}
      />
    </Animated.View>
  )
}

// The head row: the label at the start, and the value at the end, both ends
// of a range, hidden from a screen reader, which hears both from the thumbs.
function Head({
  label,
  state,
}: {
  readonly label: string | undefined
  readonly state: SliderState
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const labelRole = useTypeRole('tLabel')
  const mono = useFontFamily(
    theme.typography.fontFamilyMono,
    theme.typography.weightMedium,
  )
  const value = state.values
    .map((_, index) => state.getThumbValueLabel(index))
    .join(RANGE_JOIN)

  return (
    <View aria-hidden style={composeStyles<ViewStyle>(styles.head, own.head)}>
      <NativeText style={composeStyles<TextStyle>(labelRole, own.label)}>
        {label}
      </NativeText>
      <NativeText
        numberOfLines={1}
        style={composeStyles<TextStyle>(
          styles.value,
          own.value,
          familyStyle(mono),
          state.isDisabled ? own.valueDisabled : undefined,
        )}
      >
        {value}
      </NativeText>
    </View>
  )
}

// Whether a focus event's target is an element a selector can be matched
// against, as a browser's is.
function isMatchable(target: unknown): target is Matchable {
  return (
    typeof target === 'object' &&
    target !== null &&
    'matches' in target &&
    typeof target.matches === 'function'
  )
}

// A thumb's name: its own in a range, then the slider's, as React Aria joins
// them on web.
function nameOf(own: string | undefined, group: string | undefined) {
  const words = [own, group].filter((each) => each !== undefined && each !== '')
  return words.length === 0 ? undefined : words.join(' ')
}

function partColourOf(
  own: ReturnType<typeof stylesOf>,
  active: boolean,
  isDisabled: boolean,
) {
  if (active) {
    return isDisabled ? own.activeDisabled : own.active
  }
  return isDisabled ? own.inactiveDisabled : own.inactive
}

// The track's parts: the whole of it in `container`, and over it the accent
// part, from the start up to the thumb, or between a range's two thumbs. The
// accent part's ends meet the thumbs under their centres, which the thumbs
// cover.
function partsOf(state: SliderState): Part[] {
  const fractions = state.values.map((_, index) => state.getThumbPercent(index))
  const first = fractions[0] ?? 0
  const last = fractions.at(-1) ?? 0
  const range = fractions.length > 1

  return [
    { active: false, end: 0, name: 'track', start: 0 },
    {
      active: true,
      end: 1 - last,
      name: 'active',
      start: range ? first : 0,
    },
  ]
}

// A part centred across the strip, its ends placed by `endsOf` or, for the
// accent part, by `useActiveEnds`.
function placementOf(vertical: boolean): ViewStyle {
  const across = (STRIP - TRACK) / 2
  return vertical
    ? { borderRadius: TRACK_CORNER, start: across, width: TRACK }
    : { borderRadius: TRACK_CORNER, height: TRACK, top: across }
}

/**
 * A slider for one value, or for a range when the value is an array. Its
 * state is React Stately's, as web's is: pass `value` with `onChange` to
 * control it, or `defaultValue` to let it keep its own, with `minValue`,
 * `maxValue` and `step` to shape it and `formatOptions` to say how it reads.
 *
 * ```tsx
 * <Slider defaultValue={40} label="Label" />
 * ```
 *
 * The value is always shown at the end of the head row, beside the label. A
 * press on the track moves the nearest thumb there, and a drag carries it. A
 * screen reader hears each thumb as an adjustable control named by the
 * label, which it moves a step at a time. `style`, `ref` and `testID` land on
 * the slider as a whole, which is the view a layout positions and the one
 * that gives a vertical slider its height. With a `testID`, the drag and the
 * press are registered with Gesture Handler as `<testID>-pan` and
 * `<testID>-tap`, which its `getByGestureTestId` finds in a test.
 */
function Slider({
  'aria-label': ariaLabel,
  defaultValue,
  formatOptions,
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn and to keep the deprecated prop working
  icon,
  isDisabled = false,
  label,
  maxValue,
  minValue,
  onChange,
  onChangeEnd,
  orientation = 'horizontal',
  ref,
  showStops = false,
  size = 'xs',
  step,
  style,
  testID,
  thumbLabels,
  value,
}: SliderProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const locale = useLocaleOf(undefined)
  const state = useSliderState<number | number[]>({
    defaultValue,
    isDisabled,
    maxValue,
    minValue,
    numberFormatter: new NumberFormatter(locale, formatOptions),
    onChange,
    onChangeEnd,
    orientation,
    step,
    value,
  })
  // The track's length along its axis, which a press is read against and
  // the stops are placed by.
  const [length, setLength] = useState(0)
  const vertical = orientation === 'vertical'
  const { gesture, shown } = useTrackGesture({
    isDisabled,
    length,
    state,
    testID,
    vertical,
  })
  const activeEnds = useActiveEnds(shown, vertical, length)

  if (size !== 'xs') {
    warnDeprecated(
      'Slider',
      `size="${size}"`,
      "draws Kanso's one size. Leave `size` out",
    )
  }
  if (icon !== undefined && icon !== null) {
    warnDeprecated(
      'Slider',
      'icon',
      'draws nothing, since a 6dp track has no room for it. Name what the slider sets in `label`',
    )
  }

  const parts = partsOf(state)
  const steps = showStops ? stepsOf(state) : NO_STEPS
  const group = label ?? ariaLabel

  return (
    <View
      ref={ref}
      style={composeStyles<ViewStyle>(
        styles.root,
        vertical ? styles.rootVertical : undefined,
        own.root,
        style,
      )}
      testID={testID}
    >
      <Head label={label} state={state} />
      <GestureHandlerRootView style={stripOf(vertical)}>
        <GestureDetector gesture={gesture}>
          <View onLayout={lengthTo(setLength, vertical)} style={styles.area}>
            <View
              style={composeStyles<ViewStyle>(
                styles.part,
                partColourOf(own, false, isDisabled),
                placementOf(vertical),
                endsOf(WHOLE, vertical),
              )}
            >
              <Animated.View
                style={composeStyles<AnimatedStyle<ViewStyle>>(
                  vertical ? styles.accentVertical : styles.accent,
                  partColourOf(own, true, isDisabled),
                  activeEnds,
                )}
              />
            </View>
            {showStops ? (
              <Stops
                isDisabled={isDisabled}
                length={length}
                parts={parts}
                steps={steps}
                vertical={vertical}
              />
            ) : null}
            {state.values.map((_, index) => (
              <Handle
                index={index}
                // oxlint-disable-next-line react/no-array-index-key -- a thumb's position is its identity
                key={index}
                length={length}
                name={nameOf(thumbLabels?.[index], group)}
                shown={shown}
                state={state}
                vertical={vertical}
              />
            ))}
          </View>
        </GestureDetector>
      </GestureHandlerRootView>
    </View>
  )
}

// The fractions of the way along the track that a step lands on, ends left
// out: those are drawn as the end stops, centred in the track's round ends.
function stepsOf(state: SliderState) {
  const min = state.getThumbMinValue(0)
  const max = state.getThumbMaxValue(state.values.length - 1)
  const fractions: number[] = []
  if (state.step <= 0) {
    return fractions
  }
  for (let index = 1; min + index * state.step < max; index++) {
    fractions.push(state.getValuePercent(min + index * state.step))
  }
  return fractions
}

function stopColourOf(
  own: ReturnType<typeof stylesOf>,
  active: boolean,
  isDisabled: boolean,
) {
  if (active) {
    return isDisabled ? own.stopActiveDisabled : own.stopActive
  }
  return isDisabled ? own.stopDisabled : undefined
}

// A stop's place along the track: `offset` dp from its start, or from its
// bottom when vertical, centred across the strip.
function stopPlaceOf(vertical: boolean, offset: number): ViewStyle {
  const across = (STRIP - STOP) / 2
  return vertical
    ? { bottom: offset, start: across }
    : { start: offset, top: across }
}

// A stop at every step, and one centred in each of the track's round ends,
// coloured by whether the accent part reaches it. The steps inside are placed
// by the track's measured length, so they wait for the first layout.
function Stops({
  isDisabled,
  length,
  parts,
  steps,
  vertical,
}: {
  readonly isDisabled: boolean
  readonly length: number
  readonly parts: readonly Part[]
  readonly steps: readonly number[]
  readonly vertical: boolean
}) {
  const own = stylesOf(useTheme())
  const accent = parts.find((part) => part.active)
  const from = accent?.start ?? 0
  const to = 1 - (accent?.end ?? 1)
  const inset = (TRACK - STOP) / 2
  const places = [
    { at: 0, offset: inset },
    ...(length > 0
      ? steps.map((fraction) => ({
          at: fraction,
          offset: fraction * length - STOP / 2,
        }))
      : []),
    ...(length > 0 ? [{ at: 1, offset: length - inset - STOP }] : []),
  ]

  return (
    <>
      {places.map(({ at, offset }) => (
        <View
          key={at}
          style={composeStyles<ViewStyle>(
            styles.stop,
            own.stop,
            stopColourOf(own, at >= from && at <= to && to > from, isDisabled),
            stopPlaceOf(vertical, offset),
          )}
        />
      ))}
    </>
  )
}

// The strip the thumbs are placed along, so a press anywhere on it lands on
// the slider: Gesture Handler's root view, sized to the 48dp strip rather
// than to the screen it fills by default.
function stripOf(vertical: boolean): ViewStyle {
  return vertical
    ? { flexGrow: 1, minHeight: 0, width: STRIP }
    : { height: STRIP }
}

// Where the accent part's ends lie, from the handles as they are drawn, so
// the part follows a drag on the UI thread with them: from the start up to
// the handle, or between a range's two handles.
//
// Once the track's `length` is measured, the part keeps the track's whole
// length and a scale along it narrows it to its share, with a translation
// that centres it between its ends. Neither is a layout change, so a React
// commit does not pause them. The part has no corners of its own: the
// track's round ends clip its start, and the thumbs cover the ends that meet
// them. A translation is not mirrored under a right-to-left layout, so it
// runs the other way there. Before the first layout the ends are placed by a
// share of the track instead.
function useActiveEnds(
  shown: SharedValue<readonly number[]>,
  vertical: boolean,
  length: number,
) {
  const direction = I18nManager.isRTL ? -1 : 1
  return useAnimatedStyle(() => {
    'worklet'
    const fractions = shown.get()
    const first = fractions.length > 1 ? (fractions[0] ?? 0) : 0
    const last = fractions[fractions.length - 1] ?? 0
    const measured = length > 0
    const start = measured ? 0 : `${first * 100}%`
    const end = measured ? 0 : `${(1 - last) * 100}%`
    const share = measured ? last - first : 1
    const off = measured ? ((first + last) / 2 - 0.5) * length : 0
    return vertical
      ? {
          bottom: start,
          top: end,
          transform: [{ translateY: -off }, { scaleY: share }],
        }
      : {
          end,
          start,
          transform: [{ translateX: off * direction }, { scaleX: share }],
        }
  })
}

// The thumb growing to 28dp while it is dragged, over the short2 duration on
// the standard curve, and at once under reduced motion.
function useThumbMotion(dragged: boolean) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const size = dragged ? THUMB_DRAGGED : THUMB
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }

  return useAnimatedStyle(() => {
    'worklet'
    const to = reduceMotion ? size : withTiming(size, timing)
    return { height: to, width: to }
  })
}

/**
 * What a thumb is handed under React Native Web: a Tab stop unless the
 * slider is disabled, the keys `keysOf` reads, and whether its focus came
 * from the keyboard, which a browser's `:focus-visible` says, as a link reads
 * it.
 */
function webHandleOf(
  state: SliderState,
  index: number,
  setFocusVisible: (shown: boolean) => void,
): WebHandleProps {
  return {
    onBlur: () => {
      setFocusVisible(false)
    },
    onFocus: (event) => {
      setFocusVisible(focusVisibleOn(event.currentTarget))
    },
    onKeyDown: keysOf(state, index),
    tabIndex: state.isDisabled ? -1 : 0,
  }
}

export { Slider }
export type { SliderProps, SliderSize }
