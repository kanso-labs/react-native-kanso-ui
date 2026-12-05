import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  StyleProp,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { Key } from 'react-stately'

import { Children, createContext, Fragment, isValidElement, use } from 'react'
import {
  Text as NativeText,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'

import type { IconStep } from '../../glyphs/icon-style'

import { ChevronEndGlyph } from '../../glyphs'
import { GROUP } from '../../group'
import { useMessages } from '../../i18n/provider'
import { spokenTextOf } from '../../plain-text'
import { hitSlop, TARGET_SIZE } from '../../press'
import { useLinkPress } from '../../router'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle, nativeWeight, useTypeRole } from '../../typography/roles'
import { Link } from '../link'

// Kanso's breadcrumbs, from its Breadcrumbs page and the `k-crumbs` classes,
// as kanso-ui's draws them: where a screen sits below a destination, with a
// link back up to each level.
//
// The row is `t-body-small`, 14dp, at weight 500, in `ink-muted`, with 6dp
// between its parts, and it wraps rather than cutting a name short. Kanso's
// spacing has no 6dp step, so the figure is the page's, written here as
// kanso-ui writes it. Each link is the library's Link in the row's colour,
// underlined in `outline` in every state, through Link's `underlineColor`,
// where web's reaches the rule through a custom property React Native has no
// cascade for. Kanso's breadcrumbs have no motion.
//
// Kanso's page puts breadcrumbs on the web alone, and a phone's back top bar
// in their place. They are kept here for the call sites that share a screen
// with the web, and for a tablet's wide window, drawn as the page draws them.
//
// **The current item is text, not a link.** It is the last item, in `ink` at
// weight 600: the weight and the missing rule tell it from the links, so colour
// is never the only cue. On iOS and Android each names the face at its own
// weight, since a family there names one face that a weight beside it does not
// change. Android's own font has a medium face and no semibold one, so in an
// app that registers no faces the links and the current item draw in the same
// face there, and the missing rule is the cue that remains. On the web it
// carries `aria-current="page"`, as web's does. iOS and Android have no
// counterpart to it, so there the item is named by its label and the words that
// say it is the current page, "Third item, current page" in English, from the
// library's message table.
//
// **The chevron belongs to the item before it.** Each item that is not the
// current one draws Kanso's `chevron_right` after its link, at 18dp in
// `ink-muted`, which puts a separator between every pair and none at the end.
// It says "further in" rather than "to the right", so it mirrors under a
// right-to-left layout, and a screen reader skips it.
//
// **A link on the web is at least 32dp tall**, Kanso's smallest web target,
// with its words centred in it.
//
// **A crumb takes a press 48dp tall on iOS and Android.** A link is a nested
// Text, which has no frame to reach out from, so there the crumb's text sits
// in a view that reaches out to 48dp tall through `hitSlop`, as the
// library's other controls do, and presses the link's way. It reaches up and
// down alone, so a press on a separator is never taken for the crumb beside
// it. On iOS the view is no element of its own to a screen reader, which
// reaches the link inside it. On Android the view is the element, a link
// named by the text it holds: TalkBack lands on no link inside a text, so a
// crumb would otherwise be no stop of its own. The web keeps the link alone,
// where a pointer needs no reach and the view would take a click the link
// already takes.
//
// **A disabled crumb is still a link to a screen reader.** On iOS and Android
// a link inside text is a link only while it can be followed, so a disabled
// one read as plain text, the same as the current item. There the crumb is
// held in a view that is one element of its own, a link marked disabled,
// which tells a disabled trail's links from the screen you are on.
//
// The trail is one group named by its `aria-label`, or "Breadcrumbs" in the
// locale's words, as web's React Aria names a trail its call site leaves
// unnamed, and it wraps onto further lines rather than running off the edge.
// On the web the group is a navigation landmark, which React Native Web draws
// as a `nav`, as kanso-ui's trail is, so a screen reader finds it in the
// page's list of landmarks. iOS and Android have no landmarks for a view.
// On Android the group takes no name: TalkBack made the named group one stop
// that read its name alone, and never reached the crumbs inside it.

