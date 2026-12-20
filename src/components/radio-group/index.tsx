import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { createContext, use, useId, useMemo } from 'react'
import {
  Text as NativeText,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  withTiming,
} from 'react-native-reanimated'
import { useRadioGroupState } from 'react-stately/useRadioGroupState'

import type { ChoiceStore } from '../../choice'
import type { ResolvedTheme } from '../../theme/scope'

import { spaceThen, useChoiceStore, useIsChosen } from '../../choice'
import {
  ControlLabel,
  ControlMessage,
  describedBy,
  LAYER_SIZE,
  messageOf,
  useControlLine,
} from '../../control'
import { controlStylesOf } from '../../control/styles'
import { warnDeprecated } from '../../deprecation'
import { FieldMessageText } from '../../field'
import { GROUP } from '../../group'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { hitSlop, TARGET_SIZE, usePressFeedback } from '../../press'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// Kanso's RadioGroup page (`k-radio`), as kanso-ui's Radio draws it: a 20dp
// ring with a 2dp `outline` edge on `kanso-surface`. Chosen, the ring turns
// `ink` and a 10dp `ink` dot fills its centre, growing in from nothing over
// the motion tokens' short duration on the standard curve, Material Design's
// expressive form kept where Kanso's page draws no motion. The two cues are
// the ring's colour and the dot, a shape, so the choice reads in greyscale,
// and it is ink in every product. Disabled, the ring and the dot drop to
// `ink` at Kanso's 38%. Kanso draws no error state for the button itself: an
// invalid group says so through its label and message, and the buttons keep
// their colours.
//
// The ring sits in Material Design's 40dp state layer, which Kanso's states
// guide keeps: `ink` at Kanso's 8%, 10% and 12%, the press drawn once,
// through src/press's `kanso`, with Kanso's focus ring round the layer and a
// 48dp target through `hitSlop`.
//
// Two components from one module, since neither means anything without the
// other: a radio button is a member of a group, and the group is what holds the
// value. The group keeps React Stately's state and hands its buttons, through
// context, a store of its choice from src/choice, so a choice draws again only
// the button left and the button chosen. React Native Web presses a radio for
// Enter alone, so on the web build a button takes Space itself; a call site's
// own `onKeyDown` hears every key first, though React Native Web presses on
// Enter before it does. Each button's row, label and the line under it are
// src/control's, as Checkbox's are: the label in Kanso's `t-body`, in `ink`,
// 12dp after the ring. A disabled button's reason, as Kanso's page asks for
// one, is its `description`.
//
// The group is a column: its label, the buttons, and the line under them,
// 4dp apart, with the line a further 4dp down, as web's field chrome sets
// them out. The label is Kanso's legend (`k-group__legend`), `t-label` in
// `ink-muted`; `critical` while the group has one and `ink` at Kanso's 38%
// while disabled, the field chrome's colours, as web's are, and the line
// under the group is the field chrome's message, the error after Kanso's
// `error` icon.
//
// Kanso stacks its radios, so long labels wrap, and has no row of them:
// `orientation="horizontal"` still lays the buttons along a line, and warns
// in development that it is deprecated.

type RadioGroupContextValue = {
  readonly horizontal: boolean
  readonly isDisabled: boolean
  readonly isReadOnly: boolean
  readonly store: ChoiceStore<string>
}

/** Which way a `RadioGroup` lays out its buttons. */
type RadioGroupOrientation = 'horizontal' | 'vertical'

type RadioGroupProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The radio buttons, each with a `value` of its own. */
  readonly children?: ReactNode
  /** The value selected at first, when the group keeps its own state. */
  readonly defaultValue?: null | string
  /**
   * A hint under the group. Replaced by `error` when there is one, so the
   * two never stack.
   */
  readonly description?: string
  /**
   * The problem with the current selection, in words. Its presence is what
   * puts the group in its error state: the message and the label's colour
   * both follow from it.
   */
  readonly error?: string
  /**
   * Draws every button disabled, and takes no presses.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Shows the selection without letting a press change it.
   * @default false
   */
  readonly isReadOnly?: boolean
  /**
   * What the group is for. Required rather than optional: a set of radio
   * buttons with no name is a set a screen reader cannot introduce.
   */
  readonly label: string
  /** Called with the newly selected value whenever a press changes it. */
  readonly onChange?: (value: string) => void
  /**
   * Lays the buttons one under another, Kanso's only layout, so long labels
   * wrap. `'horizontal'` is deprecated: it still lays the buttons along a
   * line that wraps, and warns in development; leave `orientation` out, or
   * use a `SegmentedControl` for a short row of choices.
   * @default 'vertical'
   */
  readonly orientation?: RadioGroupOrientation
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * The selected value, for a call site holding the state itself with
   * `onChange`. `null` selects nothing.
   */
  readonly value?: null | string
}

type RadioProps = Omit<ViewProps, 'children' | 'style'> & {
  /**
   * The label, beside the button. A button that a row labels some other way
   * leaves it out and passes `aria-label` instead.
   */
  readonly children?: ReactNode
  /** A hint under the label, read with the button. */
  readonly description?: string
  /**
   * Draws this button disabled, and takes no presses on it.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * The call site's own key handler. On the web it hears a key on the
   * button before the button takes Space, and calling `event.preventDefault()`
   * on Space keeps the button from being chosen. Enter is the exception:
   * React Native Web presses on it before this handler runs, so it cannot be
   * stopped this way.
   */
  readonly onKeyDown?: ViewProps['onKeyDown']
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /** The entry this button stands for, which the group reports when chosen. */
  readonly value: string
}

// The ring's side and rule, and the dot's side, from the page.
const RING_SIZE = 20
const RING_RULE = 2
const DOT_SIZE = 10

const RadioGroupContext = createContext<null | RadioGroupContextValue>(null)

const styles = StyleSheet.create({
  dot: {
    height: DOT_SIZE,
    width: DOT_SIZE,
  },
  ring: {
    alignItems: 'center',
    borderWidth: RING_RULE,
    height: RING_SIZE,
    justifyContent: 'center',
    width: RING_SIZE,
  },
  // A button along a line gives up width before it widens the line, so a
  // label longer than the line breaks inside it.
  shrink: {
    flexShrink: 1,
  },
})

const groupStylesOf = themedStyles(
  ({ colors, radii, spacing, stateLayerOpacity }) =>
    StyleSheet.create({
      // An option with a description, in a group one under another: 12dp
      // after the description, 8 of it the gap every option takes. The label
      // is centred in its 40dp row, 8dp off its edge, so the description 4dp
      // under the row sat 12dp from its own label's text and 8dp from the
      // next one's, and read as the next option's. This leaves it 12dp from
      // its own and 20dp from the next.
      described: {
        marginBottom: spacing.md - (TARGET_SIZE - LAYER_SIZE),
      },
      dot: {
        borderRadius: radii.circle,
      },
      // The group's buttons, one under another, 8dp apart: each reaches 4dp
      // past its 40dp layer to a 48dp target, and rows that touched let the
      // lower one's reach take a press on the bottom of the one above.
      items: {
        flexDirection: 'column',
        rowGap: TARGET_SIZE - LAYER_SIZE,
      },
      // Along a line instead, 16dp apart, wrapping when the line runs out,
      // its lines as far apart as the rows of a column.
      itemsHorizontal: {
        columnGap: spacing.lg,
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: TARGET_SIZE - LAYER_SIZE,
      },
      // Kanso's legend (`k-group__legend`): `t-label` in `ink-muted`.
      label: {
        color: colors.inkMuted,
      },
      labelDisabled: {
        color: withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent),
      },
      labelError: {
        color: colors.critical,
      },
      messageLine: {
        marginTop: spacing.xs,
      },
      ring: {
        backgroundColor: colors.kansoSurface,
        borderRadius: radii.circle,
      },
      ringDisabled: {
        backgroundColor: withOpacity(colors.kansoSurface, 0),
      },
      root: {
        flexDirection: 'column',
        rowGap: spacing.xs,
      },
    }),
)

