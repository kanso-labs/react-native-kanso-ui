import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  LayoutChangeEvent,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { Key } from 'react-stately'

import { createContext, use, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import type { ControlSize } from '../../button'
import type { ButtonGroupItem, GroupButtonState } from '../../button/group'
import type { DrawnSize } from '../../button/size'
import type { ResolvedTheme } from '../../theme/scope'
import type { ButtonProps } from '../button'

import { HEIGHTS } from '../../button'
import { ButtonGroupItemContext } from '../../button/group'
import { drawnSize } from '../../button/size'
import { ChevronDownGlyph } from '../../glyphs'
import { GROUP } from '../../group'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { Button } from '../button'
import { Menu } from '../menu'

// Material Design's expressive split button in Kanso's colours and type, as
// kanso-ui's SplitButton draws it: an action and the menu of alternatives
// beside it, drawn as two Buttons `spacing-kanso-2xs`, 2dp, apart, which the
// page calls a special connected button group. The outer ends keep the
// button's round, and the two edges that meet take Kanso's
// `radius-kanso-xs`, 4dp, opening out to 8dp at `xs` and 12dp above while
// either half is hovered, shows its focus ring or is pressed. The corners
// ease as a button's own do, and follow the layout's direction. Kanso has no
// split button of its own, so the shapes follow Material Design's split
// button tokens, and the colours, type, focus ring and edges are Kanso's
// Button's. **The paddings depart from Kanso's Button**: the halves take
// Material Design's split button paddings, tighter than Kanso's Button's 16,
// 20 and 32dp. With no Kanso split button to follow, the nearest
// counterpart's metrics are the ones a component takes, and that page sizes
// each half for a pair 2dp apart: Kanso's wider padding would draw two lone
// buttons side by side rather than one control. The paddings that are not
// steps of the spacing scale are written out. The deprecated `xl` and `xxl`
// draw `lg`, as Button's do.
//
// **The leading half is a Button**, with an icon, a label or both, and the
// page's own padding either side of what it holds: 12dp and 10dp at `xs`,
// for instance, where a lone Button takes 16dp on both.
//
// **The trailing half is the menu's trigger**: a Button holding the down
// chevron at the size's icon size, 22dp, and 26dp at `lg`, with the menu
// below its end edge. The chevron sits a dp or two toward the start while
// the menu is closed, the page's optical centring, and centres once it
// opens, when the inner corners round off entirely.
//
// **The trailing half is selected while its menu is open**, as the page
// draws it: the inner corners round off and the chevron turns 180° to point
// up, turning back as the menu closes. Both are read from the menu's open
// state, which the half is handed. The turn takes the standard easing on the
// short step the menu arrives on, short3, as Select's chevron does, and
// happens at once under reduced motion. "Selected" is the picture alone: the
// half announces the open menu as expanded, and takes no selected or checked
// state beside it, which would make it a toggle.
//
// The page keeps the colours as they are while the menu is open and lays the
// pressed state layer over them; here the colours stay at rest with no layer
// over them, and the hover layer still answers a pointer, as on web, where
// an open overlay's trigger rests rather than reading as held mid-press.
//
// **The two halves are one height.** A label that grows with the OS text
// size makes the action half taller than the chevron's, so the row stretches
// both to its own height, and the round ends are half the height the row
// measures, never less than half the size's.
//
// Both halves take the variant the root names, out of Button's four with a
// container: the page gives text no split button. The paddings are the
// page's whatever the variant, as on web, so an outlined pair's rule sits
// inside them.

// Omitted form by form: ButtonProps is a union of the plain, link and toggle
// forms, and an Omit of the whole union keeps only the keys all three share,
// which would let a link's and a toggle's props back together.
type SplitButtonActionProps = ButtonProps extends infer Props
  ? Props extends unknown
    ? Omit<Props, 'shape' | 'size' | 'variant'>
    : never
  : never

type SplitButtonMenuProps = {
  /** What the menu offers, in words: the trailing half is an icon alone. */
  readonly 'aria-label': string
  /** The menu's items, as `Menu.Item`s and the rest of Menu's parts. */
  readonly children: ReactNode
  /**
   * Whether the menu starts open, when it keeps its own state.
   * @default false
   */
  readonly defaultOpen?: boolean
  /** Whether the trailing half can be pressed. */
  readonly isDisabled?: boolean
  /** Whether the menu is open, when the call site holds the state. */
  readonly isOpen?: boolean
  /** Called with an item's `id` when it is chosen. */
  readonly onAction?: (key: Key) => void
  /** Called when the menu opens or closes. */
  readonly onOpenChange?: (isOpen: boolean) => void
}

type SplitButtonProps = Omit<ViewProps, 'children' | 'role' | 'style'> & {
  /** What the pair is, in words, for the group around the two halves. */
  readonly 'aria-label'?: string
  /** The two halves: a `SplitButton.Action`, then a `SplitButton.Menu`. */
  readonly children: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The size both halves take, as Button's: `xs`, `md` or `lg`. `xl` and
   * `xxl` are deprecated and render at `lg`, with a warning in development.
   * @default 'md'
   */
  readonly size?: ControlSize
  readonly style?: StyleProp<ViewStyle>
  /**
   * The colour style both halves take: Button's four with a container.
   * @default 'filled'
   */
  readonly variant?: SplitButtonVariant
}

type SplitButtonVariant = 'elevated' | 'filled' | 'outlined' | 'tonal'

// The trailing half's padding either side of the chevron, and how far the
// chevron sits toward the start while the menu is closed.
const TRAILING_PADDING = { lg: 15, md: 13, xs: 13 }
const CLOSED_OFFSET = { lg: 2, md: 1, xs: 1 }

// The side of the chevron the trailing half holds, at each size's icon size.
// No step of the icon scale holds these, so they are written out.
const CHEVRON_SIZES: Readonly<Record<DrawnSize, number>> = {
  lg: 26,
  md: 22,
  xs: 22,
}

// How far the chevron turns while the menu is open: half a turn, to point up.
const OPEN_TURN = 180

// What the root hands its two halves, as `contextOf` builds it.
const SplitButtonContext = createContext<{
  readonly height: number | undefined
  readonly size: DrawnSize
  readonly variant: SplitButtonVariant
}>({ height: undefined, size: 'md', variant: 'filled' })

// A row as wide as its halves, 2dp apart, as web's inline-flex group is.
const groupOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    group: {
      alignItems: 'stretch',
      alignSelf: 'flex-start',
      flexDirection: 'row',
      gap: spacing.kanso2xs,
    },
  }),
)

