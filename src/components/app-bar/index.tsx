import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  HostInstance,
  LayoutChangeEvent,
  Text as NativeText,
  TextLayoutEvent,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'
import type { Edge } from 'react-native-safe-area-context'

import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import {
  Platform,
  Text as RNText,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native'
import Animated, {
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import type { ButtonLabels } from '../../button/slots'
import type { IconStyle, KansoIconStep } from '../../glyphs/icon-style'
import type { AppBarCollapse } from '../../hooks/useAppBarCollapse'
import type { ResolvedTheme } from '../../theme/scope'
import type { TypeRole } from '../../typography/roles'
import type { Travel } from './travel'

import { ButtonLabelsContext } from '../../button/slots'
import { warnDeprecated, warnIgnored } from '../../deprecation'
import { domElementOf } from '../../dom-element'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { AT_REST } from '../../hooks/useAppBarCollapse'
import { COLLAPSED_BLOCK_SIZE } from '../../hooks/useAppBarScroll'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { spokenTextOf, textOf, wordsOf } from '../../plain-text'
import { TARGET_SIZE } from '../../press'
import { hasContent } from '../../row'
import { SafeArea } from '../../safe-area'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'
import { useFit, useRoom } from './fit'
import { isTightFor, Reach, useLabels, useLabelWidths } from './labels'
import { partOf, placeAt, SOFT, titleAt } from './travel'
import { isSheer, SoftEdge, useTravel } from './travelling'

// Kanso's app bar, from its AppBar page and the `k-topbar` and `k-pagehead`
// classes, keeping Material Design's flexible bars' collapse, as kanso-ui's
// does.
//
// The bar is Kanso's phone top bar: a 56dp row on `paper` with no divider,
// the leading slot (the signed-in person's avatar, or Back on a page below a
// destination) at the start and the actions at the end, every slot in `ink`.
// `size` adds Kanso's page head under it. `sm` is the top bar alone; `md` and
// `lg` run a second row across the whole measure holding the date line
// (`kicker`) in `t-label` and `ink-muted`, the headline in `t-headline` (`md`)
// or `t-display` (`lg`), and a subtitle in `t-body-small` and `ink-muted`,
// 8dp under the top bar and 24dp above the bar's foot, 2dp apart. The heights
// are minimums rather than fixed, so a headline that wraps, or a larger text
// size the device asks for, makes the bar taller rather than being cut off.
//
// `collapsed` moves the page head's headline and subtitle up beside the
// slots, the headline in `t-section`, and the bar shrinks to the top bar. The
// kicker goes. The slots never move.
//
// Kanso's bars take no fill on scroll: `scrolled` draws a `divider` hairline
// along the bar's foot instead, and under forced colours on the web, where a
// fill is painted over, an edge in `ink`, which the mode recolours.
//
// The bar paints its `paper` from the screen's top edge, under the status
// bar, and keeps its contents inside the safe area: a `SafeAreaView` pads it
// by the status bar, the notch and a rounded corner wherever the bar meets
// them, and by nothing where it does not, so a bar drawn below another view
// takes no inset of its own.
//
// `collapse`, from `useAppBarCollapse`, ties the two states together instead:
// the page head leaves with the scroll, pixel for pixel, on the UI thread.
// The bar then keeps its expanded height, pulled back out of the column by a
// negative margin as tall as the head, so the scroll view after it never
// changes size and the head is drawn over its top. What moves is drawn by
// transforms and opacities alone:
//
// - The `paper` and the hairline on its foot slide up behind the row.
// - The head's words slide up with them, under the row, which paints its own
//   `paper` over them. The kicker fades as it goes under and is then taken
//   out, so its controls are nobody's to reach.
// - The headline is drawn twice, in the head and in the row, and travels from
//   the one to the other as one title that shrinks on its way: travel.ts. The
//   row's takes its place where the two are the same words in the same place.
//   Its subtitle goes under the row with the page, and the row's comes in
//   where that happens.
// - Where it does not travel the two fade across, each in its own place, only
//   while the first line leaves under the row, their opacities adding to one,
//   so a bar resting anywhere else shows one headline at full strength.
//   Compose fades both over the whole collapse, which leaves a stretch where
//   neither can be read. That is a bar with a `collapsedHeadline`, whose ends
//   are other words, or a centred one, whose ends share no edge; a reader who
//   asked for less motion; the web, which says nothing of where its lines are
//   drawn and moves them from the main thread; and any bar whose two ends have
//   not been measured, or that travel.ts finds no way between.
// - What the head's words leave under is drawn twice as well: over all of them
//   in the row, for the fade, and among them, over the kicker and the subtitle
//   and under the headline, for the travel. So the headline is over the row's
//   `paper` and under its slots, and stays in the box a screen reader's finger
//   finds it in. The bar goes from one to the other on the UI thread, at either
//   end alone, where both draw the same.
// - A button in `trailing` may give up its label as that fade begins, for the
//   room the row's headline needs: `collapsesLabel` in Button, and labels.tsx.
// - The row has room for one line beside the slots, so `collapsedHeadline`
//   can say something shorter there. Compose's two-row bar takes its title per
//   state for the same reason, and iOS keeps a `largeTitle` beside its
//   `title`. The heading keeps the full headline's name. Those words are
//   set smaller where the room is too narrow for them, down to the library's
//   smallest type, and where they do not fit even then the row shows
//   `collapsedHeadlineFallback`, or the headline: src/components/app-bar/fit.ts.
// - The row's headline and subtitle grow no further than `ROW_TEXT_SCALE`
//   with the device's text size; the head, a scroll away, has them at the full size.
// - A screen reader finds one of the two, the head's until they have changed
//   over, or the middle of the fade, and the row's after, which is a render of the bar, as the kicker's
//   going is. On the web the other of the two is `inert`, so the keyboard
//   does not reach a link it holds either; on native a link in a headline is
//   a span of it, which takes no focus of its own.
//
// **The bar's box stays over the content it has uncovered, and takes nothing
// there.** The box holds the head because Android finds what a finger passes
// over, for a screen reader, only inside the boxes of what holds it. It and
// every view down to the words leave a touch beside them to what is beneath.
// The safe area's provider cannot, since Android gives it no `pointerEvents`,
// so it is around the row alone, and the head pads itself by the side insets
// the provider reports. A drag that begins on the headline scrolls the screen.
//
// Four things differ from web's, each because of the platform.
//
// - **One variant.** kanso-ui's `variant="web"` is Kanso's 64px web app bar,
//   with the product at the start and a `search` slot in the middle, which
//   Kanso draws on windows 840px and wider. A phone has no such bar, so
//   `variant` takes `phone` alone. `web` and `search` are accepted, so a call
//   site shared with web compiles, and are ignored, with a development
//   warning, rather than drawing a bar Kanso never puts on a phone.
// - **No heading level.** Native screen readers have no levels to move
//   between, so the headline is a header and `headingLevel` is gone. It is
//   the screen's title, never the product's name: the slots are never a
//   heading, whatever they hold.
// - **`pinned` means outside the scroll view.** Native has no sticky
//   position, so a pinned bar is one the screen draws above its scroll view
//   rather than inside it, and the content scrolls beneath its lower edge.
// - **`collapsed` does not animate.** React Native has no transition for a
//   type role, and easing the height alone would leave the text jumping
//   inside a moving bar, so a bar told it is collapsed changes at once.
//   `collapse` is the one that moves.
//
// `align="center"` is deprecated: Kanso's bars start their text at the
// start. It keeps working, and says so once in development.

// The geometry Material Design lays a bar's icon buttons out on: a 48dp
// target per button, edge to edge, with a 24dp icon, Kanso's large icon step,
// centred in each, and the outermost target 4dp in from the bar's edge, so a
// glyph lands at the page's 16dp margin. IconButton draws a 40dp box with its
// 48dp target spilling out through `hitSlop`, so a slot pads half the
// difference either side and puts the whole of it between two buttons, which
// lays the targets edge to edge as the spec does.
const ICON_SIZE = 'kansoIconLg' satisfies KansoIconStep

// The bar's minimum heights before a kicker: the 56dp top bar, then the page
// head's 8dp, its headline's line (40 in `t-headline`, 52 in `t-display`) and
// 24dp, and a subtitle's 2dp and 20dp line, as kanso-ui's. A kicker adds its
// line and 2dp.
const HEIGHTS = {
  lg: { plain: 140, withSubtitle: 162 },
  md: { plain: 128, withSubtitle: 150 },
  sm: { plain: COLLAPSED_BLOCK_SIZE, withSubtitle: COLLAPSED_BLOCK_SIZE },
} as const

// The headline's Kanso role per size: `t-section` in the top bar, which is
// `sm` and a collapsed bar, and the page head's `t-headline` or `t-display`.
const HEADLINE_ROLES: Readonly<Record<AppBarSize, TypeRole>> = {
  lg: 'tDisplay',
  md: 'tHeadline',
  sm: 'tSection',
}

// Kanso's `k-pagehead__date` tracks the date line 0.2dp, where `t-label`
// itself is untracked, and the type scale has no token for the figure, so it
// is written here, as kanso-ui writes it.
const KICKER_TRACKING = 0.2

// How far the OS text size grows the text in the row of a bar with a page
// head. The row holds one line beside the slots, about 200dp of it in a 360dp
// window with Back and two actions, and a figure is one word, which a second
// line would break in the middle. In `t-section` `$1,245.32` is about 99dp
// wide, `R$ 1.245,32` 121dp and `US$ 1,245.32` 137dp, so the widest of them
// stays whole at 1.4, in 192dp. The subtitle has the same limit, so it never
// outgrows the headline.
// Flutter holds a Material bar's title to 1.34 and an iOS bar's to 1.235;
// Compose lets it grow, and cuts it.
const ROW_TEXT_SCALE = 1.4

// How much of the headline's first line has gone under the row as the row's
// headline starts to fade in, and as it is whole, which is kanso-ui's too. A
// line's letters start about a quarter of the way down it, so the fade begins
// as they begin to be cut.
const HANDOVER = { from: 0.25, to: 0.65 }

// The last of the collapse, in dp, over which the hairline fades in.
const RULE_FADE = 8

// The bar's sides as well as its top, so a landscape notch is cleared too.
// The bottom is the content's.
const EDGES: readonly Edge[] = ['left', 'right', 'top']

const styles = StyleSheet.create({
  // What slides behind a collapsing bar's words: its `paper`, as tall as the
  // bar expanded.
  backdrop: {
    bottom: 0,
    end: 0,
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // What is under a button's label while the headline stands in the title's
  // place, as wide as the slot. A soft edge comes before it over words that go
  // under, by the gap the row leaves beside a slot.
  backing: {
    bottom: 0,
    end: 0,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  center: {
    textAlign: 'center',
  },
  // The bar's box as it is expanded, which cuts off the `paper` that slides
  // past its top.
  clip: {
    bottom: 0,
    end: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // A collapsing bar's own box, drawn over the scroll view.
  collapsing: {
    pointerEvents: 'box-none',
    zIndex: 1,
  },
  // Its row, which grows with a larger text size.
  collapsingRow: {
    minHeight: COLLAPSED_BLOCK_SIZE,
    pointerEvents: 'box-none',
  },
  // A bar with a page head: the strip, then the text under it.
  column: {
    width: '100%',
  },
  // The `paper` the head's words slide under.
  cover: {
    bottom: 0,
    end: 0,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // The same among the head's words, over all of them but the headline.
  coverWithin: {
    pointerEvents: 'none',
    position: 'absolute',
    zIndex: 1,
  },
  // A headline cut to its first line, while it stands in for the title.
  cut: {
    overflow: 'hidden',
  },
  // Between the strip's slots, holding them at either end.
  gap: {
    flexGrow: 1,
    pointerEvents: 'none',
  },
  // The kicker's line, as wide as its words rather than the bar, so a link
  // in it takes a press on its words alone.
  kicker: {
    alignItems: 'flex-start',
  },
  kickerCenter: {
    alignItems: 'center',
  },
  // A kicker of controls: a row of views, as wide as the bar, that wraps.
  kickerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  kickerRowCenter: {
    justifyContent: 'center',
  },
  // A copy of the short headline to be measured, in a box of no size that
  // cuts it off, and a room in it that no words fill, so they are as wide as
  // they are at their own size.
  measure: {
    height: 0,
    opacity: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
    // Out of a selection too, which would copy it after the words shown.
    userSelect: 'none',
    width: 0,
  },
  measureRoom: {
    alignItems: 'flex-start',
    width: 10_000,
  },
  // The row's safe area, drawn over the head's words, which slide under it.
  over: {
    pointerEvents: 'box-none',
    zIndex: 1,
  },
  // Drawn over what follows it, so whatever strays past the scroll view's
  // top edge, an overscroll or a shadow, passes beneath the bar.
  pinned: {
    zIndex: 1,
  },
  // The start of the row, which says which way the bar is laid out.
  probe: {
    width: 1,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    width: '100%',
  },
  // The hairline along the bar's foot, laid over the bar rather than in its
  // flow, so it takes no height from it.
  rule: {
    bottom: 0,
    end: 0,
    height: 1,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
  },
  // The row, centred once it reaches `contentMaxInlineSize`.
  safeArea: {
    alignItems: 'center',
  },
  // What the bar's words sit in leaves a touch beside them to what is
  // beneath. The animated views say so by the prop, since React Native Web
  // reads `box-none` only off a style it has registered, and Reanimated hands
  // it a flattened one.
  shown: {
    pointerEvents: 'box-none',
  },
  // The headline on its way, over what the other words leave under. It is moved
  // from its corner, so its own size has no part in where it goes.
  travelling: {
    transformOrigin: 'top left',
    zIndex: 2,
  },
  // Drawn over words, and in no way of a press on them.
  untouched: {
    pointerEvents: 'none',
  },
})

// The safe area of a collapsing bar, which leaves the presses beside its
// words to the scroll view.
const COLLAPSING_AREA = [styles.safeArea, styles.shown]

// Words out of a screen reader's reach. On the web they are `inert` instead,
// which takes them from the keyboard as well, and which a browser does not
// refuse over a control that holds the focus.
const HIDDEN = Platform.OS === 'web' ? null : ({ 'aria-hidden': true } as const)

// The copy to be measured, which nobody reads on any platform.
const UNREAD = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

// Text a screen reader reads and nobody sees, on the web alone: a dp square at
// the start of its line, clipped away. React Native's types name no
// `clipPath`, which React Native Web hands to the DOM as it is.
const UNSEEN = {
  clipPath: 'inset(50%)',
  height: 1,
  left: 0,
  overflow: 'hidden',
  position: 'absolute',
  top: 0,
  // Out of a selection too, which would copy it after the words shown.
  userSelect: 'none',
  width: 1,
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
} as TextStyle

const NO_SIDES: Sides = { left: 0, right: 0 }

// A headline that stays where it is laid out.
const STILL: Travel = {
  dock: Number.MAX_VALUE,
  early: 1,
  isUnderLabels: false,
  later: 0,
  lift: 0,
  origin: { x: 0, y: 0 },
  patch: undefined,
  scale: { x: 1, y: 1 },
  shift: 0,
  small: undefined,
  subtitle: undefined,
  swap: { from: 0, to: 0 },
}

// What has left the head: nothing, the kicker, or the headline too, which the
// row has then taken over.
const WHOLE = 0
const KICKER_GONE = 1
const HANDED = 2

// The buttons that give up their label: there are none, there are some, or the
// row has no room for the labels at any offset. Told by twos, with one more once
// the bar has collapsed far enough for the labels to go.
const UNLABELLED = 0
const LABELLED = 2
const TIGHT = 4

const stylesOf = themedStyles(({ colors, sizing, spacing }) =>
  StyleSheet.create({
    // Kanso's date line: `t-label` at its medium weight, in `ink-muted`.
    kicker: {
      color: colors.inkMuted,
      letterSpacing: KICKER_TRACKING,
    },
    kickerRow: {
      gap: spacing.kansoXs,
    },
    line: {
      color: colors.ink,
    },
    // The headline and the subtitle, 2dp apart, fading as one.
    lines: {
      gap: spacing.kanso2xs,
    },
    paper: {
      backgroundColor: colors.paper,
    },
    row: {
      gap: spacing.kansoXs,
    },
    rule: {
      backgroundColor: colors.divider,
    },
    // Under forced colours on the web the hairline's fill is painted over, so
    // it is drawn as an edge the mode recolours instead.
    ruleForced: {
      borderTopColor: colors.ink,
      borderTopWidth: 1,
    },
    // Slots hold their own size rather than being squeezed by a long
    // headline, and space their icon buttons by the spec's targets.
    slot: {
      alignItems: 'center',
      flexDirection: 'row',
      flexShrink: 0,
      gap: TARGET_SIZE - sizing.kansoControlMd,
      paddingHorizontal: (TARGET_SIZE - sizing.kansoControlMd) / 2,
      pointerEvents: 'box-none',
    },
    // The top row of a bar with a page head: the 56dp top bar, holding the
    // slots alone. It is drawn over the text under it, so a link in a
    // kicker, whose press reaches 16dp above its line, or a control in a
    // kicker laid out as a row, whose target reaches past its glyph, leaves
    // the icon buttons' targets to them where the two meet. The strip and
    // its slots take no press of their own, so the rest of that reach is the
    // kicker's.
    strip: {
      height: COLLAPSED_BLOCK_SIZE,
      pointerEvents: 'box-none',
      zIndex: 1,
    },
    subtitle: {
      color: colors.inkMuted,
    },
    // The text takes the room the slots leave, and wraps inside it. A
    // headline in `t-section` and a subtitle come to 50dp, so they fit the
    // 56dp top bar whole.
    text: {
      flexGrow: 1,
      flexShrink: 1,
      gap: spacing.kanso2xs,
      justifyContent: 'center',
      minWidth: 0,
    },
    // Kanso's page head: at the bar's foot, 8dp under the top bar and 24dp
    // above the bar's own foot, across the whole measure.
    textBelow: {
      flexGrow: 1,
      gap: spacing.kanso2xs,
      justifyContent: 'flex-end',
      paddingBottom: spacing.kanso2xl,
      paddingTop: spacing.kansoSm,
    },
  }),
)

type AppBarProps = Omit<ViewProps, 'children'> & {
  /**
   * Where the text sits. `center` is deprecated, since Kanso's bars start
   * their text at the start, and keeps working, saying so once in
   * development.
   * @deprecated Leave it out: Kanso's bars start their text at the start.
   * @default 'start'
   */
  readonly align?: 'center' | 'start'
  /**
   * Ties the page head to the scroll of the screen under the bar, which
   * shrinks and grows it pixel for pixel. `useAppBarCollapse` makes it, with
   * `pinned`, as the `bar` to spread here. The bar then draws `collapsed` and
   * `scrolled` from the scroll itself, and ignores both.
   *
   * Collapsed, the headline and the subtitle are a line each, cut with an
   * ellipsis; a screen reader still reads the whole headline.
   * `collapsedHeadline` says something shorter there, and is never cut.
   *
   * Collapsed, the two grow with the device's text size up to 1.4 times.
   * Nothing is lost at 200%, since the page head, at the top of the page, has
   * both at the full size. The limit is the library's own, from the
   * width of figures in `t-section`: `$1,245.32`, `R$ 1.245,32` and
   * `US$ 1,245.32` stay whole beside Back and two actions in a 360dp window. Flutter limits its bars'
   * titles too, to 1.34 times in `material/app_bar.dart` and
   * 1.235 in `cupertino/nav_bar.dart`.
   */
  readonly collapse?: AppBarCollapse
  /**
   * Collapses a bar's page head into its top bar, for a `pinned` bar over
   * content that has been scrolled: the headline and the subtitle move up
   * beside the slots, the headline in `t-section`, and the bar shrinks to
   * 56dp. Without it a pinned `lg` keeps 162dp of the screen for as long as
   * the screen is open.
   *
   * Controlled, as `scrolled` is: only the app knows which view scrolls and
   * how far into it the bar should have collapsed. `useAppBarScroll` derives
   * both from that view's scroll. The bar changes at once; `collapse` is the
   * one that follows the scroll. Ignored on `sm`, which is already the height
   * this collapses to. The kicker goes with the page head.
   * @default false
   */
  readonly collapsed?: boolean
  /**
   * What a bar that follows the scroll shows in place of `headline` once it
   * has collapsed, for a headline that one line beside the slots would cut:
   * the figure alone out of a sentence that holds one, or a shorter title. A
   * screen reader reads the full `headline` at every offset, so this may leave
   * out anything but must not say anything `headline` does not. Give it words
   * alone, never a `Link`: on native a screen reader reads a lone one by the
   * link's own words, and on the web, where these words are hidden from it,
   * one would still take the keyboard's focus.
   *
   * It is never cut. Where the room between the slots is too narrow it is set
   * smaller, and the subtitle in the same proportion, down to `label-small`,
   * the library's smallest type, which grows with the device's text size as
   * the line does. Where it does not fit even then the bar shows
   * `collapsedHeadlineFallback`, or `headline`, and it comes back once there
   * is room. To know, the bar renders it twice, once to be measured, out of
   * sight and of a screen reader's reach, so an element here has its effects
   * and refs twice.
   *
   * Only for a bar with `collapse` and a page head, and a `headline`. Without
   * it the collapsed bar shows `headline`.
   */
  readonly collapsedHeadline?: ReactNode
  /**
   * What stands in place of a `collapsedHeadline` that does not fit even at
   * the smallest size, cut with an ellipsis where it is too long itself.
   * Without it that is `headline`, whose end the line cuts: give this where
   * the cut could fall inside a figure and leave another figure, as the words
   * before it alone. A screen reader still reads the full `headline`.
   */
  readonly collapsedHeadlineFallback?: ReactNode
  /**
   * Where the bar's content starts on each edge, in dp: the headline where
   * nothing comes before it, and the leading icon's glyph where something
   * does. The trailing edge is the same mirrored. `0` draws a bar flush.
   *
   * The default is Kanso's 16dp page margin, so a bar and the screen beneath
   * line up without either being told about the other.
   * @default spacing.kansoLg
   */
  readonly contentInset?: number
  /**
   * How wide the bar's contents may run, in dp, before they stop growing,
   * with the row centred in what is left. The bar's `paper` still paints edge
   * to edge. Unset, the row is as wide as the bar.
   */
  readonly contentMaxInlineSize?: number
  /**
   * The screen's title, a header for a screen reader. Wraps rather than
   * truncating, and grows the bar with it.
   */
  readonly headline?: ReactNode
  /**
   * A ref to the headline's text, the heading a screen reader focuses. An app
   * that sends the focus to a screen's headline as the screen arrives, or
   * after a change takes away what had it, points it here, since `ref` lands
   * on the bar's root, which a screen reader cannot focus. Empty while the bar
   * draws no headline. A headline that is a lone `Link` is focused as that
   * link, around its text, so the ref reaches a text that only draws.
   */
  readonly headlineRef?: Ref<ComponentRef<typeof NativeText>>
  /**
   * Kanso's date line over the headline in `md` and `lg`, in `t-label` and
   * `ink-muted`: the date, or where the screen sits, such as the parent a
   * detail screen opened from. It may be a `Link` to that parent, which, when
   * it is the whole kicker, takes a press 16dp above and below its line, as a
   * lone link does, except where an icon button's target is, and on its words
   * rather than across the bar. Makes the bar taller by its line, and goes as
   * the bar collapses. `sm` draws none.
   */
  readonly kicker?: ReactNode
  /**
   * How the kicker is laid out. `words` sets it in a line of text, which a
   * string, a `Link` or words with a link among them read as. `row` lays it
   * out as views in a row, each centred on the row's line, wrapping where it
   * runs out of room, for a kicker that holds controls of its own, such as
   * the steps either side of a day; the call site then sets its words in a
   * `Text` of its own, since the bar's `t-label` reaches only `words`.
   * @default 'words'
   */
  readonly kickerLayout?: 'row' | 'words'
  /**
   * The signed-in person's avatar in an icon button, or Back on a page below
   * a destination. Sits before the text, and hands an icon `ink` and a 24dp
   * size through `useIconStyle()`.
   */
  readonly leading?: ReactNode
  /**
   * Marks a bar drawn above the screen's scroll view rather than inside it,
   * so it stays put while the content scrolls beneath its lower edge, and is
   * drawn over that content. A pinned bar is the one `collapsed` and
   * `scrolled` are for.
   * @default false
   */
  readonly pinned?: boolean
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * Whether the content beneath has been scrolled, which draws Kanso's
   * `divider` hairline along the bar's foot.
   *
   * Controlled, with no listener of its own: only the app knows which view
   * scrolls. `useAppBarScroll` derives it.
   * @default false
   */
  readonly scrolled?: boolean
  /**
   * kanso-ui's web bar's search. A phone bar has a Search icon button among
   * its actions instead, so this draws nothing, and says so once in
   * development; it is accepted so a call site shared with web compiles.
   */
  readonly search?: ReactNode
  /**
   * The bar's page head. `sm` is Kanso's 56dp top bar alone; `md` and `lg`
   * add the page head under it, the headline in `t-headline` and
   * `t-display`, 128dp and 140dp, or 150dp and 162dp with a subtitle, which
   * hug their text. A kicker adds its line to `md` and `lg`.
   * @default 'sm'
   */
  readonly size?: AppBarSize
  /** A second line under the headline, in `t-body-small` and `ink-muted`. */
  readonly subtitle?: ReactNode
  /**
   * Actions, at the far end, usually icon buttons. An icon here takes `ink`
   * and a 24dp size through `useIconStyle()`. A `Button` with an `icon` and
   * `collapsesLabel` is that icon alone while the bar is collapsed, and has its
   * label again as it opens.
   */
  readonly trailing?: ReactNode
  /**
   * Kanso's phone top bar, the one bar a phone draws. kanso-ui's `web`, its
   * 64px web app bar, is accepted so a call site shared with web compiles,
   * draws the phone bar, and says so once in development.
   * @default 'phone'
   */
  readonly variant?: 'phone' | 'web'
}

type AppBarSize = 'lg' | 'md' | 'sm'

type CollapsingBarProps = Omit<ViewProps, 'children'> &
  Pick<
    AppBarProps,
    | 'collapsedHeadline'
    | 'collapsedHeadlineFallback'
    | 'contentMaxInlineSize'
    | 'headline'
    | 'headlineRef'
    | 'leading'
    | 'ref'
    | 'subtitle'
    | 'trailing'
  > & {
    readonly centred: boolean
    readonly collapse: AppBarCollapse
    readonly inset: number
    readonly kicker: ReactNode
    readonly kickerLayout: 'row' | 'words'
    readonly size: AppBarSize
  }

// The safe area's insets on the bar's two sides, in dp.
type Sides = { readonly left: number; readonly right: number }

type SlotProps = {
  readonly children: ReactNode
  readonly color: ColorValue
  readonly onLayout?: (event: LayoutChangeEvent) => void
}

// Where a line sits in the page head, in dp from its top.
type Span = { readonly height: number; readonly top: number }

/**
 * Kanso's app bar: the strip at the top of a screen, with the way back out or
 * the signed-in person at the start, one or two actions at the end, and the
 * page head, the screen's title, under it.
 *
 * ```tsx
 * <AppBar
 *   headline="Headline"
 *   kicker="Supporting line"
 *   leading={<IconButton aria-label="Back"><ArrowBackGlyph /></IconButton>}
 *   size="md"
 * />
 * ```
 *
 * `sm` is the 56dp top bar alone; `md` and `lg` add Kanso's page head under
 * it, which grows to fit a subtitle or a headline that wraps.
 *
 * It paints its own `paper`, from the screen's top edge, and keeps its
 * contents clear of the status bar and the notch. Separating itself from the
 * content beneath is its job, which is why `scrolled` and `collapsed` exist;
 * `useAppBarCollapse` makes the bar follow the screen's scroll view instead.
 */
function AppBar({
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  align = 'start',
  collapse: follows,
  collapsed = false,
  collapsedHeadline,
  collapsedHeadlineFallback,
  contentInset,
  contentMaxInlineSize,
  headline,
  headlineRef,
  kicker,
  kickerLayout = 'words',
  leading,
  pinned = false,
  scrolled = false,
  search,
  size = 'sm',
  style,
  subtitle,
  trailing,
  variant = 'phone',
  ...props
}: AppBarProps) {
  if (align === 'center') {
    warnDeprecated(
      'AppBar',
      'align="center"',
      "still centres the text. Leave `align` out: Kanso's bars start their text at the start",
    )
  }

  if (variant === 'web') {
    warnIgnored(
      'AppBar',
      'variant="web"',
      "draws the phone top bar, since Kanso's web app bar has no place on a phone",
    )
  }

  if (hasContent(search)) {
    warnIgnored(
      'AppBar',
      'search',
      'draws nothing, since a phone bar puts Search among its actions',
    )
  }

  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const inset = contentInset ?? theme.spacing.kansoLg
  const centred = align === 'center'
  // `sm` is already what a page head collapses to, so collapsing it is a
  // no-op rather than an error, for a size chosen by the window.
  const collapse = collapsed && size !== 'sm'
  const drawn = collapse ? 'sm' : size
  const hasLeading = hasContent(leading)
  const hasTrailing = hasContent(trailing)
  const hasSubtitle = hasContent(subtitle)
  const heights = HEIGHTS[drawn]
  const twoRows = drawn !== 'sm'
  const showsKicker = hasContent(kicker) && twoRows
  const minHeight =
    (hasSubtitle ? heights.withSubtitle : heights.plain) +
    (showsKicker
      ? theme.typography.tLabelLineHeight + theme.spacing.kanso2xs
      : 0)
  // A bar told it is collapsed changes at once, its buttons' labels with it.
  const middle = useRef<ComponentRef<typeof View>>(null)
  const widths = useLabelWidths()
  const room = useRoom(middle, widths.total, widths.total > 0)
  const open = useSharedValue(1)
  const { context, some } = useLabels({
    collapses: size !== 'sm',
    isPast: collapsed,
    moves: false,
    open,
    room,
    widths,
  })
  const leadingSlot = hasLeading ? (
    <Slot color={theme.colors.ink}>{leading}</Slot>
  ) : null
  const trailingSlot = hasTrailing ? (
    <Trailing
      color={theme.colors.ink}
      labels={context}
      total={some ? widths.total : 0}
    >
      {trailing}
    </Trailing>
  ) : null

  if (follows !== undefined) {
    return (
      <CollapsingBar
        {...props}
        centred={centred}
        collapse={follows}
        collapsedHeadline={collapsedHeadline}
        collapsedHeadlineFallback={collapsedHeadlineFallback}
        contentMaxInlineSize={contentMaxInlineSize}
        headline={headline}
        headlineRef={headlineRef}
        inset={inset}
        kicker={hasContent(kicker) ? kicker : null}
        kickerLayout={kickerLayout}
        leading={leading}
        size={size}
        style={style}
        subtitle={subtitle}
        trailing={trailing}
      />
    )
  }

  const words = (
    <>
      {showsKicker ? (
        <Kicker centred={centred} layout={kickerLayout}>
          {kicker}
        </Kicker>
      ) : null}
      {hasContent(headline) ? (
        <Line
          centred={centred}
          heading
          ref={headlineRef}
          role={HEADLINE_ROLES[drawn]}
          style={own.line}
        >
          {headline}
        </Line>
      ) : null}
      {hasSubtitle ? (
        <Line centred={centred} role="tBodySmall" style={own.subtitle}>
          {subtitle}
        </Line>
      ) : null}
    </>
  )

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(
        own.paper,
        pinned ? styles.pinned : null,
        style,
      )}
    >
      <SafeArea contentStyle={styles.safeArea} edges={EDGES}>
        {twoRows ? (
          <View
            style={composeStyles<ViewStyle>(styles.column, {
              maxWidth: contentMaxInlineSize,
              minHeight,
            })}
          >
            <View
              style={composeStyles<ViewStyle>(styles.row, own.row, own.strip, {
                paddingEnd: edgePadding(theme.sizing, inset, hasTrailing),
                paddingStart: edgePadding(theme.sizing, inset, hasLeading),
              })}
            >
              {leadingSlot}
              <View onLayout={room.onLayout} ref={middle} style={styles.gap} />
              {trailingSlot}
            </View>
            <View
              style={composeStyles<ViewStyle>(own.textBelow, {
                paddingHorizontal: inset,
              })}
            >
              {words}
            </View>
          </View>
        ) : (
          <View
            style={composeStyles<ViewStyle>(styles.row, own.row, {
              maxWidth: contentMaxInlineSize,
              minHeight,
              paddingEnd: edgePadding(theme.sizing, inset, hasTrailing),
              paddingStart: edgePadding(theme.sizing, inset, hasLeading),
            })}
          >
            {leadingSlot}
            <View onLayout={room.onLayout} ref={middle} style={own.text}>
              {words}
            </View>
            {trailingSlot}
          </View>
        )}
      </SafeArea>
      {scrolled ? (
        <View
          style={composeStyles<ViewStyle>(
            styles.rule,
            forced ? own.ruleForced : own.rule,
          )}
          testID="app-bar-rule"
        />
      ) : null}
    </View>
  )
}

// Two readers of one event.
function both<Event>(
  first: (event: Event) => void,
  second: ((event: Event) => void) | undefined,
) {
  return (event: Event) => {
    first(event)
    second?.(event)
  }
}

// How far the bar has collapsed at an offset: every dp scrolled from the top
// until the head is gone. An overscroll past the top is no collapse.
function collapsedBy(offset: number, head: number): number {
  'worklet'
  return Math.min(Math.max(offset, 0), head)
}

// The bar `collapse` draws. Its page head's height is what the screen's
// content starts lower by and what the scroll collapses, so it is measured,
// before the first paint, rather than taken from the minimums.
function CollapsingBar({
  centred,
  collapse,
  collapsedHeadline,
  collapsedHeadlineFallback,
  contentMaxInlineSize,
  headline,
  headlineRef,
  inset,
  kicker,
  kickerLayout,
  leading,
  size,
  style,
  subtitle,
  trailing,
  ...props
}: CollapsingBarProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const { fontScale } = useWindowDimensions()
  const { initialOffset, offset, onHead } = collapse
  const hasHead = size !== 'sm'
  const hasSubtitle = hasContent(subtitle)
  const hasLeading = hasContent(leading)
  const hasTrailing = hasContent(trailing)
  const heights = HEIGHTS[size]
  const kickerHeight =
    kicker === null
      ? 0
      : theme.typography.tLabelLineHeight + theme.spacing.kanso2xs
  const least = hasHead
    ? (hasSubtitle ? heights.withSubtitle : heights.plain) -
      COLLAPSED_BLOCK_SIZE +
      kickerHeight
    : 0

  const headView = useRef<ComponentRef<typeof View>>(null)
  const [measured, setMeasured] = useState<number>()
  const [laidOut, setLaidOut] = useState(false)
  // A landscape notch, which the head clears as the row's safe area does.
  const [sides, setSides] = useState<Sides>(NO_SIDES)
  // The headline's first line as it was drawn, which on Android is shorter
  // than its size times the text size, a large text growing by less.
  const [firstLine, setFirstLine] = useState<number>()
  // Its words as native drew them, which are all of them where a component in
  // the headline draws its own.
  const [drawnWords, setDrawnWords] = useState<string>()
  // The headline's top and the kicker's box in the head, once laid out.
  const [headlineTop, setHeadlineTop] = useState<number>()
  const [kickerBox, setKickerBox] = useState<Span>()
  const head = hasHead ? (measured ?? least) : 0

  // Measured as the head is committed, before it is painted, where the
  // platform can, in whole dp; the layout event says it exactly, and stands
  // until the head changes by more than that rounding.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any render can change the head's height, and a height that did not change sets nothing
  useLayoutEffect(() => {
    const height = heightOf(headView.current)
    if (height > 0) {
      setMeasured((now) =>
        now !== undefined && Math.abs(now - height) <= 0.5 ? now : height,
      )
    }
  })
  const known = laidOut || !hasHead
  useLayoutEffect(() => {
    onHead(head, known)
  }, [head, known, onHead])

  const line =
    firstLine ??
    theme.typography[`${HEADLINE_ROLES[size]}LineHeight`] * fontScale
  const top = headlineTop ?? theme.spacing.kansoSm + kickerHeight
  const from = top + HANDOVER.from * line
  const to = top + HANDOVER.to * line
  const middle = (from + to) / 2
  const kickerTop = kickerBox?.top ?? theme.spacing.kansoSm
  // Gone before its top could pass the row's, over which nothing covers it.
  const kickerEnd = Math.min(
    kickerTop + (kickerBox?.height ?? kickerHeight),
    COLLAPSED_BLOCK_SIZE,
  )
  const hasKicker = kicker !== null
  const kickerLeaves = hasKicker ? kickerEnd : middle

  const rowWords = useRef<HostInstance | null>(null)
  // The labels go as the headlines start to change over.
  const [isPast, setIsPast] = useState(
    () => collapsedBy(initialOffset, head) > from,
  )
  // The same on the UI thread, whether or not there is a label to go. A bar
  // without one renders nothing for it, so a button that arrives later, in a bar
  // already collapsed, has it read as it is measured.
  const past = useSharedValue(isPast)
  const readPast = useCallback(() => {
    setIsPast(past.get())
  }, [past])
  const widths = useLabelWidths(readPast)
  const shortens =
    hasHead && hasContent(headline) && hasContent(collapsedHeadline)
  const room = useRoom(rowWords, widths.total, shortens || widths.total > 0)
  const open = useSharedValue(isPast ? 0 : 1)
  // How much of the row's headline the labels leave to be seen: none until they
  // have gone, and all of it in a bar without any.
  const cleared = useSharedValue(isPast ? 1 : 0)
  const isTight = isTightFor(widths.total, room)
  const { context, some } = useLabels({
    collapses: hasHead,
    isPast,
    moves: true,
    open,
    room,
    widths,
  })
  const reduced = useReducedMotion()
  const reduceMotion = useReduceMotion()
  const { durationMedium1, durationShort2, easingEmphasized, easingStandard } =
    theme.motion
  const going = {
    duration: durationMedium1,
    easing: Easing.bezier(...easingEmphasized),
    reduceMotion,
  }
  const coming = {
    duration: durationShort2,
    easing: Easing.bezier(...easingStandard),
    reduceMotion,
  }
  useAnimatedReaction(
    () => {
      'worklet'
      const kind = !some || !hasHead ? UNLABELLED : isTight ? TIGHT : LABELLED
      return kind + (collapsedBy(offset.get(), head) > from ? 1 : 0)
    },
    (now, before) => {
      'worklet'
      if (now === before) {
        return
      }
      const isNowPast = now % 2 === 1
      const gone = isNowPast || now >= TIGHT
      // The first form the bar takes, and one its room gives it, move nothing.
      const still =
        reduced ||
        before === null ||
        Math.min(before, now) < LABELLED ||
        Math.max(before, now) >= TIGHT
      past.set(isNowPast)
      if (still) {
        open.set(gone ? 0 : 1)
        cleared.set(gone ? 1 : 0)
      } else {
        open.set(withTiming(gone ? 0 : 1, going))
        cleared.set(
          gone ? withDelay(durationMedium1, withTiming(1, coming)) : 0,
        )
      }
      if (now >= LABELLED) {
        scheduleOnRN(setIsPast, isNowPast)
      }
    },
  )

  // The `paper` slides, so a fill the call site gives the bar slides too.
  const { backgroundColor, ...place } = StyleSheet.flatten([style]) ?? {}
  const paper = backgroundColor ?? theme.colors.paper
  const role = HEADLINE_ROLES[size]
  const mayTravel =
    Platform.OS !== 'web' &&
    hasHead &&
    hasContent(headline) &&
    !hasContent(collapsedHeadline) &&
    !centred
  const {
    boxAt,
    isMirrored,
    isUnderLabels,
    lines,
    linesAt,
    patch,
    rowHeight,
    top: linesTop,
    travel,
  } = useTravel({
    hasLeading,
    hasSubtitle,
    hasTrailing,
    head,
    initialOffset,
    isSheer: isSheer(paper),
    labels: widths.total,
    mayTravel: mayTravel && !reduced,
    measures: Platform.OS !== 'web',
    offset,
    tracking: {
      large: theme.typography[`${role}Tracking`] * fontScale,
      small:
        theme.typography.tSectionTracking * Math.min(fontScale, ROW_TEXT_SCALE),
    },
  })

  const [left, setLeft] = useState(() =>
    leftAt(collapsedBy(initialOffset, head), kickerLeaves, middle),
  )
  // Which of the two headlines a screen reader finds.
  const inRow = left === HANDED || !hasHead
  // Its room stays, so it is taken out only once that is known.
  const kickerGone = left !== WHOLE && kickerBox !== undefined
  useAnimatedReaction(
    () => {
      'worklet'
      const by = collapsedBy(offset.get(), head)
      const way = travel.get()
      if (way === null) {
        return leftAt(by, kickerLeaves, middle)
      }
      const handed = (way.swap.from + way.swap.to) / 2
      return leftAt(by, hasKicker ? kickerLeaves : handed, handed)
    },
    (now, before) => {
      'worklet'
      if (now !== before) {
        scheduleOnRN(setLeft, now)
      }
    },
  )

  const headWords = useRef<HostInstance | null>(null)
  // On every render, since a bar that changes size draws its head's anew.
  useLayoutEffect(() => {
    setInert(rowWords.current, !inRow)
    setInert(headWords.current, inRow)
  })

  const words = touchesOn(isPlain(headline) && isPlain(subtitle))
  const { labelSmallSize, tBodySmallSize, tSectionSize } = theme.typography
  const { isTooWide, onWordsLayout, share, wordsRef } = useFit({
    fits: shortens,
    least: labelSmallSize / tSectionSize,
    room,
  })
  const fits = shortens && !isTooWide
  const shorter = fits ? collapsedHeadline : collapsedHeadlineFallback
  const short = shortens && hasContent(shorter)
  const rowHeadline = short ? shorter : headline
  const rowTouches = inRow
    ? touchesOn(isPlain(rowHeadline) && isPlain(subtitle))
    : 'none'
  // On native the shorter headline is named by the words the head draws, and
  // by those that can be read off the prop until the first are drawn. On the
  // web the heading holds the whole headline, and the browser names it. No
  // headline travels there either, so nothing that would move one is drawn.
  const web = Platform.OS === 'web'
  const fullName =
    short && !web ? (drawnWords ?? spokenTextOf(headline)) : undefined

  const paperSlide = useAnimatedStyle(() => {
    'worklet'
    return {
      transform: [{ translateY: -collapsedBy(offset.get(), head) }],
    }
  })
  const wordsSlide = useAnimatedStyle(() => {
    'worklet'
    return {
      transform: [{ translateY: -collapsedBy(offset.get(), head) }],
    }
  })
  const large = useAnimatedStyle(() => {
    'worklet'
    return {
      opacity:
        travel.get() === null
          ? 1 - partOf(collapsedBy(offset.get(), head), from, to)
          : 1,
    }
  })
  // How much of the row's own lines the buttons' labels leave to be seen.
  const seen = useDerivedValue(() => {
    'worklet'
    return !some || isTight ? 1 : open.get() > 0 ? 0 : cleared.get()
  })
  const small = useAnimatedStyle(() => {
    'worklet'
    if (!hasHead || travel.get() !== null) {
      return { opacity: 1 }
    }
    const shown = partOf(collapsedBy(offset.get(), head), from, to)
    return { opacity: shown * seen.get() }
  })
  // Each line on its own, for a headline that travels: its subtitle does not.
  const smallTitle = useAnimatedStyle(() => {
    'worklet'
    const way = travel.get()
    return {
      opacity:
        way === null || !hasHead
          ? 1
          : titleAt(way, collapsedBy(offset.get(), head), seen.get()),
    }
  })
  const smallSubtitle = useAnimatedStyle(() => {
    'worklet'
    const span = travel.get()?.small
    return {
      opacity:
        span === undefined || !hasHead
          ? 1
          : partOf(collapsedBy(offset.get(), head), span.from, span.to) *
            seen.get(),
    }
  })
  const largeSubtitle = useAnimatedStyle(() => {
    'worklet'
    const span = travel.get()?.subtitle
    return {
      opacity:
        span === undefined
          ? 1
          : 1 - partOf(collapsedBy(offset.get(), head), span.from, span.to),
    }
  })
  // A headline of several lines that stands in for the title past where they
  // are to be gone, while a label is still over it, is its first line alone.
  const isCut = some && lines > 1
  const travelling = useAnimatedStyle(() => {
    'worklet'
    const way = travel.get()
    if (way === null) {
      return { opacity: 1, transform: placeAt(STILL, 0, 0) }
    }
    const by = collapsedBy(offset.get(), head)
    const cut = isCut && by >= way.swap.to ? way.later : 0
    return {
      opacity: 1 - titleAt(way, by, seen.get()),
      transform: placeAt(way, by, cut),
    }
  })
  const uncut = useAnimatedStyle(() => {
    'worklet'
    const way = travel.get()
    const isPastLines =
      isCut && way !== null && collapsedBy(offset.get(), head) >= way.swap.to
    return { transform: [{ translateY: isPastLines ? way.later : 0 }] }
  })
  const softEdge = useAnimatedStyle(() => {
    'worklet'
    const way = travel.get()
    return {
      opacity:
        way === null
          ? 0
          : partOf(collapsedBy(offset.get(), head), 0, way.early),
    }
  })
  const cover = useAnimatedStyle(() => {
    'worklet'
    return { opacity: travel.get() === null ? 1 : 0 }
  })
  // Among words that slide, and it does not.
  const coverWithin = useAnimatedStyle(() => {
    'worklet'
    return {
      opacity: travel.get() === null ? 0 : 1,
      transform: [{ translateY: collapsedBy(offset.get(), head) }],
    }
  })
  const backing = useAnimatedStyle(() => {
    'worklet'
    // Nothing is under a label at the top of the page.
    const isOver =
      travel.get() !== null && open.get() > 0 && offset.get() > AT_REST
    return { opacity: isOver ? 1 : 0 }
  })
  const kickerFade = useAnimatedStyle(() => {
    'worklet'
    return {
      opacity:
        1 - partOf(collapsedBy(offset.get(), head), kickerTop, kickerEnd),
    }
  })
  const rule = useAnimatedStyle(() => {
    'worklet'
    const at = offset.get()
    return {
      opacity:
        head > 0
          ? partOf(collapsedBy(at, head), head - RULE_FADE, head)
          : Number(at > 0),
    }
  })

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(
        styles.collapsing,
        { marginBottom: -head },
        place,
      )}
    >
      <View style={styles.clip}>
        <Animated.View
          style={composeStyles<AnimatedStyle<ViewStyle>>(
            styles.backdrop,
            { backgroundColor: paper },
            paperSlide,
          )}
          testID="app-bar-paper"
        >
          <Animated.View
            style={composeStyles<AnimatedStyle<ViewStyle>>(
              styles.rule,
              forced ? own.ruleForced : own.rule,
              rule,
            )}
            testID="app-bar-rule"
          />
        </Animated.View>
      </View>
      <SafeArea
        contentStyle={COLLAPSING_AREA}
        edges={EDGES}
        onInsets={sidesTo(setSides)}
        style={styles.over}
      >
        <View
          style={composeStyles<ViewStyle>(styles.column, styles.shown, {
            maxWidth: contentMaxInlineSize,
          })}
        >
          <View
            onLayout={boxAt('row')}
            style={composeStyles<ViewStyle>(
              styles.row,
              own.row,
              styles.collapsingRow,
              {
                paddingEnd: edgePadding(theme.sizing, inset, hasTrailing),
                paddingStart: edgePadding(theme.sizing, inset, hasLeading),
              },
            )}
          >
            <Animated.View
              style={composeStyles<AnimatedStyle<ViewStyle>>(
                styles.cover,
                { backgroundColor: paper },
                web ? null : cover,
              )}
              testID="app-bar-cover"
            />
            {mayTravel ? (
              <View
                {...UNREAD}
                onLayout={boxAt('probe')}
                style={composeStyles<ViewStyle>(styles.measure, styles.probe)}
              >
                <View style={styles.measureRoom}>
                  <Line
                    centred={false}
                    maxScale={ROW_TEXT_SCALE}
                    onTextLayout={linesAt('copy')}
                    role="tSection"
                    style={own.line}
                    testID="app-bar-copy"
                  >
                    {headline}
                  </Line>
                </View>
              </View>
            ) : null}
            {hasLeading ? (
              <Slot color={theme.colors.ink} onLayout={boxAt('leading')}>
                {leading}
              </Slot>
            ) : null}
            <Animated.View
              {...(inRow ? null : HIDDEN)}
              onLayout={both(room.onLayout, boxAt('small'))}
              pointerEvents={rowTouches}
              ref={rowWords}
              style={composeStyles<AnimatedStyle<ViewStyle>>(own.text, small)}
              testID="app-bar-small"
            >
              {hasContent(headline) ? (
                <Animated.View
                  onLayout={boxAt('smallTitle')}
                  pointerEvents={rowTouches}
                  style={web ? null : smallTitle}
                  testID="app-bar-small-title"
                >
                  <Line
                    centred={centred}
                    heading
                    keepsWhole={fits}
                    label={fullName}
                    maxScale={hasHead ? ROW_TEXT_SCALE : undefined}
                    numberOfLines={hasHead ? 1 : undefined}
                    onTextLayout={linesAt('smallLines')}
                    ref={inRow ? headlineRef : undefined}
                    role="tSection"
                    size={fits && share < 1 ? tSectionSize * share : undefined}
                    style={own.line}
                  >
                    {short && web ? (
                      <Shortened whole={headline}>{shorter}</Shortened>
                    ) : (
                      rowHeadline
                    )}
                  </Line>
                </Animated.View>
              ) : null}
              {hasSubtitle ? (
                <Animated.View
                  onLayout={boxAt('smallSubtitle')}
                  pointerEvents={rowTouches}
                  style={web ? null : smallSubtitle}
                  testID="app-bar-small-subtitle"
                >
                  <Line
                    centred={centred}
                    maxScale={hasHead ? ROW_TEXT_SCALE : undefined}
                    numberOfLines={hasHead ? 1 : undefined}
                    onTextLayout={linesAt('smallSubtitleLines')}
                    role="tBodySmall"
                    size={
                      fits && share < 1
                        ? Math.max(tBodySmallSize * share, labelSmallSize)
                        : undefined
                    }
                    style={own.subtitle}
                  >
                    {subtitle}
                  </Line>
                </Animated.View>
              ) : null}
              {shortens ? (
                <View {...UNREAD} style={styles.measure}>
                  <View style={styles.measureRoom}>
                    <Line
                      centred={false}
                      maxScale={ROW_TEXT_SCALE}
                      onLayout={onWordsLayout}
                      ref={wordsRef}
                      role="tSection"
                      style={own.line}
                      testID="app-bar-measure"
                    >
                      {collapsedHeadline}
                    </Line>
                  </View>
                </View>
              ) : null}
            </Animated.View>
            {hasTrailing ? (
              <Trailing
                color={theme.colors.ink}
                labels={context}
                onLayout={boxAt('trailing')}
                total={some ? widths.total : 0}
              >
                {mayTravel && some ? (
                  <Animated.View
                    style={composeStyles<AnimatedStyle<ViewStyle>>(
                      styles.backing,
                      { backgroundColor: paper },
                      backing,
                    )}
                    testID="app-bar-backing"
                  >
                    {isUnderLabels ? (
                      <SoftEdge
                        color={paper}
                        isMirrored={isMirrored}
                        soft={SOFT}
                        start={-theme.spacing.kansoXs - SOFT}
                        width={theme.spacing.kansoXs + SOFT}
                      />
                    ) : null}
                  </Animated.View>
                ) : null}
                {trailing}
              </Trailing>
            ) : null}
          </View>
        </View>
      </SafeArea>
      {hasHead ? (
        <View
          style={composeStyles<ViewStyle>(styles.safeArea, styles.shown, {
            paddingLeft: sides.left,
            paddingRight: sides.right,
          })}
        >
          <View
            onLayout={heightTo((height) => {
              setMeasured(height)
              setLaidOut(true)
            })}
            ref={headView}
            style={composeStyles<ViewStyle>(styles.column, styles.shown, {
              maxWidth: contentMaxInlineSize,
            })}
            testID="app-bar-head"
          >
            <Animated.View
              {...(inRow ? HIDDEN : null)}
              pointerEvents={inRow ? 'none' : 'box-none'}
              ref={headWords}
              style={composeStyles<AnimatedStyle<ViewStyle>>(
                own.textBelow,
                { minHeight: least, paddingHorizontal: inset },
                wordsSlide,
              )}
              testID="app-bar-large"
            >
              {kicker === null ? null : (
                <Animated.View
                  onLayout={spanTo(setKickerBox)}
                  pointerEvents={touchesOn(isPlain(kicker))}
                  style={composeStyles<AnimatedStyle<ViewStyle>>(
                    kickerGone ? { height: kickerBox.height } : null,
                    kickerFade,
                  )}
                  testID="app-bar-kicker"
                >
                  {kickerGone ? null : (
                    <Kicker centred={centred} layout={kickerLayout}>
                      {kicker}
                    </Kicker>
                  )}
                </Animated.View>
              )}
              <Animated.View
                onLayout={both(topTo(setHeadlineTop), boxAt('lines'))}
                pointerEvents={words}
                style={composeStyles<AnimatedStyle<ViewStyle>>(
                  own.lines,
                  large,
                )}
                testID="app-bar-large-words"
              >
                {hasContent(headline) ? (
                  <Animated.View
                    // Android fades each of a view's children by itself, and a
                    // soft edge half clear would show the words under it.
                    needsOffscreenAlphaCompositing={patch !== undefined}
                    onLayout={boxAt('headline')}
                    pointerEvents={words}
                    style={composeStyles<AnimatedStyle<ViewStyle>>(
                      ...(web
                        ? []
                        : [
                            styles.travelling,
                            isCut ? styles.cut : null,
                            travelling,
                          ]),
                    )}
                    testID="app-bar-headline"
                  >
                    <Animated.View
                      pointerEvents={words}
                      style={web ? null : uncut}
                      testID="app-bar-headline-lines"
                    >
                      <Line
                        centred={centred}
                        heading
                        onTextLayout={both(
                          drawnTo(setFirstLine, setDrawnWords),
                          linesAt('large'),
                        )}
                        ref={inRow ? undefined : headlineRef}
                        role={role}
                        style={own.line}
                      >
                        {headline}
                      </Line>
                    </Animated.View>
                    {patch === undefined ? null : (
                      <Animated.View
                        style={composeStyles<AnimatedStyle<ViewStyle>>(
                          StyleSheet.absoluteFill,
                          styles.untouched,
                          softEdge,
                        )}
                        testID="app-bar-soft-edge"
                      >
                        <SoftEdge {...patch} color={paper} />
                      </Animated.View>
                    )}
                  </Animated.View>
                ) : null}
                {hasSubtitle ? (
                  <Animated.View
                    onLayout={boxAt('subtitle')}
                    pointerEvents={words}
                    style={web ? null : largeSubtitle}
                    testID="app-bar-large-subtitle"
                  >
                    <Line
                      centred={centred}
                      onTextLayout={linesAt('subtitleLines')}
                      role="tBodySmall"
                      style={own.subtitle}
                    >
                      {subtitle}
                    </Line>
                  </Animated.View>
                ) : null}
                {mayTravel ? (
                  <Animated.View
                    style={composeStyles<AnimatedStyle<ViewStyle>>(
                      styles.coverWithin,
                      {
                        backgroundColor: paper,
                        height: rowHeight,
                        left: -inset,
                        right: -inset,
                        top: -linesTop - rowHeight,
                      },
                      coverWithin,
                    )}
                    testID="app-bar-cover-within"
                  />
                ) : null}
              </Animated.View>
            </Animated.View>
          </View>
        </View>
      ) : null}
    </View>
  )
}

// The headline's first line and its words as the platform drew them, which the
// web does not say.
function drawnTo(
  reportLine: (height: number) => void,
  reportWords: (words: string | undefined) => void,
) {
  return (event: TextLayoutEvent) => {
    const { lines } = event.nativeEvent
    const first = lines.at(0)
    if (first !== undefined && first.height > 0) {
      reportLine(first.height)
    }
    reportWords(wordsOf(lines))
  }
}

// The row's padding on one edge, for the inset the call site gave. Where the
// edge holds a slot the row stops short of the inset by how far an icon sits
// inside its target, so a leading glyph, rather than the edge of its target,
// lands at the inset. It is clamped at zero for an inset smaller than a
// glyph's own room.
function edgePadding(
  sizing: ResolvedTheme['sizing'],
  inset: number,
  hasSlot: boolean,
): number {
  const glyphInset = (TARGET_SIZE - sizing[ICON_SIZE]) / 2

  return hasSlot ? Math.max(0, inset - glyphInset) : inset
}

// The element in `node` that has the page's focus, on the web.
function focusIn(node: unknown): HTMLElement | undefined {
  const element = domElementOf(node)
  const active = domElementOf(element?.ownerDocument.activeElement)
  return element?.contains(active ?? null) === true ? active : undefined
}

// A view's height as it is committed, or 0 where it has no DOM API to ask.
// `offsetHeight` is the layout's own, where a bounding box is what a panel
// that opens from a smaller scale draws.
function heightOf(view: null | object): number {
  return view !== null &&
    'offsetHeight' in view &&
    typeof view.offsetHeight === 'number'
    ? view.offsetHeight
    : 0
}

// What the page head and its lines report once they are laid out.
function heightTo(report: (height: number) => void) {
  return (event: LayoutChangeEvent) => {
    report(event.nativeEvent.layout.height)
  }
}

// Built by a call rather than written inline at the prop, which is what
// react-perf's jsx-no-new-object-as-prop is after; the React Compiler
// memoises the result on its inputs.
function iconStyleOf(
  color: ColorValue,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[ICON_SIZE] }
}

// Whether a slot holds words alone, with nothing in them to press.
function isPlain(node: ReactNode): boolean {
  return !hasContent(node) || textOf(node) !== undefined
}

// Kanso's date line: words in the bar's `t-label`, or controls laid out as
// views in a row.
function Kicker({
  centred,
  children,
  layout,
}: {
  readonly centred: boolean
  readonly children: ReactNode
  readonly layout: 'row' | 'words'
}) {
  const own = stylesOf(useTheme())

  return layout === 'row' ? (
    <View
      style={composeStyles<ViewStyle>(
        styles.kickerRow,
        own.kickerRow,
        centred ? styles.kickerRowCenter : null,
      )}
    >
      {children}
    </View>
  ) : (
    <View style={centred ? styles.kickerCenter : styles.kicker}>
      <Line centred={centred} role="tLabel" style={own.kicker}>
        {children}
      </Line>
    </View>
  )
}

// What has left the head once the bar has collapsed by `at`.
function leftAt(at: number, kickerLeaves: number, middle: number): number {
  'worklet'
  if (at >= middle) {
    return HANDED
  }
  return at >= kickerLeaves ? KICKER_GONE : WHOLE
}

// One line of the bar's text, in a Kanso type role. The headline is the one
// heading, and the screen's title.
function Line({
  centred,
  children,
  heading = false,
  keepsWhole,
  label,
  maxScale,
  numberOfLines,
  onLayout,
  onTextLayout,
  ref,
  role,
  size,
  style,
  testID,
}: {
  readonly centred: boolean
  readonly children: ReactNode
  readonly heading?: boolean
  /** Whether native shrinks the words rather than cut them. */
  readonly keepsWhole?: boolean
  /** What a screen reader says in place of the words drawn. */
  readonly label?: string
  /** How far the OS text size grows it; all the way without one. */
  readonly maxScale?: number
  readonly numberOfLines?: number
  readonly onLayout?: (event: LayoutChangeEvent) => void
  readonly onTextLayout?: (event: TextLayoutEvent) => void
  readonly ref?: Ref<ComponentRef<typeof NativeText>>
  readonly role: TypeRole
  /** The type's size in place of the role's, on the role's own line. */
  readonly size?: number
  readonly style: TextStyle
  readonly testID?: string
}) {
  const type = useTypeRole(role)

  return (
    <RNText
      adjustsFontSizeToFit={Platform.OS === 'web' ? undefined : keepsWhole}
      aria-label={label}
      maxFontSizeMultiplier={maxScale}
      numberOfLines={numberOfLines}
      onLayout={onLayout}
      onTextLayout={onTextLayout}
      ref={ref}
      role={heading ? 'heading' : undefined}
      style={composeStyles<TextStyle>(
        type,
        style,
        centred ? styles.center : null,
        size === undefined ? null : { fontSize: size },
      )}
      testID={testID}
    >
      {children}
    </RNText>
  )
}

// React Native Web hands no element `inert`, so it is set on the element a
// ref holds.
function setInert(node: HostInstance | null, inert: boolean) {
  const element = domElementOf(node)
  if (element !== undefined) {
    element.inert = inert
  }
}

// The web's heading in the row where it says something shorter: the words
// shown, out of a screen reader's reach, and the whole headline, which nobody
// sees and the browser names the heading by. It is the headline itself rather
// than a label, so the browser follows it as it changes, and a link in it
// still takes the keyboard's focus. While one does, the whole headline is what
// shows, scrolled to the link where the line cuts it, so the focus is never on
// something unseen.
function Shortened({
  children,
  whole,
}: {
  readonly children: ReactNode
  readonly whole: ReactNode
}) {
  const [focused, setFocused] = useState(false)
  const text = useRef<ComponentRef<typeof NativeText>>(null)
  // React Native's types give a text neither, which React Native Web hands to
  // the DOM.
  const follow = {
    onBlur: () => {
      setFocused(false)
    },
    onFocus: () => {
      setFocused(true)
    },
  }

  // The browser scrolled to the link while it was still unseen, so it is
  // asked again once the whole headline is drawn.
  useLayoutEffect(() => {
    if (focused) {
      focusIn(text.current)?.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
      })
    }
  }, [focused])

  // On every render, since a link that goes away with the focus in it says
  // nothing of losing it.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- any change of the headline can take the link, and one that did not sets nothing
  useLayoutEffect(() => {
    if (focused && focusIn(text.current) === undefined) {
      setFocused(false)
    }
  })

  return (
    <>
      {focused ? null : <RNText aria-hidden>{children}</RNText>}
      <RNText {...follow} ref={text} style={focused ? null : UNSEEN}>
        {whole}
      </RNText>
    </>
  )
}

