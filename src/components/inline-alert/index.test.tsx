import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { afterEach, describe, expect, it, jest } from '@jest/globals'
import {
  checkCirclePath,
  errorPath,
  infoPath,
  warningPath,
} from '@kanso-labs/kanso-ui-core/glyphs'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import {
  AccessibilityInfo,
  Text as NativeText,
  Platform,
  StyleSheet,
  View,
} from 'react-native'

import type { InlineAlertAction } from '.'

import { InlineAlert } from '.'
import { ClockGlyph } from '../../glyphs'
import { scopeFor } from '../../theme/scope'
import { nativeWeight } from '../../typography/roles'

const { theme } = scopeFor('light', {})
const { colors, radii, sizing, spacing, typography } = theme

const TONES = ['caution', 'critical', 'info', 'positive'] as const

// Each tone's fill, words, icon colour and icon.
const DRAWN = {
  caution: [
    colors.cautionSoft,
    colors.onCautionSoft,
    colors.caution,
    warningPath,
  ],
  critical: [
    colors.criticalSoft,
    colors.onCriticalSoft,
    colors.critical,
    errorPath,
  ],
  info: [colors.accentSoft, colors.onAccentSoft, colors.onAccentSoft, infoPath],
  positive: [
    colors.positiveSoft,
    colors.onPositiveSoft,
    colors.onPositiveSoft,
    checkCirclePath,
  ],
} as const

const RETRY = { label: 'Try again' }
const OPEN = { href: '/next', label: 'Open' }
const CLOCK = <ClockGlyph />
const OFFSET = { marginTop: 4 }

function alert() {
  return screen.getByTestId('alert')
}

// An alert with `action`, handed in rather than written in the JSX.
function alertWith(action: InlineAlertAction) {
  return <InlineAlert action={action}>Supporting line.</InlineAlert>
}

// The view the icon is drawn in, the alert's first part.
function iconBox(): TestInstance {
  return partOf(0)
}

// The alert's parts in order: the icon, the words and the action.
function partOf(index: number): TestInstance {
  const part = alert().children.at(index)
  if (part === undefined || typeof part === 'string') {
    throw new TypeError('expected a view')
  }
  return part
}

function pathsIn(node: TestInstance) {
  return node
    .queryAll((each) => each.type === 'RNSVGPath')
    .map((path): unknown => path.props.d)
}

// A spy on one of the screen reader's calls. React Native's Jest preset
// already mocks them, and a spy on a mock is the mock itself, so the calls
// earlier tests made are cleared first.
function spyOn<
  Name extends 'announceForAccessibilityWithOptions' | 'sendAccessibilityEvent',
