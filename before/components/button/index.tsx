import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  TextLayoutEvent,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { use, useId, useState } from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'
import Animated, { useSharedValue } from 'react-native-reanimated'

import type {
  ButtonLinkForm,
  ButtonPressForm,
  ButtonToggleForm,
} from '../../button'
import type { PaletteName } from '../../button/palettes'
import type { DrawnSize } from '../../button/size'
import type { ButtonLabels } from '../../button/slots'
import type { ButtonAvailability } from '../../button/unavailable'
import type { IconStyle } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'
import type { TypeRole } from '../../typography/roles'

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
  useCriticalMark,
  useSlotTrigger,
} from '../../button'
import { CollapsingLabel, LabelLead } from '../../button/collapsing-label'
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
import { drawnSize } from '../../button/size'
import { ButtonLabelsContext, ButtonStylesContext } from '../../button/slots'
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
import { spokenTextOf, wordsOf } from '../../plain-text'
import { hitSlop, usePressFeedback } from '../../press'
import { refsOf } from '../../ref'
import { hasContent } from '../../row'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Kanso's button, from its Button page and the `k-btn` classes beside it, as
// kanso-ui's Button draws it: a pill, 40dp tall by default, with a 20dp icon
// before a label in `t-label-strong`. The variants are Kanso's, under the
// names this library already gave them where one exists:
//
// - `filled` is Kanso's ink button, the strong action: `on-ink` on `ink`.
// - `accent` is the one highlighted action a screen exists for, in the
//   product's colour: `on-accent` on `accent`. A scope with no product draws
//   it in ink, as Kanso's product page says.
// - `tonal` is `ink` on `container`.
// - `outlined` is `ink` inside a 1dp `outline` edge, the role Kanso gives
//   every control boundary: 3.3:1 on paper in light and 5.6:1 in dark, where
//   the `outline-variant` it used to draw in measured 1.23:1.
// - `text` is an `accent` label with no container.
// - `critical` is for destructive actions only: `on-critical` on `critical`.
// - `elevated` is deprecated, since Kanso draws no raised button. It keeps
//   working as Kanso's raised layer, an `ink` label on `kanso-surface` at
//   `shadow-kanso-1`, the shadow Kanso gives what is raised.
//
// The colours are src/button/palettes.ts's, shared with IconButton.
//
// **The scale, the shapes and the motion are Material Design's expressive
// button's**, drawn in Kanso's colours and type: Kanso keeps that system's
// expressive form and gives it calm colour. Where Kanso's own page draws a
// static pill that shrinks to 98% under a press, this one keeps the morph,
// and Kanso's scale stops at its largest control, 56dp, so `xl` and `xxl` are
// deprecated and draw `lg`, with a warning in development; see
// src/button/size.ts.
//
// **The metrics are Kanso's own**, from its `k-btn--sm`, `--md` and `--xl`
// classes: `xs` 32dp, `md` 40dp and `lg` 56dp tall, from the
// `sizing-kanso-control-*` tokens, padded `spacing-kanso-lg`, `-xl` and
// `-3xl`, 16, 20 and 32dp a side. The label is `t-label-strong`, 15dp at
// weight 600, at `md`, the same at 14dp, `t-body-small`'s size, at `xs`, and
// `t-body-strong`, 16dp, at `lg`, where Kanso's largest button sets its label
// at 16dp. The owner's decision to keep Material Design's expressive form
// covers its shape and its motion, and not its metrics, so nothing here
// departs from Kanso's page. The icon is Kanso's 20dp, and 24dp at `lg`, with
// 8dp before the label, 4dp at `xs`. The height is a floor, so a label that
// wraps, or that the device's text size enlarges, grows the button rather
// than running out of it.
//
// **A press is one layer and a morph.** Hover, keyboard focus and a press lay
// the label colour over the container at Kanso's `state-hover`,
// `state-focus` and `state-pressed`, 8%, 10% and 12%. A pointer's press is
// the ripple alone, which reaches the same 12%, and the flat pressed layer
// is drawn only in its place, with `disableRipple`, under reduced motion or
// while a key holds the button down, so the two never stack; src/press sets
// it out. Nothing lifts on hover: Kanso changes only the layer.
//
// **Focus is Kanso's ring**, 2dp in the `focus-ring` role, 2dp outside, so a
// product theme rings its buttons in its own colour.
//
// **Disabled is one look for every variant**, as Kanso's is: `ink` at 12%
// behind a label at 38%, with no edge, layer or shadow, translucent over
// whatever the button sits on. Kanso asks for the reason beside a disabled
// button, which is the call site's to write.
//
// **Unavailable is a button that says why in words**, as web's is. Given
// `unavailableReason` the button is reached and read but takes no press, as
// src/button's unavailable.ts sets out, and draws the reason after its
// label, joined by the locale's mark, " · " in English: "Search · Needs a
// connection". Every variant draws it one way, over no fill inside a 1dp
// dashed `outline` edge, with its label and icon in `ink-muted`, so the
// state rests on the dashes as well as on colour. The edge comes out of the
// padding, as an outlined button's does, so the button keeps its height and
// width. The reason is a text of its own after the label, and a long one
// wraps onto a line of its own: iOS and Android build a button's name from
// the views inside it, and leave out a hidden view, not a hidden run inside
// one text, so the reason is kept out of the name only by being apart from
// the label. A screen reader reads it after the name instead, as the
// button's description. In a selecting ButtonGroup, whose buttons are
// toggles of the group's, a button with a reason is disabled instead, and
// still draws the reason.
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
// pill, `radius-kanso-pill`, and `square` at `radius-kanso-md`, 12dp, or
// `radius-kanso-lg`, 16dp, at `lg`. A press tightens either to the size's
// pressed corner, `radius-kanso-sm`, 8dp, or `radius-kanso-md` at `lg`, and a
// toggle trades its shape for the other once selected. The corner eases on
// the emphasised curve through Reanimated, as src/button's `useCorner` sets
// out, and at once under reduced motion.
//
// **A toggle is the same button reporting a state.** Given `isSelected`,
// `defaultSelected` or `onChange` it reports its state to a screen reader.
// Kanso's states guide shows a selection in at least two ways, so it
// survives grayscale, and each variant keeps its own identity once selected,
// so a filled and an outlined toggle side by side still read as the two
// variants they are. A selected toggle changes three things: its container,
// its label, which turns bold as the guide asks, and its corner, which it
// trades for the other shape.
//
// - `filled` rests on `container` and fills `ink` once selected, the chip's
//   selected state.
// - `outlined` is the edge: its 1dp `outline` edge turns `ink` once
//   selected, around a `container` fill, so it is still an edged button
//   rather than a filled one.
// - `tonal` rests on `container` and lifts to `kanso-surface` once selected,
//   inside a 1dp `ink` edge at `shadow-kanso-1`, the selected segment's
//   state. The edge is drawn transparent at rest, so the toggle does not
//   change size as it is selected.
// - `elevated`, deprecated, keeps its raised surface at rest and fills `ink`.
//
// The fill, or the ink edge, is what clears 3:1 against the ground; the bold
// label and the corner are the cues a reader who cannot tell the colours
// apart still sees. **A button that can be selected holds its label at the
// bold width whether or not it is**, so turning bold moves nothing: neither
// the toggle nor its neighbours in a ButtonGroup shift as it is selected. A
// hidden copy of the label in bold, of no height and out of what a screen
// reader reads, sits under the label in a column, which takes the wider of
// the two. `accent`, `critical` and `text` take no toggle of their own: in a
// selecting `ButtonGroup` they toggle for the group's sake, and draw their
// selection by the group's corner and the bold label, and a `text` button,
// whose corner has no container to show it, by an underline in the label's
// colour beside the bold, as a selected tab is marked.
//
// **A button may give up its label in a collapsed AppBar.** Given
// `collapsesLabel` it is drawn as its icon alone, as wide as its size is tall,
// while the bar around it is collapsed, as Material Design's extended FAB
// becomes a FAB as the screen scrolls. It is one button throughout: the label
// is closed out of sight and stays in it, so its place, its press and its
// focus do not change, and its name is said outright on iOS and Android, where
// text nobody can see is left out of a name. The bar is what knows, through
// `ButtonLabelsContext`, and what brings the tooltip a held press opens with
// the name while the icon stands alone, as Android's icon buttons have, and as
// iOS shows a bar button larger. An unavailable button keeps its label, since
// its reason is there to be read.
//
// **A ButtonGroup around it hands it what the group decides**, through
// src/button's group.ts: its size, unless the button names its own, whether
// it is disabled, a connected group's corners in place of its own shape, and
// a standard group's widening while it or a neighbour is pressed, which the
// button takes as inline padding. In a group that selects, the group keeps
// the selection by the buttons' `id`s, and a button there is a toggle of the
// group's whatever its own props say: a radio in a group that chooses one,
// and a button reporting its state in one that chooses several.
//
// The forms, the toggle's state, what a press does and the corner's ease are
// src/button's, shared with IconButton.

