import type { ComponentRef, ReactElement, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  GestureResponderEvent,
  LayoutChangeEvent,
  LayoutRectangle,
  NativeScrollEvent,
  NativeSyntheticEvent,
  PressableProps,
  StyleProp,
  TextStyle,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { Key, Node, Orientation } from 'react-stately'
import type {
  TabListState,
  TabListStateOptions,
} from 'react-stately/useTabListState'

import {
  Children,
  createContext,
  isValidElement,
  use,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import {
  I18nManager,
  Text as NativeText,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'
import { useTabListState } from 'react-stately/useTabListState'

import type { IconStyle, KansoIconStep } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'

import { warnDeprecated } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { GROUP } from '../../group'
import { directionOf } from '../../i18n'
import { useLocaleOf } from '../../i18n/provider'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { TARGET_SIZE, usePressFeedback } from '../../press'
import { refsOf } from '../../ref'
import { useLinkPress } from '../../router'
import {
  ScrollFade,
  useScrollEdges,
  useScrollFadeProps,
} from '../../scroll-fade'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle, nativeWeight, useTypeRole } from '../../typography/roles'
import { wordsIn } from '../../words'
import { Badge } from '../badge'

// Kanso's tabs, from its Tabs page and the `k-tabs` and `k-tab` classes, as
// kanso-ui's draws them: two to five views of one thing, switched without
// leaving the screen.
//
// The bar is a row of 48dp tabs over a `divider` hairline, each as wide as
// its label and 24dp from the next, and a bar wider than its room scrolls
// sideways rather than wrapping. A tab's label is `t-label-strong`, 15dp,
// `ink-muted` at weight 500 at rest and `ink` at weight 600 when selected,
// with a 3dp `ink` indicator under it, rounded along its top, lying over the
// hairline. Selection is ink, never the accent, and the weight and the bar
// carry it, so colour is never the only cue. On iOS and Android a label names
// the face at its own weight, the 500 or the 600, since a family there names
// one face that a weight beside it does not change. Android's own font has a
// medium face and no semibold one, so in an app that registers no faces both
// draw medium there, and the colour and the bar carry the selection.
//
// **On iOS and Android a scrolling tab is at least 48dp wide**, the target the
// library holds every control to on a phone, with its label centred: a short
// label, or an icon alone, otherwise made a tab narrower than a fingertip. A
// label wider than 32dp, which is nearly any word, is unaffected, so Kanso's
// look holds. The web keeps Kanso's tab as wide as its label.
//
// **Under forced colours on the web the indicator and the hairline are
// edges**, in `ink`, which the mode recolours, since it paints over the fills
// they are otherwise drawn with, as AppBar's rule is.
//
// Hover, focus and press lay `ink` over the tab at Kanso's 8, 10 and 12%,
// through src/press with `kanso`, as every pressable thing in Kanso draws
// them, and an unselected tab's label goes to `ink` while engaged, so the
// layer is the label's colour. The tab is padded 8dp either side so the
// layer has room round the label, with Kanso's `radius-sm` corners, and the
// tabs are 8dp apart, which keeps Kanso's 24dp between one label and the
// next. Focus is Kanso's ring, 2dp of `focus-ring` 2dp outside the tab. A
// bar that scrolls clips what overflows it, so its content is padded by the
// ring's reach and the bar pulled back out by as much, which leaves every
// tab where it was and every ring whole.
//
// Kanso's tabs are a label alone. An icon or a badge is the library's own
// and keeps working: an icon sits before the label at Kanso's 20dp, 6dp from
// it, and a badge after it, 6dp away. Kanso's page has no disabled tab; a
// disabled one keeps the library's, ink at Kanso's 38%.
//
// **The indicator slides.** Kanso's page moves it at once; the library keeps
// Material Design's expressive motion, as kanso-ui does, so the indicator
// slides to the new tab's label over medium1 on the emphasized curve, through
// Reanimated, and moves at once under reduced motion. kanso-ui's is React
// Aria's shared-element `SelectionIndicator`; here it is one view whose place
// and length Reanimated moves between the labels' measured layouts, which is
// the same slide.
//
// **Selecting a tab scrolls it into view**, through the bar's own
// `ScrollView.scrollTo`, since kanso-ui's DOM measuring has no counterpart
// here: at once the first time, and with the platform's own scroll after
// that, at once again under reduced motion. The edge with tabs past it
// fades, and only that edge, as web's does: a tab cut off at the edge read
// as a whole one with a shorter name, "…nd item". The fade is
// src/scroll-fade's, 32dp long, on Android the scroll view's own and
// elsewhere a gradient from the `paper` the bar sits on. A selected tab is
// brought into view clear of that fade, the fade's length in from the edge.
// A vertical bar scrolls without a fade, as on web.
//
// Two forms are kept from the bar this one replaces, neither on Kanso's
// page. `variant="secondary"` draws exactly the tab above and is deprecated,
// since Kanso has one tab bar. `layout="fixed"` divides the bar into equal
// sections and is deprecated, since Kanso's bar scrolls and never wraps.
// Both keep working and say so once in development.
//
// **A fixed label keeps to two lines until the device's text is enlarged.**
// Then a tab takes a line for each word of a label that is a string, and the
// tab and the bar grow to hold it, as web's do once its text is enlarged. It
// breaks between its words, without hyphenation, and shrinks as far as it
// takes to keep a word wider than the tab whole, as a navigation
// destination's label does (#817). A scrolling bar's tab is as wide as its
// label at any size, so it never wraps.
//
// **`orientation="vertical"` turns the bar on its side**, as web does, since
// the page draws no vertical tabs: the tabs stack, the divider runs down the
// bar's end edge, and the indicator lies along that edge, 3dp and rounded
// toward the tab. The bar sits beside the panels rather than above them.
//
// **The state is React Stately's `useTabListState`**, the one web's React Aria
// keeps. `Tabs` finds its `Tabs.List` among its children, through any view or
// fragment around it, and builds the state from the tabs written there, so
// the selection, the first tab chosen when none is given and the disabled
// keys behave as they do on web. Each `Tabs.Tab` gives the state its entry and
// renders nothing itself: the list draws every tab from its entry.
//
// **The indicator is one view**, which moves to the selected tab's measured
// label over medium1 on the emphasized curve, and at once under reduced
// motion or when the bar itself is laid out again. `Tabs.Panels` moves its
// height the same way, between the heights its panels report.
//
// A tab is a `tab` reporting whether it is selected, inside a `tablist`, and
// a panel is a `tabpanel` named by its tab.
//
// **Under React Native Web the bar is one Tab stop, with the arrow keys
// inside it**, as web's React Aria bar is and the ARIA tabs pattern asks: the
// focused tab, or else the selected one, takes the stop and the rest take
// none. ArrowRight and ArrowLeft move along a bar that runs across, mirrored
// under a right-to-left locale, and ArrowDown and ArrowUp along one that runs
// down, past any disabled tab and round from either end; Home and End go to
// the first and the last. The focus is React Stately's own focused key.
// Selection follows the focus unless `keyboardActivation` is `manual`, as on
// web, and then Enter or Space selects the tab, as a press does; a bar that
// scrolls brings the focused tab into view either way. On iOS and Android a
// tab is a stop of its own for a hardware keyboard, as every control is.
//
// **The label comes first in the tree and is drawn after the icon**, through
// a reversed row, as src/navigation does it and for its reason: a badge's
// count is text, and ahead of the label it put the count before the name.

/** The bar's three decisions, which every part reads from the root. */
type Bar = {
  readonly layout: TabsLayout
  readonly orientation: Orientation
  readonly variant: TabsVariant
}

/** What a tab has reported of its place in the bar. */
type Measured = {
  readonly label?: LayoutRectangle
  readonly tab?: LayoutRectangle
}

/** Where a key moves the focus along the bar. */
type Move = 'first' | 'last' | 'next' | 'previous'

/** Where the indicator lies along the bar's own axis. */
type Placement = {
  readonly length: number
  readonly offset: number
}

type TabsContextValue = {
  readonly bar: Bar
  /** Whether a `Tabs.List` was found among the root's children. */
  readonly found: boolean
  /** The root's own id, which the tabs' and panels' ids start with. */
  readonly ids: string
  /** Whether a key that moves the focus selects too. */
  readonly keyboardActivation: 'automatic' | 'manual'
  readonly state: TabListState<object>
}

/** How the bar shares its room among the tabs. */
type TabsLayout = 'fixed' | 'scrollable'

type TabsListElement = ReactElement<TabsListProps>

type TabsListProps<T extends object = object> = {
  /** Names the bar, for a screen reader. */
  readonly 'aria-label'?: string
  /** Names the bar after the element with this id. */
  readonly 'aria-labelledby'?: string
  /**
   * The tabs, as `Tabs.Tab` elements each given an `id`, or with `items` a
   * function from an item to its tab.
   */
  readonly children?: ((item: T) => ReactElement) | ReactNode
  /** The items to draw a tab for, through the function `children` is. */
  readonly items?: Iterable<T>
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

type TabsPanelProps = {
  readonly children?: ReactNode
  /**
   * The key of the tab the panel belongs to, which is drawn while that tab
   * is selected. A panel given none is drawn under whichever tab is.
   */
  readonly id?: Key
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

type TabsPanelsProps = {
  /** The `Tabs.Panel` elements, whose box moves between their heights. */
  readonly children?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
}

type TabsProps = {
  /** The bar, as a `Tabs.List`, and the `Tabs.Panel` elements it switches. */
  readonly children?: ReactNode
  /** The tab selected at first, when the bar keeps its own selection. */
  readonly defaultSelectedKey?: Key
  /** The keys of the tabs that take no press, and draw disabled. */
  readonly disabledKeys?: Iterable<Key>
  /**
   * Disables every tab.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Whether moving the focus with the arrow keys selects the tab it lands on,
   * or leaves that to Enter or Space, under React Native Web.
   * @default 'automatic'
   */
  readonly keyboardActivation?: 'automatic' | 'manual'
  /**
   * How the bar shares its room. `scrollable` is Kanso's bar: each tab its
   * label's width, 24dp from the next, in a bar that scrolls sideways when
   * the tabs don't fit and never wraps. `fixed` divides the bar into equal
   * sections, each label kept to two lines; it is deprecated, since Kanso's
   * bar has no such form, and keeps working.
   * @default 'scrollable'
   */
  readonly layout?: TabsLayout
  /** Called with the key of the tab that has just been selected. */
  readonly onSelectionChange?: (key: Key) => void
  /**
   * Whether the bar runs across, above its panels, or down, beside them.
   * @default 'horizontal'
   */
  readonly orientation?: Orientation
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** The key of the selected tab, when the call site holds it. */
  readonly selectedKey?: Key | null
  readonly style?: StyleProp<ViewStyle>
  readonly testID?: string
  /**
   * Kanso has one tab bar, which both values draw. `secondary` is
   * deprecated: leave the prop out.
   * @default 'primary'
   */
  readonly variant?: TabsVariant
}

type TabsTabProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'id' | 'role' | 'style'
> & {
  /**
   * A badge on the tab: `true` for the small dot, a number for the large
   * badge holding it, 6dp after the label. The badge is hidden from a screen
   * reader, so say what it says in the tab's `aria-label` too: "Second item,
   * 3 new".
   */
  readonly badge?: boolean | number
  /** The tab's label. */
  readonly children?: ReactNode
  /** Where the tab goes when pressed, through the app's router. */
  readonly href?: string
  /**
   * An icon before the label, at Kanso's 20dp, 6dp from it. Kanso's tabs are
   * a label alone, so this is the library's own. The slot hands it the
   * label's colour and its size through `useIconStyle()`.
   */
  readonly icon?: ReactNode
  /**
   * The tab's key, which selection reports and its `Tabs.Panel` shares.
   * Without one, a tab drawn from `items` takes its item's `id` or `key`.
   */
  readonly id?: Key
  /**
   * Draws the tab disabled, and it takes no press, as a key in the bar's
   * `disabledKeys` does.
   * @default false
   */
  readonly isDisabled?: boolean
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * The tab's text, for a label that is not a plain string. Read off
   * `children` when it is one.
   */
  readonly textValue?: string
}

/**
 * The bar's style. Kanso has one tab bar, which both values draw;
 * `secondary` is deprecated.
 */
type TabsVariant = 'primary' | 'secondary'

// Kanso's 3dp indicator, which no token holds.
const THICKNESS = 3

// Kanso's 20dp icon, before the label.
const ICON_SIZE = 'kansoIconMd' satisfies KansoIconStep

// Kanso's 6dp between a label and its icon or badge, a figure its spacing
// scale has no step for, as kanso-ui writes it.
const BESIDE = 6

// How far a tab's focus ring reaches past it: the 2dp offset and the 2dp
// ring. A bar that scrolls pads its content by this much and is pulled back
// out by as much.
const RING_REACH = 4

const NO_MEASUREMENTS: ReadonlyMap<Key, Measured> = new Map()
const NO_HEIGHTS: ReadonlyMap<Key, number> = new Map()
const NO_TABS: ReactNode[] = []

const TabsContext = createContext<null | TabsContextValue>(null)

// The heights the panels inside a `Tabs.Panels` report, by key. Null is no
// box, and a panel then reports nothing.
const PanelHeightContext = createContext<
  ((key: Key, height: number | undefined) => void) | null
>(null)

const styles = StyleSheet.create({
  // The bar's left edge, which a horizontal indicator is moved from, in the
  // two spellings `leftEdgeOf` picks between.
  atLeft: {
    left: 0,
  },
  atRight: {
    right: 0,
  },
  // A badge after the label, which keeps its size while the label narrows.
  badge: {
    flexShrink: 0,
  },
  // Beside a vertical bar a panel takes the rest of the row.
  besideBar: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  // What a box's height moves inside: its content lays out at its own height
  // whatever the box is, which is what a panel's `onLayout` measures.
  clip: {
    overflow: 'hidden',
  },
  // A label longer than its tab narrows to fit inside it rather than pushing
  // out past its padding.
  label: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    minWidth: 0,
  },
  // The label's text and the badge after it.
  line: {
    alignItems: 'center',
    flexDirection: 'row',
    flexShrink: 1,
    minWidth: 0,
  },
  // A vertical bar holds its tabs in a column as wide as its widest.
  listVertical: {
    flexDirection: 'column',
    flexShrink: 0,
  },
  // A bar that scrolls, pulled back out by the ring room its content is
  // padded with, along both axes, so the tabs stay where a bar that does not
  // scroll draws them.
  pulled: {
    margin: -RING_REACH,
  },
  // The ring room a scrolling bar's content is padded with.
  ringRoom: {
    padding: RING_REACH,
  },
  // A vertical bar sits beside its panels.
  rootVertical: {
    flexDirection: 'row',
  },
  // A horizontal bar holds its tabs in a row.
  row: {
    flexDirection: 'row',
  },
  // A bar that scrolls takes the room the bar has, rather than its tabs'
  // whole length.
  scroll: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  // A bar's tab in its scrolling form, as wide as its label.
  tabScrollable: {
    flexGrow: 0,
    flexShrink: 0,
  },
  // An equal share of the bar, whatever its label measures.
  tabShared: {
    flex: 1,
    minWidth: 0,
  },
  // A scrolling tab on iOS and Android, at least a target wide; see the
  // header.
  tabTarget: {
    minWidth: TARGET_SIZE,
  },
  // A vertical bar's tab: one row of it, as tall as its content, with its
  // label at the start.
  tabVertical: {
    justifyContent: 'flex-start',
  },
  text: {
    flexShrink: 1,
    textAlign: 'center',
  },
  textVertical: {
    textAlign: 'auto',
  },
})

const stylesOf = themedStyles(
  ({ colors, radii, sizing, spacing }: ResolvedTheme) =>
    StyleSheet.create({
      // Kanso's `divider` hairline, inside the bar along its bottom edge, so
      // it is part of the 48 rather than a pixel under it, and the indicator
      // is drawn over it.
      divider: {
        backgroundColor: colors.divider,
        bottom: 0,
        height: 1,
        left: 0,
        pointerEvents: 'none',
        position: 'absolute',
        right: 0,
      },
      // Under forced colours on the web, an edge the mode recolours, since it
      // paints over the hairline's fill.
      dividerForced: {
        borderBottomColor: colors.ink,
        borderBottomWidth: 1,
        bottom: 0,
        height: 1,
        left: 0,
        pointerEvents: 'none',
        position: 'absolute',
        right: 0,
      },
      // Down a vertical bar's end edge.
      dividerVertical: {
        backgroundColor: colors.divider,
        bottom: 0,
        end: 0,
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        width: 1,
      },
      dividerVerticalForced: {
        borderEndColor: colors.ink,
        borderEndWidth: 1,
        bottom: 0,
        end: 0,
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        width: 1,
      },
      // A horizontal bar that scrolls: the tabs 8dp apart, which with their
      // 8dp padding puts Kanso's 24dp between one label and the next.
      gap: {
        gap: spacing.kansoSm,
      },
      // Kanso's 20dp icon slot.
      icon: {
        alignItems: 'center',
        flexShrink: 0,
        height: sizing[ICON_SIZE],
        justifyContent: 'center',
        width: sizing[ICON_SIZE],
      },
      // Under the label along a horizontal bar, rounded along its top.
      indicator: {
        backgroundColor: colors.ink,
        borderTopLeftRadius: THICKNESS,
        borderTopRightRadius: THICKNESS,
        height: THICKNESS,
        pointerEvents: 'none',
        position: 'absolute',
      },
      // Under forced colours on the web, an edge the mode recolours, since it
      // paints over the indicator's fill.
      indicatorForced: {
        borderTopColor: colors.ink,
        borderTopLeftRadius: THICKNESS,
        borderTopRightRadius: THICKNESS,
        borderTopWidth: THICKNESS,
        height: THICKNESS,
        pointerEvents: 'none',
        position: 'absolute',
      },
      // Along the tab's end edge, rounded toward the tab.
      indicatorVertical: {
        backgroundColor: colors.ink,
        borderBottomStartRadius: THICKNESS,
        borderTopStartRadius: THICKNESS,
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        width: THICKNESS,
      },
      indicatorVerticalForced: {
        borderBottomStartRadius: THICKNESS,
        borderEndColor: colors.ink,
        borderEndWidth: THICKNESS,
        borderTopStartRadius: THICKNESS,
        pointerEvents: 'none',
        position: 'absolute',
        top: 0,
        width: THICKNESS,
      },
      // A label with a badge after it in a bar of equal sections: free to
      // reach half the tab's padding past it at either end, which it takes
      // only where its text and badge are wider than the tab holds.
      labelBadged: {
        marginHorizontal: -spacing.kansoXs,
      },
      // An icon before its label, 6dp from it. The label comes first in the
      // tree, so the row runs backwards.
      labelInline: {
        flexDirection: 'row-reverse',
        gap: BESIDE,
      },
      // A badge 6dp after the label.
      lineBadged: {
        gap: BESIDE,
      },
      // Kanso's tab: a minimum rather than a height, so the bar takes its
      // tallest tab's, and the row stretches every tab in it to one height.
      // Its corners are the state layer's.
      tab: {
        alignItems: 'center',
        borderRadius: radii.kansoSm,
        boxSizing: 'border-box',
        flexDirection: 'row',
        justifyContent: 'center',
        minHeight: sizing.kansoControlLg,
        paddingHorizontal: spacing.kansoSm,
      },
    }),
)

/**
 * A tab bar and the panels it switches between. Pass `selectedKey` with
 * `onSelectionChange` to hold the selection, or `defaultSelectedKey` to let
 * the bar keep its own. Each `Tabs.Tab` names the `Tabs.Panel` it shows
 * through a shared `id`, and a bar may stand alone without panels.
 *
 * ```tsx
 * <Tabs defaultSelectedKey="first">
 *   <Tabs.List aria-label="Sections">
 *     <Tabs.Tab id="first">First item</Tabs.Tab>
 *     <Tabs.Tab id="second">Second item</Tabs.Tab>
 *   </Tabs.List>
 *   <Tabs.Panel id="first">
 *     <Text>Supporting line</Text>
 *   </Tabs.Panel>
 *   <Tabs.Panel id="second">
 *     <Text>Supporting line</Text>
 *   </Tabs.Panel>
 * </Tabs>
 * ```
 *
 * Write the `Tabs.List` among the children of `Tabs`, inside any view or
 * fragment, rather than in a component of the call site's own: the bar is
 * found there, and its tabs are what the selection is built from.
 *
 * `style`, `ref` and `testID` land on the root view, the one a layout
 * positions.
 */
function Tabs({
  children,
  defaultSelectedKey,
  disabledKeys,
  isDisabled,
  keyboardActivation = 'automatic',
  layout = 'scrollable',
  onSelectionChange,
  orientation = 'horizontal',
  ref,
  selectedKey,
  style,
  testID,
  variant = 'primary',
}: TabsProps) {
  if (variant === 'secondary') {
    warnDeprecated(
      'Tabs',
      'variant="secondary"',
      'draws the one tab bar Kanso has. Leave variant out',
    )
  }
  if (layout === 'fixed') {
    warnDeprecated(
      'Tabs',
      'layout="fixed"',
      "still divides the bar into equal sections. Leave layout out: Kanso's tab bar gives each tab its label's width and scrolls",
    )
  }
  const list = listOf(children)
  const state = useTabListState<object>({
    // Each tab builds its own entry in the collection; see
    // `TabsTab.getCollectionNode`. The collection skips what is not an
    // element, as a ReactNode may be, and asks any element for its entry.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
    children: (list?.props.children ??
      NO_TABS) as TabListStateOptions<object>['children'],
    defaultSelectedKey,
    disabledKeys,
    isDisabled,
    items: list?.props.items,
    onSelectionChange,
    selectedKey: selectedKey ?? undefined,
  })
  const ids = useId()
  const context = contextOf(
    { layout, orientation, variant },
    list !== undefined,
    { ids, keyboardActivation },
    state,
  )

  return (
    <TabsContext value={context}>
      <View
        ref={ref}
        style={composeStyles<ViewStyle>(
          orientation === 'vertical' ? styles.rootVertical : undefined,
          style,
        )}
        testID={testID}
      >
        {children}
      </View>
    </TabsContext>
  )
}

/**
 * The bar: every tab, drawn from the entries its `Tabs.Tab` children gave
 * the root, with the divider and the indicator. Name it with `aria-label` or
 * `aria-labelledby`.
 *
 * `style`, `ref` and `testID` land on the bar's own view.
 */
function TabsList<T extends object = object>({
  'aria-label': ariaLabel,
  'aria-labelledby': labelledBy,
  ref,
  style,
  testID,
}: TabsListProps<T>) {
  const { bar, ids, keyboardActivation, state } = useTabs('Tabs.List', true)
  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const locale = useLocaleOf(undefined)
  const fade = useScrollEdges()
  const fadeProps = useScrollFadeProps()
  const reduceMotion = useReducedMotion()
  const [measured, setMeasured] = useState(NO_MEASUREMENTS)
  const [viewport, setViewport] = useState(0)
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null)
  const scrolled = useRef(0)
  // The key last brought into view, and undefined until one has been, which
  // is what makes the first reveal instant.
  const revealed = useRef<Key | null | undefined>(undefined)
  const vertical = bar.orientation === 'vertical'
  const scrollable = bar.layout === 'scrollable'
  // Only a horizontal bar that scrolls fades its edges, as on web.
  const fades = scrollable && !vertical
  const { selectedKey } = state
  const { focusedKey } = state.selectionManager
  const selected = selectedKey === null ? undefined : measured.get(selectedKey)
  const placement = placementOf(bar, selected)
  // The tab a scrolling bar keeps in view: the focused one while the arrow
  // keys move the focus without selecting, and the selected one otherwise.
  const shownKey =
    keyboardActivation === 'manual' && focusedKey !== null
      ? focusedKey
      : selectedKey
  const shown = shownKey === null ? undefined : measured.get(shownKey)
  // Each tab's view, for the arrow keys to move the focus to.
  const nodes = useRef(new Map<Key, ComponentRef<typeof Pressable>>())
  const stop = tabStopOf(state)

  const register = useCallback(
    (key: Key) => (node: ComponentRef<typeof Pressable> | null) => {
      if (node === null) {
        nodes.current.delete(key)
      } else {
        nodes.current.set(key, node)
      }
    },
    [],
  )

  // A key pressed on a tab under React Native Web: the arrow keys, Home and
  // End move the focus, and select the tab too unless the bar is manual.
  const onTabKey = useCallback(
    (from: Key, key: string) => {
      const to = movedTo(state, from, keyOf(key, vertical, directionOf(locale)))
      if (to === undefined) {
        return false
      }
      if (keyboardActivation === 'automatic') {
        state.setSelectedKey(to)
      }
      state.selectionManager.setFocusedKey(to)
      nodes.current.get(to)?.focus()
      return true
    },
    [keyboardActivation, locale, state, vertical],
  )

  const measure = useCallback(
    (key: Key, part: keyof Measured, layout: LayoutRectangle) => {
      setMeasured((previous) => withMeasurement(previous, key, part, layout))
    },
    [],
  )

  // Keeps how far the bar has scrolled, for the next reveal to measure from
  // and for the fade.
  const { onContentSize, onScrolled, onViewport } = fade
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset } = event.nativeEvent
      scrolled.current = vertical ? contentOffset.y : contentOffset.x
      onScrolled(contentOffset.x)
    },
    [onScrolled, vertical],
  )
  const onContentSizeChange = useCallback(
    (width: number) => {
      onContentSize(width)
    },
    [onContentSize],
  )
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      const { height, width } = event.nativeEvent.layout
      setViewport(vertical ? height : width)
      onViewport(width)
    },
    [onViewport, vertical],
  )

  // Every tab's place, once each has reported one: how far the bar runs,
  // which a reveal stops at, is the far end of the last and the ring room
  // after it, which the content is padded with. React Native Web reports a
  // layout in whole points, so on the web that can fall short of the bar's
  // end by a fraction of one.
  const length = lengthOf(state.collection, measured, vertical)

  // Brings the shown tab into view in a bar that scrolls, as it becomes the
  // selected one or the focused one, once every tab has been laid out.
  useEffect(() => {
    const tab = shown?.tab

    if (
      !scrollable ||
      tab === undefined ||
      length === undefined ||
      viewport === 0 ||
      revealed.current === shownKey
    ) {
      return
    }

    const first = revealed.current === undefined
    revealed.current = shownKey

    const target = revealOffset(
      { scrolled: scrolled.current, viewport },
      vertical ? tab.y : tab.x,
      vertical ? tab.height : tab.width,
      {
        limit: Math.max(0, length + RING_REACH - viewport),
        margin: fades ? theme.spacing.xxl : 0,
      },
    )

    if (target !== undefined) {
      const animated = !first && !reduceMotion
      scroll.current?.scrollTo(
        vertical ? { animated, y: target } : { animated, x: target },
      )
    }
  }, [
    fades,
    length,
    reduceMotion,
    scrollable,
    shown,
    shownKey,
    theme.spacing.xxl,
    vertical,
    viewport,
  ])

  const tabs = (
    <>
      {[...state.collection].map((node) => (
        <ListTab
          bar={bar}
          ids={ids}
          isStop={node.key === stop}
          key={node.key}
          node={node}
          onKey={onTabKey}
          onMeasure={measure}
          register={register}
          state={state}
        />
      ))}
      {placement === undefined ? null : (
        <Indicator
          bar={bar}
          inset={scrollable ? RING_REACH : 0}
          placement={placement}
          selectedKey={selectedKey}
        />
      )}
    </>
  )

  return (
    <View
      {...GROUP}
      aria-label={ariaLabel}
      aria-labelledby={labelledBy}
      ref={ref}
      role="tablist"
      style={composeStyles<ViewStyle>(
        vertical ? styles.listVertical : styles.row,
        style,
      )}
      testID={testID}
    >
      <View
        style={
          vertical
            ? forced
              ? own.dividerVerticalForced
              : own.dividerVertical
            : forced
              ? own.dividerForced
              : own.divider
        }
        testID="tabs-divider"
      />
      {scrollable ? (
        <ScrollView
          {...(fades ? fadeProps : null)}
          contentContainerStyle={composeStyles<ViewStyle>(
            styles.ringRoom,
            vertical ? undefined : own.gap,
          )}
          horizontal={!vertical}
          onContentSizeChange={onContentSizeChange}
          onLayout={onLayout}
          onScroll={onScroll}
          ref={scroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          style={composeStyles<ViewStyle>(styles.scroll, styles.pulled)}
        >
          {tabs}
        </ScrollView>
      ) : (
        tabs
      )}
      {fades ? (
        <ScrollFade color={theme.colors.paper} edges={fade.edges} />
      ) : null}
    </View>
  )
}

