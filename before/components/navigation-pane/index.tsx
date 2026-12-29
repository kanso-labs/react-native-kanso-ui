import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'

import { useId, useMemo } from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'

import type { NavigationPaneDestinationProps } from '../../navigation'

import { Ground } from '../../ground'
import { NavigationContext, NavigationItem } from '../../navigation'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// Kanso's navigation pane, from its NavigationPane page and the `k-pane`
// classes, as kanso-ui's draws it: the column at the start of a wide screen,
// holding the top-level destinations and, under a heading, a short list of
// places the reader returns to. It is 248dp wide and flat on `paper`, with
// 20dp above and below its rows and 12dp at either side, and the rows stack
// 4dp apart. On a phone the same destinations move to NavigationBar, in the
// same order. The rows are src/navigation's, which holds their values and
// states.
//
// A section's heading is `t-label` at weight 600 in `ink-muted`, 20dp below
// what comes before it, 16dp in so it lines up with the icons, and 6dp
// above its rows. The 6dp is Kanso's own figure, which its spacing scale has
// no step for.
//
// The pane hands a badge its own `paper` as the ground its ring is drawn in,
// through src/ground, and the current row its `kanso-surface`.
//
// The pane does not move: its current row changes with the screen, so there
// is no fade between rows and no ripple.
//
// **What a screen reader hears differs from web's.** Web's pane is a `<nav>`
// landmark holding lists of links, so a reader says how many rows a section
// holds. The pane here takes the `navigation` role, which React Native Web
// draws as that landmark and iOS and Android leave unannounced, and each row
// is a link; a section's heading is a heading, so a reader still hears which
// section a row is in. On the web the section is a group named by that
// heading, through `aria-labelledby`, so the name is the words drawn rather
// than a second copy of them. iOS and Android have no reference from a view
// to the text naming it, and a copy in the group's own `aria-label` could
// have TalkBack stop on the group and again on the heading, so there the
// section is a group with no name of its own and the heading says it. Lists
// are left out, since a link is no list item to React Native Web's axe
// checks.

type NavigationPaneItemProps = NavigationPaneDestinationProps

type NavigationPaneProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The destinations, `NavigationPane.Item`s and `NavigationPane.Section`s. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The route of the current destination, matched exactly against each
   * destination's `href`. The match takes the current row's look. For a
   * route nested under a destination, which no `href` matches whole, mark
   * that destination with its own `isCurrent`. Mark one destination current
   * at most.
   */
  readonly selectedRoute?: string | undefined
  readonly style?: StyleProp<ViewStyle>
}

type NavigationPaneSectionProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The section's destinations, `NavigationPane.Item`s. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /** The section's heading, drawn above its destinations. */
  readonly title: string
}

// Kanso's pane, 248dp wide, which no sizing step holds.
const PANE_WIDTH = 248

// The 6dp between a section's heading and its rows.
const HEADING_GAP = 6

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    heading: {
      color: colors.inkMuted,
      marginBottom: HEADING_GAP,
      marginHorizontal: spacing.kansoLg,
      marginTop: spacing.kansoXl,
    },
    pane: {
      backgroundColor: colors.paper,
      gap: spacing.kansoXs,
      maxWidth: '100%',
      paddingHorizontal: spacing.kansoMd,
      paddingVertical: spacing.kansoXl,
      width: PANE_WIDTH,
    },
    // A section's rows, 4dp apart as the pane's are.
    rows: {
      gap: spacing.kansoXs,
    },
  }),
)

