import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle } from 'react-native'
import type { TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef, Profiler } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Radio, RadioGroup } from '.'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next radio button the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, motion, radii, spacing, stateLayerOpacity, typography } = theme

const DISABLED = withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)

// The state layer's colour over each kind of button, hovered and pressed,
// from the page: the two swap once pressed.
const LAYERS = [
  { name: 'an unselected button', value: 'second' },
  { name: 'a selected button', value: 'first' },
] as const

// A theme over one colour, and a style from outside.
const INK = { '--kui-color-ink': '#0b57d0' }
const OFFSET = { marginTop: 4 }

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// How often each button's Profiler saw it drawn, by its value.
const renders = new Map<string, number>()

function button(name: string) {
  return screen.getByRole('radio', { name })
}

function child(element: null | TestNode | undefined) {
  if (
    element === null ||
    element === undefined ||
    typeof element === 'string'
  ) {
    throw new TypeError('expected a view')
  }
  return element
}

function countRender(id: string) {
  renders.set(id, (renders.get(id) ?? 0) + 1)
}

// The dot's colour.
function dotOf(name: string) {
  const dot = parts(name).dot
  return dot === undefined ? undefined : same(styleOf(dot).backgroundColor)
}

// How far the dot has scaled in, once its ease has run: 0 while the button
// is not chosen and 1 once it is.
async function dotScaleOf(name: string) {
  await advance(motion.durationShort2)
  const dot = parts(name).dot
  const { transform }: { transform?: unknown } =
    dot === undefined ? {} : getAnimatedStyle(dot)
  const first: unknown = Array.isArray(transform) ? transform.at(0) : undefined
  return typeof first === 'object' && first !== null && 'scale' in first
    ? first.scale
    : undefined
}

// The group, which is the element rendered. A container is never an
// accessibility element of its own, since iOS would then read it as one and
// hide its buttons, so it is not one Testing Library finds by role.
function group() {
  const root = screen.root
  if (root?.props.role !== 'radiogroup') {
    throw new TypeError('expected the group')
  }
  return root
}

// A key pressed on a button under web, as React Native Web hands it on.
function keyDown(name: string, key: string, repeat = false) {
  const preventDefault = jest.fn()
  return {
    fired: fireEvent(button(name), 'keyDown', {
      nativeEvent: { key, repeat },
      preventDefault,
    }),
    preventDefault,
  }
}

function Options() {
  return (
    <>
      <Radio value="first">First item</Radio>
      <Radio value="second">Second item</Radio>
      <Radio value="third">Third item</Radio>
    </>
  )
}

// The 40dp disc, the press feedback's layer inside it, the ring over that,
// and the dot inside the ring, scaled away while the button is not chosen.
function parts(name: string) {
  const disc = child(button(name).children.at(0))
  const surface = child(disc.children.at(0))
  const ring = child(disc.children.at(1))
  const dot = ring.children.at(0)
  return {
    disc,
    dot: dot === undefined ? undefined : child(dot),
    layer: child(surface.children.at(0)),
    ring,
    surface,
  }
}

// A key whose default a handler can prevent, as React's own event records.
function preventableKey(key: string) {
  const event = {
    defaultPrevented: false,
    nativeEvent: { key, repeat: false },
    preventDefault: () => {
      event.defaultPrevented = true
    },
  }
  return event
}

// A call site's handler that keeps Space from choosing.
function preventSpace(event: {
  nativeEvent: { key: string }
  preventDefault: () => void
}) {
  if (event.nativeEvent.key === ' ') {
    event.preventDefault()
  }
}

// The ring's colour once its ease has run.
async function ringOf(name: string) {
  await advance(motion.durationShort2)
  return same(getAnimatedStyle(parts(name).ring).borderColor)
}

// One spelling of a colour, since Reanimated writes the colours it eases
// through as `rgba()` whatever they were given as.
function same(color: unknown) {
  if (typeof color !== 'string') {
    throw new TypeError('expected a colour')
  }
  return withOpacity(color, 1)
}

