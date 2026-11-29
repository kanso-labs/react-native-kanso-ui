import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { use } from 'react'
import {
  Text as NativeText,
  StyleSheet,
  useWindowDimensions,
} from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'

import type {
  ButtonLinkForm,
  ButtonPressForm,
  ButtonToggleForm,
} from '../../button'
import type { PaletteName } from '../../button/palettes'
import type { IconStep, IconStyle } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'
import type { TypeRole } from '../../typography/roles'

import {
  AnimatedPressable,
  buttonStyles,
  HEIGHTS,
  OUTLINE_WIDTHS,
  PRESSED_CORNERS,
  pressThen,
  toggleState,
  useButtonAction,
  useCorner,
  useSlotTrigger,
} from '../../button'
import {
  ButtonGroupItemContext,
  groupCornersOf,
  groupPressHandlers,
  groupSelectionOf,
  groupStyles,
  groupWidthThen,
  useGroupShift,
} from '../../button/group'
import { palettesOf } from '../../button/palettes'
import {
  busyAs,
  CONCEALED,
  PendingContent,
  PendingRing,
  pendingStyles,
  usePending,
} from '../../button/pending'
import { iconSizeOf, IconStyleContext } from '../../glyphs/icon-style'
import { hitSlop, usePressFeedback } from '../../press'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

// The buttons spec page's five colour styles, five sizes and two shapes, as
// kanso-ui's Button draws them. The variant carries colour and the size
// carries geometry, so the two never argue: the padding belongs to the size
// alone, and a text button is as wide as a filled one at the same size.
//
// The colour pairs are the page's: filled on primary, tonal on secondary
// container, outlined with an outline-variant rule and an on-surface-variant
// label, text on primary, and elevated on surface container low with a
// primary label. Elevated is the one variant whose shadow is part of it: it
// rests at elevation 1, rises to 2 under a pointer and settles back while
// pressed, where filled and tonal rest flat and lift to 1 under a pointer
// only. The shadow is the theme's `boxShadow` value, which React Native draws
// on iOS and Android as React Native Web draws it in a browser.
//
// The state layers, the ripple and the focus ring are src/press's, drawn in
// the label's colour over the container, as on web.
//
// **Disabled is the page's colour at an opacity, translucent.** A container
// is on-surface at the `disabledContainer` opacity, and the label on-surface
// at `disabledContent`, over whatever the button sits on rather than mixed
// over the surface role as web's are; src/button/palettes.ts gives the
// reason. Disabled drops the shadow, since a shadow says a control is there
// to press.
//
// **A toggle is the same button reporting a state.** Given `isSelected`,
// `defaultSelected` or `onChange` it takes the page's second pair of colour
// roles for its variant: a filled toggle rests on surface container with an
// on-surface-variant label and takes primary once selected, a tonal one moves
// from the secondary container pair to secondary, an elevated one keeps its
// low surface until it takes primary, and an outlined one swaps its rule for
// the inverse surface pair. The page gives text no pair, so a text button
// given those props stays a plain one.
//
// **A pending button keeps its place.** Given `isPending` the label and the
// icon are hidden where they stand, so the button keeps its width, and an
// indeterminate ring is drawn over them in the label's colour, at the label's
// type size times the device's text size, which is what web's `1em` reads.
// The button keeps its focus and its ring and takes no press, so a double tap
// cannot run the action twice: neither `onPress` nor `onLongPress` is called,
// and a toggle keeps its state until it clears. It reports itself busy, and
// src/button's pending.tsx says the change out loud.
//
// **The corner is a shape the button morphs between.** `round` rests as the
// pill and `square` at the size's square corner: 12dp up to the page's S,
// 16dp at M and 28dp above. A press tightens either to the size's pressed
// corner, 8dp, 12dp or 16dp, and a toggle trades its shape for the other
// once selected. The corner eases through Reanimated, as src/button's
// `useCorner` sets out.
//
// **A ButtonGroup around it hands it what the group decides**, through
// src/button's group.ts: its size, unless the button names its own, whether
// it is disabled, a connected group's corners in place of its own shape, and
// a standard group's widening while it or a neighbour is pressed, which the
// button takes as inline padding. In a group that selects, the group keeps
// the selection by the buttons' `id`s, and a button there is a toggle of the
// group's whatever its own props say: a radio in a group that chooses one,
// and a button reporting its state in one that chooses several. A `text`
// button keeps its plain colours there, and draws its selection by nothing
// but a connected group's corners, as on web.
//
// The forms, the toggle's state, what a press does and the corner's ease are
// src/button's, shared with IconButton.

