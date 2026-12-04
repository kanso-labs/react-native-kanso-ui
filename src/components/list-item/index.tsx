import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { isValidElement } from 'react'
import { Pressable, View } from 'react-native'

import type { RowDensity } from '../../row'

import { textOf } from '../../plain-text'
import { usePressFeedback } from '../../press'
import {
  hasContent,
  RowContent,
  rowContentColor,
  rowStyleOf,
  rowStyles,
} from '../../row'
import { useTheme } from '../../theme/scope'
import { composeStyles } from '../../theme/styles'

// kanso-ui's ListItem, from Kanso's ListItem page: one row, flat on the
// paper, with a lead, a title with a line under it, and a trail, at least
// 60dp tall, or 44dp `compact`, and centred top to bottom whatever it holds.
// The heights are minimums, so a larger OS text size grows the row. The
// layout is src/row's `kanso` variant, shared with List's rows; what is
// here is the view around it, a `View` that presents or a `Pressable` that
// takes Kanso's layers, ripple and ring, and the props that fill the slots.
// Both slots lie along the writing direction, so they swap sides under
// right-to-left.
//
// Kanso's page keeps the compact row for the web, where a row is one line.
// It is kept here, since the prop is web's, and its 44dp clears WCAG's 24dp
// target; the default 60dp row is the one that keeps Kanso's 48dp on a
// phone.
//
// **A row that presents is one element to a screen reader**, as Material
// Design's list item is on Android and as an interactive row already is:
// left as loose texts, Android read them by where they sit, so a trailing
// "01" came between the headline and its supporting line. Its name is its
// overline, headline, supporting line and trailing text, in that order, when
// each is text, and the platform's reading of what it holds otherwise. A row
// whose slot holds a control of its own, something pressed, chosen or
// typed into, is left ungrouped, so the control stays a stop of its own.

type InteractiveListItemForm = Omit<
  PressableProps,
  'children' | 'disabled' | 'style'
> & {
  /**
   * Makes the row the thing you press: a `Pressable` announced as a button,
   * with Kanso's hover and focus layers, the ripple at its pressed layer and
   * the focus ring inside the row, for a row that opens what it names. Its
   * name is its text, title first. Leave it off for a row that only
   * presents.
   */
  readonly interactive: true
}

type ListItemBaseProps = {
  /** The row's title, the one thing it is mostly about. */
  readonly children?: ReactNode
  /**
   * How tall the row stands: `default`, Kanso's 60dp row, or `compact`, its
   * 44dp row for one-line rows. A row whose text wraps grows past either.
   * @default 'default'
   */
  readonly density?: ListItemDensity
  /**
   * Draws the row disabled, in Kanso's disabled treatment: its text at 38%
   * of `ink`, the line under the title and the overline included, and its
   * leading and trailing content faded to 38%. Kanso's page leaves a row
   * that cannot be used out rather than disabling it, so prefer that. An
   * interactive row takes no press and is announced as disabled; a row that
   * only presents has nothing to disable, and says it is disabled so the
   * state it draws is announced too.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * Content before the title: an avatar, as Kanso leads a row a person did,
   * an icon, or a checkbox. Mark an avatar `decorative` when the row's text
   * names the person.
   */
  readonly leading?: ReactNode
  /**
   * A line above the title, in the same 13dp `ink-muted` the line under it
   * takes: a category, a date, a status.
   */
  readonly overline?: ReactNode
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * The line under the title, Kanso's meta line: 13dp in `ink-muted`, such
   * as a date and who did it, or a status in words.
   */
  readonly supporting?: ReactNode
  /**
   * Content after the title. Written as text, it is set in Kanso's mono
   * figure, an amount with its sign; otherwise it is drawn as it is, a
   * chevron on a row that opens something, or a control. One thing, never
   * two.
   */
  readonly trailing?: ReactNode
}

/** How tall a row stands: Kanso's 60dp row, or its 44dp compact one. */
type ListItemDensity = RowDensity

type ListItemProps = (InteractiveListItemForm | StaticListItemForm) &
  ListItemBaseProps

/** A row that presents and takes no press: a `View` with no role. */
type StaticListItemForm = Omit<ViewProps, 'children' | 'style'> & {
  readonly interactive?: false
  readonly onPress?: never
}

