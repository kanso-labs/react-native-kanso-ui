import type { ComponentRef, ReactNode, Ref } from 'react'
import type {
  PressableProps,
  StyleProp,
  ViewProps,
  ViewStyle,
} from 'react-native'

import { Pressable, StyleSheet, View } from 'react-native'

import type { ResolvedTheme } from '../../theme/scope'

import { warnDeprecated } from '../../deprecation'
import { useForcedColors } from '../../field/contrast'
import { Ground } from '../../ground'
import { usePressFeedback } from '../../press'
import { useLinkPress } from '../../router'
import { withOpacity } from '../../theme/color'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'

// Kanso's Card page, as kanso-ui's Card draws it. A card lifts one object
// off the paper: the `kanso-surface` fill, `shadow-1` and the page's phone
// corner, 24dp (`radius-2xl`), with Kanso's 16dp inset. Web takes the page's
// 20dp web corner, since it is a library for the web; the page asks for 24 on
// a phone, which is where this one is drawn. The page's two forms are the
// library's two variants. `elevated` is its default card; `outlined` is its
// flat card, no shadow and a 1dp `divider` border instead, for a card on
// `kanso-surface` inside a sheet or a dialog, where a shadow does not read.
// Material Design's `filled` card has no Kanso form: it is deprecated, and
// draws on the ground Kanso gives a recess, `surface-sunken`, with no shadow
// and no border.
//
// Kanso's card is not a control and has a rest state only. The library's
// `interactive` card stays, since a card a consumer presses has to show it,
// and takes the states every Kanso control takes from src/press, in `ink`:
// the 8% hover and 10% focus layers, the 12% press, once, through the ripple,
// and the 2dp `focus-ring` 2dp outside it. They lie over the card's content
// rather than under it, so a child that fills the card, an image or a row
// with a fill of its own, still shows the press. It does not lift under a
// pointer, as the page asks. A flat card that is pressed draws its border in
// `outline`, at 3:1 against the paper, rather than the `divider` hairline a
// card that only presents takes: the border is then a control's boundary.
//
// Disabled is Kanso's: the container at 12% of `ink`, what the card holds
// at 38%, and no shadow, layer or ripple, as a disabled Kanso button draws
// it. A card's content is the call site's, so no colour role reaches all of
// it, and an opacity is the one fade that does.
//
// A card tells what it holds the ground it is drawn on, through src/ground,
// so a badge on it rings in the card's fill rather than the paper's, or in
// the background a `style` gives it in place of that fill.

type CardBaseProps = {
  readonly children?: ReactNode
  /**
   * Turns an interactive card off: its fill turns to Kanso's disabled
   * container and what it holds fades to 38%, and it takes no press. It is
   * still announced, as disabled.
   * Has no effect on a card that is not `interactive`, which cannot be
   * pressed to begin with.
   * @default false
   */
  readonly isDisabled?: boolean
  /**
   * `none` removes the card's own padding, for a card whose children run to
   * its edges: Kanso's flush card, holding a short list of rows that draw
   * their own hairlines.
   * @default 'default'
   */
  readonly padding?: 'default' | 'none'
  readonly ref?: Ref<ComponentRef<typeof View>>
  readonly style?: StyleProp<ViewStyle>
  /**
   * How the card separates itself from the page: `elevated` is Kanso's
   * default card, lifted by `shadow-1`, and `outlined` its flat card, with a
   * 1dp hairline in place of the shadow, for a card on `kanso-surface` inside
   * a sheet or a dialog.
   *
   * `filled` is deprecated: Kanso has no filled card. It draws on Kanso's
   * recessed `surface-sunken`, and warns once in development.
   * @default 'elevated'
   */
  readonly variant?: CardVariant
}

type CardProps = CardBaseProps & (InteractiveCardForm | StaticCardForm)

type CardVariant = 'elevated' | 'filled' | 'outlined'

/**
 * A card that presses as a whole: a `Pressable` announced as a button, or as
 * a link given `href`.
 */
type InteractiveCardForm = Omit<
  PressableProps,
  'children' | 'disabled' | 'style'
