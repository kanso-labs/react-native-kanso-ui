import type { ComponentRef, ReactNode, Ref } from 'react'
import type { TextStyle, ViewProps, ViewStyle } from 'react-native'

import { use } from 'react'
import { Text as NativeText, View } from 'react-native'

import { BadgeInFlowContext } from '../../badge'
import { useForcedColors } from '../../field/contrast'
import { GroundContext } from '../../ground'
import { useLocaleOf } from '../../i18n/provider'
import { formatCount } from '../../number/count'
import { useTheme } from '../../theme/scope'
import { composeStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { familyStyle } from '../../typography/roles'
import { COUNT_WEIGHT, ringOf, styles, stylesOf } from './styles'

// Kanso's count, drawn on the corner of an icon, and a dot for a badge with
// nothing to count, as kanso-ui's Badge draws them. Kanso's Badge page gives
// the count, `k-badge--count`: an `ink` pill 20dp tall and at least as wide,
// 6dp either side of a number in the plain face at 11/16 and weight 700, in
// `on-ink`, round for one digit, capped with a plus, as "999+". The page has
// no dot, so the dot is the count's ink at Material Design's 6dp, the size it
// had, which fills the icon's top trailing 6dp square.
//
// The badge wraps what it is drawn on, usually an icon, and places the mark
// against that view's box. The count's top edge sits 2dp above the icon's
// and its leading edge 12dp in from the icon's trailing one, where Material
// Design's large badge put them, so it stays inside a navigation
// destination's pill, and it grows toward the end as its number lengthens.
// Both marks are placed from the `end` edge, so they stay on the trailing
// corner under right-to-left.
//
// Each mark over an icon wears a 2dp ring, as Kanso's avatar stack does, so
// an `ink` mark stays apart from the icon it overlaps. The ring is the colour
// of the fill the badge sits on. Web reads it from `--kui-color-ring`, which
// each container sets to its fill; a style does not cascade here, so the
// ring takes the fill of the ground the container around it provides
// through src/ground, and the theme's `ring`, which is `paper`, where none
// does. The containers that provide one are a Card, a selected List or Table
// row, NavigationBar, the rail and NavigationPane, Toolbar, and every
// overlay surface: Dialog, Sheet, Menu, Select, ComboBox, Popover,
// SearchView and the pickers' surface. A mark in the flow, standing in a
// line or placed there by a navigation destination, wears none, since
// nothing is under it.
//
// A ground also carries the mark's colours, for a ground an `ink` mark would
// sink into, and the rule is the web library's: anything that sets the ring
// to a fill of its own also sets the mark back to its own `ink` and
// `on-ink`. src/ground's `Ground` does both at once, since it hands on a
// fill and nothing else. A context reaches through a `Modal`, so a Dialog
// or a Sheet opened from inside a container would otherwise draw its badges
// in the container's colours rather than its own.
//
// Given nothing to wrap, the badge is the mark alone, standing in the line
// rather than over a corner. That is the form the tabs page draws after a
// label with no icon above it, and the form Kanso's page draws after a
// title, "Label 3".
//
// The mark is hidden from a screen reader. A count read on its own is a
// number with no subject, and Kanso's page asks for the words that say what
// it counts: on a control, they belong in the control's name, where a reader
// meets it with what it counts, "First item, 3 new". A badge standing in a
// line of text takes them as `label`, "3 new", which is read in the mark's
// place and drawn nowhere.
//
// The count is set apart from the text before it by a space drawn out of the
// flow. Under React Native Web the count is still text inside the control,
// and with nothing between them a label and its count ran together as
// "Second item3", a word in no name: what axe's label-in-name check fails,
// and not what a speech-input user would say. Web draws the count as
// generated content instead, which a style here has no counterpart for.

type BadgeProps = Omit<ViewProps, 'children'> & {
  /**
   * What the badge is drawn on, usually an icon at 24dp. Left out, the badge
   * is the mark alone, standing in the line after what comes before it.
   */
  readonly children?: ReactNode
  /**
   * The number to show, which draws Kanso's count. Left out, the badge is
   * the 6dp dot, which flags without counting. A count of 0 still draws, so
   * leave the badge out when there is nothing to count.
   */
  readonly count?: number | undefined
  /**
   * What a screen reader hears in the mark's place, which stays hidden: the
   * count with the words that say what it counts, "3 new". It is drawn
   * nowhere. Give it to a badge standing in a line of text, after the title
   * it counts for. On a control's icon leave it out, and put the count in
   * the control's own name instead, "Label, 3 new", so the name a
   * speech-input user says is the name the control has.
   */
  readonly label?: string
  /**
   * The largest count drawn as itself. Above it the badge reads `max` and a
   * plus, 999+ at the default.
   * @default 999
   */
  readonly max?: number
  readonly ref?: Ref<ComponentRef<typeof View>>
}

/**
 * A badge on the top trailing corner of what it wraps, usually an icon: the
 * dot, or with `count` Kanso's ink count. The mark is hidden from a screen
 * reader, so put what it says in the name of the control it sits on, or,
 * for a badge standing in a line of text, in `label`.
 *
 * ```tsx
 * <IconButton aria-label="Label, 3 new">
 *   <Badge count={3}>{icon}</Badge>
 * </IconButton>
 * ```
 *
 * Given no children, the mark stands alone in the line, as a tab draws it
 * after its label:
 *
 * ```tsx
 * <View style={{ flexDirection: 'row', gap: 8 }}>
 *   <Text>Label</Text>
 *   <Badge count={3} label="3 new" />
 * </View>
 * ```
 *
 * The count is written in the digits of the `I18nProvider`'s locale, or the
 * device's outside one. The ring round a mark over an icon is the colour of
 * the fill it sits on: the fill of a Card, a selected List or Table row, a
 * navigation bar, rail or pane, a Toolbar or an overlay surface around it,
 * and the theme's `ring`, which is `paper`, elsewhere. Each of those also
 * sets the mark back to its own `ink` and `on-ink`, wherever it renders, so
 * a badge in an overlay opened from inside a container takes the overlay's
 * ring, not the container's.
 *
 * `style`, `ref` and `testID` land on the view wrapping what the badge is
 * drawn on, and a `style` there applies over the badge's own. Like any view,
 * it stretches across a column it sits in on its own, which moves the mark
 * to the column's edge, so a call site placing one there sets `alignSelf`.
 */
function Badge({
  children,
  count,
  label: spoken,
  max = 999,
  style,
  ...props
}: BadgeProps) {
  const theme = useTheme()
  const own = stylesOf(theme)
  const face = familyStyle(
    useFontFamily(theme.typography.fontFamilyPlain, COUNT_WEIGHT),
  )
  const locale = useLocaleOf(undefined)
  const inFlow = use(BadgeInFlowContext)
  const ground = use(GroundContext)
  const ring = ground?.fill ?? theme.colors.ring
  const tint = ground?.mark
  const forced = useForcedColors()
  const label = count === undefined ? undefined : countOf(count, max, locale)
  const alone = children === undefined || children === null
  // A mark in the line, or placed in the flow beside its icon, has nothing
  // under it, so it wears no ring.
  const ringless = alone || (label !== undefined && inFlow)

  const over = label !== undefined && !alone && !inFlow
  const mark = (
    <View
      aria-hidden
      style={composeStyles<ViewStyle>(
        own.mark,
        label === undefined
          ? [styles.small, alone ? styles.alone : styles.smallOver]
          : [
              own.large,
              alone ? styles.alone : inFlow ? styles.inFlow : styles.over,
            ],
        tint === undefined ? undefined : { backgroundColor: tint.fill },
        ringless ? own.ringless : ringOf(String(ring)),
        forced ? own.forced : undefined,
      )}
    >
      {label === undefined ? null : (
        <>
          <NativeText style={styles.space}> </NativeText>
          <NativeText
            style={composeStyles<TextStyle>(
              face,
              own.count,
              tint === undefined ? undefined : { color: tint.count },
            )}
          >
            {label}
          </NativeText>
        </>
      )}
    </View>
  )

  return (
    <View {...props} style={composeStyles<ViewStyle>(styles.anchor, style)}>
      {children}
      {spoken === undefined ? null : (
        <NativeText style={styles.spoken}>{spoken}</NativeText>
      )}
      {over ? <View style={styles.pin}>{mark}</View> : mark}
    </View>
  )
}

// The count in the locale's digits and grouping, as web writes it in the
// provider's.
function countOf(count: number, max: number, locale: string) {
  return count > max
    ? `${formatCount(max, locale)}+`
    : formatCount(count, locale)
}

export type { BadgeProps }

export { Badge }
