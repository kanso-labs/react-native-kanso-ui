import type { ComponentRef, ReactNode, Ref } from 'react'
import type { StyleProp, TextStyle, ViewProps, ViewStyle } from 'react-native'

import { Text as NativeText, StyleSheet, View } from 'react-native'

import type { ButtonStyles } from '../../button/slots'
import type { IconStep, IconStyle } from '../../glyphs/icon-style'

import { ButtonStylesContext } from '../../button/slots'
import { warnDeprecated } from '../../deprecation'
import { CheckGlyph } from '../../glyphs'
import { IconStyleContext } from '../../glyphs/icon-style'
import { hasContent } from '../../row'
import { rowStylesOf } from '../../row/styles'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useTypeRole } from '../../typography/roles'
import { Button } from '../button'
import { StatusMark } from '../status-mark'

// Kanso's empty state, as kanso-ui's EmptyState draws it: what a list or a
// screen draws when it has nothing in it, in plain words with one next step.
// Kanso draws two of the four layouts here; the two row layouts are the
// library's own, in Kanso's colours.
//
// - **`first`**, a list or a screen with nothing in it yet: Kanso's column,
//   centred, 32dp above and below and 20dp at the sides, its parts 12dp
//   apart. The picture is the four status marks in their outlined `next`
//   state, circle, pill, diamond and square, at their large size, 8dp more
//   above the title; Kanso uses no illustration. The title is in the voice
//   face at `t-section` in `ink`, the line `t-body` in `ink-muted` on a 22dp
//   line and at most 320dp wide, and the one action the `accent` Button at
//   48dp.
// - **`status`**, a screen that cannot show what it was opened for: the same
//   column, Kanso's "the reason and a retry button", with the action a
//   `tonal` Button. Kanso spends the accent on the one thing that needs the
//   person now, and a retry is a way round what went wrong.
// - **`first` at `size="inline"`**, a section with nothing in it yet: the
//   icon in a 40dp `container` circle in `ink` and the line alone, in the
//   lists page's 72dp row, drawn on src/row's styles as ListItem's row is.
// - **`done`**, a list some things were in and none are left: a 24dp check
//   in `ink` and the line, in the 56dp row, lined up where the rows were. No
//   title and no button: nothing is wrong. `detail` adds a second line under
//   it, in `ink-muted` at the body-small role, and the row grows to the 72dp
//   row ListItem's two-line row takes. It is a Text, so it holds words and
//   nested Text, a Link among them, as web's `<p>` holds phrasing content.
//
// Each form's props are its own, so a part a layout does not draw, such as
// a title on `done`, does not compile. The marks are decorative and hidden
// from screen readers, the row's icon with them; the title says what is
// empty. `icon` on the two column layouts is deprecated, as on web, since
// the marks take its place: it still compiles, draws nothing, and warns in
// development.
//
// **The action is Button at Kanso's 48dp**, `size-control-lg`, a step
// Button's scale does not have: Button's `md` type and padding at 48dp,
// through `ButtonStylesContext`, as kanso-ui draws it.
//
// **The title is a heading with no level.** Web sets it at `headingLevel`;
// React Native's screen readers have no heading levels, so the prop is
// dropped, as AppBar and Disclosure drop it. The 320dp measure is a
// literal: it bounds a line of reading rather than measuring anything a
// theme resizes.
//
// An empty state is not announced when it replaces what was there, since one
// drawn on a screen's first render should not be. Where removing the last
// item or a failed load swaps one in, announce the change through
// `AccessibilityInfo` or a live region already on the screen.

const MEASURE = 320

// The line's 22dp, Kanso's paragraph line for `t-body`, a literal as on web.
const LINE_HEIGHT = 22

// The row's glyph and the done form's check: the icon scale's medium and
// large steps.
const INLINE_GLYPH = 'iconMd' satisfies IconStep
const CHECK = 'iconLg' satisfies IconStep

// The four marks, in the order Kanso draws them.
const MARK_SHAPES = ['circle', 'pill', 'diamond', 'square'] as const

type EmptyStateAction = {
  /** Where the button leads, through the app's router. */
  readonly href?: string
  /** What the button says. */
  readonly label: string
  /** Run when the button is pressed. */
  readonly onPress?: () => void
}

type EmptyStateBaseProps = Omit<ViewProps, 'children' | 'style'> & {
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
}

// Every prop any form takes, which the component reads once the form is
// known.
type EmptyStateFields = EmptyStateBaseProps &
  EmptyStateScreenParts & {
    readonly detail?: ReactNode
    readonly kind?: EmptyStateKind
    readonly size?: EmptyStateSize
  }

type EmptyStateKind = 'done' | 'first' | 'status'

