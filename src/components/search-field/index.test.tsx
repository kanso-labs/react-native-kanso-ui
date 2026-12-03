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
import { Platform, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { SearchFieldProps } from '.'
import type { KuiTheme } from '../../tokens/defaults'

import { SearchField } from '.'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, spacing, stateLayerOpacity, typography } = theme

// Kanso's disabled content: `ink` at 38%.
const DISABLED_CONTENT = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContent,
)

// The device's text size under the suite: React Native's Jest preset reports
// a font scale of 2, so the value's line is twice its token.
const FONT_SCALE = 2

const CALL_SITE = { marginTop: 4 }

// A scheme whose padding and line differ from the control height, as a
// demo scheme's do.
const ROOMY: KuiTheme = {
  '--kui-sizing-kanso-control-lg': '60px',
  '--kui-spacing-kanso-lg': '22px',
  '--kui-typography-t-body-line-height': '26px',
}

type Host = ReturnType<typeof screen.getByTestId>

// The bar: the pressable inside the field's root.
function bar() {
  return hostsOf(root())[0]
}

function clearButton() {
  return screen.queryByLabelText('Clear search')
}

// The field in a view the cases find it by.
function fieldOf(props: Partial<SearchFieldProps>): ReactElement {
  return (
    <View testID="field">
      <SearchField label="Label" placeholder="Supporting text" {...props} />
    </View>
  )
}

function flatStyleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle | ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The search icon, the first thing the pill draws.
function glyph() {
  return hostsOf(bar())[0] ?? missing('search icon')
}

// An element's children that are elements, rather than text.
function hostsOf(element: Host | undefined): Host[] {
  if (element === undefined) {
    return missing('element')
  }
  return element.children.filter((child) => typeof child !== 'string')
}

function input() {
  return screen.getByLabelText('Label')
}

function missing(what: string): never {
  throw new TypeError(`expected the field to draw its ${what}`)
}

async function renderField(
  props: Partial<SearchFieldProps> = {},
): Promise<{ rerender: (next: Partial<SearchFieldProps>) => Promise<void> }> {
  const view = await render(fieldOf(props))

  return {
    rerender: async (next) => {
      await view.rerender(fieldOf(next))
    },
  }
}

function root() {
  return hostsOf(screen.getByTestId('field'))[0]
}