type ButtonForm =
  | ButtonLinkForm
  | ButtonPressForm
  | (ButtonToggleForm & {
      /**
       * A toggle takes `filled`, `tonal`, `outlined` or the deprecated
       * `elevated`, the variants Kanso gives a selected state.
       */
      readonly variant?: ToggleVariant
    })

type ButtonProps = ButtonAvailability &
  ButtonForm &
  Omit<PressableProps, 'children' | 'disabled' | 'style'> & {
    /**
     * The label. A button that can be selected, a toggle or a button in a
     * selecting ButtonGroup, renders it twice: once as the label, and once
     * in bold, hidden and out of what a screen reader reads, to hold the
     * bold width. Text nested in it turns bold with the label, so an element
     * here is rendered twice as well, with its effects, refs and `nativeID`.
     */
    readonly children?: ReactNode
    /**
     * Has the button give up its label for its `icon` alone while the
     * `AppBar` whose `trailing` slot it sits in is collapsed, and take it back
     * as the bar opens, for a bar whose title needs the room. It stays one
     * button with one name, which a held press shows in a tooltip while the
     * label is gone.
     *
     * It is for one labelled action in an `md` or `lg` bar. The button is its
     * icon at the top of the screen as well where the row has no room for the
     * label on one line. Anywhere else, without an `icon`, in a `ButtonGroup`
     * and beside `unavailableReason`, it changes nothing.
     * @default false
     */
    readonly collapsesLabel?: boolean
    /**
     * Draws no press ripple. A press then draws its layer flat instead, at
     * Kanso's pressed opacity, 12%, which is the opacity the ripple reaches
     * too, so the button reads the same either way. The hover and focus
     * layers are unaffected.
     * @default false
     */
    readonly disableRipple?: boolean
    /**
     * An icon before the label: Kanso's 20dp at `xs` and `md`, 24dp at `lg`.
     * The slot hands it the label's colour and that size through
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
     * The corner the button rests at: `round` is the pill, `square` a
     * rounded rectangle, 12dp up to `md` and 16dp at `lg`. Either tightens
     * while pressed, and a toggle trades one for the other once selected.
     * @default 'round'
     */
    readonly shape?: ButtonShape
    /**
     * Control height: `xs` 32dp, `md` 40dp, `lg` 56dp, each with its own
     * padding and type. `md` is the default, as Kanso's own is. `xl` and
     * `xxl` are deprecated and render at `lg`, Kanso's largest, with a
     * warning in development; use `lg`. The height is a floor, so a label
     * that wraps, or that the device's text size enlarges, grows the button
     * rather than running out of it.
     * @default the size of the ButtonGroup around it, else 'md'
     */
    readonly size?: ButtonSize
    readonly style?: StyleProp<ViewStyle>
    /**
     * How much weight the button pulls. `filled` is the ink button, the
     * strong action; `accent` the one highlighted action a screen exists
     * for, in the product's colour; `tonal` sits on a container; `outlined`
     * inside an edge; `text` is a label alone; `critical` is for destructive
     * actions only. `elevated` is deprecated, since Kanso draws no raised
     * button: it draws a raised surface, and `tonal` or `outlined` replace
     * it.
     * @default 'filled'
     */
    readonly variant?: ButtonVariant
  }

