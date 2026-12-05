import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  ColorValue,
  Text as NativeText,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { Edge } from 'react-native-safe-area-context'

import { Text as RNText, StyleSheet, View } from 'react-native'

import type { IconStyle, KansoIconStep } from '../../glyphs/icon-style'
import type { ResolvedTheme } from '../../theme/scope'
import type { TypeRole } from '../../typography/roles'

import { warnDeprecated, warnIgnored } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { COLLAPSED_BLOCK_SIZE } from '../../hooks/useAppBarScroll'
import { TARGET_SIZE } from '../../press'
import { hasContent } from '../../row'
import { SafeArea } from '../../safe-area'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'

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
// - **The collapse does not animate.** React Native has no transition for a
//   type role, and easing the height alone would leave the text jumping
//   inside a moving bar, so the bar changes at once, as it did before Kanso.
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

// The bar's sides as well as its top, so a landscape notch is cleared too.
// The bottom is the content's.
const EDGES: readonly Edge[] = ['left', 'right', 'top']

const styles = StyleSheet.create({
  center: {
    textAlign: 'center',
  },
  // A bar with a page head: the strip, then the text under it.
  column: {
    width: '100%',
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
  // Drawn over what follows it, so whatever strays past the scroll view's
  // top edge, an overscroll or a shadow, passes beneath the bar.
  pinned: {
    zIndex: 1,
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
})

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
   * Collapses a bar's page head into its top bar, for a `pinned` bar over
   * content that has been scrolled: the headline and the subtitle move up
   * beside the slots, the headline in `t-section`, and the bar shrinks to
   * 56dp. Without it a pinned `lg` keeps 162dp of the screen for as long as
   * the screen is open.
   *
   * Controlled, as `scrolled` is: only the app knows which view scrolls and
   * how far into it the bar should have collapsed. `useAppBarScroll` derives
   * both from that view's scroll, and is the way to set them unless the app
   * needs a rule of its own. Ignored on `sm`, which is already the height
   * this collapses to. The kicker goes with the page head.
   * @default false
   */
  readonly collapsed?: boolean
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
   * and a 24dp size through `useIconStyle()`.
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

type SlotProps = {
  readonly children: ReactNode
  readonly color: ColorValue
}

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
 * `useAppBarScroll` sets both from the screen's scroll view.
 */
function AppBar({
  // oxlint-disable-next-line typescript/no-deprecated -- read to warn
  align = 'start',
  collapsed = false,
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
  const leadingSlot = hasLeading ? (
    <Slot color={theme.colors.ink}>{leading}</Slot>
  ) : null
  const trailingSlot = hasTrailing ? (
    <Slot color={theme.colors.ink}>{trailing}</Slot>
  ) : null
  const words = (
    <>
      {showsKicker && kickerLayout === 'row' ? (
        <View
          style={composeStyles<ViewStyle>(
            styles.kickerRow,
            own.kickerRow,
            centred ? styles.kickerRowCenter : null,
          )}
        >
          {kicker}
        </View>
      ) : null}
      {showsKicker && kickerLayout === 'words' ? (
        <View style={centred ? styles.kickerCenter : styles.kicker}>
          <Line centred={centred} role="tLabel" style={own.kicker}>
            {kicker}
          </Line>
        </View>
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
              <View style={styles.gap} />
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
            <View style={own.text}>{words}</View>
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

// Built by a call rather than written inline at the prop, which is what
// react-perf's jsx-no-new-object-as-prop is after; the React Compiler
// memoises the result on its inputs.
function iconStyleOf(
  color: ColorValue,
  sizing: ResolvedTheme['sizing'],
): IconStyle {
  return { color, size: sizing[ICON_SIZE] }
}

// One line of the bar's text, in a Kanso type role. The headline is the one
// heading, and the screen's title.
function Line({
  centred,
  children,
  heading = false,
  ref,
  role,
  style,
}: {
  readonly centred: boolean
  readonly children: ReactNode
  readonly heading?: boolean
  readonly ref?: Ref<ComponentRef<typeof NativeText>>
  readonly role: TypeRole
  readonly style: TextStyle
}) {
  const type = useTypeRole(role)

  return (
    <RNText
      ref={ref}
      role={heading ? 'heading' : undefined}
      style={composeStyles<TextStyle>(
        type,
        style,
        centred ? styles.center : null,
      )}
    >
      {children}
    </RNText>
  )
}

// A slot's icons draw at 24dp in `ink`. An icon button inside it hands its
// own icon the button's colour instead.
function Slot({ children, color }: SlotProps) {
  const theme = useTheme()
  const own = stylesOf(theme)

  return (
    <IconStyleContext value={iconStyleOf(color, theme.sizing)}>
      <View style={own.slot}>{children}</View>
    </IconStyleContext>
  )
}

export { AppBar }
export type { AppBarProps }