> & {
  /**
   * Where the card leads. A press opens it through the `RouterProvider`
   * around the card, or through the platform for a URL with a scheme of its
   * own, after the call site's own `onPress`, and the card is announced as a
   * link.
   */
  readonly href?: string
  /**
   * Makes the card the thing you press: it takes Kanso's hover and focus
   * layers, ripples at its pressed layer, and takes a focus ring. Kanso's
   * page draws a card that is not a control, so prefer a card holding a
   * link and buttons of its own. Leave it off for a card that merely holds
   * content, including one holding buttons of its own.
   */
  readonly interactive: true
}

/** A card that holds content and takes no press: a `View` with no role. */
type StaticCardForm = Omit<ViewProps, 'children' | 'style'> & {
  readonly href?: never
  readonly interactive?: false
  readonly onPress?: never
}

// Kanso's 16dp inset, and the flat card's, which gives its border's width
// back: the border is inside the card's box, so on top of the padding it set
// the content 1dp further in than the default card set its, and side by
// side its title sat 1dp lower and 1dp further in. A card holding a list
// wants none, so its rows can run to the edges and draw their own hairlines:
// the page's flush card.
const paddings = themedStyles(({ spacing }) =>
  StyleSheet.create({
    default: { padding: spacing.kansoLg },
    none: { padding: 0 },
    outlined: { padding: spacing.kansoLg - 1 },
  }),
)

const stylesOf = themedStyles(({ colors, radii, shadows }) =>
  StyleSheet.create({
    // The corner clips what the card holds, so a child running to the edges
    // is rounded with it, and a row's focus ring is drawn inside the row for
    // the same reason. The shadow and the card's own focus ring are drawn
    // outside the card and are not clipped.
    base: {
      borderRadius: radii.kanso2xl,
      overflow: 'hidden',
    },
    // The page's default card.
    elevated: {
      backgroundColor: colors.kansoSurface,
      boxShadow: shadows.kanso1,
    },
    // Material Design's filled card, deprecated: Kanso's recess, with no
    // shadow and no border.
    filled: {
      backgroundColor: colors.surfaceSunken,
    },
    // An interactive card's boundary under forced colours on the web, where
    // the fill and the shadow are painted over and a border is kept, as
    // web's `interactiveBoundary` draws one. The mode recolours it.
    forcedBoundary: {
      borderColor: colors.ink,
      borderWidth: 1,
    },
    // The flat card a consumer presses: its border is a control's boundary
    // now, so it takes `outline`, 3:1 against the paper and the surface.
    interactiveOutlined: {
      borderColor: colors.outline,
    },
    // The page's flat card.
    outlined: {
      backgroundColor: colors.kansoSurface,
      borderColor: colors.divider,
      borderWidth: 1,
    },
  }),
)

// Kanso's disabled card, as its disabled button: the container at 12% of
// `ink`, translucent over whatever the card sits on, its border at the same
// 12% where it has one, and no shadow; what the card holds at 38%.
const disabledStylesOf = themedStyles(({ colors, stateLayerOpacity }) => {
  const container = withOpacity(
    colors.ink,
    stateLayerOpacity.kansoDisabledContainer,
  )

  return StyleSheet.create({
    container: {
      backgroundColor: container,
      borderColor: container,
      boxShadow: 'none',
    },
    content: {
      opacity: stateLayerOpacity.kansoDisabledContent,
    },
  })
})

const styles = StyleSheet.create({
  // What an interactive card's children sit in, filling a card stretched
  // taller than them, as a static card's children are laid out in the card
  // itself. It is what fades while disabled, apart from the container.
  content: {
    flexGrow: 1,
  },
})

