import { StyleSheet } from 'react-native'

import { themedStyles } from '../theme/styles'

// The label row Kanso's Meter and ProgressIndicator pages both draw above
// their bar (`k-meter__head`), and the line Material Design's progress
// indicators page draws, which ProgressIndicator keeps for its two
// expressive forms, the wave and the buffer, as web's src/indicator does.
//
// The head row is Kanso's: the label in `t-label`, 13 on 18 at weight 500, in
// `ink-muted`, at the start, and the value at the end in the mono face at 14
// on 20 and weight 500, in `ink`, with tabular figures so a number that
// changes does not shift. The row and the bar under it are 6dp apart, which
// is Kanso's literal gap on both pages rather than a step of the spacing
// scale.
//
// Material Design's line names three parts, the active indicator, the track
// and the stop indicator at the end, at 4dp thick with 4dp between them, in
// Kanso's colours: the active indicator and the stop in `accent`, the track
// in `container`. The row is a flex row. The active indicator takes the
// value's share of the row less the stop and the gap before it, and the
// track takes the rest, so the stop ends the row at every value.
//
// The gap between the active indicator and the track is never wider than
// either of them, which is Compose's rule and web's: it grows from nothing at
// 0, so an empty line is the whole track from the row's start, and it closes
// again over the last 4dp, where the track has no room left, so a full line
// ends 4dp before the stop. A gap kept beside a part with no width is a space
// with nothing on one side of it. So the gaps are margins rather than the
// row's `gap`: the stop's is fixed, and the active indicator's is set where it
// renders — see `gapAfterActive` in ./index.tsx.

/** The thickness of every part, and the room the page leaves between them. */
const THICKNESS = 4
const GAP = 4

/** What the stop indicator and the gap before it take from the row. */
const RESERVED = GAP + THICKNESS

/** Kanso's gap between the head row and the bar, on both its pages. */
const HEAD_GAP = 6

/**
 * The curve a determinate value moves along, Material's own, over the motion
 * scale's `durationMedium1`.
 */
const DETERMINATE_EASING = [0.4, 0, 0.6, 1] as const

const styles = StyleSheet.create({
  // The active indicator. Its width is the value's, and the gap after it the
  // value's too, both set where it renders.
  active: {
    flexShrink: 0,
    height: THICKNESS,
  },
  // A meter's status glyph, centred on the value's line rather than set on
  // its baseline, which an svg has none of.
  glyph: {
    alignSelf: 'center',
  },
  // The label's own part of the row. It gives way to the value, and breaks a
  // word wider than the room rather than widening the row: a file name or a
  // compound otherwise pushed the value off the end. The browser keeps a flex
  // item as wide as its longest word unless told it may be narrower.
  label: {
    flexShrink: 1,
    minWidth: 0,
  },
  // The three parts. The page's 4dp between them is a margin after the
  // active indicator and another before the stop rather than the row's
  // `gap`, since the first narrows at either end of the range.
  line: {
    alignItems: 'center',
    alignSelf: 'stretch',
    flexDirection: 'row',
    height: THICKNESS,
  },
  // The stop indicator, with the page's 4dp before it at every value.
  stop: {
    flexShrink: 0,
    height: THICKNESS,
    marginStart: GAP,
    width: THICKNESS,
  },
  // The track: whatever the active indicator and the gaps either side of it
  // leave. Given something to hold it becomes a row of its own, clipped to
  // its corners.
  track: {
    flexDirection: 'row',
    flexGrow: 1,
    flexShrink: 1,
    height: THICKNESS,
    minWidth: 0,
    overflow: 'hidden',
  },
  // The value: whole, on one line, and at the end of the row whether or not a
  // label is beside it. A row of its own, so a meter's glyph sits before the
  // figure. It runs in reverse with the figure first, so the row's baseline,
  // which is its first child's, is the figure's, and the glyph is drawn
  // before it.
  value: {
    alignItems: 'baseline',
    flexDirection: 'row-reverse',
    flexShrink: 0,
    marginStart: 'auto',
  },
  // Figures the same width each, so a number that changes does not shift.
  valueText: {
    fontVariant: ['tabular-nums'],
  },
})

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    // Material Design's active indicator and track are pills, and the stop a
    // dot.
    active: { borderRadius: radii.pill },
    label: { color: colors.inkMuted },
    // The label and the value either end of a row above the indicator.
    labels: {
      alignItems: 'baseline',
      flexDirection: 'row',
      gap: spacing.kansoSm,
      justifyContent: 'space-between',
    },
    // The label row and the line, stacked, Kanso's 6dp apart.
    root: { gap: HEAD_GAP },
    stop: { borderRadius: radii.circle },
    track: { borderRadius: radii.pill },
    value: { gap: spacing.kansoSm },
    valueText: { color: colors.ink },
  }),
)

export {
  DETERMINATE_EASING,
  GAP,
  HEAD_GAP,
  RESERVED,
  styles,
  stylesOf,
  THICKNESS,
}
