import type { ComponentRef } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { TestInstance } from 'test-renderer'

import { describe, expect, it, jest } from '@jest/globals'
import { fireEvent, render, screen } from '@testing-library/react-native'
import { createRef, Profiler } from 'react'
import { Platform, StyleSheet, View } from 'react-native'

import type { KuiTheme, ProductTheme, Scheme } from '../../tokens/defaults'

import { GlyphPicker } from '.'
import { CalendarGlyph, ClockGlyph, PersonGlyph, PlusGlyph } from '../../glyphs'
import { ThemeScope } from '../../theme-scope'
import { scopeFor } from '../../theme/scope'
import { LARGE_TEXT } from '../../theming/samples'
import { demoProductThemes, demoThemes } from '../../theming/themes'

// GlyphPicker: a radio group of glyph cells. What a screen reader hears, what
// a press chooses, what each cell draws, and the contrast of the glyph, the
// choice ring and the focus ring in every scheme, read from what is drawn.

type Channels = {
  readonly b: number
  readonly g: number
  readonly r: number
}

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product theme over each, and
// the seven demo schemes.
const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
  KuiTheme,
])[] = [
  ['light', 'light', undefined, {}],
  ['dark', 'dark', undefined, {}],
  ['a product theme in light', 'light', PRODUCT, {}],
  ['a product theme in dark', 'dark', PRODUCT, {}],
  ...Object.entries(demoThemes).map(
    ([name, { theme }]) =>
      [`the ${name} demo scheme`, 'light', undefined, theme] as const,
  ),
]

const { theme: light } = scopeFor('light', {})

// A theme whose ink, primary and focus ring all differ, which no shipped
// scheme has: its focus ring follows primary, and Kanso's primary is ink.
const APART: KuiTheme = {
  '--kui-color-focus-ring': '#0b57d0',
  '--kui-color-ink': '#1a1a1a',
  '--kui-color-primary': '#6b3fa0',
}

function cell(name: string) {
  return screen.getByRole('radio', { name })
}

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/iu.exec(colour)
  if (hex === null) {
    throw new Error(`expected a #rrggbb colour, got ${colour}`)
  }
  const [, r = '0', g = '0', b = '0'] = hex
  return {
    b: Number.parseInt(b, 16),
    g: Number.parseInt(g, 16),
    r: Number.parseInt(r, 16),
  }
}