function InteractiveListItem({
  children,
  density = 'default',
  interactive: _interactive,
  isDisabled = false,
  leading,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onPressIn,
  onPressOut,
  overline,
  style,
  supporting,
  trailing,
  ...props
}: InteractiveListItemForm & ListItemBaseProps) {
  const theme = useTheme()
  const feedback = usePressFeedback({
    color: rowContentColor(theme, { isDisabled, variant: 'kanso' }),
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })

  return (
    <Pressable
      role="button"
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      style={composeStyles<ViewStyle>(
        rowStyleOf(theme, { density, variant: 'kanso' }),
        feedback.ring,
        feedback.ring === undefined ? undefined : rowStyles.ring,
        style,
      )}
    >
      {feedback.layer}
      <RowContent
        isDisabled={isDisabled}
        leading={leading}
        overline={overline}
        supporting={supporting}
        trailing={trailing}
        variant="kanso"
      >
        {children}
      </RowContent>
    </Pressable>
  )
}

/**
 * One row, flat on the paper, as Kanso's ListItem page draws it: a lead, a
 * title with a line under it, and a trail, at least 60dp tall, or 44dp
 * `compact`.
 *
 * ```tsx
 * <ListItem
 *   leading={<Avatar decorative name="Ada Lovelace" />}
 *   supporting="Supporting line"
 *   trailing="+01.00"
 * >
 *   Headline
 * </ListItem>
 * ```
 *
 * For a list of rows a person moves through, selects or acts on, use List,
 * which draws the same row with a hairline between each. A ListItem draws
 * none, so rows stacked by hand take a Separator between them. It is a
 * `View` with no role unless `interactive`,
 * when it is a `Pressable` announced as a button. Either is one element to a
 * screen reader, unless a slot holds a control of its own. The press props belong to
 * an interactive row alone. `style`, `ref` and `testID` land on the row's
 * own view.
 */
function ListItem(props: ListItemProps) {
  return props.interactive === true ? (
    <InteractiveListItem {...props} />
  ) : (
    <StaticListItem {...props} />
  )
}

function StaticListItem({
  children,
  density = 'default',
  interactive: _interactive,
  isDisabled = false,
  leading,
  overline,
  style,
  supporting,
  trailing,
  ...props
}: ListItemBaseProps & StaticListItemForm) {
  const theme = useTheme()
  const grouped = !holdsControl(leading) && !holdsControl(trailing)

  return (
    <View
      accessible={grouped}
      aria-disabled={isDisabled || undefined}
      aria-label={
        grouped ? nameOf([overline, children, supporting, trailing]) : undefined
      }
      {...props}
      style={composeStyles<ViewStyle>(
        rowStyleOf(theme, { density, variant: 'kanso' }),
        style,
      )}
    >
      <RowContent
        isDisabled={isDisabled}
        leading={leading}
        overline={overline}
        supporting={supporting}
        trailing={trailing}
        variant="kanso"
      >
        {children}
      </RowContent>
    </View>
  )
}

// The props that make an element a control of its own: something pressed,
// chosen or typed into.
const CONTROL_PROPS = [
  'defaultSelected',
  'defaultValue',
  'href',
  'isSelected',
  'onChange',
  'onPress',
  'onSelectionChange',
  'onValueChange',
  'value',
]

/** Whether a slot holds a control of its own, which keeps the row ungrouped. */
function holdsControl(node: ReactNode): boolean {
  if (Array.isArray(node)) {
    return node.some((part: ReactNode) => holdsControl(part))
  }
  if (
    !isValidElement<Record<string, unknown> & { children?: ReactNode }>(node)
  ) {
    return false
  }
  return (
    CONTROL_PROPS.some((prop) => node.props[prop] !== undefined) ||
    holdsControl(node.props.children)
  )
}

/**
 * A static row's name: the text of each part it holds, in reading order,
 * when every part it holds is text, and `undefined` otherwise, which leaves
 * the name to the platform's reading of the row.
 */
function nameOf(parts: readonly ReactNode[]): string | undefined {
  const held = parts.filter((part) => hasContent(part))
  const texts = held.map((part) => wordsOf(part))

  return texts.every((text) => text !== undefined) && texts.length > 0
    ? texts.join(', ')
    : undefined
}

// What a part says: its text, or the text of the element holding it, as a
// Text holds a trailing "01".
function wordsOf(node: ReactNode): string | undefined {
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return wordsOf(node.props.children)
  }
  return textOf(node)
}

export type { ListItemDensity, ListItemProps }

export { ListItem }
