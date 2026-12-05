import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, ViewProps, ViewStyle } from 'react-native'
import type { Edge } from 'react-native-safe-area-context'

import { useMemo } from 'react'
import { StyleSheet, View } from 'react-native'

import type { KansoIconStep } from '../../glyphs/icon-style'
import type { NavigationItemProps } from '../../navigation'

import { useForcedColors } from '../../field/contrast'
import { GroundContext } from '../../ground'
import { GROUP } from '../../group'
import {
  barContentColorOf,
  NavigationContext,
  NavigationDestination,
  NavigationItem,
} from '../../navigation'
import { SafeArea } from '../../safe-area'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// Kanso's navigation bar, from its NavigationBar page and the `k-navbar`
// classes, as kanso-ui's draws it: three to five destinations across the
// bottom of a phone's screen, on `kanso-surface` with a `divider` hairline
// along its top, at least 72dp tall: 8dp above the destinations, 12dp below
// them, and 4dp at either end. Each destination takes an equal column, its
// icon in a 56dp by 32dp pill and its one-word label under it; the
// destinations are src/navigation's, which holds their values.
//
// **The bar keeps that form at every width.** Kanso puts the same
// destinations in a NavigationPane on a wide screen, so the bar has no wider
// form of its own: the pills side by side that it drew from the medium
// window size class are gone.
//
// The hairline is a view of its own over the bar's top edge, so it adds
// nothing to the 72; under forced colours on the web it is a border in the
// mode's text colour instead, since the mode paints a view's fill over.
//
// The bar hands a badge its own `kanso-surface` as the ground its ring is
// drawn in, through src/ground, so the ring reads as a gap in the bar and,
// over the current destination's `ink` pill, as a cut between the pill and
// the `ink` mark that would otherwise sink into it.
//
// The bar paints its surface to the screen's bottom edge, under the home
// indicator, and keeps its destinations inside the safe area: its 12dp
// below them sits above the home indicator rather than in place of it, and
// a landscape notch pads the bar's sides wherever the bar meets one.
//
// The bar is a `tablist` and each destination a `tab`, which is how both
// platforms' own tab bars are announced. Web's is a landmark of links with
// the current one marked as the page, which native has no counterpart for.
// A destination still goes to its `href` through the app's router, see
// `RouterProvider`. `NavigationTabBar` draws the bar for React Navigation's
// bottom tabs and Expo Router's tabs instead.

type NavigationBarItemProps = NavigationItemProps

type NavigationBarProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The destinations, each a `NavigationBar.Item`. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * The route of the current destination, matched against each
   * destination's `href`. The match is the selected tab, and draws the
   * active indicator.
   */
  readonly selectedRoute?: string | undefined
  readonly style?: StyleProp<ViewStyle>
}

/** The routes a tab navigator hands its tab bar, as both navigators do. */
type NavigationTabBarProps = Omit<
  NavigationBarProps,
  'children' | 'selectedRoute'
> &
  TabNavigatorProps & {
    /** Each route's options, by the route's key. */
    readonly descriptors: Readonly<
      Partial<Record<string, { readonly options: TabOptions }>>
    >
    /**
     * The insets the navigator measured, which the bar measures for itself
     * instead.
     */
    readonly insets?: unknown
    /** The navigator's routes, and which of them is focused. */
    readonly state: {
      readonly index: number
      readonly routes: readonly TabRoute[]
    }
  }

/** What a tab bar's press tells the navigator, and how it moves to a tab. */
type TabActions = {
  readonly emit: (event: TabEvent) => unknown
  readonly go: (route: TabRoute) => void
}

/**
 * What hears a tab bar's events: React Navigation's `navigation` and Expo
 * Router's `emitter` alike.
 */
type TabEmitter = {
  emit(event: TabEvent): unknown
}

/** The events a tab bar reports, as both navigators name them. */
type TabEvent =
  | {
      readonly canPreventDefault: true
      readonly target: string
      readonly type: 'tabPress'
    }
  | { readonly target: string; readonly type: 'tabLongPress' }

