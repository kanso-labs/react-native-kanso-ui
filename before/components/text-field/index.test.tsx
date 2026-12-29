import type { ComponentRef, ReactElement } from 'react'
import type { StyleProp, TextInput, TextStyle, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { TextFieldProps } from '.'

import { TextField } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { I18nProvider } from '../../i18n/provider'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next field the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, spacing, stateLayerOpacity, typography } = theme

// Kanso's disabled field: its border in `ink` at 12%, and its content in
// `ink` at 38%.
const DISABLED_CONTAINER = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContainer,
)
const DISABLED_CONTENT = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContent,
)

// The device's text size under the suite: React Native's Jest preset reports
// a font scale of 2, so every line the box is built from is twice its token.
const FONT_SCALE = 2

const CALL_SITE = { marginTop: 4 }

type Host = ReturnType<typeof screen.getByTestId>

// The box: the pressable under the label, in the field's root.
function box() {
  return hostsOf(fieldOfRoot())[1] ?? missing('box')
}

// The label above the box and the box, in the field's root.
function fieldOfRoot() {
  return hostsOf(hostsOf(screen.getByTestId('field'))[0])[0]
}

function flatStyleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle | ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// An element's children that are elements, rather than text.
function hostsOf(element: Host | undefined): Host[] {
  if (element === undefined) {
    return missing('element')
  }
  return element.children.filter((child) => typeof child !== 'string')
}

// An icon of the app's own, which writes the colour and size its slot hands
// it, as `colour size`.
function IconProbe({ testID }: { readonly testID: string }) {
  const { color, size } = useIconStyle()

  return <Text testID={testID}>{`${String(color)} ${String(size)}`}</Text>
}

// The box's icon slots: its children holding the leading or trailing probe.
function slots() {
  return hostsOf(box()).filter(
    (child) =>
      child.queryAll((node) =>
        ['leading', 'trailing'].includes(String(node.props.testID)),
      ).length > 0,
  )
}

// Hoisted so each is one stable element per render, which is what
// react-perf's no-jsx-as-prop is after.
const LEADING = <IconProbe testID="leading" />
const TRAILING = <IconProbe testID="trailing" />

// A prefix or a suffix as it is drawn, which iOS and Android hear in the
// control's hint rather than where it is.
function affix(text: string) {
  return screen.getByText(text, { includeHiddenElements: true })
}

// The line holding the control between its prefix and its suffix.
function affixLineOf(control: Host): Host {
  if (!control.parent) {
    throw new Error('Expected the control to sit in a line')
  }
  return control.parent
}

// The field in a view the cases find it by.
function fieldOf(props: Partial<TextFieldProps>): ReactElement {
  return (
    <View testID="field">
      <TextField label="Label" {...props} />
    </View>
  )
}

// The control by its label, which a required one says it is after on iOS
// and Android.
function input() {
  return (
    screen.queryByLabelText('Label') ?? screen.getByLabelText('Label, required')
  )
}

// The label as it is drawn above the box, which is hidden from screen
// readers.
function label() {
  return hostsOf(fieldOfRoot())[0] ?? missing('label')
}

function missing(what: string): never {
  throw new TypeError(`expected the field to draw its ${what}`)
}

async function renderField(
  props: Partial<TextFieldProps> = {},
): Promise<{ rerender: (next: Partial<TextFieldProps>) => Promise<void> }> {
  const view = await render(fieldOf(props))

  return {
    rerender: async (next) => {
      await view.rerender(fieldOf(next))
    },
  }
}

