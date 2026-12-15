import type { StyleProp, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { Platform, Pressable, StyleSheet, Text } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { PressFeedbackOptions } from '.'

import { hitSlop, usePressFeedback } from '.'
import { scopeFor } from '../theme/scope'

// What the next control the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// The props each animated style writes to its view, one list of names a
// write, as Reanimated hands them to the view on a device.
const mockWrites: string[][] = []

jest.mock('react-native-reanimated/lib/module/updateProps', () => {
  const actual = jest.requireActual<{
    updateProps: (...values: [unknown, object, ...unknown[]]) => void
  }>('react-native-reanimated/lib/module/updateProps')

  return {
    ...actual,
    updateProps: (...values: [unknown, object, ...unknown[]]) => {
      mockWrites.push(Object.keys(values[1]))
      actual.updateProps(...values)
    },
  }
})

// A part of a control its layer is drawn on, the size of a navigation
// destination's indicator.
const AREA = { height: 32, width: 56 }

const COLOR = '#1d1b20'
const PRESSED_COLOR = '#6750a4'
const CORNERS = { borderRadius: 12 }

const { theme } = scopeFor('light', {})
const { motion, spacing, stateLayerOpacity } = theme

type Options = Partial<Omit<PressFeedbackOptions, 'color'>>

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// A bare control, drawn the way every component draws its feedback.
function Control(options: Options) {
  const feedback = usePressFeedback({ color: COLOR, ...options })

  return (
    <Pressable {...feedback.handlers} style={feedback.ring} testID="control">
      {feedback.layer}
    </Pressable>
  )
}

function control() {
  return screen.getByTestId('control')
}

// The circle the ripple draws on the surface: its centre and its diameter,
// from the side it is laid out at and the transform that moves and scales it
// about its own centre.
function drawnDisc(): { diameter: number; x: number; y: number } {
  const style = rippleStyle()
  const side = numberOf(style.width)
  const steps: unknown[] = Array.isArray(style.transform) ? style.transform : []
  const step = (name: string) => {
    const found: unknown = steps
      .flatMap((each) =>
        typeof each === 'object' && each !== null ? Object.entries(each) : [],
      )
      .find(([key]) => key === name)?.[1]

    return numberOf(found)
  }

  return {
    diameter: side * step('scale'),
    x: step('translateX') + side / 2,
    y: step('translateY') + side / 2,
  }
}

function drawnRipple() {
  const drawn = parts().ripple
  if (drawn === undefined) {
    throw new Error('expected a ripple to be drawn')
  }
  return drawn
}

function expectDisc(expected: { diameter: number; x: number; y: number }) {
  const drawn = drawnDisc()

  expect(drawn.x).toBeCloseTo(expected.x)
  expect(drawn.y).toBeCloseTo(expected.y)
  expect(drawn.diameter).toBeCloseTo(expected.diameter)
}

function layerOpacity() {
  return styleOf(parts().layer).opacity
}

function numberOf(value: unknown): number {
  if (typeof value !== 'number') {
    throw new TypeError(`expected a number, not ${String(value)}`)
  }
  return value
}

// The surface the feedback draws in, and the layer and, while one is drawn,
// the ripple inside it.
function parts() {
  const surface = control().children.at(0)
  if (surface === undefined || typeof surface === 'string') {
    throw new TypeError('expected the feedback to be a view')
  }
  const layer = surface.children.at(0)
  const ripple = surface.children.at(1)
  if (
    layer === undefined ||
    typeof layer === 'string' ||
    typeof ripple === 'string'
  ) {
    throw new TypeError('expected the layer and the ripple to be views')
  }
  return { layer, ripple, surface }
}

// A press at a point on the page, on a control measured at another. A control
// 100 by 40 whose corner is at (10, 20), pressed at (30, 30), is pressed 20
// in and 10 down.
function pressAt(pageX?: number, pageY?: number) {
  return {
    currentTarget: {
      measure: (
        callback: (
          ...values: [number, number, number, number, number, number]
        ) => void,
      ) => {
        callback(0, 0, 100, 40, 10, 20)
      },
    },
    nativeEvent: { pageX, pageY },
  }
}

// A control that writes the states the feedback reports into its own text,
// as `hovered pressed`.
function Reporter(options: Options) {
  const feedback = usePressFeedback({ color: COLOR, ...options })

  return (
    <Pressable {...feedback.handlers} testID="control">
      <Text>{`${String(feedback.hovered)} ${String(feedback.pressed)}`}</Text>
    </Pressable>
  )
}

// The ripple's style as the animation leaves it, over its static one.
function rippleStyle(): ViewStyle {
  return { ...styleOf(drawnRipple()), ...getAnimatedStyle(drawnRipple()) }
}

function styleOf(element: {
  props: { style?: StyleProp<ViewStyle> }
}): ViewStyle {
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

describe('hitSlop', () => {
  it('brings a 32dp control up to a 48dp target', () => {
    expect(hitSlop(32, 32)).toEqual({ bottom: 8, left: 8, right: 8, top: 8 })
  })

  it('adds nothing to a 48dp control', () => {
    expect(hitSlop(48, 48)).toBeUndefined()
  })

  it('takes a control with no width as wide enough', () => {
    expect(hitSlop(40)).toEqual({ bottom: 4, left: 0, right: 0, top: 4 })
  })
})

describe('the state layer', () => {
  it('draws the hover opacity while a pointer is over the control', async () => {
    await render(<Control />)

    await fireEvent(control(), 'hoverIn', {})
    expect(styleOf(parts().layer)).toMatchObject({
      backgroundColor: COLOR,
      opacity: stateLayerOpacity.hover,
    })

    await fireEvent(control(), 'hoverOut', {})
    expect(layerOpacity()).toBe(0)
  })

  it('draws the focus opacity while the ring shows', async () => {
    await render(<Control />)

    await fireEvent(control(), 'focus', {})
    expect(layerOpacity()).toBe(stateLayerOpacity.focus)

    await fireEvent(control(), 'blur', {})
    expect(layerOpacity()).toBe(0)
  })

  // A press is one layer: the ripple at the pressed opacity, over the control
  // at rest, with neither hover nor focus under it.
  it('stays at rest under the ripple while a pointer presses, over hover and focus', async () => {
    await render(<Control />)

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'focus', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await advance(105)

    expect(layerOpacity()).toBe(0)
    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(
      stateLayerOpacity.pressed,
    )

    await fireEvent(control(), 'pressOut', {})
    expect(layerOpacity()).toBe(stateLayerOpacity.focus)
  })

  it('draws the pressed opacity over hover and focus with the ripple off', async () => {
    await render(<Control disableRipple />)

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'focus', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(layerOpacity()).toBe(stateLayerOpacity.pressed)

    await fireEvent(control(), 'pressOut', {})
    expect(layerOpacity()).toBe(stateLayerOpacity.focus)
  })

  it('takes the pressed colour while pressed, and its own colour otherwise', async () => {
    await render(<Control disableRipple pressedColor={PRESSED_COLOR} />)

    await fireEvent(control(), 'hoverIn', {})
    expect(styleOf(parts().layer).backgroundColor).toBe(COLOR)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(styleOf(parts().layer).backgroundColor).toBe(PRESSED_COLOR)

    await fireEvent(control(), 'pressOut', {})
    expect(styleOf(parts().layer).backgroundColor).toBe(COLOR)
  })

  it('draws nothing on a disabled control', async () => {
    await render(<Control disabled />)

    await fireEvent(control(), 'hoverIn', {})
    expect(layerOpacity()).toBe(0)
  })

  it('draws no hover or press on a pending control, and keeps focus', async () => {
    await render(<Control pending />)

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(layerOpacity()).toBe(0)
    expect(parts().ripple).toBeUndefined()

    await fireEvent(control(), 'pressOut', {})
    await fireEvent(control(), 'focus', {})
    expect(layerOpacity()).toBe(stateLayerOpacity.focus)
    expect(styleOf(control()).outlineWidth).toBe(2)
  })

  it('clips to the corners it is given', async () => {
    await render(<Control corners={CORNERS} />)

    expect(styleOf(parts().surface)).toMatchObject({
      borderRadius: 12,
      overflow: 'hidden',
    })
  })
})

describe('the focus ring', () => {
  it('shows when focus arrives from a key', async () => {
    await render(<Control />)

    await fireEvent(control(), 'focus', {})

    expect(styleOf(control())).toMatchObject({
      outlineColor: theme.colors.primary,
      outlineOffset: 2,
      outlineStyle: 'solid',
      outlineWidth: 2,
    })

    await fireEvent(control(), 'blur', {})
    expect(styleOf(control()).outlineWidth).toBeUndefined()
  })

  it('does not show when focus arrives with a press', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await fireEvent(control(), 'focus', {})
    await fireEvent(control(), 'pressOut', {})

    expect(styleOf(control()).outlineWidth).toBeUndefined()
    expect(layerOpacity()).toBe(0)
  })

  it('shows for a key once a touch that focused nothing has ended', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await fireEvent(control(), 'pressOut', {})
    await fireEvent(control(), 'focus', {})

    expect(styleOf(control()).outlineWidth).toBe(2)
  })

  // React Native Web focuses a control as the mouse goes down, before its
  // press begins, so on web the ring follows the browser's `:focus-visible`.
  it('follows the browser on web, showing for focus from a key alone', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    const visible = jest.fn(() => false)
    await render(<Control />)

    await fireEvent(control(), 'focus', {
      currentTarget: { matches: visible },
    })

    expect(visible).toHaveBeenCalledWith(':focus-visible')
    expect(styleOf(control()).outlineWidth).toBeUndefined()
    expect(layerOpacity()).toBe(0)

    await fireEvent(control(), 'blur', {})
    visible.mockReturnValue(true)
    await fireEvent(control(), 'focus', {
      currentTarget: { matches: visible },
    })

    expect(styleOf(control()).outlineWidth).toBe(2)
    expect(layerOpacity()).toBe(stateLayerOpacity.focus)
  })

  it('reads no selector off a device, where a press decides', async () => {
    const visible = jest.fn(() => true)
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await fireEvent(control(), 'focus', {
      currentTarget: { matches: visible },
    })

    expect(visible).not.toHaveBeenCalled()
    expect(styleOf(control()).outlineWidth).toBeUndefined()
  })

  it('does not show on a disabled control', async () => {
    await render(<Control disabled />)

    await fireEvent(control(), 'focus', {})

    expect(styleOf(control()).outlineWidth).toBeUndefined()
  })
})