/**
 * One tab of a `Tabs.List`, which draws it: the root builds its selection
 * from these, so one renders nothing on its own. Give every tab an `id`,
 * which is the key selection reports and its `Tabs.Panel` shares.
 */
function TabsTab(_props: TabsTabProps): null {
  return null
}

// The entry the root's collection holds for a tab, as React Stately's own
// `Item` gives one: keyed by the tab's `id`, and carrying the props the bar
// draws it from.
TabsTab.getCollectionNode = function* getCollectionNode(props: TabsTabProps) {
  yield {
    'aria-label': props['aria-label'],
    hasChildNodes: false,
    key: props.id,
    props,
    rendered: props.children,
    textValue:
      props.textValue ??
      (typeof props.children === 'string' ? props.children : ''),
    type: 'item',
  }
}

type TabState = {
  readonly disabled: boolean
  readonly engaged: boolean
  readonly selected: boolean
}

// The badge after the label: `true` for the small dot, a number for the
// large badge, and nothing for `false`.
function badgeFor(badge: boolean | number | undefined): ReactNode {
  if (badge === undefined || badge === false) {
    return null
  }
  return (
    <Badge count={badge === true ? undefined : badge} style={styles.badge} />
  )
}

// A tab's blur, which leaves React Stately's focused key empty, so a bar the
// focus has left keeps its selected tab in view and its stop on it.
function blurThen(
  state: TabListState<object>,
  then: TabsTabProps['onBlur'],
): TabsTabProps['onBlur'] {
  return (event) => {
    state.selectionManager.setFocusedKey(null)
    then?.(event)
  }
}