type ButtonShape = 'round' | 'square'

// Spelled out rather than named from src/button, so the public type reads as
// its steps; `xl` and `xxl` are deprecated, see `size`.
type ButtonSize = 'lg' | 'md' | 'xl' | 'xs' | 'xxl'

type ButtonVariant =
  | 'accent'
  | 'critical'
  | 'elevated'
  | 'filled'
  | 'outlined'
  | 'text'
  | 'tonal'

// The four variants Kanso gives a selected state; see the header.
type ToggleVariant = Exclude<ButtonVariant, 'accent' | 'critical' | 'text'>

// The icon each size draws: Kanso's 20dp, and 24dp at `lg`.
const ICON_SIZES = {
  lg: 'kansoIconLg',
  md: 'kansoIconMd',
  xs: 'kansoIconMd',
} as const satisfies Record<DrawnSize, keyof ResolvedTheme['sizing']>

// The type each size sets its label in: `t-label-strong`, at `t-body-small`'s
// 14dp at `xs`, and `t-body-strong` at `lg`.
const ROLES: Readonly<Record<DrawnSize, TypeRole>> = {
  lg: 'tBodyStrong',
  md: 'tLabelStrong',
  xs: 'tLabelStrong',
}

// The square corner each size rests at, and a round toggle takes once
// selected.
const SQUARE_CORNERS = {
  lg: 'kansoLg',
  md: 'kansoMd',
  xs: 'kansoMd',
} as const satisfies Record<DrawnSize, keyof ResolvedTheme['radii']>

