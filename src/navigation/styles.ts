import { StyleSheet } from 'react-native'

import { TARGET_SIZE } from '../press'
import { themedStyles } from '../theme/styles'

// The pill a bar's or a collapsed rail's destination holds its icon in:
// 56dp by 32dp, the icon centred in it, the same in Kanso's bar and in the
// rail's Material Design page.
const INDICATOR = { height: 32, width: 56 } as const

// Kanso's pill is rounded to half its height, 16dp, which no radius step
// holds: `radius-kanso-lg` is 16 by value, not by meaning.
const BAR_PILL_RADIUS = INDICATOR.height / 2

// Kanso's bar destination: at least the 52dp the bar's 8dp above and 12dp
// below leave of its 72.
const BAR_ITEM_HEIGHT = 52

// Kanso's pane row, 44dp, and the 22dp icon it holds, which no sizing step
// holds: Kanso's icon steps are 16, 20, 24 and 40. On iOS and Android the
// row is at least `TARGET_SIZE` instead; see src/navigation's header.
const PANE_ROW_HEIGHT = 44
const PANE_ICON = 22

// Kanso's pane row's label, 14/20, which is none of its type roles:
// `t-body` is 15/20 and `t-label` 13/18. The page's own figures, as
// kanso-ui writes them.
const PANE_LABEL = { lineHeight: 20, size: 14 } as const

// The pane's selection bar, 3dp by 18dp with 2dp corners, 4dp inside the
// current row's start edge.
const SELECTION_BAR = { height: 18, radius: 2, width: 3 } as const

// An expanded rail's pill, the rail page's 56dp.
const EXPANDED_PILL_HEIGHT = 56

// A collapsed rail destination's padding above the indicator and below the
// label: 6, 32, 4 and 16, then 6, the rail page's 64dp.
const VERTICAL_PADDING = 6