/**
 * A surface holding related content.
 *
 * ```tsx
 * <Card interactive onPress={open}>
 *   <Text variant="titleMedium">Headline</Text>
 * </Card>
 * ```
 *
 * ```tsx
 * <Card variant="outlined">
 *   <Text variant="titleMedium">Headline</Text>
 * </Card>
 * ```
 *
 * A card is a `View` with no role, unless it is `interactive`: then it is a
 * `Pressable` announced as a button, or as a link given `href`, which presses
 * as a whole. Web's `render` has no counterpart, since native has no element
 * to choose, and `href` is how a card leads somewhere instead. The press
 * props belong to an interactive card alone, so a static card given
 * `onPress` is a compile error rather than a press that never fires.
 *
 * A card fills the column it sits in, as any view in a React Native column
 * does. `style`, `ref` and `testID` land on the card's own view.
 */
function Card(props: CardProps) {
  if (props.variant === 'filled') {
    warnDeprecated(
      'Card',
      'variant="filled"',
      'draws on surface-sunken with no shadow. Use variant="elevated" or "outlined"',
    )
  }

  return props.interactive === true ? (
    <InteractiveCard {...props} />
  ) : (
    <StaticCard {...props} />
  )
}

/**
 * The colour a card's content sits on: its fill, a `style` background in
 * place of it, or the paper under a disabled card's translucent one.
 */
function groundOf(
  theme: ResolvedTheme,
  variant: CardVariant,
  isDisabled: boolean,
  style: StyleProp<ViewStyle>,
) {
  if (isDisabled) {
    return theme.colors.paper
  }
  return (
    StyleSheet.flatten(style)?.backgroundColor ??
    (variant === 'filled'
      ? theme.colors.surfaceSunken
      : theme.colors.kansoSurface)
  )
}

function InteractiveCard({
  children,
  href,
  interactive: _interactive,
  isDisabled = false,
  onBlur,
  onFocus,
  onHoverIn,
  onHoverOut,
  onPress,
  onPressIn,
  onPressOut,
  padding = 'default',
  style,
  variant = 'elevated',
  ...props
}: CardBaseProps & InteractiveCardForm) {
  const theme = useTheme()
  const press = useLinkPress(href, onPress)
  const feedback = usePressFeedback({
    color: theme.colors.ink,
    disabled: isDisabled,
    kanso: true,
    onBlur,
    onFocus,
    onHoverIn,
    onHoverOut,
    onPressIn,
    onPressOut,
  })

  const own = stylesOf(theme)
  const disabled = disabledStylesOf(theme)
  // The outlined card has its border already.
  const boundary = useForcedColors() && variant !== 'outlined'

  return (
    <Pressable
      role={href === undefined ? 'button' : 'link'}
      {...props}
      {...feedback.handlers}
      disabled={isDisabled}
      onPress={press}
      style={composeStyles<ViewStyle>(
        own.base,
        own[variant],
        variant === 'outlined' ? own.interactiveOutlined : undefined,
        boundary ? own.forcedBoundary : undefined,
        paddingOf(theme, padding, boundary ? 'outlined' : variant),
        isDisabled && disabled.container,
        feedback.ring,
        style,
      )}
    >
      <Ground fill={groundOf(theme, variant, isDisabled, style)}>
        <View
          style={composeStyles<ViewStyle>(
            styles.content,
            isDisabled && disabled.content,
          )}
        >
          {children}
        </View>
      </Ground>
      {feedback.layer}
    </Pressable>
  )
}

// The card's padding: none, Kanso's 16dp, or 16dp less the flat card's
// border.
function paddingOf(
  theme: ResolvedTheme,
  padding: 'default' | 'none',
  variant: CardVariant,
) {
  const own = paddings(theme)
  if (padding === 'none') {
    return own.none
  }
  return variant === 'outlined' ? own.outlined : own.default
}

function StaticCard({
  interactive: _interactive,
  isDisabled: _isDisabled,
  padding = 'default',
  style,
  variant = 'elevated',
  ...props
}: CardBaseProps & StaticCardForm) {
  const theme = useTheme()
  const own = stylesOf(theme)

  return (
    <Ground fill={groundOf(theme, variant, false, style)}>
      <View
        {...props}
        style={composeStyles<ViewStyle>(
          own.base,
          own[variant],
          paddingOf(theme, padding, variant),
          style,
        )}
      />
    </Ground>
  )
}

export type { CardProps, CardVariant }

export { Card }
