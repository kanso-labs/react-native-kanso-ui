import type { ComponentRef } from 'react'
import type { StyleProp, TextInput, TextStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { Platform, StyleSheet } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { TextFieldProps } from '.'

import { TextField } from '.'
import { I18nProvider } from '../../i18n/provider'
import { scopeFor } from '../../theme/scope'

// TextField's two presets, a password field with a show and hide toggle and
// the entry for a one-time code, as kanso-ui's are: what a screen reader is
// told, the autofill and keyboard each platform is handed, what goes into a
// code, when its length is checked, and what the presets refuse. What needs
// layout, the toggle's place either way round and a code's direction, is
// pinned in Chromium by layout.browser.test.tsx.

// What the next field the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { radii } = theme

const CODE_ERROR = 'Enter the 6-digit code'

async function advance() {
  await act(() => {
    jest.advanceTimersByTime(0)
  })
}

// The control, by the label every case gives it.
function input() {
  return screen.getByLabelText('Label')
}

async function renderField(props: Partial<TextFieldProps> = {}) {
  await render(<TextField label="Label" {...props} />)
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The toggle, by its one name.
function toggle(name = 'Show password') {
  return screen.getByRole(
    Platform.OS === 'android' ? 'togglebutton' : 'button',
    {
      name,
    },
  )
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('a password field', () => {
  it('hides what is typed until the toggle is pressed', async () => {
    await renderField({ passwordToggle: true })

    expect(input().props.secureTextEntry).toBe(true)
    await fireEvent.press(toggle())

    expect(input().props.secureTextEntry).toBe(false)
    await fireEvent.press(toggle())

    expect(input().props.secureTextEntry).toBe(true)
  })

  // A toggle reports its state, and keeps one name: a name that changed with
  // it would say the opposite of that state half the time.
  it('reports the toggle selected while the password shows, under one name', async () => {
    await renderField({ passwordToggle: true })

    // The host view carries `aria-selected` in its accessibility state.
    expect(toggle().props.accessibilityState).toMatchObject({ selected: false })
    await fireEvent.press(toggle())

    expect(toggle().props.accessibilityState).toMatchObject({ selected: true })
    expect(
      screen.getAllByRole('button', { name: 'Show password' }),
    ).toHaveLength(1)
    expect(screen.queryByRole('button', { name: 'Hide password' })).toBeNull()
  })

  // TalkBack reads a toggle button as on or off rather than selected, which
  // is the state Android's own switches report.
  it('is a toggle button that is on or off on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    await renderField({ passwordToggle: true })

    expect(toggle().props.accessibilityState).toMatchObject({ checked: false })
    await fireEvent.press(toggle())

    expect(toggle().props.accessibilityState).toMatchObject({ checked: true })
  })

  it('reports the toggle pressed under React Native Web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await renderField({ passwordToggle: true })

    expect(toggle().props['aria-pressed']).toBe(false)
    await fireEvent.press(toggle())

    expect(toggle().props['aria-pressed']).toBe(true)
  })

  it('takes its name from the locale, or from showPasswordLabel', async () => {
    await render(
      <I18nProvider locale="de-DE">
        <TextField label="Label" passwordToggle />
      </I18nProvider>,
    )

    expect(toggle('Passwort anzeigen')).toBeTruthy()
    await renderField({ passwordToggle: true, showPasswordLabel: 'Reveal' })

    expect(toggle('Reveal')).toBeTruthy()
  })

  it('draws the struck-through eye while hidden and the open one once shown', async () => {
    await renderField({ passwordToggle: true })
    const pathOf = () =>
      toggle()
        .queryAll((node) => node.type === 'RNSVGPath')
        .map((node): unknown => node.props.d)
        .at(0)
    const hidden = pathOf()
    await fireEvent.press(toggle())

    expect(String(hidden)).toMatch(/^m16\.1 13\.3/u)
    expect(String(pathOf())).toMatch(/^M12 16q/u)
  })

  // A shown password is plain text, which a keyboard would otherwise check,
  // correct and capitalise.
  it('turns spellcheck, autocorrect and capitals off', async () => {
    await renderField({
      autoCapitalize: 'words',
      autoCorrect: true,
      passwordToggle: true,
      spellCheck: true,
    })

    expect(input().props).toMatchObject({
      autoCapitalize: 'none',
      autoCorrect: false,
      spellCheck: false,
    })
  })

  // iOS reads `current-password` as its `password` content type and
  // `new-password` as `newPassword`, and Android and the web read them as
  // they are.
  it.each(['current-password', 'new-password'] as const)(
    'passes autoComplete="%s" through',
    async (autoComplete) => {
      await renderField({ autoComplete, passwordToggle: true })

      expect(input().props.autoComplete).toBe(autoComplete)
    },
  )

  it('disables the toggle with the field', async () => {
    await renderField({ isDisabled: true, passwordToggle: true })

    expect(
      screen.getByRole('button', { disabled: true, name: 'Show password' }),
    ).toBeTruthy()
  })

  // A mouse's press would focus the button it lands on, taking focus, the
  // caret and the selection out of the input.
  it('keeps a mouse press from moving focus under React Native Web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await renderField({ passwordToggle: true })
    const preventDefault = jest.fn()
    await fireEvent(toggle(), 'mouseDown', { preventDefault })

    expect(preventDefault).toHaveBeenCalledTimes(1)
  })

  // iOS moves the caret to the end when the input turns over, so the field
  // puts it back where it was while the input holds focus. Android keeps it
  // itself, and the field puts it back there too, which changes nothing.
  it.each(['ios', 'android'] as const)(
    'puts the caret back where it was, on %s',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      const inputRef = createRef<ComponentRef<typeof TextInput>>()
      await renderField({ inputRef, passwordToggle: true })
      const control = inputRef.current
      if (control === null) {
        throw new Error('expected the input')
      }
      jest.spyOn(control, 'isFocused').mockReturnValue(true)
      // React Native's mock of the input has no setSelection to spy on.
      const setSelection = jest.fn()
      Object.assign(control, { setSelection })
      await fireEvent(input(), 'selectionChange', {
        nativeEvent: { selection: { end: 7, start: 2 } },
      })
      await fireEvent.press(toggle())

      expect(setSelection).toHaveBeenLastCalledWith(2, 7)
    },
  )

  it('leaves the caret alone without focus', async () => {
    const inputRef = createRef<ComponentRef<typeof TextInput>>()
    await renderField({ inputRef, passwordToggle: true })
    const control = inputRef.current
    if (control === null) {
      throw new Error('expected the input')
    }
    jest.spyOn(control, 'isFocused').mockReturnValue(false)
    // React Native's mock of the input has no setSelection to spy on.
    const setSelection = jest.fn()
    Object.assign(control, { setSelection })
    await fireEvent(input(), 'selectionChange', {
      nativeEvent: { selection: { end: 7, start: 2 } },
    })
    await fireEvent.press(toggle())

    expect(setSelection).not.toHaveBeenCalled()
  })

  // Only a password field keeps where the caret is, so any other field's
  // input takes the call site's handler as it is, or none.
  it("hands a field without the toggle the call site's onSelectionChange as it is", async () => {
    const onSelectionChange = jest.fn()
    await renderField({ onSelectionChange })

    expect(input().props.onSelectionChange).toBe(onSelectionChange)
  })

  it("hands the call site's onSelectionChange the event", async () => {
    const onSelectionChange = jest.fn()
    await renderField({ onSelectionChange, passwordToggle: true })
    await fireEvent(input(), 'selectionChange', {
      nativeEvent: { selection: { end: 1, start: 1 } },
    })

    expect(onSelectionChange).toHaveBeenCalledTimes(1)
  })

  // The selected toggle takes the tighter corner at once, with no ease.
  it('turns the toggle without motion under reduced motion', async () => {
    mockReducedMotion = true
    await renderField({ passwordToggle: true })
    await fireEvent.press(toggle())
    await advance()

    expect(getAnimatedStyle(toggle())).toMatchObject({
      borderRadius: radii.kansoSm,
    })
  })
})

