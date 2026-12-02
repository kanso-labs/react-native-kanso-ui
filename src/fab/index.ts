import type { ViewStyle } from 'react-native'

import { StyleSheet } from 'react-native'

import type { Palette } from '../button/palettes'
import type { ResolvedTheme } from '../theme/scope'

import { palettesOf } from '../button/palettes'
import { warnDeprecatedSize } from '../button/size'
import { themedStyles } from '../theme/styles'

// The FAB's metrics and colours, shared by Fab and by the FAB that opens
// FabMenu, which is the same button until its menu opens, as web's
// src/fab/styles.ts is shared. Apart from either component, and outside
// `src/components`, which holds the public components alone. Fab's header
// gives the values and where they come from.

/** A FAB's container colour and the colour drawn on it. */
type FabColors = { readonly container: string; readonly content: string }

/**
 * Kanso's one FAB size, `md`, 56dp. `lg` and `xl`, the medium and large FABs
 * at 80dp and 96dp once, are deprecated and draw it too.
 */
type FabSize = 'lg' | 'md' | 'xl'

/**
 * The colour a FAB is drawn in: `ink`, Kanso's FAB, or `accent`, the
 * product's colour. `primary`, `secondary` and `tertiary` are deprecated:
 * `primary` draws `accent`, and the other two `ink`.
 */
type FabTone = 'accent' | 'ink' | 'primary' | 'secondary' | 'tertiary'

/**
 * `filled` draws the tone itself, Kanso's FAB; `tonal` its quieter pair,
 * `container` for ink and `accent-soft` for accent.
 */
type FabVariant = 'filled' | 'tonal'

// The Kanso tone each tone draws: itself, or the nearest to what a
// deprecated one meant.
const KANSO_TONES: Readonly<Record<FabTone, 'accent' | 'ink'>> = {
  accent: 'accent',
  ink: 'ink',
  primary: 'accent',
  secondary: 'ink',
  tertiary: 'ink',
}

/**
 * The FAB's corner at rest, `radius-kanso-lg`, and the one a press tightens
 * it to, `radius-kanso-md`: Kanso's Fab page's change of shape as well as
 * tone.
 */
function fabCornersOf({ radii }: ResolvedTheme) {
  return { pressed: radii.kansoMd, rest: radii.kansoLg }
}

/**
 * The size a FAB draws for the one it was given, which is always Kanso's
 * one, warning in development about a deprecated `lg` or `xl`.
 */
function fabDrawnSize(size: FabSize, component: string): 'md' {
  if (size !== 'md') {
    warnDeprecatedSize(component, size, 'md')
  }
  return 'md'
}

/** The FAB on its own: Kanso's 56dp square. */
const fabSizesOf = themedStyles(({ sizing }) =>
  StyleSheet.create({
    md: { height: sizing.kansoControlXl, width: sizing.kansoControlXl },
  }),
)

/**
 * The extended form: Kanso's 56dp tall, 16dp in from the start and 20dp from
 * the end, with 8dp before the label. The height is a floor rather than a
 * fixed size, so a label the device's text size enlarges grows the button
 * rather than spilling out of it, which web's fixed height has no need to
 * allow for.
 */
const extendedFabSizesOf = themedStyles(({ sizing, spacing }) =>
  StyleSheet.create({
    md: {
      columnGap: spacing.kansoSm,
      minHeight: sizing.kansoControlXl,
      paddingEnd: spacing.kansoXl,
      paddingStart: spacing.kansoLg,
    },
  }),
)

/**
 * The extended label's type: `t-label-strong` at the size `t-body-strong`
 * carries, 16dp, as Kanso's `k-fab` sets it.
 */
const fabLabelOf = themedStyles(({ typography }) =>
  StyleSheet.create({
    label: { fontSize: typography.tBodyStrongSize },
  }),
)