/**
 * The colour a tab draws its label and icon in: `ink` for the selected tab
 * and for one a pointer, a focus or a press engages, `ink-muted` at rest, and
 * ink at Kanso's 38% disabled opacity while disabled.
 */
function colorOf(
  { colors, stateLayerOpacity }: ResolvedTheme,
  { disabled, engaged, selected }: TabState,
): string {
  if (disabled) {
    return withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
  }
  return selected || engaged ? colors.ink : colors.inkMuted
}

// Built by a call rather than written inline at the prop, which is what
// react-perf's jsx-no-new-object-as-prop is after; the React Compiler
// memoises the result on its inputs.
function contextOf(
  bar: Bar,
  found: boolean,
  {
    ids,
    keyboardActivation,
  }: Pick<TabsContextValue, 'ids' | 'keyboardActivation'>,
  state: TabListState<object>,
): TabsContextValue {
  return { bar, found, ids, keyboardActivation, state }
}

// The tab's own corners, which its state layer and ripple clip to.
function cornersOf(radius: number) {
  return {
    borderBottomEndRadius: radius,
    borderBottomStartRadius: radius,
    borderTopEndRadius: radius,
    borderTopStartRadius: radius,
  }
}

// A tab's focus, which React Stately keeps as its focused key.
function focusThen(
  state: TabListState<object>,
  key: Key,
  then: TabsTabProps['onFocus'],
): TabsTabProps['onFocus'] {
  return (event) => {
    state.selectionManager.setFocusedKey(key)
    then?.(event)
  }
}

