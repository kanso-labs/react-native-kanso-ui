import type { ColorValue, ViewStyle } from 'react-native'

import { I18nManager, StyleSheet, View } from 'react-native'

import type { OverlaySide, Rect } from '../../overlay/placement'

import { useTheme } from '../../theme/scope'
import { composeStyles } from '../../theme/styles'

// A popover's arrow, kanso-ui's: a 14dp square with a 2dp corner, turned 45°
// into a diamond, centred on the panel's edge facing the trigger, so half of
// it shows as a point reaching out from the panel toward the middle of the
// trigger. The sizes are literals, as web's are: they draw one shape rather
// than a step a theme resizes, and no token holds a 2dp corner.
//
// **It is part of the panel's surface.** It is the panel's first child, drawn
// over the panel's fill and shadow and under what the panel holds, in the
// panel's own fill, and it casts the panel's shadow, so the point is edged as
// the rest of the panel is. A view around it, as wide as the point and its
// shadow's room and reaching from the panel's edge outward, clips it there,
// so the half under the panel, and the shadow it casts on the panel, are
// never drawn, as web's `clip-path` does.
//
// **It points at the trigger wherever the panel ends up.** Its place along
// the edge is the trigger's middle, measured from the frames
// src/overlay's placement reports, so it moves with a panel shifted along
// its side to fit the window, and comes round with a panel flipped to the
// other side, which reports its new side. It stays `ARROW_INSET` past its
// own half width from either end of the edge, clear of the panel's corner.
// `start` and `end` reach it already turned to a physical side for a
// right-to-left layout, as the placement resolves them.
//
// **Under forced colours on the web** the panel keeps a 1dp edge in place
// of its fill, and the diamond's two edges that face away from the panel take
// the same edge, so the outline runs out round the point and back. Its clip
// then starts at the edge's outer side, so the diamond covers the panel's
// edge where the two cross. iOS and Android have no such mode.

/** The square's side, before it is turned. */
const ARROW_SIZE = 14

/**
 * How far the point reaches past the panel's edge: half the turned square's
 * diagonal, less what its 2dp corner rounds off. The panel moves this much
 * further from its trigger, so `sideOffset` stays the gap between the
 * trigger and the point.
 */
const ARROW_REACH = 9

/**
 * How close the arrow's centre comes to either end of the panel's edge, past
 * its own half width, clear of a corner of up to `radii.md`'s 12dp.
 */
const ARROW_INSET = 16

// How far the clip reaches past the diamond on the three sides away from the
// panel, so its shadow shows there whole: the second elevation's largest
// offset and blur come to 28dp.
const ARROW_ROOM = 40

const ARROW_CORNER = 2

const HALF = ARROW_SIZE / 2

// Which two of the turned square's edges face away from the panel on each
// side it opens on. Turned clockwise, the square's top left corner is the
// point above, its top right the point to the right, and so on round.
const OUTWARD_EDGES = {
  bottom: ['top', 'left'],
  left: ['top', 'right'],
  right: ['bottom', 'left'],
  top: ['bottom', 'right'],
} as const satisfies Record<
  OverlaySide,
  readonly ('bottom' | 'left' | 'right' | 'top')[]
>

// Each edge's border width, by the side it is on.
const BORDER_WIDTHS = {
  bottom: 'borderBottomWidth',
  left: 'borderLeftWidth',
  right: 'borderRightWidth',
  top: 'borderTopWidth',
} as const

type PanelArrowProps = {
  readonly anchor: Rect
  /** Whether the panel draws its forced-colours edge. */
  readonly edged: boolean
  readonly fill: ColorValue
  readonly panel: Rect
  readonly side: OverlaySide
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
  },
  diamond: {
    borderRadius: ARROW_CORNER,
    height: ARROW_SIZE,
    position: 'absolute',
    transform: [{ rotate: '45deg' }],
    width: ARROW_SIZE,
  },
})

/**
 * Where along the panel's edge the arrow's centre sits, measured from the
 * edge's left or top end: the trigger's middle, kept `ARROW_INSET` past the
 * arrow's half width from either end, or the edge's middle on a panel too
 * short for both.
 */