// Which container a toggle draws, selected and not. Two of the four rest as
// the plain button does: an unselected outlined or elevated toggle is the
// outlined or elevated button.
const TOGGLE_PALETTES: Readonly<
  Record<
    ToggleVariant,
    Readonly<Record<'selected' | 'unselected', PaletteName>>
  >
> = {
  elevated: { selected: 'selectedInk', unselected: 'elevated' },
  filled: { selected: 'selectedInk', unselected: 'filledToggle' },
  outlined: { selected: 'selectedEdged', unselected: 'outlined' },
  tonal: { selected: 'selectedLifted', unselected: 'tonalToggle' },
}

const styles = StyleSheet.create({
  // The label sits in the middle of a button wider than it, one stretched by
  // a column or given a width, and a button is never wider than what holds
  // it.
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
  // The mark before a reason, kept whole: shrunk, its spaces would wrap
  // and carry the dot down a line.
  mark: {
    flexShrink: 0,
  },
  // The reason after the label, no wider than the row, so a long one wraps
  // inside the button: React Native Web lays a view out at the width of its
  // text on one line, where Yoga hands the text the room left.
  //
  // The mark is a text of its own before the reason's, in the same row, so
  // the row's direction keeps it between the label and the reason right to
  // left as well: inside the reason's text it would sit where that text's
  // script starts, so a Latin reason right to left would carry it to the far
  // side. The reason's text wraps in the room the mark leaves it, and the
  // mark sits on its first line.
  reason: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexShrink: 1,
    maxWidth: '100%',
  },
  // An unavailable button's label and its reason, side by side, each its own
  // text so the reason stays out of the name; see the header. A reason too
  // long for the row wraps onto a line of its own.
  reasoned: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexShrink: 1,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  // A reason that wraps starts its lines at the mark rather than centring
  // them in the room beside it.
  reasonText: {
    textAlign: 'auto',
  },
  // The label of a button that can be selected, over a copy of it in bold:
  // a column takes the wider of the two, so the label's weight changes as
  // the button is selected and its width does not. The copy has no height,
  // so the label alone sets the button's.
  reserved: {
    alignItems: 'center',
    flexShrink: 1,
  },
  reservedCopy: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
  },
  // A selected text button in a selecting group, which has no container for
  // a corner or a fill to show on: an underline in the label's colour, as a
  // selected tab is marked.
  selectedText: {
    textDecorationLine: 'underline',
  },
})

// Each size's block padding, which keeps a wrapped label off the pill's
// edge: a step short of a single line's own inset, so a label on one line
// still draws exactly the size's height.
function blockPaddings({
  spacing,
}: ResolvedTheme): Readonly<Record<DrawnSize, number>> {
  return { lg: spacing.kansoMd, md: spacing.kansoSm, xs: spacing.kansoXs }
}

// Each size's inline padding, Kanso's own; see the header.
function inlinePaddings({
  spacing,
}: ResolvedTheme): Readonly<Record<DrawnSize, number>> {
  return { lg: spacing.kanso3xl, md: spacing.kansoXl, xs: spacing.kansoLg }
}

const shadowsOf = themedStyles(({ shadows }) =>
  StyleSheet.create({
    raised: { boxShadow: shadows.kanso1 },
  }),
)