/**
 * How a tab bar moves to a tab: through React Navigation's `navigation`, or
 * through Expo Router's `navigateToTab`.
 */
type TabNavigatorProps =
  | {
      readonly emitter: TabEmitter
      readonly navigateToTab: (routeKey: string) => void
      readonly navigation?: never
    }
  | {
      readonly emitter?: never
      readonly navigateToTab?: never
      readonly navigation: TabEmitter & {
        navigate(name: string, params?: object): void
      }
    }

/**
 * A tab's options the bar reads, as React Navigation's bottom tabs and Expo
 * Router's tabs both hand them to a tab bar. Options they take that are not
 * listed here are left to them.
 */
type TabOptions = {
  /** The tab's name for a screen reader, where it differs from its label. */
  readonly tabBarAccessibilityLabel?: string | undefined
  /**
   * The badge on the tab's icon. A number, or a string of digits, is the
   * large badge's count; any other string is the small dot, since a badge
   * draws a count and nothing else.
   */
  readonly tabBarBadge?: number | string | undefined
  readonly tabBarButtonTestID?: string | undefined
  /** The tab's icon, drawn at the size and in the colour it is handed. */
  readonly tabBarIcon?:
    | ((props: {
        readonly color: string
        readonly focused: boolean
        readonly size: number
      }) => ReactNode)
    | undefined
  /** The tab's label, in place of its title. */
  readonly tabBarLabel?:
    | ((props: {
        readonly children: string
        readonly color: string
        readonly focused: boolean
        readonly position: 'below-icon' | 'beside-icon'
      }) => ReactNode)
    | string
    | undefined
  readonly title?: string | undefined
}

type TabRoute = {
  readonly key: string
  readonly name: string
  readonly params?: object | undefined
}

// The size a tab's icon is drawn at, Kanso's 24dp.
const ICON_SIZE = 'kansoIconLg' satisfies KansoIconStep

// Kanso's 72dp bar, a minimum, so an enlarged label grows it.
const BAR_HEIGHT = 72

// A route its navigator handed no options for.
const NO_OPTIONS: TabOptions = {}

// A string of digits, which a badge draws as a count.
const DIGITS = /^\d+$/u

// The bar's sides as well as its bottom, so a landscape notch is cleared too.
// The top is the screen's.
const EDGES: readonly Edge[] = ['bottom', 'left', 'right']

const stylesOf = themedStyles(({ colors, spacing }) =>
  StyleSheet.create({
    bar: {
      backgroundColor: colors.kansoSurface,
    },
    // Under forced colours on the web, the hairline as a border, in the
    // colour the mode keeps for text.
    forcedEdge: {
      borderTopColor: 'CanvasText',
      borderTopWidth: 1,
    },
    // The `divider` hairline over the bar's top edge, inside its 72.
    hairline: {
      backgroundColor: colors.divider,
      height: 1,
      left: 0,
      pointerEvents: 'none',
      position: 'absolute',
      right: 0,
      top: 0,
    },
    // The destinations' row: 8dp above, 12dp below, 4dp at either end, and
    // each destination an equal column of what is left.
    row: {
      alignItems: 'stretch',
      flexDirection: 'row',
      minHeight: BAR_HEIGHT,
      paddingBottom: spacing.kansoMd,
      paddingHorizontal: spacing.kansoXs,
      paddingTop: spacing.kansoSm,
    },
  }),
)

/**
 * What the bar tells the navigator and how it moves, from whichever of the
 * two navigators drew it.
 */
function actionsOf(
  emitter: TabEmitter | undefined,
  navigateToTab: ((routeKey: string) => void) | undefined,
  navigation: TabNavigatorProps['navigation'],
): TabActions {
  if (navigation !== undefined) {
    return {
      emit: (event) => navigation.emit(event),
      go: (route) => {
        navigation.navigate(route.name, route.params)
      },
    }
  }
  return {
    emit: (event) => emitter?.emit(event),
    go: (route) => {
      navigateToTab?.(route.key)
    },
  }
}