const styles = StyleSheet.create({
  // The current destination's fill: behind the icon in the bar's pill and a
  // collapsed rail's indicator, and behind the whole of an expanded rail's
  // pill.
  fill: {
    bottom: 0,
    end: 0,
    position: 'absolute',
    start: 0,
    top: 0,
  },
  // An icon, and the badge on it, never squeezed by a long label.
  icon: {
    alignItems: 'center',
    flexShrink: 0,
    justifyContent: 'center',
  },
  // The label keeps to one line at the device's own text size: a
  // destination's name is a word or two, and one broken over two lines would
  // push its neighbours apart. Cut short with an ellipsis where the
  // destination is narrower than it.
  label: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  // A bar's or a collapsed rail's label once the text is enlarged, on as
  // many lines as it takes, each centred under the pill. It spans the
  // destination rather than its own width, so Android lays it out at the
  // width it measured it at: laid out again at its own width, rounded to the
  // pixel, a word that fit by a fraction lost its last letter to a line the
  // label had no room for, "Toda" for "Today" (#851).
  labelWrapped: {
    alignSelf: 'stretch',
    textAlign: 'center',
  },
  // A pane row on iOS and Android, at least a touch target tall.
  paneTarget: {
    minHeight: TARGET_SIZE,
  },
  // A destination without a browser's own ring. The destination is what
  // takes focus and draws the ring, on itself or on its indicator, so a
  // browser's ring round it as well would be a second treatment for one
  // focus. Solid as well as no width: a browser's ring is the `auto` style,
  // which ignores the width. The destination's own ring is composed after
  // this and wins where it is on the destination itself.
  unringed: {
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
})

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    // Kanso's bar destination: an equal column of the bar, the pill with the
    // label 4dp under it, 4dp in from either side of its column so a label
    // cut short never touches the next, at least 52dp tall and taller with
    // an enlarged label. Its corners are the focus ring's. Reversed, since
    // the label comes first in the tree; its content starts at the top, the
    // end of a reversed column, so a label wrapped onto more lines than its
    // neighbours' hangs under a pill still in line with theirs.
    bar: {
      alignItems: 'center',
      borderRadius: radii.kansoMd,
      flexBasis: 0,
      flexDirection: 'column-reverse',
      flexGrow: 1,
      gap: spacing.kansoXs,
      justifyContent: 'flex-end',
      minHeight: BAR_ITEM_HEIGHT,
      minWidth: 0,
      paddingHorizontal: spacing.kansoXs,
    },
    // Kanso's 56 by 32 pill, which holds the icon, the fill, the layers and
    // the ripple.
    barPill: {
      alignItems: 'center',
      borderRadius: BAR_PILL_RADIUS,
      flexShrink: 0,
      height: INDICATOR.height,
      justifyContent: 'center',
      width: INDICATOR.width,
    },
    // A collapsed rail's destination: the indicator with the label 4dp under
    // it, as wide as the rail and 4dp in from either edge, which leaves a
    // label 88dp of the rail's 96. It keeps its 64dp in a rail too short for
    // every destination, which scrolls them instead. Reversed, since the
    // label comes first in the tree.
    collapsed: {
      alignItems: 'center',
      alignSelf: 'stretch',
      flexDirection: 'column-reverse',
      flexShrink: 0,
      gap: spacing.xs,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
      paddingVertical: VERTICAL_PADDING,
    },
    // An expanded rail's destination: the rail page's 56dp pill, holding the
    // icon and the label side by side, 16dp in at either end and 8dp between
    // the two, as wide as what it holds and no wider than the rail. A height
    // that is a minimum, so a larger text size grows the pill rather than
    // cutting its label. Reversed, since the label comes first in the tree.
    expanded: {
      alignItems: 'center',
      alignSelf: 'flex-start',
      borderRadius: radii.pill,
      flexDirection: 'row-reverse',
      flexShrink: 0,
      gap: spacing.sm,
      maxWidth: '100%',
      minHeight: EXPANDED_PILL_HEIGHT,
      paddingHorizontal: spacing.lg,
    },
    // The active indicator of a collapsed rail's destination, which draws the
    // layers and the ring as well as the fill.
    indicator: {
      alignItems: 'center',
      borderRadius: radii.pill,
      flexShrink: 0,
      height: INDICATOR.height,
      justifyContent: 'center',
      width: INDICATOR.width,
    },
    // Kanso's pane row: 44dp with 12dp corners, 16dp in at its start and
    // 12dp at its end, its icon and label 12dp apart. A minimum rather than
    // a height, so an enlarged label grows the row.
    pane: {
      alignItems: 'center',
      borderRadius: radii.kansoMd,
      flexDirection: 'row',
      gap: spacing.kansoMd,
      minHeight: PANE_ROW_HEIGHT,
      paddingEnd: spacing.kansoMd,
      paddingStart: spacing.kansoLg,
    },
    // The current row, lifted onto the surface.
    paneCurrent: {
      backgroundColor: colors.kansoSurface,
    },
    // A row whose label the reader has enlarged, padded above and below so
    // its lines keep clear of the corners, as web's is.
    paneEnlarged: {
      paddingVertical: spacing.kansoSm,
    },
    // The 22dp icon's box, which grows to hold a project's avatar.
    paneIcon: {
      alignItems: 'center',
      flexShrink: 0,
      justifyContent: 'center',
      minHeight: PANE_ICON,
      minWidth: PANE_ICON,
    },
    // The fill's corners, the pill's.
    pill: {
      borderRadius: radii.pill,
    },
    // The selection bar, centred on the row's height, 4dp inside its start.
    selectionBar: {
      backgroundColor: colors.accent,
      borderRadius: SELECTION_BAR.radius,
      height: SELECTION_BAR.height,
      marginTop: -SELECTION_BAR.height / 2,
      pointerEvents: 'none',
      position: 'absolute',
      start: spacing.kansoXs,
      top: '50%',
      width: SELECTION_BAR.width,
    },
    // The trailing figure, at the row's end.
    trailing: {
      flexShrink: 0,
      marginStart: 'auto',
    },
  }),
)

export { BAR_PILL_RADIUS, INDICATOR, PANE_ICON, PANE_LABEL, styles, stylesOf }