// `xs` sets the strong label at `t-body-small`'s size.
const boldOf = themedStyles(({ typography }) =>
  StyleSheet.create({
    xs: { fontSize: typography.tBodySmallSize },
  }),
)

// The gap between the icon and the label.
function gapsOf({
  spacing,
}: ResolvedTheme): Readonly<Record<DrawnSize, number>> {
  return { lg: spacing.kansoSm, md: spacing.kansoSm, xs: spacing.kansoXs }
}

// The three sizes: the container height, the padding, and the gap before an
// icon. The height is a floor rather than a fixed size.
const sizesOf = themedStyles((theme) => {
  const { sizing } = theme
  const block = blockPaddings(theme)
  const gaps = gapsOf(theme)
  const inline = inlinePaddings(theme)

  return StyleSheet.create({
    lg: {
      gap: gaps.lg,
      minHeight: sizing[HEIGHTS.lg],
      paddingHorizontal: inline.lg,
      paddingVertical: block.lg,
    },
    md: {
      gap: gaps.md,
      minHeight: sizing[HEIGHTS.md],
      paddingHorizontal: inline.md,
      paddingVertical: block.md,
    },
    xs: {
      gap: gaps.xs,
      minHeight: sizing[HEIGHTS.xs],
      paddingHorizontal: inline.xs,
      paddingVertical: block.xs,
    },
  })
})

// An edged button, outlined or a tonal toggle, draws its 1dp edge inside the
// size the other variants take: the padding gives up what the edge takes, on
// every side, so an outlined and a filled button with one label are one
// width, and a group mixing them lines up.
const edgedSizesOf = themedStyles((theme) => {
  const block = blockPaddings(theme)
  const inline = inlinePaddings(theme)

  function edged(size: DrawnSize): ViewStyle {
    return {
      borderWidth: OUTLINE_WIDTH,
      paddingHorizontal: inline[size] - OUTLINE_WIDTH,
      paddingVertical: block[size] - OUTLINE_WIDTH,
    }
  }

  return StyleSheet.create({
    lg: edged('lg'),
    md: edged('md'),
    xs: edged('xs'),
  })
})

// A button in an app bar's slot that gives up its label there. It is in the
// tooltip whether or not the label is gone, which keeps it the same one, with
// its focus, as the label goes and comes back.
function BarButton({
  labels,
  ...props
}: ButtonProps & { readonly labels: ButtonLabels }) {
  const { children, icon, unavailableReason } = props
  const group = use(ButtonGroupItemContext)
  const own = use(ButtonStylesContext)
  // The label's words as they were drawn, a component's own among them, and
  // what can be read off it until then.
  const [drawnWords, setDrawnWords] = useState<string>()
  const words = drawnWords ?? spokenTextOf(children)
  const collapses =
    labels.collapses &&
    group === null &&
    own === null &&
    unavailableReason === undefined &&
    hasContent(icon) &&
    hasContent(children)

  return labels.name(
    <ButtonBody
      {...props}
      collapsing={collapses ? labels : null}
      name={words}
      onWords={collapses ? setDrawnWords : undefined}
    />,
    collapses
      ? (props['aria-label'] ?? props.accessibilityLabel ?? words)
      : undefined,
    labels.isCollapsed,
  )
}

/**
 * Kanso's button, at six emphasis levels and three control heights, round or
 * square, with web's props and values. Given `href` it is a link with the
 * same appearance, and given `isSelected`, `defaultSelected` or `onChange` it
 * is a toggle, which reports its state to a screen reader and, once
 * selected, changes its container, its label's weight and its corner. The
 * three forms are exclusive, so a toggle given `href` does not compile, and
 * nor does an `accent`, `critical` or `text` toggle, which Kanso gives no
 * selected state.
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
 * Given `unavailableReason` it is unavailable rather than disabled: it stays
 * reachable, is read with the reason after its name, takes no press, and
 * draws the reason after its label inside a dashed edge.
 *
 * ```tsx
 * <Button icon={<CloudOffGlyph />} unavailableReason="Needs a connection">
 *   Search
 * </Button>
 * ```
 *
 * The two sizes under 48dp tall, `xs` and `md`, take presses over a 48dp
 * target through `hitSlop`, which a `hitSlop` of the call site's own replaces.
 * `style`, `ref` and `testID` land on the `Pressable`.
 */
