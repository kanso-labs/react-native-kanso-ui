import { StyleSheet } from 'react-native'

import { themedStyles } from '../theme/styles'

// The ring is web's `focus.ring`: 2dp wide, 2dp outside the control, in
// primary. An outline rather than a border, so showing it moves nothing, and
// rather than a shadow, which a high-contrast mode drops. `kansoRing` is
// web's `focus.kansoRing`, the same ring in Kanso's `focus-ring` role, which
// a product theme draws in its own colour. The families that have
// moved to Kanso's look draw it, and every other control keeps `ring` until
// its own family moves.
const stylesOf = themedStyles(({ colors }) =>
  StyleSheet.create({
    kansoRing: {
      outlineColor: colors.focusRing,
      outlineOffset: 2,
      outlineStyle: 'solid',
      outlineWidth: 2,
    },
    ring: {
      outlineColor: colors.primary,
      outlineOffset: 2,
      outlineStyle: 'solid',
      outlineWidth: 2,
    },
  }),
)

const styles = StyleSheet.create({
  // The state layer fills the surface. Its colour and opacity are the
  // control's and the state's, so they are set where it renders.
  layer: {
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  // The ripple's disc, from the surface's corner. Its size, place and fade are
  // the press's, and its colour the control's, so they are set where it
  // renders.
  ripple: {
    left: 0,
    position: 'absolute',
    top: 0,
  },
  // Fills the control, clips to the corners it is given, and takes no
  // touches, so a press lands on the control under it.
  surface: {
    bottom: 0,
    left: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    right: 0,
    top: 0,
  },
})

export { styles, stylesOf }