// A panel's `onLayout` inside a `Tabs.Panels`, which reports its height, and
// none outside one.
function heightOf(
  report: ((key: Key, height: number | undefined) => void) | null,
  key: Key,
) {
  if (report === null) {
    return undefined
  }
  return (event: LayoutChangeEvent) => {
    report(key, event.nativeEvent.layout.height)
  }
}

function iconStyleOf(
  color: ColorValue,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[ICON_SIZE] }
}

/**
 * The active indicator: one view, which moves to the selected tab's place
 * when the selection does, and is put there at once when the bar is only
 * laid out again.
 */
function Indicator({
  bar,
  inset,
  placement,
  selectedKey,
}: {
  readonly bar: Bar
  /** The ring room a scrolling bar pads its content with. */
  readonly inset: number
  readonly placement: Placement
  readonly selectedKey: Key | null
}) {
  const theme = useTheme()
  const { motion } = theme
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const offset = useSharedValue(placement.offset)
  const length = useSharedValue(placement.length)
  const placed = useRef(selectedKey)
  const vertical = bar.orientation === 'vertical'

  useEffect(() => {
    const moved = placed.current !== selectedKey
    placed.current = selectedKey

    if (!moved || reduceMotion) {
      offset.set(placement.offset)
      length.set(placement.length)
      return
    }

    const timing = {
      duration: motion.durationMedium1,
      easing: Easing.bezier(...motion.easingEmphasized),
      reduceMotion: motionMode,
    }
    offset.set(withTiming(placement.offset, timing))
    length.set(withTiming(placement.length, timing))
  }, [
    length,
    motion,
    motionMode,
    offset,
    placement.length,
    placement.offset,
    reduceMotion,
    selectedKey,
  ])

  const motionStyle = useAnimatedStyle(() => {
    'worklet'
    return vertical
      ? { height: length.get(), transform: [{ translateY: offset.get() }] }
      : { transform: [{ translateX: offset.get() }], width: length.get() }
  })

  return (
    <Animated.View
      style={composeStyles<AnimatedStyle<ViewStyle>>(
        indicatorStyleOf(own, vertical, forced),
        vertical ? undefined : leftEdgeOf(),
        ringInsetOf(vertical, inset),
        motionStyle,
      )}
      testID="tabs-indicator"
    />
  )
}

