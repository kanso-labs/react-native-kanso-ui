import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import { createContext, use, useEffect } from 'react'
import {
  Text as NativeText,
  Platform,
  Pressable,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import type { IconStep, IconStyle, KansoIconStep } from '../glyphs/icon-style'
import type { ResolvedTheme } from '../theme/scope'

import { BadgeInFlowContext } from '../badge'
import { Badge } from '../components/badge'
import { useForcedColors } from '../field/contrast'
import { IconStyleContext } from '../glyphs/icon-style'
import { Ground } from '../ground'
import { useReducedMotion, useReduceMotion } from '../motion'
import { usePressFeedback } from '../press'
import { useLinkPress } from '../router'
import { withOpacity } from '../theme/color'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useFontFamily } from '../typography/fonts'
import {
  familyStyle,
  nativeWeight,
  useTypeRole,
  useWeightFace,
} from '../typography/roles'
import { wordsIn } from '../words'
import {
  BAR_PILL_RADIUS,
  INDICATOR,
  PANE_ICON,
  PANE_LABEL,
  styles,
  stylesOf,
} from './styles'

// The destination NavigationBar, NavigationPane and NavigationRail draw, in
// the four forms their pages give it, as kanso-ui's src/navigation draws it.
// Apart from any one component, so they cannot drift.
//
// **Kanso's bar destination**, from its NavigationBar page: an equal column
// of the bar holding a 56dp by 32dp pill with the 24dp icon in it, and the
// label 4dp under it in `t-caption`, 12/16 at weight 500, the two in
// `ink-muted`. The current destination's pill is `ink` with its icon in
// `on-ink`, and its label is `ink` at weight 700, so the fill, the weight
// and the colour all change and the state never rests on colour alone; its
// `currentIcon`, where it is given, changes the icon's shape too. Hover,
// focus and press lay Kanso's 8, 10 and 12% layers on the pill in the pill's
// own content colour, `ink-muted` at rest and `on-ink` over the current
// pill, through src/press with `kanso`, and the focus ring is Kanso's,
// around the whole destination, 2dp outside its 12dp corners. The pill's
// fill fades in and out over `duration-short2` on the standard curve as the
// current destination changes, as web's background transition does, and
// moves at once under reduced motion.
//
// **Kanso's pane row**, from its NavigationPane page: a 44dp row with 12dp
// corners, 16dp in at its start and 12dp at its end, holding a 22dp icon,
// or a project's avatar, and its label 12dp after it at 14/20 and weight
// 500, the two in `ink-muted`. The icon's box grows to hold an avatar wider
// than it, as web's does, so a project's label starts after its avatar
// rather than under its edge. **On iOS and Android a row is at least 48dp
// tall, where Kanso's page gives 44**, for Menu's reason: the pane is a
// tablet's, used by touch, and 48dp is the least a touch target measures,
// src/press's `TARGET_SIZE`. The web keeps Kanso's 44. The current row is lifted onto
// `kanso-surface` with `shadow-1`, carries the 3dp by 18dp `accent`
// selection bar 4dp inside its start edge, and sets its label in `ink` at
// weight 600, four cues, never colour alone. Hover, focus and press lay
// Kanso's layers in `ink` over the whole row, the label and the icon taking
// `ink` with them, and the ring is Kanso's, 2dp outside the row. The pane has
// no motion and no ripple: the current row changes with the screen. A count
// stands at the row's end, after the label and before a `trailing` figure,
// in the flow and with no ring, so every label starts on one column; a dot
// stays on the icon's corner. The trailing figure is mono, `t-label`'s 13/18
// at weight 500, in `ink`, with tabular figures.
//
// **The rail's two forms are Material Design's**, unchanged while the rail
// is deprecated: the collapsed destination puts its icon in the 56dp by 32dp
// active indicator with the label 4dp under it, in label medium, and the
// expanded one is a 56dp pill holding both side by side, in label large. The
// current destination's indicator is the secondary container, which grows
// from its centre over `durationLong2` on the emphasized curve, and at once
// under reduced motion.
//
// A disabled destination draws its icon and label at the disabled content
// opacity, Kanso's 38% of `ink` in the bar and the pane, with no layer.
//
// Under forced colours on the web the mode paints the pill and the row over
// in its background, so the current pill and the current row take a 2dp
// border in `Highlight`, which the mode keeps, as web's do. The pane's
// selection bar keeps its own colour.
//
// **A bar's destination is a `tab`**, reporting whether it is the selected
// one, which is how both platforms' own tab bars are announced; web's are
// links in a list. **A pane's row is a link**, as web's is: the current one
// says so through `aria-current` on the web and reports itself selected on
// iOS and Android, which have no counterpart to it, as NavigationTree's
// current row does. Either is named by its label, or by `aria-label` where
// that is given. A badge is hidden from a screen reader, so its words reach
// the name through `badgeLabel`, after the label, "Second item 3 new", while
// the badge is drawn, as web's do.
//
// **The label comes first in the tree and is drawn after the icon**, through
// a reversed column or row, so the text inside a destination starts with its
// name. A badge's count is text, hidden from a screen reader but still
// written inside the destination under React Native Web, and first in the
// tree it put the count ahead of the name: a destination named "Second item,
// 3 new" read "3 Second item", which is what axe's label-in-name check
// fails. The pane's row runs forwards, since its count comes after the label
// anyway.