type ButtonForm =
  | ButtonLinkForm
  | ButtonPressForm
  | (ButtonToggleForm & {
      /**
       * A toggle takes any variant but `text`, which the page gives no
       * selected colours.
       */
      readonly variant?: Exclude<ButtonVariant, 'text'>
    })

type ButtonProps = ButtonForm &
  Omit<PressableProps, 'children' | 'disabled' | 'style'> & {
    /** The label. */
    readonly children?: ReactNode
    /**
     * Draws no press ripple. The state layer is unaffected.
     * @default false
     */
    readonly disableRipple?: boolean
    /**
     * An icon before the label, at the page's icon size for the button's
     * size: 20dp at `xs` and `md`, 24dp at `lg`, 32dp at `xl` and 40dp at
     * `xxl`. The slot hands it the label's colour and that size through
     * `useIconStyle()`.
     */
    readonly icon?: ReactNode
    /** The key a ButtonGroup that selects reports the button by. */
    readonly id?: string
    /**
     * Draws the button disabled, and takes no presses.
     * @default false
     */
    readonly isDisabled?: boolean
    readonly ref?: Ref<ComponentRef<typeof View>>
    /**
     * The corner the button rests at: `round` is the pill, `square` the
     * page's rounded rectangle, 12dp up to `md`, 16dp at `lg` and 28dp above.
     * Either tightens while pressed, and a toggle trades one for the other
     * once selected.
     * @default 'round'
     */
    readonly shape?: ButtonShape
    /**
     * Control height: `xs` 32dp, `md` 40dp, `lg` 56dp, `xl` 96dp, `xxl` 136dp,
     * the buttons spec page's XS, S, M, L and XL, each with its own padding
     * and type role. `md` is the page's default. The height is a floor, so a
     * label that wraps, or that the device's text size enlarges, grows the
     * button rather than running out of it.
     * @default the size of the ButtonGroup around it, else 'md'
     */
    readonly size?: ButtonSize
    readonly style?: StyleProp<ViewStyle>
    /**
     * How much weight the button pulls. `filled` and `tonal` carry a container
     * of their own; `outlined` and `text` sit on the page; `elevated` sits on
     * a low surface and lifts off it with a shadow, for a button that has to
     * separate from a busy background rather than from the page.
     * @default 'filled'
     */
    readonly variant?: ButtonVariant
  }

type ButtonShape = 'round' | 'square'

type ButtonSize = 'lg' | 'md' | 'xl' | 'xs' | 'xxl'

type ButtonVariant = 'elevated' | 'filled' | 'outlined' | 'text' | 'tonal'

type ToggleVariant = Exclude<ButtonVariant, 'text'>

// The disabled container each variant draws. Filled, tonal and elevated share
// one, which is the page's single disabled container for all three.
const DISABLED: Readonly<Record<ButtonVariant, PaletteName>> = {
  elevated: 'filledDisabled',
  filled: 'filledDisabled',
  outlined: 'outlinedDisabled',
  text: 'textDisabled',
  tonal: 'filledDisabled',
}

// The icon each size draws, from the page's size token sets, as a step of the
// icon scale. `xl`'s 32dp falls between the scale's 24 and 40, so it is
// written out.
const ICON_SIZES: Readonly<Record<ButtonSize, IconStep | number>> = {
  lg: 'iconLg',
  md: 'iconMd',
  xl: 32,
  xs: 'iconMd',
  xxl: 'iconXl',
}

