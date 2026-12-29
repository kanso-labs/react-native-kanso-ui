import type { ViewProps, ViewStyle } from 'react-native'

import { useEffect, useRef, useState } from 'react'
import {
  AccessibilityInfo,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import { writeClipboard } from '../clipboard'
import { Button } from '../components/button'
import { useTheme } from '../theme/scope'
import { composeStyles, themedStyles } from '../theme/styles'
import { useTypeRole } from '../typography/roles'

// The copy control the library draws wherever a value is offered to be taken
// away: CopyField's button, and the Copy button at the end of a KeyValueList
// pair. One module, as on web, so the two cannot drift apart in what they
// write, what they say or when they say it.
//
// Apart from src/components because it is shared internals rather than a
// component: a directory there is a public component with stories and an
// entry in src/index.ts, and this has neither.

// How long the confirmation stands before the button offers the copy again,
// as on web: long enough to be read without leaving the button lying about
// what it will do.
const COPIED_RESET_MS = 2000

// The two labels the button is as wide as: laid out at no height, and kept
// from a screen reader.
const RESERVE: ViewProps = {
  accessibilityElementsHidden: true,
  'aria-hidden': true,
  importantForAccessibility: 'no-hide-descendants',
}

// What a web-only atomic live region adds, so a confirmation is read whole.
// React Native's types carry no `aria-atomic`, which React Native Web takes.
const ATOMIC = { 'aria-atomic': true } as const

const styles = StyleSheet.create({
  // Under React Native Web the confirmation is said through a live region, as
  // web's `<output>` says it, which is drawn nowhere and still read.
  announcement: {
    height: 1,
    opacity: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
    position: 'absolute',
    width: 1,
  },
  // The button stretches to the width the column takes, which is the wider of
  // the two labels below it, so a copy swaps the label rather than resizing
  // the button. The button sits at the end of the row, so a width that grew
  // on press would move it under the finger that had just pressed it.
  button: {
    alignSelf: 'stretch',
  },
  // Holds both labels for their width alone.
  reserve: {
    alignItems: 'center',
    height: 0,
    overflow: 'hidden',
  },
})

const stylesOf = themedStyles(({ spacing }) =>
  StyleSheet.create({
    // The button's own label padding at `xs`, so the reserve is exactly as
    // wide as the button drawing the wider label.
    reserve: {
      paddingHorizontal: spacing.md,
    },
  }),
)

type CopyButtonProps = {
  /** Whether the button is confirming a copy. */
  readonly copied: boolean
  /** What the button says once the value is copied. */
  readonly copiedLabel: string
  /** What the button says at rest. */
  readonly copyLabel: string
  /**
   * What the button's name ends with, the field's or the pair's label, so a
   * screen reader hears "Copy Token ID" rather than one "Copy" after
   * another. Left out, the name is the label on show alone.
   */
  readonly name?: string
  readonly onPress: () => void
  readonly testID?: string
}

/**
 * Under React Native Web, the live region a confirmation is said through:
 * one node per copy, keyed by `confirmation`, so a second copy inside the
 * dwell is said again. Nothing on iOS and Android, where `useCopy` announces
 * it outright.
 */
function CopyAnnouncement({
  confirmation,
  copiedLabel,
}: {
  readonly confirmation: number | undefined
  readonly copiedLabel: string
}) {
  if (Platform.OS !== 'web') {
    return null
  }

  return (
    <View aria-live="polite" {...ATOMIC} style={styles.announcement}>
      {confirmation === undefined ? null : (
        <NativeText key={confirmation}>{copiedLabel}</NativeText>
      )}
    </View>
  )
}

/**
 * The text button at `xs` that copies, as wide as the wider of its two labels
 * from the start, so a press swaps the label rather than resizing it.
 */
function CopyButton({
  copied,
  copiedLabel,
  copyLabel,
  name,
  onPress,
  testID,
}: CopyButtonProps) {
  const themed = stylesOf(useTheme())
  const labelLarge = useTypeRole('labelLarge')
  const shown = copied ? copiedLabel : copyLabel

  return (
    <View testID={testID}>
      <Button
        aria-label={name === undefined ? undefined : `${shown} ${name}`}
        onPress={onPress}
        size="xs"
        style={styles.button}
        variant="text"
      >
        {shown}
      </Button>
      <View
        {...RESERVE}
        style={composeStyles<ViewStyle>(styles.reserve, themed.reserve)}
      >
        <NativeText style={labelLarge}>{copyLabel}</NativeText>
        <NativeText style={labelLarge}>{copiedLabel}</NativeText>
      </View>
    </View>
  )
}

/**
 * Hands the call site the value it copied. What its handler throws is raised
 * on its own, outside the copy, as a throw from a press handler is, so it
 * reaches the app's error reporting rather than rejecting a promise nothing
 * awaits, which React Native reports nowhere in a release build.
 */
function reportCopied(
  onCopied: ((value: string) => void) | undefined,
  value: string,
) {
  if (onCopied === undefined) {
    return
  }

  try {
    onCopied(value)
  } catch (thrown) {
    setTimeout(() => {
      throw thrown
    }, 0)
  }
}

/**
 * Copies the value on press and holds the confirmation for the dwell.
 * `confirmation` counts the copies while the button says Copied, and is
 * `undefined` otherwise.
 */
function useCopy({
  copiedLabel,
  onCopied,
  onCopyFailed,
  value,
}: {
  readonly copiedLabel: string
  readonly onCopied?: (value: string) => void
  readonly onCopyFailed?: (error: unknown) => void
  readonly value: string
}) {
  // What the last copy put on the clipboard, and how many copies there have
  // been. The confirmation is that text still being the value shown, so a
  // value that changes inside the dwell, a token regenerated say, takes the
  // label back to the copy at once rather than confirming a copy of something
  // else. The count gives each confirmation its own node in the live region,
  // so a second copy inside the dwell is said again.
  const [copy, setCopy] = useState<null | {
    readonly count: number
    readonly text: string
  }>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  // Without this, a button unmounted inside the dwell leaves a timer holding
  // a state update for a tree that is gone.
  useEffect(
    () => () => {
      clearTimeout(timer.current)
    },
    [],
  )

  // The button's own state first, the dwell and the announcement included,
  // and the call site's handler after it, so a handler that throws cannot
  // leave the button on Copied for good.
  const confirm = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      setCopy(null)
    }, COPIED_RESET_MS)
    setCopy((current) => ({
      count: (current?.count ?? 0) + 1,
      text: value,
    }))

    // VoiceOver and TalkBack stay on the button, and a label changing under
    // them is not reliably read, so the confirmation is said outright. Under
    // React Native Web the live region says it.
    if (Platform.OS === 'ios' || Platform.OS === 'android') {
      AccessibilityInfo.announceForAccessibility(copiedLabel)
    }

    reportCopied(onCopied, value)
  }

  return {
    confirmation: copy?.text === value ? copy.count : undefined,
    onPress: () => {
      void writeClipboard(value).then(confirm, (error: unknown) => {
        onCopyFailed?.(error)
      })
    },
  }
}

export { CopyAnnouncement, CopyButton, useCopy }