function Button(props: ButtonProps) {
  const bar = use(ButtonLabelsContext)

  return props.collapsesLabel === true && bar !== null ? (
    <BarButton {...props} labels={bar} />
  ) : (
    <ButtonBody {...props} />
  )
}

// The button itself.
function ButtonBody({
  accessibilityHint,
  children,
  collapsesLabel: _collapsesLabel,
  collapsing = null,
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
  name,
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
  onWords,
  pendingLabel,
  ref,
  shape = 'round',
  size: ownSize,
  slot,
  style,
  type,
  unavailableReason,
  variant = 'filled',
  ...props
}: ButtonProps & {
  /** The bar, for a button that gives up its label there. */
  readonly collapsing?: ButtonLabels | null
  /** What that button is called, in both of its forms. */
  readonly name?: string | undefined
  /** Hears the words its label draws. */
  readonly onWords?: ((words: string | undefined) => void) | undefined
}) {
  const theme = useTheme()
  const messages = useMessages()
  const reasonId = useId()
  const forced = useForcedColors()
  // A ButtonGroup around the button hands it a size, which one named here
  // still beats, and its part in the group; src/button's group.ts sets it out.
  const group = use(ButtonGroupItemContext)
  const size = drawnSize(ownSize ?? group?.size ?? 'md', 'Button')
  const isDisabled = ownDisabled || group?.isDisabled === true
  const membership = groupSelectionOf(group, id)
  // A reason is drawn whenever one is given; the button is unavailable only
  // where it is not disabled already and not a selecting group's toggle,
  // which is disabled instead. See the header.
  const reasoned = unavailableReason !== undefined
  const isUnavailable = reasoned && !isDisabled && membership === undefined
  const disabled = isDisabled || (reasoned && membership !== undefined)
  const role = useTypeRole(ROLES[size])
  // The bold a selected label turns, Kanso's second cue for a selection, in
  // the role's family's face for that weight.
  const bold = useWeightFace(ROLES[size], theme.typography.weightBold)
  // A link is never pending, as on web, where its props have no such state,
  // and nor is an unavailable button, which the types refuse it beside.
  const pending = href === undefined && !reasoned && isPending
  const ringLabel = usePending(pending, pendingLabel)
  // A destructive action tells the dialog or sheet around it, which never
  // opens with focus on it.
  const criticalMark = useCriticalMark(variant === 'critical')
  const unavailableMark = useUnavailableMark(isUnavailable)

  // The three props that make this a toggle, read as web reads them. The
  // types keep them off an `accent`, `critical` or `text` button; the check
  // here keeps a call site that slipped past them a plain button. A group
  // that selects keeps the selection itself, so they mean nothing there.
  const toggleVariant = isToggleVariant(variant) ? variant : null
  // An unavailable button is never a toggle: the types refuse the two
  // together, and one that slips past them is the unavailable button.
  const isToggle =
    !reasoned &&
    membership === undefined &&
    toggleVariant !== null &&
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
  // Whether the button can be selected at all, which holds its label at the
  // bold width, and whether it is.
  const selectable = isToggle || membership !== undefined
  const selected = membership?.selected ?? action.selected
  const paletteName = paletteOf(variant, disabled, selectable, selected)
  // A component drawn on Button, such as Snackbar's action, lays its own
  // colour, height and ring over the button's; see src/button/slots.ts.
  const own = use(ButtonStylesContext)
  const colors = paletteWith(
    isUnavailable
      ? unavailablePalette(theme, forced)
      : palettesOf(theme)[paletteName],
    own,
  )

  const isIconAlone = collapsing?.isCollapsed === true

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

  const { radii } = theme
  // Only a variant with a selected state of its own trades its shape; the
  // others show a group's selection by the group's corners.
  const traded = toggleVariant !== null && selected
  const resting =
    (shape === 'square') !== traded
      ? radii[SQUARE_CORNERS[size]]
      : radii.kansoPill
  const shaped = useCorner(
    groupCornersOf(group, feedback, selected) ??
      (feedback.pressed ? radii[PRESSED_CORNERS[size]] : resting),
    groupWidthThen(group, width, onLayout),
  )
  // An edged button draws its 1dp edge: outlined, a tonal toggle, whose edge
  // is transparent until it is selected, and an unavailable one, dashed.
  const edged =
    isUnavailable ||
    variant === 'outlined' ||
    (variant === 'tonal' && selectable)
  const border = edged ? OUTLINE_WIDTH : 0
  const shift = useGroupShift(
    group,
    inlinePaddings(theme)[size] - border,
    'padding',
  )
  // The room either side of the icon that makes the button as wide as its size
  // is tall, and what the size's own padding is past it.
  const height = theme.sizing[HEIGHTS[size]]
  const around = (height - theme.sizing[ICON_SIZES[size]]) / 2
  const lead = inlinePaddings(theme)[size] - around
  const labelStyle = composeStyles<TextStyle>(
    role,
    size === 'xs' ? boldOf(theme).xs : undefined,
    styles.label,
    colors.label,
    selectable && selected ? bold : undefined,
    selected && variant === 'text' ? styles.selectedText : undefined,
    pending ? pendingStyles.hidden : undefined,
  )

  const drawnIcon =
    icon === undefined ? null : (
      <PendingContent isPending={pending}>
        <IconStyleContext
          value={iconStyleOf(colors.content, theme.sizing, size)}
        >
          {icon}
        </IconStyleContext>
      </PendingContent>
    )
  const drawnLabel =
    children === undefined ? null : reasoned ? (
      <View style={styles.reasoned}>
        <ButtonLabel concealed={false} style={labelStyle}>
          {children}
        </ButtonLabel>
        <View {...HIDDEN_COPY} style={styles.reason}>
          <ButtonLabel
            concealed={false}
            style={composeStyles<TextStyle>(labelStyle, styles.mark)}
          >
            {messages.reasonSeparator}
          </ButtonLabel>
          <ButtonLabel
            concealed={false}
            id={reasonId}
            style={composeStyles<TextStyle>(labelStyle, styles.reasonText)}
          >
            {unavailableReason}
          </ButtonLabel>
        </View>
      </View>
    ) : selectable ? (
      <View style={styles.reserved}>
        <ButtonLabel concealed={pending} onWords={onWords} style={labelStyle}>
          {children}
        </ButtonLabel>
        <View {...HIDDEN_COPY} style={styles.reservedCopy}>
          <ButtonLabel
            concealed={false}
            style={composeStyles<TextStyle>(labelStyle, bold)}
          >
            {children}
          </ButtonLabel>
        </View>
      </View>
    ) : (
      <ButtonLabel concealed={pending} onWords={onWords} style={labelStyle}>
        {children}
      </ButtonLabel>
    )

  return (
    <AnimatedPressable
      id={id}
      role={href === undefined ? 'button' : 'link'}
      {...(isToggle ? toggleState(action.selected) : undefined)}
      {...membership?.accessibility}
      {...(collapsing !== null && Platform.OS !== 'web'
        ? nameOf(name, props)
        : selectable || (reasoned && Platform.OS !== 'web')
          ? nameOf(children, props)
          : undefined)}
      {...(pending ? busyAs(ringLabel) : undefined)}
      {...props}
      {...triggerProps}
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
        hitSlop(own?.height ?? height, isIconAlone ? height : undefined)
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
      ref={refsOf(triggerProps.ref, criticalMark, unavailableMark)}
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.base,
        sizesOf(theme)[size],
        edged ? edgedSizesOf(theme)[size] : undefined,
        collapsing === null
          ? undefined
          : { gap: 0, paddingHorizontal: around - border },
        group?.style,
        colors.container,
        isUnavailable ? undefined : shadowOf(paletteName, theme),
        shaped.corner,
        shift,
        group?.keepsTarget === true ? groupStyles.target : undefined,
        feedback.ring,
        stylesWith(own, feedback.ring, false, edged),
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
      {collapsing === null ? null : (
        <LabelLead
          key={String(collapsing.at)}
          labels={collapsing}
          lead={lead}
        />
      )}
      {drawnIcon}
      {collapsing === null ? (
        drawnLabel
      ) : (
        <CollapsingLabel
          block={blockPaddings(theme)[size]}
          gap={gapsOf(theme)[size]}
          labels={collapsing}
          lead={lead}
          onWords={onWords}
        >
          {drawnLabel}
        </CollapsingLabel>
      )}
      {pending ? (
        <PendingRing color={colors.content} label={ringLabel} />
      ) : null}
    </AnimatedPressable>
  )
}

