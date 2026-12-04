import type { ComponentRef, ReactNode, Ref } from 'react'
import type { TextStyle, ViewProps, ViewStyle } from 'react-native'

import { use } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'

import { useForcedColors } from '../../field/contrast'
import { SeparatorOrientationContext } from '../../separator'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle } from '../../typography/roles'

// Kanso's Divider page, as kanso-ui's Separator draws it: a 1dp hairline of
// `divider`, the full width of its container, with no margin. The hairline
// is decoration and never the only boundary of a control, which takes
// `outline`, so it needs no 3:1 against the paper. Kanso's rows draw their
// own hairline between them; a separator is for a break between two groups
// inside one block, such as the parts of a total and its result.
//
// Given a `label`, it is the page's now line instead, `k-now`: the label in
// a 26dp `accent` pill, in `on-accent` at 12/16 and weight 700, then a 2dp
// `accent` rule filling the rest of the row, 12dp after it, in a row at
// least 36dp tall. It marks the current time between the last entry before
// it and the first after it in a list ordered by time, once per list. It is
// text rather than a separator to a screen reader, as the page asks: the
// label is read in its place, and the rule beside it is hidden. It does not
// move on its own, and steps without animation when the call site moves it,
// so reduced motion needs nothing of it. The label is one text, so a time
// nested in it in React Native's own `Text`,
// `Now · <NativeText>14:32</NativeText>`, keeps the space before it and
// takes the pill's colour and type, as a `<time>` inside web's label does.
// The library's `Text` sets its own colour and type role, as web's does, so
// nested here it would draw `on-surface` on the `accent` pill, which is 1:1
// in the library's own schemes.
//
// It is as wide as its container, as the hairline is. Kanso's preview puts
// it in an inset list, so in a card or a list whose rows sit 16dp in, give
// it `inset="both"` and its pill lines up with the rows' content.
//
// Drawn as a filled 1dp view rather than as a border, so the rule is the view
// itself, which flex `gap` and anything measuring it can see.
//
// A rule has no length of its own. `alignSelf: 'stretch'` takes it from the
// parent's cross axis: a horizontal rule spans a column, which is what a
// `View` is by default, and a vertical one spans a row. A rule between two
// rows should match whatever they turn out to be rather than being told a
// length at the call site, and in a parent running the same way as the rule
// it has none, which is the documented cost.
//
// Three forms of inset: full width, held 16dp off the leading end, as
// Kanso's inset list starts its rows and hairlines, and held 16dp off both
// ends. Material Design's divider page names the last two "inset" and
// "middle-inset"; the prop says `start` and `both`, as on web, since the two
// words say which ends move. The inset is a margin on
// the axis the rule runs along, which shortens a stretched rule rather than
// pushing it out of its parent. A horizontal rule's is `marginStart`, which
// React Native puts on the right under right-to-left.
const styles = StyleSheet.create({
  horizontal: {
    alignSelf: 'stretch',
    flexShrink: 0,
    height: 1,
  },
  vertical: {
    alignSelf: 'stretch',
    flexShrink: 0,
    width: 1,
  },
})

// The now line's own figures, from Kanso's page: the pill 26dp tall with
// 10dp either side of its label, the rule 2dp thick with a 1dp corner, and
// the row at least 36dp. None is a step of a scale.
const NOW_PILL = 26
const NOW_PILL_INSET = 10
const NOW_RULE = 2
const NOW_RULE_CORNER = 1
const NOW_ROW = 36
const NOW_WEIGHT = 700

const fillOf = themedStyles(({ colors }) =>
  StyleSheet.create({
    // The hairline under forced colours on the web, where the fill is
    // painted over and a border is kept, as web's hairline draws one. The
    // view is as thick as the border, so the border is the whole of it, and
    // the mode recolours it.
    forcedHorizontal: { borderColor: colors.ink, borderTopWidth: 1 },
    forcedVertical: { borderColor: colors.ink, borderStartWidth: 1 },
    rule: { backgroundColor: colors.divider },
  }),
)

const nowStylesOf = themedStyles(({ colors, radii, spacing, typography }) =>
  StyleSheet.create({
    // The pill and the rule under forced colours on the web, where their
    // fills are painted over and a border is kept, as web's now line draws
    // them: a 1dp border round the pill, and the rule as a 2dp border, the
    // whole of its thickness. The mode recolours both.
    forcedLabel: { borderColor: colors.onAccent, borderWidth: 1 },
    forcedRule: { borderColor: colors.accent, borderTopWidth: NOW_RULE },
    // The label's pill, Kanso's accent pill.
    label: {
      alignItems: 'center',
      backgroundColor: colors.accent,
      borderRadius: radii.kansoPill,
      flexShrink: 0,
      justifyContent: 'center',
      minHeight: NOW_PILL,
      paddingHorizontal: NOW_PILL_INSET,
    },
    // The row: the label, then the rule, 12dp apart, the rule centred on the
    // label.
    row: {
      alignItems: 'center',
      alignSelf: 'stretch',
      flexDirection: 'row',
      gap: spacing.kansoMd,
      minHeight: NOW_ROW,
    },
    // The 2dp accent rule across the rest of the row.
    rule: {
      backgroundColor: colors.accent,
      borderRadius: NOW_RULE_CORNER,
      flexGrow: 1,
      height: NOW_RULE,
    },
    // The label's text, `t-caption`'s 12/16 at weight 700, in `on-accent`.
    text: {
      color: colors.onAccent,
      fontSize: typography.tCaptionSize,
      fontWeight: '700',
      letterSpacing: 0,
      lineHeight: typography.tCaptionLineHeight,
    },
  }),
)