/** What a bar, a pane or a rail hands each of its destinations. */
type NavigationContextValue = {
  readonly form: NavigationForm
  /** The route of the current destination, matched against an `href`. */
  readonly selectedRoute?: string | undefined
}

type NavigationDestinationProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'style'
> & {
  /**
   * A badge on the icon: `true` for the small dot, a number for the count
   * holding it, which a pane draws at the row's end. The badge is hidden
   * from a screen reader, so say what it says in `badgeLabel`.
   */
  readonly badge?: boolean | number | undefined
  /**
   * What the badge says, in words and in the reader's language: "3 new", or
   * "new" for the dot. It follows the label in the destination's name,
   * "Second item 3 new", while the badge is drawn. An `aria-label` names the
   * destination instead.
   */
  readonly badgeLabel?: string | undefined
  /** The destination's name, drawn as its label. */
  readonly children?: ReactNode
  /**
   * The icon drawn while the destination is current, in place of `icon`:
   * Kanso's filled form of the outlined icon at rest, so the current
   * destination changes shape as well as colour. Left out, `icon` is drawn
   * in both states.
   */
  readonly currentIcon?: ReactNode
  /**
   * The destination's icon, which the destination hands its colour and size
   * through `useIconStyle()`: 24dp in the bar and the rail, 22dp in the
   * pane.
   */
  readonly icon?: ReactNode
  /**
   * Draws the destination disabled, and it takes no press.
   * @default false
   */
  readonly isDisabled?: boolean
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

/**
 * Which form a destination draws: Kanso's `bar` and `pane`, and the rail's
 * `collapsed` and `expanded`.
 */
type NavigationForm = 'bar' | 'collapsed' | 'expanded' | 'pane'

type NavigationItemProps = NavigationDestinationProps & {
  /**
   * Where the destination goes, through the app's router, and what the
   * `selectedRoute` around it is matched against.
   */
  readonly href: string
  /**
   * Whether this is the current destination, in place of matching its
   * `href` against the `selectedRoute` around it. Pass it for a route
   * nested under the destination, `/first/42` under `/first`, which the
   * exact match leaves without a current destination; `false` turns the
   * match off. Left out, the match decides.
   */
  readonly isCurrent?: boolean | undefined
}

/** A pane's destination, which can end in a figure. */
type NavigationPaneDestinationProps = NavigationItemProps & {
  /**
   * A figure at the row's end, in mono and `ink`: a project's balance, with
   * its sign. Wrap it in a `Text` of your own to colour it. Name the row by
   * what the figure means, starting with its label: `aria-label="First
   * project, balance plus 241.86"`.
   */
  readonly trailing?: ReactNode
}

// The indicator's width when it starts to grow, as a share of its whole
// width, and the share of the move it fades in over, in the rail.
const GROWN_FROM = 0.4
const FADE_SHARE = 0.2

// The icon the rail draws, the icon scale's large step, its page's 24dp, and
// the icon Kanso's bar draws, Kanso's 24dp.
const RAIL_ICON_SIZE = 'iconLg' satisfies IconStep
const BAR_ICON_SIZE = 'kansoIconLg' satisfies KansoIconStep

// Whether a form sets the label beside the icon rather than under it.
const BESIDE: Readonly<Record<NavigationForm, boolean>> = {
  bar: false,
  collapsed: false,
  expanded: true,
  pane: true,
}

// A current pane row on the web, which says so the way a link does.
const CURRENT_PAGE = { 'aria-current': 'page' } as const

const NavigationContext = createContext<NavigationContextValue>({
  form: 'bar',
})

/**
 * The icon with its badge on its corner: the dot, or a count where the form
 * puts one on the icon. In the flow where the label is beside the icon.
 */
function badgeOn(
  icon: ReactNode,
  badge: boolean | number | undefined,
  inFlow: boolean,
): ReactNode {
  if (badge === undefined || badge === false) {
    return icon
  }
  return (
    <BadgeInFlowContext value={inFlow}>
      <Badge count={badge === true ? undefined : badge}>{icon}</Badge>
    </BadgeInFlowContext>
  )
}

/** The colour a bar destination's pill draws its icon and layers in. */
function barContentColorOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  isDisabled: boolean,
  selected: boolean,
): string {
  if (isDisabled) {
    return withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
  }
  return selected ? colors.onInk : colors.inkMuted
}

