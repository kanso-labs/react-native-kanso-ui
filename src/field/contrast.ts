import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

// The part of a browser's `matchMedia` this reads, so the library's types
// need no DOM.
type MediaQuery = {
  readonly addEventListener: (type: 'change', listener: () => void) => void
  readonly matches: boolean
  readonly removeEventListener: (type: 'change', listener: () => void) => void
}

// `globalThis` itself, which every scope has, and a browser's `matchMedia`,
// which only a browser has.
type MediaWindow = {
  readonly globalThis: unknown
  readonly matchMedia?: (query: string) => MediaQuery
}

const FORCED_COLORS = '(forced-colors: active)'

/**
 * Follows the browser's forced-colours media query, Windows High Contrast
 * among them, and returns the cleanup; where there is no `matchMedia`,
 * nothing.
 */
function followForcedColors(set: (forced: boolean) => void) {
  const view: MediaWindow = globalThis
  const query = view.matchMedia?.(FORCED_COLORS)
  if (query === undefined) {
    return undefined
  }
  const changed = () => {
    set(query.matches)
  }
  changed()
  query.addEventListener('change', changed)

  return () => {
    query.removeEventListener('change', changed)
  }
}

// What the platform calls its setting for more contrast, and the event it
// fires when the setting changes: Android's high-contrast text, iOS's
// darker system colours. React Native Web has neither, so the web reads the
// forced-colours media query instead, Windows High Contrast among them.
function nativeSetting() {
  if (Platform.OS === 'android') {
    return {
      event: 'highTextContrastChanged',
      read: async () => AccessibilityInfo.isHighTextContrastEnabled(),
    } as const
  }
  if (Platform.OS === 'ios') {
    return {
      event: 'darkerSystemColorsChanged',
      read: async () => AccessibilityInfo.isDarkerSystemColorsEnabled(),
    } as const
  }

  return undefined
}

/**
 * Whether the browser forces its own colours, as Windows High Contrast
 * does: a fill and a shadow are painted over then, and a border is kept, so
 * a mark drawn as a fill alone takes a border in its place, as web's
 * `forced-colors: active` styles draw one. Never on iOS or Android, which
 * keep a fill under their own contrast settings. Follows the setting as it
 * changes.
 */
function useForcedColors(): boolean {
  const [forced, setForced] = useState(false)

  useEffect(
    () => (Platform.OS === 'web' ? followForcedColors(setForced) : undefined),
    [],
  )

  return forced
}

/**
 * Whether the person has asked the system for more contrast, which a
 * control whose edge is a soft fill answers by drawing a border. Follows
 * the setting as it changes.
 */
function useIncreasedContrast(): boolean {
  const [increased, setIncreased] = useState(false)

  useEffect(() => {
    const setting = nativeSetting()
    if (setting !== undefined) {
      // An object, so the check after the await reads the cleanup's change.
      const mounted = { live: true }
      void (async () => {
        try {
          const value = await setting.read()
          if (mounted.live) {
            setIncreased(value)
          }
        } catch {
          // The platform's module is missing, so the setting stays off.
        }
      })()
      const subscription = AccessibilityInfo.addEventListener(
        setting.event,
        setIncreased,
      )

      return () => {
        mounted.live = false
        subscription.remove()
      }
    }

    return followForcedColors(setIncreased)
  }, [])

  return increased
}

export { useForcedColors, useIncreasedContrast }
