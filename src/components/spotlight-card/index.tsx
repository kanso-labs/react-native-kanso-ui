import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  LayoutChangeEvent,
  PressableProps,
  StyleProp,
  TextLayoutEvent,
  TextStyle,
  ViewProps,
  ViewStyle,
} from 'react-native'
import type { AnimatedStyle } from 'react-native-reanimated'

import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { Text as NativeText, Platform, StyleSheet, View } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated'

import { ButtonGroupItemContext } from '../../button/group'
import { ButtonStylesContext } from '../../button/slots'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { GroundContext } from '../../ground'
import { useReducedMotion, useReduceMotion } from '../../motion'
import { spokenTextOf } from '../../plain-text'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'
import { Button } from '../button'
import { Tag } from '../tag'
import { runsOf } from './runs'

// Kanso's SpotlightCard, as kanso-ui's draws it: the one thing that needs the
// person now, with the actions that resolve it. No Material Design page draws
// one; Kanso's SpotlightCard page is the spec, and its metrics are the card's
// and the buttons' below.
//
// The container is `k-spot`: the `spotlight` fill under `on-spotlight` text,
// the 28dp `radius-3xl` corner, 20dp `space-xl` padding, and 16dp between its
// rows. `spotlight` is not `accent`. The dark `accent` turns light to read on
// night `paper`, which would drop white type on it to 2.1:1, so the spotlight
// stays a deep fill in both themes and `on-spotlight` holds on it.
//
// Its rows, in the order a reader meets them:
//
// - the top row, the eyebrow (`k-spot__eyebrow`, `t-label` at 600 in
//   `on-spotlight-muted`) that counts the queue, "1 of 3", and the status, a
//   caution `Tag` that says in words how late the item is, its icon extra.
//   A status with no eyebrow sits at the end of the row, where web's empty
//   eyebrow pushes it. The tag drops under the eyebrow where the row has no
//   room for both, as a large text size makes it on a phone, where web's row
//   does not wrap. Both are text, so the row is one stop for a screen reader,
//   read as "1 of 3, Late", where web reads the two apart;
// - the main row, the 56dp `size-avatar-lg` lead disc in the button's
//   `spotlight-button` fill with the item's icon at 28dp, then the title, a
//   heading in the voice face at 32/38, Kanso's `t-title`, and the meta line,
//   `t-body` in `on-spotlight-muted`. The 14dp between the disc and the text
//   is the page's own, which no spacing step matches, so it is a literal, as
//   on web. The title and the meta line wrap rather than being cut off;
// - and the actions: the main one across the card, a 56dp pill in
//   `spotlight-button`, and up to two more two-up below it at 48dp, the tonal
//   one in `spotlight-tonal` and the outlined one inside a 1dp
//   `spotlight-line` edge, each 12dp either side of its label. One of the two
//   alone takes the whole row, as on web, where Kanso's two-column grid would
//   leave it half of one: a half-width button beside an empty cell reads as an
//   action missing.
//
// **The title takes the whole row where a run of it has no room beside the
// disc**, as a large text size or one long word makes it on a phone, and the
// disc moves below it, as on web. A run is a stretch of the title no line break
// falls inside, split as the platforms' line breakers and Chromium's split it,
// which ./runs.ts sets out: at breaking whitespace but never at a no-break
// space, after a hyphen or an en dash but not a slash, either side of an em
// dash, at a soft hyphen except on Android, between two Han, Hiragana, Katakana
// or Hangul characters and between one and a Latin letter, before an opening
// bracket such as 「 and after a character a line may not start with, such as 」
// or ー, and in Thai, Lao, Khmer and Myanmar at `Intl.Segmenter`'s word
// boundaries where the engine has it. So a title that only wraps between runs,
// a Japanese one or a long Korean word among them, stays beside the disc. A
// title given as text is measured in one text, out of sight, each run on a line
// of its own and the text as wide as its widest line, against the row less the
// disc and its gap. Where a run is wider than the whole row too, the measure
// breaks it, and Android breaks the title's with a hyphen, through
// `android_hyphenationFrequency`, as web hyphenates it; iOS has no such setting
// for a text, and breaks it between two letters with no hyphen. A title in a
// script the engine finds no words in, as Hermes does in Thai, Lao, Khmer and
// Myanmar, is not measured and stays beside the disc.
//
// Where this differs from web:
//
// - a title with any character in Thai, Lao, Khmer or Myanmar is not
//   measured on Hermes, which has no `Intl.Segmenter`, its Latin words
//   included, and stays beside the disc, where web finds its words and moves
//   it below the disc when one has no room;
// - a soft hyphen splits no run on Android, which breaks at none while the
//   title's hyphenation is off, so a long word with soft hyphens in it moves
//   the disc below it there, where web and iOS break it at them beside the
//   disc;
// - a title given as anything but text is not measured and stays beside the
//   disc, where web's CSS moves it below the disc all the same, since React
//   Native has no way to measure an element's widest run;
// - a card with no icon measures nothing, so a word wider than its row breaks
//   with no hyphen on Android too, where web hyphenates it;
// - and the disc and the title are laid out but not drawn until the title's
//   first measure arrives, so no frame draws them beside each other and then
//   apart, under reduced motion too, where nothing fades them in. Web lays
//   them out right from the first frame. The measure lives with the item, so
//   the next item is never laid out by the last one's.
//
// **The two-up actions stack where a label has no room in its half**, which
// web leaves to the label wrapping inside it. Each measures its label on one
// line, out of sight, and the card stacks the pair, each across the card,
// while either label and its padding are wider than half the row, so a label
// at a large text size stays on one line rather than breaking word by word
// in half a phone's width. A pair that fits again sits side by side again.
//
// On iOS and Android the title is a heading, which a screen reader announces
// before the buttons, and moves to by heading. React Native has no heading
// levels, so web's `headingLevel` is dropped, as EmptyState drops it. On the
// web the card is a region labelled by its title, as web's `<section>` is.
//
// **The actions are Button**, named by their labels, drawn in the card's
// colours through src/button's private styles context. So they press as
// every Button does, with Material Design's expressive morph and ripple:
// hover, focus and a press lay the label colour over the button at 8%, 10%
// and 12%, and the round corner tightens to Button's pressed one. The main
// action is Button's `lg`, 56dp with 32dp either side; the two-up ones are
// its `md` type at the card's 48dp, which Button's scale lacks. The heights
// are in layout, so each target is the button itself. Focus is Button's 2dp
// ring 2dp outside, in `on-spotlight` rather than `focus-ring`, since the
// ring is drawn on the spotlight fill. Kanso's page draws no disabled action,
// so an action takes neither `isDisabled` nor `isPending`, and drops either
// if it is handed one.
//
// When the person acts, the next item takes the card: give the card an
// `itemKey` per item, and its text fades in over 300ms, `duration-medium2`,
// on the standard curve, while the card and its actions stay mounted, so the
// action just pressed keeps focus. Under reduced motion the text is swapped
// at once.
//
// **A badge on the card inverts.** An `ink` mark cannot sit on the
// spotlight, which is `ink` itself in the light scheme, so the card provides
// a ground through src/ground whose fill is `spotlight` and whose mark is
// `on-spotlight` with its count in `spotlight`, the pair the card's own text
// is drawn in, which kanso-ui-core holds at 4.5:1. The ring is the card's
// fill, a gap in it. Every container with a fill of its own replaces the
// ground whole, so a Card, a Toolbar or a selected row inside the card, and
// any overlay opened from it, draws the `ink` mark on its own fill. A
// ThemeScope with a scheme of its own clears it, since it paints its own
// surface over the card; one with only a product theme paints nothing, and
// keeps it.
//
// Under forced colours on the web the fills are painted over, so the card and
// its filled and tonal actions draw a 1dp edge in `ink`, which the mode
// recolours, the status the border every Tag draws there, and the ring
// `Highlight`. iOS and Android have no such mode.