/**
 * Kanso's bar destination: the pill holding the icon, and the label under
 * it.
 */
function BarDestination({
  'aria-label': ariaLabel,
  badge,
  badgeLabel,
  children,
  currentIcon,
  icon,
  isDisabled = false,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onPressIn,
  onPressOut,
  selected,
  style,
  ...props
}: NavigationDestinationProps & { readonly selected: boolean }) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const content = barContentColorOf(theme, isDisabled, selected)
  const feedback = usePressFeedback({
    area: INDICATOR,
    color: content,
    corners: CORNERS_OF_PILL,
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })
  const shown = selected && currentIcon !== undefined ? currentIcon : icon

  return (
    <Pressable
      aria-label={nameOf(children, ariaLabel, badge, badgeLabel)}
      aria-selected={selected}
      role="tab"
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      style={composeStyles<ViewStyle>(
        styles.unringed,
        own.bar,
        feedback.ring,
        style,
      )}
    >
      <Label form="bar" isDisabled={isDisabled} selected={selected}>
        {children}
      </Label>
      <View
        style={composeStyles<ViewStyle>(
          own.barPill,
          selected && forced ? FORCED_CURRENT : undefined,
        )}
      >
        <BarFill selected={selected} />
        {feedback.layer}
        <View style={styles.icon}>
          <IconStyleContext
            value={iconStyleOf(content, theme.sizing[BAR_ICON_SIZE])}
          >
            {badgeOn(shown, badge, false)}
          </IconStyleContext>
        </View>
      </View>
    </Pressable>
  )
}

/**
 * Kanso's pill fill, `ink`, which fades in while its destination is current
 * and out once it is not, and moves at once under reduced motion.
 */
function BarFill({ selected }: { readonly selected: boolean }) {
  const theme = useTheme()
  const { colors, motion } = theme
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const shown = useSharedValue(selected ? 1 : 0)

  useEffect(() => {
    const target = selected ? 1 : 0

    shown.set(
      reduceMotion
        ? target
        : withTiming(target, {
            duration: motion.durationShort2,
            easing: Easing.bezier(...motion.easingStandard),
            reduceMotion: motionMode,
          }),
    )
  }, [motion, motionMode, reduceMotion, selected, shown])

  const motionStyle = useAnimatedStyle(() => {
    'worklet'

    return { opacity: shown.get() }
  })

  return (
    <Animated.View
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.fill,
        CORNERS_OF_PILL,
        { backgroundColor: colors.ink },
        motionStyle,
      )}
      testID="navigation-fill"
    />
  )
}

// Every corner of Kanso's bar pill, which its layers and ripple clip to.
const CORNERS_OF_PILL = {
  borderBottomEndRadius: BAR_PILL_RADIUS,
  borderBottomStartRadius: BAR_PILL_RADIUS,
  borderTopEndRadius: BAR_PILL_RADIUS,
  borderTopStartRadius: BAR_PILL_RADIUS,
}

