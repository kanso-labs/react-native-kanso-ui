import type { Ref } from 'react'
import type {
  GestureResponderEvent,
  HostInstance,
  LayoutChangeEvent,
  PressableProps,
} from 'react-native'
import type { SharedValue } from 'react-native-reanimated'

import { use, useCallback, useRef, useState } from 'react'
import { Platform, Pressable, StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import type { ResolvedTheme } from '../theme/scope'
import type { GroupCorners } from './group'
import type { DrawnSize } from './size'

import { FormContext } from '../form'
import { useReducedMotion, useReduceMotion } from '../motion'
import { refsOf } from '../ref'
import { useOpenLink } from '../router'
import { useTheme } from '../theme/scope'
import {
  ButtonSlotContext,
  ButtonTooltipContext,
  CriticalActionsContext,
} from './slots'

// What every button does past its own styles, shared by Button and
// IconButton as web's src/button is: the three forms a button takes, the
// toggle's state and how it is announced, what a press does after the call
// site's own `onPress`, a submit button's included, and what the slot it
// fills in an overlay adds to it, the corner that eases between shapes, and
// the metrics the two components take alike, since the two share
// their heights so that they line up in a row. What a pending button
// draws and says is ./pending.tsx, and what a ButtonGroup hands the buttons
// in it is ./group.ts.

/**
 * A plain button, a link, or a toggle, of which a call site writes exactly
 * one. Each form names the props of the other two as `never`, so a toggle
 * given `href` is a compile error rather than a prop that silently does
 * nothing.
 */
type ButtonLinkForm = {
  readonly defaultSelected?: never
  /**
   * Where the button leads. Given one, a press opens it through the
   * `RouterProvider` around the button, or through the platform for a URL
   * with a scheme of its own, and the button is announced as a link.
   */
  readonly href: string
  readonly isPending?: never
  readonly isSelected?: never
  readonly onChange?: never
  readonly pendingLabel?: never
  readonly slot?: never
  readonly type?: never
}

/**
 * Whether the button's action is under way, which the plain button and the
 * toggle both take and the link does not.
 */
type ButtonPending = {
  /**
   * Shows that the button's action is under way: a ring takes the place of
   * the label and the icon, which keep their space, and the button keeps its
   * focus and takes no press until it clears. A toggle may be pending, for a
   * state saved somewhere slow.
   * @default false
   */
  readonly isPending?: boolean
  /**
   * The name of the ring shown while the button is pending, for a screen
   * reader. The content it replaces is hidden while it shows. Left out, it is
   * the word for it in the `I18nProvider`'s locale, or the device's outside
   * one, "Loading" in English.
   */
  readonly pendingLabel?: string
}

type ButtonPressForm = ButtonPending & {
  readonly defaultSelected?: never
  readonly href?: never
  readonly isSelected?: never
  readonly onChange?: never
  /**
   * `close` closes the overlay the button is in, as web's React Aria slot of
   * that name does: a `Dialog` given one inside its content closes when it is
   * pressed, after the button's own `onPress`.
   */
  readonly slot?: 'close'
  /**
   * What a press does past `onPress`. `submit` submits the `Form` the button
   * is in, as a submit button does on web; `button` does nothing more.
   * @default 'button'
   */
  readonly type?: 'button' | 'submit'
}

type ButtonToggleForm = ButtonPending & {
  /**
   * Whether a toggle starts selected, when it keeps its own state. Passing
   * this, `isSelected` or `onChange` is what makes the button a toggle.
   */
  readonly defaultSelected?: boolean
  readonly href?: never
  /**
   * Whether a toggle is selected, when the call site holds the state. Pass
   * it with `onChange`; passing this, `defaultSelected` or `onChange` is what
   * makes the button a toggle.
   */
  readonly isSelected?: boolean
  /**
   * Called with the new state when a toggle is pressed, after `onPress`.
   * Passing this, `isSelected` or `defaultSelected` is what makes the button
   * a toggle.
   */
  readonly onChange?: (isSelected: boolean) => void
  readonly slot?: never
  readonly type?: never
}

/**
 * The control heights both buttons take, by the names both props take: the
 * three Kanso draws, and the deprecated `xl` and `xxl`, which draw `lg`.
 */
type ControlSize = 'lg' | 'md' | 'xl' | 'xs' | 'xxl'

/** How a toggle reports its state to a screen reader. */
// What `useSlotTrigger` hands the Pressable, spelled out because the
// composed ref's inferred type names a private React Native module, which a
// declaration file cannot reach.
type SlotTriggerProps = {
  readonly accessibilityHint: string | undefined
  readonly 'aria-expanded'?: boolean
  readonly delayLongPress: PressableProps['delayLongPress']
  readonly onHoverIn: PressableProps['onHoverIn']
  readonly onHoverOut: PressableProps['onHoverOut']
  readonly onLongPress: PressableProps['onLongPress']
  readonly onPressIn: PressableProps['onPressIn']
  readonly onPressOut: PressableProps['onPressOut']
  readonly ref: Ref<HostInstance> | undefined
}

type ToggleState = {
  readonly accessibilityRole?: 'togglebutton'
  readonly 'aria-checked'?: boolean
  readonly 'aria-pressed'?: boolean
  readonly 'aria-selected'?: boolean
  readonly role?: undefined
}

// The control height each drawn size reads: Kanso's 32dp, 40dp and 56dp
// controls, the steps Material Design's expressive scale shares with them.
// The deprecated `xl` and `xxl` draw `lg`; see ./size.ts.
const HEIGHTS = {
  lg: 'kansoControlXl',
  md: 'kansoControlMd',
  xs: 'kansoControlSm',
} as const satisfies Record<DrawnSize, keyof ResolvedTheme['sizing']>

// Kanso's edge, the outlined variant's rule and a toggle's, is 1dp at every
// size.
const OUTLINE_WIDTH = 1

// The corner each size presses to, which both buttons take alike:
// `radius-kanso-sm`, 8dp, and `radius-kanso-md`, 12dp, at `lg`.
const PRESSED_CORNERS = {
  lg: 'kansoMd',
  md: 'kansoSm',
  xs: 'kansoSm',
} as const satisfies Record<DrawnSize, keyof ResolvedTheme['radii']>

const AnimatedPressable = Animated.createAnimatedComponent(Pressable)

// Web's toggle reports `aria-pressed`, which React Native Web writes onto the
// element. React Native has no pressed state to report. Android has a toggle
// button, which is checkable, so a toggle there is one, checked or not, and
// TalkBack says it switches before it is pressed: the selected state it
// reported before was read only while it was true, so an unselected toggle
// read as an action button. `role` has no toggle button, so it is the
// `accessibilityRole`, and the `role` that would win over it is cleared:
// spread this after the control's own. VoiceOver reads the selected state,
// so iOS reports that.
function toggleState(selected: boolean): ToggleState {
  if (Platform.OS === 'android') {
    return {
      accessibilityRole: 'togglebutton',
      'aria-checked': selected,
      role: undefined,
    }
  }
  return Platform.OS === 'web'
    ? { 'aria-pressed': selected }
    : { 'aria-selected': selected }
}

const buttonStyles = StyleSheet.create({
  // Clips the state layer and the ripple to the corner as it morphs, and
  // takes no touches.
  clip: {
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    right: 0,
    top: 0,
  },
})

// A handler that runs the call site's own and then the slot's, which takes no
// event, or the call site's alone where the slot adds nothing.
function andThen<E>(
  own: ((event: E) => void) | null | undefined,
  slot: (() => void) | undefined,
) {
  if (slot === undefined) {
    return own ?? undefined
  }

  return (event: E) => {
    own?.(event)
    slot()
  }
}

// Records the button's height for the corner, then calls the call site's own
// `onLayout`. Built by a call rather than declared in a component, which is
// what react-perf's jsx-no-new-function-as-prop is after; the React Compiler
// memoises the result on its inputs.
function measureThen(
  height: SharedValue<number>,
  onLayout: PressableProps['onLayout'],
) {
  return (event: LayoutChangeEvent) => {
    height.set(event.nativeEvent.layout.height)
    onLayout?.(event)
  }
}

// The call site's own `onPress`, then what the button does with the press.
// Built by a call for the reason `measureThen` is.
function pressThen(
  onPress: PressableProps['onPress'],
  then: (event: GestureResponderEvent) => void,
) {
  return (event: GestureResponderEvent) => {
    onPress?.(event)
    then(event)
  }
}

/**
 * What a press does, and whether a toggle is selected. A press calls the call
 * site's own `onPress` first, then opens the link, changes the toggle's state
 * or submits the form the button is in, which is the order web reports them
 * in. A toggle keeps its own state from `defaultSelected` unless the call
 * site holds it in `isSelected`. A submit button outside a form submits
 * nothing, as on web.
 *
 * Given a `slot`, a button that is not a link then does what that slot of
 * the overlay around it does, as src/button's slots.ts sets out: opens it
 * from the trigger, or closes it from its content.
 */
function useButtonAction({
  defaultSelected,
  href,
  isSelected,
  isToggle,
  onChange,
  onPress,
  slot,
  type,
}: {
  readonly defaultSelected: boolean | undefined
  readonly href: string | undefined
  readonly isSelected: boolean | undefined
  readonly isToggle: boolean
  readonly onChange: ((isSelected: boolean) => void) | undefined
  readonly onPress: PressableProps['onPress']
  readonly slot?: 'close' | 'default'
  readonly type: 'button' | 'submit' | undefined
}) {
  const openLink = useOpenLink()
  const form = use(FormContext)
  const slots = use(ButtonSlotContext)
  const [ownSelected, setOwnSelected] = useState(defaultSelected ?? false)
  const selected = isToggle && (isSelected ?? ownSelected)
  const filled = slot === undefined ? undefined : slots?.[slot]

  function follow(event: GestureResponderEvent) {
    if (href !== undefined) {
      openLink(href)
      return
    }
    if (isToggle) {
      setOwnSelected(!selected)
      onChange?.(!selected)
    } else if (type === 'submit') {
      form?.requestSubmit()
    }
    filled?.(event)
  }

  return { onPress: pressThen(onPress, follow), selected }
}

/**
 * The corner a button eases to, over the motion tokens' short duration on the
 * emphasised curve, and at once for a reader who asks the device for reduced
 * motion: one radius for all four, or a connected ButtonGroup's two, one for
 * the start side and one for the end, which follow the layout's direction on
 * native. On web Reanimated writes an animated style straight onto the
 * element, where only the physical corners are CSS properties, so the start
 * side is the left there, as the web Storybook lays a row out.
 * The pill is the radius scale's `pill`, far larger than any button, so the
 * ease runs from half the button's measured height rather than from that:
 * otherwise the corner would hold the pill for most of the ease and jump at
 * its end. The `onLayout` it hands back measures the button, then calls the
 * call site's own.
 */
function useCorner(
  radius: GroupCorners | number,
  onLayout: PressableProps['onLayout'],
) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const height = useSharedValue(0)
  const web = Platform.OS === 'web'
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingEmphasized),
    reduceMotion: motionMode,
  }
  const corner = useAnimatedStyle(() => {
    'worklet'
    const measured = height.get()
    const ease = (value: number) => {
      const target = measured > 0 ? Math.min(value, measured / 2) : value

      return reduceMotion ? target : withTiming(target, timing)
    }

    if (typeof radius === 'number') {
      return { borderRadius: ease(radius) }
    }
    if (web) {
      return {
        borderBottomLeftRadius: ease(radius.start),
        borderBottomRightRadius: ease(radius.end),
        borderTopLeftRadius: ease(radius.start),
        borderTopRightRadius: ease(radius.end),
      }
    }

    return {
      borderBottomEndRadius: ease(radius.end),
      borderBottomStartRadius: ease(radius.start),
      borderTopEndRadius: ease(radius.end),
      borderTopStartRadius: ease(radius.start),
    }
  })

  return { corner, onLayout: measureThen(height, onLayout) }
}