/**
 * The column of top-level destinations at the start of a wide screen; on a
 * phone, `NavigationBar` holds the same destinations in the same order.
 * Under a `NavigationPane.Section` it also holds a short list of places the
 * reader returns to, such as their projects, each led by an avatar and
 * ending in a figure.
 *
 * Each destination goes to its `href` through the app's router, see
 * `RouterProvider`. The current destination, matched by `selectedRoute` or
 * marked with `isCurrent`, is lifted onto the surface with a shadow and an
 * `accent` selection bar, takes `currentIcon` where it is given, and sets
 * its label at weight 600.
 *
 * ```tsx
 * <NavigationPane aria-label="Main" selectedRoute="/first">
 *   <NavigationPane.Item
 *     currentIcon={<FirstIconFilled />}
 *     href="/first"
 *     icon={<FirstIcon />}
 *   >
 *     First
 *   </NavigationPane.Item>
 *   <NavigationPane.Item href="/second" icon={<SecondIcon />}>
 *     Second
 *   </NavigationPane.Item>
 *   <NavigationPane.Section title="Projects">
 *     <NavigationPane.Item
 *       aria-label="First project, balance plus 241.86"
 *       href="/projects/first"
 *       icon={<Avatar decorative group name="First project" size="sm" />}
 *       trailing="+241.86"
 *     >
 *       First project
 *     </NavigationPane.Item>
 *   </NavigationPane.Section>
 * </NavigationPane>
 * ```
 *
 * A label stays on one line, cut short with an ellipsis, until the device's
 * text is enlarged; then it wraps, and its row grows to hold it.
 *
 * `style`, `ref` and `testID` land on the pane's own view. Name it with
 * `aria-label`, since a screen usually has more than one navigation
 * landmark on the web.
 */
function NavigationPane({
  children,
  selectedRoute,
  style,
  ...props
}: NavigationPaneProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const context = useMemo(
    () => ({ form: 'pane' as const, selectedRoute }),
    [selectedRoute],
  )

  return (
    <View
      role="navigation"
      {...props}
      style={composeStyles<ViewStyle>(own.pane, style)}
    >
      <Ground fill={theme.colors.paper}>
        <NavigationContext value={context}>{children}</NavigationContext>
      </Ground>
    </View>
  )
}

/**
 * One destination of a navigation pane: an icon or an avatar, a label, and
 * a figure at its end where `trailing` gives one. A count badge stands at
 * the row's end, before the figure. Pressing it calls `onPress`, then goes
 * to its `href`.
 *
 * `style`, `ref` and `testID` land on the row's `Pressable`.
 */
function NavigationPaneItem(props: NavigationPaneItemProps) {
  return <NavigationItem {...props} />
}

/**
 * A titled group of a navigation pane's destinations, such as the reader's
 * projects, under a heading. A screen reader hears the heading, which names
 * the group on the web unless the call site names it. `style`, `ref` and
 * `testID` land on the section's own view.
 */
function NavigationPaneSection({
  children,
  style,
  title,
  ...props
}: NavigationPaneSectionProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const role = useTypeRole('tLabel')
  // The heading's semibold, in `t-label`'s family's face for that weight.
  const semibold = useWeightFace('tLabel', theme.typography.weightSemibold)
  const headingId = useId()
  const web = Platform.OS === 'web'
  // Any name the call site gives, in either spelling: the browser reads
  // `aria-labelledby` ahead of `aria-label`, so the heading's reference beside
  // one would silently replace it.
  const named =
    props['aria-label'] !== undefined ||
    props['aria-labelledby'] !== undefined ||
    props.accessibilityLabel !== undefined ||
    props.accessibilityLabelledBy !== undefined

  return (
    <View
      aria-labelledby={web && !named ? headingId : undefined}
      role="group"
      {...props}
      style={style}
    >
      <NativeText
        id={web ? headingId : undefined}
        role="heading"
        style={composeStyles<TextStyle>(role, own.heading, semibold)}
      >
        {title}
      </NativeText>
      <View style={own.rows}>{children}</View>
    </View>
  )
}

NavigationPane.Item = NavigationPaneItem
NavigationPane.Section = NavigationPaneSection

export type {
  NavigationPaneItemProps,
  NavigationPaneProps,
  NavigationPaneSectionProps,
}

export { NavigationPane, NavigationPaneItem, NavigationPaneSection }
