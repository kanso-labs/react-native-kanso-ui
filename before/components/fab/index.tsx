import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { Text as NativeText, StyleSheet, View } from 'react-native'
import Animated from 'react-native-reanimated'

import type { ButtonLinkForm, ButtonPressForm } from '../../button'
import type { FabSize, FabTone, FabVariant } from '../../fab'
import type { IconStyle } from '../../glyphs/icon-style'

import {
  AnimatedPressable,
  buttonStyles,
  useButtonAction,
  useCorner,
  useSlotTrigger,
} from '../../button'
import {
  extendedFabSizesOf,
  fabCornersOf,
  fabDrawnSize,
  fabIconSizeOf,
  fabLabelOf,
  fabPalettesOf,
  fabShadowOf,
  fabSizesOf,
} from '../../fab'
import { IconStyleContext } from '../../glyphs/icon-style'
import { usePressFeedback } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// Kanso's floating action button, from its Fab page and the `k-fab` classes,
// as kanso-ui's Fab draws it: the one action people take most on a phone
// screen, raised over the content on `shadow-kanso-2`, the level Kanso gives
// what floats. It is 56dp tall with a `radius-kanso-lg` corner and a 24dp
// icon; given a label it is the extended FAB, the label in `t-label-strong`
// at 16dp after the icon, 16dp in from the start and 20dp from the end, 8dp
// between them. Kanso has one size, so `lg` and `xl` are deprecated and draw
// it too, with a warning in development.
//
// The colours, by `tone` and `variant`: `filled` draws the tone itself,
// Kanso's `ink` FAB by default or its `accent` one, and `tonal` the tone's
// quieter pair, `container` or `accent-soft`. The accent FAB is for a screen
// whose one highlighted action it is, with no accent button beside it.
// `primary`, `secondary` and `tertiary` are deprecated: `primary` draws
// `accent`, and the other two `ink`.
//
// The hover, focus and pressed layers are the label colour at Kanso's 8%,
// 10% and 12%, and a pointer's press is the ripple alone, at the same 12%,
// with the flat layer only in its place, so the two never stack; src/press
// sets it out. Nothing lifts on hover. **A press tightens the corner** from
// `radius-kanso-lg` to `radius-kanso-md`, Kanso's Fab page's change of shape
// as well as tone, easing on the emphasised curve as Button's corner does,
// and at once under reduced motion. Kanso's 96% shrink is not drawn: the
// family keeps Material Design's morph in its place, as Button does. Focus
// is Kanso's ring, 2dp in the `focus-ring` role, 2dp outside. Kanso gives no
// disabled FAB; a disabled one takes the disabled look every Kanso button
// takes, `ink` at 12% behind a label at 38%, and drops its shadow.
//
// It is placed as any view is. A column stretches the extended form as it
// does a Button, so a FAB floating over a screen takes its place from the
// call site's `style`.
//
// What a press does, the link form and the slot it fills in an overlay are
// src/button's, shared with Button and IconButton. The metrics and colours
// are src/fab's, shared with FabMenu's FAB.

type FabNaming =
  | {
      /**
       * What the FAB does, in words. A FAB without a `label` is an icon
       * alone, which has no name of its own, so it needs this; with a
       * `label` the label is its name.
       */
      readonly 'aria-label': string
      readonly label?: never
    }
  | {
      readonly 'aria-label'?: string
      /**
       * A label after the icon, which makes this the extended FAB: as tall
       * as the size, as wide as what it holds.
       */
      readonly label: ReactNode
    }

// A plain button's form, without the pending state web's FAB leaves out.
// The two are named `never`, so a FAB given them does not compile.
type FabPressForm = Omit<ButtonPressForm, 'isPending' | 'pendingLabel'> & {
  readonly isPending?: never
  readonly pendingLabel?: never
}

type FabProps = (ButtonLinkForm | FabPressForm) &
  FabNaming &
  Omit<PressableProps, 'aria-label' | 'children' | 'disabled' | 'style'> & {
    /**
     * The FAB's icon. The FAB hands it its colour and the size's icon size
     * through `useIconStyle()`.
     */
    readonly children?: ReactNode
    /**
     * Draws no press ripple, and draws the flat pressed layer in its place.
     * The hover and focus layers are unaffected.
     * @default false
     */
    readonly disableRipple?: boolean
    /**
     * Draws the FAB disabled, without its shadow, and takes no presses.
     * @default false
     */
    readonly isDisabled?: boolean
    readonly ref?: Ref<ComponentRef<typeof View>>
    /**
     * Kanso's one size, `md`, 56dp. `lg` and `xl` are deprecated and draw it
     * too, with a warning in development.
     * @default 'md'
     */
    readonly size?: FabSize
    readonly style?: StyleProp<ViewStyle>
    /**
     * The colour the FAB is drawn in: `ink`, Kanso's FAB, or `accent`, the
     * product's colour, for a screen whose one highlighted action it is.
     * `primary` is deprecated and draws `accent`; `secondary` and `tertiary`
     * are deprecated and draw `ink`.
     * @default 'ink'
     */
    readonly tone?: FabTone
    /**
     * `filled` draws the tone itself, Kanso's FAB; `tonal` draws its quieter
     * pair, `container` for ink and `accent-soft` for accent.
     * @default 'filled'
     */
    readonly variant?: FabVariant
  }