/**
 * The colour pairs, by variant and tone: Kanso's FAB is `ink`, or `accent`
 * where it is the screen's one highlighted action, and `tonal` draws the
 * tone's quieter pair. `action` is what a FabMenu's actions draw: Kanso's
 * floating surface for ink, and the accent's soft pair for accent. Plain
 * colours, for FabMenu's FAB, which eases from one pair to another as its
 * menu opens.
 */
const fabColorsOf = themedStyles(
  ({
    colors,
  }): Readonly<
    Record<'action' | FabVariant, Readonly<Record<FabTone, FabColors>>>
  > => {
    const pairs = {
      action: {
        accent: { container: colors.accentSoft, content: colors.onAccentSoft },
        ink: { container: colors.kansoSurface, content: colors.ink },
      },
      filled: {
        accent: { container: colors.accent, content: colors.onAccent },
        ink: { container: colors.ink, content: colors.onInk },
      },
      tonal: {
        accent: { container: colors.accentSoft, content: colors.onAccentSoft },
        ink: { container: colors.container, content: colors.ink },
      },
    }

    return {
      action: byTone(pairs.action),
      filled: byTone(pairs.filled),
      tonal: byTone(pairs.tonal),
    }
  },
)

/**
 * The colour pairs as the palettes a button draws, and Kanso's one disabled
 * look every button shares, as src/button/palettes.ts draws it.
 */
const fabPalettesOf = themedStyles(
  (
    theme,
  ): {
    readonly action: Readonly<Record<FabTone, Palette>>
    readonly disabled: Palette
    readonly filled: Readonly<Record<FabTone, Palette>>
    readonly tonal: Readonly<Record<FabTone, Palette>>
  } => {
    const pairs = fabColorsOf(theme)

    return {
      action: palettesFor(pairs.action),
      disabled: palettesOf(theme).disabled,
      filled: palettesFor(pairs.filled),
      tonal: palettesFor(pairs.tonal),
    }
  },
)

const fabShadowsOf = themedStyles(({ shadows }) =>
  StyleSheet.create({
    floating: { boxShadow: shadows.kanso2 },
  }),
)

// Every tone, the deprecated ones drawing the Kanso tone they map to.
function byTone(
  pairs: Readonly<Record<'accent' | 'ink', FabColors>>,
): Readonly<Record<FabTone, FabColors>> {
  return {
    accent: pairs[KANSO_TONES.accent],
    ink: pairs[KANSO_TONES.ink],
    primary: pairs[KANSO_TONES.primary],
    secondary: pairs[KANSO_TONES.secondary],
    tertiary: pairs[KANSO_TONES.tertiary],
  }
}

/** The side of the icon a FAB draws: Kanso's 24dp. */
function fabIconSizeOf({ sizing }: ResolvedTheme): number {
  return sizing.kansoIconLg
}

/**
 * The shadow a FAB draws: Kanso's floating level, `shadow-kanso-2`, in every
 * state, since nothing lifts on hover, and none while disabled, since a
 * shadow says a control is there to press.
 */
function fabShadowOf(
  isDisabled: boolean,
  theme: ResolvedTheme,
): undefined | ViewStyle {
  return isDisabled ? undefined : fabShadowsOf(theme).floating
}

function palette({ container, content }: FabColors): Palette {
  return {
    container: { backgroundColor: container },
    content,
    label: { color: content },
  }
}

function palettesFor(
  pairs: Readonly<Record<FabTone, FabColors>>,
): Readonly<Record<FabTone, Palette>> {
  return {
    accent: palette(pairs.accent),
    ink: palette(pairs.ink),
    primary: palette(pairs.primary),
    secondary: palette(pairs.secondary),
    tertiary: palette(pairs.tertiary),
  }
}

export {
  extendedFabSizesOf,
  fabColorsOf,
  fabCornersOf,
  fabDrawnSize,
  fabIconSizeOf,
  fabLabelOf,
  fabPalettesOf,
  fabShadowOf,
  fabSizesOf,
}
export type { FabColors, FabSize, FabTone, FabVariant }
