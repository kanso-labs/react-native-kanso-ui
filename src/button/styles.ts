import type { ViewStyle } from 'react-native'

import type { Palette } from './palettes'
import type { ButtonStyles } from './slots'

import { palette } from './palettes'

/**
 * A button's palette with the colour a `ButtonStylesContext` gives it laid
 * over the variant's: the label, the icon and the state layers, over the
 * variant's own container. The colour is laid over a disabled button's
 * palette too, so a disabled button under one draws at full colour; the
 * snackbar, the one surface that gives a colour, draws no disabled button.
 * A surface that does would pass its own disabled colour.
 */
function paletteWith(colors: Palette, own: ButtonStyles | null): Palette {
  return own?.color === undefined
    ? colors
    : palette(own.color, colors.container)
}

/**
 * The style a `ButtonStylesContext` lays over a button: its height, and an
 * icon button's width, with the block padding given up so the label stays
 * centred in it, and the focus ring's colour while the ring shows.
 */
function stylesWith(
  own: ButtonStyles | null,
  ring: undefined | ViewStyle,
  square = false,
): undefined | ViewStyle {
  if (own === null) {
    return undefined
  }
  const { height } = own
  return {
    ...(height === undefined
      ? undefined
      : square
        ? { height, minHeight: height, width: height }
        : { minHeight: height, paddingVertical: 0 }),
    ...(ring === undefined || own.ring === undefined
      ? undefined
      : { outlineColor: own.ring }),
  }
}

export { paletteWith, stylesWith }