// What takes the bold copy of a selectable button's label, and an unavailable
// button's reason, out of what a screen reader reads, on every platform, so
// the name is read once.
const HIDDEN_COPY = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

/**
 * A button's label. React Native sizes it by its width on one line, and
 * Android's default high-quality line breaking, which weighs the whole
 * paragraph, can push its last word onto a line of its own at that width: a
 * label as wide as its button lost it to a line it had no room for (#853).
 * Greedy breaking keeps a line that fits the width, and a label too long for
 * the row still wraps.
 */
function ButtonLabel({
  children,
  concealed,
  id,
  onWords,
  style,
}: {
  readonly children: ReactNode
  readonly concealed: boolean
  readonly id?: string
  /** Hears the words native draws, the whole of them however they came. */
  readonly onWords?: ((words: string | undefined) => void) | undefined
  readonly style: StyleProp<TextStyle>
}) {
  return (
    <NativeText
      {...(concealed ? CONCEALED : undefined)}
      id={id}
      onTextLayout={onWords === undefined ? undefined : wordsTo(onWords)}
      style={style}
      textBreakStrategy="simple"
    >
      {children}
    </NativeText>
  )
}

function iconStyleOf(
  color: string,
  sizing: ResolvedTheme['sizing'],
  size: DrawnSize,
): IconStyle {
  return { color, size: sizing[ICON_SIZES[size]] }
}

