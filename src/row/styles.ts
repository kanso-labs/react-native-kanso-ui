import { StyleSheet } from 'react-native'

import type { ResolvedTheme } from '../theme/scope'

import { withOpacity } from '../theme/color'
import { themedStyles } from '../theme/styles'

// The row every list and menu item draws, as web's src/row draws it: the
// lists page's 16dp inline and 12dp block padding, 16dp between the slots
// and the text, and a height per spec page and line count. Each height is a
// `minHeight`, since the lines inside are set in type roles whose sizes are
// tokens, and a larger OS text size grows the row rather than clipping it.
// The menus page gives a menu item 12dp of inline padding and of room after
// its leading icon where the lists page gives 16, as Compose's
// `DropdownMenuItem` does. The navigation drawer page gives its row the
// lists page's 56dp too, with a menu's label large label, and marks the
// current one with a secondary container pill held 12dp off each edge, as
// web's drawer row does.
//
// The fourth variant, `kanso`, is Kanso's ListItem page, which ListItem and
// List draw, as on web; ListBox, Menu, Tree and the navigation drawer keep
// the three above until their own families move. The page's row is flat:
// at least 60dp tall (`size-row`), or 44dp `compact` (`size-row-compact`),
// 16dp in at either end with 12dp between the slots. The title is 16/22 at
// weight 500 in `ink`, the line under it and an overline above it 13/18 at
// weight 400 in `ink-muted`, and a trail written as text a mono figure,
// 15/20 at weight 500 with tabular figures. The row is centred top to bottom
// whatever it holds, as the page draws it, and pads 8dp above and below,
// which the page leaves at none, so a title that wraps does not run into the
// row's edge.
//
// Selected is the page's `accent-soft` fill under `on-accent-soft`, and its
// title turns semibold, because the fill is only 1.2:1 against the paper and
// the weight is what carries the state without colour. Hover, focus and
// press are Kanso's layers at 8%, 10% and 12% of the content colour, from
// src/press, and the focus ring is Kanso's 2dp `focus-ring`, drawn inside the
// row, so a row keeps its whole ring in a card that clips. Disabled, which
// the page leaves out, is Kanso's: the text at 38% of `ink` and the slots
// faded to 38%.
//
// The hairline between rows is the List's to draw, on every row after the
// first of a group. A ListItem stands alone and draws none, so the rows a
// call site stacks take a Separator between them, as they did.

/**
 * Which spec page's row this is: the lists page's, the menus page's or the
 * navigation drawer page's.
 */
type RowVariant = 'drawer' | 'kanso' | 'list' | 'menu'

// The on-colour of each variant's selected container.
const SELECTED_CONTENT = {
  drawer: 'onSecondaryContainer',
  kanso: 'onAccentSoft',
  list: 'onPrimaryContainer',
  menu: 'onTertiaryContainer',
} as const satisfies Record<RowVariant, keyof ResolvedTheme['colors']>