function styleOf(element: {
  props: { style?: StyleProp<TextStyle> }
}): TextStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('RadioGroup', () => {
  describe('semantics', () => {
    it('is announced as a radio group named by its label', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      const label = screen.getByText('Label')
      expect(group().props.role).toBe('radiogroup')
      expect(typeof label.props.id).toBe('string')
      expect(group().props['aria-labelledby']).toBe(label.props.id)
    })

    it('announces each button as a radio named by its label', async () => {
      await render(
        <RadioGroup defaultValue="second" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(screen.getAllByRole('radio')).toHaveLength(3)
      expect(button('First item')).not.toBeChecked()
      expect(button('Second item')).toBeChecked()
      expect(button('Third item')).not.toBeChecked()
    })

    it('names a button by aria-label without a label of its own', async () => {
      await render(
        <RadioGroup label="Label">
          <Radio aria-label="First item" value="first" />
        </RadioGroup>,
      )

      expect(button('First item')).toBeTruthy()
      // The disc alone, with no empty text beside it to take a gap.
      expect(button('First item').children).toHaveLength(1)
    })

    it('reads a button’s description as its hint, and hides the line itself', async () => {
      await render(
        <RadioGroup label="Label">
          <Radio description="Supporting line" value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      expect(button('First item').props.accessibilityHint).toBe(
        'Supporting line',
      )
      expect(screen.queryByText('Supporting line')).toBeNull()
    })

    it('leaves the group’s own line where a screen reader reaches it on iOS and Android', async () => {
      await render(
        <RadioGroup description="Supporting line" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(screen.getByText('Supporting line')).toBeTruthy()
      expect(group().props).not.toHaveProperty('aria-describedby')
      expect(group().props).not.toHaveProperty('accessibilityHint')
    })

    it('points the group at its line on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(
        <RadioGroup description="Supporting line" label="Label">
          <Options />
        </RadioGroup>,
      )

      const line = screen.getByText('Supporting line')
      expect(typeof line.props.id).toBe('string')
      expect(group().props['aria-describedby']).toBe(line.props.id)
    })

    it('names no line on the web when there is none', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(group().props).not.toHaveProperty('aria-describedby')
    })

    it('points a button at its own line on the web', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(
        <RadioGroup label="Label">
          <Radio description="Supporting line" value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      expect(button('First item').props['aria-describedby']).toBe(
        screen.getByText('Supporting line').props.id,
      )
    })

    it('replaces the description with the error rather than stacking them', async () => {
      await render(
        <RadioGroup
          description="Supporting line"
          error="Choose one."
          label="Label"
        >
          <Options />
        </RadioGroup>,
      )

      expect(screen.getByText('Choose one.')).toBeTruthy()
      expect(screen.queryByText('Supporting line')).toBeNull()
    })

    it('throws outside a group, which is what holds the selection', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      await expect(
        render(<Radio value="first">First item</Radio>),
      ).rejects.toThrow('A Radio is drawn inside a RadioGroup')
    })
  })

  describe('selection', () => {
    it('checks the pressed button and unchecks the others, and reports its value', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup defaultValue="first" label="Label" onChange={onChange}>
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(button('Third item'))

      expect(button('First item')).not.toBeChecked()
      expect(button('Third item')).toBeChecked()
      expect(onChange).toHaveBeenCalledWith('third')
    })

    it('takes a press on a button’s label as one on the button', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup label="Label" onChange={onChange}>
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(screen.getByText('Second item'))

      expect(button('Second item')).toBeChecked()
      expect(onChange).toHaveBeenCalledWith('second')
    })

    it('starts with nothing selected when told nothing', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(screen.queryAllByRole('radio', { checked: true })).toHaveLength(0)
    })

    it('reports without moving when controlled', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup label="Label" onChange={onChange} value="first">
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(button('Second item'))

      expect(onChange).toHaveBeenCalledWith('second')
      expect(button('First item')).toBeChecked()
      expect(button('Second item')).not.toBeChecked()
    })

    it('takes no press on a disabled button, and announces it disabled', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup defaultValue="first" label="Label" onChange={onChange}>
          <Radio value="first">First item</Radio>
          <Radio isDisabled value="second">
            Second item
          </Radio>
        </RadioGroup>,
      )

      await fireEvent.press(button('Second item'))

      expect(button('First item')).toBeEnabled()
      expect(button('Second item')).toBeDisabled()
      expect(button('First item')).toBeChecked()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('disables every button from the group', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup isDisabled label="Label" onChange={onChange}>
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(button('Second item'))

      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).toBeDisabled()
      }
      expect(onChange).not.toHaveBeenCalled()
    })

    it('takes no press while read-only, without being announced disabled', async () => {
      const onChange = jest.fn()
      await render(
        <RadioGroup
          defaultValue="first"
          isReadOnly
          label="Label"
          onChange={onChange}
        >
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(button('Second item'))

      expect(button('Second item')).toBeEnabled()
      expect(button('First item')).toBeChecked()
      expect(onChange).not.toHaveBeenCalled()
    })
  })

  describe('the keyboard, the handlers and what a choice draws', () => {
    it('checks a button with Space on the web, and keeps the page from scrolling', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(
        <RadioGroup defaultValue="first" label="Label" onChange={onChange}>
          <Options />
        </RadioGroup>,
      )

      const space = keyDown('Second item', ' ')
      await space.fired

      expect(space.preventDefault).toHaveBeenCalled()
      expect(onChange).toHaveBeenCalledWith('second')
      expect(button('Second item')).toBeChecked()
    })

    it('leaves other keys to the page, and checks nothing with a held Space or in a read-only group', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(
        <RadioGroup isReadOnly label="Label" onChange={onChange}>
          <Options />
        </RadioGroup>,
      )

      const tab = keyDown('Second item', 'Tab')
      await tab.fired
      await keyDown('Second item', ' ').fired
      await keyDown('Third item', ' ', true).fired

      expect(tab.preventDefault).not.toHaveBeenCalled()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('hands a key on a button to the call site’s own onKeyDown first on the web, Space included', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      const onKeyDown =
        jest.fn<(event: { nativeEvent: { key: string } }) => void>()
      await render(
        <RadioGroup label="Label" onChange={onChange}>
          <Radio onKeyDown={onKeyDown} value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      await keyDown('First item', 'Tab').fired
      await keyDown('First item', ' ').fired

      expect(
        onKeyDown.mock.calls.map(([event]) => event.nativeEvent.key),
      ).toEqual(['Tab', ' '])
      expect(onChange).toHaveBeenCalledWith('first')
    })

    it('checks nothing with Space when the call site’s onKeyDown prevents its default', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(
        <RadioGroup label="Label" onChange={onChange}>
          <Radio onKeyDown={preventSpace} value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'keyDown', preventableKey(' '))

      expect(onChange).not.toHaveBeenCalled()
      expect(button('First item')).not.toBeChecked()
    })

    it('hands a button’s focus and blur on to the call site', async () => {
      const onBlur = jest.fn()
      const onFocus = jest.fn()
      await render(
        <RadioGroup label="Label">
          <Radio onBlur={onBlur} onFocus={onFocus} value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'focus', {})
      await fireEvent(button('First item'), 'blur', {})

      expect(onFocus).toHaveBeenCalledTimes(1)
      expect(onBlur).toHaveBeenCalledTimes(1)
    })

    it('draws again only the button left and the button chosen', async () => {
      renders.clear()
      const values = ['a', 'b', 'c', 'd', 'e', 'f']
      await render(
        <RadioGroup defaultValue="a" label="Label">
          {values.map((value) => (
            <Profiler id={value} key={value} onRender={countRender}>
              <Radio value={value}>{value}</Radio>
            </Profiler>
          ))}
        </RadioGroup>,
      )
      expect(renders.size).toBe(values.length)
      renders.clear()

      await fireEvent.press(button('b'))

      expect(button('b')).toBeChecked()
      expect([...renders.keys()].sort()).toEqual(['a', 'b'])
    })

    it('follows a value the call site changes, and a group ruled out later', async () => {
      const view = await render(
        <RadioGroup label="Label" value="first">
          <Options />
        </RadioGroup>,
      )

      await view.rerender(
        <RadioGroup label="Label" value="third">
          <Options />
        </RadioGroup>,
      )
      expect(button('Third item')).toBeChecked()
      expect(button('First item')).not.toBeChecked()

      await view.rerender(
        <RadioGroup isDisabled label="Label" value="third">
          <Options />
        </RadioGroup>,
      )
      expect(button('First item')).toBeDisabled()
    })
  })

  describe('appearance', () => {
    it("draws an unselected ring in outline on Kanso's surface, with its dot scaled away", async () => {
      await render(
        <RadioGroup defaultValue="first" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(await ringOf('Second item')).toBe(same(colors.outline))
      expect(styleOf(parts('Second item').ring).backgroundColor).toBe(
        colors.kansoSurface,
      )
      expect(await dotScaleOf('Second item')).toBe(0)
    })

    it('draws a selected ring and its dot in ink', async () => {
      await render(
        <RadioGroup defaultValue="first" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(await ringOf('First item')).toBe(same(colors.ink))
      expect(dotOf('First item')).toBe(same(colors.ink))
      expect(await dotScaleOf('First item')).toBe(1)
    })

    it('eases the ring and scales the dot in over the short duration', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )
      await advance(motion.durationShort2)

      await fireEvent.press(button('First item'))
      await advance(motion.durationShort2 / 2)

      const halfway = same(
        getAnimatedStyle(parts('First item').ring).borderColor,
      )
      expect(halfway).not.toBe(same(colors.ink))
      expect(halfway).not.toBe(same(colors.outline))

      expect(await dotScaleOf('First item')).toBe(1)
      expect(same(getAnimatedStyle(parts('First item').ring).borderColor)).toBe(
        same(colors.ink),
      )
    })

    it('moves at once for a reader who asks for reduced motion', async () => {
      mockReducedMotion = true
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      await fireEvent.press(button('First item'))
      await advance(0)

      expect(same(getAnimatedStyle(parts('First item').ring).borderColor)).toBe(
        same(colors.ink),
      )
    })

    // Kanso's ring keeps its outline under every state: the state layer
    // round it is what shows the state.
    it('keeps an unselected ring outline while hovered, pressed or focused', async () => {
      await render(
        <RadioGroup defaultValue="first" label="Label">
          <Options />
        </RadioGroup>,
      )
      const second = button('Second item')

      await fireEvent(second, 'hoverIn', {})
      expect(await ringOf('Second item')).toBe(same(colors.outline))

      await fireEvent(second, 'pressIn', { nativeEvent: {} })
      expect(await ringOf('Second item')).toBe(same(colors.outline))
      await fireEvent(second, 'pressOut', {})

      await fireEvent(second, 'focus', {})
      expect(await ringOf('Second item')).toBe(same(colors.outline))
    })

    it('keeps a selected ring ink under a pointer', async () => {
      await render(
        <RadioGroup defaultValue="first" label="Label">
          <Options />
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'hoverIn', {})

      expect(await ringOf('First item')).toBe(same(colors.ink))
    })

    it('keeps the ring at rest under a pointer while read-only', async () => {
      await render(
        <RadioGroup isReadOnly label="Label">
          <Options />
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'hoverIn', {})

      expect(await ringOf('First item')).toBe(same(colors.outline))
    })

    it('dims the ring, the dot and the label of a disabled button', async () => {
      await render(
        <RadioGroup defaultValue="second" label="Label">
          <Radio isDisabled value="first">
            First item
          </Radio>
          <Radio isDisabled value="second">
            Second item
          </Radio>
        </RadioGroup>,
      )

      expect(await ringOf('First item')).toBe(same(DISABLED))
      expect(styleOf(screen.getByText('First item')).color).toBe(DISABLED)
      expect(await ringOf('Second item')).toBe(same(DISABLED))
      expect(dotOf('Second item')).toBe(same(DISABLED))
    })

    it('keeps its buttons’ colours while the group has an error', async () => {
      await render(
        <RadioGroup defaultValue="first" error="Choose one." label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(await ringOf('First item')).toBe(same(colors.ink))
      expect(await ringOf('Second item')).toBe(same(colors.outline))
    })

    it("sets the group’s label as Kanso's legend, t-label in ink muted", async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(screen.getByText('Label'))).toMatchObject({
        color: colors.inkMuted,
        fontSize: typography.tLabelSize,
        lineHeight: typography.tLabelLineHeight,
      })
    })

    it('turns the label and the line error while the group has an error', async () => {
      await render(
        <RadioGroup error="Choose one." label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(screen.getByText('Label')).color).toBe(colors.error)
      expect(styleOf(screen.getByText('Choose one.'))).toMatchObject({
        color: colors.error,
        fontSize: typography.bodySmallSize,
        lineHeight: typography.bodySmallLineHeight,
      })
    })

    it('sets the line in body small, on surface variant', async () => {
      await render(
        <RadioGroup description="Supporting line" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(screen.getByText('Supporting line')).color).toBe(
        colors.onSurfaceVariant,
      )
    })

    it('dims the group’s label while the group is disabled, and an error over it wins', async () => {
      await render(
        <RadioGroup isDisabled label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(screen.getByText('Label')).color).toBe(DISABLED)
      expect(await ringOf('First item')).toBe(same(DISABLED))

      await screen.rerender(
        <RadioGroup error="Choose one." isDisabled label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(screen.getByText('Label')).color).toBe(colors.error)
    })

    it('reads its colours from the theme around it', async () => {
      await render(
        <ThemeScope theme={INK}>
          <RadioGroup defaultValue="first" label="Label">
            <Options />
          </RadioGroup>
        </ThemeScope>,
      )

      expect(await ringOf('First item')).toBe(same('#0b57d0'))
    })
  })

  describe('the state layer', () => {
    it.each(LAYERS)(
      "is drawn over $name in ink, at Kanso's opacities",
      async ({ value }) => {
        await render(
          <RadioGroup defaultValue="first" label="Label">
            <Radio value={value}>Option</Radio>
          </RadioGroup>,
        )

        await fireEvent(button('Option'), 'hoverIn', {})
        expect(styleOf(parts('Option').layer)).toMatchObject({
          backgroundColor: colors.ink,
          opacity: stateLayerOpacity.kansoHover,
        })

        await fireEvent(button('Option'), 'pressIn', { nativeEvent: {} })
        expect(styleOf(parts('Option').layer)).toMatchObject({
          backgroundColor: colors.ink,
          opacity: stateLayerOpacity.kansoPressed,
        })
      },
    )

    it.each([
      { name: 'disabled', props: { isDisabled: true } },
      { name: 'read-only', props: { isReadOnly: true } },
    ])('is not drawn while the group is $name', async ({ props }) => {
      await render(
        <RadioGroup label="Label" {...props}>
          <Options />
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'hoverIn', {})

      expect(styleOf(parts('First item').layer).opacity).toBe(0)
    })

    it('fills the disc, clipped to its circle', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(parts('First item').surface)).toMatchObject({
        borderRadius: radii.circle,
        overflow: 'hidden',
      })
    })

    it('ripples from the middle of the disc wherever the row is pressed', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      await fireEvent(button('Second item'), 'pressIn', {
        nativeEvent: { pageX: 300, pageY: 30 },
      })
      await advance(0)

      const ripple = child(parts('Second item').surface.children.at(1))
      // A disc a fifth of the layer's side, centred in the layer: laid out at
      // the size it grows to and scaled down to that.
      const size = 40 * 0.2
      const side = Math.hypot(40, 40) + spacing.sm
      expect(styleOf(ripple).backgroundColor).toBe(colors.ink)
      expect(getAnimatedStyle(ripple)).toMatchObject({
        height: side,
        transform: [
          { translateX: 20 - side / 2 },
          { translateY: 20 - side / 2 },
          { scale: size / side },
        ],
        width: side,
      })
    })

    it('rings the disc for focus from a key', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      await fireEvent(button('First item'), 'focus', {})

      expect(styleOf(parts('First item').disc)).toMatchObject({
        borderRadius: radii.circle,
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })
    })
  })

  describe('measurements', () => {
    it('draws a 20 ring with a 2 rule and a 10 dot inside a 40 disc', async () => {
      await render(
        <RadioGroup defaultValue="first" label="Label">
          <Options />
        </RadioGroup>,
      )
      const { disc, dot, ring } = parts('First item')

      expect(styleOf(disc)).toMatchObject({ height: 40, width: 40 })
      expect(styleOf(ring)).toMatchObject({
        alignItems: 'center',
        borderRadius: radii.circle,
        borderWidth: 2,
        height: 20,
        justifyContent: 'center',
        width: 20,
      })
      expect(styleOf(child(dot))).toMatchObject({
        borderRadius: radii.circle,
        height: 10,
        width: 10,
      })
    })

    it('takes presses over a 48dp target', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(button('First item').props.hitSlop).toEqual({
        bottom: 4,
        left: 4,
        right: 4,
        top: 4,
      })
    })

    it('stacks the label, the buttons and the line 4dp apart, the line 4dp further', async () => {
      await render(
        <RadioGroup description="Supporting line" label="Label">
          <Options />
        </RadioGroup>,
      )

      expect(styleOf(group())).toMatchObject({
        flexDirection: 'column',
        rowGap: spacing.xs,
      })
      expect(
        styleOf(child(screen.getByText('Supporting line').parent)),
      ).toEqual({ marginTop: spacing.xs })
    })

    it('lays the buttons one under another', async () => {
      await render(
        <RadioGroup label="Label">
          <Options />
        </RadioGroup>,
      )

      const items = child(group().children.at(1))
      // 8dp apart, so each row's 48dp reach meets the next one's rather than
      // taking a press on the bottom of the row above.
      expect(styleOf(items)).toEqual({ flexDirection: 'column', rowGap: 8 })
      expect(styleOf(child(items.children.at(0)))).toEqual({})
    })

    it('leaves 12dp after a description, so it reads with its own button rather than the next', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <RadioGroup label="Label">
          <Radio description="Supporting line" value="first">
            First item
          </Radio>
          <Radio value="second">Second item</Radio>
        </RadioGroup>,
      )

      const items = child(group().children.at(1))
      // The other 8dp is the gap between every two buttons.
      expect(styleOf(child(items.children.at(0)))).toEqual({
        marginBottom: spacing.md - 8,
      })
      expect(styleOf(child(items.children.at(1)))).toEqual({})

      await render(
        <RadioGroup label="Label" orientation="horizontal">
          <Radio description="Supporting line" value="first">
            First item
          </Radio>
        </RadioGroup>,
      )

      expect(
        styleOf(child(child(group().children.at(1)).children.at(0))),
      ).toEqual({ flexShrink: 1 })
    })

    it('lays them along a wrapping line 16dp apart when horizontal, each giving up width', async () => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <RadioGroup label="Label" orientation="horizontal">
          <Options />
        </RadioGroup>,
      )

      const items = child(group().children.at(1))
      expect(styleOf(items)).toEqual({
        columnGap: spacing.lg,
        flexDirection: 'row',
        flexWrap: 'wrap',
        rowGap: 8,
      })
      expect(styleOf(child(items.children.at(0)))).toEqual({ flexShrink: 1 })
    })
  })

  it('passes style, ref and testID through to the group', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <RadioGroup label="Label" ref={ref} style={OFFSET} testID="group">
        <Options />
      </RadioGroup>,
    )

    expect(screen.getByTestId('group')).toBe(group())
    expect(styleOf(group())).toMatchObject(OFFSET)
    expect(ref.current).not.toBeNull()
  })

  it('passes style, ref and testID through to the view holding a button', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <RadioGroup label="Label">
        <Radio ref={ref} style={OFFSET} testID="radio" value="first">
          First item
        </Radio>
      </RadioGroup>,
    )

    const root = screen.getByTestId('radio')
    expect(styleOf(root)).toEqual(OFFSET)
    expect(root.children.at(0)).toBe(button('First item'))
    expect(ref.current).not.toBeNull()
  })
})