// The current pill's and the current row's border under forced colours on
// the web, in the colour the mode keeps.
const FORCED_CURRENT: ViewStyle = {
  borderColor: 'Highlight',
  borderWidth: 2,
}

/** The colour a rail destination draws its icon in. */
function iconColorOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  isDisabled: boolean,
  selected: boolean,
): string {
  if (isDisabled) {
    return withOpacity(colors.onSurface, stateLayerOpacity.disabledContent)
  }
  return selected ? colors.onSecondaryContainer : colors.onSurfaceVariant
}

// Built by a call rather than written inline at the prop, which is what
// react-perf's jsx-no-new-object-as-prop is after; the React Compiler
// memoises the result on its inputs.
function iconStyleOf(color: ColorValue, size: number): IconStyle {
  return { color, size }
}

/**
 * The weight of a Kanso label: 700 for the bar's current destination, 600
 * for the pane's current row, and 500 otherwise.
 */
function kansoWeightOf(
  { typography }: ResolvedTheme,
  form: NavigationForm,
  isDisabled: boolean,
  selected: boolean,
): number {
  if (!selected || isDisabled) {
    return typography.weightMedium
  }
  return form === 'bar' ? typography.weightBold : typography.weightSemibold
}

/**
 * A destination's label, in its form's type: `t-caption` in Kanso's bar, the
 * page's 14/20 in its pane, and label medium and label large in the rail's
 * collapsed and expanded forms. It keeps to one line, cut short with an
 * ellipsis, until the device's text is enlarged. Then a label under its icon,
 * in the bar or a collapsed rail, takes as many lines as it needs, centred,
 * and the destination grows to hold it, and a pane's label wraps along its
 * row, which grows with it, as web's do once their text is enlarged: an
 * ellipsis there would cut the name a reader asked to see larger. An expanded
 * rail's pill is as wide as its label, and keeps its one line.
 *
 * A label under its icon spans its destination, each line centred, and
 * breaks between its words, without hyphenation, taking at most a line for
 * each of them. Laid out at its own width instead, a word that fit by a
 * fraction lost its last letter on Android (#851). A word wider than the
 * destination would take a line more than that, so the platform shrinks the
 * label instead, as far as it takes to fit the word on its line. The library
 * sets no floor, and React Native's own is 4, far below the type role:
 * `minimumFontScale`, its prop for one, is read by neither platform's text
 * layout. A word is what lies between spaces or after a hyphen or a
 * zero-width space; a no-break space joins its neighbours, a soft hyphen is
 * not counted, and a script written without spaces counts as one word, so a
 * long label in it shrinks onto one line rather than wrapping.
 *
 * Two departures follow. Web hyphenates, through `hyphens: auto`, and breaks
 * a word too wide for its share anywhere; on Android the same hyphenation
 * broke short words that fit whole on a line of their own, and a broken word
 * is harder to read than a smaller one. And a shrunk label is smaller than
 * its neighbours, where the page sets every destination's label in one type
 * role: a destination's width is the bar's share or the rail's, so the word
 * cannot widen it instead. A label that is not a string has no words to
 * count, and wraps as it needs.
 */
function Label({
  children,
  color,
  form,
  isDisabled,
  selected,
}: {
  readonly children: ReactNode
  readonly color?: string | undefined
  readonly form: NavigationForm
  readonly isDisabled: boolean
  readonly selected: boolean
}) {
  const theme = useTheme()
  const role = useTypeRole(roleOf(form))
  const { fontScale } = useWindowDimensions()
  const enlarged = fontScale > 1
  const under = !BESIDE[form]
  const wraps = enlarged && under
  const words = wraps ? wordsIn(children) : undefined
  const kanso = form === 'bar' || form === 'pane'
  // Kanso's label changes weight with the state, so a font the app has
  // registered draws the face of that weight rather than a synthetic one.
  const face = familyStyle(
    useFontFamily(
      form === 'pane'
        ? theme.typography.tBodyFont
        : theme.typography.tCaptionFont,
      kansoWeightOf(theme, form, isDisabled, selected),
    ),
  )

  return (
    <NativeText
      adjustsFontSizeToFit={words === undefined ? undefined : true}
      android_hyphenationFrequency={wraps ? 'none' : undefined}
      numberOfLines={wraps ? words : enlarged && form === 'pane' ? 0 : 1}
      style={composeStyles<TextStyle>(
        role,
        styles.label,
        wraps ? styles.labelWrapped : undefined,
        labelStyleOf(theme, form, isDisabled, selected, color),
        kanso ? face : undefined,
      )}
    >
      {children}
    </NativeText>
  )
}