// The type role each size sets its label in, taken whole: label-large for the
// two small sizes, then title-medium, headline-small and headline-large.
const ROLES: Readonly<Record<ButtonSize, TypeRole>> = {
  lg: 'titleMedium',
  md: 'labelLarge',
  xl: 'headlineSmall',
  xs: 'labelLarge',
  xxl: 'headlineLarge',
}

// The square corner each size rests at, and a round toggle takes once
// selected.
const SQUARE_CORNERS = {
  lg: 'lg',
  md: 'md',
  xl: 'xl',
  xs: 'md',
  xxl: 'xl',
} as const satisfies Record<ButtonSize, keyof ResolvedTheme['radii']>

// Which container a toggle draws, selected and not.
const TOGGLE_PALETTES: Readonly<
  Record<
    ToggleVariant,
    Readonly<Record<'selected' | 'unselected', PaletteName>>
  >
> = {
  elevated: { selected: 'elevatedToggleSelected', unselected: 'elevated' },
  filled: { selected: 'filledToggleSelected', unselected: 'filledToggle' },
  outlined: { selected: 'outlinedToggleSelected', unselected: 'outlined' },
  tonal: { selected: 'tonalToggleSelected', unselected: 'tonal' },
}

const styles = StyleSheet.create({
  // The label sits in the middle of a button wider than it, one stretched by
  // a column or given a width, as the page draws every button, and a button
  // is never wider than what holds it.
  base: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    maxWidth: '100%',
  },
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  // A label too long for the row wraps, its lines centred, and grows the
  // button with it.
  label: {
    flexShrink: 1,
    textAlign: 'center',
  },
})

// Each size's block padding, which keeps a wrapped label off the pill's
// edge; see `sizesOf`.
function blockPaddings({
  spacing,
}: ResolvedTheme): Readonly<Record<ButtonSize, number>> {
  return {
    lg: spacing.md,
    md: spacing.sm,
    xl: spacing.xl,
    xs: spacing.xs,
    xxl: spacing.xxl,
  }
}

// Each size's inline padding. The two largest are literals: 48 and 64 are not
// steps of the spacing scale, and the scale should not grow to fit one
// component. `xs` pads 12 a side, the extra-small token set's leading and
// trailing space.
function inlinePaddings({
  spacing,
}: ResolvedTheme): Readonly<Record<ButtonSize, number>> {
  return { lg: spacing.xl, md: spacing.lg, xl: 48, xs: spacing.md, xxl: 64 }
}

const shadowsOf = themedStyles(({ shadows }) =>
  StyleSheet.create({
    elevation1: { boxShadow: shadows.elevation1 },
    elevation2: { boxShadow: shadows.elevation2 },
  }),
)

// The five sizes, from the page's size token sets: the container height, the
// padding, and the gap before an icon. The height is a floor rather than a
// fixed size, and the block padding is what keeps a wrapped label off the
// pill's edge: a step short of a single line's own inset, so a label on one
// line still draws exactly the page's height.
const sizesOf = themedStyles((theme) => {
  const { sizing, spacing } = theme
  const block = blockPaddings(theme)
  const inline = inlinePaddings(theme)

  return StyleSheet.create({
    lg: {
      gap: spacing.sm,
      minHeight: sizing.controlLg,
      paddingHorizontal: inline.lg,
      paddingVertical: block.lg,
    },
    md: {
      gap: spacing.sm,
      minHeight: sizing.controlSm,
      paddingHorizontal: inline.md,
      paddingVertical: block.md,
    },
    xl: {
      gap: spacing.md,
      minHeight: sizing.controlXl,
      paddingHorizontal: inline.xl,
      paddingVertical: block.xl,
    },
    xs: {
      gap: spacing.sm,
      minHeight: sizing.controlXs,
      paddingHorizontal: inline.xs,
      paddingVertical: block.xs,
    },
    xxl: {
      gap: spacing.lg,
      minHeight: sizing.controlXxl,
      paddingHorizontal: inline.xxl,
      paddingVertical: block.xxl,
    },
  })
})