// The leading half's padding either side of what it holds.
const leadingPaddingsOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    lg: { paddingEnd: spacing.kanso2xl, paddingStart: spacing.kanso2xl },
    md: { paddingEnd: spacing.kansoMd, paddingStart: spacing.kansoLg },
    xs: { paddingEnd: 10, paddingStart: spacing.kansoMd },
  }),
)

// The trailing half's padding: centred once the menu is open, and moved
// toward the start by the page's offset while it is closed.
const trailingPaddings = {
  closed: StyleSheet.create(paddingsBy(CLOSED_OFFSET)),
  open: StyleSheet.create(paddingsBy({ lg: 0, md: 0, xs: 0 })),
}

// The two corners at each size where the halves meet, at rest and while a
// half is active.
const cornersOf = themedStyles(({ radii }: ResolvedTheme) => {
  return {
    active: { lg: radii.kansoMd, md: radii.kansoMd, xs: radii.kansoSm },
    inner: { lg: radii.kansoXs, md: radii.kansoXs, xs: radii.kansoXs },
  } satisfies Record<string, Readonly<Record<DrawnSize, number>>>
})

// The leading half's place in the pair: the round end at the start, and the
// inner corner at the end, opening out while the half is active. Built by a
// call rather than written at the prop, which is what react-perf's
// jsx-no-new-object-as-prop is after; the React Compiler memoises the result
// on its inputs.
function actionItemOf(
  theme: ResolvedTheme,
  size: DrawnSize,
  height: number | undefined,
): ButtonGroupItem {
  const corners = cornersOf(theme)
  const round = roundOf(theme, size, height)

  return {
    corners: ({ active }: GroupButtonState) => ({
      end: active ? corners.active[size] : corners.inner[size],
      start: round,
    }),
    isDisabled: false,
    keepsTarget: false,
    shift: 0,
    size,
    style: leadingPaddingsOf(theme)[size],
  }
}

// What the menu opening or closing runs: the half's own state, then the call
// site's handler.
function changeThen(
  setOwnOpen: (isOpen: boolean) => void,
  onOpenChange: ((isOpen: boolean) => void) | undefined,
) {
  return (next: boolean) => {
    setOwnOpen(next)
    onOpenChange?.(next)
  }
}

// The trailing half's chevron, built by a call rather than written at the
// prop, which is what react-perf's jsx-no-jsx-as-prop is after.
function chevronOf(open: boolean, size: DrawnSize) {
  return <SplitButtonChevron open={open} size={size} />
}

// What the root hands its two halves.
function contextOf(
  height: number | undefined,
  size: DrawnSize,
  variant: SplitButtonVariant,
) {
  return { height, size, variant }
}

// A layout handler keeping the height the row is laid out at, then the call
// site's own handler.
function heightThen(
  setHeight: (height: number) => void,
  onLayout: ViewProps['onLayout'],
) {
  return (event: LayoutChangeEvent) => {
    setHeight(event.nativeEvent.layout.height)
    onLayout?.(event)
  }
}

// The trailing half's place in the pair: the round end at the end, and the
// inner corner at the start, opening out while the half is active and
// rounding off while the menu is open.
function menuItemOf(
  theme: ResolvedTheme,
  size: DrawnSize,
  open: boolean,
  height: number | undefined,
): ButtonGroupItem {
  const corners = cornersOf(theme)
  const round = roundOf(theme, size, height)

  return {
    corners: ({ active }: GroupButtonState) => ({
      end: round,
      start: open ? round : active ? corners.active[size] : corners.inner[size],
    }),
    isDisabled: false,
    keepsTarget: false,
    shift: 0,
    size,
    style: trailingPaddings[open ? 'open' : 'closed'][size],
  }
}

