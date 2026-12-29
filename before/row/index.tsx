import type { ReactNode } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import { useMemo } from 'react'
import { Text as NativeText, View } from 'react-native'

import type { IconStep, IconStyle } from '../glyphs/icon-style'
import type { ResolvedTheme } from '../theme/scope'
import type { TypeRole } from '../typography/roles'
import type { RowVariant } from './styles'

import { IconStyleContext } from '../glyphs/icon-style'
import { textOf } from '../plain-text'
import { useTheme } from '../theme/scope'
import { composeStyles } from '../theme/styles'
import { useFontFamily } from '../typography/fonts'
import { familyStyle, useTypeRole, useWeightFace } from '../typography/roles'
import {
  KANSO_META_WEIGHT,
  KANSO_SELECTED_WEIGHT,
  kansoTypeOf,
  rowContentColor,
  rowStyles,
  rowStylesOf,
} from './styles'

// The size an icon in either slot is drawn at, the lists and menus pages'
// 24dp, the icon scale's large step.
const ICON_SIZE = 'iconLg' satisfies IconStep

// The style of each variant's selected container.
const SELECTED_CONTAINER = {
  drawer: 'selectedDrawer',
  kanso: 'kansoSelected',
  list: 'selectedList',
  menu: 'selectedMenu',
} as const satisfies Record<RowVariant, string>

type RowContentProps = {
  /** The row's headline, the one thing it is mostly about. */
  readonly children?: ReactNode
  /**
   * Whether the row is disabled. Its headline, slots and lines take the
   * faded on-surface colour, the supporting line included.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Whether the headline is drawn in the bold weight rather than its role's
   * own, for a row marked without the container a selected one takes. The
   * navigation drawer's trail to the current row is what asks for it.
   * @default false
   */
  readonly isEmphasized?: boolean
  /**
   * Whether the row is selected. Its headline, slots and lines take the
   * selected container's own on-colour, since the muted role is not
   * guaranteed to be readable over it.
   * @default false
   */
  readonly isSelected?: boolean
  /** Content before the headline: an avatar, an icon, a checkbox. */
  readonly leading?: ReactNode
  /** A line above the headline, in label small and the muted role. */
  readonly overline?: ReactNode
  /**
   * The overline's own style, over the variant's: the Timeline's stacked
   * rows set their time there in the time's own role.
   */
  readonly overlineStyle?: StyleProp<TextStyle>
  /** A second line under the headline, in body medium and the muted role. */
  readonly supporting?: ReactNode
  /** Content after the headline, such as an amount or a control. */
  readonly trailing?: ReactNode
  /**
   * Which spec page's row this is. A list item's headline is body large, and
   * a menu item's and a navigation drawer row's label large; Kanso's row,
   * which ListItem and List draw, sets its title at 16/22 and weight 500
   * and a trail written as text in mono.
   * @default 'list'
   */
  readonly variant?: RowVariant
}

/** How tall Kanso's row stands: its 60dp row, or its 44dp compact one. */
type RowDensity = 'compact' | 'default'

/** Whether a slot was given something to draw. */
function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== ''
}

/**
 * The inside of a row: the leading slot, the headline with the lines beside
 * it, and the trailing slot, each drawn only when given. The view around it
 * is the caller's, ListItem's or a menu's item, and takes `rowStyleOf`; this
 * is what each of them puts inside it, so a list and a menu draw the same
 * row. Both slots hand an icon the row's content colour at 24dp, through
 * `useIconStyle()`. Not a component of the library's own and not exported.
 */