// What an element draws: its style, with what Reanimated drives on top.
function styleOf(element: Host): Record<string, unknown> {
  return { ...flatStyleOf(element), ...getAnimatedStyle(element) }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  // The preset's AccessibilityInfo is a mock already, which spyOn hands back
  // as it is and restoring leaves holding its calls.
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('TextField', () => {
  it('is a text input named by its label, which is not read again', async () => {
    await renderField()

    expect(input().props['aria-label']).toBe('Label')
    // The label drawn over the box is the same words, so it is hidden.
    expect(screen.queryByText('Label')).toBeNull()
  })

  it('keeps what is typed, and reports it, given defaultValue', async () => {
    const onChange = jest.fn()
    await renderField({ defaultValue: 'Value', onChange })

    expect(input().props.value).toBe('Value')
    await fireEvent.changeText(input(), 'Edited')

    expect(onChange).toHaveBeenCalledWith('Edited')
    expect(input().props.value).toBe('Edited')
  })

  it('shows the value it is given, reporting an edit without keeping it', async () => {
    const onChange = jest.fn()
    const { rerender } = await renderField({ onChange, value: 'Value' })

    await fireEvent.changeText(input(), 'Edited')

    expect(onChange).toHaveBeenCalledWith('Edited')
    expect(input().props.value).toBe('Value')
    await rerender({ onChange, value: 'Edited' })
    expect(input().props.value).toBe('Edited')
  })

  it('calls the focus and blur handlers it is given', async () => {
    const onBlur = jest.fn()
    const onFocus = jest.fn()
    await renderField({ onBlur, onFocus })

    await fireEvent(input(), 'focus', {})
    await fireEvent(input(), 'blur', {})

    expect(onFocus).toHaveBeenCalledTimes(1)
    expect(onBlur).toHaveBeenCalledTimes(1)
  })

  it('puts the style and ref on the field, and testID on the control', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await renderField({ ref, style: CALL_SITE, testID: 'control' })

    const root = hostsOf(screen.getByTestId('field'))[0]
    expect(styleOf(root)).toMatchObject(CALL_SITE)
    expect(ref.current).not.toBeNull()
    expect(screen.getByTestId('control')).toBe(input())
  })

  it('hands inputRef the control, which a press anywhere on the box focuses', async () => {
    const inputRef = createRef<ComponentRef<typeof TextInput>>()
    await renderField({ inputRef })
    const control = inputRef.current ?? missing('control')
    const focus = jest.spyOn(control, 'focus')

    await fireEvent.press(box())

    expect(focus).toHaveBeenCalledTimes(1)
  })

  // React Native gave the box, which a Pressable hands an accessibility
  // state, a description made of the text inside it on Android, so it was a
  // stop of its own reading what the control's hint reads.
  it('leaves the box out of what a screen reader reaches, which reaches the control', async () => {
    await renderField({ prefix: 'Prefix', suffix: 'Suffix' })

    expect(box().props).toMatchObject({
      accessible: false,
      focusable: false,
      importantForAccessibility: 'no',
    })
  })

  describe('label', () => {
    it('sits above the box in t-label and ink muted, in every state', async () => {
      const { rerender } = await renderField()
      const above = {
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        lineHeight: typography.tLabelLineHeight,
        marginBottom: spacing.kansoXs + spacing.kanso2xs,
      }

      expect(styleOf(label())).toMatchObject(above)
      // Above the box rather than inside it, and never cut short.
      expect(hostsOf(fieldOfRoot()).indexOf(label())).toBe(0)
      expect(label().props.numberOfLines).toBeUndefined()

      await fireEvent(input(), 'focus', {})
      expect(styleOf(label())).toMatchObject(above)

      await rerender({ defaultValue: 'Value', error: 'Enter a value.' })
      // The border and the message say the error; the label stays as it is.
      expect(styleOf(label())).toMatchObject(above)
    })

    it('marks a required field with an asterisk', async () => {
      await renderField({ isRequired: true })

      expect(
        screen.getAllByText('Label*', { includeHiddenElements: true }),
      ).toHaveLength(1)
    })

    it('fades while the field is disabled', async () => {
      await renderField({ isDisabled: true })

      expect(styleOf(label())).toMatchObject({ color: DISABLED_CONTENT })
    })

    it('draws the same with the deprecated floatingLabel and variant', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => undefined)
      await renderField()
      const plain = { box: styleOf(box()), label: styleOf(label()) }

      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated props under test
      await renderField({ floatingLabel: false, variant: 'outlined' })

      expect(styleOf(label())).toStrictEqual(plain.label)
      expect(styleOf(box())).toStrictEqual(plain.box)
    })
  })

  describe('box', () => {
    it('is 48dp, growing with the text size by its line', async () => {
      await renderField()

      // Kanso's 48dp at the default text size: the value's 20dp line and
      // 14dp above and below it, the border included.
      expect(styleOf(box()).minHeight).toBe(
        sizing.kansoControlLg + typography.tBodyLineHeight * (FONT_SCALE - 1),
      )
      expect(styleOf(input()).minHeight).toBe(
        typography.tBodyLineHeight * FONT_SCALE,
      )
      expect(styleOf(input()).marginTop).toBeUndefined()
    })

    it('draws one bordered box on kanso surface, its border 1dp in outline', async () => {
      await renderField()

      expect(styleOf(box())).toMatchObject({
        backgroundColor: colors.kansoSurface,
        borderColor: colors.outline,
        borderRadius: radii.kansoMd,
        borderWidth: 1,
      })
      expect(styleOf(box()).outlineWidth).toBeUndefined()
    })

    it('draws an ink border and a 2dp focus ring 1dp outside while focused', async () => {
      await renderField()
      await fireEvent(input(), 'focus', {})

      expect(styleOf(box())).toMatchObject({
        borderColor: colors.ink,
        borderWidth: 1,
        outlineColor: colors.focusRing,
        outlineOffset: 1,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })

      await fireEvent(input(), 'blur', {})
      expect(styleOf(box())).toMatchObject({ borderColor: colors.outline })
      expect(styleOf(box()).outlineWidth).toBeUndefined()
    })

    // Kanso's field changes nothing under a pointer or a press but the
    // cursor, so the box draws no state layer of its own.
    it('draws no state layer', async () => {
      await renderField()

      expect(hostsOf(box())).toHaveLength(1)
      expect(box().props.onHoverIn).toBeUndefined()
    })

    it('takes a 2dp critical border with an error, focused or not', async () => {
      await renderField({ error: 'Enter a value.' })

      expect(styleOf(box())).toMatchObject({
        borderColor: colors.critical,
        borderWidth: 2,
      })

      await fireEvent(input(), 'focus', {})
      expect(styleOf(box())).toMatchObject({
        borderColor: colors.critical,
        borderWidth: 2,
        outlineColor: colors.focusRing,
        outlineWidth: 2,
      })
      expect(input().props).toMatchObject({
        cursorColor: colors.critical,
        selectionColor: colors.critical,
      })
    })

    // The border thickens inward, so the padding gives back what it takes
    // and the value stays where it was.
    it('keeps the value in place as an error thickens the border', async () => {
      const { rerender } = await renderField()
      const rest = styleOf(box())

      await rerender({ error: 'Enter a value.' })
      const invalid = styleOf(box())

      expect(
        Number(invalid.borderWidth) + Number(invalid.paddingVertical),
      ).toBe(Number(rest.borderWidth) + Number(rest.paddingVertical))
      expect(
        Number(invalid.borderWidth) + Number(invalid.paddingHorizontal),
      ).toBe(Number(rest.borderWidth) + Number(rest.paddingHorizontal))
    })

    it('carries the caret in ink', async () => {
      await renderField()

      expect(input().props).toMatchObject({
        cursorColor: colors.ink,
        selectionColor: colors.ink,
        underlineColorAndroid: 'transparent',
      })
    })

    it('fades its border and content while disabled, and takes no input', async () => {
      await renderField({
        defaultValue: 'Value',
        isDisabled: true,
        placeholder: 'Ada Lovelace',
      })

      expect(styleOf(box())).toMatchObject({
        backgroundColor: colors.kansoSurface,
        borderColor: DISABLED_CONTAINER,
      })
      expect(styleOf(input())).toMatchObject({ color: DISABLED_CONTENT })
      expect(input().props).toMatchObject({
        'aria-disabled': true,
        editable: false,
        placeholderTextColor: DISABLED_CONTENT,
      })
    })

    it('drops the focus once disabled under it', async () => {
      const { rerender } = await renderField()
      await fireEvent(input(), 'focus', {})
      expect(styleOf(box()).outlineWidth).toBe(2)

      await rerender({ isDisabled: true })
      expect(styleOf(box())).toMatchObject({ borderColor: DISABLED_CONTAINER })
      expect(styleOf(box()).outlineWidth).toBeUndefined()
    })

    it('shows a read-only value on surface sunken, taking no input', async () => {
      await renderField({ defaultValue: 'Value', isReadOnly: true })

      expect(input().props).toMatchObject({
        'aria-disabled': false,
        editable: false,
      })
      expect(styleOf(box())).toMatchObject({
        backgroundColor: colors.surfaceSunken,
        borderColor: colors.outline,
      })
      expect(styleOf(input())).toMatchObject({ color: colors.ink })
    })

    it('shows a placeholder in ink muted while empty', async () => {
      await renderField({ placeholder: 'Ada Lovelace' })

      expect(input().props).toMatchObject({
        placeholder: 'Ada Lovelace',
        placeholderTextColor: colors.inkMuted,
      })
    })
  })

  describe('icons', () => {
    it('hands the slots Kanso’s 20dp icon, ink muted at the start and ink at the end', async () => {
      await renderField({ leadingIcon: LEADING, trailingIcon: TRAILING })

      expect(screen.getByTestId('leading')).toHaveTextContent(
        `${colors.inkMuted} ${String(sizing.kansoIconMd)}`,
      )
      expect(screen.getByTestId('trailing')).toHaveTextContent(
        `${colors.ink} ${String(sizing.kansoIconMd)}`,
      )
    })

    it('leaves the icons their colours while there is an error', async () => {
      await renderField({
        error: 'Enter a value.',
        leadingIcon: LEADING,
        trailingIcon: TRAILING,
      })

      expect(screen.getByTestId('leading')).toHaveTextContent(
        `${colors.inkMuted} ${String(sizing.kansoIconMd)}`,
      )
      expect(screen.getByTestId('trailing')).toHaveTextContent(
        `${colors.ink} ${String(sizing.kansoIconMd)}`,
      )
    })

    it('centres the icons on the value’s line, a line tall', async () => {
      await renderField({ leadingIcon: LEADING, trailingIcon: TRAILING })

      const found = slots()
      expect(found).toHaveLength(2)
      for (const slot of found) {
        expect(styleOf(slot)).toMatchObject({
          alignItems: 'center',
          alignSelf: 'center',
          height: typography.tBodyLineHeight * FONT_SCALE,
          justifyContent: 'center',
        })
      }
    })

    it('sits 12dp from the box’s edge, inside either border', async () => {
      const { rerender } = await renderField({
        leadingIcon: LEADING,
        trailingIcon: TRAILING,
      })

      expect(styleOf(box())).toMatchObject({
        paddingEnd: spacing.kansoMd - 1,
        paddingStart: spacing.kansoMd - 1,
      })

      await rerender({
        error: 'Enter a value.',
        leadingIcon: LEADING,
        trailingIcon: TRAILING,
      })
      expect(styleOf(box())).toMatchObject({
        paddingEnd: spacing.kansoMd - 2,
        paddingStart: spacing.kansoMd - 2,
      })
    })

    it('fades both icons while disabled', async () => {
      await renderField({
        error: 'Enter a value.',
        isDisabled: true,
        leadingIcon: LEADING,
        trailingIcon: TRAILING,
      })

      expect(screen.getByTestId('leading')).toHaveTextContent(
        `${DISABLED_CONTENT} ${String(sizing.kansoIconMd)}`,
      )
      expect(screen.getByTestId('trailing')).toHaveTextContent(
        `${DISABLED_CONTENT} ${String(sizing.kansoIconMd)}`,
      )
    })
  })

  describe('value line', () => {
    it('writes a number in the mono face with tabular figures, given numeric', async () => {
      await renderField({ numeric: true })

      expect(styleOf(input())).toMatchObject({
        fontVariant: ['tabular-nums'],
      })
    })

    it('draws its value on iOS without the line height, which iOS puts above it, and keeps the line as its height', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await renderField({ prefix: 'Prefix' })

      expect(styleOf(input())).toMatchObject({
        fontSize: typography.tBodySize,
        minHeight: typography.tBodyLineHeight * FONT_SCALE,
      })
      expect(styleOf(input()).lineHeight).toBeUndefined()
      // The prefix is text, which iOS centres in its line.
      expect(styleOf(affix('Prefix'))).toMatchObject({
        lineHeight: typography.tBodyLineHeight,
      })
    })

    it('centres its value beside a prefix and a suffix on iOS, where it is drawn centred down the control', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      await renderField({ prefix: 'Prefix', suffix: 'Suffix' })

      expect(styleOf(affixLineOf(input()))).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
      })
    })

    it('draws its value in the line height on Android', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await renderField()

      expect(styleOf(input())).toMatchObject({
        lineHeight: typography.tBodyLineHeight,
      })
    })

    // Android draws one line centred down the control too, and at a large
    // text size a line shorter than the scaled line height, so a baseline
    // read from the top put the value below a prefix and a suffix.
    it('centres its value beside a prefix and a suffix on Android', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      await renderField({ prefix: 'Prefix', suffix: 'Suffix' })

      expect(styleOf(affixLineOf(input()))).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
      })
    })

    it('lines its value up with a prefix and a suffix by baseline on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField({ prefix: 'Prefix', suffix: 'Suffix' })

      expect(styleOf(affixLineOf(input()))).toMatchObject({
        alignItems: 'baseline',
        flexDirection: 'row',
      })
    })

    // Kanso's label never sits on the value's line, so there is nothing for
    // the prefix and suffix to make way for.
    it('shows the prefix and suffix from the start, in ink muted', async () => {
      await renderField({ prefix: 'Prefix', suffix: 'Suffix' })

      for (const text of ['Prefix', 'Suffix']) {
        expect(styleOf(affix(text))).toMatchObject({ color: colors.inkMuted })
        expect(styleOf(affix(text)).opacity).toBeUndefined()
      }
    })
  })

  describe('supporting line', () => {
    it('describes the control by its description on iOS and Android', async () => {
      await renderField({ description: 'Supporting line' })

      expect(input().props.accessibilityHint).toBe('Supporting line')
      // Read as the hint, so not read again where it is drawn.
      expect(screen.queryByText('Supporting line')).toBeNull()
      expect(
        screen.getByText('Supporting line', { includeHiddenElements: true }),
      ).toBeTruthy()
    })

    it('replaces the description with the error', async () => {
      await renderField({
        description: 'Supporting line',
        error: 'Enter a value.',
      })

      expect(input().props.accessibilityHint).toBe('Enter a value.')
      expect(
        screen.queryByText('Supporting line', { includeHiddenElements: true }),
      ).toBeNull()
      expect(
        styleOf(
          screen.getByText('Enter a value.', { includeHiddenElements: true }),
        ),
      ).toMatchObject({ color: colors.critical })
    })

    // Android laid "ja-JP" out a fraction wider than it measured, with body
    // small's tracking, and drew "ja-J" in a line as wide as the text.
    it('gives the description or the error the room the count leaves', async () => {
      const { rerender } = await renderField({
        characterCount: true,
        defaultValue: 'Value',
        description: 'ja-JP',
      })

      const fills = { flexGrow: 1, flexShrink: 1 }
      expect(
        styleOf(screen.getByText('ja-JP', { includeHiddenElements: true })),
      ).toMatchObject(fills)
      expect(
        styleOf(screen.getByText('5', { includeHiddenElements: true })),
      ).toMatchObject({ flexShrink: 0, marginStart: 'auto' })
      expect(
        styleOf(screen.getByText('5', { includeHiddenElements: true })),
      ).not.toHaveProperty('flexGrow', 1)

      await rerender({ error: 'Enter a value.' })

      // The words beside the error's icon, in the live region that takes
      // the room too.
      const words = screen.getByText('Enter a value.', {
        includeHiddenElements: true,
      })
      expect(styleOf(words)).toMatchObject(fills)
      const region = words.parent?.parent ?? missing('live region')
      expect(styleOf(region)).toMatchObject(fills)
    })

    it('reads the prefix and suffix ahead of the description', async () => {
      await renderField({
        description: 'Supporting line',
        prefix: 'Prefix',
        suffix: 'Suffix',
      })

      expect(input().props.accessibilityHint).toBe(
        'Prefix Suffix Supporting line',
      )
    })

    // Read as the hint, the prefix and the suffix were read again where they
    // are drawn, and on Android in the box's description too.
    it.each(['ios', 'android'] as const)(
      'hides the prefix and suffix from a screen reader on %s, which hears them in the hint',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        await renderField({ prefix: 'Prefix', suffix: 'Suffix' })
        await fireEvent(input(), 'focus', {})

        expect(input().props.accessibilityHint).toBe('Prefix Suffix')
        expect(screen.queryByText('Prefix')).toBeNull()
        expect(screen.queryByText('Suffix')).toBeNull()
        expect(affix('Prefix').props['aria-hidden']).toBe(true)
        expect(affix('Suffix').props['aria-hidden']).toBe(true)
      },
    )

    it('says the limit once, after the description', async () => {
      const { rerender } = await renderField({
        description: 'Supporting line',
        maxLength: 20,
      })

      expect(input().props.accessibilityHint).toBe(
        'Supporting line Up to 20 characters',
      )

      await rerender({ maxLength: 1 })
      expect(input().props.accessibilityHint).toBe('Up to 1 character')

      await rerender({
        characterLimitLabel: 'Bis zu 20 Zeichen',
        maxLength: 20,
      })
      expect(input().props.accessibilityHint).toBe('Bis zu 20 Zeichen')
    })

    it('has no hint and no line with nothing to say', async () => {
      await renderField()

      expect(input().props.accessibilityHint).toBeUndefined()
      const line = hostsOf(hostsOf(screen.getByTestId('field'))[0])[1]
      expect(styleOf(line)).toMatchObject({
        position: 'absolute',
      })
    })

    it('counts the characters against maxLength, out of screen readers', async () => {
      await renderField({
        characterCount: true,
        defaultValue: 'Value',
        maxLength: 20,
      })

      expect(screen.queryByText('5/20')).toBeNull()
      expect(
        screen.getByText('5/20', { includeHiddenElements: true }),
      ).toBeTruthy()

      await fireEvent.changeText(input(), 'Values')

      expect(
        screen.getByText('6/20', { includeHiddenElements: true }),
      ).toBeTruthy()
    })

    it('counts the characters alone without a maxLength', async () => {
      await renderField({ characterCount: true, defaultValue: 'Value' })

      expect(
        screen.getByText('5', { includeHiddenElements: true }),
      ).toBeTruthy()
    })

    it('announces an error as it arrives on iOS, and not one it opened with', async () => {
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined)
      const { rerender } = await renderField({ error: 'Enter a value.' })

      expect(announce).not.toHaveBeenCalled()

      await rerender({})
      await rerender({ error: 'Enter a value.' })
      await rerender({ error: 'Enter a value.' })

      expect(announce).toHaveBeenCalledTimes(1)
      expect(announce).toHaveBeenCalledWith('Enter a value.')
      // VoiceOver hears it through the announcement and the hint, so the
      // message itself is hidden.
      expect(screen.queryByText('Enter a value.')).toBeNull()
    })

    it('leaves an error in a polite live region on Android', async () => {
      jest.replaceProperty(Platform, 'OS', 'android')
      const announce = jest
        .spyOn(AccessibilityInfo, 'announceForAccessibility')
        .mockImplementation(() => undefined)
      const { rerender } = await renderField()

      await rerender({ error: 'Enter a value.' })

      expect(announce).not.toHaveBeenCalled()
      // Around the error's row: the icon, then the words.
      const region =
        screen.getByText('Enter a value.').parent?.parent ??
        missing('live region')
      expect(region.props['aria-live']).toBe('polite')
      // A native view of its own, so Fabric keeps the region.
      expect(region.props.collapsable).toBe(false)
    })
  })

  describe('on the web', () => {
    // React Native Web keeps a Pressable at `tabindex="0"` whatever its
    // `focusable` says, so the box was a Tab stop of its own ahead of the
    // control. `tabIndex` is what it writes.
    it('keeps the box out of the tab order', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField()

      expect(box().props).toMatchObject({ focusable: false, tabIndex: -1 })
    })

    it('points the control at what describes it, and drops the hint', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField({
        description: 'Supporting line',
        maxLength: 20,
        prefix: 'Prefix',
      })

      const ids = String(input().props['aria-describedby']).split(' ')
      expect(input().props.accessibilityHint).toBeUndefined()
      expect(
        ids.map(
          (id): unknown =>
            screen.root?.queryAll((element) => element.props.id === id)[0]
              ?.props.children,
        ),
      ).toEqual(['Prefix', 'Supporting line', 'Up to 20 characters'])
      // The description and the prefix are read where they are drawn.
      expect(screen.getByText('Supporting line')).toBeTruthy()
      expect(screen.getByText('Prefix')).toBeTruthy()
    })

    it('marks the control invalid and required', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField({ error: 'Enter a value.', isRequired: true })

      expect(input().props).toMatchObject({
        'aria-invalid': true,
        'aria-required': true,
      })
      expect(
        screen.getByText('Enter a value.').parent?.parent?.props,
      ).toMatchObject({
        'aria-atomic': true,
        'aria-live': 'polite',
      })
    })

    it('leaves the control the direction of the page around it', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField()

      expect(input().props).toHaveProperty('dir', null)
    })

    it('leaves the direction and the states alone on iOS and Android', async () => {
      await renderField({ error: 'Enter a value.', isRequired: true })

      expect(input().props).not.toHaveProperty('dir')
      expect(input().props).not.toHaveProperty('aria-invalid')
      expect(input().props).not.toHaveProperty('aria-required')
    })

    // Neither platform has a required state for a screen reader to report,
    // so the control's name says it.
    it('names a required field required on iOS and Android', async () => {
      await renderField({ isRequired: true })

      expect(input().props['aria-label']).toBe('Label, required')
    })

    it('says required in the provider’s locale', async () => {
      await render(
        <I18nProvider locale="de-DE">
          <TextField isRequired label="Label" />
        </I18nProvider>,
      )

      expect(screen.getByLabelText('Label, erforderlich')).toBeOnTheScreen()
    })

    it('names a field that is not required by its label alone', async () => {
      await renderField()

      expect(input().props['aria-label']).toBe('Label')
    })

    it('leaves the name to aria-required on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField({ isRequired: true })

      expect(input().props['aria-label']).toBe('Label')
    })
  })
})
