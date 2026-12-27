import type { ReactNode, Ref, RefObject } from 'react'
import type {
  HostInstance,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Text as NativeText, StyleSheet } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useTooltipTriggerState } from 'react-stately/useTooltipTriggerState'

import type { ButtonTooltip } from '../../button/slots'
import type { OverlayAlign, OverlaySide } from '../../overlay'
import type { ResolvedTheme } from '../../theme/scope'

import { ButtonTooltipContext } from '../../button/slots'
import { useForcedColors } from '../../field/contrast'
import { useReducedMotion, useReduceMotion, whenFinished } from '../../motion'
import { Overlay, useAnchoredPlacement } from '../../overlay'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// Kanso's tooltip, as kanso-ui's Tooltip draws it: a small `ink` label with
// Kanso's 8dp corner and `shadow-2`, at most 240dp wide, holding
// `t-caption`, 12/16 at weight 500, in `on-ink`, padded 6dp above and below
// and 10dp at the ends. It opens 4dp below the control it names, centred,
// and flips above it where there is no room below. It fades in over
// `duration-short2` and out over `duration-short1`, quicker than it came;
// under reduced motion it appears and goes at once. It takes no press and
// draws no layer under it, so the screen stays usable while it shows.
//
// **It is placed by src/overlay's anchored placement**, in the overlay host
// above the screen: on `side`, lined up by `align`, flipped to the opposite
// side at the edge of the window and kept inside the safe area.
//
// **Under forced colours on the web** the ink fill is painted over, so the
// surface keeps a 1dp border in its place, which the mode recolours, as web's
// overlay popup does. iOS and Android keep the fill under their own contrast
// settings.
//
// **Touch has no hover, so a long press on the trigger opens it**, at the
// platform's long-press time, React Native's 500ms, as Android's own
// tooltips open on a long press, and the press then ends without pressing
// the trigger. A pointer resting on the trigger for `delay`, Kanso's 500ms,
// opens it as well, an iPad's or an Android mouse's. It closes `closeDelay`
// after the pointer leaves, or after a held press ends while no pointer is
// on the trigger, and at once on a press of the trigger unless
// `shouldCloseOnPress` is off. `trigger="focus"` leaves the pointer out, so
// only the held press opens it. The state is React Stately's, the one web's
// React Aria keeps, so once one tooltip has shown, the next a pointer rests
// on opens at once, and only one shows at a time.
//
// **It is the control's name or its hint, never both**, as Kanso asks: a
// screen reader reads a name and then a hint, so a label that is both is
// read twice. `purpose` says which. As the name, the default, the label
// shows the control's own `aria-label`, which stays what names it, and the
// label is not handed to the control at all. As a hint, for a shortcut or a
// word the name does not hold, the label is the control's accessibility
// hint, read after its name, which is what web's `aria-describedby` gives a
// reader. A screen reader never reaches the surface itself.
//
// **The trigger is a Button, an IconButton, a FAB or a Chip placed directly
// inside it**, which takes the tooltip through src/button's slots.ts, as a
// popover's trigger takes the popover. A tooltip and a popover or menu can
// wrap the same button in either order.

// How long a pointer rests on the trigger before the tooltip opens, Kanso's
// 500ms, and how long it stays once the pointer or the press has gone, React
// Aria's default, which web's takes.
const DEFAULT_DELAY = 500
const DEFAULT_CLOSE_DELAY = 500

// The gap between the trigger and the tooltip, Kanso's 4dp, and the widest it
// draws, Kanso's 240dp. Kanso's 6dp above and below and 10dp at the ends are
// literals too, since neither is a spacing step.
const DEFAULT_SIDE_OFFSET = 4
const MAX_WIDTH = 240
const PADDING_BLOCK = 6
const PADDING_INLINE = 10

const stylesOf = themedStyles(({ colors, radii, shadows }: ResolvedTheme) =>
  StyleSheet.create({
    // The surface's edge under forced colours on the web; see the header.
    forcedEdge: {
      borderColor: colors.ink,
      borderWidth: 1,
    },
    label: {
      color: colors.onInk,
    },
    surface: {
      backgroundColor: colors.ink,
      borderRadius: radii.kansoSm,
      boxShadow: shadows.kanso2,
      maxWidth: MAX_WIDTH,
      paddingHorizontal: PADDING_INLINE,
      paddingVertical: PADDING_BLOCK,
      pointerEvents: 'none',
    },
  }),
)

type SurfaceProps = Pick<
  TooltipProps,
  'align' | 'alignOffset' | 'label' | 'ref' | 'side' | 'sideOffset' | 'style'
> & {
  readonly anchor: RefObject<HostInstance | null>
  readonly isOpen: boolean
  readonly setPresent: (present: boolean) => void
  readonly testID: string | undefined
}

/** Where the tooltip sits along the side it opens on. */
type TooltipAlign = OverlayAlign