function indicatorStyleOf(
  own: ReturnType<typeof stylesOf>,
  vertical: boolean,
  forced: boolean,
) {
  if (vertical) {
    return forced ? own.indicatorVerticalForced : own.indicatorVertical
  }
  return forced ? own.indicatorForced : own.indicator
}

// Where a key moves the focus along the bar: to the next or the previous
// tab, or to the first or the last, or nowhere for any other key.
function keyOf(
  key: string,
  vertical: boolean,
  direction: 'ltr' | 'rtl',
): Move | undefined {
  const forward = direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
  const back = direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft'
  if (key === 'End') {
    return 'last'
  }
  if (key === 'Home') {
    return 'first'
  }
  if (key === (vertical ? 'ArrowDown' : forward)) {
    return 'next'
  }
  if (key === (vertical ? 'ArrowUp' : back)) {
    return 'previous'
  }
  return undefined
}

// A key pressed on a tab under React Native Web, which the bar takes, and
// then the page does nothing more with: an arrow would scroll it.
function keyThen(onKey: (from: Key, key: string) => boolean, from: Key) {
  return (event: {
    readonly nativeEvent: { readonly key: string }
    readonly preventDefault: () => void
  }) => {
    if (onKey(from, event.nativeEvent.key)) {
      event.preventDefault()
    }
  }
}