// The 14dp between the lead disc and the text, the page's own.
const LEAD_GAP = 14

// The item's icon in the disc, the page's 28dp.
const LEAD_ICON = 28

const FORCED_BORDER = 1

// What hides a part from a screen reader on every platform.
const HIDDEN = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
} as const

const styles = StyleSheet.create({
  // The label's measure: on one line where it fits, out of sight and out of
  // the layout.
  measure: {
    opacity: 0,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // A two-up action's slot, which the measure of its label sits in.
  slot: {
    flexBasis: 0,
    flexGrow: 1,
  },
  // A two-up action across the card: one alone, or both once stacked. A
  // width rather than a flex basis; see `whole`.
  slotWhole: {
    flexGrow: 1,
    width: '100%',
  },
  // The main row once the title has the whole of it: the title, then the
  // disc below it at the start edge.
  stacked: {
    alignItems: 'flex-start',
    flexDirection: 'column-reverse',
  },
  text: {
    flexBasis: 0,
    flexGrow: 1,
    minWidth: 0,
  },
  // The title and the meta line across the whole row.
  textWhole: {
    alignSelf: 'stretch',
    flexBasis: 'auto',
    flexGrow: 0,
  },
  // The measure of the title's runs: the row's width, out of sight and out
  // of the layout.
  titleMeasure: {
    end: 0,
    opacity: 0,
    pointerEvents: 'none',
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // The runs, each on a line of its own, in one text that shrinks to the
  // widest of them.
  titleRuns: {
    alignSelf: 'flex-start',
  },
  // A lone status at the end of its row, where web's empty eyebrow pushes it.
  topEnd: {
    justifyContent: 'flex-end',
  },
  // The disc and the title, laid out but not drawn until the title's first
  // measure arrives, so no frame draws them in the wrong arrangement.
  unmeasured: {
    opacity: 0,
  },
  // The main action across the actions row, which wraps the two-up pair
  // onto the line below it. A width rather than a flex basis: Yoga resolves a
  // percentage flex basis once and keeps it, and React Native marks a changed
  // view dirty without clearing it, so it outlives every commit, a change to
  // the view's own props included. A card laid out in one column and then in
  // a narrower or wider one, as a window resizes or a pane opens beside it,
  // kept the first column's width for its main action, past the card's end
  // or short of it. A percentage width is resolved against the row on every
  // layout.
  whole: {
    width: '100%',
  },
})

const stylesOf = themedStyles(({ colors, radii, sizing, spacing }) =>
  StyleSheet.create({
    actions: {
      columnGap: spacing.kansoSm,
      flexDirection: 'row',
      flexWrap: 'wrap',
      rowGap: spacing.kansoLg,
    },
    card: {
      backgroundColor: colors.spotlight,
      borderRadius: radii.kanso3xl,
      gap: spacing.kansoLg,
      minWidth: 0,
      padding: spacing.kansoXl,
    },
    eyebrow: {
      color: colors.onSpotlightMuted,
      flexShrink: 1,
    },
    forced: {
      borderColor: colors.ink,
      borderWidth: FORCED_BORDER,
      padding: spacing.kansoXl - FORCED_BORDER,
    },
    lead: {
      alignItems: 'center',
      backgroundColor: colors.spotlightButton,
      borderRadius: radii.kansoPill,
      flexShrink: 0,
      height: sizing.kansoAvatarLg,
      justifyContent: 'center',
      width: sizing.kansoAvatarLg,
    },
    main: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: LEAD_GAP,
    },
    meta: {
      color: colors.onSpotlightMuted,
    },
    title: {
      color: colors.onSpotlight,
    },
    top: {
      alignItems: 'center',
      columnGap: spacing.kansoSm,
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'space-between',
      rowGap: spacing.kansoXs,
    },
  }),
)

type SpotlightCardActionProps = Omit<
  PressableProps,
  'children' | 'disabled' | 'style'
> & {
  /** The label, which names the button. */
  readonly children?: ReactNode
  /**
   * Draws no press ripple, as Button's does: a press draws its layer flat
   * instead.
   * @default false
   */
  readonly disableRipple?: boolean
  /**
   * An icon before the label, hidden from a screen reader, since the label
   * names the button.
   */
  readonly icon?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * `filled` is the main action, across the card, its label naming the
   * outcome. `tonal` and `outlined` are the two others, side by side below
   * it; one of them alone takes the whole row.
   * @default 'filled'
   */
  readonly variant?: SpotlightCardActionVariant
}

type SpotlightCardActionVariant = 'filled' | 'outlined' | 'tonal'

type SpotlightCardProps = Omit<ViewProps, 'children'> & {
  /** The actions, as `SpotlightCard.Action`: the main one, and up to two more. */
  readonly children?: ReactNode
  /** The line above the title, which counts the queue: "1 of 3". */
  readonly eyebrow?: ReactNode
  /**
   * The item's icon, in the disc before the title, hidden from a screen
   * reader. It takes `on-spotlight-button` and 28dp through `useIconStyle()`.
   */
  readonly icon?: ReactNode
  /**
   * The item the card holds now. When it changes, the eyebrow, the status,
   * the title and the meta line fade in as the next item's, while the card
   * and its actions stay where they are, so the action just pressed keeps
   * focus.
   */
  readonly itemKey?: number | string
  /** The line under the title: what the item is and when it was due. */
  readonly meta?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  /**
   * How late the item is, in words, such as "Late", drawn as a caution Tag.
   * Left out when the item is on time.
   */
  readonly status?: ReactNode
  /**
   * An icon before the status, which the words already say, hidden from a
   * screen reader.
   */
  readonly statusIcon?: ReactNode
  readonly style?: StyleProp<ViewStyle>
  /** The item, as a heading that labels the card. */
  readonly title: ReactNode
}

/**
 * What the card's actions row hands a two-up action: whether the pair is
 * stacked, and where it reports the width its label takes on one line,
 * padding included, or `undefined` once it is gone.
 */
type TwoUp = {
  readonly report: (id: string, width: number | undefined) => void
  readonly stacked: boolean
}

const TwoUpContext = createContext<null | TwoUp>(null)

/**
 * The colours, height and padding an action lays over Button, from the
 * card's roles: the main one in `spotlight-button`, the tonal one in
 * `spotlight-tonal` and the outlined one inside a `spotlight-line` edge, the
 * two at 48dp and 12dp either side; see the header.
 */
function actionStylesOf(
  { colors, sizing, spacing }: ReturnType<typeof useTheme>,
  variant: SpotlightCardActionVariant,
  forced: boolean,
) {
  const ring = forced ? 'Highlight' : colors.onSpotlight
  const forcedEdge = forced ? colors.ink : undefined
  if (variant === 'filled') {
    return {
      color: colors.onSpotlightButton,
      edge: forcedEdge,
      fill: colors.spotlightButton,
      ring,
    }
  }
  const row = {
    color: colors.onSpotlight,
    height: sizing.kansoControlLg,
    inlinePadding: spacing.kansoMd,
    ring,
  }
  return variant === 'tonal'
    ? { ...row, edge: forcedEdge, fill: colors.spotlightTonal }
    : { ...row, edge: forced ? 'ButtonText' : colors.spotlightLine }
}

/**
 * The next item's content, which fades in as the card takes it: keyed by the
 * item, so a new one mounts and fades, at once under reduced motion.
 */
function Entering({
  children,
  style,
}: {
  readonly children: ReactNode
  readonly style: StyleProp<ViewStyle>
}) {
  const { motion } = useTheme()
  const reduceMotion = useReducedMotion()
  const motionMode = useReduceMotion()
  const shown = useSharedValue(reduceMotion ? 1 : 0)
  const fade = useAnimatedStyle(() => {
    'worklet'
    return { opacity: shown.get() }
  })

  useEffect(() => {
    shown.set(
      reduceMotion
        ? 1
        : withTiming(1, {
            duration: motion.durationMedium2,
            easing: Easing.bezier(...motion.easingStandard),
            reduceMotion: motionMode,
          }),
    )
  }, [motion, motionMode, reduceMotion, shown])

  return (
    <Animated.View style={composeStyles<AnimatedStyle<ViewStyle>>(style, fade)}>
      {children}
    </Animated.View>
  )
}

/**
 * The main row, the disc, the title and the meta line, keyed by the item, so
 * its measure of the title is the item's own; see the header.
 */
function MainRow({
  icon,
  meta,
  title,
  titleId,
}: {
  readonly icon: ReactNode
  readonly meta: ReactNode
  readonly title: ReactNode
  readonly titleId: string
}) {
  const theme = useTheme()
  const { colors, sizing } = theme
  const own = stylesOf(theme)
  const voice = useTypeRole('tTitle')
  const body = useTypeRole('tBody')
  const lead = useMemo(
    () => ({ color: colors.onSpotlightButton, size: LEAD_ICON }),
    [colors.onSpotlightButton],
  )
  // The title's runs, measured where the title is text and there is a disc
  // for it to share the row with.
  const runs =
    icon !== undefined &&
    (typeof title === 'string' || typeof title === 'number')
      ? (runsOf(String(title), { softHyphens: Platform.OS !== 'android' }) ??
        [])
      : []
  const [row, setRow] = useState<number>()
  const [widest, setWidest] = useState<number>()
  const [wraps, setWraps] = useState(false)
  const measureRow = useCallback((event: LayoutChangeEvent) => {
    setRow(event.nativeEvent.layout.width)
  }, [])
  const measureRuns = useCallback((event: LayoutChangeEvent) => {
    setWidest(event.nativeEvent.layout.width)
  }, [])
  const countLines = useCallback(
    (event: TextLayoutEvent) => {
      setWraps(event.nativeEvent.lines.length > runs.length)
    },
    [runs.length],
  )
  const measuring = runs.length > 0
  const shown = !measuring || (row !== undefined && widest !== undefined)
  const stacked =
    measuring &&
    row !== undefined &&
    row > 0 &&
    (wraps || (widest ?? 0) > row - sizing.kansoAvatarLg - LEAD_GAP)
  // A run wider than the whole row, which the measure had to break.
  const hyphenate = stacked && wraps
  const unseen = shown ? undefined : styles.unmeasured

  return (
    <Entering
      style={
        stacked ? composeStyles<ViewStyle>(own.main, styles.stacked) : own.main
      }
    >
      {measuring ? (
        <View {...HIDDEN} onLayout={measureRow} style={styles.titleMeasure}>
          <NativeText
            onLayout={measureRuns}
            onTextLayout={countLines}
            style={composeStyles<TextStyle>(voice, own.title, styles.titleRuns)}
          >
            {runs.join('\n')}
          </NativeText>
        </View>
      ) : null}
      {icon === undefined ? null : (
        <View {...HIDDEN} style={composeStyles<ViewStyle>(own.lead, unseen)}>
          <IconStyleContext value={lead}>{icon}</IconStyleContext>
        </View>
      )}
      <View
        style={composeStyles<ViewStyle>(
          styles.text,
          stacked ? styles.textWhole : undefined,
          unseen,
        )}
      >
        <NativeText
          android_hyphenationFrequency={hyphenate ? 'normal' : undefined}
          nativeID={titleId}
          role="heading"
          style={composeStyles<TextStyle>(voice, own.title)}
        >
          {title}
        </NativeText>
        {meta === undefined ? null : (
          <NativeText style={composeStyles<TextStyle>(body, own.meta)}>
            {meta}
          </NativeText>
        )}
      </View>
    </Entering>
  )
}

/**
 * A part's words joined, where every part present is text a screen reader
 * can read off it, and `undefined` otherwise, which leaves the parts to the
 * platform's reading.
 */
function nameOf(parts: readonly ReactNode[]): string | undefined {
  const present = parts.filter((part) => part !== undefined && part !== null)
  const words = present.map((part) => spokenTextOf(part))

  return present.length > 0 && words.every((word) => word !== undefined)
    ? words.join(', ')
    : undefined
}

/**
 * The actions' row, which stacks the two-up pair while either label has no
 * room in half of it; see the header.
 */
function SpotlightActions({ children }: { readonly children: ReactNode }) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const [row, setRow] = useState(0)
  const [widths, setWidths] = useState<Readonly<Record<string, number>>>({})
  const report = useCallback((id: string, width: number | undefined) => {
    setWidths((known) => {
      if (known[id] === width) {
        return known
      }
      const next = { ...known }
      if (width === undefined) {
        // oxlint-disable-next-line typescript/no-dynamic-delete -- a copy, keyed by the action's own id
        delete next[id]
      } else {
        next[id] = width
      }
      return next
    })
  }, [])
  const half = (row - theme.spacing.kansoSm) / 2
  const stacked = row > 0 && Object.values(widths).some((width) => width > half)
  const twoUp = useMemo(() => ({ report, stacked }), [report, stacked])
  const measure = useCallback((event: LayoutChangeEvent) => {
    setRow(event.nativeEvent.layout.width)
  }, [])

  return (
    <TwoUpContext value={twoUp}>
      <View onLayout={measure} style={own.actions}>
        {children}
      </View>
    </TwoUpContext>
  )
}