type TooltipProps = {
  /**
   * Where the tooltip sits along the side it opens on. On `top` and
   * `bottom`, `start` and `end` follow a right-to-left layout.
   * @default 'center'
   */
  readonly align?: TooltipAlign
  /** Moves the tooltip along that side, in dp: right or down when positive. */
  readonly alignOffset?: number
  /**
   * The button the tooltip describes, and nothing else: a `Button`,
   * `IconButton`, `Fab` or `Chip`, or a `Popover` or `Menu` whose trigger is
   * one.
   */
  readonly children?: ReactNode
  /**
   * How long the tooltip stays once the pointer has left the trigger, or a
   * held press has ended, in milliseconds.
   * @default 500
   */
  readonly closeDelay?: number
  /** Whether the tooltip starts open, when it keeps its own state. */
  readonly defaultOpen?: boolean
  /**
   * How long a pointer rests on the trigger before the tooltip opens, in
   * milliseconds. A press held on it opens it at the platform's long-press
   * time instead.
   * @default 500
   */
  readonly delay?: number
  /**
   * Keeps the tooltip from opening, and a hint's label off the trigger.
   * @default false
   */
  readonly isDisabled?: boolean
  /** Whether the tooltip is open, when the call site holds the state. */
  readonly isOpen?: boolean
  /**
   * What the tooltip says: one to three words, in sentence case. Text, since
   * a hint's label is also the trigger's accessibility hint.
   */
  readonly label: string
  /** Called with the new state as the tooltip opens or closes. */
  readonly onOpenChange?: (isOpen: boolean) => void
  /**
   * What the label is to the control. `name` is Kanso's tooltip on an
   * icon-only control: the label shows the control's name, which its
   * `aria-label` gives, and the control carries no hint, so a screen reader
   * reads the word once. `hint` is the control's accessibility hint instead,
   * for a shortcut or a word its name does not hold, and leaves its name to
   * the control. Never both: a label that is the name and the hint is read
   * twice.
   * @default 'name'
   */
  readonly purpose?: TooltipPurpose
  readonly ref?: Ref<HostInstance>
  /**
   * Whether a press of the trigger closes the tooltip.
   * @default true
   */
  readonly shouldCloseOnPress?: boolean
  /**
   * Which side of the trigger the tooltip opens on. It flips to the opposite
   * side when there is no room.
   * @default 'bottom'
   */
  readonly side?: TooltipSide
  /**
   * The gap between the trigger and the tooltip, in dp.
   * @default 4
   */
  readonly sideOffset?: number
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * `focus` leaves a pointer resting on the trigger out, so only a press
   * held on it opens the tooltip.
   */
  readonly trigger?: 'focus'
}

/** What a tooltip's label is to its control: its name, or a hint. */
type TooltipPurpose = 'hint' | 'name'

/** Which side of the trigger the tooltip opens on. */
type TooltipSide = OverlaySide

/**
 * A small label naming the button it wraps, Kanso's tooltip, shown while a
 * press is held on the button or a pointer rests on it.
 *
 * By default the label is the button's name: on an icon-only button it shows
 * the button's `aria-label`, so give the two the same words, and nothing is
 * added to what a screen reader hears. Pass `purpose="hint"` for a tooltip
 * that adds a shortcut or a word the name does not hold; it is then the
 * button's accessibility hint, and the button keeps its own name.
 *
 * ```tsx
 * <Tooltip label="Search">
 *   <IconButton aria-label="Search">
 *     <SearchGlyph />
 *   </IconButton>
 * </Tooltip>
 * ```
 *
 * Pass `isOpen` with `onOpenChange` to hold the open state, or `defaultOpen`
 * to let it keep its own, and `delay` and `closeDelay` for how long it waits
 * before it opens and closes. Touch only shows it to someone who holds a
 * press, so anything with a button in it, or worth reading, is a
 * `Popover`.
 *
 * `style`, `ref` and `testID` land on the tooltip itself.
 */
