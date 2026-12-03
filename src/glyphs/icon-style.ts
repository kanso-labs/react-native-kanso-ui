import type { ColorValue } from 'react-native'

import { createContext, use } from 'react'

import type { ResolvedTheme } from '../theme/scope'

import { useTheme } from '../theme/scope'

/**
 * A step of kanso-ui-core's icon scale, as the theme keys it: `iconXs` 16,
 * `iconSm` 18, `iconMd` 20, `iconLg` 24 and `iconXl` 40 by default.
 */
type IconStep = Extract<keyof ResolvedTheme['sizing'], `icon${string}`>

/** The colour and size a slot gives the icon drawn in it. */
type IconStyle = {
  /** The colour the icon fills with. */
  readonly color?: ColorValue
  /** The side of the icon's square, in dp. */
  readonly size: number
}

/** A step of Kanso's icon scale, which a Kanso slot draws its icon at. */
type KansoIconStep = Extract<
  keyof ResolvedTheme['sizing'],
  `kansoIcon${string}`
>

// Outside any slot there is no context, and an icon draws at the scale's large
// step, the 24dp grid Material Symbols are drawn on, in whatever colour its own
// drawing falls back to.
const IconStyleContext = createContext<IconStyle | null>(null)

// One outside-a-slot style per theme, so every icon outside a slot is handed
// the same object for as long as the theme is.
const unslotted = new WeakMap<ResolvedTheme, IconStyle>()

/**
 * The side of an icon drawn at `size`: the theme's value for a step, so a theme
 * that restates the step reaches the icon, or a length in dp as it stands. A
 * length is for a size the spec page gives that no step holds, such as the
 * 32dp of a large button, and the call site says so beside it.
 */
function iconSizeOf(
  sizing: ResolvedTheme['sizing'],
  size: IconStep | number,
): number {
  return typeof size === 'number' ? size : sizing[size]
}

/**
 * The colour and size of the slot an icon sits in, as a slot that takes an
 * icon provides them. The library's own glyphs read it, and an icon of the
 * app's own reads it to match them. Outside every slot, the size is the
 * theme's `--kui-sizing-icon-lg`.
 *
 * ```tsx
 * function StarIcon() {
 *   const { color, size } = useIconStyle()
 *   return <Star color={color} size={size} />
 * }
 * ```
 */
function useIconStyle(): IconStyle {
  const slot = use(IconStyleContext)
  const theme = useTheme()

  if (slot !== null) {
    return slot
  }

  const known = unslotted.get(theme)

  if (known !== undefined) {
    return known
  }

  const style: IconStyle = { size: theme.sizing.iconLg }

  unslotted.set(theme, style)

  return style
}

export { iconSizeOf, IconStyleContext, useIconStyle }
export type { IconStep, IconStyle, KansoIconStep }
