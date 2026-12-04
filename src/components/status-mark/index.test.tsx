import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { Text as NativeText, StyleSheet, View } from 'react-native'

import type { StatusMarkShape, StatusMarkSize, StatusMarkState } from '.'

import { StatusMark } from '.'
import { scopeFor } from '../../theme/scope'
import { nativeWeight } from '../../typography/roles'

const { theme } = scopeFor('light', {})
const { colors, spacing, typography } = theme

const OFFSET = { marginTop: 4 }

function mark(): TestInstance {
  const first = status().children.at(0)
  if (first === undefined || typeof first === 'string') {
    throw new TypeError('expected a view')
  }
  return first
}

function status() {
  return screen.getByTestId('status')
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

describe('StatusMark', () => {
  describe('structure', () => {
    it('draws the mark before its label', async () => {
      await render(<StatusMark testID="status">First item · done</StatusMark>)

      expect(status().children).toHaveLength(2)
      expect(status().children.at(1)).toBe(
        screen.getByText('First item · done'),
      )
      expect(mark().children).toHaveLength(0)
    })

    // The label carries the meaning: a screen reader reads the words, never
    // a shape.
    it('hides the mark from assistive technology', async () => {
      await render(<StatusMark testID="status">First item · done</StatusMark>)

      expect(mark().props['aria-hidden']).toBe(true)
    })

    it('draws the mark alone without a label', async () => {
      await render(<StatusMark testID="status" />)

      expect(status().children).toHaveLength(1)
    })

    // A label written as a condition, such as `{shown && label}`, renders
    // nothing when it is off, and the mark stands alone rather than beside an
    // empty label and the row's gap.
    it.each([
      ['false', false],
      ['an empty string', ''],
      ['null', null],
    ])('draws the mark alone for %s', async (_, children) => {
      await render(<StatusMark testID="status">{children}</StatusMark>)

      expect(status().children).toHaveLength(1)
      expect(mark().props['aria-hidden']).toBe(true)
    })

    // The label is one text beside the mark, so an element inside it stays
    // in the run of text with its spaces rather than taking the row's gap
    // either side of it, and iOS reads it as one element.
    it('keeps an element inside the label in its run of text', async () => {
      await render(
        <StatusMark testID="status">
          First item · <NativeText>01</NativeText>
        </StatusMark>,
      )

      expect(status().children).toHaveLength(2)
      expect(screen.getByText('First item · 01')).toBe(status().children.at(1))
    })

    it('puts the style, ref and testID on the row', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <StatusMark ref={ref} style={OFFSET} testID="status">
          First item
        </StatusMark>,
      )

      expect(styleOf(status()).marginTop).toBe(4)
      expect(typeof ref.current?.measure).toBe('function')
    })
  })

  // Kanso's `k-status`: ink-muted in t-label's size at weight 400, 8dp after
  // the mark, which is centred on the label.
  describe('the label', () => {
    it("is set in Kanso's status line", async () => {
      await render(<StatusMark testID="status">First item · done</StatusMark>)

      expect(styleOf(screen.getByText('First item · done'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        fontWeight: nativeWeight(typography.weightRegular),
        lineHeight: typography.tLabelLineHeight,
      })
      expect(styleOf(status())).toMatchObject({
        alignItems: 'center',
        flexDirection: 'row',
        gap: spacing.kansoSm,
      })
    })
  })

  describe('shapes', () => {
    it.each([
      ['circle', 'md', 10, 10, 5],
      ['pill', 'md', 14, 8, 4],
      ['diamond', 'md', 8, 8, 1.5],
      ['square', 'md', 9, 9, 2.5],
      ['circle', 'lg', 16, 16, 8],
      ['pill', 'lg', 22, 12, 6],
      ['diamond', 'lg', 12, 12, 2],
      ['square', 'lg', 14, 14, 3.5],
    ] satisfies [StatusMarkShape, StatusMarkSize, number, number, number][])(
      'draws a %s at %s %d by %d with %ddp corners',
      async (shape, size, width, height, corner) => {
        await render(
          <StatusMark shape={shape} size={size} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark())).toMatchObject({
          borderRadius: corner,
          height,
          width,
        })
      },
    )

    it('is a circle by default', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark())).toMatchObject({
        borderRadius: 5,
        height: 10,
        width: 10,
      })
    })

    it.each([
      ['md', 1],
      ['lg', 2],
    ] satisfies [StatusMarkSize, number][])(
      'turns the diamond and gives its corners room at %s',
      async (size, room) => {
        await render(
          <StatusMark shape="diamond" size={size} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark())).toMatchObject({
          marginHorizontal: room,
          transform: [{ rotate: '45deg' }],
        })
      },
    )
  })

  describe('states', () => {
    it.each([
      ['done', colors.ink],
      ['late', colors.caution],
      ['now', colors.accent],
    ] satisfies [StatusMarkState, string][])(
      'fills %s',
      async (state, color) => {
        await render(
          <StatusMark state={state} testID="status">
            First item
          </StatusMark>,
        )

        expect(styleOf(mark()).backgroundColor).toBe(color)
      },
    )

    it('is done by default', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark()).backgroundColor).toBe(colors.ink)
    })

    it('outlines next in the colour done fills with, and leaves it empty', async () => {
      await render(
        <StatusMark state="next" testID="status">
          First item
        </StatusMark>,
      )

      expect(styleOf(mark())).toMatchObject({
        borderColor: colors.ink,
        borderWidth: 1.5,
      })
      expect(styleOf(mark()).backgroundColor).toBeUndefined()
    })
  })

  describe('forced colours', () => {
    it('keeps the fill on iOS and Android', async () => {
      await render(<StatusMark testID="status">First item</StatusMark>)

      expect(styleOf(mark()).borderWidth).toBeUndefined()
    })
  })
})