// What an element draws: its style, with what Reanimated drives on top.
function styleOf(element: Host): Record<string, unknown> {
  return { ...flatStyleOf(element), ...getAnimatedStyle(element) }
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  // A mocked TextInput's `focus` is one mock every instance shares, which
  // spyOn hands back as it is and restoring leaves holding its calls.
  jest.clearAllMocks()
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('SearchField', () => {
  it('is a search box named by its label, which is never drawn', async () => {
    await renderField()

    expect(screen.getByRole('searchbox', { name: 'Label' })).toBe(input())
    expect(screen.queryByText('Label')).toBeNull()
    expect(input().props).toMatchObject({
      placeholder: 'Supporting text',
      placeholderTextColor: colors.inkMuted,
      returnKeyType: 'search',
    })
  })

  it('keeps what is typed, and reports it, given defaultValue', async () => {
    const onChange = jest.fn()
    await renderField({ defaultValue: 'Keyword', onChange })

    expect(input().props.value).toBe('Keyword')
    await fireEvent.changeText(input(), 'Edited')

    expect(onChange).toHaveBeenCalledWith('Edited')
    expect(input().props.value).toBe('Edited')
  })

  it('shows the value it is given, reporting an edit without keeping it', async () => {
    const onChange = jest.fn()
    const { rerender } = await renderField({ onChange, value: 'Keyword' })

    await fireEvent.changeText(input(), 'Edited')

    expect(onChange).toHaveBeenCalledWith('Edited')
    expect(input().props.value).toBe('Keyword')
    await rerender({ onChange, value: 'Edited' })
    expect(input().props.value).toBe('Edited')
  })

  it('submits the value on the search key, and calls the handler it is given', async () => {
    const onSubmit = jest.fn()
    const onSubmitEditing = jest.fn()
    await renderField({ defaultValue: 'Keyword', onSubmit, onSubmitEditing })

    await fireEvent(input(), 'submitEditing', { nativeEvent: { text: '' } })

    expect(onSubmit).toHaveBeenCalledWith('Keyword')
    expect(onSubmitEditing).toHaveBeenCalledTimes(1)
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

    expect(styleOf(root())).toMatchObject(CALL_SITE)
    expect(ref.current).not.toBeNull()
    expect(screen.getByTestId('control')).toBe(input())
  })

  it('hands inputRef the control, which a press anywhere on the bar focuses', async () => {
    const inputRef = createRef<ComponentRef<typeof TextInput>>()
    await renderField({ inputRef })
    const control = inputRef.current ?? missing('control')
    const focus = jest.spyOn(control, 'focus')

    await fireEvent.press(bar())

    expect(focus).toHaveBeenCalledTimes(1)
  })

  describe('clear button', () => {
    it('shows only while the field holds something', async () => {
      await renderField()
      expect(clearButton()).toBeNull()

      await fireEvent.changeText(input(), 'Keyword')
      expect(clearButton()).not.toBeNull()

      await fireEvent.changeText(input(), '')
      expect(clearButton()).toBeNull()
    })

    it('empties the field, reports it, and hands focus back', async () => {
      const inputRef = createRef<ComponentRef<typeof TextInput>>()
      const onChange = jest.fn()
      const onClear = jest.fn()
      await renderField({
        defaultValue: 'Keyword',
        inputRef,
        onChange,
        onClear,
      })
      const focus = jest.spyOn(inputRef.current ?? missing('control'), 'focus')

      await fireEvent.press(clearButton() ?? missing('clear button'))

      expect(input().props.value).toBe('')
      expect(onChange).toHaveBeenCalledWith('')
      expect(onClear).toHaveBeenCalledTimes(1)
      expect(focus).toHaveBeenCalledTimes(1)
      expect(clearButton()).toBeNull()
    })

    it('takes its name from clearLabel', async () => {
      await renderField({ clearLabel: 'Clear', defaultValue: 'Keyword' })

      expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy()
      expect(clearButton()).toBeNull()
    })

    it('is the extra-small icon button, the pill’s padding its only inset', async () => {
      await renderField({ defaultValue: 'Keyword' })
      const button = clearButton() ?? missing('clear button')

      expect(styleOf(button)).toMatchObject({ flexShrink: 0 })
      expect(styleOf(button).marginEnd).toBeUndefined()
    })

    it('empties the field on Escape, and leaves an empty one alone', async () => {
      const onClear = jest.fn()
      const onKeyPress = jest.fn()
      await renderField({ defaultValue: 'Keyword', onClear, onKeyPress })

      await fireEvent(input(), 'keyPress', { nativeEvent: { key: 'a' } })
      expect(input().props.value).toBe('Keyword')

      await fireEvent(input(), 'keyPress', { nativeEvent: { key: 'Escape' } })
      expect(input().props.value).toBe('')
      expect(onClear).toHaveBeenCalledTimes(1)

      await fireEvent(input(), 'keyPress', { nativeEvent: { key: 'Escape' } })
      expect(onClear).toHaveBeenCalledTimes(1)
      expect(onKeyPress).toHaveBeenCalledTimes(3)
    })
  })

  describe('bar', () => {
    it('draws Kanso’s search pill on surface sunken', async () => {
      await renderField()

      expect(styleOf(bar())).toMatchObject({
        alignItems: 'center',
        backgroundColor: colors.surfaceSunken,
        borderRadius: radii.kansoPill,
        borderWidth: 0,
        flexDirection: 'row',
        gap: spacing.kansoSm + spacing.kanso2xs,
        maxWidth: 720,
        paddingHorizontal: spacing.kansoLg,
      })
    })

    it('is no stop of its own for a screen reader or the keyboard', async () => {
      await renderField()

      expect(bar().props).toMatchObject({ accessible: false, focusable: false })
    })

    it('is Kanso’s 48dp, and grows with the text size', async () => {
      await renderField()

      // 48dp at the default size, and as much again as the value's line
      // grows by.
      expect(styleOf(bar()).minHeight).toBe(
        sizing.kansoControlLg + typography.tBodyLineHeight * (FONT_SCALE - 1),
      )
    })

    it('reads its height from the sizing token, not the padding around the line', async () => {
      await render(<ThemeScope theme={ROOMY}>{fieldOf({})}</ThemeScope>)

      expect(styleOf(bar()).minHeight).toBe(60 + 26 * (FONT_SCALE - 1))
    })

    it('draws the search icon at the start, 20dp in ink muted', async () => {
      await renderField()

      expect(glyph().props).toMatchObject({
        color: colors.inkMuted,
        height: sizing.kansoIconMd,
        width: sizing.kansoIconMd,
      })
    })

    // Kanso's pill changes nothing under a pointer or a press but the
    // cursor, so it draws no state layer.
    it('draws no state layer', async () => {
      await renderField()

      expect(bar().props.onHoverIn).toBeUndefined()
      expect(styleOf(bar()).overflow).toBeUndefined()
    })

    it('draws no ring at rest, and a 2dp focus ring 2dp outside while focused', async () => {
      await renderField()

      expect(styleOf(bar()).outlineWidth).toBeUndefined()

      await fireEvent(input(), 'focus', {})
      expect(styleOf(bar())).toMatchObject({
        backgroundColor: colors.surfaceSunken,
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })

      await fireEvent(input(), 'blur', {})
      expect(styleOf(bar()).outlineWidth).toBeUndefined()
    })

    it('draws an invalid pill with a 2dp critical border, giving the padding back', async () => {
      await renderField({ error: 'Enter a keyword.' })

      expect(styleOf(bar())).toMatchObject({
        borderColor: colors.critical,
        borderWidth: 2,
        paddingHorizontal: spacing.kansoLg - 2,
      })

      await fireEvent(input(), 'focus', {})
      expect(styleOf(bar())).toMatchObject({
        borderColor: colors.critical,
        outlineColor: colors.focusRing,
      })
    })

    it('fades its icon, value and placeholder while disabled, and takes no input', async () => {
      await renderField({ defaultValue: 'Keyword', isDisabled: true })

      expect(styleOf(bar()).backgroundColor).toBe(colors.surfaceSunken)
      expect(glyph().props.color).toBe(DISABLED_CONTENT)
      expect(styleOf(input()).color).toBe(DISABLED_CONTENT)
      expect(input().props).toMatchObject({
        'aria-disabled': true,
        editable: false,
        placeholderTextColor: DISABLED_CONTENT,
      })
    })

    it('drops the focus once disabled under it', async () => {
      const { rerender } = await renderField()
      await fireEvent(input(), 'focus', {})
      expect(styleOf(bar()).outlineWidth).toBe(2)

      await rerender({ isDisabled: true })
      expect(styleOf(bar()).outlineWidth).toBeUndefined()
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
        error: 'Enter a keyword.',
      })

      expect(input().props.accessibilityHint).toBe('Enter a keyword.')
      expect(
        screen.queryByText('Supporting line', { includeHiddenElements: true }),
      ).toBeNull()
      expect(
        flatStyleOf(
          screen.getByText('Enter a keyword.', { includeHiddenElements: true }),
        ),
      ).toMatchObject({ color: colors.critical })
    })
  })

  describe('on the web', () => {
    it('marks the control invalid, and points it at the error', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await renderField({ error: 'Enter a keyword.' })

      expect(input().props['aria-invalid']).toBe(true)
      const ids = String(input().props['aria-describedby']).split(' ')
      expect(ids).toHaveLength(1)
      expect(
        screen.root?.queryAll((node) => node.props.id === ids[0])[0]?.children,
      ).toEqual(['Enter a keyword.'])
    })
  })
})