/**
 * The ref a Button lands on its node, which marks it in the modal surface
 * around it, if any, while it is drawn, with whether it is `critical`; see
 * `CriticalActionsContext`.
 */
function useCriticalMark(critical: boolean) {
  const actions = use(CriticalActionsContext)
  const held = useRef<(() => void) | null>(null)

  return useCallback(
    (node: HostInstance | null) => {
      held.current?.()
      held.current = null
      if (node !== null && actions !== null) {
        held.current = actions.mark(node, critical)
      }
    },
    [actions, critical],
  )
}

/**
 * What a button filling the default slot of an overlay drawn beside it takes
 * on, as src/button's slots.ts sets out: its node is kept for the overlay to
 * be placed against, alongside the call site's own `ref`, `aria-expanded`
 * says whether the overlay is open, and the overlay's hover and long press
 * handlers run after the call site's. A button filling no such slot, or a
 * link, keeps its own props untouched. A button inside a `Tooltip` takes the
 * tooltip's node, hover, press and long press handlers on top of either, and
 * its label as the hint, unless the call site gave a hint of its own.
 *
 * An unavailable button, which takes no press, keeps none of the call site's
 * long press and none of the overlay's but its node, so nothing opens from
 * it; a Tooltip's handlers stay, so it still opens on a long press.
 */