// The outlined button draws its rule inside the size the other variants
// take, as the page's buttons do: the padding gives up what the rule takes,
// on every side, so an outlined and a filled button with one label are one
// width, and one height too once the label wraps past the height's floor.
const outlinedSizesOf = themedStyles((theme) => {
  const block = blockPaddings(theme)
  const inline = inlinePaddings(theme)

  function outlined(size: ButtonSize): ViewStyle {
    return {
      borderWidth: OUTLINE_WIDTHS[size],
      paddingHorizontal: inline[size] - OUTLINE_WIDTHS[size],
      paddingVertical: block[size] - OUTLINE_WIDTHS[size],
    }
  }

  return StyleSheet.create({
    lg: outlined('lg'),
    md: outlined('md'),
    xl: outlined('xl'),
    xs: outlined('xs'),
    xxl: outlined('xxl'),
  })
})

/**
 * The design's button, at five emphasis levels and five control heights,
 * round or square, with web's props and values. Given `href` it is a link with
 * the same appearance, and given `isSelected`, `defaultSelected` or
 * `onChange` it is a toggle, which reports its state to a screen reader and
 * draws the page's second pair of colour roles for its variant.
 *
 * ```tsx
 * <Button defaultSelected variant="tonal">
 *   Label
 * </Button>
 * ```
 *
 * A column stretches a button across it, as it does any view, and as a flex
 * column does a button on web; a column that should hold its buttons at their
 * labels' width says so with `alignItems`.
 *
 * The two sizes under 48dp tall, `xs` and `md`, take presses over a 48dp
 * target through `hitSlop`, which a `hitSlop` of the call site's own replaces.
 * `style`, `ref` and `testID` land on the `Pressable`.
 */