/**
 * The badge a tab's `tabBarBadge` draws: the count of a number or a string of
 * digits, and the small dot for any other string.
 */
function badgeOf(
  badge: number | string | undefined,
): boolean | number | undefined {
  if (typeof badge === 'number') {
    return badge
  }
  if (badge === undefined || badge === '') {
    return undefined
  }
  return DIGITS.test(badge) ? Number(badge) : true
}

/**
 * Reports a long press on a tab. Built by a call rather than written inline
 * at the prop, which is what react-perf's jsx-no-new-function-as-prop is
 * after; the React Compiler memoises the result on its inputs.
 */
function longPressThen(actions: TabActions, route: TabRoute) {
  return () => {
    actions.emit({ target: route.key, type: 'tabLongPress' })
  }
}

/**
 * The bar of three to five top-level destinations a compact window keeps at
 * its bottom edge. Each destination goes to its `href` through the app's
 * router, see `RouterProvider`.
 *
 * ```tsx
 * <NavigationBar selectedRoute="/first">
 *   <NavigationBar.Item href="/first" icon={<FirstIcon />}>
 *     First item
 *   </NavigationBar.Item>
 *   <NavigationBar.Item href="/second" icon={<SecondIcon />}>
 *     Second item
 *   </NavigationBar.Item>
 *   <NavigationBar.Item href="/third" icon={<ThirdIcon />}>
 *     Third item
 *   </NavigationBar.Item>
 * </NavigationBar>
 * ```
 *
 * Draw it below the screen's content, at the bottom of the window: it paints
 * its surface to the bottom edge and keeps its destinations clear of the home
 * indicator itself. On a wide screen, put the same destinations in a
 * `NavigationPane` instead, in the same order.
 *
 * Each destination is its icon over a one-word label, in an equal column of
 * the bar. The current one fills its pill with `ink`, takes `currentIcon`
 * where it is given, and sets its label at weight 700. Give a badge its
 * words in `badgeLabel`, since the badge itself is hidden from a screen
 * reader.
 *
 * **What a label holds.** The destinations share the bar's width less its
 * 4dp ends, and each label has its share less 4dp either side. With five
 * destinations that is 63dp on a 360dp phone: about ten characters of
 * `t-caption`. A longer label is cut short with an ellipsis, so keep it to a
 * short word. Once the text is enlarged a label wraps between its words
 * instead, with no hyphen, and a word too wide for its line is usually drawn
 * smaller rather than broken, see `Label` in src/navigation.
 *
 * `style`, `ref` and `testID` land on the bar's own view, which is announced
 * as a tab list.
 */
function NavigationBar({
  children,
  selectedRoute,
  style,
  ...props
}: NavigationBarProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const context = useMemo(
    () => ({ form: 'bar' as const, selectedRoute }),
    [selectedRoute],
  )

  return (
    <View
      {...GROUP}
      role="tablist"
      {...props}
      style={composeStyles<ViewStyle>(
        own.bar,
        forced ? own.forcedEdge : undefined,
        style,
      )}
    >
      {forced ? null : (
        <View style={own.hairline} testID="navigation-bar-hairline" />
      )}
      <SafeArea edges={EDGES}>
        <View style={own.row}>
          {/* A badge on a destination rings in the bar's own fill. */}
          <GroundContext
            value={
              StyleSheet.flatten(style)?.backgroundColor ??
              theme.colors.kansoSurface
            }
          >
            <NavigationContext value={context}>{children}</NavigationContext>
          </GroundContext>
        </View>
      </SafeArea>
    </View>
  )
}

/**
 * One destination of a navigation bar: an icon in its pill and a label, the
 * pill filled with `ink` while it is the current one. Pressing it calls
 * `onPress`, then goes to its `href`. Renders nothing of its own outside a
 * `NavigationBar`, whose `selectedRoute` says whether it is selected.
 *
 * `style`, `ref` and `testID` land on the destination's `Pressable`.
 */
