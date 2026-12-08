import type { ViewStyle } from 'react-native'

import type { Palette } from './palettes'
import type { ButtonStyles } from './slots'

import { OUTLINE_WIDTH } from '.'
import { palette } from './palettes'

/**
 * A button's palette with what a `ButtonStylesContext` gives it laid over the
 * variant's: the colour of the label, the icon and the state layers, the
 * container's fill and its edge's colour. They are laid over a disabled
 * button's palette too, so a disabled button under one draws at full colour;
 * the snackbar and the spotlight card, the surfaces that give them, draw no
 * disabled button. A surface that does would pass its own disabled colours.
 */
function paletteWith(colors: Palette, own: ButtonStyles | null): Palette {
  if (own === null) {
    return colors
  }
  const { color = colors.content, edge, fill } = own
  if (own.color === undefined && edge === undefined && fill === undefined) {
    return colors
  }
  return palette(color, {
    ...colors.container,
    ...(fill === undefined ? undefined : { backgroundColor: fill }),
    ...(edge === undefined ? undefined : { borderColor: edge }),
  })
}

/**
 * The style a `ButtonStylesContext` lays over a button: its height, and an
 * icon button's width, with the block padding given up so the label stays
 * centred in it; its edge, drawn inside its size; the padding either side of
 * the label; and the focus ring's colour while the ring shows. `edged` says
 * whether the button draws an edge of its own, which an edge given here
 * recolours rather than adds to.
 */
function stylesWith(
  own: ButtonStyles | null,
  ring: undefined | ViewStyle,
  square = false,
  edged = false,
): undefined | ViewStyle {
  if (own === null) {
    return undefined
  }
  const { edge, height, inlinePadding } = own
  const border = edged || edge !== undefined ? OUTLINE_WIDTH : 0
  return {
    ...(height === undefined
      ? undefined
      : square
        ? { height, minHeight: height, width: height }
        : { minHeight: height, paddingVertical: 0 }),
    ...(edge === undefined || edged
      ? undefined
      : { borderWidth: OUTLINE_WIDTH }),
    ...(inlinePadding === undefined || square
      ? undefined
      : { paddingHorizontal: inlinePadding - border }),
    ...(ring === undefined || own.ring === undefined
      ? undefined
      : { outlineColor: own.ring }),
  }
}

export { paletteWith, stylesWith }