/**
 * Kanso's spotlight card: the one thing that needs the person now, with the
 * actions that resolve it. A screen holds one at most, at its top.
 *
 * ```tsx
 * <SpotlightCard
 *   eyebrow="1 of 3"
 *   meta="Supporting line"
 *   status="Late"
 *   title="Headline"
 * >
 *   <SpotlightCard.Action>First action</SpotlightCard.Action>
 *   <SpotlightCard.Action variant="tonal">Second action</SpotlightCard.Action>
 *   <SpotlightCard.Action variant="outlined">Third action</SpotlightCard.Action>
 * </SpotlightCard>
 * ```
 *
 * The title is a heading, and the actions are `SpotlightCard.Action`
 * buttons, in the order they are read and moved through. When the person
 * acts, the next item takes the card: give it an `itemKey` per item, and the
 * eyebrow the new count. The text fades in as the next item's and the
 * actions stay, so focus stays on the action pressed.
 *
 * A card fills the column it sits in, as any view does. `style`, `ref` and
 * `testID` land on the card's own view.
 */
function SpotlightCard({
  children,
  eyebrow,
  icon,
  itemKey,
  meta,
  status,
  statusIcon,
  style,
  title,
  ...props
}: SpotlightCardProps) {
  const theme = useTheme()
  const { colors, typography } = theme
  const own = stylesOf(theme)
  const forced = useForcedColors()
  const titleId = useId()
  const label = useTypeRole('tLabel')
  // The eyebrow at `t-label`'s size and Kanso's 600, in that weight's face.
  const strong = useWeightFace('tLabel', typography.weightSemibold)
  const ground = useMemo(
    () => ({
      fill: colors.spotlight,
      mark: { count: colors.spotlight, fill: colors.onSpotlight },
    }),
    [colors.onSpotlight, colors.spotlight],
  )
  // The two rows that fade are siblings, so each takes its own key from the
  // item's.
  const keyOf = (row: string) =>
    itemKey === undefined ? row : `${row}:${String(itemKey)}`
  // The top row is one stop for a screen reader where both its parts are
  // text it can read.
  const topName = nameOf([eyebrow, status])
  const hasTop = eyebrow !== undefined || status !== undefined

  return (
    <GroundContext value={ground}>
      <View
        {...(Platform.OS === 'web'
          ? {
              // A caller's own name for the region wins over the title, as
              // on web.
              'aria-labelledby':
                props['aria-label'] === undefined ? titleId : undefined,
              role: 'region' as const,
            }
          : undefined)}
        {...props}
        style={composeStyles<ViewStyle>(
          own.card,
          forced ? own.forced : undefined,
          style,
        )}
      >
        {hasTop ? (
          <Entering key={keyOf('top')} style={undefined}>
            <View
              accessible={topName !== undefined}
              aria-label={topName}
              style={
                eyebrow === undefined
                  ? composeStyles<ViewStyle>(own.top, styles.topEnd)
                  : own.top
              }
            >
              {eyebrow === undefined ? null : (
                <NativeText
                  style={composeStyles<TextStyle>(label, strong, own.eyebrow)}
                >
                  {eyebrow}
                </NativeText>
              )}
              {status === undefined ? null : (
                <Tag icon={statusIcon} tone="caution">
                  {status}
                </Tag>
              )}
            </View>
          </Entering>
        ) : null}
        <MainRow
          icon={icon}
          key={keyOf('main')}
          meta={meta}
          title={title}
          titleId={titleId}
        />
        {children === undefined ? null : (
          <SpotlightActions>{children}</SpotlightActions>
        )}
      </View>
    </GroundContext>
  )
}