describe("a password field's conflicts", () => {
  // `warnOnce` says each key once per run, so the case passing `null` runs
  // before the one that spends the same key.
  it('draws the toggle over a null trailing icon without a warning', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderField({ passwordToggle: true, trailingIcon: null })

    expect(toggle()).toBeTruthy()
    expect(warn).not.toHaveBeenCalled()
  })

  it('draws the toggle rather than a trailing icon, and warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderField({ passwordToggle: true, trailingIcon: 'Icon' })

    expect(toggle()).toBeTruthy()
    expect(screen.queryByText('Icon')).toBeNull()
    expect(String(warn.mock.calls.at(0)?.at(0))).toContain('trailingIcon')
  })

  it('stays a password field over secureTextEntry={false}, and warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderField({ passwordToggle: true, secureTextEntry: false })

    expect(input().props.secureTextEntry).toBe(true)
    expect(String(warn.mock.calls.at(0)?.at(0))).toContain('secureTextEntry')
  })

  it('ignores oneTimeCode on a password field, and warns', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await renderField({ oneTimeCode: 6, passwordToggle: true })

    expect(input().props.inputMode).toBeUndefined()
    expect(input().props.autoComplete).toBeUndefined()
    expect(String(warn.mock.calls.at(0)?.at(0))).toContain('oneTimeCode')
  })
})