// The trailing half's padding at each size, moved toward the start by
// `offset`.
function paddingsBy(offset: Readonly<Record<DrawnSize, number>>) {
  const by = (size: DrawnSize) => ({
    paddingEnd: TRAILING_PADDING[size] + offset[size],
    paddingStart: TRAILING_PADDING[size] - offset[size],
  })

  return {
    lg: by('lg'),
    md: by('md'),
    xs: by('xs'),
  }
}

// The round end: half the pair's height, as the row measures it, and half
// the size's until it has. Not the pill: a corner larger than half its side
// scales down every corner beside it, so a pill end beside a 4dp inner
// corner would shrink the inner one.
function roundOf(
  { sizing }: ResolvedTheme,
  size: DrawnSize,
  height: number | undefined,
) {
  return Math.max(sizing[HEIGHTS[size]], height ?? 0) / 2
}

/**
 * An action and a menu of alternatives beside it, drawn as one control.
 *
 * ```tsx
 * <SplitButton>
 *   <SplitButton.Action onPress={save}>Label</SplitButton.Action>
 *   <SplitButton.Menu aria-label="More options">
 *     <Menu.Item id="first">First item</Menu.Item>
 *   </SplitButton.Menu>
 * </SplitButton>
 * ```
 *
 * `style`, `ref` and `testID` land on the group around the two halves.
 */
function SplitButton({
  children,
  onLayout,
  size = 'md',
  style,
  variant = 'filled',
  ...props
}: SplitButtonProps) {
  const theme = useTheme()
  const [height, setHeight] = useState<number>()
  const context = contextOf(height, drawnSize(size, 'SplitButton'), variant)

  return (
    <SplitButtonContext value={context}>
      <View
        {...GROUP}
        role="group"
        {...props}
        onLayout={heightThen(setHeight, onLayout)}
        style={composeStyles<ViewStyle>(groupOf(theme).group, style)}
      >
        {children}
      </View>
    </SplitButtonContext>
  )
}

/**
 * The split button's leading half: a Button, with an icon, a label or both,
 * in the root's size and variant.
 */
function SplitButtonAction(props: SplitButtonActionProps) {
  const theme = useTheme()
  const { height, size, variant } = use(SplitButtonContext)

  return (
    <ButtonGroupItemContext value={actionItemOf(theme, size, height)}>
      <Button {...props} variant={variant} />
    </ButtonGroupItemContext>
  )
}

// The trailing half's chevron, pointing down while the menu is closed and
// turned half a turn to point up while it is open, on short3 and the standard
// curve, and at once under reduced motion. It takes its colour from the half.
function SplitButtonChevron({
  open,
  size,
}: {
  readonly open: boolean
  readonly size: DrawnSize
}) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const turn = open ? OPEN_TURN : 0
  const angle = useSharedValue(turn)

  useEffect(() => {
    angle.set(
      reduceMotion
        ? turn
        : withTiming(turn, {
            duration: motion.durationShort3,
            easing: Easing.bezier(...motion.easingStandard),
            reduceMotion: motionMode,
          }),
    )
  }, [angle, motion, motionMode, reduceMotion, turn])

  const turned = useAnimatedStyle(() => {
    'worklet'
    return { transform: [{ rotate: `${angle.get()}deg` }] }
  })

  return (
    <Animated.View style={turned}>
      <ChevronDownGlyph size={CHEVRON_SIZES[size]} />
    </Animated.View>
  )
}

/**
 * The split button's trailing half: the down chevron, which opens the menu
 * of alternatives its children describe, below its end edge.
 */
function SplitButtonMenu({
  'aria-label': label,
  children,
  defaultOpen = false,
  isDisabled,
  isOpen,
  onAction,
  onOpenChange,
}: SplitButtonMenuProps) {
  const theme = useTheme()
  const { height, size, variant } = use(SplitButtonContext)
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const open = isOpen ?? ownOpen

  return (
    <Menu isOpen={open} onOpenChange={changeThen(setOwnOpen, onOpenChange)}>
      <ButtonGroupItemContext value={menuItemOf(theme, size, open, height)}>
        <Button
          aria-label={label}
          icon={chevronOf(open, size)}
          isDisabled={isDisabled}
          variant={variant}
        />
      </ButtonGroupItemContext>
      <Menu.Content align="end" onAction={onAction}>
        {children}
      </Menu.Content>
    </Menu>
  )
}

SplitButton.Action = SplitButtonAction
SplitButton.Menu = SplitButtonMenu

export { SplitButton, SplitButtonAction, SplitButtonMenu }
export type {
  SplitButtonActionProps,
  SplitButtonMenuProps,
  SplitButtonProps,
  SplitButtonVariant,
}
