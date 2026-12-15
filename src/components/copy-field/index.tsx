import type { ComponentRef, Ref } from 'react'
import type { TextStyle, ViewProps, ViewStyle } from 'react-native'

import { Text as NativeText, StyleSheet, View } from 'react-native'

import { useClipboardAvailable } from '../../clipboard'
import { CopyAnnouncement, CopyButton, useCopy } from '../../copy'
import { useMessages } from '../../i18n/provider'
import { useTheme } from '../../theme/scope'
import { composeStyles, themedStyles } from '../../theme/styles'
import { useFontFamily } from '../../typography/fonts'
import { useTypeRole } from '../../typography/roles'

// No Material Design page draws a read-only value with a copy control, so it
// follows the outlined text field, as kanso-ui's CopyField does: the 1dp rule
// in the outline role, the surface behind it, and the control at its end. The
// value is body small beside a 32dp text button, so the box is shorter than
// the field's 56, which suits a value that is read rather than edited, and
// its corner is the shape scale's small step for the same reason. The box has
// no height of its own: it is the button's, or the value's once that is
// taller, so a larger OS text size grows it rather than running the value out
// of it.
//
// The copy goes through expo-clipboard, an optional peer. In an app without
// it the field shows the value and no button, since a button that could not
// copy would be one that lies about what it does.
//
// The button, its confirmation and what it announces are src/copy's, which
// KeyValueList's Copy button draws from too, so the two say and do the same.

const stylesOf = themedStyles(({ colors, radii, spacing }) =>
  StyleSheet.create({
    root: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.outline,
      borderRadius: radii.sm,
      borderWidth: 1,
      flexDirection: 'row',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
    },
    // The column the value sits in, beside the button. `minWidth: 0` lets a
    // long unbroken value wrap rather than push the button out of the box.
    // The value keeps to the column's start, which is its left, or its right
    // in a right-to-left layout.
    value: {
      alignItems: 'flex-start',
      flex: 1,
      minWidth: 0,
    },
    // The value in the mono face at the body small role, where a `0` and an
    // `O`, an `l`, a `1` and an `I` have to be told apart, with ligatures off
    // so what shows is each character that is copied. It reads left to right
    // whatever the layout's direction, since it is a literal: a path, a flag
    // or a command whose leading `/`, `--` or `$` would otherwise move to the
    // other end. iOS and React Native Web take `writingDirection`; Android
    // takes the direction of the value's first letter, which is the value's
    // own. Under React Native Web one click selects the whole value, which is
    // what someone copying it by hand wants, and on iOS and Android a long
    // press offers the platform's own copy.
    valueText: {
      color: colors.onSurface,
      fontVariant: [
        'no-common-ligatures',
        'no-contextual',
        'no-discretionary-ligatures',
        'no-historical-ligatures',
      ],
      userSelect: 'all',
      writingDirection: 'ltr',
    },
  }),
)

type CopyFieldProps = Omit<ViewProps, 'children'> & {
  /**
   * What the button says once the value has been copied, and what is
   * announced. It reverts to `copyLabel` on its own after a couple of
   * seconds. Left out, it is the word for it in the `I18nProvider`'s locale,
   * or the device's outside one, "Copied" in English.
   */
  readonly copiedLabel?: string
  /**
   * What the button says at rest. Left out, it is the word for it in the
   * `I18nProvider`'s locale, or the device's outside one, "Copy" in English.
   */
  readonly copyLabel?: string
  /**
   * What the value is, such as "Repository URL" or "Access token", for a
   * screen with more than one field. It names the field as a group and joins
   * the button's name, so a screen reader hears "Copy Repository URL" rather
   * than one "Copy" after another; it is not shown. The value itself stays
   * out of the button's name, since a token would be read aloud. Left out,
   * the button is "Copy" alone.
   */
  readonly label?: string
  /**
   * Called with the value after it reaches the clipboard, never before.
   * Named as web's is, where the root's own `onCopy` is taken.
   */
  readonly onCopied?: (value: string) => void
  /**
   * Called with the error when the value did not reach the clipboard: under
   * React Native Web, where the browser refuses the write, and anywhere
   * expo-clipboard turns out not to be installed after a press. Nothing is
   * announced and the button keeps offering the copy, so this is for an app
   * that wants to say more, in a snackbar say.
   */
  readonly onCopyFailed?: (error: unknown) => void
  readonly ref?: Ref<ComponentRef<typeof View>>
  /** The text shown, and the text copied. */
  readonly value: string
}

/**
 * A value to be read and taken away, such as a repository URL, a token or a
 * command. It shows the value in the mono face and copies it on request,
 * confirming on the button itself and to a screen reader.
 *
 * ```tsx
 * <CopyField label="Access token" value="first.second.third" />
 * ```
 *
 * The copy goes through expo-clipboard, which an app installs alongside the
 * library. Without it the field shows the value and no button.
 *
 * `style`, `ref` and `testID` land on the box.
 */
function CopyField({
  copiedLabel: ownCopiedLabel,
  copyLabel: ownCopyLabel,
  label,
  onCopied,
  onCopyFailed,
  style,
  value,
  ...props
}: CopyFieldProps) {
  const messages = useMessages()
  const copiedLabel = ownCopiedLabel ?? messages.copied
  const copyLabel = ownCopyLabel ?? messages.copy
  const theme = useTheme()
  const themed = stylesOf(theme)
  const bodySmall = useTypeRole('bodySmall')
  const mono = useFontFamily(theme.typography.fontFamilyMono)
  const available = useClipboardAvailable()
  const { confirmation, onPress } = useCopy({
    copiedLabel,
    onCopied,
    onCopyFailed,
    value,
  })

  return (
    <View
      {...(label === undefined ? undefined : { 'aria-label': label })}
      role={label === undefined ? undefined : 'group'}
      {...props}
      style={composeStyles<ViewStyle>(themed.root, style)}
    >
      <View style={themed.value}>
        <NativeText
          style={composeStyles<TextStyle>(bodySmall, themed.valueText, {
            fontFamily: mono,
          })}
        >
          {value}
        </NativeText>
      </View>
      {available ? (
        <CopyButton
          copied={confirmation !== undefined}
          copiedLabel={copiedLabel}
          copyLabel={copyLabel}
          name={label}
          onPress={onPress}
        />
      ) : null}
      <CopyAnnouncement confirmation={confirmation} copiedLabel={copiedLabel} />
    </View>
  )
}

export { CopyField }
export type { CopyFieldProps }