const styles = StyleSheet.create({
  // The icon and the label sit in the middle of the container, and a row
  // never squeezes it.
  base: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 0,
    justifyContent: 'center',
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  label: {
    flexShrink: 1,
  },
})

/**
 * A screen's primary action, raised over its content. Its icon is its
 * children; given a `label` it is the extended FAB, with the label after the
 * icon. Given `href` it is a link with the same appearance.
 *
 * ```tsx
 * <Fab aria-label="Label">
 *   <PlusIcon />
 * </Fab>
 * ```
 *
 * Without a `label` it is an icon alone, so `aria-label` is required there.
 * `style`, `ref` and `testID` land on the `Pressable`, which is what a call
 * site positions over its screen.
 */
function Fab({
  accessibilityHint,
  children,
  delayLongPress,
  disableRipple = false,
  href,
  isDisabled = false,
  label,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onLayout,
  onLongPress,
  onPress,
  onPressIn,
  onPressOut,
  ref,
  size = 'md',
  slot,
  style,
  tone = 'ink',
  type,
  variant = 'filled',
  ...props
}: FabProps) {
  const theme = useTheme()
  const drawn = fabDrawnSize(size, 'Fab')
  const role = useTypeRole('tLabelStrong')
  const action = useButtonAction({
    defaultSelected: undefined,
    href,
    isSelected: undefined,
    isToggle: false,
    onChange: undefined,
    onPress,
    slot: slot ?? 'default',
    type,
  })
  const {
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    onLongPress: longPress,
    onPressIn: pressIn,
    onPressOut: pressOut,
    ...triggerProps
  } = useSlotTrigger({
    accessibilityHint,
    delayLongPress,
    href,
    onHoverIn,
    onHoverOut,
    onLongPress,
    onPressIn,
    onPressOut,
    ref,
    slot,
  })
  const palettes = fabPalettesOf(theme)
  const colors = isDisabled ? palettes.disabled : palettes[variant][tone]
  const feedback = usePressFeedback({
    color: colors.content,
    disabled: isDisabled,
    disableRipple,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    onPressIn: pressIn,
    onPressOut: pressOut,
  })
  const corners = fabCornersOf(theme)
  const shaped = useCorner(
    feedback.pressed ? corners.pressed : corners.rest,
    onLayout,
  )
  const isExtended = label !== undefined

  return (
    <AnimatedPressable
      role={href === undefined ? 'button' : 'link'}
      {...props}
      {...triggerProps}
      {...feedback.handlers}
      disabled={isDisabled}
      onLayout={shaped.onLayout}
      onLongPress={longPress}
      onPress={action.onPress}
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.base,
        isExtended
          ? extendedFabSizesOf(theme)[drawn]
          : fabSizesOf(theme)[drawn],
        colors.container,
        fabShadowOf(isDisabled, theme),
        shaped.corner,
        feedback.ring,
        style,
      )}
    >
      <Animated.View
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          buttonStyles.clip,
          shaped.corner,
        )}
      >
        {feedback.layer}
      </Animated.View>
      {children === undefined ? null : (
        <View style={styles.icon}>
          <IconStyleContext
            value={iconStyleOf(colors.content, fabIconSizeOf(theme))}
          >
            {children}
          </IconStyleContext>
        </View>
      )}
      {isExtended ? (
        <NativeText
          style={composeStyles<TextStyle>(
            role,
            fabLabelOf(theme).label,
            styles.label,
            colors.label,
          )}
          // Greedy line breaking on Android, as a button's label has, so a
          // label as wide as the FAB keeps its last word (#853).
          textBreakStrategy="simple"
        >
          {label}
        </NativeText>
      ) : null}
    </AnimatedPressable>
  )
}

function iconStyleOf(color: string, size: number): IconStyle {
  return { color, size }
}

export { Fab }
export type { FabProps, FabSize, FabTone, FabVariant }