>(name: Name) {
  const spy = jest.spyOn(AccessibilityInfo, name)
  spy.mockClear()
  return spy
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

// The words: the text holding the lead and the detail.
function words() {
  return screen.getByText(/Check the connection/u, {
    includeHiddenElements: true,
  })
}

afterEach(() => {
  jest.restoreAllMocks()
})

describe('InlineAlert', () => {
  describe('structure', () => {
    it('draws the icon, then the bold lead and the detail as one text', async () => {
      await render(
        <InlineAlert testID="alert" title="Couldn't save the file.">
          Check the connection and try again.
        </InlineAlert>,
      )
      const lead = screen.getByText("Couldn't save the file.")

      expect(words().props.children).toEqual([
        expect.anything(),
        ' ',
        'Check the connection and try again.',
      ])
      expect(words().queryAll((node) => node === lead)).toHaveLength(1)
      expect(styleOf(lead).fontWeight).toBe(nativeWeight(typography.weightBold))
      expect(alert().children.at(1)).toBe(words())
    })

    it('draws the detail alone without a lead, and writes no space', async () => {
      await render(
        <InlineAlert testID="alert">
          Check the connection and try again.
        </InlineAlert>,
      )

      expect(words().props.children).toEqual([
        null,
        null,
        'Check the connection and try again.',
      ])
    })

    it('puts the style, ref and testID on the container', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <InlineAlert ref={ref} style={OFFSET} testID="alert">
          Supporting line.
        </InlineAlert>,
      )

      expect(styleOf(alert()).marginTop).toBe(4)
      expect(typeof ref.current?.measure).toBe('function')
    })
  })

  describe("Kanso's metrics", () => {
    it('pads, spaces and rounds the container, and sets the words in t-body-small', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(styleOf(alert())).toMatchObject({
        alignItems: 'flex-start',
        borderRadius: radii.kansoMd,
        flexDirection: 'row',
        gap: 10,
        paddingBottom: spacing.kansoMd,
        paddingEnd: spacing.kansoLg,
        paddingStart: spacing.kansoMd,
        paddingTop: spacing.kansoMd,
      })
      expect(styleOf(screen.getByText('Supporting line.'))).toMatchObject({
        fontSize: typography.tBodySmallSize,
        lineHeight: typography.tBodySmallLineHeight,
      })
    })

    it('draws a 20dp icon at the top of the line', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)
      const [svg] = iconBox().queryAll((each) => each.type === 'RNSVGSvgView')

      expect(styleOf(iconBox())).toMatchObject({
        height: sizing.kansoIconMd,
        width: sizing.kansoIconMd,
      })
      expect(svg.props).toMatchObject({
        bbHeight: sizing.kansoIconMd,
        bbWidth: sizing.kansoIconMd,
      })
    })
  })

  describe('tones', () => {
    it.each(TONES)(
      'fills a %s alert with its soft role, its words and icon in theirs',
      async (tone) => {
        const [fill, ink, mark, path] = DRAWN[tone]
        await render(
          <InlineAlert testID="alert" tone={tone}>
            Supporting line.
          </InlineAlert>,
        )
        const [svg] = iconBox().queryAll((each) => each.type === 'RNSVGSvgView')

        expect(styleOf(alert()).backgroundColor).toBe(fill)
        expect(styleOf(screen.getByText('Supporting line.')).color).toBe(ink)
        expect(svg.props.color).toBe(mark)
        expect(pathsIn(iconBox())).toEqual([path])
      },
    )

    it('is info by default', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(styleOf(alert()).backgroundColor).toBe(colors.accentSoft)
      expect(pathsIn(iconBox())).toEqual([infoPath])
    })

    it('hides the icon from assistive technology', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(iconBox().props['aria-hidden']).toBe(true)
    })

    it("hands its own icon the tone's colour and 20dp", async () => {
      await render(
        <InlineAlert icon={CLOCK} testID="alert" tone="caution">
          Supporting line.
        </InlineAlert>,
      )
      const [svg] = iconBox().queryAll((each) => each.type === 'RNSVGSvgView')

      expect(pathsIn(iconBox())).not.toContain(warningPath)
      expect(svg.props).toMatchObject({
        bbWidth: sizing.kansoIconMd,
        color: colors.caution,
      })
    })
  })

  describe('roles', () => {
    it('takes no role by default', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(alert().props.role).toBeUndefined()
    })

    it.each(['caution', 'info', 'positive'] as const)(
      'takes the status role when a %s alert is live',
      async (tone) => {
        await render(
          <InlineAlert live testID="alert" tone={tone}>
            Supporting line.
          </InlineAlert>,
        )

        expect(alert().props.role).toBe('status')
      },
    )

    it('takes the alert role when a critical alert is live', async () => {
      await render(
        <InlineAlert live testID="alert" tone="critical">
          Supporting line.
        </InlineAlert>,
      )

      expect(alert().props.role).toBe('alert')
    })
  })

  describe('the live region', () => {
    it.each(['ios', 'android'] as const)(
      'says a live alert’s words as it arrives on %s',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        const say = spyOn('announceForAccessibilityWithOptions')
        await render(
          <InlineAlert live title="Late" tone="caution">
            · First item is past its due time.
          </InlineAlert>,
        )

        expect(say).toHaveBeenCalledWith(
          'Late · First item is past its due time.',
          { queue: true },
        )
      },
    )

    it('says it again when its role or its words change, and not otherwise', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const say = spyOn('announceForAccessibilityWithOptions')
      const { rerender } = await render(
        <InlineAlert action={RETRY} live title="Failed" tone="critical">
          Supporting line.
        </InlineAlert>,
      )
      await rerender(
        <InlineAlert action={RETRY} live title="Failed" tone="critical">
          Supporting line.
        </InlineAlert>,
      )

      expect(say).toHaveBeenCalledTimes(1)

      await rerender(
        <InlineAlert live title="Saved" tone="positive">
          Supporting line.
        </InlineAlert>,
      )

      expect(say).toHaveBeenCalledTimes(2)
      expect(say).toHaveBeenLastCalledWith('Saved Supporting line.', {
        queue: true,
      })
    })

    it('says nothing of an alert that is there on load', async () => {
      jest.replaceProperty(Platform, 'OS', 'ios')
      const say = spyOn('announceForAccessibilityWithOptions')
      await render(<InlineAlert title="Late">Supporting line.</InlineAlert>)

      expect(say).not.toHaveBeenCalled()
    })

    it('keeps the words rendered while a web region mounts, hidden for a frame', async () => {
      jest.useFakeTimers()
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(
        <InlineAlert action={RETRY} live testID="alert" title="Late">
          Check the connection and try again.
        </InlineAlert>,
      )
      expect(words().props['aria-hidden']).toBe(true)
      expect(partOf(2).props['aria-hidden']).toBe(true)
      expect(alert().props['aria-atomic']).toBe(true)

      await act(() => {
        jest.runOnlyPendingTimers()
      })

      expect(words().props['aria-hidden']).toBeUndefined()
      jest.useRealTimers()
    })
  })

  describe('the action', () => {
    it("is the library's ink button at its 32dp size", async () => {
      await render(
        <InlineAlert action={RETRY} testID="alert">
          Supporting line.
        </InlineAlert>,
      )
      const button = screen.getByRole('button', { name: 'Try again' })

      expect(styleOf(button)).toMatchObject({
        backgroundColor: colors.ink,
        minHeight: sizing.kansoControlSm,
      })
    })

    it('leads somewhere when it has an href', async () => {
      await render(<InlineAlert action={OPEN}>Supporting line.</InlineAlert>)

      expect(screen.getByRole('link', { name: 'Open' })).toBeTruthy()
    })

    it('runs its onPress', async () => {
      const onPress = jest.fn()
      await render(alertWith({ label: 'Try again', onPress }))
      await fireEvent.press(screen.getByRole('button', { name: 'Try again' }))

      expect(onPress).toHaveBeenCalledTimes(1)
    })

    // The button's slop reaches 8dp above and below it, to Kanso's 48dp
    // target; its wrapper is laid out over that reach, so Android hit-tests
    // it inside the wrapper's bounds, and the alert's 12dp padding holds it.
    it('lays out its 48dp target inside the alert', async () => {
      await render(
        <InlineAlert action={RETRY} testID="alert">
          Supporting line.
        </InlineAlert>,
      )
      const style = styleOf(partOf(2))

      expect(style).toMatchObject({
        alignSelf: 'center',
        marginStart: 'auto',
        marginVertical: -8,
        paddingVertical: 8,
      })
      expect(
        sizing.kansoControlSm + 2 * Number(style.paddingVertical),
      ).toBeGreaterThanOrEqual(48)
      expect(spacing.kansoMd).toBeGreaterThanOrEqual(8)
    })

    it('draws no action without one', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(screen.queryByRole('button')).toBeNull()
      expect(alert().children).toHaveLength(2)
    })

    it('sends the screen reader to the words when its focused action goes', async () => {
      const send = spyOn('sendAccessibilityEvent')
      const { rerender } = await render(
        <InlineAlert action={RETRY} live title="Failed" tone="critical">
          Check the connection and try again.
        </InlineAlert>,
      )
      await fireEvent(
        screen.getByRole('button', { name: 'Try again' }),
        'focus',
      )
      await rerender(
        <InlineAlert live title="Saved" tone="positive">
          Check the connection and try again.
        </InlineAlert>,
      )

      expect(send).toHaveBeenCalledTimes(1)
      expect(send.mock.calls[0][1]).toBe('focus')
      expect(send.mock.calls[0][0]).not.toBeNull()
    })

    it('leaves focus alone when the action goes without it', async () => {
      const send = spyOn('sendAccessibilityEvent')
      const { rerender } = await render(
        <InlineAlert action={RETRY} title="Failed" tone="critical">
          Supporting line.
        </InlineAlert>,
      )
      const button = screen.getByRole('button', { name: 'Try again' })
      await fireEvent(button, 'focus')
      await fireEvent(button, 'blur')
      await rerender(
        <InlineAlert title="Saved" tone="positive">
          Supporting line.
        </InlineAlert>,
      )

      expect(send).not.toHaveBeenCalled()
    })
  })

  describe('forced colours', () => {
    it('keeps no border on iOS or Android', async () => {
      await render(<InlineAlert testID="alert">Supporting line.</InlineAlert>)

      expect(styleOf(alert()).borderWidth).toBeUndefined()
    })
  })

  it('keeps a text of its own inside its words', async () => {
    await render(
      <InlineAlert testID="alert" title="Late">
        <NativeText>First item</NativeText> is past its due time.
      </InlineAlert>,
    )

    const inner = screen.getByText('First item')

    expect(
      screen
        .getByText(/is past its due time/u)
        .queryAll((node) => node === inner),
    ).toHaveLength(1)
  })
})