function useSlotTrigger({
  accessibilityHint,
  delayLongPress,
  href,
  isUnavailable = false,
  onHoverIn,
  onHoverOut,
  onLongPress: ownLongPress,
  onPressIn,
  onPressOut,
  ref,
  slot,
}: {
  readonly accessibilityHint: string | undefined
  readonly delayLongPress: PressableProps['delayLongPress']
  readonly href: string | undefined
  readonly isUnavailable?: boolean
  readonly onHoverIn: PressableProps['onHoverIn']
  readonly onHoverOut: PressableProps['onHoverOut']
  readonly onLongPress: PressableProps['onLongPress']
  readonly onPressIn: PressableProps['onPressIn']
  readonly onPressOut: PressableProps['onPressOut']
  readonly ref: Ref<HostInstance> | undefined
  readonly slot: 'close' | undefined
}): SlotTriggerProps {
  const slots = use(ButtonSlotContext)
  const tooltip = use(ButtonTooltipContext) ?? undefined
  const trigger =
    href === undefined && slot === undefined ? slots?.trigger : undefined
  // An unavailable button takes no press of its own: only the Tooltip's
  // handlers, which show its reason, stay.
  const onLongPress = isUnavailable ? undefined : ownLongPress
  const ownPressIn = isUnavailable ? undefined : onPressIn
  const ownPressOut = isUnavailable ? undefined : onPressOut
  const opens = isUnavailable ? undefined : trigger

  return {
    accessibilityHint: accessibilityHint ?? tooltip?.hint,
    ...(trigger === undefined
      ? undefined
      : { 'aria-expanded': trigger.expanded }),
    delayLongPress:
      opens?.delayLongPress ?? tooltip?.delayLongPress ?? delayLongPress,
    onHoverIn: andThen(
      andThen(onHoverIn, opens?.onHoverIn),
      tooltip?.onHoverIn,
    ),
    onHoverOut: andThen(
      andThen(onHoverOut, opens?.onHoverOut),
      tooltip?.onHoverOut,
    ),
    onLongPress: andThen(
      andThen(onLongPress, opens?.onLongPress),
      tooltip?.onLongPress,
    ),
    onPressIn: andThen(ownPressIn, tooltip?.onPressIn),
    onPressOut: andThen(ownPressOut, tooltip?.onPressOut),
    ref:
      trigger === undefined && tooltip === undefined
        ? ref
        : refsOf(trigger?.ref, tooltip?.ref, ref),
  }
}

export {
  AnimatedPressable,
  buttonStyles,
  HEIGHTS,
  OUTLINE_WIDTH,
  PRESSED_CORNERS,
  pressThen,
  toggleState,
  useButtonAction,
  useCorner,
  useCriticalMark,
  useSlotTrigger,
}
export type { ButtonLinkForm, ButtonPressForm, ButtonToggleForm, ControlSize }