/**
 * The style that puts a horizontal indicator at the bar's left edge, which is
 * where a layout measures a tab's `x` from in either direction, so that the
 * indicator's translation is the tab's own `x`. React Native swaps `left` and
 * `right` under a right-to-left layout unless the app turns that off, so
 * there `right` is the one naming the left edge. React Native Web reports no
 * right-to-left layout here and keeps `left` where CSS has it.
 */
function leftEdgeOf() {
  return I18nManager.isRTL && I18nManager.getConstants().doLeftAndRightSwapInRTL
    ? styles.atRight
    : styles.atLeft
}

// How long the bar's tabs run along it, the far end of the last one, or
// nothing until every tab has been measured.
function lengthOf(
  collection: Iterable<Node<object>>,
  measured: ReadonlyMap<Key, Measured>,
  vertical: boolean,
): number | undefined {
  let length = 0
  for (const node of collection) {
    const tab = measured.get(node.key)?.tab
    if (tab === undefined) {
      return undefined
    }
    length = Math.max(length, vertical ? tab.y + tab.height : tab.x + tab.width)
  }
  return length
}

// The `Tabs.List` among the root's children, looked for through any element
// around it, a view or a fragment alike, though never inside another `Tabs`,
// whose bar is its own. A function child, which some components take, is
// skipped, as `Children.toArray` skips it.
function listOf(children: ReactNode): TabsListElement | undefined {
  for (const child of Children.toArray(children)) {
    if (isValidElement<TabsListProps>(child) && child.type === TabsList) {
      return child
    }
    if (
      isValidElement<{ children?: ReactNode }>(child) &&
      child.type !== Tabs
    ) {
      const nested = listOf(child.props.children)

      if (nested !== undefined) {
        return nested
      }
    }
  }
  return undefined
}

/**
 * One tab as the bar draws it, from its entry in the collection: a `tab`
 * that selects itself when pressed, and reports where it and its label lie
 * so the indicator can follow them.
 */