/**
 * The colour the ring and the dot are drawn in: `outline` round nothing,
 * `ink` once chosen, and `ink` at Kanso's 38% while disabled.
 */
function colorOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    isDisabled,
    isSelected,
  }: {
    readonly isDisabled: boolean
    readonly isSelected: boolean
  },
) {
  if (isDisabled) {
    return withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
  }

  return isSelected ? colors.ink : colors.outline
}

/**
 * How the group is described by the line under it. On the web it points at
 * the line with `aria-describedby`, as web's group does. iOS and Android
 * focus the buttons rather than the group, so there the line is left where a
 * screen reader reaches it in order, after the last button.
 */
function lineOf(id: string, message: string | undefined) {
  return Platform.OS === 'web' && message !== undefined
    ? { 'aria-describedby': id }
    : undefined
}

/**
 * One option of a `RadioGroup`, with its label and optionally a description
 * under it. It names the entry it stands for with `value`; the selection is
 * the group's, so a `Radio` is only ever drawn inside one.
 *
 * A screen reader hears it as a radio button named by its label, checked or
 * not, followed by the line under it. A press anywhere on the button or the
 * label selects it, and the row takes presses over the 48dp target the page
 * asks of the button. `style`, `ref` and `testID` land on the view holding
 * the row and the line under it, which is the element a layout positions.
 */
function Radio({
  'aria-label': ariaLabel,
  children,
  description,
  isDisabled: ownDisabled = false,
  onBlur,
  onFocus,
  onKeyDown,
  style,
  value,
  ...props
}: RadioProps) {
  const theme = useTheme()
  const line = useControlLine()
  const group = use(RadioGroupContext)
  const messageId = useId()

  if (group === null) {
    throw new Error(
      'A Radio is drawn inside a RadioGroup, which holds its selection.',
    )
  }

  const { colors, radii } = theme
  const { horizontal, store } = group
  const isDisabled = ownDisabled || group.isDisabled
  const isSelected = useIsChosen(store, value)
  const interactive = !isDisabled && !group.isReadOnly

  const feedback = usePressFeedback({
    color: colors.ink,
    corners: { borderRadius: radii.circle },
    disabled: !interactive,
    disc: LAYER_SIZE,
    kanso: true,
    onBlur,
    onFocus,
  })
  const press = selectOf(store, value)
  const color = colorOf(theme, { isDisabled, isSelected })
  const motion = useRadioMotion(color, isSelected)
  const own = groupStylesOf(theme)

  return (
    <View
      {...props}
      onKeyDown={Platform.OS === 'web' ? undefined : onKeyDown}
      style={composeStyles<ViewStyle>(
        horizontal ? styles.shrink : undefined,
        !horizontal && description !== undefined ? own.described : undefined,
        style,
      )}
    >
      <Pressable
        aria-checked={isSelected}
        aria-label={ariaLabel}
        role="radio"
        {...describedBy(messageId, messageOf(description, undefined))}
        {...feedback.handlers}
        {...(Platform.OS === 'web'
          ? { onKeyDown: spaceThen(press, !interactive, onKeyDown) }
          : undefined)}
        disabled={isDisabled}
        hitSlop={hitSlop(LAYER_SIZE, LAYER_SIZE)}
        onPress={press}
        style={controlStylesOf(theme).row}
      >
        <View
          style={composeStyles<ViewStyle>(
            controlStylesOf(theme).disc,
            line.control,
            feedback.ring,
          )}
        >
          {feedback.layer}
          <Animated.View
            style={composeStyles<AnimatedStyle<ViewStyle>>(
              styles.ring,
              own.ring,
              isDisabled ? own.ringDisabled : undefined,
              motion.ring,
            )}
          >
            <Animated.View
              style={composeStyles<AnimatedStyle<ViewStyle>>(
                styles.dot,
                own.dot,
                { backgroundColor: color },
                motion.dot,
              )}
            />
          </Animated.View>
        </View>
        <ControlLabel isDisabled={isDisabled} line={line}>
          {children}
        </ControlLabel>
      </Pressable>
      <ControlMessage
        description={description}
        id={messageId}
        isDisabled={isDisabled}
      />
    </View>
  )
}