function Button({
  accessibilityHint,
  children,
  defaultSelected,
  delayLongPress,
  disableRipple = false,
  hitSlop: ownHitSlop,
  href,
  icon,
  id,
  isDisabled: ownDisabled = false,
  isPending = false,
  isSelected,
  onBlur,
  onChange,
  onFocus,
  onHoverIn,
  onHoverOut,
  onLayout,
  onLongPress,
  onPress,
  onPressIn,
  onPressOut,
  pendingLabel,
  ref,
  shape = 'round',
  size: ownSize,
  slot,
  style,
  type,
  variant = 'filled',
  ...props
}: ButtonProps) {
  const theme = useTheme()
  // A ButtonGroup around the button hands it a size, which one named here
  // still beats, and its part in the group; src/button's group.ts sets it out.
  const group = use(ButtonGroupItemContext)
  const size = ownSize ?? group?.size ?? 'md'
  const isDisabled = ownDisabled || group?.isDisabled === true
  const membership = groupSelectionOf(group, id)
  const role = useTypeRole(ROLES[size])
  const { fontScale } = useWindowDimensions()
  // A link is never pending, as on web, where its props have no such state.
  const pending = href === undefined && isPending
  const ringLabel = usePending(pending, pendingLabel)

  // The three props that make this a toggle, read as web reads them. The
  // types keep them off a `text` button; the check here keeps a call site
  // that slipped past them a plain button. A group that selects keeps the
  // selection itself, so they mean nothing there.
  const isToggle =
    membership === undefined &&
    variant !== 'text' &&
    (defaultSelected !== undefined ||
      isSelected !== undefined ||
      onChange !== undefined)
  const action = useButtonAction({
    defaultSelected,
    href,
    isSelected,
    isToggle,
    onChange,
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
  // A text button in a selecting group takes part in its selection but
  // draws none of it, since the page gives text no selected colours.
  const toggles = variant !== 'text' && (isToggle || membership !== undefined)
  const selected = toggles && (membership?.selected ?? action.selected)
  const colors =
    palettesOf(theme)[
      isDisabled
        ? DISABLED[variant]
        : variant !== 'text' && toggles
          ? TOGGLE_PALETTES[variant][selected ? 'selected' : 'unselected']
          : variant
    ]

  // The width a standard group widens the button from, recorded as it is
  // laid out, before the press feedback that tells the group of a press.
  const width = useSharedValue(0)
  const feedback = usePressFeedback({
    color: colors.content,
    disabled: isDisabled,
    disableRipple,
    onBlur,
    onFocus,
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    ...groupPressHandlers(group, width, pressIn, pressOut),
    pending,
  })

  const { radii } = theme
  const resting =
    (shape === 'square') !== selected ? radii[SQUARE_CORNERS[size]] : radii.pill
  const shaped = useCorner(
    groupCornersOf(group, feedback, membership?.selected ?? action.selected) ??
      (feedback.pressed ? radii[PRESSED_CORNERS[size]] : resting),
    groupWidthThen(group, width, onLayout),
  )
  const border = variant === 'outlined' ? OUTLINE_WIDTHS[size] : 0
  const shift = useGroupShift(
    group,
    inlinePaddings(theme)[size] - border,
    'padding',
  )

  return (
    <AnimatedPressable
      id={id}
      role={href === undefined ? 'button' : 'link'}
      {...(isToggle ? toggleState(action.selected) : undefined)}
      {...membership?.accessibility}
      {...(pending ? busyAs(ringLabel) : undefined)}
      {...props}
      {...triggerProps}
      {...feedback.handlers}
      disabled={isDisabled}
      hitSlop={ownHitSlop ?? hitSlop(theme.sizing[HEIGHTS[size]])}
      onLayout={shaped.onLayout}
      onLongPress={pending ? undefined : longPress}
      onPress={
        pending
          ? undefined
          : membership === undefined
            ? action.onPress
            : pressThen(action.onPress, membership.toggle)
      }
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.base,
        sizesOf(theme)[size],
        variant === 'outlined' ? outlinedSizesOf(theme)[size] : undefined,
        group?.style,
        colors.container,
        shadowOf(variant, feedback, isDisabled, theme),
        shaped.corner,
        shift,
        group?.keepsTarget === true ? groupStyles.target : undefined,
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
      {icon === undefined ? null : (
        <PendingContent isPending={pending}>
          <IconStyleContext
            value={iconStyleOf(colors.content, theme.sizing, size)}
          >
            {icon}
          </IconStyleContext>
        </PendingContent>
      )}
      {children === undefined ? null : (
        <NativeText
          {...(pending ? CONCEALED : undefined)}
          // React Native sizes the label by its width on one line, and
          // Android's default high-quality line breaking, which weighs the
          // whole paragraph, can push its last word onto a line of its own
          // at that width: a label as wide as its button lost it to a line it
          // had no room for (#853). Greedy breaking keeps a line that fits
          // the width, and a label too long for the row still wraps.
          style={composeStyles<TextStyle>(
            role,
            styles.label,
            colors.label,
            pending ? pendingStyles.hidden : undefined,
          )}
          textBreakStrategy="simple"
        >
          {children}
        </NativeText>
      )}
      {pending ? (
        <PendingRing
          color={colors.content}
          diameter={theme.typography[`${ROLES[size]}Size`] * fontScale}
          label={ringLabel}
        />
      ) : null}
    </AnimatedPressable>
  )
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
  size: ButtonSize,
): IconStyle {
  return { color, size: iconSizeOf(sizing, ICON_SIZES[size]) }
}

// The shadow a variant draws in its state: elevated rests at 1 and rises to 2
// under a pointer, filled and tonal rest flat and rise to 1, and a press
// brings each back to where it rests.
function shadowOf(
  variant: ButtonVariant,
  {
    hovered,
    pressed,
  }: { readonly hovered: boolean; readonly pressed: boolean },
  isDisabled: boolean,
  theme: ResolvedTheme,
): undefined | ViewStyle {
  const lifted = hovered && !pressed

  if (isDisabled) {
    return undefined
  }

  if (variant === 'elevated') {
    return shadowsOf(theme)[lifted ? 'elevation2' : 'elevation1']
  }

  return (variant === 'filled' || variant === 'tonal') && lifted
    ? shadowsOf(theme).elevation1
    : undefined
}

export { Button }
export type { ButtonProps, ButtonShape, ButtonSize, ButtonVariant }