type EmptyStateProps = (
  | (EmptyStateScreenParts & {
      /** Only `done` draws a second line. */
      readonly detail?: never
      /**
       * `first`, nothing there yet; `done`, nothing left; `status`, what
       * was opened cannot be shown.
       * @default 'first'
       */
      readonly kind?: 'first' | 'status'
      /**
       * `inline` draws `first` as a 72dp row for a section, with a 40dp
       * mark and the line alone.
       * @default 'default'
       */
      readonly size?: 'default'
    })
  | {
      readonly action?: never
      /** The line saying the list is done. */
      readonly description: ReactNode
      /**
       * A second line under `description`, in `ink-muted` at the body-small
       * role: what was just done, or where to go next. It is drawn in a
       * Text, so it takes words and nested Text, such as a `Link`, but no
       * view. The row grows to its 72dp two-line height.
       */
      readonly detail?: ReactNode
      /** `done` draws a check of its own. */
      readonly icon?: never
      readonly kind: 'done'
      readonly size?: never
      readonly title?: never
    }
  | {
      readonly action?: never
      /** The line saying what is empty. */
      readonly description: ReactNode
      readonly detail?: never
      /**
       * The glyph in the row's 40dp circle, which takes `ink` and 20dp
       * through `useIconStyle()`.
       */
      readonly icon?: ReactNode
      readonly kind?: 'first'
      readonly size: 'inline'
      readonly title?: never
    }
) &
  EmptyStateBaseProps

// The screen layouts' parts, which `first` and `status` share.
type EmptyStateScreenParts = {
  /**
   * The one button: the `accent` button for `first`, `tonal` for `status`.
   * Its label names the outcome with a verb. The row forms draw none.
   */
  readonly action?: EmptyStateAction
  /** The line saying what is empty, or what can be done about it. */
  readonly description?: ReactNode
  /**
   * Deprecated on these two layouts, and drawn nowhere: Kanso's empty state
   * shows the four status marks in place of an icon, and a development build
   * warns once. Remove it. The section's row, `size="inline"`, still draws
   * its icon. Not marked `@deprecated` in the types, as on web, since the
   * union's members share the property and the row's would be flagged too.
   */
  readonly icon?: ReactNode
  /** The title, a heading for a screen reader. */
  readonly title?: ReactNode
}

type EmptyStateSize = 'default' | 'inline'

const styles = StyleSheet.create({
  centred: {
    textAlign: 'center',
  },
  // A centred column sizes each line to its content, and a word with no
  // break in it would otherwise run past the container.
  fitted: {
    maxWidth: '100%',
  },
  // The line beside a row's mark or check, taking the room left.
  rowLine: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  // A list done's two lines, stacked in the room the line would take.
  rowLines: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
  },
})

const stylesOf = themedStyles(({ colors, radii, sizing, spacing }) =>
  StyleSheet.create({
    // The screen layouts: Kanso's centred column.
    block: {
      alignItems: 'center',
      gap: spacing.kansoMd,
      paddingHorizontal: spacing.kansoXl,
      paddingVertical: spacing.kanso3xl,
    },
    // The second line of a list done: body-small in `ink-muted`.
    detail: {
      color: colors.inkMuted,
    },
    // The 40dp circle of a section's row.
    inlineMark: {
      alignItems: 'center',
      backgroundColor: colors.container,
      borderRadius: radii.kansoPill,
      height: sizing.kansoControlMd,
      justifyContent: 'center',
      width: sizing.kansoControlMd,
    },
    // The line: `t-body` in `ink-muted`, on Kanso's 22dp line.
    line: {
      color: colors.inkMuted,
      lineHeight: LINE_HEIGHT,
    },
    lineMeasure: {
      maxWidth: MEASURE,
    },
    // The four marks over the title, 12dp apart, with 8dp more below them.
    marks: {
      alignItems: 'center',
      flexDirection: 'row',
      gap: spacing.kansoMd,
      marginBottom: spacing.kansoSm,
    },
    title: {
      color: colors.ink,
    },
  }),
)

// The one button, at Kanso's 48dp, as a link where it has somewhere to go.
function ActionButton({
  action,
  variant,
}: {
  readonly action: EmptyStateAction
  readonly variant: 'accent' | 'tonal'
}) {
  const { sizing } = useTheme()

  return (
    <ButtonStylesContext value={actionStylesOf(sizing.kansoControlLg)}>
      {action.href === undefined ? (
        <Button onPress={action.onPress} variant={variant}>
          {action.label}
        </Button>
      ) : (
        <Button href={action.href} onPress={action.onPress} variant={variant}>
          {action.label}
        </Button>
      )}
    </ButtonStylesContext>
  )
}

// What the column lays over its action: Kanso's 48dp; see the header.
function actionStylesOf(height: number): ButtonStyles {
  return { height }
}