// The row's safe area says its insets again whenever any of its box changes.
function sidesTo(report: (next: (now: Sides) => Sides) => void) {
  return ({ left, right }: Sides) => {
    report((now) =>
      now.left === left && now.right === right ? now : { left, right },
    )
  }
}

// A slot's icons draw at 24dp in `ink`. An icon button inside it hands its
// own icon the button's colour instead.
function Slot({ children, color, onLayout }: SlotProps) {
  const theme = useTheme()
  const own = stylesOf(theme)

  return (
    <IconStyleContext value={iconStyleOf(color, theme.sizing)}>
      <View onLayout={onLayout} style={own.slot}>
        {children}
      </View>
    </IconStyleContext>
  )
}

function spanTo(report: (span: Span) => void) {
  return (event: LayoutChangeEvent) => {
    const { height, y } = event.nativeEvent.layout
    report({ height, top: y })
  }
}

function topTo(report: (top: number) => void) {
  return (event: LayoutChangeEvent) => {
    report(event.nativeEvent.layout.y)
  }
}

// What a line does with a touch: words alone leave it to the screen beneath,
// and a link among them takes its own. Android's text takes none anyway, and a
// screen reader's finger there finds nothing in a view that says so. The views
// within one say the same as it does: on the web a `box-none` view gives its
// children their touches back, inside a view that takes none too.
function touchesOn(plain: boolean): 'box-none' | 'none' {
  return plain && Platform.OS !== 'android' ? 'none' : 'box-none'
}

// The trailing slot, whose buttons may give up their labels; see labels.tsx.
function Trailing({
  children,
  color,
  labels,
  onLayout,
  total,
}: SlotProps & {
  readonly labels: ButtonLabels
  /** The labels' widths together, in dp. */
  readonly total: number
}) {
  const { spacing } = useTheme()

  return (
    <>
      {total > 0 && labels.collapses ? (
        <Reach
          at={labels.at}
          gap={spacing.kansoXs}
          key={`${total} ${labels.at}`}
          open={labels.open}
          total={total}
        />
      ) : null}
      <ButtonLabelsContext value={labels}>
        <Slot color={color} onLayout={onLayout}>
          {children}
        </Slot>
      </ButtonLabelsContext>
    </>
  )
}

export { AppBar }
export type { AppBarProps }