function ListTab({
  bar,
  ids,
  isStop,
  node,
  onKey,
  onMeasure,
  register,
  state,
}: {
  readonly bar: Bar
  readonly ids: string
  /** Whether the tab is the bar's one Tab stop under React Native Web. */
  readonly isStop: boolean
  readonly node: Node<object>
  /** A key pressed on the tab, and whether the bar took it. */
  readonly onKey: (from: Key, key: string) => boolean
  readonly onMeasure: (
    key: Key,
    part: keyof Measured,
    layout: LayoutRectangle,
  ) => void
  readonly register: (
    key: Key,
  ) => (node: ComponentRef<typeof Pressable> | null) => void
  readonly state: TabListState<object>
}) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const role = useTypeRole('tLabelStrong')
  // A node carries the props its tab was written with, which
  // `getCollectionNode` puts there and React Stately types as `any`.
  // oxlint-disable-next-line typescript/no-unsafe-assignment -- see above
  const {
    'aria-label': ariaLabel,
    badge,
    children,
    href,
    icon,
    id: _id,
    isDisabled: _isDisabled,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onLayout,
    onPress,
    onPressIn,
    onPressOut,
    ref,
    style,
    textValue: _textValue,
    ...props
  }: TabsTabProps = node.props
  const { key } = node
  // The selection manager reads a tab's own `isDisabled` off its node, beside
  // the bar's `disabledKeys`, so it answers for both.
  const disabled = state.isDisabled || state.selectionManager.isDisabled(key)
  const selected = state.selectedKey === key
  // The role's family at the weight drawn: on iOS and Android a family names
  // one face, which a `fontWeight` beside it does not change, so a resting
  // label names the face at 500 and a selected one the face at 600, rather
  // than both the role's 600.
  const face = familyStyle(
    useFontFamily(
      theme.typography.tLabelStrongFont,
      weightOf(selected, theme.typography),
    ),
  )
  // The layer is the label's colour: `ink`, which an engaged tab's label
  // goes to, and a selected one's already is.
  const feedback = usePressFeedback({
    color: theme.colors.ink,
    corners: cornersOf(theme.radii.kansoSm),
    disabled,
    kanso: true,
    onBlur: blurThen(state, onBlur),
    onFocus: focusThen(state, key, onFocus),
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })
  const press = useLinkPress(href, onPress)
  const vertical = bar.orientation === 'vertical'
  const hasIcon = icon !== undefined && icon !== null
  const color = colorOf(theme, {
    disabled,
    engaged:
      feedback.hovered || feedback.pressed || feedback.ring !== undefined,
    selected,
  })
  const after = badgeFor(badge)
  const { fontScale } = useWindowDimensions()
  const wraps = fontScale > 1 && bar.layout === 'fixed'
  // Enlarged, a fixed tab's label breaks between its words alone, as a
  // destination's does: Android's hyphenation broke words that fit whole on
  // a line of their own. It takes a line a word at most, and shrinks where a
  // word is wider than the tab. A label that is not a string wraps as it
  // needs.
  const words = wraps ? wordsIn(children) : undefined
  const text = (
    <NativeText
      adjustsFontSizeToFit={words === undefined ? undefined : true}
      android_hyphenationFrequency={wraps ? 'none' : undefined}
      numberOfLines={
        wraps ? words : bar.layout === 'fixed' && !vertical ? 2 : undefined
      }
      style={composeStyles<TextStyle>(
        role,
        styles.text,
        vertical ? styles.textVertical : undefined,
        textStyleOf(color, selected, theme.typography),
        face,
      )}
    >
      {children}
    </NativeText>
  )

  return (
    <Pressable
      aria-label={ariaLabel ?? nameOf(children)}
      aria-selected={selected}
      id={tabIdOf(ids, key)}
      ref={refsOf(register(key), ref)}
      role="tab"
      {...props}
      {...(Platform.OS === 'web'
        ? { onKeyDown: keyThen(onKey, key), tabIndex: isStop ? 0 : -1 }
        : undefined)}
      {...feedback.handlers}
      disabled={disabled}
      onLayout={measureThen(onMeasure, key, 'tab', onLayout)}
      onPress={selectThen(state, key, press)}
      style={composeStyles<ViewStyle>(
        own.tab,
        vertical ? styles.tabVertical : tabWidthOf(bar.layout),
        !vertical && bar.layout === 'scrollable' && Platform.OS !== 'web'
          ? styles.tabTarget
          : undefined,
        feedback.ring,
        style,
      )}
    >
      {feedback.layer}
      <View
        onLayout={measureThen(onMeasure, key, 'label')}
        style={composeStyles<ViewStyle>(
          styles.label,
          hasIcon ? own.labelInline : undefined,
          after !== null && !vertical && bar.layout === 'fixed'
            ? own.labelBadged
            : undefined,
        )}
      >
        {after === null ? (
          text
        ) : (
          <View style={composeStyles<ViewStyle>(styles.line, own.lineBadged)}>
            {text}
            {after}
          </View>
        )}
        {hasIcon ? (
          <View style={own.icon}>
            <IconStyleContext value={iconStyleOf(color, theme.sizing)}>
              {icon}
            </IconStyleContext>
          </View>
        ) : null}
      </View>
    </Pressable>
  )
}

// A tab's or a label's `onLayout`, which reports its place to the bar, then
// calls the call site's own.
function measureThen(
  onMeasure: (key: Key, part: keyof Measured, layout: LayoutRectangle) => void,
  key: Key,
  part: keyof Measured,
  onLayout?: ((event: LayoutChangeEvent) => void) | null,
) {
  return (event: LayoutChangeEvent) => {
    onMeasure(key, part, event.nativeEvent.layout)
    onLayout?.(event)
  }
}

// The tab a move lands on from `from`, past any disabled one and round from
// either end, or nothing when no tab takes the focus.
function movedTo(
  state: TabListState<object>,
  from: Key,
  move: Move | undefined,
): Key | undefined {
  const keys = [...state.collection]
    .map((node) => node.key)
    .filter((key) => !state.selectionManager.isDisabled(key))
  if (move === undefined || keys.length === 0 || state.isDisabled) {
    return undefined
  }
  if (move === 'first') {
    return keys[0]
  }
  if (move === 'last') {
    return keys.at(-1)
  }
  const at = keys.indexOf(from)
  const step = move === 'next' ? 1 : -1
  const index = at === -1 ? 0 : (at + step + keys.length) % keys.length
  return keys[index]
}

// A label that is a string names its tab; anything else leaves the name to
// `aria-label`.
function nameOf(children: ReactNode): string | undefined {
  return typeof children === 'string' ? children : undefined
}

/**
 * Where the indicator lies along the bar, from the selected tab's measured
 * place: under its label, as long as the label, on a horizontal bar, and
 * along the tab's height down a vertical one, as kanso-ui's does. Nothing
 * until what it follows has been measured.
 */
function placementOf(
  { orientation }: Bar,
  measured: Measured | undefined,
): Placement | undefined {
  const tab = measured?.tab

  if (tab === undefined) {
    return undefined
  }

  if (orientation === 'vertical') {
    return { length: tab.height, offset: tab.y }
  }

  const label = measured?.label

  if (label === undefined) {
    return undefined
  }

  return { length: label.width, offset: tab.x + label.x }
}

// How far to scroll a bar so a tab lies whole inside it and `margin` clear of
// either edge, or nothing when it already does: to its start when it is cut
// off there, and to its end when it is cut off at the end. Never past either
// end of the bar, `limit` being the far one: an edge the bar has reached has
// nothing past it, so no fade to keep clear of.
function revealOffset(
  {
    scrolled,
    viewport,
  }: { readonly scrolled: number; readonly viewport: number },
  start: number,
  size: number,
  { limit, margin }: { readonly limit: number; readonly margin: number },
): number | undefined {
  const target =
    start - margin < scrolled
      ? Math.max(0, start - margin)
      : start + size + margin > scrolled + viewport
        ? Math.min(limit, start + size + margin - viewport)
        : scrolled
  return target === scrolled ? undefined : target
}

// Where the indicator lies across the bar: on the tabs' foot, or their end
// down a vertical bar, which in a bar that scrolls is the ring room in from
// the edge of the content it is drawn in.
function ringInsetOf(vertical: boolean, inset: number): ViewStyle {
  return vertical ? { end: inset } : { bottom: inset }
}

