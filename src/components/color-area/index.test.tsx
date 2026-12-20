import type { ComponentRef } from 'react'
import type { StyleProp, ViewStyle } from 'react-native'
import type { Color } from 'react-stately'
import type { TestInstance } from 'test-renderer'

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
import { DeviceEventEmitter, I18nManager, StyleSheet, View } from 'react-native'
import { State } from 'react-native-gesture-handler'
import {
  fireGestureHandler,
  getByGestureTestId,
} from 'react-native-gesture-handler/jest-utils'
import { getAnimatedStyle } from 'react-native-reanimated'
import { parseColor } from 'react-stately'

import { ColorArea } from '.'
import { I18nProvider } from '../../i18n/provider'
import { scopeFor } from '../../theme/scope'

// What the UI thread has handed the JavaScript thread and is held back, as a
// busy JavaScript thread holds it, while a test sets this to a list.
let mockHeld: (() => void)[] | undefined

jest.mock('react-native-worklets', () => {
  const actual = jest.requireActual<{
    scheduleOnRN: (
      run: (...args: unknown[]) => void,
      ...args: unknown[]
    ) => void
  }>('react-native-worklets/src/mock')
  return {
    __esModule: true,
    ...actual,
    scheduleOnRN: (run: (...args: unknown[]) => void, ...args: unknown[]) => {
      if (mockHeld === undefined) {
        actual.scheduleOnRN(run, ...args)
      } else {
        mockHeld.push(() => {
          run(...args)
        })
      }
    },
  }
})

const { theme } = scopeFor('light', {})
const { colors, radii, shadows, stateLayerOpacity } = theme

const BLUE = 'hsl(200, 100%, 50%)'
const MIDDLE = 'hsl(200, 50%, 50%)'
const TRANSLUCENT = 'hsla(200, 100%, 50%, 0.4)'

// The plane's side in every test that lays it out.
const SIDE = 200

// A style a call site hands the plane.
const NARROW = { width: 160 }

// What Gesture Handler's helpers find a plane's gestures by.
const TEST_ID = 'area'

type Paint = { readonly alpha: number; readonly rgb: string }

// What the UI thread hands the JavaScript thread, and the frame after it.
async function advance() {
  await act(() => {
    jest.advanceTimersByTime(16)
  })
}

// The view a press is read across, which is the one the plane is measured on.
function area() {
  const found = screen
    .getByTestId(TEST_ID)
    .queryAll((each) => each.props.onLayout !== undefined)
    .at(0)
  if (found === undefined) {
    throw new TypeError('expected a measured view')
  }
  return found
}

// Asks a channel's half of the handle for an action, as a screen reader does.
async function ask(name: string, actionName: string) {
  await fireEvent(screen.getByRole('slider', { name }), 'accessibilityAction', {
    nativeEvent: { actionName },
  })
}

// What a colour comes to, from the integer svg packs it in.
function decode(value: number): Paint {
  const packed = value >>> 0
  return {
    alpha: Math.round(((packed >>> 24) / 255) * 100) / 100,
    rgb: `rgb(${(packed >>> 16) & 255}, ${(packed >>> 8) & 255}, ${packed & 255})`,
  }
}

async function drag(...along: (readonly [number, number])[]) {
  const [first = [0, 0]] = along
  const last = along.at(-1) ?? first
  await act(() => {
    fireGestureHandler(getByGestureTestId(`${TEST_ID}-pan`), [
      { state: State.BEGAN, x: first[0], y: first[1] },
      ...along.map(([x, y]) => ({ state: State.ACTIVE, x, y })),
      { state: State.END, x: last[0], y: last[1] },
    ])
  })
  await advance()
}

// The layer the plane and the handle are faded as one in.
function fadeLayer() {
  const found = views(area()).at(0)
  if (found === undefined) {
    throw new TypeError('expected a layer')
  }
  return found
}

// The frame a screen reader's two halves sit in, after the layer that holds
// the plane and the handle.
function frame() {
  const found = views(area()).at(1)
  if (found === undefined) {
    throw new TypeError('expected a frame')
  }
  return found
}

// Runs what the busy JavaScript thread held, and holds what that hands over
// in turn, as a thread still busy would.
async function free() {
  const waiting = mockHeld ?? []
  mockHeld = []
  await act(() => {
    for (const run of waiting) {
      run()
    }
  })
  await advance()
}

// The handle's hairline, inside the frame the two halves share.
function hairline() {
  const found = screen
    .getByTestId(TEST_ID)
    .queryAll((each) => styleOf(each).borderColor === colors.outline)
    .at(0)
  if (found === undefined) {
    throw new TypeError('expected a handle')
  }
  return found
}

