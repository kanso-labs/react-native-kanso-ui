import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'

import { Children } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'

import type { IconStyle } from '../../glyphs/icon-style'

import { warnDeprecated } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { IconStyleContext } from '../../glyphs/icon-style'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole, useWeightFace } from '../../typography/roles'

// A tag states something about what it sits beside, such as a status, a count
// or an attribute, and is never itself the thing you press. That is the whole
// line between this and Chip: a chip is a two-state button, so reaching for
// one to draw a read-only label puts a control in the accessibility tree that
// nothing can operate. The view takes no press and no role.
//
// It is Kanso's status pill, the word form of its Badge page, as kanso-ui's
// Tag draws it: a 26dp pill, 10dp either side of one to three words at 12/16
// and weight 700, with an optional 16dp icon before them, tucked 2dp into the
// padding. The page's 26dp and 10dp are its own, between the sizing and
// spacing scales' steps, so they are literals here as on web. It has no
// pressed, hover or focus state: it changes with the data, and each state is
// a different word, so colour is never the only cue.
//
// Tabular figures are unconditional, for the same reason Currency sets them:
// a column of tags holding times or counts wobbles on proportional digits.
// Text that carries no digits is unaffected.
//
// The tones follow the Badge page's names. `accent` is the solid product
// colour, which Kanso keeps for the one thing happening now, and
// `accent-soft` its quiet container. Avatar's page names its soft fill
// `accent`, so the same word draws differently on the two components.
//
// The `dashed` variant is the tag for what is not settled yet: no fill, a 1dp
// dashed `outline` border and `ink` words, at the filled tag's height, width
// and type, with a glyph that says how it is unsettled, a cloud for not sent
// or a clock for not joined. It reads by its outline and its glyph, never by
// colour, so it takes the `neutral` tone alone and the types refuse any
// other; a tone that reaches it anyway, from plain JavaScript or a cast, is
// drawn as `neutral`, as on web, where the variant sets `ink` over any tone.
// A state that needs a look is the `caution` tone with a glyph
// instead, and the two sit side by side. The border comes out of the
// padding, 9dp beside it and 4dp above and below, so a dashed tag is as wide
// and as tall as a filled one with the same words.
//
// Material Design's `primary` tone and `outlined` variant are deprecated, as
// on web. They draw the `accent-soft` tone and the filled tag, and say so once
// in development.
//
// A tag labels something else, so it is never what makes a row wrap or
// shrink: `flexShrink: 0` holds its width. Its words stay on one line while
// the tag fits what holds it. Web keeps them on one line whatever happens; a
// device's text size can make one tag wider than a phone's column, and there
// the words wrap inside the pill rather than being cut off, so a state is
// never read in part.
//
// Under forced colours on the web the fill is painted over, so the pill draws
// a 1dp border in `ink`, which the mode recolours, as web's draws one in
// `CanvasText`. Unlike web's, which keeps its padding beside the border and
// grows 2dp wider, it gives the border's width back out of the padding, so a
// tag keeps its size whatever the mode. A dashed tag keeps its border dashed
// there, so it stays apart from a filled one in that mode too. iOS and
// Android have no such mode.
//
// A line of `t-caption` is 16dp, so 5dp above and below it makes the 26dp
// pill: one line is exactly 26dp, and words that wrap or a large text size
// keep the same 5dp between them and the fill's edge.

// Kanso's pill, its own measures between the scales' steps; see the header.
const HEIGHT = 26
const BLOCK_PADDING = 5
const INLINE_PADDING = 10
// How far the icon is tucked into the padding before it.
const ICON_TUCK = 2
const FORCED_BORDER = 1
// The dashed tag's border, given back out of the padding as the forced one is.
const DASHED_BORDER = 1

const styles = StyleSheet.create({
  label: {
    flexShrink: 1,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0,
  },
})