function arrowCentre(anchor: Rect, panel: Rect, side: OverlaySide) {
  const across = side === 'top' || side === 'bottom'
  const length = across ? panel.width : panel.height
  const target = across
    ? anchor.x + anchor.width / 2 - panel.x
    : anchor.y + anchor.height / 2 - panel.y
  const least = ARROW_INSET + HALF

  if (length < least * 2) {
    return length / 2
  }
  return Math.min(Math.max(target, least), length - least)
}

// The diamond's forced-colours edges on `side`; see the header.
function edgesOf(side: OverlaySide): ViewStyle {
  const style: Record<string, number | string> = { borderColor: 'CanvasText' }

  for (const edge of OUTWARD_EDGES[side]) {
    style[
      BORDER_WIDTHS[edge === 'left' || edge === 'right' ? physical(edge) : edge]
    ] = 1
  }
  return style
}

// The diamond's fill and shadow, the panel's own.
function paintOf(fill: ColorValue, shadow: ViewStyle['boxShadow']): ViewStyle {
  return { backgroundColor: fill, boxShadow: shadow }
}

/**
 * The arrow on a placed panel's edge facing its trigger; see the header.
 * Drawn as the panel's first child, from the frames src/overlay's placement
 * reports.
 */
function PanelArrow({ anchor, edged, fill, panel, side }: PanelArrowProps) {
  const { shadows } = useTheme()
  const { clip, diamond } = placesOf(anchor, panel, side, edged ? 1 : 0)

  return (
    <View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={composeStyles<ViewStyle>(styles.clip, clip)}
      testID="popover-arrow"
    >
      <View
        style={composeStyles<ViewStyle>(
          styles.diamond,
          diamond,
          paintOf(fill, shadows.elevation2),
          edged ? edgesOf(side) : undefined,
        )}
        testID="popover-arrow-diamond"
      />
    </View>
  )
}

// React Native swaps `left` and `right` in a right-to-left layout unless an
// app turns that off, as src/overlay's placement says, and the arrow is
// placed in physical coordinates, so a physical side is named by its swapped
// key there.
function physical(key: 'left' | 'right'): 'left' | 'right' {
  if (!(I18nManager.isRTL && I18nManager.doLeftAndRightSwapInRTL)) {
    return key
  }
  return key === 'left' ? 'right' : 'left'
}

// The clip's place and size on the panel, and the diamond's inside it; see
// the header. The clip's side lying on the panel's edge is the one facing
// the panel: its bottom or right on `bottom` and `right`, where the clip
// lies above or to the left of the panel, and its top or left on the other
// two. Written as plain functions, keyed through `physical`, which the React
// Compiler would not take inside the component.
function placesOf(
  anchor: Rect,
  panel: Rect,
  side: OverlaySide,
  edge: number,
): { readonly clip: ViewStyle; readonly diamond: ViewStyle } {
  const centre = arrowCentre(anchor, panel, side) - edge
  const inner =
    side === 'bottom' || side === 'right' ? ARROW_ROOM - HALF : -HALF
  const outside = -ARROW_ROOM - edge
  const left = physical('left')
  const clip: Record<string, number> = {}
  const diamond: Record<string, number> = {}

  if (side === 'top' || side === 'bottom') {
    clip[side === 'bottom' ? 'top' : 'bottom'] = outside
    clip.height = ARROW_ROOM
    clip.width = ARROW_ROOM * 2
    clip[left] = centre - ARROW_ROOM
    diamond[left] = ARROW_ROOM - HALF
    diamond.top = inner
  } else {
    clip[physical(side === 'right' ? 'left' : 'right')] = outside
    clip.height = ARROW_ROOM * 2
    clip.top = centre - ARROW_ROOM
    clip.width = ARROW_ROOM
    diamond[left] = inner
    diamond.top = ARROW_ROOM - HALF
  }
  return { clip, diamond }
}

export { ARROW_REACH, arrowCentre, PanelArrow }