// A pan held part of the way, which a test can look at before it ends.
function heldDrag() {
  const { handlerTag } = getByGestureTestId(`${TEST_ID}-pan`)
  const send = async (event: object) => {
    await act(() => {
      DeviceEventEmitter.emit('onGestureHandlerStateChange', {
        handlerTag,
        ...event,
      })
    })
  }

  return {
    begin: async (x: number, y: number) => {
      await send({ oldState: State.UNDETERMINED, state: State.BEGAN, x, y })
      await send({ oldState: State.BEGAN, state: State.ACTIVE, x, y })
      await advance()
    },
    end: async (x: number, y: number) => {
      await send({ oldState: State.ACTIVE, state: State.END, x, y })
      await advance()
    },
    move: async (x: number, y: number) => {
      await act(() => {
        DeviceEventEmitter.emit('onGestureHandlerEvent', {
          handlerTag,
          state: State.ACTIVE,
          x,
          y,
        })
      })
      await advance()
    },
  }
}

// The view inside the fading layer, at the plane's own size.
function inset() {
  const found = views(fadeLayer()).at(0)
  if (found === undefined) {
    throw new TypeError('expected an inset')
  }
  return found
}

// The plane's layers, bottom first: a fill's colour, or a gradient's
// direction and stops, and whether a mask fades it in.
function layers() {
  const root = screen.getByTestId(TEST_ID)
  const gradients = new Map(
    root
      .queryAll((each) => each.type === 'RNSVGLinearGradient')
      .map((each) => [nameOf(each), each]),
  )
  const masks = new Set(
    root.queryAll((each) => each.type === 'RNSVGMask').map(nameOf),
  )
  return root
    .queryAll(
      (each) => each.type === 'RNSVGRect' && each.parent?.type !== 'RNSVGMask',
    )
    .map((rect) => {
      const { brushRef = '', mask, payload = 0 } = paintOf(rect)
      const gradient = gradients.get(brushRef)
      if (gradient === undefined) {
        return { fill: decode(payload) }
      }
      const { direction, stops } = stopsOf(gradient)
      return {
        direction,
        masked: mask !== undefined && masks.has(mask),
        stops,
      }
    })
}

async function layOut(width = SIDE, height = SIDE) {
  await fireEvent(area(), 'layout', {
    nativeEvent: { layout: { height, width, x: 0, y: 0 } },
  })
  await advance()
}

function nameOf(element: { props: { name?: string } }) {
  return element.props.name ?? ''
}

// What a shape is painted with: a gradient by its name, or a colour, and the
// mask it is drawn through.
function paintOf(element: {
  props: { fill?: { brushRef?: string; payload?: number }; mask?: string }
}) {
  return { ...element.props.fill, mask: element.props.mask }
}

// Where the handle is drawn, from the plane's start and top corner, as the
// UI thread last drew it.
function placeOf() {
  const { opacity, transform }: { opacity?: unknown; transform?: unknown } =
    getAnimatedStyle(seat())
  return {
    opacity,
    x: translationOf(transform, 'translateX'),
    y: translationOf(transform, 'translateY'),
  }
}

// The view the plane is drawn in, clipped to its corner.
function plane() {
  const found = views(inset()).at(0)
  if (found === undefined) {
    throw new TypeError('expected a plane')
  }
  return found
}

function ring() {
  const found = views(hairline()).at(0)
  if (found === undefined) {
    throw new TypeError('expected a ring')
  }
  return found
}

// The frame the handle sits in.
function seat() {
  const found = views(inset()).at(1)
  if (found === undefined) {
    throw new TypeError('expected a seat')
  }
  return found
}