/** The colour a rail destination draws its label in, which its form decides. */
function labelColorOf(
  theme: ResolvedTheme,
  form: NavigationForm,
  isDisabled: boolean,
  selected: boolean,
): string {
  return selected && !isDisabled && !BESIDE[form]
    ? theme.colors.secondary
    : iconColorOf(theme, isDisabled, selected)
}

/**
 * A label's colour, weight and, in the pane, the page's own 14/20: Kanso's
 * bar is `ink` at 700 when current and `ink-muted` at 500 otherwise, and its
 * pane `ink` at 600 when current, in the row's colour otherwise.
 */
function labelStyleOf(
  theme: ResolvedTheme,
  form: NavigationForm,
  isDisabled: boolean,
  selected: boolean,
  color: string | undefined,
): TextStyle {
  const { colors, stateLayerOpacity } = theme

  if (form === 'bar' || form === 'pane') {
    const disabled = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )
    return {
      color: isDisabled
        ? disabled
        : (color ?? (selected ? colors.ink : colors.inkMuted)),
      fontWeight: nativeWeight(
        kansoWeightOf(theme, form, isDisabled, selected),
      ),
      ...(form === 'pane'
        ? {
            flexGrow: 1,
            fontSize: PANE_LABEL.size,
            letterSpacing: 0,
            lineHeight: PANE_LABEL.lineHeight,
          }
        : undefined),
    }
  }
  return { color: labelColorOf(theme, form, isDisabled, selected) }
}

// The name a destination is read by: its own `aria-label`, or its label
// followed by its badge's words while the badge is drawn. A label that is
// not a string leaves the name to `aria-label`.
function nameOf(
  children: ReactNode,
  ariaLabel: string | undefined,
  badge: boolean | number | undefined,
  badgeLabel: string | undefined,
): string | undefined {
  if (ariaLabel !== undefined) {
    return ariaLabel
  }
  if (typeof children !== 'string') {
    return undefined
  }
  return badge !== undefined && badge !== false && badgeLabel !== undefined
    ? `${children} ${badgeLabel}`
    : children
}

/**
 * One destination, in the form the bar, the pane or the rail around it asks
 * for.
 */
function NavigationDestination(
  props: NavigationDestinationProps & {
    readonly selected: boolean
    readonly trailing?: ReactNode
  },
) {
  const { form } = use(NavigationContext)

  if (form === 'bar') {
    return <BarDestination {...props} />
  }
  if (form === 'pane') {
    return <PaneDestination {...props} />
  }
  return <RailDestination {...props} />
}

/**
 * A destination that goes to its `href` through the app's router, current
 * while the `selectedRoute` around it is that `href`, or while `isCurrent`
 * says so: the item of a bar, a pane and a rail alike.
 */
function NavigationItem({
  href,
  isCurrent,
  onPress,
  ...props
}: NavigationPaneDestinationProps) {
  const { selectedRoute } = use(NavigationContext)
  const press = useLinkPress(href, onPress)

  return (
    <NavigationDestination
      {...props}
      onPress={press}
      selected={
        isCurrent ?? (selectedRoute !== undefined && href === selectedRoute)
      }
    />
  )
}

/**
 * Kanso's pane row: the icon, the label, a count and a trailing figure in a
 * row, lifted and marked while current.
 */
