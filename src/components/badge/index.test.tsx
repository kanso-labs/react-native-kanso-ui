import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import { describe, expect, it } from '@jest/globals'
import { render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { StyleSheet, View } from 'react-native'

import { Badge } from '.'
import { BadgeInFlowContext } from '../../badge'
import { I18nProvider } from '../../i18n/provider'
import { scopeFor } from '../../theme/scope'

const { theme } = scopeFor('light', {})
const { colors, radii } = theme

const CALL_SITE = { marginTop: 4 }

const ICON = <View testID="icon" />

function anchor() {
  return screen.getByTestId('badge')
}

function child(node: TestNode | undefined): TestInstance {
  if (node === undefined || typeof node === 'string') {
    throw new TypeError('expected a view')
  }
  return node
}

// The count's Text, after the space that sets it apart.
function countOf(of: TestInstance) {
  return child(of.children[1])
}

// The mark, which comes after what the badge is drawn on, or alone. The
// large badge over a corner is held in a pin.
function mark() {
  const last = child(anchor().children.at(-1))
  return last.props['aria-hidden'] === true ? last : child(last.children[0])
}

// What holds the large badge over a corner.
function pin() {
  return child(anchor().children.at(-1))
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

function textStyleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

describe('badge', () => {
  describe('structure', () => {
    it('wraps what it is drawn on, then draws its mark', async () => {
      await render(<Badge testID="badge">{ICON}</Badge>)

      expect(anchor().children).toHaveLength(2)
      expect(child(anchor().children[0]).props.testID).toBe('icon')
    })

    it('lands `style`, `ref` and `testID` on the view it wraps with', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <Badge ref={ref} style={CALL_SITE} testID="badge">
          {ICON}
        </Badge>,
      )

      expect(styleOf(anchor())).toMatchObject({
        alignItems: 'flex-start',
        flexDirection: 'row',
        marginTop: 4,
      })
      expect(ref.current).not.toBeNull()
    })

    it('stands in the line as the mark alone when it wraps nothing', async () => {
      await render(<Badge testID="badge" />)

      expect(anchor().children).toHaveLength(1)
      expect(styleOf(mark())).toMatchObject({
        height: 6,
        position: 'relative',
        width: 6,
      })
      expect(styleOf(mark())).not.toHaveProperty('end')
    })

    it('stands a count in the line too, overlapping nothing', async () => {
      await render(<Badge count={3} testID="badge" />)

      const style = styleOf(mark())
      expect(style).toMatchObject({ minHeight: 20, position: 'relative' })
      expect(style).not.toHaveProperty('marginStart')
      expect(style).not.toHaveProperty('top')
    })
  })

  describe('the small badge', () => {
    it('is a 6dp dot in ink, ringed in the paper', async () => {
      await render(<Badge testID="badge">{ICON}</Badge>)

      expect(styleOf(mark())).toMatchObject({
        backgroundColor: colors.ink,
        borderRadius: radii.kansoPill,
        boxShadow: `0 0 0 2px ${colors.paper}`,
        height: 6,
        width: 6,
      })
      expect(mark().children).toHaveLength(0)
    })

    it("fills the icon's top trailing corner, by its logical end", async () => {
      await render(<Badge testID="badge">{ICON}</Badge>)

      const style = styleOf(mark())
      expect(style).toMatchObject({ end: 0, position: 'absolute', top: 0 })
      expect(style).not.toHaveProperty('right')
      expect(style).not.toHaveProperty('left')
    })
  })

  describe('the large badge', () => {
    it("holds the count at 11/16 and weight 700 in Kanso's ink pill, 20dp tall", async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      expect(styleOf(mark())).toMatchObject({
        backgroundColor: colors.ink,
        borderRadius: radii.kansoPill,
        minHeight: 20,
        minWidth: 20,
        paddingHorizontal: 6,
      })
      const count = countOf(mark())
      expect(count.children).toEqual(['3'])
      expect(textStyleOf(count)).toMatchObject({
        color: colors.onInk,
        fontSize: 11,
        fontVariant: ['tabular-nums'],
        fontWeight: '700',
        lineHeight: 16,
      })
    })

    it('stands on a pin 18dp down what it is on, its leading edge 12dp inside its end', async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      // A 20dp badge standing there tops out 2dp above the icon, as the page
      // draws it, and a taller one, as a large OS text size makes it, rises
      // above the icon rather than growing down over it.
      expect(styleOf(pin())).toMatchObject({
        end: 12,
        height: 0,
        position: 'absolute',
        top: 18,
        width: 0,
      })
      const style = styleOf(mark())
      expect(style).toMatchObject({ bottom: 0, position: 'absolute', start: 0 })
      expect(style).not.toHaveProperty('top')
      expect(style).not.toHaveProperty('left')
    })

    it('hangs a long count out of its pin, so the pin of no width cannot wrap it', async () => {
      await render(
        <Badge count={1200} testID="badge">
          {ICON}
        </Badge>,
      )

      expect(countOf(mark()).children).toEqual(['999+'])
      // In the pin's flow, Yoga hands the badge the pin's width, none, and
      // the count wraps one character to a line on a device.
      expect(styleOf(mark()).position).toBe('absolute')
      expect(styleOf(mark())).not.toHaveProperty('width')
      expect(styleOf(mark())).not.toHaveProperty('maxWidth')
    })

    it('places nothing by a percentage, which Yoga reads against the row around it', async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      for (const style of [styleOf(pin()), styleOf(mark())]) {
        for (const value of Object.values(style)) {
          expect(String(value)).not.toMatch(/%$/u)
        }
      }
    })

    it('grows toward the end as the count lengthens, at least 20dp wide', async () => {
      await render(
        <Badge count={120} testID="badge">
          {ICON}
        </Badge>,
      )

      const style = styleOf(mark())
      expect(style).toMatchObject({ minWidth: 20 })
      expect(style).not.toHaveProperty('width')
      expect(style).not.toHaveProperty('end')
    })

    it('caps a count above max with a plus', async () => {
      await render(
        <Badge count={1000} testID="badge">
          {ICON}
        </Badge>,
      )
      expect(countOf(mark()).children).toEqual(['999+'])

      await render(
        <Badge count={12} max={9} testID="badge">
          {ICON}
        </Badge>,
      )
      expect(countOf(mark()).children).toEqual(['9+'])
    })

    it('draws a count of max, and of 0, as itself', async () => {
      await render(
        <Badge count={999} testID="badge">
          {ICON}
        </Badge>,
      )
      expect(countOf(mark()).children).toEqual(['999'])

      await render(
        <Badge count={0} testID="badge">
          {ICON}
        </Badge>,
      )
      expect(countOf(mark()).children).toEqual(['0'])
    })

    it("writes the count in the provider's locale", async () => {
      await render(
        <I18nProvider locale="ar-EG">
          <Badge count={12} testID="badge">
            {ICON}
          </Badge>
        </I18nProvider>,
      )

      expect(countOf(mark()).children).toEqual([
        new Intl.NumberFormat('ar-EG').format(12),
      ])
    })

    it('joins the flow after the icon where what draws it asks', async () => {
      await render(
        <BadgeInFlowContext value>
          <Badge count={3} testID="badge">
            {ICON}
          </Badge>
        </BadgeInFlowContext>,
      )

      expect(styleOf(mark())).toMatchObject({
        marginStart: -12,
        position: 'relative',
        top: -2,
      })
    })

    it('keeps the small dot on the corner where the flow is asked for', async () => {
      await render(
        <BadgeInFlowContext value>
          <Badge testID="badge">{ICON}</Badge>
        </BadgeInFlowContext>,
      )

      expect(styleOf(mark())).toMatchObject({ end: 0, position: 'absolute' })
    })
  })

  describe('for a screen reader', () => {
    it('hides the mark, leaving the name to the control it sits on', async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      expect(mark().props['aria-hidden']).toBe(true)
      expect(screen.queryByText('3')).toBeNull()
    })

    it('sets the count apart from the text before it with a space out of the flow', async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      const space = child(mark().children[0])
      expect(space.children).toEqual([' '])
      expect(textStyleOf(space)).toMatchObject({ position: 'absolute' })
    })

    it('takes no touches, so a press lands on what it is drawn on', async () => {
      await render(
        <Badge count={3} testID="badge">
          {ICON}
        </Badge>,
      )

      expect(styleOf(mark())).toMatchObject({ pointerEvents: 'none' })
    })
  })
})