// A press's selection of its tab, then the call site's own handler and the
// tab's `href`.
function selectThen(
  state: TabListState<object>,
  key: Key,
  press: (event: GestureResponderEvent) => void,
) {
  return (event: GestureResponderEvent) => {
    state.setSelectedKey(key)
    press(event)
  }
}

// The id a tab carries for its panel to be named by. Whitespace is taken out
// of the key, as React Aria does, since a name list is split on it.
function tabIdOf(ids: string, key: Key) {
  return `${ids}-tab-${String(key).replaceAll(/\s+/gu, '')}`
}

/**
 * The content of one tab, drawn while its tab is selected. Its `id` is the
 * tab's.
 *
 * `style`, `ref` and `testID` land on the panel's own view.
 */
function TabsPanel({ children, id, ref, style, testID }: TabsPanelProps) {
  const { bar, ids, state } = useTabs('Tabs.Panel')
  const report = use(PanelHeightContext)
  const key = id ?? state.selectedKey
  const shown = key !== null && key === state.selectedKey

  // A panel's height is forgotten once it is no longer drawn, so the box
  // waits for the next one's own rather than moving to a height measured
  // the last time it was shown.
  useEffect(() => {
    if (report === null || !shown) {
      return undefined
    }
    return () => {
      report(key, undefined)
    }
  }, [key, report, shown])

  if (!shown) {
    return null
  }

  return (
    <View
      aria-labelledby={tabIdOf(ids, key)}
      onLayout={heightOf(report, key)}
      ref={ref}
      role="tabpanel"
      style={composeStyles<ViewStyle>(
        bar.orientation === 'vertical' ? styles.besideBar : undefined,
        style,
      )}
      testID={testID}
    >
      {children}
    </View>
  )
}

/**
 * An optional box around the panels, which moves its height as one panel
 * gives way to the next, over medium1 on the emphasized curve and at once
 * under reduced motion. Without it the panels still work; the box around
 * them simply jumps from one height to the other.
 *
 * `style`, `ref` and `testID` land on the box.
 */
function TabsPanels({ children, ref, style, testID }: TabsPanelsProps) {
  const { bar, state } = useTabs('Tabs.Panels')
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const [heights, setHeights] = useState(NO_HEIGHTS)
  const height = useSharedValue(-1)
  // The key the box last took its height from, and undefined until it has
  // taken one, which is what keeps the first height from moving.
  const placed = useRef<Key | null | undefined>(undefined)
  const { selectedKey } = state
  const target = selectedKey === null ? undefined : heights.get(selectedKey)

  const report = useCallback((key: Key, next: number | undefined) => {
    setHeights((previous) => withHeight(previous, key, next))
  }, [])

  useEffect(() => {
    if (target === undefined) {
      return
    }

    const moved = placed.current !== undefined && placed.current !== selectedKey
    placed.current = selectedKey

    height.set(
      moved && !reduceMotion
        ? withTiming(target, {
            duration: motion.durationMedium1,
            easing: Easing.bezier(...motion.easingEmphasized),
            reduceMotion: motionMode,
          })
        : target,
    )
  }, [height, motion, motionMode, reduceMotion, selectedKey, target])

  // Before a panel has reported its height the box takes its content's own.
  const box = useAnimatedStyle(() => {
    'worklet'
    const measuredHeight = height.get()

    return measuredHeight < 0 ? {} : { height: measuredHeight }
  })

  return (
    <PanelHeightContext value={report}>
      <Animated.View
        ref={ref}
        style={composeStyles<AnimatedStyle<ViewStyle>>(
          styles.clip,
          bar.orientation === 'vertical' ? styles.besideBar : undefined,
          box,
          style,
        )}
        testID={testID}
      >
        <View>{children}</View>
      </Animated.View>
    </PanelHeightContext>
  )
}

// The bar's one Tab stop: the focused tab while one is, or else the selected
// one, or else the first a press can reach.
function tabStopOf(state: TabListState<object>): Key | undefined {
  const { focusedKey } = state.selectionManager
  const reachable = (key: Key | null): key is Key =>
    key !== null &&
    state.collection.getItem(key) !== null &&
    !state.selectionManager.isDisabled(key)
  if (reachable(focusedKey)) {
    return focusedKey
  }
  if (reachable(state.selectedKey)) {
    return state.selectedKey
  }
  return [...state.collection]
    .map((node) => node.key)
    .find((key) => reachable(key))
}

function tabWidthOf(layout: TabsLayout) {
  return layout === 'scrollable' ? styles.tabScrollable : styles.tabShared
}

// The label's colour and weight: 600 when selected, 500 otherwise.
function textStyleOf(
  color: string,
  selected: boolean,
  typography: ResolvedTheme['typography'],
): TextStyle {
  return { color, fontWeight: weightOf(selected, typography) }
}

function useTabs(part: string, list = false): TabsContextValue {
  const value = use(TabsContext)
  if (value === null) {
    throw new Error(`${part} is drawn inside Tabs.`)
  }
  if (list && !value.found) {
    throw new Error(
      'Tabs.List is written among the children of Tabs, inside any view or fragment, rather than in a component of its own.',
    )
  }
  return value
}

// A label's weight: 600 when selected, 500 otherwise.
function weightOf(selected: boolean, typography: ResolvedTheme['typography']) {
  return nativeWeight(
    selected ? typography.weightSemibold : typography.weightMedium,
  )
}

function withHeight(
  previous: ReadonlyMap<Key, number>,
  key: Key,
  height: number | undefined,
): ReadonlyMap<Key, number> {
  if (previous.get(key) === height) {
    return previous
  }
  const next = new Map(previous)
  if (height === undefined) {
    next.delete(key)
  } else {
    next.set(key, height)
  }
  return next
}

function withMeasurement(
  previous: ReadonlyMap<Key, Measured>,
  key: Key,
  part: keyof Measured,
  layout: LayoutRectangle,
): ReadonlyMap<Key, Measured> {
  const known = previous.get(key)?.[part]
  if (
    known !== undefined &&
    known.x === layout.x &&
    known.y === layout.y &&
    known.width === layout.width &&
    known.height === layout.height
  ) {
    return previous
  }
  const next = new Map(previous)
  next.set(key, { ...previous.get(key), [part]: layout })
  return next
}

Tabs.List = TabsList
Tabs.Panel = TabsPanel
Tabs.Panels = TabsPanels
Tabs.Tab = TabsTab

export { Tabs, TabsList, TabsPanel, TabsPanels, TabsTab }
export type {
  TabsLayout,
  TabsListProps,
  TabsPanelProps,
  TabsPanelsProps,
  TabsProps,
  TabsTabProps,
  TabsVariant,
}