type BreadcrumbsItemProps = Omit<ViewProps, 'children' | 'id' | 'style'> & {
  /** The item's label. */
  readonly children?: ReactNode
  /**
   * Where the item leads. Leave it out on an item the screen handles through
   * the trail's `onAction`, and on the current one, which is never a link.
   */
  readonly href?: string
  /** What the trail's `onAction` is handed when the item is pressed. */
  readonly id?: Key
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

type BreadcrumbsProps = Omit<ViewProps, 'children' | 'style'> & {
  /** The trail, as `Breadcrumbs.Item` entries. */
  readonly children?: ReactNode
  /**
   * Disables every link in the trail.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Called with an item's `id` when its link is pressed, for a screen that
   * navigates without an `href`.
   */
  readonly onAction?: (key: Key) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

/** Where an item stands in its trail, which the trail tells each one. */
type ItemPosition = {
  readonly isCurrent: boolean
  readonly isDisabled: boolean
  readonly onAction: ((key: Key) => void) | undefined
}

// An item outside a trail is a link like any other.
const ItemContext = createContext<ItemPosition>({
  isCurrent: false,
  isDisabled: false,
  onAction: undefined,
})

// What marks the current item on the web, where a screen reader reads it.
const CURRENT_PAGE = { 'aria-current': 'page' } as const

// What a disabled crumb is to a screen reader on iOS and Android: one
// element, a link that cannot be followed.
const DISABLED_LINK = {
  accessible: true,
  'aria-disabled': true,
  role: 'link',
} as const

// What takes the trail's name away on Android, where a named group is one
// stop that hides the crumbs inside it; see the header.
const NAMELESS = {
  accessibilityLabel: undefined,
  accessibilityLabelledBy: undefined,
  'aria-label': undefined,
  'aria-labelledby': undefined,
} as const

// What a crumb's reach is to a screen reader: on Android the link it lands
// on, and on iOS no element, since VoiceOver reaches the link in its text.
function reachOf() {
  return Platform.OS === 'android'
    ? ({ accessible: true, role: 'link' } as const)
    : ({ accessible: false, importantForAccessibility: 'no' } as const)
}

// Kanso's 18dp separator. Kanso's icon scale steps from 16 to 20, so the
// figure is the icon scale's small step, which is 18dp.
const CHEVRON_SIZE = 'iconSm' satisfies IconStep

// Kanso's 6dp between the row's parts; see the header.
const GAP = 6

const stylesOf = themedStyles(({ colors, sizing, typography }) =>
  StyleSheet.create({
    chevron: {
      flexShrink: 0,
    },
    // The item you are on: `ink` at weight 600, with no link and no rule.
    current: {
      color: colors.ink,
      fontWeight: nativeWeight(typography.weightSemibold),
    },
    // An item's label and chevron. It shrinks to the row's width when its
    // label alone is wider, so the label wraps inside it.
    item: {
      alignItems: 'center',
      columnGap: GAP,
      flexDirection: 'row',
      flexShrink: 1,
    },
    label: {
      color: colors.inkMuted,
      flexShrink: 1,
      fontWeight: nativeWeight(typography.weightMedium),
    },
    // A link on the web, Kanso's 32dp web target: the link itself, a flex
    // item of the crumb's row, padded above and below its one line to 32, so
    // what a pointer can press is the 32dp box and not a wrapper round it.
    link: {
      minHeight: sizing.kansoControlSm,
      paddingVertical: Math.max(
        0,
        (sizing.kansoControlSm - typography.tBodySmallLineHeight) / 2,
      ),
    },
    // The view a crumb's 48dp reach is taken from, which shrinks with the
    // label inside it.
    reach: {
      flexShrink: 1,
    },
    root: {
      alignItems: 'center',
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: GAP,
    },
  }),
)

// What a press on an item's link reports, when the item has an `id` and the
// trail listens. A disabled trail hands its links nothing to call.
function actionOf(id: Key | undefined, onAction: ItemPosition['onAction']) {
  return id === undefined || onAction === undefined
    ? undefined
    : () => {
        onAction(id)
      }
}

/**
 * A trail of links back up a hierarchy, ending at the screen you are on. The
 * last item is the current one and is drawn as text; everything before it is
 * a link.
 *
 * ```tsx
 * <Breadcrumbs aria-label="Label">
 *   <Breadcrumbs.Item href="/first">First item</Breadcrumbs.Item>
 *   <Breadcrumbs.Item href="/second">Second item</Breadcrumbs.Item>
 *   <Breadcrumbs.Item>Third item</Breadcrumbs.Item>
 * </Breadcrumbs>
 * ```
 *
 * Name it with `aria-label`; one left unnamed is called "Breadcrumbs" in the
 * locale's words. A screen that navigates without an `href` gives
 * each item an `id` and the trail an `onAction`, which is handed the `id` of
 * the item pressed. The items may come as one fragment. `style`, `ref` and
 * `testID` land on the row, which is the element a layout positions.
 */
function Breadcrumbs({
  children,
  isDisabled = false,
  onAction,
  style,
  ...props
}: BreadcrumbsProps) {
  const theme = useTheme()
  const messages = useMessages()
  const { fontScale } = useWindowDimensions()
  const items = positionsOf(itemsOf(children), isDisabled, onAction)
  // Any name the call site gives, in either spelling: React Native reads
  // `aria-label` ahead of `accessibilityLabel`, so a default beside one would
  // silently replace it.
  const named =
    props['aria-label'] !== undefined ||
    props['aria-labelledby'] !== undefined ||
    props.accessibilityLabel !== undefined ||
    props.accessibilityLabelledBy !== undefined

  return (
    <View
      {...GROUP}
      aria-label={named ? undefined : messages.breadcrumbs}
      {...props}
      {...(Platform.OS === 'android' ? NAMELESS : undefined)}
      role={Platform.OS === 'web' ? 'navigation' : 'group'}
      style={composeStyles<ViewStyle>(
        stylesOf(theme).root,
        Platform.OS === 'web'
          ? undefined
          : rowGapOf(theme.typography.tBodySmallLineHeight * fontScale, GAP),
        style,
      )}
    >
      {items.map(({ element, key, position }) => (
        <ItemContext key={key} value={position}>
          {element}
        </ItemContext>
      ))}
    </View>
  )
}

/**
 * One entry in the trail. Give it an `href` to navigate, or an `id` and let
 * the trail's `onAction` handle it. The last entry is the current screen and
 * is drawn as text rather than a link, whatever it is given. `style`, `ref`
 * and `testID` land on the entry's row, which holds its label and the
 * chevron after it.
 */
function BreadcrumbsItem({
  children,
  href,
  id,
  style,
  ...props
}: BreadcrumbsItemProps) {
  const theme = useTheme()
  const { isCurrent, isDisabled, onAction } = use(ItemContext)
  const labelRole = useTypeRole('tBodySmall')
  // The role's family at the weight drawn: on iOS and Android a family names
  // one face, which a `fontWeight` beside it does not change, so a link at
  // 500 and the current item at 600 each name the face at their own weight
  // rather than the role's 400.
  const face = familyStyle(
    useFontFamily(
      theme.typography.tBodySmallFont,
      nativeWeight(
        isCurrent
          ? theme.typography.weightSemibold
          : theme.typography.weightMedium,
      ),
    ),
  )
  const messages = useMessages()
  const { fontScale } = useWindowDimensions()
  const action = actionOf(id, isDisabled ? undefined : onAction)
  const press = useLinkPress(href, action)
  const reaches =
    Platform.OS !== 'web' &&
    !isDisabled &&
    (href !== undefined || action !== undefined)

  const own = stylesOf(theme)
  // Kanso's rule under every link, in `outline`.
  const crumb = {
    action,
    children,
    href,
    isDisabled,
    rule: theme.colors.outline,
  }
  const label = composeStyles<TextStyle>(
    labelRole,
    own.label,
    isCurrent ? own.current : undefined,
    face,
  )

  return (
    <View {...props} style={composeStyles<ViewStyle>(own.item, style)}>
      {isCurrent ? (
        <NativeText
          {...(Platform.OS === 'web'
            ? CURRENT_PAGE
            : currentPageOf(messages.currentPage, children))}
          // An element of its own on Android, where TalkBack otherwise reads
          // a text no control holds out of order: before the links that
          // come ahead of it.
          accessible={Platform.OS === 'android' ? true : undefined}
          style={label}
        >
          {children}
        </NativeText>
      ) : (
        <>
          {reaches ? (
            <Pressable
              {...reachOf()}
              hitSlop={hitSlop(
                theme.typography.tBodySmallLineHeight * fontScale,
              )}
              onPress={press}
              style={own.reach}
            >
              {crumbOf(label, crumb)}
            </Pressable>
          ) : Platform.OS !== 'web' && isDisabled ? (
            <View {...DISABLED_LINK} collapsable={false} style={own.reach}>
              {crumbOf(label, crumb)}
            </View>
          ) : Platform.OS === 'web' ? (
            crumbOf(composeStyles<TextStyle>(label, own.link), crumb, true)
          ) : (
            crumbOf(label, crumb)
          )}
          <ChevronEndGlyph
            color={theme.colors.inkMuted}
            size={theme.sizing[CHEVRON_SIZE]}
            style={own.chevron}
          />
        </>
      )}
    </View>
  )
}

// A crumb's label, the link inside its type.
function crumbOf(
  label: StyleProp<TextStyle>,
  {
    action,
    children,
    href,
    isDisabled,
    rule,
  }: {
    readonly action: (() => void) | undefined
    readonly children: ReactNode
    readonly href: string | undefined
    readonly isDisabled: boolean
    readonly rule: ColorValue
  },
  whole = false,
) {
  // On the web the link is its own text, which a flex row can size; elsewhere
  // it sits in a text of its own, which carries the label's style.
  if (whole) {
    return (
      <Link
        href={href}
        isDisabled={isDisabled}
        onPress={action}
        style={label}
        tone="inherit"
        underlineColor={rule}
      >
        {children}
      </Link>
    )
  }
  return (
    <NativeText style={label}>
      <Link
        href={href}
        isDisabled={isDisabled}
        onPress={action}
        tone="inherit"
        underlineColor={rule}
      >
        {children}
      </Link>
    </NativeText>
  )
}

// What names the current item on iOS and Android: its label and the words
// saying it is the current page, or nothing where its label cannot be read
// off it, which leaves the reader to read the item's own text.
function currentPageOf(message: string, children: ReactNode) {
  const label = spokenTextOf(children)
  return label === undefined
    ? undefined
    : { 'aria-label': message.replace('{label}', label) }
}

/**
 * The entries among a trail's children, with any fragment between them
 * opened, so a trail can take its items as one fragment. Each keeps a key
 * made of its own and its fragments', so two fragments' children never share
 * one.
 */
function itemsOf(
  children: ReactNode,
  prefix = '',
): { readonly element: ReactElement; readonly key: string }[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ readonly children?: ReactNode }>(child)) {
      return []
    }
    const key = `${prefix}${String(child.key)}`
    return child.type === Fragment
      ? itemsOf(child.props.children, `${key}/`)
      : [{ element: child, key }]
  })
}

/**
 * Each entry with where it stands: the last is the current one, and the
 * trail's `isDisabled` and `onAction` reach every one.
 */
function positionsOf(
  items: readonly { readonly element: ReactElement; readonly key: string }[],
  isDisabled: boolean,
  onAction: ItemPosition['onAction'],
) {
  return items.map((item, index) => ({
    ...item,
    position: {
      isCurrent: index === items.length - 1,
      isDisabled,
      onAction,
    } satisfies ItemPosition,
  }))
}

// The gap between the rows of a trail that wraps, on iOS and Android, where
// each crumb reaches up and down to 48dp: what a line leaves of 48dp, so the
// rows' reaches meet edge to edge rather than the lower one's covering the
// lower half of the row above. Never less than the gap between crumbs.
function rowGapOf(line: number, gap: number): ViewStyle {
  return { rowGap: Math.max(TARGET_SIZE - line, gap) }
}

Breadcrumbs.Item = BreadcrumbsItem

export { Breadcrumbs, BreadcrumbsItem }
export type { BreadcrumbsItemProps, BreadcrumbsProps }