// The second line of a list done: `t-body-small` in `ink-muted`.
function Detail({ children }: { readonly children: ReactNode }) {
  const theme = useTheme()
  const role = useTypeRole('tBodySmall')

  return (
    <NativeText style={composeStyles<TextStyle>(role, stylesOf(theme).detail)}>
      {children}
    </NativeText>
  )
}

/**
 * What a screen, a list or a section draws when it has nothing to show.
 *
 * ```tsx
 * <EmptyState
 *   action={{ label: 'Label', onPress: add }}
 *   description="Supporting line"
 *   icon={<Icon />}
 *   title="Headline"
 * />
 * ```
 *
 * `kind="first"` is a screen with nothing in it yet, `size="inline"` the
 * same for a section, `kind="done"` a list emptied, and `kind="status"` a
 * screen that cannot show what it was opened for. Draw it where the content
 * would be, under the screen's bar. `style`, `ref` and `testID` land on its
 * own view.
 */
function EmptyState(props: EmptyStateProps) {
  const fields: EmptyStateFields = props
  const {
    action,
    description,
    detail,
    icon,
    kind = 'first',
    size = 'default',
    style,
    title,
    ...rest
  } = fields
  const theme = useTheme()
  const own = stylesOf(theme)
  const row = rowStylesOf(theme)
  const { colors, sizing } = theme

  if (kind === 'done') {
    const detailed = hasContent(detail)

    return (
      <View
        {...rest}
        style={composeStyles<ViewStyle>(
          row.base,
          row.list,
          detailed ? row.twoLine : undefined,
          style,
        )}
      >
        <CheckGlyph color={colors.ink} size={sizing[CHECK]} />
        {detailed ? (
          <View style={styles.rowLines}>
            <Line>{description}</Line>
            <Detail>{detail}</Detail>
          </View>
        ) : (
          <Line style={styles.rowLine}>{description}</Line>
        )}
      </View>
    )
  }

  if (kind === 'first' && size === 'inline') {
    return (
      <View
        {...rest}
        style={composeStyles<ViewStyle>(row.base, row.list, row.twoLine, style)}
      >
        {icon === undefined ? null : (
          <View aria-hidden style={own.inlineMark}>
            <IconStyleContext
              value={iconStyleOf(colors.ink, sizing[INLINE_GLYPH])}
            >
              {icon}
            </IconStyleContext>
          </View>
        )}
        <Line style={styles.rowLine}>{description}</Line>
      </View>
    )
  }

  if (icon !== undefined) {
    warnDeprecated(
      'EmptyState',
      'icon',
      'draws nothing, since Kanso shows the four status marks in its place. Remove it',
    )
  }

  return (
    <View {...rest} style={composeStyles<ViewStyle>(own.block, style)}>
      <Marks />
      {title === undefined ? null : <Title>{title}</Title>}
      {description === undefined ? null : (
        <Line
          style={composeStyles<TextStyle>(
            styles.centred,
            styles.fitted,
            own.lineMeasure,
          )}
        >
          {description}
        </Line>
      )}
      {action === undefined ? null : (
        <ActionButton
          action={action}
          variant={kind === 'status' ? 'tonal' : 'accent'}
        />
      )}
    </View>
  )
}

// Built by a call rather than written inline at the prop, which is what
// react-perf's jsx-no-new-object-as-prop is after.
function iconStyleOf(color: string, size: number): IconStyle {
  return { color, size }
}

// The line: `t-body` in `ink-muted`, on a 22dp line.
function Line({
  children,
  style,
}: {
  readonly children: ReactNode
  readonly style?: StyleProp<TextStyle>
}) {
  const theme = useTheme()
  const role = useTypeRole('tBody')

  return (
    <NativeText
      style={composeStyles<TextStyle>(role, stylesOf(theme).line, style)}
    >
      {children}
    </NativeText>
  )
}

// The four status marks over the title, outlined, at their large size,
// hidden from screen readers; see the header.
function Marks() {
  const theme = useTheme()

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={stylesOf(theme).marks}
    >
      {MARK_SHAPES.map((shape) => (
        <StatusMark key={shape} shape={shape} size="lg" state="next" />
      ))}
    </View>
  )
}

// The title: Kanso's section style in the voice face, in `ink`, a heading
// for a screen reader.
function Title({ children }: { readonly children: ReactNode }) {
  const theme = useTheme()
  const role = useTypeRole('tSection')

  return (
    <NativeText
      role="heading"
      style={composeStyles<TextStyle>(
        role,
        stylesOf(theme).title,
        styles.centred,
        styles.fitted,
      )}
    >
      {children}
    </NativeText>
  )
}

export { EmptyState }
export type {
  EmptyStateAction,
  EmptyStateKind,
  EmptyStateProps,
  EmptyStateSize,
}