function Tooltip({
  align = 'center',
  alignOffset,
  children,
  closeDelay = DEFAULT_CLOSE_DELAY,
  defaultOpen,
  delay = DEFAULT_DELAY,
  isDisabled = false,
  isOpen,
  label,
  onOpenChange,
  purpose = 'name',
  ref,
  shouldCloseOnPress = true,
  side = 'bottom',
  sideOffset = DEFAULT_SIDE_OFFSET,
  style,
  testID,
  trigger,
}: TooltipProps) {
  const state = useTooltipTriggerState({
    closeDelay,
    defaultOpen,
    delay,
    isOpen,
    onOpenChange,
  })
  const anchor = useRef<HostInstance>(null)
  const hovered = useRef(false)
  const wasDisabled = useRef(false)
  const isShown = state.isOpen && !isDisabled
  const [present, setPresent] = useState(isShown)
  const pointer = trigger !== 'focus'
  // What the trigger takes on: the pointer resting on it and leaving it, the
  // held press that opens the tooltip, and a press that closes it, at once as
  // it starts and after `closeDelay` as a held one ends, unless a pointer
  // still rests on the trigger, which keeps it until the pointer leaves.
  // A disabled tooltip still keeps the trigger's node, since Reanimated's
  // pressable hands its node to a ref once, as it mounts, and never to one it is
  // given later: a tooltip enabled after that would have nothing to sit against.
  const described = useMemo<ButtonTooltip>(
    () =>
      isDisabled
        ? { ref: anchor }
        : {
            hint: purpose === 'hint' ? label : undefined,
            onHoverIn: pointer
              ? () => {
                  hovered.current = true
                  state.open(false)
                }
              : undefined,
            onHoverOut: pointer
              ? () => {
                  hovered.current = false
                  state.close(false)
                }
              : undefined,
            onLongPress: () => {
              state.open(true)
            },
            onPressIn: shouldCloseOnPress
              ? () => {
                  state.close(true)
                }
              : undefined,
            onPressOut: () => {
              if (!hovered.current) {
                state.close(false)
              }
            },
            ref: anchor,
          },
    [isDisabled, label, pointer, purpose, shouldCloseOnPress, state],
  )

  // Mounted the moment it opens, and kept until its exit has run.
  if (isShown && !present) {
    setPresent(true)
  }

  // One disabled while it is open goes, and does not come back when it is
  // enabled again: the trigger no longer tells it that the pointer has left.
  // One still waiting to open is closed too, which is what ends its wait.
  // Once, as it is disabled, since a call site that holds it open is asked and
  // may not answer.
  useEffect(() => {
    if (isDisabled && !wasDisabled.current) {
      hovered.current = false
      state.close(true)
    }
    wasDisabled.current = isDisabled
  }, [isDisabled, state])

  return (
    <>
      <ButtonTooltipContext value={described}>{children}</ButtonTooltipContext>
      {present ? (
        <Overlay>
          <TooltipSurface
            align={align}
            alignOffset={alignOffset}
            anchor={anchor}
            isOpen={isShown}
            label={label}
            ref={ref}
            setPresent={setPresent}
            side={side}
            sideOffset={sideOffset}
            style={style}
            testID={testID}
          />
        </Overlay>
      ) : null}
    </>
  )
}

// The tooltip itself, drawn in the overlay host and placed beside the
// trigger once it has reported its size.
function TooltipSurface({
  align,
  alignOffset,
  anchor,
  isOpen,
  label,
  ref,
  setPresent,
  side,
  sideOffset,
  style,
  testID,
}: SurfaceProps) {
  const theme = useTheme()
  const styles = stylesOf(theme)
  const role = useTypeRole('tCaption')
  const forced = useForcedColors()
  const placement = useAnchoredPlacement({
    align,
    alignOffset,
    anchor,
    side,
    sideOffset,
  })
  const motion = useFade(isOpen, placement.placed, setPresent, theme.motion)

  return (
    <Animated.View
      aria-hidden
      onLayout={placement.onLayout}
      ref={ref}
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.surface,
        forced ? styles.forcedEdge : undefined,
        placement.style,
        motion,
        style,
      )}
      testID={testID}
    >
      <NativeText style={composeStyles<TextStyle>(role, styles.label)}>
        {label}
      </NativeText>
    </Animated.View>
  )
}

// Kanso's fade: in once the tooltip is placed, over `duration-short2` on the
// standard curve, and out over `duration-short1` on the accelerating one, as
// web's leaves, and it is unmounted when that animation ends. Under reduced
// motion it appears and goes at once.
function useFade(
  isOpen: boolean,
  placed: boolean,
  setPresent: (present: boolean) => void,
  motion: ResolvedTheme['motion'],
) {
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const shown = useSharedValue(0)

  useEffect(() => {
    if (isOpen && !placed) {
      return undefined
    }
    if (isOpen) {
      shown.set(
        reduceMotion
          ? 1
          : withTiming(1, {
              duration: motion.durationShort2,
              easing: Easing.bezier(...motion.easingStandard),
              reduceMotion: motionMode,
            }),
      )
      return undefined
    }

    if (reduceMotion) {
      shown.set(0)
      setPresent(false)
      return undefined
    }

    const gone = whenFinished(1, () => {
      setPresent(false)
    })
    shown.set(
      withTiming(
        0,
        {
          duration: motion.durationShort1,
          easing: Easing.bezier(...motion.easingEmphasizedAccelerate),
          reduceMotion: motionMode,
        },
        gone.onFinish,
      ),
    )

    return gone.cancel
  }, [isOpen, motion, motionMode, placed, reduceMotion, setPresent, shown])

  return useAnimatedStyle(() => {
    'worklet'
    return { opacity: shown.get() }
  })
}

export { Tooltip }
export type { TooltipAlign, TooltipProps, TooltipPurpose, TooltipSide }