function NavigationBarItem(props: NavigationBarItemProps) {
  return <NavigationItem {...props} />
}

/**
 * A navigation bar drawing a tab navigator's routes, for the `tabBar` prop of
 * React Navigation's bottom tabs and of Expo Router's `Tabs` alike.
 *
 * ```tsx
 * <Tabs tabBar={(props) => <NavigationTabBar {...props} />}>
 *   <Tabs.Screen name="index" options={{ tabBarIcon: () => <FirstIcon />, title: 'First item' }} />
 * </Tabs>
 * ```
 *
 * Each route is a destination, labelled by its `tabBarLabel` or its title,
 * with the icon `tabBarIcon` draws and the badge `tabBarBadge` asks for, and
 * the focused route is the selected one. Pressing a destination reports
 * `tabPress` to the navigator and moves to its route unless a listener
 * prevents it, and a long press reports `tabLongPress`, as the navigators'
 * own tab bars do.
 *
 * `style`, `ref` and `testID` land on the bar's own view, as on a
 * `NavigationBar`.
 */
function NavigationTabBar({
  descriptors,
  emitter,
  insets: _insets,
  navigateToTab,
  navigation,
  state,
  ...props
}: NavigationTabBarProps) {
  const actions = actionsOf(emitter, navigateToTab, navigation)
  const focused = state.routes[state.index]?.key

  return (
    <NavigationBar {...props}>
      {state.routes.map((route) => (
        <TabDestination
          focused={route.key === focused}
          key={route.key}
          onLongPress={longPressThen(actions, route)}
          onPress={pressThen(actions, route, route.key === focused)}
          options={descriptors[route.key]?.options ?? NO_OPTIONS}
          route={route}
        />
      ))}
    </NavigationBar>
  )
}

/**
 * Moves to a tab once the navigator has heard the press, unless a listener
 * prevented it or the tab is already focused. Built by a call rather than
 * written inline at the prop, for the reason `longPressThen` gives.
 */
function pressThen(actions: TabActions, route: TabRoute, focused: boolean) {
  return () => {
    const event = actions.emit({
      canPreventDefault: true,
      target: route.key,
      type: 'tabPress',
    })

    if (!focused && !prevented(event)) {
      actions.go(route)
    }
  }
}

// Whether a listener prevented an event, as the navigator reports it.
function prevented(event: unknown) {
  return (
    typeof event === 'object' &&
    event !== null &&
    'defaultPrevented' in event &&
    event.defaultPrevented === true
  )
}

/**
 * One route's destination. Its colours are the destination's own for the
 * form the bar draws, which is why it reads them inside the bar rather than
 * the bar computing them for it.
 */
function TabDestination({
  focused,
  onLongPress,
  onPress,
  options,
  route,
}: {
  readonly focused: boolean
  readonly onLongPress: () => void
  readonly onPress: () => void
  readonly options: TabOptions
  readonly route: TabRoute
}) {
  const theme = useTheme()
  const { tabBarLabel } = options
  const title =
    typeof tabBarLabel === 'string'
      ? tabBarLabel
      : (options.title ?? route.name)

  return (
    <NavigationDestination
      aria-label={options.tabBarAccessibilityLabel ?? title}
      badge={badgeOf(options.tabBarBadge)}
      icon={options.tabBarIcon?.({
        color: barContentColorOf(theme, false, focused),
        focused,
        size: theme.sizing[ICON_SIZE],
      })}
      onLongPress={onLongPress}
      onPress={onPress}
      selected={focused}
      testID={options.tabBarButtonTestID}
    >
      {typeof tabBarLabel === 'function'
        ? tabBarLabel({
            children: title,
            color: focused ? theme.colors.ink : theme.colors.inkMuted,
            focused,
            position: 'below-icon',
          })
        : title}
    </NavigationDestination>
  )
}

NavigationBar.Item = NavigationBarItem

export type {
  NavigationBarItemProps,
  NavigationBarProps,
  NavigationTabBarProps,
}

export { NavigationBar, NavigationBarItem, NavigationTabBar }
