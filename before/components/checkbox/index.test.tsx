import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { checkPath, minusPath } from '@kanso-labs/kanso-ui-core/glyphs'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { createRef } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import { Checkbox } from '.'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next checkbox the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors, motion, radii, spacing, stateLayerOpacity, typography } = theme

const DISABLED = withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent)

// The state layer's colour over each kind of box: ink whether or not it is
// checked, and critical while invalid, the same hovered as pressed.
const LAYERS = [
  { color: colors.ink, name: 'an unselected box', props: {} },
  {
    color: colors.ink,
    name: 'a selected box',
    props: { defaultSelected: true },
  },
  {
    color: colors.critical,
    name: 'an invalid box',
    props: { error: 'Choose one.' },
  },
] as const

// A theme over one colour, and a style from outside.
const INK = { '--kui-color-ink': '#0b57d0' }
const OFFSET = { marginTop: 4 }

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The box's fill and rule once its ease has run.
async function boxColors() {
  await advance(motion.durationShort2)
  return {
    fill: fillOf(),
    rule: same(getAnimatedStyle(parts().box).borderColor),
  }
}

function checkbox() {
  return screen.getByRole('checkbox')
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

// The box's fill as it stands.
function fillOf() {
  return same(getAnimatedStyle(parts().box).backgroundColor)
}

// The glyph's path, or nothing while no glyph is drawn.
function glyphPath(): unknown {
  const { glyph } = parts()
  return glyph === undefined ? undefined : pathsIn(glyph).at(0)
}

// Each glyph the box holds, in the order drawn, with how opaque it is and how
// much of its size it is drawn at.
function marksNow() {
  return child(checkbox().children.at(0))
    .children.slice(2)
    .map((node) => {
      const mark = child(node)
      const { opacity, transform } = getAnimatedStyle(mark)
      const scale = /"scale":([\d.]+)/.exec(JSON.stringify(transform))?.[1]

      return { opacity, path: pathsIn(mark).at(0), scale: Number(scale) }
    })
}

// The 40dp disc, the press feedback's layer inside it, the box over that, and
// the glyph over the box, inside the view that fades it, once one is drawn.
function parts() {
  const disc = child(checkbox().children.at(0))
  const surface = child(disc.children.at(0))
  const mark = disc.children.at(2)
  return {
    box: child(disc.children.at(1)),
    disc,
    glyph: mark === undefined ? undefined : child(child(mark).children.at(0)),
    layer: child(surface.children.at(0)),
    mark: mark === undefined ? undefined : child(mark),
    ripple: surface.children.at(1),
    surface,
  }
}

function pathsIn(node: TestInstance): unknown[] {
  const d: unknown = node.props.d
  return [
    ...(node.type === 'RNSVGPath' ? [d] : []),
    ...node.children.flatMap((part) =>
      typeof part === 'string' ? [] : pathsIn(part),
    ),
  ]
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

// The label's first line laid out at a height, as the platform draws it.
async function laidOutLine(height: number) {
  await fireEvent(screen.getByText('Label'), 'textLayout', {
    nativeEvent: {
      lines: [
        {
          ascender: 0,
          capHeight: 0,
          descender: 0,
          height,
          text: 'Label',
          width: 40,
          x: 0,
          xHeight: 0,
          y: 0,
        },
      ],
    },
  })
}

describe('Checkbox', () => {
  describe('semantics', () => {
    it('is announced as a checkbox named by its label', async () => {
      await render(<Checkbox>Label</Checkbox>)

      expect(screen.getByRole('checkbox', { name: 'Label' })).toBeTruthy()
    })

    it('is named by aria-label without a label of its own', async () => {
      await render(<Checkbox aria-label="Label" />)

      expect(screen.getByRole('checkbox', { name: 'Label' })).toBeTruthy()
      // The disc alone, with no empty text beside it to take a gap.
      expect(checkbox().children).toHaveLength(1)
    })

    it('reports unchecked, checked and mixed', async () => {
      await render(<Checkbox>Label</Checkbox>)
      expect(checkbox()).not.toBeChecked()
      expect(checkbox()).not.toBePartiallyChecked()

      await screen.rerender(<Checkbox isSelected>Label</Checkbox>)
      expect(checkbox()).toBeChecked()

      await screen.rerender(<Checkbox isIndeterminate>Label</Checkbox>)
      expect(checkbox()).toBePartiallyChecked()
    })

    // Android writes the mixed state into the content description, which is
    // read in place of the label's text unless the box has a name of its own.
    it('takes its label as a name of its own while mixed', async () => {
      await render(<Checkbox>Label</Checkbox>)
      expect(checkbox().props.accessibilityLabel).toBeUndefined()

      await screen.rerender(<Checkbox isIndeterminate>Label</Checkbox>)
      expect(checkbox().props.accessibilityLabel).toBe('Label')
      expect(
        screen.getByRole('checkbox', { checked: 'mixed', name: 'Label' }),
      ).toBe(checkbox())

      await screen.rerender(
        <Checkbox aria-label="Own label" isIndeterminate>
          Label
        </Checkbox>,
      )
      expect(checkbox().props.accessibilityLabel).toBe('Own label')
    })

    it('reads its description as its hint, and hides the line itself', async () => {
      await render(<Checkbox description="Supporting line">Label</Checkbox>)

      expect(checkbox().props.accessibilityHint).toBe('Supporting line')
      expect(screen.queryByText('Supporting line')).toBeNull()
      expect(
        screen.getByText('Supporting line', { includeHiddenElements: true }),
      ).toBeTruthy()
    })

    it('replaces the description with the error rather than stacking them', async () => {
      await render(
        <Checkbox description="Supporting line" error="Choose one.">
          Label
        </Checkbox>,
      )

      expect(checkbox().props.accessibilityHint).toBe('Choose one.')
      expect(
        screen.queryByText('Supporting line', { includeHiddenElements: true }),
      ).toBeNull()
      expect(
        screen.getByText('Choose one.', { includeHiddenElements: true }),
      ).toBeTruthy()
    })

    it('points at the line under it on the web, which drops the hint', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(<Checkbox description="Supporting line">Label</Checkbox>)

      const line = screen.getByText('Supporting line')
      expect(typeof line.props.id).toBe('string')
      expect(checkbox().props['aria-describedby']).toBe(line.props.id)
      expect(checkbox().props).not.toHaveProperty('accessibilityHint')
    })

    it('names no line when there is none', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      await render(<Checkbox>Label</Checkbox>)

      expect(checkbox().props).not.toHaveProperty('aria-describedby')
    })

    it('draws no line for an empty error, and still takes the error colours', async () => {
      await render(
        <Checkbox description="Supporting line" error="">
          Label
        </Checkbox>,
      )

      expect(checkbox().props).not.toHaveProperty('accessibilityHint')
      expect(
        screen.queryByText('Supporting line', { includeHiddenElements: true }),
      ).toBeNull()
      expect((await boxColors()).rule).toBe(same(colors.error))
    })
  })

  describe('selection', () => {
    it('keeps its own state, changed by a press on the box or the label', async () => {
      const onChange = jest.fn()
      await render(<Checkbox onChange={onChange}>Label</Checkbox>)

      await fireEvent.press(checkbox())
      expect(checkbox()).toBeChecked()
      expect(onChange).toHaveBeenLastCalledWith(true)

      await fireEvent.press(screen.getByText('Label'))
      expect(checkbox()).not.toBeChecked()
      expect(onChange).toHaveBeenLastCalledWith(false)
    })

    it('starts selected when told to', async () => {
      await render(<Checkbox defaultSelected>Label</Checkbox>)

      expect(checkbox()).toBeChecked()
    })

    it('reports without moving when controlled', async () => {
      const onChange = jest.fn()
      await render(
        <Checkbox isSelected={false} onChange={onChange}>
          Label
        </Checkbox>,
      )

      await fireEvent.press(checkbox())

      expect(onChange).toHaveBeenCalledWith(true)
      expect(checkbox()).not.toBeChecked()
    })

    it('stays mixed while indeterminate, and still reports a press', async () => {
      const onChange = jest.fn()
      await render(
        <Checkbox isIndeterminate onChange={onChange}>
          Label
        </Checkbox>,
      )

      await fireEvent.press(checkbox())

      expect(onChange).toHaveBeenCalledWith(true)
      expect(checkbox()).toBePartiallyChecked()
    })

    it('takes no press while disabled, and is announced disabled', async () => {
      const onChange = jest.fn()
      await render(
        <Checkbox isDisabled onChange={onChange}>
          Label
        </Checkbox>,
      )

      await fireEvent.press(checkbox())

      expect(checkbox()).toBeDisabled()
      expect(checkbox()).not.toBeChecked()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('takes no press while read-only, without being announced disabled', async () => {
      const onChange = jest.fn()
      await render(
        <Checkbox defaultSelected isReadOnly onChange={onChange}>
          Label
        </Checkbox>,
      )

      await fireEvent.press(checkbox())

      expect(checkbox()).toBeEnabled()
      expect(checkbox()).toBeChecked()
      expect(onChange).not.toHaveBeenCalled()
    })
  })

  describe('appearance', () => {
    // The row is what takes focus, and the disc draws the ring, so a
    // browser's own ring round the row would be a second one. A browser's
    // ring is the `auto` style, which ignores the width, so the style is set
    // as well as the width.
    it('keeps a browser’s own ring off the row', async () => {
      await render(<Checkbox>Label</Checkbox>)

      expect(StyleSheet.flatten(checkbox().props.style)).toMatchObject({
        outlineStyle: 'solid',
        outlineWidth: 0,
      })
    })

    it("draws an unselected box as an outline rule on Kanso's surface", async () => {
      await render(<Checkbox>Label</Checkbox>)

      expect(await boxColors()).toEqual({
        fill: same(colors.kansoSurface),
        rule: same(colors.outline),
      })
      expect(marksNow()).toEqual([])
    })

    it('fills a selected box with ink and draws the check in on ink', async () => {
      await render(<Checkbox defaultSelected>Label</Checkbox>)

      expect(await boxColors()).toEqual({
        fill: same(colors.ink),
        rule: same(withOpacity(colors.ink, 0)),
      })
      expect(glyphPath()).toBe(checkPath)
      expect(parts().glyph?.props).toMatchObject({
        color: colors.onInk,
        height: 18,
        width: 18,
      })
    })

    it('fills an indeterminate box the same way, with the dash', async () => {
      await render(<Checkbox isIndeterminate>Label</Checkbox>)

      expect((await boxColors()).fill).toBe(same(colors.ink))
      expect(glyphPath()).toBe(minusPath)
      expect(parts().glyph?.props.color).toBe(colors.onInk)
    })

    it('eases to the filled box over the short duration once pressed', async () => {
      await render(<Checkbox>Label</Checkbox>)
      await advance(motion.durationShort2)

      await fireEvent.press(checkbox())
      await advance(motion.durationShort2 / 2)

      expect(fillOf()).not.toBe(same(colors.ink))
      expect(fillOf()).not.toBe(same(colors.kansoSurface))

      await advance(motion.durationShort2 / 2)

      expect(fillOf()).toBe(same(colors.ink))
    })

    it('moves at once for a reader who asks for reduced motion', async () => {
      mockReducedMotion = true
      await render(<Checkbox>Label</Checkbox>)

      await fireEvent.press(checkbox())
      await advance(0)

      expect(fillOf()).toBe(same(colors.ink))
    })

    // Material Design's expressive form, as web draws it: the mark fades and
    // grows from half its size, with the fill.
    it('fades and grows the tick in over the short duration', async () => {
      await render(<Checkbox>Label</Checkbox>)

      await fireEvent.press(checkbox())
      await advance(0)
      expect(marksNow()).toEqual([{ opacity: 0, path: checkPath, scale: 0.5 }])

      await advance(motion.durationShort2 / 2)
      const [midway] = marksNow()
      expect(midway.opacity).toBeGreaterThan(0)
      expect(midway.opacity).toBeLessThan(1)
      expect(midway.scale).toBeGreaterThan(0.5)
      expect(midway.scale).toBeLessThan(1)

      await advance(motion.durationShort2 / 2)
      expect(marksNow()).toEqual([{ opacity: 1, path: checkPath, scale: 1 }])
    })

    it('fades and shrinks the tick out as it is cleared', async () => {
      await render(<Checkbox defaultSelected>Label</Checkbox>)
      await advance(0)
      expect(marksNow()).toEqual([{ opacity: 1, path: checkPath, scale: 1 }])

      await fireEvent.press(checkbox())
      await advance(motion.durationShort2 / 2)
      const [midway] = marksNow()
      expect(midway.opacity).toBeGreaterThan(0)
      expect(midway.opacity).toBeLessThan(1)

      await advance(motion.durationShort2)
      expect(marksNow()).toEqual([{ opacity: 0, path: checkPath, scale: 0.5 }])
    })

    it('crosses from the dash to the tick', async () => {
      await render(<Checkbox isIndeterminate>Label</Checkbox>)

      await screen.rerender(<Checkbox isSelected>Label</Checkbox>)
      await advance(motion.durationShort2 / 2)

      const [tick, dash] = marksNow()
      expect(tick.path).toBe(checkPath)
      expect(dash.path).toBe(minusPath)
      expect(tick.opacity).toBeGreaterThan(0)
      expect(tick.opacity).toBeLessThan(1)
      expect(dash.opacity).toBeGreaterThan(0)
      expect(dash.opacity).toBeLessThan(1)

      await advance(motion.durationShort2)
      expect(marksNow().map(({ opacity }) => opacity)).toEqual([1, 0])
    })

    it('draws the dash alone in a box both selected and indeterminate', async () => {
      await render(
        <Checkbox isIndeterminate isSelected>
          Label
        </Checkbox>,
      )
      await advance(0)

      expect(marksNow()).toEqual([{ opacity: 1, path: minusPath, scale: 1 }])
    })

    it('draws the mark at once under reduced motion', async () => {
      mockReducedMotion = true
      await render(<Checkbox>Label</Checkbox>)

      await fireEvent.press(checkbox())
      await advance(0)
      expect(marksNow()).toEqual([{ opacity: 1, path: checkPath, scale: 1 }])

      await fireEvent.press(checkbox())
      await advance(0)
      expect(marksNow()).toEqual([{ opacity: 0, path: checkPath, scale: 0.5 }])
    })

    // The box takes Kanso's error colour, and the line under it keeps the
    // fields' error role.
    it('takes the critical pair while invalid', async () => {
      await render(<Checkbox error="Choose one.">Label</Checkbox>)

      expect((await boxColors()).rule).toBe(same(colors.critical))
      expect(
        styleOf(
          screen.getByText('Choose one.', { includeHiddenElements: true }),
        ).color,
      ).toBe(colors.error)

      await screen.rerender(
        <Checkbox error="Choose one." isSelected>
          Label
        </Checkbox>,
      )

      expect((await boxColors()).fill).toBe(same(colors.critical))
      expect(parts().glyph?.props.color).toBe(colors.onCritical)
    })

    // On critical is white in the light scheme, so the dark one is where a
    // check drawn in the wrong role shows.
    it('draws the check in on critical over an invalid box in the dark scheme', async () => {
      const dark = scopeFor('dark', {}).theme.colors
      await render(
        <ThemeScope scheme="dark">
          <Checkbox error="Choose one." isSelected>
            Label
          </Checkbox>
        </ThemeScope>,
      )

      expect(dark.onCritical).not.toBe(dark.onInk)
      expect(parts().glyph?.props.color).toBe(dark.onCritical)
    })

    it('dims the rule, the fill and the label while disabled, over an error', async () => {
      await render(
        <Checkbox error="Choose one." isDisabled>
          Label
        </Checkbox>,
      )

      expect((await boxColors()).rule).toBe(same(DISABLED))
      expect(styleOf(screen.getByText('Label')).color).toBe(DISABLED)

      await screen.rerender(
        <Checkbox error="Choose one." isDisabled isSelected>
          Label
        </Checkbox>,
      )

      expect((await boxColors()).fill).toBe(same(DISABLED))
      expect(parts().glyph?.props.color).toBe(colors.kansoSurface)
    })

    // Kanso's box keeps its outline edge under every state: the state layer
    // round it is what shows the state.
    it('keeps the rule outline while hovered, pressed or focused', async () => {
      await render(<Checkbox isSelected={false}>Label</Checkbox>)

      await fireEvent(checkbox(), 'hoverIn', {})
      expect((await boxColors()).rule).toBe(same(colors.outline))

      await fireEvent(checkbox(), 'pressIn', { nativeEvent: {} })
      expect((await boxColors()).rule).toBe(same(colors.outline))
      await fireEvent(checkbox(), 'pressOut', {})

      await fireEvent(checkbox(), 'focus', {})
      expect((await boxColors()).rule).toBe(same(colors.outline))
    })

    it('reads its colours from the theme around it', async () => {
      await render(
        <ThemeScope theme={INK}>
          <Checkbox defaultSelected>Label</Checkbox>
        </ThemeScope>,
      )

      expect((await boxColors()).fill).toBe(same('#0b57d0'))
    })
  })

  describe('the state layer', () => {
    it.each(LAYERS)(
      "is drawn over $name in its own colour, at Kanso's opacities",
      async ({ color, props }) => {
        await render(<Checkbox {...props}>Label</Checkbox>)

        await fireEvent(checkbox(), 'hoverIn', {})
        expect(styleOf(parts().layer)).toMatchObject({
          backgroundColor: color,
          opacity: stateLayerOpacity.kansoHover,
        })

        await fireEvent(checkbox(), 'pressIn', { nativeEvent: {} })
        expect(styleOf(parts().layer)).toMatchObject({
          backgroundColor: color,
          opacity: stateLayerOpacity.kansoPressed,
        })
      },
    )

    it.each([
      { name: 'disabled', props: { isDisabled: true } },
      { name: 'read-only', props: { isReadOnly: true } },
    ])('is not drawn while $name', async ({ props }) => {
      await render(<Checkbox {...props}>Label</Checkbox>)

      await fireEvent(checkbox(), 'hoverIn', {})

      expect(styleOf(parts().layer).opacity).toBe(0)
    })

    it('fills the disc, clipped to its circle', async () => {
      await render(<Checkbox>Label</Checkbox>)

      expect(styleOf(parts().surface)).toMatchObject({
        borderRadius: radii.circle,
        overflow: 'hidden',
      })
    })

    it('ripples from the middle of the disc wherever the row is pressed', async () => {
      await render(<Checkbox>Label</Checkbox>)

      await fireEvent(checkbox(), 'pressIn', {
        nativeEvent: { pageX: 300, pageY: 30 },
      })
      await advance(0)

      const ripple = child(parts().ripple)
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

    it("rings the disc in Kanso's focus ring for focus from a key", async () => {
      await render(<Checkbox>Label</Checkbox>)

      await fireEvent(checkbox(), 'focus', {})

      expect(styleOf(parts().disc)).toMatchObject({
        borderRadius: radii.circle,
        outlineColor: colors.focusRing,
        outlineOffset: 2,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })
    })
  })

  describe('measurements', () => {
    it('draws a 20 box with a 2 rule and a 6 corner inside a 40 disc', async () => {
      await render(<Checkbox defaultSelected>Label</Checkbox>)

      expect(styleOf(parts().disc)).toMatchObject({ height: 40, width: 40 })
      expect(styleOf(parts().box)).toMatchObject({
        borderRadius: 6,
        borderWidth: 2,
        height: 20,
        width: 20,
      })
      // The glyph covers the whole box, rule included.
      expect(styleOf(parts().mark ?? { props: {} })).toMatchObject({
        left: 11,
        position: 'absolute',
        top: 11,
      })
    })

    it('takes presses over a 48dp target', async () => {
      await render(<Checkbox aria-label="Label" />)

      expect(checkbox().props.hitSlop).toEqual({
        bottom: 4,
        left: 4,
        right: 4,
        top: 4,
      })
    })

    it('grows with the label rather than holding the layer’s height', async () => {
      await render(<Checkbox>Label</Checkbox>)

      expect(styleOf(checkbox())).toMatchObject({
        columnGap: spacing.kanso2xs,
        flexDirection: 'row',
        minHeight: 40,
      })
      expect(styleOf(checkbox())).not.toHaveProperty('height')
    })

    it("sets the label in Kanso's body, 12dp from the box, its first line centred on the disc", async () => {
      await render(<Checkbox>Label</Checkbox>)
      await laidOutLine(typography.tBodyLineHeight)

      expect(styleOf(screen.getByText('Label'))).toMatchObject({
        color: colors.ink,
        flexShrink: 1,
        fontSize: typography.tBodySize,
        lineHeight: typography.tBodyLineHeight,
        // What lets a word with nowhere to break wrap inside the row under
        // React Native Web.
        minWidth: 0,
        paddingVertical: (40 - typography.tBodyLineHeight) / 2,
      })
    })

    // A large OS text size draws the line taller than the 40dp disc, and
    // the disc stood at the top of the line rather than its middle.
    it('moves the disc down to a first line taller than it', async () => {
      await render(<Checkbox>Label</Checkbox>)
      await laidOutLine(56)

      expect(styleOf(screen.getByText('Label'))).toMatchObject({
        paddingVertical: 0,
      })
      expect(styleOf(parts().disc)).toMatchObject({ marginTop: 8 })
    })

    it('sets the line under the label, in body small', async () => {
      await render(<Checkbox description="Supporting line">Label</Checkbox>)

      const line = screen.getByText('Supporting line', {
        includeHiddenElements: true,
      })
      expect(styleOf(line)).toMatchObject({
        color: colors.onSurfaceVariant,
        fontSize: typography.bodySmallSize,
        lineHeight: typography.bodySmallLineHeight,
      })
      expect(styleOf(child(line.parent))).toEqual({
        marginStart: 40 + spacing.kanso2xs,
        marginTop: spacing.xs,
      })
    })
  })

  it('passes style, ref and testID through to the view holding the row', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <Checkbox ref={ref} style={OFFSET} testID="checkbox">
        Label
      </Checkbox>,
    )

    const root = screen.getByTestId('checkbox')
    expect(styleOf(root)).toEqual({ marginTop: 4 })
    expect(root.children.at(0)).toBe(checkbox())
    expect(ref.current).not.toBeNull()
  })
})