function stopsOf(element: TestInstance) {
  const {
    gradient: packed = [],
    x1,
    x2,
    y1,
    y2,
  } = element.props as {
    gradient?: readonly number[]
    x1?: number
    x2?: number
    y1?: number
    y2?: number
  }
  const stops: { offset: number; paint: Paint }[] = []
  for (let index = 0; index < packed.length; index += 2) {
    stops.push({
      offset: packed[index] ?? Number.NaN,
      paint: decode(packed[index + 1] ?? 0),
    })
  }
  return { direction: [x1, y1, x2, y2], stops }
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

async function tap(x: number, y: number) {
  await act(() => {
    fireGestureHandler(getByGestureTestId(`${TEST_ID}-tap`), [
      { state: State.BEGAN, x, y },
      { state: State.ACTIVE, x, y },
      { state: State.END, x, y },
    ])
  })
  await advance()
}

// One translation out of an animated style's transform, read without
// trusting its shape.
function translationOf(transform: unknown, key: 'translateX' | 'translateY') {
  const moves: unknown[] = Array.isArray(transform) ? transform : []
  for (const move of moves) {
    if (typeof move === 'object' && move !== null && key in move) {
      const value: unknown = Reflect.get(move, key)
      return typeof value === 'number' ? value : Number.NaN
    }
  }
  return Number.NaN
}

function views(element: TestInstance) {
  return element.children.filter(
    (each): each is TestInstance => typeof each !== 'string',
  )
}

const ACROSS = [0, 0, 1, 0]
const UP = [0, 1, 0, 0]

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockHeld = undefined
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe('ColorArea', () => {
  describe('the plane', () => {
    it('is a square filling its width, cut to the small corner', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(styleOf(screen.getByTestId(TEST_ID))).toStrictEqual({
        aspectRatio: 1,
        boxSizing: 'border-box',
        width: '100%',
      })
      expect(styleOf(plane())).toMatchObject({
        borderRadius: radii.sm,
        overflow: 'hidden',
      })
    })

    it('lays lightness over saturation over the hue in HSL', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(layers()).toStrictEqual([
        { fill: { alpha: 1, rgb: 'rgb(0, 170, 255)' } },
        {
          direction: ACROSS,
          masked: false,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(128, 128, 128)' } },
            { offset: 1, paint: { alpha: 0, rgb: 'rgb(128, 128, 128)' } },
          ],
        },
        {
          direction: UP,
          masked: false,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 0, 0)' } },
            { offset: 0.5, paint: { alpha: 0, rgb: 'rgb(0, 0, 0)' } },
            { offset: 0.5, paint: { alpha: 0, rgb: 'rgb(255, 255, 255)' } },
            { offset: 1, paint: { alpha: 1, rgb: 'rgb(255, 255, 255)' } },
          ],
        },
      ])
    })

    it('runs the hue through its primaries with no fill under it when hue is an axis', async () => {
      await render(
        <ColorArea
          defaultValue="hsl(200, 100%, 25%)"
          testID={TEST_ID}
          xChannel="hue"
          yChannel="saturation"
        />,
      )

      const drawn = layers()
      const hue = drawn.at(0)
      expect(drawn).toHaveLength(2)
      expect(hue).toMatchObject({ direction: ACROSS })
      expect((hue?.stops ?? []).map(({ offset }) => offset)).toStrictEqual(
        [0, 1, 2, 3, 4, 5, 6].map((step) => step / 6),
      )
      expect((hue?.stops ?? []).map(({ paint }) => paint.rgb)).toStrictEqual([
        'rgb(128, 0, 0)',
        'rgb(128, 128, 0)',
        'rgb(0, 128, 0)',
        'rgb(0, 128, 128)',
        'rgb(0, 0, 128)',
        'rgb(128, 0, 128)',
        'rgb(128, 0, 0)',
      ])
      expect(drawn.at(1)).toStrictEqual({
        direction: UP,
        masked: false,
        stops: [
          { offset: 0, paint: { alpha: 1, rgb: 'rgb(64, 64, 64)' } },
          { offset: 1, paint: { alpha: 0, rgb: 'rgb(64, 64, 64)' } },
        ],
      })
    })

    it('fades saturation from white and brightness from black in HSB', async () => {
      await render(
        <ColorArea
          defaultValue="hsb(200, 100%, 100%)"
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="brightness"
        />,
      )

      expect(layers()).toStrictEqual([
        { fill: { alpha: 1, rgb: 'rgb(0, 170, 255)' } },
        {
          direction: ACROSS,
          masked: false,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(255, 255, 255)' } },
            { offset: 1, paint: { alpha: 0, rgb: 'rgb(255, 255, 255)' } },
          ],
        },
        {
          direction: UP,
          masked: false,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 0, 0)' } },
            { offset: 1, paint: { alpha: 0, rgb: 'rgb(0, 0, 0)' } },
          ],
        },
      ])
    })

    it('fades the row along the top in over the row along the bottom in RGB', async () => {
      await render(
        <ColorArea
          defaultValue="rgb(0, 170, 255)"
          testID={TEST_ID}
          xChannel="red"
          yChannel="green"
        />,
      )

      expect(layers()).toStrictEqual([
        {
          direction: ACROSS,
          masked: false,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 0, 255)' } },
            { offset: 1, paint: { alpha: 1, rgb: 'rgb(255, 0, 255)' } },
          ],
        },
        {
          direction: ACROSS,
          masked: true,
          stops: [
            { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 255, 255)' } },
            { offset: 1, paint: { alpha: 1, rgb: 'rgb(255, 255, 255)' } },
          ],
        },
      ])

      const [rise] = screen
        .getByTestId(TEST_ID)
        .queryAll((each) => each.parent?.type === 'RNSVGMask')
        .map((each) => paintOf(each).brushRef)
      const fade = screen
        .getByTestId(TEST_ID)
        .queryAll(
          (each) =>
            each.type === 'RNSVGLinearGradient' && each.props.name === rise,
        )
        .at(0)
      expect(fade === undefined ? null : stopsOf(fade)).toStrictEqual({
        direction: UP,
        stops: [
          { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 0, 0)' } },
          { offset: 1, paint: { alpha: 1, rgb: 'rgb(255, 255, 255)' } },
        ],
      })
    })

    it('draws no mask where nothing rises', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(
        screen
          .getByTestId(TEST_ID)
          .queryAll((each) => each.type === 'RNSVGMask'),
      ).toHaveLength(0)
    })

    it('moves alpha in RGB without thinning the plane', async () => {
      await render(
        <ColorArea
          defaultValue="rgba(0, 170, 255, 0.6)"
          testID={TEST_ID}
          xChannel="red"
          yChannel="alpha"
        />,
      )

      const row = [
        { offset: 0, paint: { alpha: 1, rgb: 'rgb(0, 170, 0)' } },
        { offset: 1, paint: { alpha: 1, rgb: 'rgb(255, 170, 0)' } },
      ]
      expect(layers()).toStrictEqual([
        { direction: ACROSS, masked: false, stops: row },
        { direction: ACROSS, masked: true, stops: row },
      ])
      await layOut()
      expect(placeOf().y).toBe(0.4 * SIDE)
    })

    it('draws the two channels alpha is not, asked for alpha in HSL', async () => {
      const { rerender } = await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      const drawn = layers()

      await rerender(
        <ColorArea
          defaultValue={BLUE}
          key="alpha"
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="alpha"
        />,
      )

      expect(layers()).toStrictEqual(drawn)
    })

    it('runs the horizontal channel from the right under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(
        layers().map((layer) =>
          'direction' in layer ? layer.direction : null,
        ),
      ).toStrictEqual([null, [1, 0, 0, 0], UP])
    })

    it('throws for a channel the value’s space lacks, and converts with colorSpace', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)

      await expect(
        render(
          <ColorArea
            defaultValue="#6750A4"
            xChannel="saturation"
            yChannel="lightness"
          />,
        ),
      ).rejects.toThrow('Unknown color channel: saturation')

      await render(
        <ColorArea
          colorSpace="hsl"
          defaultValue="#6750A4"
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 34.43 })
    })

    it('gives each plane’s gradients ids of their own', async () => {
      await render(
        <View>
          <ColorArea defaultValue="rgb(0, 170, 255)" testID={TEST_ID} />
          <ColorArea defaultValue="rgb(0, 170, 255)" />
        </View>,
      )

      const names =
        screen.root
          ?.queryAll(
            (each) =>
              each.type === 'RNSVGLinearGradient' || each.type === 'RNSVGMask',
          )
          .map((each) => each.props.name as unknown) ?? []
      expect(names).toHaveLength(8)
      expect(new Set(names).size).toBe(8)
    })
  })

  describe('the handle', () => {
    it('sits where the two channels meet, from the start and the top', async () => {
      await render(
        <ColorArea
          defaultValue="hsl(200, 40%, 75%)"
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      // Its frame is centred on the plane's start and top corner, and
      // translated to the value: 40% across and 25% down the 200dp plane.
      expect(styleOf(seat())).toMatchObject({
        alignItems: 'center',
        height: 48,
        justifyContent: 'center',
        marginStart: -24,
        marginTop: -24,
        pointerEvents: 'none',
        position: 'absolute',
        start: 0,
        top: 0,
        width: 48,
      })
      expect(placeOf()).toStrictEqual({ opacity: 1, x: 80, y: 50 })
    })

    it('is not drawn before the plane has a size', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(placeOf().opacity).toBe(0)

      await layOut()

      expect(placeOf().opacity).toBe(1)
    })

    it('is translated leftwards from the start under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <ColorArea
          defaultValue="hsl(200, 40%, 75%)"
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      expect(placeOf()).toMatchObject({ x: -80, y: 50 })
    })

    it('carries the colour opaque, and the ring the slider’s handle draws', async () => {
      await render(
        <ColorArea
          defaultValue={TRANSLUCENT}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(styleOf(ring()).backgroundColor).toBe('hsla(200, 100%, 50%, 1)')
      expect(styleOf(ring())).toMatchObject({
        borderColor: colors.surface,
        borderWidth: 2,
      })
      expect(styleOf(hairline())).toMatchObject({ borderWidth: 1, width: 26 })
    })

    it('lifts while it is dragged, and settles when it is let go', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      expect(styleOf(hairline()).boxShadow).toBeUndefined()

      const held = heldDrag()
      await held.begin(50, 50)

      expect(styleOf(hairline()).boxShadow).toBe(shadows.elevation2)

      await held.end(50, 50)

      expect(styleOf(hairline()).boxShadow).toBeUndefined()
    })
  })

  describe('to a screen reader', () => {
    it('is two adjustable halves, start then end, each named by its channel with its range', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      const halves = views(frame())
      const first = halves.at(0)
      const second = halves.at(1)
      expect(first?.props['aria-label']).toBe('Saturation')
      expect(second?.props['aria-label']).toBe('Lightness')
      expect(first).toHaveAccessibilityValue({ max: 100, min: 0, now: 100 })
      expect(second).toHaveAccessibilityValue({ max: 100, min: 0, now: 50 })
      expect(first?.props.accessibilityActions).toStrictEqual([
        { name: 'increment' },
        { name: 'decrement' },
      ])
      // The frame's full height: a half holds nothing, and Android leaves a
      // view with no height out of what a screen reader reaches.
      expect(styleOf(first ?? { props: {} })).toStrictEqual({
        alignSelf: 'stretch',
        flexGrow: 1,
      })
    })

    it('outlines the handle in a 48dp frame centred on it', async () => {
      await render(
        <ColorArea
          defaultValue="hsl(200, 40%, 75%)"
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      // 40% along and 25% down a 200dp plane, less half the frame.
      expect(styleOf(frame())).toStrictEqual({
        flexDirection: 'row',
        height: 48,
        position: 'absolute',
        start: 56,
        top: 26,
        width: 48,
      })
    })

    // Centred on a channel at the end of its range, half the frame lay past
    // the plane, where Android clipped the half there to 0dp wide.
    it.each([
      ['the far corner', 'hsl(200, 100%, 0%)', SIDE, SIDE - 48],
      ['the near corner', 'hsl(200, 0%, 100%)', 0, 0],
    ])(
      'keeps the frame inside the plane at %s, where the handle is',
      async (_corner, value, handle, inside) => {
        await render(
          <ColorArea
            defaultValue={value}
            testID={TEST_ID}
            xChannel="saturation"
            yChannel="lightness"
          />,
        )
        await layOut()

        expect(placeOf()).toMatchObject({ x: handle, y: handle })
        expect(styleOf(frame())).toMatchObject({ start: inside, top: inside })
      },
    )

    it('says each channel’s value and the colour’s name', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(
        screen.getByRole('slider', { name: 'Saturation' }).props[
          'aria-valuetext'
        ],
      ).toBe('100%, light vibrant cyan blue')
      expect(
        screen.getByRole('slider', { name: 'Lightness' }).props[
          'aria-valuetext'
        ],
      ).toBe('50%, light vibrant cyan blue')
    })

    it('names each after aria-label, in the provider’s locale', async () => {
      await render(
        <I18nProvider locale="pt-BR">
          <ColorArea
            aria-label="Rótulo"
            defaultValue={BLUE}
            xChannel="saturation"
            yChannel="lightness"
          />
        </I18nProvider>,
      )

      expect(
        screen.getByRole('slider', { name: 'Rótulo, Saturação' }),
      ).toBeTruthy()
      expect(
        screen.getByRole('slider', { name: 'Rótulo, Luminosidade' }),
      ).toBeTruthy()
    })

    it('steps one channel for each action, and ends the change each time', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      const onChangeEnd = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={MIDDLE}
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      await ask('Saturation', 'increment')

      expect(onChangeEnd.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 51%, 50%, 1)',
      )

      await ask('Lightness', 'decrement')
      await ask('Lightness', 'decrement')
      await ask('Saturation', 'decrement')

      expect(onChangeEnd.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 50%, 48%, 1)',
      )
      expect(onChange).toHaveBeenCalledTimes(4)
      expect(onChangeEnd).toHaveBeenCalledTimes(4)

      await ask('Lightness', 'increment')

      expect(
        screen.getByRole('slider', { name: 'Lightness' }),
      ).toHaveAccessibilityValue({ now: 49 })
    })

    it('steps by the channel’s own step', async () => {
      await render(
        <ColorArea
          defaultValue="rgba(0, 170, 255, 0.6)"
          xChannel="red"
          yChannel="alpha"
        />,
      )

      await ask('Alpha', 'increment')
      await ask('Red', 'increment')

      expect(
        screen.getByRole('slider', { name: 'Alpha' }),
      ).toHaveAccessibilityValue({ now: 0.61 })
      expect(
        screen.getByRole('slider', { name: 'Red' }),
      ).toHaveAccessibilityValue({ now: 1 })
    })

    it('steps alpha by its own step across the plane too', async () => {
      await render(
        <ColorArea
          defaultValue="rgba(0, 170, 255, 0.6)"
          xChannel="alpha"
          yChannel="red"
        />,
      )

      await ask('Alpha', 'increment')

      expect(
        screen.getByRole('slider', { name: 'Alpha' }),
      ).toHaveAccessibilityValue({ now: 0.61 })

      await ask('Alpha', 'decrement')
      await ask('Alpha', 'decrement')

      expect(
        screen.getByRole('slider', { name: 'Alpha' }),
      ).toHaveAccessibilityValue({ now: 0.59 })
    })
  })

  describe('its state', () => {
    it('sets both channels where a press lands', async () => {
      const onChangeEnd = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChangeEnd={onChangeEnd}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      await tap(50, 150)

      expect(onChangeEnd).toHaveBeenCalledTimes(1)
      expect(onChangeEnd.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 25%, 25%, 1)',
      )
      expect(placeOf()).toMatchObject({ x: 50, y: 150 })
    })

    it('follows a drag across both axes, and ends the change once it lets go', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      const onChangeEnd = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      await drag([20, 180], [100, 100], [180, 20])

      expect(
        onChange.mock.calls.map(([value]) => [
          value.getChannelValue('saturation'),
          value.getChannelValue('lightness'),
        ]),
      ).toStrictEqual([
        [10, 10],
        [50, 50],
        [90, 90],
      ])
      expect(onChangeEnd).toHaveBeenCalledTimes(1)
      expect(onChangeEnd.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 90%, 90%, 1)',
      )
    })

    it('clamps a drag past an edge to the channel’s end', async () => {
      const onChangeEnd = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChangeEnd={onChangeEnd}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      await drag([100, 100], [260, -40])

      expect(onChangeEnd.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 100%, 100%, 1)',
      )
    })

    it('reads a press from the right under a right-to-left layout', async () => {
      jest.replaceProperty(I18nManager, 'isRTL', true)
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      await tap(50, 100)

      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 75 })
    })

    it('reads a press against the plane’s own height', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut(SIDE, 2 * SIDE)

      await tap(100, 300)

      expect(
        screen.getByRole('slider', { name: 'Lightness' }),
      ).toHaveAccessibilityValue({ now: 25 })
    })

    it('tells a drag from a press by Gesture Handler’s own distance', async () => {
      await render(<ColorArea defaultValue={BLUE} testID={TEST_ID} />)

      expect(getByGestureTestId(`${TEST_ID}-pan`).config).toMatchObject({
        minDist: 10,
      })
      expect(getByGestureTestId(`${TEST_ID}-tap`).config).toMatchObject({
        maxDist: 10,
      })
    })

    it('takes nothing before the plane has a size', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChange={onChange}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      await tap(50, 50)
      await layOut(SIDE, 0)
      await tap(50, 50)

      expect(onChange).not.toHaveBeenCalled()
    })

    it('follows a value the call site holds', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      const { rerender } = await render(
        <ColorArea
          onChange={onChange}
          value={MIDDLE}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      await ask('Saturation', 'increment')

      expect(onChange).toHaveBeenCalledTimes(1)
      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 50 })

      await rerender(
        <ColorArea
          onChange={onChange}
          value={parseColor('hsl(200, 20%, 50%)')}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )

      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 20 })
    })

    it('fades the plane and the handle while disabled, and takes nothing', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={MIDDLE}
          isDisabled
          onChange={onChange}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      // As one layer, so the plane does not show through the handle, which
      // reaches half the handle's 48dp frame past the plane, so the layer
      // does not cut the handle at an edge.
      expect(styleOf(fadeLayer())).toMatchObject({
        bottom: -24,
        end: -24,
        opacity: stateLayerOpacity.disabledContent,
        start: -24,
        top: -24,
      })
      expect(fadeLayer().props.needsOffscreenAlphaCompositing).toBe(true)
      expect(styleOf(inset())).toMatchObject({
        bottom: 24,
        end: 24,
        start: 24,
        top: 24,
      })
      expect(screen.getByRole('slider', { name: 'Saturation' })).toBeDisabled()
      expect(screen.getByRole('slider', { name: 'Lightness' })).toBeDisabled()
      expect(getByGestureTestId(`${TEST_ID}-pan`).config).toMatchObject({
        enabled: false,
      })
      expect(getByGestureTestId(`${TEST_ID}-tap`).config).toMatchObject({
        enabled: false,
      })

      await ask('Saturation', 'increment')
      await ask('Lightness', 'decrement')

      expect(onChange).not.toHaveBeenCalled()
    })
  })

  // The drag runs on the UI thread, so the handle follows the finger while
  // the JavaScript thread is busy, as a heavy `onChange` keeps it, and React's
  // state catches up once that thread is free.
  describe('on the UI thread', () => {
    it('follows the finger while the JavaScript thread is busy', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChange={onChange}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(20, 180)
      await held.move(100, 100)
      await held.move(160, 40)

      expect(placeOf().x).toBe(160)
      expect(placeOf().y).toBeCloseTo(40, 6)
      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 100 })
      expect(onChange).not.toHaveBeenCalled()

      // Let go before the JavaScript thread is free: the handle stays where
      // the finger left it rather than going back to the old colour.
      await held.end(160, 40)
      expect(placeOf().x).toBe(160)
      expect(placeOf().y).toBeCloseTo(40, 6)

      const waiting = mockHeld
      mockHeld = undefined
      await act(() => {
        for (const run of waiting) {
          run()
        }
      })
      await advance()

      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 80 })
      expect(
        screen.getByRole('slider', { name: 'Lightness' }),
      ).toHaveAccessibilityValue({ now: 80 })
      expect(onChange.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 80%, 80%, 1)',
      )
      expect(placeOf().x).toBe(160)
      expect(placeOf().y).toBeCloseTo(40, 6)
    })

    it('lands on a whole step of each channel, as React Stately does', async () => {
      await render(
        <ColorArea
          defaultValue="rgba(0, 170, 255, 0.6)"
          testID={TEST_ID}
          xChannel="red"
          yChannel="alpha"
        />,
      )
      await layOut()

      // 51.3dp across is red 65.4, which lands on 65; 77.3dp down is alpha
      // 0.6135, which lands on 0.61.
      await tap(51.3, 77.3)

      expect(placeOf().x).toBeCloseTo((65 / 255) * SIDE, 6)
      expect(placeOf().y).toBeCloseTo((1 - 0.61) * SIDE, 6)
      expect(
        screen.getByRole('slider', { name: 'Red' }),
      ).toHaveAccessibilityValue({ now: 65 })
      expect(
        screen.getByRole('slider', { name: 'Alpha' }),
      ).toHaveAccessibilityValue({ now: 0.61 })
    })

    it('hands the JavaScript thread a move only when it lands on another step', async () => {
      await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(100, 100)
      await held.move(100.4, 100.4)
      await held.move(100.8, 99.2)
      await held.move(120, 100)

      // The hold of the plane with its first place, then one move, to 60%:
      // the moves that stayed on 50% hand nothing over.
      expect(mockHeld).toHaveLength(2)
      expect(placeOf()).toMatchObject({ x: 120, y: 100 })
      await held.end(120, 100)
    })

    it('keeps one move in flight, and hands over only the latest place once it has run', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChange={onChange}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(20, 180)
      await held.move(60, 140)
      await held.move(100, 100)
      await held.move(160, 40)

      // The hold of the plane and the first move: the two places after it
      // wait on the UI thread rather than in the JavaScript thread's queue.
      expect(mockHeld).toHaveLength(2)
      expect(placeOf().x).toBe(160)

      // Once the move has run, the UI thread hands over the latest place
      // alone, and nothing after it.
      await free()
      expect(mockHeld).toHaveLength(1)
      await free()
      expect(mockHeld).toHaveLength(0)

      expect(
        onChange.mock.calls.map(([color]) => color.toString('css')),
      ).toEqual([
        'hsla(200, 10%, 10%, 1)',
        'hsla(200, 30%, 30%, 1)',
        'hsla(200, 80%, 80%, 1)',
      ])

      // The next move is handed over at once, as nothing is in flight.
      await held.move(180, 20)
      expect(mockHeld).toHaveLength(1)
      await held.end(180, 20)
    })

    it('ends the change on the place the finger left, while a move is in flight', async () => {
      const onChange = jest.fn<(value: Color) => void>()
      const onChangeEnd = jest.fn<(value: Color) => void>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          onChange={onChange}
          onChangeEnd={onChangeEnd}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      const held = heldDrag()
      await held.begin(20, 180)
      await held.move(60, 140)
      await held.move(160, 40)
      await held.end(160, 40)

      await free()
      await free()
      mockHeld = undefined

      expect(onChangeEnd).toHaveBeenCalledTimes(1)
      expect(onChangeEnd.mock.calls[0]?.[0].toString('css')).toBe(
        'hsla(200, 80%, 80%, 1)',
      )
      expect(onChange.mock.calls.at(-1)?.[0].toString('css')).toBe(
        'hsla(200, 80%, 80%, 1)',
      )
      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 80 })
      expect(placeOf().x).toBe(160)
    })

    it('keeps a tap’s place across a render before the JavaScript thread takes it', async () => {
      const { rerender } = await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      await tap(160, 40)
      expect(placeOf().x).toBe(160)

      // A render while the tap waits writes nothing back over it.
      await rerender(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await advance()
      expect(placeOf().x).toBe(160)
      expect(placeOf().y).toBeCloseTo(40, 6)

      await free()
      mockHeld = undefined

      expect(
        screen.getByRole('slider', { name: 'Saturation' }),
      ).toHaveAccessibilityValue({ now: 80 })
      expect(placeOf().x).toBe(160)

      // Once it has, a colour set any other way moves the handle again.
      await ask('Saturation', 'decrement')
      await advance()
      expect(placeOf().x).toBeCloseTo(0.79 * SIDE, 6)
    })

    it('keeps a tap’s place when the pan it beat lets go', async () => {
      const { rerender } = await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      await tap(160, 40)

      // The pan the tap beat begins and fails, and lets go of nothing.
      const { handlerTag } = getByGestureTestId(`${TEST_ID}-pan`)
      for (const [oldState, state] of [
        [State.UNDETERMINED, State.BEGAN],
        [State.BEGAN, State.FAILED],
      ]) {
        // oxlint-disable-next-line no-await-in-loop -- each state is an act of its own, and two acts may not overlap
        await act(() => {
          DeviceEventEmitter.emit('onGestureHandlerStateChange', {
            handlerTag,
            oldState,
            state,
            x: 160,
            y: 40,
          })
        })
      }
      await rerender(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await advance()

      expect(placeOf().x).toBe(160)
      expect(placeOf().y).toBeCloseTo(40, 6)
    })

    it('keeps a drag’s hold when the tap before it runs late', async () => {
      const { rerender } = await render(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      mockHeld = []
      await tap(160, 40)
      await heldDrag().begin(40, 40)

      // The JavaScript thread takes the tap, and renders it, before the
      // drag's hold reaches it: the handle stays with the drag.
      // The tap's jump is held first, the drag's grab after it.
      expect(mockHeld).toHaveLength(2)
      const [jump] = mockHeld
      await act(() => {
        jump()
      })
      await advance()
      await rerender(
        <ColorArea
          defaultValue={BLUE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await advance()

      expect(placeOf().x).toBe(40)
    })

    it('runs its callbacks on the UI thread', async () => {
      await render(<ColorArea defaultValue={BLUE} testID={TEST_ID} />)

      expect(getByGestureTestId(`${TEST_ID}-pan`).config.runOnJS).not.toBe(true)
      expect(getByGestureTestId(`${TEST_ID}-tap`).config.runOnJS).not.toBe(true)
    })

    it('moves the handle for a colour set any other way', async () => {
      await render(
        <ColorArea
          defaultValue={MIDDLE}
          testID={TEST_ID}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      await ask('Saturation', 'increment')
      await ask('Lightness', 'decrement')
      await advance()

      expect(placeOf().x).toBeCloseTo(0.51 * SIDE, 6)
      expect(placeOf().y).toBeCloseTo(0.51 * SIDE, 6)
    })

    it('moves the handle for a value the call site holds', async () => {
      const { rerender } = await render(
        <ColorArea
          testID={TEST_ID}
          value={MIDDLE}
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await layOut()

      expect(placeOf().x).toBeCloseTo(0.5 * SIDE, 6)
      expect(placeOf().y).toBeCloseTo(0.5 * SIDE, 6)

      await rerender(
        <ColorArea
          testID={TEST_ID}
          value="hsl(200, 20%, 70%)"
          xChannel="saturation"
          yChannel="lightness"
        />,
      )
      await advance()

      expect(placeOf().x).toBeCloseTo(0.2 * SIDE, 6)
      expect(placeOf().y).toBeCloseTo(0.3 * SIDE, 6)
    })
  })

  describe('the call site', () => {
    it('lands style, ref and testID on the square, whose width style sets', async () => {
      const ref = createRef<ComponentRef<typeof View>>()
      await render(
        <ColorArea
          defaultValue={BLUE}
          ref={ref}
          style={NARROW}
          testID={TEST_ID}
        />,
      )

      expect(styleOf(screen.getByTestId(TEST_ID))).toMatchObject({
        aspectRatio: 1,
        width: 160,
      })
      expect(ref.current).not.toBeNull()
    })
  })
})
