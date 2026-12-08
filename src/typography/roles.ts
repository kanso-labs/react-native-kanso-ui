import type { StyleProp, TextStyle } from 'react-native'

import { StyleSheet } from 'react-native'

import type { ResolvedTheme } from '../theme/scope'

import { useTheme } from '../theme/scope'
import { composeStyles, themedStyles } from '../theme/styles'
import { useFontFamily } from './fonts'

/**
 * The type scale on Material Design's typography pages, the display, headline,
 * title, body and label roles at large, medium and small, and the Kanso styles
 * the families that have moved to Kanso's look set their text in: `t-body`,
 * `t-body-small`, `t-body-strong`, `t-caption`, `t-display`, `t-figure`,
 * `t-figure-hero`, `t-figure-hero-large`, `t-figure-small`, `t-headline`,
 * `t-label`, `t-label-strong`, `t-section` and `t-title`.
 */
type TypeRole =
  | 'bodyLarge'
  | 'bodyMedium'
  | 'bodySmall'
  | 'displayLarge'
  | 'displayMedium'
  | 'displaySmall'
  | 'headlineLarge'
  | 'headlineMedium'
  | 'headlineSmall'
  | 'labelLarge'
  | 'labelMedium'
  | 'labelSmall'
  | 'tBody'
  | 'tBodySmall'
  | 'tBodyStrong'
  | 'tCaption'
  | 'tDisplay'
  | 'tFigure'
  | 'tFigureHero'
  | 'tFigureHeroLarge'
  | 'tFigureSmall'
  | 'tHeadline'
  | 'titleLarge'
  | 'titleMedium'
  | 'titleSmall'
  | 'tLabel'
  | 'tLabelStrong'
  | 'tSection'
  | 'tTitle'

// The weights React Native names. A variable font on web takes any weight from
// 1 to 1000, and native takes the nearest of these.
const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const

const familyStyles = new Map<string, TextStyle>()

/**
 * The style that sets a family `useFontFamily` chose, one object per family,
 * so every text drawn in it is handed the same one.
 */
function familyStyle(family: string | undefined): TextStyle | undefined {
  if (family === undefined) {
    return undefined
  }

  const known = familyStyles.get(family)

  if (known !== undefined) {
    return known
  }

  const style = { fontFamily: family }

  familyStyles.set(family, style)

  return style
}

/** The weight React Native takes nearest a token's, from 1 to 1000. */
function nativeWeight(weight: number) {
  return WEIGHTS[Math.min(Math.max(Math.round(weight / 100), 1), 9) - 1]
}

// Every role sets all four of its measures rather than inheriting any, so a
// role nested in another's text keeps its own line height and tracking, as on
// web. The family is the fifth, and is chosen at render by useFontFamily.
function roleStyle(
  typography: ResolvedTheme['typography'],
  role: TypeRole,
): TextStyle {
  return {
    fontSize: typography[`${role}Size`],
    fontWeight: nativeWeight(typography[`${role}Weight`]),
    letterSpacing: typography[`${role}Tracking`],
    lineHeight: typography[`${role}LineHeight`],
  }
}

const stylesOf = themedStyles(({ typography }) =>
  StyleSheet.create({
    bodyLarge: roleStyle(typography, 'bodyLarge'),
    bodyMedium: roleStyle(typography, 'bodyMedium'),
    bodySmall: roleStyle(typography, 'bodySmall'),
    displayLarge: roleStyle(typography, 'displayLarge'),
    displayMedium: roleStyle(typography, 'displayMedium'),
    displaySmall: roleStyle(typography, 'displaySmall'),
    headlineLarge: roleStyle(typography, 'headlineLarge'),
    headlineMedium: roleStyle(typography, 'headlineMedium'),
    headlineSmall: roleStyle(typography, 'headlineSmall'),
    labelLarge: roleStyle(typography, 'labelLarge'),
    labelMedium: roleStyle(typography, 'labelMedium'),
    labelSmall: roleStyle(typography, 'labelSmall'),
    tBody: roleStyle(typography, 'tBody'),
    tBodySmall: roleStyle(typography, 'tBodySmall'),
    tBodyStrong: roleStyle(typography, 'tBodyStrong'),
    tCaption: roleStyle(typography, 'tCaption'),
    tDisplay: roleStyle(typography, 'tDisplay'),
    tFigure: roleStyle(typography, 'tFigure'),
    tFigureHero: roleStyle(typography, 'tFigureHero'),
    tFigureHeroLarge: roleStyle(typography, 'tFigureHeroLarge'),
    tFigureSmall: roleStyle(typography, 'tFigureSmall'),
    tHeadline: roleStyle(typography, 'tHeadline'),
    titleLarge: roleStyle(typography, 'titleLarge'),
    titleMedium: roleStyle(typography, 'titleMedium'),
    titleSmall: roleStyle(typography, 'titleSmall'),
    tLabel: roleStyle(typography, 'tLabel'),
    tLabelStrong: roleStyle(typography, 'tLabelStrong'),
    tSection: roleStyle(typography, 'tSection'),
    tTitle: roleStyle(typography, 'tTitle'),
  }),
)

/**
 * The style a type role draws in under the theme around the caller: its size,
 * line height, weight and tracking from the role's tokens, and its family.
 * Every component that sets text in a role draws it through this.
 */
function useTypeRole(role: TypeRole): StyleProp<TextStyle> {
  const theme = useTheme()
  const family = useFontFamily(
    theme.typography[`${role}Font`],
    nativeWeight(theme.typography[`${role}Weight`]),
  )

  return composeStyles(stylesOf(theme)[role], familyStyle(family))
}

/**
 * A weight a role's text is drawn at other than the role's own, with the
 * family for that weight: on iOS and Android a family names one face, which
 * a `fontWeight` beside it does not change, so text drawn at another weight
 * names that weight's face, and Android's own font its medium face at 500 or
 * 600. Composed after the role's own style, which it overrides in both. The
 * families are the role's, or a list of families, such as the mono face's,
 * for text set in no role.
 */
function useWeightFace(
  families: readonly string[] | TypeRole,
  weight: number,
): TextStyle {
  const theme = useTheme()
  const list =
    typeof families === 'string'
      ? theme.typography[`${families}Font`]
      : families
  const drawn = nativeWeight(weight)
  const family = useFontFamily(list, drawn)

  return weightFaceOf(family, drawn)
}

const weightFaces = new Map<string, TextStyle>()

// One object per family and weight, so every text drawn in them is handed
// the same one.
function weightFaceOf(
  family: string | undefined,
  weight: ReturnType<typeof nativeWeight>,
): TextStyle {
  const key = `${family ?? ''}\u0000${weight}`
  const known = weightFaces.get(key)

  if (known !== undefined) {
    return known
  }

  const style: TextStyle =
    family === undefined
      ? { fontWeight: weight }
      : { fontFamily: family, fontWeight: weight }
  weightFaces.set(key, style)
  return style
}

export { familyStyle, nativeWeight, useTypeRole, useWeightFace }
export type { TypeRole }