function RowContent({
  children,
  isDisabled = false,
  isEmphasized = false,
  isSelected = false,
  leading,
  overline,
  overlineStyle,
  supporting,
  trailing,
  variant = 'list',
}: RowContentProps) {
  const theme = useTheme()
  const own = rowStylesOf(theme)
  const kanso = variant === 'kanso'
  const headline: TypeRole = kanso
    ? 'tBodyStrong'
    : variant === 'list'
      ? 'bodyLarge'
      : 'labelLarge'
  const headlineRole = useTypeRole(headline)
  // An emphasized headline's bold, in the role's family's face for that
  // weight.
  const bold = useWeightFace(headline, theme.typography.weightBold)
  const overlineRole = useTypeRole('labelSmall')
  const supportingRole = useTypeRole('bodyMedium')
  const figureRole = useTypeRole('tFigure')
  // Kanso's faces at the weights no role of its sets: the meta line's
  // regular and a selected title's semibold.
  const metaFace = familyStyle(
    useFontFamily(theme.typography.tLabelFont, KANSO_META_WEIGHT),
  )
  const selectedFace = familyStyle(
    useFontFamily(theme.typography.tBodyStrongFont, KANSO_SELECTED_WEIGHT),
  )
  const kansoType = kansoTypeOf(theme)
  const color = rowContentColor(theme, { isDisabled, isSelected, variant })
  // Kanso's disabled row fades its slots as a whole, so what they draw in
  // the row's colour is drawn in `ink` under that rather than faded twice.
  const slotColor =
    kanso && isDisabled ? rowContentColor(theme, { variant }) : color
  const size = theme.sizing[ICON_SIZE]
  const icons = useMemo<IconStyle>(
    () => ({ color: slotColor, size }),
    [slotColor, size],
  )
  // The muted role on the surface; the row's own colour over a selected
  // container, and on a disabled row, which fades the lines with the rest.
  const tone =
    isDisabled || isSelected ? { color } : kanso ? own.kansoMeta : own.muted
  const lineRole = (role: typeof overlineRole) =>
    kanso ? composeStyles<TextStyle>(metaFace, kansoType.meta) : role
  const slot = composeStyles<ViewStyle>(
    rowStyles.slot,
    kanso && isDisabled ? own.kansoSlotDisabled : undefined,
  )
  // A trail written as text, set in Kanso's mono figure. Anything else is
  // drawn as it was handed over.
  const trail =
    kanso && textOf(trailing) !== undefined ? (
      <NativeText
        numberOfLines={1}
        style={composeStyles<TextStyle>(figureRole, kansoType.figure, {
          color,
        })}
      >
        {trailing}
      </NativeText>
    ) : (
      trailing
    )

  return (
    <IconStyleContext value={icons}>
      {hasContent(leading) ? <View style={slot}>{leading}</View> : null}
      <View
        style={composeStyles<ViewStyle>(
          own.main,
          kanso ? own.kansoMain : undefined,
        )}
      >
        {hasContent(overline) ? (
          <NativeText
            style={composeStyles<TextStyle>(
              lineRole(overlineRole),
              tone,
              overlineStyle,
            )}
          >
            {overline}
          </NativeText>
        ) : null}
        <NativeText
          style={composeStyles<TextStyle>(
            headlineRole,
            { color },
            isEmphasized ? bold : undefined,
            kanso && isSelected
              ? [selectedFace, kansoType.selectedTitle]
              : undefined,
          )}
        >
          {children}
        </NativeText>
        {hasContent(supporting) ? (
          <NativeText
            style={composeStyles<TextStyle>(lineRole(supportingRole), tone)}
          >
            {supporting}
          </NativeText>
        ) : null}
      </View>
      {hasContent(trailing) ? <View style={slot}>{trail}</View> : null}
    </IconStyleContext>
  )
}

/**
 * The style of the view around a row's content: the padding and gap, the
 * variant's height, the taller item its lines make it, and the selected
 * container. Which of the lists page's three items a row is comes from its
 * content rather than a prop, so a row holding all three lines already says
 * it is the three-line item. A line that wraps grows the shorter item and
 * keeps its slots centred.
 */
function rowStyleOf(
  theme: ResolvedTheme,
  {
    density = 'default',
    hasHairline = false,
    isSelected = false,
    overline,
    supporting,
    variant = 'list',
  }: Pick<
    RowContentProps,
    'isSelected' | 'overline' | 'supporting' | 'variant'
  > & {
    /**
     * How tall Kanso's row stands. The other variants take their height
     * from their lines.
     * @default 'default'
     */
    readonly density?: RowDensity
    /**
     * Whether Kanso's row draws the hairline above it, as a List's row after
     * the first of a group does.
     * @default false
     */
    readonly hasHairline?: boolean
  },
): StyleProp<ViewStyle> {
  const own = rowStylesOf(theme)

  if (variant === 'kanso') {
    // Centred, and as tall, whatever lines it holds.
    return composeStyles<ViewStyle>(
      own.base,
      own.kanso,
      density === 'compact' ? own.kansoCompact : undefined,
      hasHairline ? own.kansoHairline : undefined,
      isSelected ? own.kansoSelected : undefined,
    )
  }

  const lines =
    (hasContent(overline) ? 1 : 0) + (hasContent(supporting) ? 1 : 0)

  return composeStyles<ViewStyle>(
    own.base,
    own[variant],
    lines === 1 ? own.twoLine : undefined,
    lines === 2 ? own.threeLine : undefined,
    isSelected ? own[SELECTED_CONTAINER[variant]] : undefined,
  )
}

export type { RowContentProps, RowDensity, RowVariant }

export { hasContent, RowContent, rowContentColor, rowStyleOf, rowStyles }
