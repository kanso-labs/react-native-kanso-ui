import { StyleSheet } from 'react-native'

import { themedStyles } from '../../theme/styles'

// How far back over what it is drawn on the count reaches, from its trailing
// edge, and how far above it the count stands: its top edge 2dp above the
// icon's and its leading edge 12dp in from the icon's trailing one, where
// web's count sits.
const OVERLAP = 12
const RISE = 2

// The dot's side, Material Design's 6dp, which Kanso's page has none of, and
// the count's least height and width, Kanso's 20dp.
const SMALL_SIZE = 6
const LARGE_SIZE = 20

// How far down the icon the count's bottom edge sits: its 20dp less the 2dp
// it stands above the icon.
const DROP = LARGE_SIZE - RISE

// The ring round a mark over an icon, as Kanso's avatar stack draws it, 2dp
// wide.
const RING = 2

// Kanso's count: 6dp either side of its number, set at 11/16, the page's own
// figures, between the type and spacing scales' steps.
const COUNT_INSET = 6
const COUNT_SIZE = 11
const COUNT_LINE = 16
const COUNT_WEIGHT = 700

const styles = StyleSheet.create({
  // A badge with nothing to be drawn on: the mark in the line, where what
  // comes before it puts it, so neither corner's placement applies.
  alone: {
    position: 'relative',
  },
  // What the badge is drawn on. It shrinks to what it holds along the row,
  // so its box is the icon's and the mark lands where the page puts it, and
  // lays a mark that joins the flow after the icon.
  anchor: {
    alignItems: 'flex-start',
    flexDirection: 'row',
  },
  // The count in the flow after the icon, 12dp back over it and 2dp above
  // it, which is where its own placement puts it, so what follows the icon
  // starts after the badge rather than under it.
  inFlow: {
    marginStart: -OVERLAP,
    position: 'relative',
    top: -RISE,
  },
  // The count over the top trailing corner of what it is drawn on, hung
  // from its pin's leading edge, from which it runs toward the end however
  // long its number, and standing on the pin, so a count taller than 20dp,
  // as a large OS text size makes it, rises above the icon rather than
  // growing down over it. It is out of the pin's flow so that Yoga measures
  // it at its number's own width: in the flow it was handed the pin's width,
  // which is none, and "999+" wrapped one character to a line, measured on
  // an iPhone.
  over: {
    bottom: 0,
    position: 'absolute',
    start: 0,
  },
  // Where the count's bottom leading corner goes: a pin of no size 12dp
  // inside the trailing edge and 18dp below the top, so the count it holds
  // starts where web's `calc(100% - 12px)` places it, its top 2dp above the
  // icon. A percentage inset would do it in one step on web, but React Native
  // lays out with Yoga's errata, which read a percentage on an absolute child
  // against the room its parent was offered rather than the parent's own box:
  // `start: '100%'` put the badge at the far edge of the row its icon sat in,
  // measured on an iPhone.
  pin: {
    end: OVERLAP,
    height: 0,
    position: 'absolute',
    top: DROP,
    width: 0,
  },
  // The dot's 6dp square.
  small: {
    height: SMALL_SIZE,
    width: SMALL_SIZE,
  },
  // The dot on what it is drawn on, filling its top trailing 6dp square.
  smallOver: {
    end: 0,
    position: 'absolute',
    top: 0,
  },
  // The space before the count, out of the flow, so it sets the count apart
  // from the text before it without moving anything.
  space: {
    position: 'absolute',
  },
  // What a screen reader hears in the mark's place, given `label`: text no
  // one sees, out of the flow and a point across, as web's visually hidden
  // text is.
  spoken: {
    height: 1,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    width: 1,
  },
})

const stylesOf = themedStyles(({ colors, radii }) =>
  StyleSheet.create({
    // The count, in the plain face at weight 700 with tabular figures, so a
    // count that changes does not change the badge's width digit by digit.
    // The face is set beside this, chosen at render as every role's is.
    count: {
      color: colors.onInk,
      fontSize: COUNT_SIZE,
      fontVariant: ['tabular-nums'],
      fontWeight: '700',
      letterSpacing: 0,
      lineHeight: COUNT_LINE,
    },
    // The mark under forced colours on the web, where its fill is painted
    // over and a border is kept, as web's mark draws one; inside the mark's
    // box, so it keeps its size. The mode recolours it.
    forced: {
      borderColor: colors.ink,
      borderWidth: 1,
    },
    // Kanso's count: at least 20dp tall and as wide, round for one digit,
    // 6dp either side of its number. A minimum rather than a size, so a
    // larger text size the device asks for grows the badge rather than
    // cutting the number.
    large: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: LARGE_SIZE,
      minWidth: LARGE_SIZE,
      paddingHorizontal: COUNT_INSET,
    },
    // The fill and corner both marks share, `ink` because Kanso keeps
    // `critical` for errors and the accent for now, and a count of what
    // waits is neither. It takes no touches, so a press on it lands on what
    // it is drawn on.
    mark: {
      backgroundColor: colors.ink,
      borderRadius: radii.kansoPill,
      pointerEvents: 'none',
    },
    // A mark in the line, or in the flow beside its icon, wears no ring:
    // nothing is under it to keep it off.
    ringless: {
      boxShadow: 'none',
    },
  }),
)

/**
 * The ring round a mark over an icon: a 2dp spread of the ground's colour,
 * as Kanso's avatar stack draws its `--k-ring`, so an `ink` mark stays apart
 * from the icon it overlaps. A shadow rather than a border, so it takes no
 * room and the mark keeps its size.
 */
function ringOf(ground: string) {
  return { boxShadow: `0 0 0 ${String(RING)}px ${ground}` }
}

export { COUNT_WEIGHT, ringOf, styles, stylesOf }