/**
 * One of the card's actions: a Button, named by its label, drawn in the
 * card's colours. The main one is `filled`; `tonal` and `outlined` share the
 * row below it.
 */
function SpotlightCardAction({
  children,
  icon,
  variant = 'filled',
  ...rest
}: SpotlightCardActionProps) {
  // Kanso's card draws no disabled or pending action, and the types refuse
  // both. A caller passing one anyway, through a spread or a cast, gets an
  // action that still works rather than one inert while drawn enabled.
  const {
    isDisabled: _isDisabled,
    isPending: _isPending,
    ...props
  } = rest as typeof rest & {
    readonly isDisabled?: boolean
    readonly isPending?: boolean
  }
  const theme = useTheme()
  const forced = useForcedColors()
  const own = useMemo(
    () => actionStylesOf(theme, variant, forced),
    [forced, theme, variant],
  )
  const hiddenIcon = useMemo(
    () => (icon === undefined ? undefined : <View {...HIDDEN}>{icon}</View>),
    [icon],
  )
  const button = (
    <ButtonGroupItemContext value={null}>
      <ButtonStylesContext value={own}>
        <Button
          {...props}
          icon={hiddenIcon}
          size={variant === 'filled' ? 'lg' : 'md'}
          variant={variant}
        >
          {children}
        </Button>
      </ButtonStylesContext>
    </ButtonGroupItemContext>
  )

  return variant === 'filled' ? (
    <View style={styles.whole}>{button}</View>
  ) : (
    <TwoUpSlot hasIcon={icon !== undefined} label={children}>
      {button}
    </TwoUpSlot>
  )
}