const stylesOf = themedStyles(({ colors, radii, sizing, spacing }) =>
  StyleSheet.create({
    base: {
      alignItems: 'center',
      borderRadius: radii.kansoPill,
      flexDirection: 'row',
      flexShrink: 0,
      gap: spacing.kansoXs,
      maxWidth: '100%',
      minHeight: HEIGHT,
      paddingHorizontal: INLINE_PADDING,
      paddingVertical: BLOCK_PADDING,
    },
    // What is not settled yet: an outline and no fill. Applied after the
    // tone, so its transparent fill wins over the neutral container.
    dashed: {
      backgroundColor: 'transparent',
      borderColor: colors.outline,
      borderStyle: 'dashed',
      borderWidth: DASHED_BORDER,
      paddingHorizontal: INLINE_PADDING - DASHED_BORDER,
      paddingVertical: BLOCK_PADDING - DASHED_BORDER,
    },
    forced: {
      borderColor: colors.ink,
      borderWidth: FORCED_BORDER,
      paddingHorizontal: INLINE_PADDING - FORCED_BORDER,
      paddingVertical: BLOCK_PADDING - FORCED_BORDER,
    },
    // Its own slot, Kanso's small icon square as web's 16 by 16 box is, so
    // an icon of any size lines up on the label's middle, tucked into the
    // padding before it.
    icon: {
      alignItems: 'center',
      flexShrink: 0,
      height: sizing.kansoIconSm,
      justifyContent: 'center',
      marginStart: -ICON_TUCK,
      width: sizing.kansoIconSm,
    },
  }),
)

// Each tone is a soft container under its own on-colour, apart from two:
// `neutral`, the plain `container` under `ink`, which states without
// ranking, and `accent`, the product colour itself under `on-accent`.
// `positive` and `negative` are the pair Currency and Figure use; `caution`
// is late or needs attention; `critical` is for errors alone, so money over
// budget, `negative`, never reads as a broken field.
const tonesOf = themedStyles(
  ({ colors }): Readonly<Record<DrawnTone, ToneStyles>> => ({
    accent: toneOf(colors.accent, colors.onAccent),
    'accent-soft': toneOf(colors.accentSoft, colors.onAccentSoft),
    caution: toneOf(colors.cautionSoft, colors.onCautionSoft),
    critical: toneOf(colors.criticalSoft, colors.onCriticalSoft),
    negative: toneOf(colors.negativeSoft, colors.onNegativeSoft),
    neutral: toneOf(colors.container, colors.ink),
    positive: toneOf(colors.positiveSoft, colors.onPositiveSoft),
  }),
)

// The tones a tag draws: every tone but the deprecated `primary`, which draws
// `accent-soft`.
type DrawnTone = Exclude<TagTone, 'primary'>

// What every tag takes, whichever look it has. Shared through one type, so
// the props table describes each prop once.
type TagBaseProps = ViewProps & {
  /**
   * What the tag says. A string or a number is drawn as its words, and runs
   * of them as one label; anything else is drawn as given, handed the tag's
   * colour and size through `useIconStyle()`.
   */
  readonly children?: ReactNode
  /**
   * An icon before the words, which the words already say: hidden from a
   * screen reader. It takes the tag's colour and Kanso's small icon size,
   * 16dp, through `useIconStyle()`. A dashed tag wants one, to say how it is
   * not settled: a cloud for not sent, a clock for not joined.
   */
  readonly icon?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
}

// The dashed tag, whose tone is `neutral` alone.
type TagDashedProps = {
  readonly tone?: 'neutral'
  readonly variant: 'dashed'
}

// The filled tag, in any tone.
type TagFilledProps = {
  /**
   * Which state the tag names. `neutral` states without ranking, an
   * attribute; `accent` spends the product colour, and is for "Now" alone;
   * `accent-soft` is its quiet fill, for what comes next; `positive` is done,
   * or money coming in; `caution` is late, or needs attention; `negative` is
   * money over budget; `critical` is an error.
   *
   * Avatar's `accent` is drawn soft, as its own page names it: the soft tag
   * is `accent-soft` here.
   *
   * `primary` is deprecated, draws `accent-soft`, and warns once in
   * development.
   * @default 'neutral'
   */
  readonly tone?: TagTone
  /**
   * How the tag is drawn. `filled` is the tone's container; `dashed` is an
   * outline with no fill, for what is not settled yet, something not sent or
   * not joined, with a glyph that says how, beside the `caution` tone and a
   * glyph for what needs a look. A dashed tag takes the `neutral` tone alone,
   * since it reads by its outline and glyph rather than by colour.
   *
   * `outlined` is deprecated, draws the filled tag, and warns once in
   * development.
   * @default 'filled'
   */
  readonly variant?: Exclude<TagVariant, 'dashed'>
}

type TagProps = TagBaseProps & (TagDashedProps | TagFilledProps)

type TagTone =
  | 'accent'
  | 'accent-soft'
  | 'caution'
  | 'critical'
  | 'negative'
  | 'neutral'
  | 'positive'
  | 'primary'