const rowStylesOf = themedStyles(
  ({ colors, radii, sizing, spacing, stateLayerOpacity }: ResolvedTheme) =>
    StyleSheet.create({
      base: {
        alignItems: 'center',
        flexDirection: 'row',
        gap: spacing.lg,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.md,
      },
      // The navigation drawer page's row: the lists page's floor, and a pill
      // held off each edge, since what marks the current row there is a shape
      // as much as a colour. The row hands the same corners to its state layer
      // and ripple, which clip to them.
      drawer: {
        borderRadius: radii.pill,
        marginHorizontal: spacing.md,
        minHeight: sizing.rowSm,
      },
      // Kanso's row: the page's 60dp floor, 16dp in, 12dp between the slots,
      // and an 8dp pad above and below for a title that wraps. Listed after
      // `base`, whose Material Design values it replaces.
      kanso: {
        gap: spacing.kansoMd,
        minHeight: sizing.kansoRow,
        paddingHorizontal: spacing.kansoLg,
        paddingVertical: spacing.kansoSm,
      },
      // The page's compact row, 44dp, for one-line rows.
      kansoCompact: {
        minHeight: sizing.kansoRowCompact,
      },
      // The hairline between a List's rows, 1dp of `divider` above every row
      // after the first. Decoration, so it needs no 3:1. Inside the row's
      // height, so a row with one is as tall as a row without.
      kansoHairline: {
        borderTopColor: colors.divider,
        borderTopWidth: 1,
      },
      // Kanso's 2dp between the title and the lines beside it.
      kansoMain: {
        gap: spacing.kanso2xs,
      },
      // The line under the title, and an overline above it, in `ink-muted`.
      kansoMeta: {
        color: colors.inkMuted,
      },
      // The page's selected row.
      kansoSelected: {
        backgroundColor: colors.accentSoft,
      },
      // A disabled Kanso row's leading and trailing content, faded as a
      // whole to Kanso's 38%, which reaches an avatar or anything else
      // drawing its own colours.
      kansoSlotDisabled: {
        opacity: stateLayerOpacity.kansoDisabledContent,
      },
      // The lists page's one-line item.
      list: {
        minHeight: sizing.rowSm,
      },
      // The headline and the lines beside it take what the slots leave and
      // wrap past it, so a long one never runs under the trailing slot.
      // `minWidth: 0` is for React Native Web, where a text in a row keeps
      // CSS's automatic minimum, the width of its longest word.
      main: {
        flexGrow: 1,
        flexShrink: 1,
        gap: spacing.xxs,
        minWidth: 0,
      },
      // The menus page's item height, and its 12dp: between the surface's
      // edge and the item's content at either end, and between the leading
      // icon and the label, where the lists page's row gives 16.
      menu: {
        gap: spacing.md,
        minHeight: sizing.rowXs,
        paddingHorizontal: spacing.md,
      },
      muted: {
        color: colors.onSurfaceVariant,
      },
      // The drawer page's current row, on secondary container rather than the
      // lists page's primary one, which keeps it apart from a selected row in
      // a list beside it.
      selectedDrawer: {
        backgroundColor: colors.secondaryContainer,
      },
      selectedList: {
        backgroundColor: colors.primaryContainer,
      },
      selectedMenu: {
        backgroundColor: colors.tertiaryContainer,
      },
      // The three-line item, the only one whose slots move: they are held
      // level with the overline rather than centred on the three lines.
      threeLine: {
        alignItems: 'flex-start',
        minHeight: sizing.rowLg,
      },
      twoLine: {
        minHeight: sizing.rowMd,
      },
    }),
)

// The type of Kanso's row: the size, line and tracking of the line under
// the title, `t-label`'s 13/18 at the regular weight, which no Kanso role
// sets it at, and the semibold title of a selected row.
const kansoTypeOf = themedStyles(({ typography }: ResolvedTheme) =>
  StyleSheet.create({
    // The trail's figures, the same width each, so a column of amounts
    // lines up.
    figure: {
      fontVariant: ['tabular-nums'],
    },
    meta: {
      fontSize: typography.tLabelSize,
      fontWeight: '400',
      letterSpacing: typography.tLabelTracking,
      lineHeight: typography.tLabelLineHeight,
    },
    selectedTitle: {
      fontWeight: '600',
    },
  }),
)

const rowStyles = StyleSheet.create({
  // The focus ring, drawn inside the row as web's is, so a container that
  // clips its rows, such as a menu's surface, leaves the whole ring showing.
  ring: {
    outlineOffset: -2,
  },
  slot: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
})

// The weights the row's text is set at, beside its roles: the title's
// selected semibold and the meta line's regular, for which a face of their
// own is chosen.
const KANSO_META_WEIGHT = 400
const KANSO_SELECTED_WEIGHT = 600

/**
 * The colour a row's headline, slots and feedback are drawn in: on surface,
 * the selected container's own on-colour, or on surface faded to the
 * disabled content opacity, which wins over the selected one. Kanso's row
 * draws them in `ink`, `on-accent-soft`, and `ink` at Kanso's 38%.
 */
function rowContentColor(
  { colors, stateLayerOpacity }: ResolvedTheme,
  {
    isDisabled = false,
    isSelected = false,
    variant = 'list',
  }: {
    readonly isDisabled?: boolean
    readonly isSelected?: boolean
    readonly variant?: RowVariant
  },
): string {
  const kanso = variant === 'kanso'
  if (isDisabled) {
    return kanso
      ? withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)
      : withOpacity(colors.onSurface, stateLayerOpacity.disabledContent)
  }
  if (isSelected) {
    return colors[SELECTED_CONTENT[variant]]
  }
  return kanso ? colors.ink : colors.onSurface
}

export type { RowVariant }

export {
  KANSO_META_WEIGHT,
  KANSO_SELECTED_WEIGHT,
  kansoTypeOf,
  rowContentColor,
  rowStyles,
  rowStylesOf,
}