/**
 * A two-up action's slot: half the row beside the other, or the whole row
 * alone or stacked, holding the measure of its label on one line.
 */
function TwoUpSlot({
  children,
  hasIcon,
  label,
}: {
  readonly children: ReactNode
  readonly hasIcon: boolean
  readonly label: ReactNode
}) {
  const theme = useTheme()
  const twoUp = use(TwoUpContext)
  const id = useId()
  const role = useTypeRole('tLabelStrong')
  const { sizing, spacing } = theme
  const report = twoUp?.report
  // The label's padding either side, and the icon and its gap before it.
  const extra =
    2 * spacing.kansoMd + (hasIcon ? sizing.kansoIconMd + spacing.kansoSm : 0)
  const measure = useCallback(
    (event: LayoutChangeEvent) => {
      report?.(id, event.nativeEvent.layout.width + extra)
    },
    [extra, id, report],
  )

  useEffect(
    () => () => {
      report?.(id, undefined)
    },
    [id, report],
  )

  return (
    <View
      style={twoUp === null || twoUp.stacked ? styles.slotWhole : styles.slot}
    >
      {children}
      <View {...HIDDEN} style={styles.measure}>
        <NativeText numberOfLines={1} onLayout={measure} style={role}>
          {label}
        </NativeText>
      </View>
    </View>
  )
}

SpotlightCard.Action = SpotlightCardAction

export type {
  SpotlightCardActionProps,
  SpotlightCardActionVariant,
  SpotlightCardProps,
}

export { SpotlightCard, SpotlightCardAction }
