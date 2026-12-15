import type { ComponentRef, ReactNode, Ref } from 'react'
import type { PressableProps, StyleProp, View, ViewStyle } from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { use, useId } from 'react'
import { Text as NativeText, Platform, StyleSheet } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'

import type {
  ButtonLinkForm,
  ButtonPressForm,
  ButtonToggleForm,
} from '../../button'
import type { PaletteName } from '../../button/palettes'
import type { DrawnSize } from '../../button/size'
import type { ButtonAvailability } from '../../button/unavailable'
import type { IconStyle } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import {
  AnimatedPressable,
  buttonStyles,
  HEIGHTS,
  OUTLINE_WIDTH,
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
import { palette, palettesOf } from '../../button/palettes'
import {
  BUSY,
  PendingContent,
  PendingRing,
  usePending,
} from '../../button/pending'
import { drawnSize } from '../../button/size'
import { ButtonStylesContext } from '../../button/slots'
import { StandardIconColorContext } from '../../button/standard'
import { paletteWith, stylesWith } from '../../button/styles'
import {
  describedByOf,
  unavailablePalette,
  unavailableProps,
  useUnavailableMark,
} from '../../button/unavailable'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { useMessages } from '../../i18n/provider'
import { hitSlop, TARGET_SIZE, usePressFeedback } from '../../press'
import { refsOf } from '../../ref'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { Tooltip } from '../tooltip'

// Kanso's icon button, from its IconButton page and the `k-iconbtn` classes,
// as kanso-ui's IconButton draws it: a circle holding an icon, under the
// variant names this library already gave them.
//
// - `standard` is Kanso's plain icon button: an `ink` icon over nothing, for
//   app bars, rows and toolbars. A surface that gives its icon buttons a
//   colour of its own, as a vibrant Toolbar does, names it through
//   src/button's standard.ts.
// - `tonal` is the `ink` icon on `container`.
// - `filled` is Kanso's ink icon button: `on-ink` on `ink`.
// - `outlined` is the `ink` icon inside a 1dp `outline` ring, the role Kanso
//   gives every control boundary: 3.3:1 on paper in light and 5.6:1 in dark.
//
// The colours are src/button/palettes.ts's, shared with Button.
//
// **The sizes and the shapes are Material Design's expressive icon
// button's**, drawn in Kanso's colours, as Button's are: `xs` 32dp, `md`
// 40dp and `lg` 56dp, the same heights Button uses, so the two line up
// beside each other in a row. The icon is Kanso's 20dp at `xs` and its 24dp
// standing-alone size above. The scale stops at Kanso's largest control,
// 56dp, so `xl` and `xxl` are deprecated and draw `lg`, with a warning in
// development; see src/button/size.ts. The two smallest take presses over a
// 48dp target through `hitSlop`.
//
// **The layers are the icon's colour over the container** at Kanso's 8%,
// 10% and 12% for hover, keyboard focus and a press. A pointer's press is
// the ripple alone, at the same 12%, and the flat pressed layer is drawn
// only in its place, so the two never stack, as Button's are; src/press sets
// it out. Focus is Kanso's ring, 2dp in the `focus-ring` role, 2dp outside.
//
// **The corner morphs.** It softens from the circle to a rounded square
// while pressed, `radius-kanso-sm`, 8dp, at the two small sizes and
// `radius-kanso-md`, 12dp, at `lg`, which is Material Design's expressive
// shape morph, kept where Kanso's own page has the button stay a circle. It
// eases as Button's does.
//
// **A toggle is the same button reporting a state.** Given `isSelected`,
// `defaultSelected` or `onChange` it reports its state to a screen reader. A
// selected toggle rests at the size's pressed corner rather than the circle,
// Material Design's round-to-square toggle, so it differs from an unselected
// one in its container, or for a standard one its icon's colour, and its
// shape: two cues, and the shape is not told by colour.
//
// - `filled` fills `ink` once selected, Kanso's toggle. It rests on
//   `container`, since at rest in `ink` it would already look selected.
// - `standard` keeps no container once selected, Material Design's standard
//   toggle: its icon rests in `ink-muted` while unselected and turns `ink`
//   once selected, and the button takes the tighter corner, which shows in
//   its hover and press layers. So a selection shows at rest, without a
//   hover or a press, in the icon's colour alone, a pair under 3:1, and the
//   second cue Kanso asks for is the call site's: a different glyph once
//   selected, such as a filled icon, as Material Design's standard toggle
//   has. Filling it `ink` as well would make it the same square as a
//   selected filled toggle. Where a surface names the standard colour, both states take it,
//   so its contrast holds on the surface's own container, and the corner
//   tells them apart there.
// - `outlined` stays the edged button once selected, as Button's outlined
//   toggle does: its ring turns `ink` around a `container` fill, so an
//   outlined and a filled toggle side by side still read as the two
//   variants they are.
// - `tonal` lifts to `kanso-surface` once selected, inside a 1dp `ink` edge
//   at `shadow-kanso-1`, the selected segment's state, as Button's tonal
//   toggle does; the edge is drawn transparent at rest so the toggle keeps
//   its size.
//
// Give a toggle a filled glyph for its selected state where the icon has
// one: it is a further cue beside the corner, and the icon is the call
// site's, so the library cannot fill it.
//
// **Disabled is Kanso's**: an `ink` icon at 38% over nothing, and an
// outlined button's ring at 12%. Kanso would rather the button were left out
// than disabled. A disabled toggle that is selected keeps a container, `ink`
// at 12%, so its tighter corner still shows which state it is in.
//
// **Unavailable is a button that says why, in its tooltip**, as web's is.
// Given `unavailableReason` the button is reached and read but takes no
// press, as src/button's unavailable.ts sets out, and is drawn as Button's
// unavailable state is: over no fill inside a 1dp dashed `outline` ring, its
// icon in `ink-muted`. An icon has no room for words, so the reason is shown
// in a Tooltip of the button's own, after its name and the locale's mark,
// "Search · Needs a connection", while a pointer rests on it or a press is
// held on it, which is when this library's Tooltip opens. A screen reader
// reads the reason after the name whether or not the tooltip is open, as the
// button's description: the hint on iOS and Android, and on the web
// `aria-describedby` pointing at a copy of the reason inside the button,
// which nothing draws. Its tooltip names nothing itself, since the button
// describes itself, and it is the one that shows, so a `Tooltip` around an
// unavailable icon button is not needed. In a selecting ButtonGroup, whose
// buttons are toggles of the group's, a button with a reason is disabled
// instead.
//
// **A pending button keeps its place**, as Button's does: the icon is hidden
// where it stands and an indeterminate ring is drawn over it, in the icon's
// colour and at the icon's size, which is what web's `1em` reads there. The
// button keeps its focus and its ring, reports itself busy and takes no
// press until it clears, and src/button's pending.tsx says the change out
// loud.
//
// **A ButtonGroup around it hands it what the group decides**, as it does a
// Button, through src/button's group.ts: its size, whether it is disabled, a
// connected group's corners, and a standard group's widening while it or a
// neighbour is pressed, which the button takes as width. In a group that
// selects it is a toggle of the group's, by its `id`.
//
// The forms, the toggle's state, what a press does and the corner's ease are
// src/button's, shared with Button.

type IconButtonProps = ButtonAvailability &
  (ButtonLinkForm | ButtonPressForm | ButtonToggleForm) &
  Omit<PressableProps, 'aria-label' | 'children' | 'disabled' | 'style'> & {
    /**
     * What the button does, in words. Required rather than optional: an icon
     * on its own has no accessible name, so without this the control
     * announces nothing at all.
     */
    readonly 'aria-label': string
    /**
     * The icon. The button hands it its colour and the page's icon size for
     * the button's size through `useIconStyle()`.
     */
    readonly children?: ReactNode
    /**
     * Draws no press ripple. A press then draws its layer flat instead, at
     * the 12% the ripple reaches too. The hover and focus layers are
     * unaffected.
     * @default false
     */
    readonly disableRipple?: boolean
    /** The key a ButtonGroup that selects reports the button by. */
    readonly id?: string
    /**
     * Draws the button disabled, and takes no presses.
     * @default false
     */
    readonly isDisabled?: boolean
    readonly ref?: Ref<ComponentRef<typeof View>>
    /**
     * Control size: `xs` 32dp, `md` 40dp, `lg` 56dp, the same heights
     * `Button` uses, so the two line up beside each other in a row. The icon
     * is 20dp, 24dp and 24dp in turn. `xl` and `xxl` are deprecated and
     * render at `lg`, Kanso's largest, with a warning in development; use
     * `lg`.
     * @default the size of the ButtonGroup around it, else 'md'
     */
    readonly size?: IconButtonSize
    readonly style?: StyleProp<ViewStyle>
    /**
     * `standard` is an ink icon over nothing; `outlined` sits inside an
     * edge; `tonal` on a container; `filled` is the ink icon button.
     *
     * A `standard` toggle has no container, so at rest its selection shows
     * only in its icon's colour, `ink-muted` unselected and `ink` selected,
     * which is under 3:1. Give it a different glyph once selected, such as
     * a filled icon, as Material Design's standard toggle does, so the
     * state is not told by colour alone.
     * @default 'standard'
     */
    readonly variant?: IconButtonVariant
  }

type IconButtonSize = 'lg' | 'md' | 'xl' | 'xs' | 'xxl'

type IconButtonVariant = 'filled' | 'outlined' | 'standard' | 'tonal'

// The icon each size holds: Kanso's 20dp at `xs` and 24dp above.
const ICON_SIZES = {
  lg: 'kansoIconLg',
  md: 'kansoIconLg',
  xs: 'kansoIconMd',
} as const satisfies Record<DrawnSize, keyof ResolvedTheme['sizing']>

// Which container a toggle draws, selected and not; see the header.
const TOGGLE_PALETTES: Readonly<
  Record<
    IconButtonVariant,
    Readonly<Record<'selected' | 'unselected', PaletteName>>
  >
> = {
  filled: { selected: 'selectedInk', unselected: 'filledToggle' },
  outlined: { selected: 'selectedEdged', unselected: 'outlined' },
  standard: { selected: 'standard', unselected: 'standardToggle' },
  tonal: { selected: 'selectedLifted', unselected: 'tonalToggle' },
}

const styles = StyleSheet.create({
  // The icon sits in the middle of a square that a row never squeezes.
  base: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  // Kanso's 1dp edge, an outlined button's ring, a tonal toggle's and an
  // unavailable button's.
  edged: {
    borderWidth: OUTLINE_WIDTH,
  },
  // The copy of an unavailable button's reason the web describes it by,
  // which is not drawn, as web's `hidden` copy is not: a description is
  // read from an element that is not displayed, and text drawn inside the
  // button but left out of its `aria-label` is what axe's
  // `label-content-name-mismatch` refuses.
  reason: {
    display: 'none',
  },
})

// Square, so one control height sets both edges.
const sizesOf = themedStyles(({ sizing }) => {
  function square(size: DrawnSize): ViewStyle {
    const edge = sizing[HEIGHTS[size]]

    return { height: edge, width: edge }
  }

  return StyleSheet.create({
    lg: square('lg'),
    md: square('md'),
    xs: square('xs'),
  })
})

const shadowsOf = themedStyles(({ shadows }) =>
  StyleSheet.create({
    raised: { boxShadow: shadows.kanso1 },
  }),
)

/**
 * Kanso's icon button, at three control heights, with web's props and
 * values. Given `href` it is a link with the same appearance, and given
 * `isSelected`, `defaultSelected` or `onChange` it is a toggle, which reports
 * its state to a screen reader and, once selected, keeps its variant and
 * takes a tighter corner. The three forms are exclusive, so a toggle given
 * `href` does not compile.
 *
 * ```tsx
 * <IconButton aria-label="Label" defaultSelected variant="tonal">
 *   <Icon />
 * </IconButton>
 * ```
 *
 * Given `unavailableReason` it is unavailable rather than disabled: it stays
 * reachable, is read with the reason after its name, takes no press, and
 * shows its name and the reason in a tooltip of its own, so it needs no
 * `Tooltip` around it.
 *
 * ```tsx
 * <IconButton aria-label="Search" unavailableReason="Needs a connection">
 *   <SearchGlyph />
 * </IconButton>
 * ```
 *
 * The two sizes under 48dp, `xs` and `md`, take presses over a 48dp target
 * through `hitSlop`, which a `hitSlop` of the call site's own replaces.
 * `style`, `ref` and `testID` land on the `Pressable`.
 */
function IconButton(props: IconButtonProps) {
  const messages = useMessages()
  const group = use(ButtonGroupItemContext)
  const disabled = props.isDisabled === true || group?.isDisabled === true
  const toggled = groupSelectionOf(group, props.id) !== undefined
  const { unavailableReason } = props

  if (unavailableReason === undefined || disabled || toggled) {
    return <IconButtonBody {...props} />
  }

  // The tooltip shows the reason after the name, as Button draws it after
  // its label. It names nothing to a screen reader, since the button
  // describes itself, so it is the tooltip of a name, which hands the button
  // no hint; see the header.
  return (
    <Tooltip
      label={`${props['aria-label']}${messages.reasonSeparator}${unavailableReason}`}
    >
      <IconButtonBody {...props} />
    </Tooltip>
  )
}

// The icon button itself, inside the tooltip an unavailable one shows.
function IconButtonBody({
  accessibilityHint,
  children,
  defaultSelected,
  delayLongPress,
  disableRipple = false,
  hitSlop: ownHitSlop,
  href,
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
  size: ownSize,
  slot,
  style,
  type,
  unavailableReason,
  variant = 'standard',
  ...props
}: IconButtonProps) {
  const theme = useTheme()
  const reasonId = useId()
  const forced = useForcedColors()
  // A ButtonGroup around the button hands it a size, which one named here
  // still beats, and its part in the group; src/button's group.ts sets it out.
  const group = use(ButtonGroupItemContext)
  const size = drawnSize(ownSize ?? group?.size ?? 'md', 'IconButton')
  const isDisabled = ownDisabled || group?.isDisabled === true
  const membership = groupSelectionOf(group, id)
  // Unavailable only where it is not disabled already and not a selecting
  // group's toggle, which is disabled instead; see the header.
  const reasoned = unavailableReason !== undefined
  const isUnavailable = reasoned && !isDisabled && membership === undefined
  const unavailableMark = useUnavailableMark(isUnavailable)
  const disabled = isDisabled || (reasoned && membership !== undefined)
  // A link is never pending, as on web, where its props have no such state,
  // and nor is an unavailable button, which the types refuse it beside.
  const pending = href === undefined && !reasoned && isPending
  const ringLabel = usePending(pending, pendingLabel)

  // The three props that make this a toggle, read as web reads them. A group
  // that selects keeps the selection itself, so they mean nothing there. An
  // unavailable button is never a toggle: the types refuse the two together,
  // and one that slips past them is the unavailable button.
  const isToggle =
    !reasoned &&
    membership === undefined &&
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
    isUnavailable,
    onHoverIn,
    onHoverOut,
    onLongPress,
    onPressIn,
    onPressOut,
    ref,
    slot,
  })
  const toggles = isToggle || membership !== undefined
  const selected = toggles && (membership?.selected ?? action.selected)
  const surfaceColor = use(StandardIconColorContext)
  const paletteName = paletteOf(variant, disabled, toggles, selected)
  // A surface that gives its standard icon buttons a colour of its own, as a
  // vibrant Toolbar does, draws the icon and its state layer in it, in
  // either state of a standard toggle.
  // A component drawn on IconButton, such as Snackbar's close button, lays
  // its own colour, size and ring over the button's, as it can over
  // Button's; see src/button/slots.ts.
  const own = use(ButtonStylesContext)
  const colors = paletteWith(
    isUnavailable
      ? unavailablePalette(theme, forced)
      : surfaceColor !== null &&
          (paletteName === 'standard' || paletteName === 'standardToggle')
        ? palette(surfaceColor)
        : palettesOf(theme)[paletteName],
    own,
  )
  const iconStyle = iconStyleOf(colors.content, theme.sizing, size)

  // The width a standard group widens the button from, recorded as it is
  // laid out, before the press feedback that tells the group of a press.
  const width = useSharedValue(0)
  const feedback = usePressFeedback({
    color: colors.content,
    disabled,
    disableRipple,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn: hoverIn,
    onHoverOut: hoverOut,
    // A group is told of no press on an unavailable button, so it neither
    // widens it nor squeezes its neighbours.
    ...groupPressHandlers(
      isUnavailable ? null : group,
      width,
      pressIn,
      pressOut,
    ),
    // An unavailable button keeps its focus and ring and draws no layer, as
    // a pending one does.
    pending: pending || isUnavailable,
  })

  const { radii, sizing } = theme
  const edge = own?.height ?? sizing[HEIGHTS[size]]
  const shaped = useCorner(
    groupCornersOf(group, feedback, selected) ??
      (feedback.pressed || selected
        ? radii[PRESSED_CORNERS[size]]
        : radii.kansoPill),
    groupWidthThen(group, width, onLayout),
  )
  const shift = useGroupShift(group, edge, 'width')
  // Outlined draws its ring, a tonal toggle its edge, transparent until it is
  // selected, and an unavailable button its dashed one.
  const edged =
    isUnavailable || variant === 'outlined' || (variant === 'tonal' && toggles)
  // A connected group's two smallest sizes are 48dp wide, which leaves the
  // target nothing to add across.
  const keepsTarget = group?.keepsTarget === true

  return (
    <AnimatedPressable
      id={id}
      role={href === undefined ? 'button' : 'link'}
      {...(isToggle ? toggleState(action.selected) : undefined)}
      {...membership?.accessibility}
      {...(pending ? BUSY : undefined)}
      {...props}
      {...triggerProps}
      ref={refsOf(triggerProps.ref, unavailableMark)}
      {...(reasoned
        ? unavailableProps(
            unavailableReason,
            reasonId,
            {
              accessibilityHint: triggerProps.accessibilityHint,
              'aria-describedby': describedByOf(props),
            },
            isUnavailable,
          )
        : undefined)}
      {...feedback.handlers}
      // Left out rather than false while unavailable, since a `disabled` of
      // false would clear the `aria-disabled` the state is read from.
      disabled={isUnavailable ? undefined : disabled}
      hitSlop={
        ownHitSlop ??
        hitSlop(edge, keepsTarget ? Math.max(edge, TARGET_SIZE) : edge)
      }
      onLayout={shaped.onLayout}
      onLongPress={pending ? undefined : longPress}
      onPress={
        pending || isUnavailable
          ? undefined
          : membership === undefined
            ? action.onPress
            : pressThen(action.onPress, membership.toggle)
      }
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.base,
        sizesOf(theme)[size],
        edged ? styles.edged : undefined,
        colors.container,
        !isUnavailable && paletteName === 'selectedLifted'
          ? shadowsOf(theme).raised
          : undefined,
        shaped.corner,
        shift,
        keepsTarget ? groupStyles.target : undefined,
        feedback.ring,
        stylesWith(own, feedback.ring, true),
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
      <PendingContent isPending={pending}>
        <IconStyleContext value={iconStyle}>{children}</IconStyleContext>
      </PendingContent>
      {pending ? (
        <PendingRing color={colors.content} label={ringLabel} />
      ) : null}
      {reasoned && Platform.OS === 'web' ? (
        <NativeText aria-hidden id={reasonId} style={styles.reason}>
          {unavailableReason}
        </NativeText>
      ) : null}
    </AnimatedPressable>
  )
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
  size: DrawnSize,
): IconStyle {
  return { color, size: sizing[ICON_SIZES[size]] }
}

// The container an icon button draws: Kanso's disabled look, a toggle's for
// its state, or the variant's own; see the header.
function paletteOf(
  variant: IconButtonVariant,
  isDisabled: boolean,
  toggles: boolean,
  selected: boolean,
): PaletteName {
  if (isDisabled) {
    return selected
      ? 'disabled'
      : variant === 'outlined'
        ? 'disabledEdged'
        : 'disabledText'
  }
  return toggles
    ? TOGGLE_PALETTES[variant][selected ? 'selected' : 'unselected']
    : variant
}

export { IconButton }
export type { IconButtonProps, IconButtonSize, IconButtonVariant }
