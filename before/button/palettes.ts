import type { TextStyle, ViewStyle } from 'react-native'

import { withOpacity } from '../theme/color'
import { themedStyles } from '../theme/styles'

/** What a container draws: its own style, and the colour of what is on it. */
type Palette = {
  readonly container: ViewStyle
  readonly content: string
  readonly label: TextStyle
}

// Every container a button or an icon button draws, by the name web's styles
// give it, in Kanso's roles as web's Button and IconButton draw them. The two
// share their pairs, so the two components share the table: a filled icon
// button is a filled button's colours around an icon. A toggle's unselected
// container is the plain variant's own where the two agree, so it has no
// name of its own here.
type PaletteName =
  | 'accent'
  | 'critical'
  | 'disabled'
  | 'disabledEdged'
  | 'disabledText'
  | 'elevated'
  | 'filled'
  | 'filledToggle'
  | 'outlined'
  | 'selectedEdged'
  | 'selectedInk'
  | 'selectedLifted'
  | 'standard'
  | 'standardToggle'
  | 'text'
  | 'tonal'
  | 'tonalToggle'

function palette(content: string, container: ViewStyle = {}): Palette {
  return { container, content, label: { color: content } }
}

/**
 * The containers, from the theme's colour roles:
 *
 * - `filled` is Kanso's ink button, `on-ink` on `ink`, and `accent` the one
 *   highlighted action a screen exists for, `on-accent` on `accent`, which a
 *   page with no product colour draws in ink.
 * - `tonal` is `ink` on `container`, `outlined` `ink` inside a 1dp `outline`
 *   edge, the role Kanso gives every control boundary, and `text` an
 *   `accent` label over nothing.
 * - `critical` is `on-critical` on `critical`, for destructive actions only.
 * - `elevated`, deprecated, is Kanso's raised layer, an `ink` label on
 *   `kanso-surface`, whose shadow the button adds.
 * - `standard` is the icon button's `ink` icon over nothing, and
 *   `standardToggle` its toggle at rest, in `ink-muted`, so a selected one,
 *   in `ink`, differs from it without a press.
 *
 * A selected toggle keeps its variant: `selectedInk` fills ink, the filled
 * and elevated toggles' state, `selectedEdged` turns an outlined edge ink
 * round `container`, and `selectedLifted` lifts a tonal toggle to
 * `kanso-surface` inside an ink edge, whose shadow the button adds. The
 * filled toggle rests on `container`, since in ink it would already look
 * selected, and the tonal toggle carries its edge transparent at rest, so it
 * keeps its size as it is selected.
 *
 * **Disabled is one look for every variant**, as Kanso's is: `ink` at the
 * `kanso-disabled-container` opacity, 12%, behind content at
 * `kanso-disabled-content`, 38%, with no edge, layer or shadow, translucent
 * over whatever the button sits on, as web mixes them over `transparent`. A
 * text button and a standard icon button keep no container, an outlined icon
 * button keeps its edge at 12%, and a selected toggle keeps the 12% container
 * so its corner still shows which state it is in.
 */
const palettesOf = themedStyles(
  ({ colors, stateLayerOpacity }): Readonly<Record<PaletteName, Palette>> => {
    const disabledContainer = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContainer,
    )
    const disabledContent = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )

    return {
      accent: palette(colors.onAccent, { backgroundColor: colors.accent }),
      critical: palette(colors.onCritical, {
        backgroundColor: colors.critical,
      }),
      disabled: palette(disabledContent, {
        backgroundColor: disabledContainer,
        borderColor: 'transparent',
      }),
      disabledEdged: palette(disabledContent, {
        borderColor: disabledContainer,
      }),
      disabledText: palette(disabledContent, { borderColor: 'transparent' }),
      elevated: palette(colors.ink, { backgroundColor: colors.kansoSurface }),
      filled: palette(colors.onInk, { backgroundColor: colors.ink }),
      filledToggle: palette(colors.ink, { backgroundColor: colors.container }),
      outlined: palette(colors.ink, { borderColor: colors.outline }),
      selectedEdged: palette(colors.ink, {
        backgroundColor: colors.container,
        borderColor: colors.ink,
      }),
      selectedInk: palette(colors.onInk, {
        backgroundColor: colors.ink,
        borderColor: colors.ink,
      }),
      selectedLifted: palette(colors.ink, {
        backgroundColor: colors.kansoSurface,
        borderColor: colors.ink,
      }),
      standard: palette(colors.ink),
      standardToggle: palette(colors.inkMuted),
      text: palette(colors.accent),
      tonal: palette(colors.ink, { backgroundColor: colors.container }),
      tonalToggle: palette(colors.ink, {
        backgroundColor: colors.container,
        borderColor: 'transparent',
      }),
    }
  },
)

export { palette, palettesOf }
export type { Palette, PaletteName }
