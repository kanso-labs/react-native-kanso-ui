import { useEffect, useState } from 'react'
import { AccessibilityInfo, Platform } from 'react-native'

// Whether a screen reader is running, which a snackbar's timeout and a modal
// surface's opening on Android both wait on. Internal: nothing here is
// exported from the package.

/**
 * Whether VoiceOver or TalkBack is running, `null` until the platform has
 * said, following the setting as it changes. Never asked on the web, which
 * cannot tell, so it stays `null` there.
 */
function useScreenReader(): boolean | null {
  const [running, setRunning] = useState<boolean | null>(null)

  useEffect(() => {
    if (Platform.OS === 'web') {
      return undefined
    }
    // An object, so the check after the await reads the cleanup's change.
    const mounted = { live: true }
    void (async () => {
      try {
        const value = await AccessibilityInfo.isScreenReaderEnabled()
        if (mounted.live) {
          setRunning(value)
        }
      } catch {
        // The platform's module is missing, so no screen reader is known.
        if (mounted.live) {
          setRunning(false)
        }
      }
    })()
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      setRunning,
    )

    return () => {
      mounted.live = false
      subscription.remove()
    }
  }, [])

  return running
}

export { useScreenReader }
