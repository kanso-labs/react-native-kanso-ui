import { StyleSheet } from 'react-native'

import { themedStyles } from '../theme/styles'

// The box Avatar and ProductIcon draw in, as kanso-ui's `src/mark/styles.ts`
// draws it, shared so a person and a thing stay the same three sizes in the
// same five tones, and so either can fill a leading slot without moving what
// sits beside it. They differ in the two ways that matter for a mark rather
// than a face, and those are the keys a kind picks between in `./index.tsx`.
//
// A person is a circle with the photo cropped to fill it; a thing is a
// rounded square with its mark letterboxed. A logo is drawn to its own
// bounding box, so a circle crops the corners it was composed with, and
// cropping a face loses nothing anyone minds where cropping a wordmark loses
// the word. The cost of `contain` is letterboxing, a wide mark leaving space
// above and below, and that is the right trade for a mark whose whole job is
// to be recognised.
//
// That cost is also why a thing's tone tints the fallback rather than the
// root. A mark letterboxed into the square does not cover it, and neither
// does one drawn with transparency, so a tint on the root would show as a
// coloured box around every logo that is not an opaque square. On the
// fallback it is seen exactly when it is meant to be: while there is no mark,
// or none has loaded. A photo covers the whole circle, so a person's tone
// stays on the root.
//
// Tones are container and on-container pairs rather than one colour each, so
// the initials are always a role's own foreground.
//
// Sizes carry their own type size but not their own weight or family: the
// label large role's face and weight hold across all three, so a large mark
// is bigger initials rather than differently styled ones.
//
// No Material Design page gives a measurement for one, so the three are
// web's, stated against the scale the library already has. `md` is 40dp,
// Button's and IconButton's own `md` height, so a mark and a control line up
// in a row. `lg` is 56dp. `sm` is 36dp, for a row that wants a person smaller
// than the button beside it.
//
// That is ProductIcon's mark, a thing's. A person's has moved to Kanso's
// Avatar page, as web's has, and the styles under `kanso` are its: 28, 36
// and 56dp (`size-avatar-sm`, `-md`, `-lg`), the initials in the voice face,
// Roboto Serif, at weight 400 and 13, 15 and 22dp, set on a line of their own
// size so they sit in the middle of the disc. Its tones are Kanso's three:
// `ink` for the person signed in, the tonal `neutral` on `container` for
// anyone else, and `accent` on `accent-soft` for a persona that speaks for
// the product. A team is the rounded square at `radius-sm`, 8dp, rather than
// the circle. The two marks part ways here until ProductIcon's own family
// moves, so a person and a thing no longer share a slot's size: a 36dp avatar
// beside a 40dp product icon is the price of moving one before the other.

type MarkSize = 'lg' | 'md' | 'sm'

type MarkTone = 'negative' | 'positive' | 'primary' | 'secondary' | 'tertiary'

/** A person's tone, from Kanso's Avatar page. */
type PersonTone = 'accent' | 'ink' | 'neutral'

const DIAMETERS: Readonly<Record<MarkSize, number>> = { lg: 56, md: 40, sm: 36 }

// The anonymous person is three fifths of the disc: 24dp in the 40dp avatar,
// as Material Design draws its placeholder, and the same share of the other
// two.
const GLYPH_SHARE = 0.6

const markStylesOf = themedStyles(({ colors, radii }) =>
  StyleSheet.create({
    // Clips the picture to the shape, so one of any aspect ratio can be
    // handed over without the call site having to crop it first.
    base: {
      alignItems: 'center',
      flexShrink: 0,
      justifyContent: 'center',
      overflow: 'hidden',
    },
    circle: {
      borderRadius: radii.circle,
    },
    negative: { backgroundColor: colors.negativeContainer },
    positive: { backgroundColor: colors.positiveContainer },
    primary: { backgroundColor: colors.primaryContainer },
    secondary: { backgroundColor: colors.secondaryContainer },
    square: {
      borderRadius: radii.sm,
    },
    tertiary: { backgroundColor: colors.tertiaryContainer },
  }),
)

const initialsStylesOf = themedStyles(({ colors, typography }) =>
  StyleSheet.create({
    lg: {
      fontSize: typography.bodyLargeSize,
      lineHeight: typography.bodyLargeLineHeight,
    },
    md: {
      fontSize: typography.labelLargeSize,
      lineHeight: typography.labelLargeLineHeight,
    },
    negative: { color: colors.onNegativeContainer },
    positive: { color: colors.onPositiveContainer },
    primary: { color: colors.onPrimaryContainer },
    secondary: { color: colors.onSecondaryContainer },
    sm: {
      fontSize: typography.labelMediumSize,
      lineHeight: typography.labelMediumLineHeight,
    },
    tertiary: { color: colors.onTertiaryContainer },
  }),
)

// A person's mark, Kanso's Avatar: its three sizes, the type its initials
// step through with them, its two shapes and its three tones.
const personStylesOf = themedStyles(({ colors, radii, sizing, typography }) =>
  StyleSheet.create({
    accent: { backgroundColor: colors.accentSoft },
    // The initials of each tone, the fill's own content colour.
    accentText: { color: colors.onAccentSoft },
    // The person's disc, and a team's rounded square at Kanso's `radius-sm`.
    circle: { borderRadius: radii.kansoPill },
    ink: { backgroundColor: colors.ink },
    inkText: { color: colors.onInk },
    lg: { height: sizing.kansoAvatarLg, width: sizing.kansoAvatarLg },
    // The initials of each size: `t-section`'s 22dp, `t-body`'s 15dp and
    // `t-label`'s 13dp, each on a line its own size, at the voice face's
    // regular weight, which no Kanso role sets them at, with no tracking.
    lgText: {
      fontSize: typography.tSectionSize,
      fontWeight: '400',
      letterSpacing: 0,
      lineHeight: typography.tSectionSize,
    },
    md: { height: sizing.kansoAvatarMd, width: sizing.kansoAvatarMd },
    mdText: {
      fontSize: typography.tBodySize,
      fontWeight: '400',
      letterSpacing: 0,
      lineHeight: typography.tBodySize,
    },
    neutral: { backgroundColor: colors.container },
    neutralText: { color: colors.ink },
    sm: { height: sizing.kansoAvatarSm, width: sizing.kansoAvatarSm },
    smText: {
      fontSize: typography.tLabelSize,
      fontWeight: '400',
      letterSpacing: 0,
      lineHeight: typography.tLabelSize,
    },
    square: { borderRadius: radii.kansoSm },
  }),
)

const markStyles = StyleSheet.create({
  // Fills the root, so a thing's tint is the whole square rather than a box
  // behind its initial.
  fallback: {
    alignItems: 'center',
    height: '100%',
    justifyContent: 'center',
    width: '100%',
  },
  // Laid over the initials and over the picture before it, filling the
  // mark, so a new picture can load in place without moving anything.
  image: {
    ...StyleSheet.absoluteFill,
    height: '100%',
    width: '100%',
  },
  // Loading: present, so the platform fetches it, and invisible until it has
  // loaded.
  imagePending: {
    opacity: 0,
  },
  lg: { height: DIAMETERS.lg, width: DIAMETERS.lg },
  md: { height: DIAMETERS.md, width: DIAMETERS.md },
  sm: { height: DIAMETERS.sm, width: DIAMETERS.sm },
})

export type { MarkSize, MarkTone, PersonTone }

export {
  DIAMETERS,
  GLYPH_SHARE,
  initialsStylesOf,
  markStyles,
  markStylesOf,
  personStylesOf,
}
