import { StyleSheet } from 'react-native'

import type { IconStep } from '../glyphs/icon-style'

import { themedStyles } from '../theme/styles'

// The pill Kanso's Chip page draws, shared by the two components that draw
// one: Chip, and ChipGroup's chip. See the header of `./index.tsx`. TokenField
// draws its token from `tokenStylesOf`, the pill as it was before the
// selection family moved, since a token is part of a field and moves with
// the fields.

// Kanso's 18dp icon for a chip, the icon scale's small step.
const GLYPH_SIZE = 'iconSm' satisfies IconStep

// Kanso's 6dp between the icon slot and the label, which no step of the
// spacing scale holds, and the 2dp the icon sits into the leading padding.
const GAP = 6
const ICON_TUCK = 2

// The room the check takes at the leading end, its slot less the tuck and the
// gap after it, shared out half and half either side of the label while it is
// not drawn: `(18 − 2 + 6) / 2`, 11dp a side. See the header of `./index.tsx`.
const RESERVE_HALF = (18 - ICON_TUCK + GAP) / 2

// The remove button Kanso's input chip draws: a 24dp circle, 4dp from the
// pill's end, 6dp after the label.
const REMOVE_SIZE = 24

// The edge every chip draws, so a chip is one size whichever state it is in.
const RULE_WIDTH = 1

const styles = StyleSheet.create({
  // The label gives way before anything else in the pill does, and `minWidth`
  // lets it narrow below its text, which React Native Web otherwise holds it
  // at, so the ellipsis has somewhere to fall.
  label: {
    flexShrink: 1,
    minWidth: 0,
  },
})

const stylesOf = themedStyles(({ radii, sizing, spacing }) =>
  StyleSheet.create({
    glyph: {
      alignItems: 'center',
      flexShrink: 0,
      height: sizing[GLYPH_SIZE],
      justifyContent: 'center',
      width: sizing[GLYPH_SIZE],
    },
    // Kanso tucks the icon 2dp into the pill's 12dp of padding.
    glyphStart: {
      marginStart: -ICON_TUCK,
    },
    // No block padding, as on web: the label's own line box is what keeps an
    // enlarged label off the pill's edge. The height is a floor rather than a
    // fixed size, so a label the device's text size enlarges grows the pill.
    pill: {
      alignItems: 'center',
      borderRadius: radii.kansoPill,
      borderWidth: RULE_WIDTH,
      flexDirection: 'row',
      gap: GAP,
      maxWidth: '100%',
      minHeight: sizing.kansoControlSm,
      paddingHorizontal: spacing.kansoMd,
    },
    // A selectable chip with no icon, while it draws no check: the check's
    // room either side of the label, so the label sits in the middle.
    reserved: {
      paddingHorizontal: spacing.kansoMd + RESERVE_HALF,
    },
    // The same, all of it at the start, beside a remove button at the end.
    reservedStart: {
      paddingStart: spacing.kansoMd + 2 * RESERVE_HALF,
    },
    // A removable pill leaves room at its end for the remove button, the 6dp
    // gap before it and Kanso's 4dp after it.
    withRemove: {
      paddingEnd: spacing.kansoXs + REMOVE_SIZE + GAP,
    },
  }),
)

// TokenField's token: Material Design's input chip, a 32dp pill with an 8dp
// corner, 16dp of inline padding and a 1dp rule, its label in label large.
const tokenStylesOf = themedStyles(({ radii, sizing, spacing }) =>
  StyleSheet.create({
    pill: {
      alignItems: 'center',
      borderRadius: radii.sm,
      borderWidth: RULE_WIDTH,
      flexDirection: 'row',
      gap: spacing.sm,
      maxWidth: '100%',
      minHeight: sizing.controlXs,
      paddingHorizontal: spacing.lg,
    },
  }),
)

export {
  GAP,
  GLYPH_SIZE,
  REMOVE_SIZE,
  RULE_WIDTH,
  styles,
  stylesOf,
  tokenStylesOf,
}