type TagVariant = 'dashed' | 'filled' | 'outlined'

/** One tone's styles: the fill, the words' colour, and that colour alone. */
type ToneStyles = {
  readonly container: ViewStyle
  readonly content: string
  readonly label: TextStyle
}

/**
 * The children in order, with each run of strings and numbers drawn as one
 * label, so `{count} items` is one Text rather than three. A React Native
 * string has to sit inside a Text, and anything else is drawn as given. A
 * label is keyed by where it falls among what is drawn, which a render of the
 * same children always repeats.
 */
function contentOf(
  children: ReactNode,
  label: StyleProp<TextStyle>,
): ReactNode[] {
  const content: ReactNode[] = []
  let text: string | undefined

  const flush = () => {
    if (text !== undefined) {
      content.push(
        <NativeText key={`label-${String(content.length)}`} style={label}>
          {text}
        </NativeText>,
      )
      text = undefined
    }
  }

  for (const child of Children.toArray(children)) {
    if (
      typeof child === 'string' ||
      typeof child === 'number' ||
      typeof child === 'bigint'
    ) {
      text = (text ?? '') + String(child)
    } else {
      flush()
      content.push(child)
    }
  }
  flush()

  return content
}

/**
 * The colour and size the tag hands an icon. Built by a call rather than
 * written inline, which is what react-perf's jsx-no-new-object-as-prop is
 * after; the React Compiler memoises the result on its inputs.
 */
function iconStyleOf(color: string, size: number): IconStyle {
  return { color, size }
}

/**
 * A short, read-only label attached to something else, Kanso's status pill:
 * "Done", "Late", "Label". It takes no press and no role, so put it after
 * the title it describes, which is the order a screen reader reads them in.
 * For a label that can be selected, reach for Chip; for a count on an icon,
 * Badge.
 *
 * ```tsx
 * <Tag icon={<ClockGlyph />} tone="caution">
 *   Late
 * </Tag>
 * <Tag icon={<CloudUploadGlyph />} variant="dashed">
 *   Not sent yet
 * </Tag>
 * ```
 *
 * The words are set at 12/16 and weight 700 in tabular figures, on one line
 * while the tag fits what holds it. A screen reader reads them where the tag
 * sits, and leaves the icon out.
 *
 * Like any view, a tag stretches across a column it sits in on its own, so a
 * call site placing one there sets `alignSelf`. A row slot, such as
 * ListItem's trailing one, already holds it at its own width.
 *
 * `style`, `ref` and `testID` land on the `View`, and a `style` there applies
 * over the tag's own.
 */
function Tag({
  children,
  icon,
  style,
  tone = 'neutral',
  variant = 'filled',
  ...props
}: TagProps) {
  if (tone === 'primary') {
    warnDeprecated(
      'Tag',
      'tone="primary"',
      'draws tone="accent-soft". Use tone="accent-soft"',
    )
  }
  if (variant === 'outlined') {
    warnDeprecated(
      'Tag',
      'variant="outlined"',
      'draws the filled tag. Leave variant out',
    )
  }
  const theme = useTheme()
  const role = useTypeRole('tCaption')
  const bold = useWeightFace('tCaption', theme.typography.weightBold)
  const forced = useForcedColors()
  const own = stylesOf(theme)
  const toned =
    tonesOf(theme)[
      variant === 'dashed'
        ? 'neutral'
        : tone === 'primary'
          ? 'accent-soft'
          : tone
    ]
  const iconStyle = iconStyleOf(toned.content, theme.sizing.kansoIconSm)

  return (
    <View
      {...props}
      style={composeStyles<ViewStyle>(
        own.base,
        toned.container,
        variant === 'dashed' ? own.dashed : undefined,
        forced ? own.forced : undefined,
        style,
      )}
    >
      <IconStyleContext value={iconStyle}>
        {icon === undefined || icon === null ? null : (
          <View
            accessibilityElementsHidden
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            style={own.icon}
          >
            {icon}
          </View>
        )}
        {contentOf(
          children,
          composeStyles<TextStyle>(role, bold, styles.label, toned.label),
        )}
      </IconStyleContext>
    </View>
  )
}

/** One tone's styles, from its fill and the colour of what is on it. */
function toneOf(background: string, content: string): ToneStyles {
  return {
    content,
    ...StyleSheet.create({
      container: { backgroundColor: background },
      label: { color: content },
    }),
  }
}

export type { TagProps, TagTone, TagVariant }

export { Tag }