// Whether a variant is one Kanso gives a selected state; see the header.
function isToggleVariant(variant: ButtonVariant): variant is ToggleVariant {
  return Object.hasOwn(TOGGLE_PALETTES, variant)
}

// A selectable or reasoned button's name, where its label is plain text and
// the call site names it no other way: the label, named outright. iOS,
// Android and the web already leave the hidden bold copy and the reason out
// of the name, but Testing Library reads every text inside a button, hidden
// or not, so without this a test would read the label twice, or the reason
// in the name. A call site's `aria-label` is spread after and
// wins; an `accessibilityLabel` or a labelling element turns this off, since
// Pressable reads `aria-label` ahead of `accessibilityLabel`.
function nameOf(
  children: ReactNode,
  {
    accessibilityLabel,
    accessibilityLabelledBy,
    'aria-label': ariaLabel,
    'aria-labelledby': ariaLabelledBy,
  }: Pick<
    PressableProps,
    | 'accessibilityLabel'
    | 'accessibilityLabelledBy'
    | 'aria-label'
    | 'aria-labelledby'
  >,
) {
  const named =
    accessibilityLabel !== undefined ||
    accessibilityLabelledBy !== undefined ||
    ariaLabel !== undefined ||
    ariaLabelledBy !== undefined
  return typeof children === 'string' && !named
    ? { 'aria-label': children }
    : undefined
}

// The container a button draws: the one disabled look, a toggle's for its
// state, or the variant's own. A button that is selectable only for a
// group's sake, an `accent`, `critical` or `text` one, keeps its variant's.
function paletteOf(
  variant: ButtonVariant,
  isDisabled: boolean,
  selectable: boolean,
  selected: boolean,
): PaletteName {
  if (isDisabled) {
    return variant === 'text' ? 'disabledText' : 'disabled'
  }
  if (selectable && isToggleVariant(variant)) {
    return TOGGLE_PALETTES[variant][selected ? 'selected' : 'unselected']
  }
  return variant
}

// The shadow a container draws: Kanso's raised level, `shadow-kanso-1`, for
// the deprecated elevated button and a selected tonal toggle, and none for
// the rest, since nothing lifts on hover.
function shadowOf(
  paletteName: PaletteName,
  theme: ResolvedTheme,
): undefined | ViewStyle {
  return paletteName === 'elevated' || paletteName === 'selectedLifted'
    ? shadowsOf(theme).raised
    : undefined
}

function wordsTo(report: (words: string | undefined) => void) {
  return (event: TextLayoutEvent) => {
    report(wordsOf(event.nativeEvent.lines))
  }
}

export { Button }
export type { ButtonProps, ButtonShape, ButtonSize, ButtonVariant }