/** WCAG's contrast ratio between two opaque colours. */
function contrastOf(colour: unknown, ground: unknown) {
  const a = luminanceOf(colour)
  const b = luminanceOf(ground)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

function glyph(testID: string) {
  return screen.getByTestId(testID, { includeHiddenElements: true })
}

function group(): TestInstance {
  const { root } = screen
  if (root === null) {
    throw new TypeError('expected a render')
  }
  const found = isGroup(root) ? root : root.queryAll(isGroup).at(0)
  if (found === undefined) {
    throw new TypeError('expected the group')
  }
  return found
}

// Whether `inner` is `outer` or sits inside it.
function holds(outer: TestInstance, inner: TestInstance) {
  return (
    outer.queryAll((node) => node === inner).length +
      (outer === inner ? 1 : 0) >
    0
  )
}

// The picker, which is the element rendered. A container is never an
// accessibility element of its own, since iOS would then read it as one and
// hide its cells, so it is not one Testing Library finds by role.
function isGroup(node: TestInstance) {
  return typeof node.type === 'string' && node.props.role === 'radiogroup'
}

// A key pressed on a cell under web, as React Native Web hands it on.
function keyDown(radio: TestInstance, key: string, repeat = false) {
  const preventDefault = jest.fn()
  return {
    fired: fireEvent(radio, 'keyDown', {
      nativeEvent: { key, repeat },
      preventDefault,
    }),
    preventDefault,
  }
}

// The state layer a cell draws under its glyph: the view filled in the
// feedback's colour, at an opacity.
function layerOf(radio: TestInstance) {
  const found = radio
    .queryAll(
      (node) =>
        typeof node.type === 'string' &&
        look(node).backgroundColor === light.colors.ink &&
        look(node).opacity !== undefined,
    )
    .at(0)
  if (found === undefined) {
    throw new TypeError('expected a state layer')
  }
  return found
}

function linearOf(channel: number) {
  const value = channel / 255
  return value <= 0.039_28 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
}

function look(node: { props: { style?: StyleProp<ViewStyle> } }): ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

function luminanceOf(colour: unknown) {
  const { b, g, r } = channelsOf(colour)
  return 0.2126 * linearOf(r) + 0.7152 * linearOf(g) + 0.0722 * linearOf(b)
}

// Three glyphs, the first chosen unless told otherwise, the third ruled out
// when asked.
function Picker({
  clockDisabled = false,
  ...props
}: Omit<Parameters<typeof GlyphPicker>[0], 'children'> & {
  readonly clockDisabled?: boolean
}) {
  return (
    <GlyphPicker aria-label="Glyph" {...props}>
      <GlyphPicker.Item label="Person" testID="person-field" value="person">
        <PersonGlyph testID="person-glyph" />
      </GlyphPicker.Item>
      <GlyphPicker.Item label="Calendar" value="calendar">
        <CalendarGlyph />
      </GlyphPicker.Item>
      <GlyphPicker.Item isDisabled={clockDisabled} label="Clock" value="clock">
        <ClockGlyph testID="clock-glyph" />
      </GlyphPicker.Item>
    </GlyphPicker>
  )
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

// How often each item's Profiler saw it drawn, by the item's value.
const renders = new Map<string, number>()

function countRender(id: string) {
  renders.set(id, (renders.get(id) ?? 0) + 1)
}

// A press with no point on the page, on a cell that measures nothing, so the
// ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// The views drawing the choice ring: a 2dp border with no fill, inside a cell.
function rings() {
  return group().queryAll(
    (node) =>
      typeof node.type === 'string' &&
      look(node).borderWidth === 2 &&
      look(node).position === 'absolute',
  )
}

describe('GlyphPicker', () => {
  describe('what a screen reader hears', () => {
    it('is a radio group named by aria-label, each cell a radio named by its label', async () => {
      await render(<Picker defaultValue="person" />)

      expect(group().props['aria-label']).toBe('Glyph')
      expect(
        screen
          .getAllByRole('radio')
          .map((node): unknown => node.props.accessibilityLabel),
      ).toEqual(['Person', 'Calendar', 'Clock'])
    })

    it('says which cell is checked', async () => {
      await render(<Picker defaultValue="calendar" />)

      expect(cell('Calendar')).toBeChecked()
      expect(cell('Person')).not.toBeChecked()
      expect(cell('Clock')).not.toBeChecked()
    })

    it('says a ruled-out cell is disabled', async () => {
      await render(<Picker clockDisabled />)

      expect(cell('Clock')).toBeDisabled()
      expect(cell('Person')).toBeEnabled()
    })

    it('hides the glyph, since the label already says it', async () => {
      await render(<Picker />)

      expect(screen.queryByTestId('person-glyph')).toBeNull()
      expect(glyph('person-glyph')).toBeTruthy()
    })

    it('takes its name from aria-labelledby', async () => {
      await render(
        <GlyphPicker aria-labelledby="heading">
          <GlyphPicker.Item label="Person" value="person">
            <PersonGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      expect(group().props['aria-labelledby']).toBe('heading')
    })

    it('draws no description and no error of its own', async () => {
      await render(<Picker />)

      expect(screen.queryAllByText(/./u)).toEqual([])
    })
  })

  describe('what a press chooses', () => {
    it('chooses the pressed cell and says so', async () => {
      const onChange = jest.fn()
      await render(<Picker defaultValue="person" onChange={onChange} />)

      await fireEvent.press(cell('Calendar'))

      expect(onChange).toHaveBeenCalledWith('calendar')
      expect(cell('Calendar')).toBeChecked()
      expect(cell('Person')).not.toBeChecked()
    })

    it('keeps a controlled value until the call site changes it', async () => {
      const onChange = jest.fn()
      await render(<Picker onChange={onChange} value="person" />)

      await fireEvent.press(cell('Calendar'))

      expect(onChange).toHaveBeenCalledWith('calendar')
      expect(cell('Person')).toBeChecked()
    })

    it('chooses nothing in a read-only group', async () => {
      const onChange = jest.fn()
      await render(
        <Picker defaultValue="person" isReadOnly onChange={onChange} />,
      )

      await fireEvent.press(cell('Calendar'))

      expect(onChange).not.toHaveBeenCalled()
      expect(cell('Person')).toBeChecked()
    })

    it('refuses a ruled-out cell', async () => {
      const onChange = jest.fn()
      await render(
        <Picker clockDisabled defaultValue="person" onChange={onChange} />,
      )

      await fireEvent.press(cell('Clock'))

      expect(onChange).not.toHaveBeenCalled()
      expect(cell('Person')).toBeChecked()
    })

    it('refuses every cell in a disabled group', async () => {
      const onChange = jest.fn()
      await render(<Picker isDisabled onChange={onChange} />)

      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).toBeDisabled()
      }
      await fireEvent.press(cell('Calendar'))
      expect(onChange).not.toHaveBeenCalled()
    })

    it('starts with none chosen', async () => {
      await render(<Picker />)

      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).not.toBeChecked()
      }
      expect(rings()).toHaveLength(0)
    })

    it('chooses a cell with Space on the web, and keeps the page from scrolling', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(<Picker defaultValue="person" onChange={onChange} />)

      const space = keyDown(cell('Calendar'), ' ')
      await space.fired

      expect(space.preventDefault).toHaveBeenCalled()
      expect(onChange).toHaveBeenCalledWith('calendar')
      expect(cell('Calendar')).toBeChecked()
    })

    it('leaves other keys to the page, and a held Space chooses once', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(<Picker clockDisabled onChange={onChange} />)

      const tab = keyDown(cell('Calendar'), 'Tab')
      await tab.fired
      await keyDown(cell('Calendar'), ' ', true).fired
      await keyDown(cell('Clock'), ' ').fired

      expect(tab.preventDefault).not.toHaveBeenCalled()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('hands a key on a cell on to the call site’s own onKeyDown on the web, Space included', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      const onKeyDown =
        jest.fn<(event: { nativeEvent: { key: string } }) => void>()
      await render(
        <GlyphPicker aria-label="Glyph" onChange={onChange}>
          <GlyphPicker.Item
            label="Calendar"
            onKeyDown={onKeyDown}
            value="calendar"
          >
            <CalendarGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      await keyDown(cell('Calendar'), 'Tab').fired
      await keyDown(cell('Calendar'), ' ').fired

      expect(
        onKeyDown.mock.calls.map(([event]) => event.nativeEvent.key),
      ).toEqual(['Tab', ' '])
      expect(onChange).toHaveBeenCalledWith('calendar')
    })

    it('chooses nothing with Space when the call site’s onKeyDown prevents its default', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(
        <GlyphPicker aria-label="Glyph" onChange={onChange}>
          <GlyphPicker.Item
            label="Calendar"
            onKeyDown={preventSpace}
            value="calendar"
          >
            <CalendarGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      await fireEvent(cell('Calendar'), 'keyDown', preventableKey(' '))

      expect(onChange).not.toHaveBeenCalled()
      expect(cell('Calendar')).not.toBeChecked()
    })

    it('chooses nothing with Space in a read-only group', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const onChange = jest.fn()
      await render(<Picker isReadOnly onChange={onChange} />)

      await keyDown(cell('Calendar'), ' ').fired

      expect(onChange).not.toHaveBeenCalled()
    })

    it('follows a controlled value the call site changes, and a group ruled out later', async () => {
      const view = await render(<Picker value="person" />)

      await view.rerender(<Picker value="calendar" />)
      expect(cell('Calendar')).toBeChecked()
      expect(cell('Person')).not.toBeChecked()
      expect(rings()).toHaveLength(1)

      await view.rerender(<Picker isDisabled value="calendar" />)
      for (const radio of screen.getAllByRole('radio')) {
        expect(radio).toBeDisabled()
      }
    })

    it('draws again only the cell left and the cell chosen', async () => {
      renders.clear()
      const values = ['a', 'b', 'c', 'd', 'e', 'f']
      await render(
        <GlyphPicker aria-label="Glyph" defaultValue="a">
          {values.map((value) => (
            <Profiler id={value} key={value} onRender={countRender}>
              <GlyphPicker.Item label={value} value={value}>
                <PlusGlyph />
              </GlyphPicker.Item>
            </Profiler>
          ))}
        </GlyphPicker>,
      )
      expect(renders.size).toBe(values.length)
      renders.clear()

      await fireEvent.press(cell('b'))

      expect(cell('b')).toBeChecked()
      expect([...renders.keys()].sort()).toEqual(['a', 'b'])
    })

    it('throws outside a picker', async () => {
      jest.spyOn(console, 'error').mockImplementationOnce(() => undefined)

      await expect(
        render(
          <GlyphPicker.Item label="Person" value="person">
            <PersonGlyph />
          </GlyphPicker.Item>,
        ),
      ).rejects.toThrow('inside a GlyphPicker')
    })
  })

  describe('what it draws', () => {
    it('draws each cell 48dp square with the kanso-md corner, a target large enough to press', async () => {
      await render(<Picker />)

      for (const radio of screen.getAllByRole('radio')) {
        expect(look(radio)).toMatchObject({
          borderRadius: light.radii.kansoMd,
          height: 48,
          width: 48,
        })
      }
      expect(light.sizing.kansoControlLg).toBe(48)
    })

    it('draws the glyph at 24dp in ink', async () => {
      await render(<Picker />)

      expect(glyph('person-glyph').props).toMatchObject({
        color: light.colors.ink,
        height: 24,
        width: 24,
      })
    })

    it('rings the chosen cell alone, 2dp of ink inside its edge', async () => {
      await render(<Picker defaultValue="calendar" />)

      const drawn = rings()
      expect(drawn).toHaveLength(1)
      const [ring] = drawn
      expect(look(ring)).toMatchObject({
        borderColor: light.colors.ink,
        borderRadius: light.radii.kansoMd,
        bottom: 0,
        left: 0,
        right: 0,
        top: 0,
      })
      expect(holds(cell('Calendar'), ring)).toBe(true)
    })

    it('leaves the glyph as it is when its cell is chosen', async () => {
      await render(<Picker defaultValue="person" />)

      expect(glyph('person-glyph').props.color).toBe(light.colors.ink)
    })

    it('fades a ruled-out glyph to kanso-disabled-content', async () => {
      await render(<Picker clockDisabled />)

      const faded = group().queryAll(
        (node) =>
          typeof node.type === 'string' &&
          look(node).opacity === light.stateLayerOpacity.kansoDisabledContent,
      )
      expect(faded).toHaveLength(1)
      const [fade] = faded
      expect(holds(fade, glyph('clock-glyph'))).toBe(true)
    })

    it('draws the glyph and the choice ring in ink, and the focus ring in focus-ring, whatever primary is', async () => {
      await render(
        <ThemeScope scheme="light" theme={APART}>
          <Picker defaultValue="person" />
        </ThemeScope>,
      )
      const { theme: apart } = scopeFor('light', APART)

      await fireEvent(cell('Person'), 'focus', {})

      expect(glyph('person-glyph').props.color).toBe(apart.colors.ink)
      expect(rings().map((ring) => look(ring).borderColor)).toEqual([
        apart.colors.ink,
      ])
      expect(look(cell('Person')).outlineColor).toBe(apart.colors.focusRing)
    })

    it('draws the focus ring outside the cell, which a chosen cell keeps beside its ring', async () => {
      await render(<Picker defaultValue="person" />)

      await fireEvent(cell('Person'), 'focus', {})

      expect(look(cell('Person'))).toMatchObject({
        outlineColor: light.colors.focusRing,
        outlineOffset: 2,
        outlineStyle: 'solid',
        outlineWidth: 2,
      })
      expect(rings()).toHaveLength(1)
    })

    it('draws the ring as soon as a cell is chosen, with nothing to animate', async () => {
      await render(<Picker />)

      await fireEvent.press(cell('Clock'))

      expect(rings()).toHaveLength(1)
    })

    it('keeps its cells and glyphs at their size under large text', async () => {
      await render(
        <ThemeScope scheme="light" theme={LARGE_TEXT}>
          <Picker />
        </ThemeScope>,
      )

      expect(look(cell('Person'))).toMatchObject({ height: 48, width: 48 })
      expect(glyph('person-glyph').props).toMatchObject({
        height: 24,
        width: 24,
      })
    })

    it('lays the cells in a wrapping row kanso-sm apart, which right to left runs from the right', async () => {
      await render(<Picker />)

      expect(look(group())).toMatchObject({
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: light.spacing.kansoSm,
      })
    })
  })

  describe('the press feedback', () => {
    it('draws its hover layer in ink at kanso-hover', async () => {
      await render(<Picker />)

      await fireEvent(cell('Calendar'), 'hoverIn', {})

      expect(look(layerOf(cell('Calendar')))).toMatchObject({
        backgroundColor: light.colors.ink,
        opacity: light.stateLayerOpacity.kansoHover,
      })
      expect(light.stateLayerOpacity.kansoHover).toBe(0.08)
    })

    it('draws its pressed layer in ink at kanso-pressed', async () => {
      await render(<Picker />)

      await fireEvent(cell('Calendar'), 'hoverIn', {})
      await fireEvent(cell('Calendar'), 'pressIn', PRESS)

      expect(look(layerOf(cell('Calendar')))).toMatchObject({
        backgroundColor: light.colors.ink,
        opacity: light.stateLayerOpacity.kansoPressed,
      })
      expect(light.stateLayerOpacity.kansoPressed).toBe(0.12)
    })

    it('hands a cell’s focus, hover and press handlers on to the call site', async () => {
      const handlers = {
        onBlur: jest.fn(),
        onFocus: jest.fn(),
        onHoverIn: jest.fn(),
        onHoverOut: jest.fn(),
        onPressIn: jest.fn(),
        onPressOut: jest.fn(),
      }
      await render(
        <GlyphPicker aria-label="Glyph">
          <GlyphPicker.Item label="Person" value="person" {...handlers}>
            <PersonGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      for (const event of [
        'focus',
        'blur',
        'hoverIn',
        'hoverOut',
        'pressIn',
        'pressOut',
      ]) {
        // oxlint-disable-next-line no-await-in-loop -- one event after another
        await fireEvent(cell('Person'), event, PRESS)
      }

      for (const handler of Object.values(handlers)) {
        expect(handler).toHaveBeenCalledTimes(1)
      }
    })

    it('keeps the radio’s own role, state and name whatever the call site passes', async () => {
      // Past the type, which leaves them out, as a spread object can.
      const overrides = {
        'aria-checked': false,
        'aria-label': 'Other',
        role: 'button',
      }
      await render(
        <GlyphPicker aria-label="Glyph" defaultValue="person">
          <GlyphPicker.Item label="Person" value="person" {...overrides}>
            <PersonGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      expect(cell('Person')).toBeChecked()
    })
  })

  describe('where style, ref and testID land', () => {
    it('puts an item’s on the view around its cell', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <GlyphPicker aria-label="Glyph">
          <GlyphPicker.Item
            label="Person"
            ref={ref}
            style={FIELD}
            testID="field"
            value="person"
          >
            <PersonGlyph />
          </GlyphPicker.Item>
        </GlyphPicker>,
      )

      const field = screen.getByTestId('field')
      expect(look(field)).toMatchObject(FIELD)
      expect(look(cell('Person')).margin).toBeUndefined()
      expect(holds(field, cell('Person'))).toBe(true)
      expect(ref.current).not.toBeNull()
    })

    it('puts the group’s on the group', async () => {
      await render(<Picker style={FIELD} testID="group" />)

      expect(screen.getByTestId('group')).toBe(group())
      expect(look(group())).toMatchObject(FIELD)
    })
  })

  describe.each(SCHEMES)('in %s', (_name, scheme, product, theme) => {
    it('holds the glyph, the choice ring and the focus ring to 3:1', async () => {
      await render(
        <ThemeScope productTheme={product} scheme={scheme} theme={theme}>
          <Picker defaultValue="person" />
        </ThemeScope>,
      )
      await fireEvent(cell('Person'), 'focus', {})
      const { theme: resolved } = scopeFor(scheme, theme, product)
      const { kansoSurface, paper } = resolved.colors

      const drawn = rings()
      expect(drawn).toHaveLength(1)
      const ring = look(drawn.at(0) ?? { props: {} }).borderColor
      const ink = glyph('person-glyph').props.color as unknown
      const focus = look(cell('Person')).outlineColor

      for (const ground of [paper, kansoSurface]) {
        expect(contrastOf(ink, ground)).toBeGreaterThanOrEqual(3)
        expect(contrastOf(ring, ground)).toBeGreaterThanOrEqual(3)
      }
      expect(contrastOf(focus, paper)).toBeGreaterThanOrEqual(3)
    })
  })
})

// A margin a layout sets on an item, which belongs on the view around it.
const FIELD = { margin: 4 } as const