describe('the ripple', () => {
  // A fifth of the control's longer side, and its diagonal and `spacing.sm`.
  const initial = 20
  const covering = Math.hypot(100, 40) + spacing.sm

  it('starts at the press point and grows to cover the control', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    // The style follows the animation on the next frame.
    await advance(0)

    expectDisc({ diameter: initial, x: 20, y: 10 })

    // The standard easing has covered more than half the way by half the
    // time.
    await advance(motion.durationLong1 / 2)

    expect(drawnDisc().x).toBeGreaterThan(35)

    await advance(motion.durationLong1 / 2)

    expectDisc({ diameter: covering, x: 50, y: 20 })
    expect(rippleStyle()).toMatchObject({
      backgroundColor: COLOR,
      borderRadius: covering / 2,
      opacity: stateLayerOpacity.pressed,
    })
  })

  // A frame that wrote a layout prop would go through a commit of the view
  // tree, which Reanimated holds back while React commits a screen.
  it('writes only its transform and opacity as it grows and fades', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    // The press lays the disc out at its full size, once.
    await advance(0)
    mockWrites.length = 0

    await advance(motion.durationLong1)
    await fireEvent(control(), 'pressOut', {})
    await advance(motion.durationMedium1 + 375)

    const written = new Set(mockWrites.flat())
    expect(mockWrites.length).toBeGreaterThan(10)
    expect([...written].sort()).toEqual(['opacity', 'transform'])
  })

  it('grows from the centre of a disc wherever the press lands, measuring nothing', async () => {
    const disc = 40
    const measure = jest.fn()
    await render(<Control disc={disc} pressedColor={PRESSED_COLOR} />)

    await fireEvent(control(), 'pressIn', {
      currentTarget: { measure },
      nativeEvent: { pageX: 300, pageY: 30 },
    })
    await advance(0)

    expect(measure).not.toHaveBeenCalled()
    expectDisc({ diameter: disc * 0.2, x: disc / 2, y: disc / 2 })
    expect(rippleStyle().backgroundColor).toBe(PRESSED_COLOR)

    await advance(motion.durationLong1)

    expectDisc({
      diameter: Math.hypot(disc, disc) + spacing.sm,
      x: disc / 2,
      y: disc / 2,
    })
  })

  it('grows from the centre of an area wherever the press lands, measuring nothing', async () => {
    const measure = jest.fn()
    await render(<Control area={AREA} />)

    await fireEvent(control(), 'pressIn', {
      currentTarget: { measure },
      nativeEvent: { pageX: 300, pageY: 30 },
    })
    await advance(motion.durationLong1)

    expect(measure).not.toHaveBeenCalled()
    expectDisc({
      diameter: Math.hypot(AREA.width, AREA.height) + spacing.sm,
      x: AREA.width / 2,
      y: AREA.height / 2,
    })
  })

  // A press with no point is a key's. The ripple answers it only once the
  // key is released, so the pressed layer marks it while the key is down.
  it('waits for a key to be released, the pressed layer marking it meanwhile', async () => {
    await render(<Control pressedColor={PRESSED_COLOR} />)

    await fireEvent(control(), 'pressIn', pressAt())
    await advance(motion.durationMedium1)

    expect(styleOf(parts().layer)).toMatchObject({
      backgroundColor: PRESSED_COLOR,
      opacity: stateLayerOpacity.pressed,
    })
    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(0)
  })

  it('plays the whole ripple from the centre once a key is released', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt())
    await fireEvent(control(), 'pressOut', {})
    await advance(0)

    expect(layerOpacity()).toBe(0)
    expectDisc({ diameter: initial, x: 50, y: 20 })

    await advance(105)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(
      stateLayerOpacity.pressed,
    )

    await advance(motion.durationMedium1 + 375)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(0)
  })

  it('plays the ripple of a key released before the control is measured', async () => {
    let measured: (() => void) | undefined
    await render(<Control />)

    await fireEvent(control(), 'pressIn', {
      currentTarget: {
        measure: (
          callback: (
            ...values: [number, number, number, number, number, number]
          ) => void,
        ) => {
          measured = () => {
            callback(0, 0, 100, 40, 10, 20)
          }
        },
      },
      nativeEvent: {},
    })
    await fireEvent(control(), 'pressOut', {})
    await act(() => {
      measured?.()
    })
    await advance(105)

    expect(getAnimatedStyle(drawnRipple())).toMatchObject({
      opacity: stateLayerOpacity.pressed,
    })

    await advance(motion.durationMedium1 + 375)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(0)
  })

  it('fades once the press ends, after showing for the least it may', async () => {
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await advance(50)
    await fireEvent(control(), 'pressOut', {})
    await advance(motion.durationMedium1 - 50 - 1)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(
      stateLayerOpacity.pressed,
    )

    await advance(375 + 1)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(0)
  })

  it('is drawn whole for a press that ends before the control is measured', async () => {
    let measured: (() => void) | undefined
    await render(<Control />)

    await fireEvent(control(), 'pressIn', {
      currentTarget: {
        measure: (
          callback: (
            ...values: [number, number, number, number, number, number]
          ) => void,
        ) => {
          measured = () => {
            callback(0, 0, 100, 40, 10, 20)
          }
        },
      },
      nativeEvent: { pageX: 30, pageY: 30 },
    })
    await fireEvent(control(), 'pressOut', {})
    await act(() => {
      measured?.()
    })
    await advance(105)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(
      stateLayerOpacity.pressed,
    )

    await advance(motion.durationMedium1 + 375)

    expect(getAnimatedStyle(drawnRipple()).opacity).toBe(0)
  })

  it('is not drawn under reduced motion, where the layer marks the press', async () => {
    mockReducedMotion = true
    await render(<Control />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))

    expect(parts().ripple).toBeUndefined()
    expect(layerOpacity()).toBe(stateLayerOpacity.pressed)
  })

  it('is not drawn when turned off, and leaves the layer', async () => {
    await render(<Control disableRipple />)

    await fireEvent(control(), 'pressIn', pressAt(30, 30))

    expect(parts().ripple).toBeUndefined()
    expect(layerOpacity()).toBe(stateLayerOpacity.pressed)
  })
})