function PaneDestination({
  'aria-label': ariaLabel,
  badge,
  badgeLabel,
  children,
  currentIcon,
  icon,
  isDisabled = false,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onPressIn,
  onPressOut,
  selected,
  style,
  trailing,
  ...props
}: NavigationDestinationProps & {
  readonly selected: boolean
  readonly trailing?: ReactNode
}) {
  const theme = useTheme()
  const { colors, shadows, stateLayerOpacity } = theme
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const { fontScale } = useWindowDimensions()
  const feedback = usePressFeedback({
    color: colors.ink,
    corners: own.pane,
    disabled: isDisabled,
    disableRipple: true,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })
  const engaged =
    feedback.hovered || feedback.pressed || feedback.ring !== undefined
  const color = isDisabled
    ? withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
    : selected || engaged
      ? colors.ink
      : colors.inkMuted
  const shown = selected && currentIcon !== undefined ? currentIcon : icon
  // A count stands at the row's end; a dot stays on the icon.
  const countAtEnd = typeof badge === 'number'

  return (
    <Pressable
      aria-label={paneNameOf(children, ariaLabel, badge, badgeLabel, trailing)}
      role="link"
      {...(Platform.OS === 'web'
        ? selected
          ? CURRENT_PAGE
          : undefined
        : { 'aria-selected': selected })}
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      style={composeStyles<ViewStyle>(
        styles.unringed,
        own.pane,
        Platform.OS === 'web' ? undefined : styles.paneTarget,
        fontScale > 1 ? own.paneEnlarged : undefined,
        selected ? own.paneCurrent : undefined,
        selected ? { boxShadow: shadows.kanso1 } : undefined,
        selected && forced ? FORCED_CURRENT : undefined,
        feedback.ring,
        style,
      )}
    >
      {feedback.layer}
      {selected ? (
        <View style={own.selectionBar} testID="navigation-selection-bar" />
      ) : null}
      <View style={own.paneIcon}>
        <Ground fill={selected ? colors.kansoSurface : colors.paper}>
          <IconStyleContext value={iconStyleOf(color, PANE_ICON)}>
            {badgeOn(shown, countAtEnd ? undefined : badge, false)}
          </IconStyleContext>
        </Ground>
      </View>
      <Label
        color={color}
        form="pane"
        isDisabled={isDisabled}
        selected={selected}
      >
        {children}
      </Label>
      {countAtEnd ? (
        <BadgeInFlowContext value>
          <Badge count={badge} testID="navigation-count" />
        </BadgeInFlowContext>
      ) : null}
      <Trailing isDisabled={isDisabled}>{trailing}</Trailing>
    </Pressable>
  )
}

/**
 * A pane row's name: everything the row shows in words, in the order it
 * shows them. The label, then its count, in `badgeLabel`'s words or as the
 * figure drawn, then a `trailing` figure written as text. A name that left
 * out what the row shows would be one a speech user could not say to reach
 * it, which is what WCAG's label in name asks.
 */
function paneNameOf(
  children: ReactNode,
  ariaLabel: string | undefined,
  badge: boolean | number | undefined,
  badgeLabel: string | undefined,
  trailing: ReactNode,
): string | undefined {
  if (ariaLabel !== undefined || typeof children !== 'string') {
    return ariaLabel
  }
  const count =
    badge === undefined || badge === false
      ? undefined
      : (badgeLabel ?? (badge === true ? undefined : String(badge)))
  const figure =
    typeof trailing === 'string' || typeof trailing === 'number'
      ? String(trailing)
      : undefined
  return [children, count, figure]
    .filter((part) => part !== undefined)
    .join(' ')
}

/**
 * The rail's active indicator's fill, which grows from its centre while its
 * destination is current and shrinks back once it is not.
 */
function RailActiveIndicator({ selected }: { readonly selected: boolean }) {
  const theme = useTheme()
  const { colors, motion } = theme
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const progress = useSharedValue(selected ? 1 : 0)

  useEffect(() => {
    const target = selected ? 1 : 0

    progress.set(
      reduceMotion
        ? target
        : withTiming(target, {
            duration: motion.durationLong2,
            easing: Easing.bezier(...motion.easingEmphasized),
            reduceMotion: motionMode,
          }),
    )
  }, [motion, motionMode, progress, reduceMotion, selected])

  const motionStyle = useAnimatedStyle(() => {
    'worklet'
    const grown = progress.get()

    return {
      opacity: Math.min(1, grown / FADE_SHARE),
      transform: [{ scaleX: GROWN_FROM + (1 - GROWN_FROM) * grown }],
    }
  })

  return (
    <Animated.View
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        styles.fill,
        stylesOf(theme).pill,
        { backgroundColor: colors.secondaryContainer },
        motionStyle,
      )}
    />
  )
}