// Kanso's 16dp, on the axis the rule runs along.
const insetsOf = themedStyles(({ spacing }) => ({
  horizontal: StyleSheet.create({
    both: { marginEnd: spacing.kansoLg, marginStart: spacing.kansoLg },
    none: {},
    start: { marginStart: spacing.kansoLg },
  }),
  vertical: StyleSheet.create({
    both: { marginBottom: spacing.kansoLg, marginTop: spacing.kansoLg },
    none: {},
    start: { marginTop: spacing.kansoLg },
  }),
}))

// React Native Web writes `aria-orientation` onto the element, which React
// Native's types do not name. A horizontal rule needs none, since that is the
// separator role's own default.
const VERTICAL: { readonly 'aria-orientation': 'vertical' } = {
  'aria-orientation': 'vertical',
}

type SeparatorInset = 'both' | 'none' | 'start'

type SeparatorProps = ViewProps & {
  /**
   * How far the rule is held off the ends it runs between. `start` holds it
   * 16dp off the leading end, where Kanso's inset list starts its rows;
   * `both` holds it off each end. The inset follows the writing direction
   * rather than a fixed side.
   * @default 'none'
   */
  readonly inset?: SeparatorInset
  /**
   * Draws Kanso's now line in place of the hairline: this label in an
   * accent pill, "Now · 14:32", then a 2dp accent rule across the rest of
   * the row. It marks the current time in a list ordered by time, between
   * the last entry before it and the first after it, once per list. A
   * screen reader reads the label in its place, and is not told of a
   * separator. Horizontal only, since the label is what it says.
   *
   * Write it as a string, or nest React Native's own `Text`, which takes
   * the pill's `on-accent` and its type. The library's `Text` sets a colour
   * and a type role of its own, so nested here it draws `on-surface` on the
   * `accent` pill, where it cannot be read.
   */
  readonly label?: ReactNode
  /**
   * Which way the rule runs. A rule takes its length from its parent: a
   * horizontal one spans a column, and a vertical one a row. Inside a
   * `Toolbar` it runs across the bar unless this says otherwise.
   * @default 'horizontal'
   */
  readonly orientation?: 'horizontal' | 'vertical'
  readonly ref?: Ref<ComponentRef<typeof View>>
}

/**
 * A 1dp hairline between groups, in the divider colour, carrying the
 * separator role: between two parts of one block, across a toolbar's
 * direction among its controls, and between groups of a menu's items. Given
 * a `label`, Kanso's now line, which marks the current time in a list
 * ordered by time.
 *
 * ```tsx
 * <Stack gap="none">
 *   <Text>First item</Text>
 *   <Separator inset="start" />
 *   <Text>Second item</Text>
 * </Stack>
 * ```
 *
 * `inset` holds the rule off the ends it runs between, `start` off the
 * leading one and `both` off each, which lines it up with the text of rows
 * held 16dp in rather than with the container's edge.
 *
 * ```tsx
 * import { Text as NativeText } from 'react-native'
 *
 * <Separator inset="both" label={<>Now · <NativeText>14:32</NativeText></>} />
 * ```
 *
 * The time is in React Native's own `Text`, which takes the pill's colour
 * and type, where the library's `Text` above would set its own.
 *
 * Under forced colours on the web, as Windows High Contrast sets them, the
 * hairline, the pill and the rule are drawn as borders, which the mode keeps
 * where it paints over a fill; neither iOS nor Android forces colours.
 * `style`, `ref` and `testID` land on the `View`, and a `style` there applies
 * over the rule's own.
 */
function Separator({
  inset = 'none',
  label,
  orientation: own,
  style,
  ...props
}: SeparatorProps) {
  const theme = useTheme()
  const provided = use(SeparatorOrientationContext)
  const orientation = own ?? provided ?? 'horizontal'
  const forced = useForcedColors()
  const face = familyStyle(
    useFontFamily(theme.typography.fontFamilyPlain, NOW_WEIGHT),
  )

  if (label !== undefined && label !== null && label !== false) {
    const now = nowStylesOf(theme)

    return (
      <View
        {...props}
        style={composeStyles<ViewStyle>(
          now.row,
          insetsOf(theme).horizontal[inset],
          style,
        )}
      >
        <View
          style={composeStyles<ViewStyle>(
            now.label,
            forced ? now.forcedLabel : undefined,
          )}
        >
          {/* One text, so a time nested in the label keeps the space
              before it. */}
          <NativeText style={composeStyles<TextStyle>(face, now.text)}>
            {label}
          </NativeText>
        </View>
        <View
          aria-hidden
          style={composeStyles<ViewStyle>(
            now.rule,
            forced ? now.forcedRule : undefined,
          )}
        />
      </View>
    )
  }

  return (
    <View
      role="separator"
      {...(orientation === 'vertical' ? VERTICAL : undefined)}
      {...props}
      style={composeStyles<ViewStyle>(
        styles[orientation],
        fillOf(theme).rule,
        forced
          ? fillOf(theme)[
              orientation === 'vertical' ? 'forcedVertical' : 'forcedHorizontal'
            ]
          : undefined,
        insetsOf(theme)[orientation][inset],
        style,
      )}
    />
  )
}

export type { SeparatorInset, SeparatorProps }

export { Separator }