describe('the states', () => {
  it('report a pointer over the control and a press on it', async () => {
    await render(<Reporter />)
    expect(screen.getByText('false false')).toBeTruthy()

    await fireEvent(control(), 'hoverIn', {})
    expect(screen.getByText('true false')).toBeTruthy()

    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(screen.getByText('true true')).toBeTruthy()

    await fireEvent(control(), 'pressOut', {})
    await fireEvent(control(), 'hoverOut', {})
    expect(screen.getByText('false false')).toBeTruthy()
  })

  it('report neither on a disabled control', async () => {
    await render(<Reporter disabled />)

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(screen.getByText('false false')).toBeTruthy()
  })
  it('report neither on a pending control', async () => {
    await render(<Reporter pending />)

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    expect(screen.getByText('false false')).toBeTruthy()
  })
})

describe('the handlers', () => {
  it('call the ones the control was given', async () => {
    const calls: string[] = []
    const record = (name: string) => () => {
      calls.push(name)
    }
    await render(
      <Control
        onBlur={record('blur')}
        onFocus={record('focus')}
        onHoverIn={record('hoverIn')}
        onHoverOut={record('hoverOut')}
        onPressIn={record('pressIn')}
        onPressOut={record('pressOut')}
      />,
    )

    await fireEvent(control(), 'hoverIn', {})
    await fireEvent(control(), 'hoverOut', {})
    await fireEvent(control(), 'focus', {})
    await fireEvent(control(), 'blur', {})
    await fireEvent(control(), 'pressIn', pressAt(30, 30))
    await fireEvent(control(), 'pressOut', {})

    expect(calls).toEqual([
      'hoverIn',
      'hoverOut',
      'focus',
      'blur',
      'pressIn',
      'pressOut',
    ])
  })
})