/** A rail's destination, collapsed or expanded, as Material Design draws it. */
function RailDestination({
  'aria-label': ariaLabel,
  badge,
  badgeLabel,
  children,
  currentIcon,
  icon,
  isDisabled = false,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onPressIn,
  onPressOut,
  selected,
  style,
  trailing: _trailing,
  ...props
}: NavigationDestinationProps & {
  readonly selected: boolean
  readonly trailing?: ReactNode
}) {
  const theme = useTheme()
  const { form } = use(NavigationContext)
  const own = stylesOf(theme)
  const expanded = form === 'expanded'
  const feedback = usePressFeedback({
    area: expanded ? undefined : INDICATOR,
    color: theme.colors.onSecondaryContainer,
    corners: own.pill,
    disabled: isDisabled,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })
  const shown = selected && currentIcon !== undefined ? currentIcon : icon
  const glyph = (
    <View style={styles.icon}>
      <IconStyleContext
        value={iconStyleOf(
          iconColorOf(theme, isDisabled, selected),
          theme.sizing[RAIL_ICON_SIZE],
        )}
      >
        {badgeOn(shown, badge, expanded)}
      </IconStyleContext>
    </View>
  )
  const label = (
    <Label form={form} isDisabled={isDisabled} selected={selected}>
      {children}
    </Label>
  )

  if (expanded) {
    return (
      <Pressable
        aria-label={nameOf(children, ariaLabel, badge, badgeLabel)}
        aria-selected={selected}
        role="tab"
        {...props}
        {...feedback.handlers}
        disabled={isDisabled}
        style={composeStyles<ViewStyle>(
          styles.unringed,
          own.expanded,
          feedback.ring,
          style,
        )}
      >
        <RailActiveIndicator selected={selected} />
        {feedback.layer}
        {label}
        {glyph}
      </Pressable>
    )
  }

  return (
    <Pressable
      aria-label={nameOf(children, ariaLabel, badge, badgeLabel)}
      aria-selected={selected}
      role="tab"
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      style={composeStyles<ViewStyle>(styles.unringed, own.collapsed, style)}
    >
      {label}
      <View style={composeStyles<ViewStyle>(own.indicator, feedback.ring)}>
        <RailActiveIndicator selected={selected} />
        {feedback.layer}
        {glyph}
      </View>
    </Pressable>
  )
}

// The type role a form's label starts from.
function roleOf(form: NavigationForm) {
  return ROLES[form]
}

const ROLES = {
  bar: 'tCaption',
  collapsed: 'labelMedium',
  expanded: 'labelLarge',
  pane: 'tBody',
} as const satisfies Record<NavigationForm, string>

/**
 * A pane row's trailing figure: mono at weight 500 in `t-label`'s 13/18,
 * `ink` with tabular figures, at the row's end, and Kanso's disabled ink in
 * a disabled row. A figure that is text is set in that type; anything else
 * is drawn as the call site wrote it.
 */
function Trailing({
  children,
  isDisabled,
}: {
  readonly children: ReactNode
  readonly isDisabled: boolean
}) {
  const theme = useTheme()
  const { colors, stateLayerOpacity, typography } = theme
  const own = stylesOf(theme)
  // The mono face at weight 500, in the face for that weight.
  const mono = useWeightFace(typography.fontFamilyMono, typography.weightMedium)

  if (children === undefined || children === null || children === false) {
    return null
  }
  if (typeof children !== 'string' && typeof children !== 'number') {
    return <View style={own.trailing}>{children}</View>
  }
  return (
    <NativeText
      style={composeStyles<TextStyle>(own.trailing, mono, {
        color: isDisabled
          ? withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
          : colors.ink,
        fontSize: typography.tLabelSize,
        fontVariant: TABULAR,
        letterSpacing: typography.tLabelTracking,
        lineHeight: typography.tLabelLineHeight,
      })}
    >
      {children}
    </NativeText>
  )
}

// Figures of one width, so a column of balances lines up.
const TABULAR: TextStyle['fontVariant'] = ['tabular-nums']

export type {
  NavigationContextValue,
  NavigationDestinationProps,
  NavigationForm,
  NavigationItemProps,
  NavigationPaneDestinationProps,
}

export {
  barContentColorOf,
  iconColorOf,
  labelColorOf,
  NavigationContext,
  NavigationDestination,
  NavigationItem,
}