describe('a one-time code', () => {
  it('asks iOS for a code from a message, on the number pad', async () => {
    await renderField({ oneTimeCode: 6 })

    expect(input().props).toMatchObject({
      autoComplete: 'one-time-code',
      inputMode: 'numeric',
      textContentType: 'oneTimeCode',
    })
  })

  it('asks Android for a code from a text message, on the number pad', async () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    await renderField({ oneTimeCode: 6 })

    expect(input().props).toMatchObject({
      autoComplete: 'sms-otp',
      inputMode: 'numeric',
    })
    expect(input().props.textContentType).toBeUndefined()
  })

  it('asks the browser for a one-time code under React Native Web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await renderField({ oneTimeCode: 6 })

    expect(input().props).toMatchObject({
      autoComplete: 'one-time-code',
      inputMode: 'numeric',
    })
  })

  it("lets the call site's own hints win", async () => {
    await renderField({
      autoComplete: 'off',
      inputMode: 'text',
      oneTimeCode: 6,
    })

    expect(input().props).toMatchObject({
      autoComplete: 'off',
      inputMode: 'text',
    })
  })

  it('draws the digits mono and tabular, left to right', async () => {
    await renderField({ oneTimeCode: 6 })

    expect(styleOf(input())).toMatchObject({
      fontVariant: ['tabular-nums'],
      writingDirection: 'ltr',
    })
    // iOS's monospaced face, since the mono list's first family is not
    // registered here.
    expect(styleOf(input()).fontFamily).toBe('ui-monospace')
  })

  it.each([
    ['123 456', '123456'],
    ['123-456', '123456'],
    [' 123456 ', '123456'],
    ['1234567', '123456'],
    ['12a', '12a'],
    ['12a45678', '12a456'],
  ])('takes %j in as %j', async (typed, kept) => {
    const onChange = jest.fn()
    await renderField({ onChange, oneTimeCode: 6 })
    await fireEvent.changeText(input(), typed)

    expect(input().props.value).toBe(kept)
    expect(onChange).toHaveBeenLastCalledWith(kept)
  })

  it('holds the length itself rather than through maxLength', async () => {
    await renderField({ oneTimeCode: 6 })

    expect(input().props.maxLength).toBeUndefined()
  })

  it('says nothing of a short code until the field has been left', async () => {
    await renderField({ oneTimeCode: 6 })
    await fireEvent.changeText(input(), '123')

    expect(input().props.accessibilityHint).toBeUndefined()
    await fireEvent(input(), 'blur')

    expect(input().props.accessibilityHint).toBe(CODE_ERROR)
    expect(
      screen.getByText(CODE_ERROR, { includeHiddenElements: true }),
    ).toBeTruthy()
  })

  it('takes a whole code, once left', async () => {
    await renderField({ oneTimeCode: 6 })
    await fireEvent.changeText(input(), '123')
    await fireEvent(input(), 'blur')
    await fireEvent.changeText(input(), '123456')

    expect(input().props.accessibilityHint).toBeUndefined()
  })

  it('calls a code holding more than digits wrong, once left', async () => {
    await renderField({ oneTimeCode: 6 })
    await fireEvent.changeText(input(), '12a456')
    await fireEvent(input(), 'blur')

    expect(input().props.accessibilityHint).toBe(CODE_ERROR)
  })

  // Emptying the field starts its check over, so a fresh code is not called
  // short at its first digit, which a screen reader would read out.
  it('starts over once emptied', async () => {
    await renderField({ oneTimeCode: 6 })
    await fireEvent.changeText(input(), '123')
    await fireEvent(input(), 'blur')
    await fireEvent.changeText(input(), '')
    await fireEvent.changeText(input(), '1')

    expect(input().props.accessibilityHint).toBeUndefined()
  })

  it("puts the call site's validate first", async () => {
    await renderField({
      oneTimeCode: 6,
      validate: (value) => (value === '000000' ? 'Not that code' : null),
    })
    await fireEvent.changeText(input(), '000000')
    await fireEvent(input(), 'blur')

    expect(input().props.accessibilityHint).toBe('Not that code')
  })

  it('says it in the locale', async () => {
    await render(
      <I18nProvider locale="de-DE">
        <TextField label="Label" oneTimeCode={6} />
      </I18nProvider>,
    )
    await fireEvent.changeText(input(), '123')
    await fireEvent(input(), 'blur')

    expect(input().props.accessibilityHint).toBe('Gib den 6-stelligen Code ein')
  })

  // "Up to 6 characters" alone is a vaguer "6-digit code", so the limit is
  // said only beside a drawn count.
  it('counts against its length only with the count on', async () => {
    await renderField({ oneTimeCode: 6 })

    expect(
      screen.queryByText('Up to 6 characters', { includeHiddenElements: true }),
    ).toBeNull()
    await renderField({ characterCount: true, oneTimeCode: 6 })

    expect(
      screen.getByText('0/6', { includeHiddenElements: true }),
    ).toBeTruthy()
  })
})