/**
 * A labelled set of radio buttons with one selected value between them. The
 * value is React Stately's, as web's is: pass `value` with `onChange` to
 * control it, or `defaultValue` to let the group keep its own, and each
 * `Radio` inside names the entry it stands for. Disabled, read-only and the
 * error state reach every button from here.
 *
 * ```tsx
 * <RadioGroup defaultValue="first" label="Label">
 *   <Radio value="first">First item</Radio>
 *   <Radio value="second">Second item</Radio>
 * </RadioGroup>
 * ```
 *
 * A screen reader hears it as a radio group named by its label. On the web
 * the line under it describes the group, as web's does; on iOS and Android
 * it is read after the buttons, where it sits. `style`, `ref` and `testID`
 * land on the group as a whole, which is the element a layout positions.
 */
function RadioGroup({
  children,
  defaultValue,
  description,
  error,
  isDisabled = false,
  isReadOnly = false,
  label,
  onChange,
  orientation = 'vertical',
  style,
  value,
  ...props
}: RadioGroupProps) {
  const theme = useTheme()
  const state = useRadioGroupState({
    defaultValue,
    isDisabled,
    isReadOnly,
    onChange,
    orientation,
    value,
  })
  const labelId = useId()
  const messageId = useId()
  const labelRole = useTypeRole('tLabel')

  const own = groupStylesOf(theme)
  const horizontal = orientation === 'horizontal'

  if (horizontal) {
    warnDeprecated(
      'RadioGroup',
      'orientation="horizontal"',
      'still lays the buttons along a line. Leave `orientation` out, or use a SegmentedControl for a short row of choices',
    )
  }
  const store = useChoiceStore<string>(state.selectedValue, (next) => {
    state.setSelectedValue(next)
  })
  const context = useMemo(
    () => ({ horizontal, isDisabled, isReadOnly, store }),
    [horizontal, isDisabled, isReadOnly, store],
  )
  const invalid = error !== undefined
  const message = messageOf(description, error)

  return (
    <View
      {...GROUP}
      {...props}
      aria-labelledby={labelId}
      role="radiogroup"
      {...lineOf(messageId, message)}
      style={composeStyles<ViewStyle>(own.root, style)}
    >
      <NativeText
        id={labelId}
        style={composeStyles<TextStyle>(
          labelRole,
          own.label,
          isDisabled ? own.labelDisabled : undefined,
          invalid ? own.labelError : undefined,
        )}
      >
        {label}
      </NativeText>
      <View
        style={composeStyles<ViewStyle>(
          own.items,
          horizontal ? own.itemsHorizontal : undefined,
        )}
      >
        <RadioGroupContext value={context}>{children}</RadioGroupContext>
      </View>
      {message === undefined ? null : (
        <View style={own.messageLine}>
          <FieldMessageText
            id={messageId}
            isDisabled={isDisabled}
            isError={invalid}
          >
            {message}
          </FieldMessageText>
        </View>
      )}
    </View>
  )
}

// A press's selection. Built by a call rather than declared in the
// component, which is what react-perf's jsx-no-new-function-as-prop is after;
// the React Compiler memoises the result on its inputs.
function selectOf(store: ChoiceStore<string>, value: string) {
  return () => {
    store.choose(value)
  }
}

// The ring's colour, eased to as the state changes, and the dot growing in
// from nothing once the button is chosen and shrinking out once it is not.
function useRadioMotion(color: string, isSelected: boolean) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const timing = {
    duration: motion.durationShort2,
    easing: Easing.bezier(...motion.easingStandard),
    reduceMotion: motionMode,
  }
  const scale = isSelected ? 1 : 0

  const ring = useAnimatedStyle(() => {
    'worklet'
    return {
      borderColor: reduceMotion ? color : withTiming(color, timing),
    }
  })
  const dot = useAnimatedStyle(() => {
    'worklet'
    return {
      transform: [{ scale: reduceMotion ? scale : withTiming(scale, timing) }],
    }
  })

  return { dot, ring }
}

export { Radio, RadioGroup }
export type { RadioGroupOrientation, RadioGroupProps, RadioProps }
