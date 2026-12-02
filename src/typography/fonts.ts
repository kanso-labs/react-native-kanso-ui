import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'

type FontRegistry = { readonly isLoaded: (family: string) => boolean }

// expo-font is an optional peer, so it is imported where its absence can be
// caught. Metro takes an import inside a `try` as optional and bundles the
// app without it, where an import at the top of the module would fail the
// bundle of every app that does not have it. Until the import settles the
// registry is `undefined`, and `null` once it has failed.
let registry: FontRegistry | null | undefined
let loading: Promise<void> | undefined
const listeners = new Set<() => void>()

async function load(): Promise<FontRegistry | null> {
  try {
    return await import(/* @vite-ignore */ 'expo-font')
  } catch {
    return null
  }
}

async function settle() {
  registry = await load()

  for (const listener of listeners) {
    listener()
  }
}

function snapshot() {
  start()
  return registry
}

function start() {
  loading ??= settle()
}

function subscribe(listener: () => void) {
  start()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * What a role draws in when its own family is not there: the platform's
 * system font, named rather than left unset, so a role nested in another's
 * text does not inherit the outer role's family. Android draws its
 * `sans-serif` at a weight of 500 or 600 exactly as at 400, so a role at
 * either, which Material Design sets the titles and the labels in, names that
 * font's medium face, `sans-serif-medium`, instead.
 */
function systemFontOf(weight: number | undefined): string | undefined {
  if (Platform.OS === 'ios') {
    return 'System'
  }
  if (Platform.OS !== 'android') {
    return undefined
  }
  return weight !== undefined && weight >= 500 && weight < 700
    ? 'sans-serif-medium'
    : 'sans-serif'
}

// The faces iOS and Android draw a list's generic monospace family in, by the
// names React Native takes for them: iOS's monospaced system face, which it
// names `ui-monospace`, and Android's `monospace`. Neither platform has a
// face by the generic name the other uses.
const MONOSPACE = new Set(['monospace', 'ui-monospace'])

// The same for a serif: iOS's serif system face, which React Native names
// `ui-serif`, and Android's `serif`.
const SERIF = new Set(['serif', 'ui-serif'])

// The names a family's static files give their faces, by weight: Roboto
// Serif's light face is `RobotoSerif-Light.ttf`, named Roboto Serif Light.
const FACE_NAMES: Readonly<Record<number, string>> = {
  100: 'Thin',
  200: 'ExtraLight',
  300: 'Light',
  400: 'Regular',
  500: 'Medium',
  600: 'SemiBold',
  700: 'Bold',
  800: 'ExtraBold',
  900: 'Black',
}

/** A family list as CSS writes it, quoting the names with spaces in them. */
function cssStack(families: readonly string[]): string {
  return families
    .map((family) => (/\s/u.test(family) ? `'${family}'` : family))
    .join(', ')
}

/**
 * The name an app registers a family's face at `weight` under, such as
 * `Roboto Serif Light` for 300, or `undefined` for a weight between the
 * hundreds or none at all.
 */
function faceOf(family: string, weight: number | undefined) {
  const name = weight === undefined ? undefined : FACE_NAMES[weight]
  return name === undefined ? undefined : `${family} ${name}`
}

/**
 * What a list draws in on iOS and Android when its first family is not
 * there: the platform's monospaced face for a list naming a monospace family,
 * as the mono token's does, so code keeps its columns, the platform's serif
 * face for a list naming a serif family, so a serif theme reads as one, and
 * the system font for any other, at `weight`.
 */
function fallbackOf(
  families: readonly string[],
  weight: number | undefined,
): string | undefined {
  if (families.some((family) => MONOSPACE.has(family))) {
    return Platform.OS === 'android' ? 'monospace' : 'ui-monospace'
  }
  if (families.some((family) => SERIF.has(family))) {
    return Platform.OS === 'android' ? 'serif' : 'ui-serif'
  }
  return systemFontOf(weight)
}

/**
 * The family a type role draws in, from the token's list of families.
 *
 * On iOS and Android that is the list's first family when the app has
 * registered it with expo-font, under the name the token gives it. Native
 * draws a weight from a file of its own rather than from a variable font, so
 * a face the app has registered as the family's name followed by the face's,
 * at any weight, comes before the family's own name: `Roboto Serif Light` for
 * the 300 the display, headline and title-large roles are set at, or
 * `Roboto Flex Medium` for 500. Otherwise it is the platform's monospaced
 * face for a monospace list, its serif face for a serif list, and the system
 * font for any other, in its medium face on Android for a `weight` of 500 or
 * 600, the weight React Native is handed beside the family. Neither package
 * ships a font, and React Native names one family rather than falling
 * through a list, so the rest of the list is the browser's alone. Under
 * React Native Web the whole list goes to CSS, as it does on kanso-ui.
 *
 * A family registered after its text has drawn takes effect when that text
 * next renders, which is what an app gating its first screen on `useFonts()`
 * already arranges.
 */
function useFontFamily(
  families: readonly string[],
  weight?: number,
): string | undefined {
  const fonts = useSyncExternalStore(subscribe, snapshot)

  if (Platform.OS === 'web') {
    return cssStack(families)
  }

  const first = families.at(0)

  if (first === undefined || fonts === undefined || fonts === null) {
    return fallbackOf(families, weight)
  }

  const face = faceOf(first, weight)

  if (face !== undefined && fonts.isLoaded(face)) {
    return face
  }

  return fonts.isLoaded(first) ? first : fallbackOf(families, weight)
}

export { useFontFamily }
