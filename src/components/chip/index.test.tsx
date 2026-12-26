import type { ComponentRef, ReactElement } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'
import type { TestInstance, TestNode } from 'test-renderer'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { checkPath } from '@kanso-labs/kanso-ui-core/glyphs'
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createRef } from 'react'
import { I18nManager, StyleSheet, Text, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { ChipProps } from '.'

import { Chip } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { ThemeScope } from '../../theme-scope'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'
import { Dialog } from '../dialog'
import { Popover } from '../popover'
import { Sheet } from '../sheet'

// What the next chip the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const {
  colors,
  motion,
  radii,
  sizing,
  spacing,
  stateLayerOpacity,
  typography,
} = theme

const DISABLED_CONTAINER = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContainer,
)
const DISABLED_CONTENT = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContent,
)

// The transparent colours the chip eases through: ink at no opacity, for the
// fill and for a selected disabled chip's edge.
const NO_FILL = withOpacity(colors.ink, 0)
const NO_RULE = withOpacity(colors.ink, 0)

const CALL_SITE = { marginTop: 4 }

// A press with no point on the page, on a control that measures nothing, so
// the ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// What each kind of chip draws at rest: its fill, its rule and its label.
// None casts a shadow.
const PAINTS: readonly (readonly [
  string,
  ChipProps,
  {
    readonly fill: string
    readonly label: string
    readonly rule: string
  },
])[] = [
  [
    'an unselected filter chip',
    { children: 'Label' },
    { fill: NO_FILL, label: colors.ink, rule: colors.outline },
  ],
  [
    'a selected filter chip',
    { children: 'Label', defaultSelected: true },
    { fill: colors.ink, label: colors.onInk, rule: colors.ink },
  ],
  [
    'an assist chip',
    { children: 'Label', variant: 'assist' },
    { fill: NO_FILL, label: colors.ink, rule: colors.outline },
  ],
  [
    'a disabled chip',
    { children: 'Label', isDisabled: true },
    { fill: NO_FILL, label: DISABLED_CONTENT, rule: DISABLED_CONTAINER },
  ],
  [
    'a disabled selected chip',
    { children: 'Label', defaultSelected: true, isDisabled: true },
    { fill: DISABLED_CONTAINER, label: DISABLED_CONTENT, rule: NO_RULE },
  ],
  [
    'a disabled assist chip',
    { children: 'Label', isDisabled: true, variant: 'assist' },
    { fill: NO_FILL, label: DISABLED_CONTENT, rule: DISABLED_CONTAINER },
  ],
]

// The state layer's colour over each container: the label's, ink over the
// outline and on ink over the selected fill.
const LAYERS: readonly (readonly [string, Partial<ChipProps>, string])[] = [
  ['an unselected chip', {}, colors.ink],
  ['a selected chip', { defaultSelected: true }, colors.onInk],
]

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The colour a bare chip's check is drawn in, inside the view that fades it.
function checkColor(): unknown {
  return child(child(glyph().children.at(0)).children.at(0)).props.color
}

// How opaque a bare chip's check is, or nothing before it is first drawn, and
// how far its label is drawn from where the check leaves it.
function checkNow() {
  const check = glyph().children.at(0)
  const { transform } = getAnimatedStyle(label())
  const shift = /"translateX":(-?[\d.]+)/.exec(JSON.stringify(transform))

  return {
    opacity:
      check === undefined ? undefined : getAnimatedStyle(child(check)).opacity,
    shift: shift === null ? undefined : Number(shift[1]),
  }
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

function chip() {
  return screen.getByTestId('chip')
}

// The chip's fill, rule and label as they stand.
function colorsNow() {
  const container = getAnimatedStyle(chip())
  const text = getAnimatedStyle(label())
  return {
    fill: same(container.backgroundColor),
    label: same('color' in text ? text.color : undefined),
    rule: same(container.borderColor),
  }
}

// The slot before the label, while one is drawn.
function glyph() {
  return child(chip().children.at(1))
}

// An icon of the app's own, which writes the colour and size its slot hands
// it, as `colour size`.
function IconProbe() {
  const { color, size } = useIconStyle()

  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

// Hoisted so it is one stable element per render, which is what react-perf's
// no-jsx-as-prop is after.
const ICON = <IconProbe />

function label() {
  return screen.getByText('Label')
}

// The state layer, under the surface the press feedback draws first.
function layer() {
  return child(child(chip().children.at(0)).children.at(0))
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
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle | ViewStyle {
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

describe('Chip', () => {
  it('is a button named by its label', async () => {
    await render(<Chip>Label</Chip>)

    expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
  })

  it.each(['assist', 'suggestion'] as const)(
    'is a button named by its label as an %s chip',
    async (variant) => {
      // The suggestion chip is deprecated, and warns once in development.
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(<Chip variant={variant}>Label</Chip>)

      expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
    },
  )

  it('calls onPress when pressed', async () => {
    const onPress = jest.fn()
    await render(
      <Chip onPress={onPress} variant="assist">
        Label
      </Chip>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('is disabled, and takes no press, given isDisabled', async () => {
    const onChange = jest.fn()
    const onPress = jest.fn()
    await render(
      <Chip isDisabled onChange={onChange} onPress={onPress}>
        Label
      </Chip>,
    )

    const disabled = screen.getByRole('button', {
      disabled: true,
      name: 'Label',
    })
    await fireEvent.press(disabled)

    expect(onPress).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(disabled).not.toBeSelected()
  })

  it('puts the style, ref and testID on the pressable', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <Chip ref={ref} style={CALL_SITE} testID="chip">
        Label
      </Chip>,
    )

    expect(styleOf(chip())).toMatchObject(CALL_SITE)
    // The pressable's own view, which Reanimated's wrapper hands the ref on
    // to, rather than the wrapper.
    expect(typeof ref.current?.measure).toBe('function')
  })

  it('passes the rest of its props to the pressable', async () => {
    await render(
      <Chip aria-label="Name" testID="chip">
        Label
      </Chip>,
    )

    expect(screen.getByRole('button', { name: 'Name' })).toBe(chip())
  })
})

describe('the trigger', () => {
  it.each([
    [
      'Dialog',
      (trigger: ReactElement) => (
        <Dialog>
          {trigger}
          <Dialog.Content testID="panel">
            <Dialog.Body>Supporting text</Dialog.Body>
          </Dialog.Content>
        </Dialog>
      ),
    ],
    [
      'Popover',
      (trigger: ReactElement) => (
        <Popover>
          {trigger}
          <Popover.Content testID="panel">
            <Popover.Title>Headline</Popover.Title>
          </Popover.Content>
        </Popover>
      ),
    ],
    [
      'Sheet',
      (trigger: ReactElement) => (
        <Sheet>
          {trigger}
          <Sheet.Content testID="panel">
            <Sheet.Body>Supporting text</Sheet.Body>
          </Sheet.Content>
        </Sheet>
      ),
    ],
  ])('opens the %s it is placed in, as a Button does', async (_, around) => {
    const onPress = jest.fn()
    await render(
      <ThemeScope>
        {around(
          <Chip onPress={onPress} variant="assist">
            Label
          </Chip>,
        )}
      </ThemeScope>,
    )

    expect(screen.queryByTestId('panel')).toBe(null)

    await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

    expect(onPress).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('panel')).toBeTruthy()
  })
})

describe('the filter chip', () => {
  it('reports its state, and changes it when pressed', async () => {
    const onChange = jest.fn()
    await render(<Chip onChange={onChange}>Label</Chip>)

    const filter = screen.getByRole('button', { name: 'Label' })
    expect(filter).not.toBeSelected()

    await fireEvent.press(filter)

    expect(filter).toBeSelected()
    expect(onChange).toHaveBeenCalledWith(true)

    await fireEvent.press(filter)

    expect(filter).not.toBeSelected()
    expect(onChange).toHaveBeenLastCalledWith(false)
  })

  it('starts selected given defaultSelected', async () => {
    await render(<Chip defaultSelected>Label</Chip>)

    expect(screen.getByRole('button', { name: 'Label' })).toBeSelected()
  })

  it('calls onPress before onChange', async () => {
    const calls: string[] = []
    const onChange = jest.fn(() => {
      calls.push('change')
    })
    const onPress = jest.fn(() => {
      calls.push('press')
    })
    await render(
      <Chip onChange={onChange} onPress={onPress}>
        Label
      </Chip>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

    expect(calls).toEqual(['press', 'change'])
  })

  it('follows isSelected when the call site holds the state', async () => {
    const onChange = jest.fn()
    await render(
      <Chip isSelected onChange={onChange}>
        Label
      </Chip>,
    )

    const filter = screen.getByRole('button', { name: 'Label' })
    await fireEvent.press(filter)

    expect(onChange).toHaveBeenCalledWith(false)
    expect(filter).toBeSelected()
  })

  it('draws the check before its label once selected', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    expect(pathsIn(glyph())).toEqual([])

    await fireEvent.press(chip())

    expect(pathsIn(glyph())).toEqual([checkPath])
  })

  it('draws the check in place of its icon, in the label colour', async () => {
    await render(
      <Chip defaultSelected icon={ICON} testID="chip">
        Label
      </Chip>,
    )

    expect(screen.queryByTestId('icon')).toBeNull()
    expect(pathsIn(glyph())).toEqual([checkPath])
    const check = child(glyph().children.at(0))
    expect(check.props).toMatchObject({
      color: colors.onInk,
      height: 18,
      width: 18,
    })
  })

  // src/button's toggleState reports a device's selected state, which
  // VoiceOver and TalkBack read, and web's `aria-pressed` under React Native
  // Web; the suite runs as a device.
  it('reports its state as a device does, selected or not', async () => {
    await render(
      <>
        <Chip defaultSelected testID="chip">
          Label
        </Chip>
        <Chip testID="unselected">Unselected</Chip>
      </>,
    )

    expect(chip().props.accessibilityState).toMatchObject({ selected: true })
    expect(
      screen.getByTestId('unselected').props.accessibilityState,
    ).toMatchObject({ selected: false })
  })
})

describe('the action chips', () => {
  it.each(['assist', 'suggestion'] as const)(
    'never selects an %s chip',
    async (variant) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      const onPress = jest.fn()
      await render(
        <Chip onPress={onPress} testID="chip" variant={variant}>
          Label
        </Chip>,
      )

      await fireEvent.press(chip())

      expect(onPress).toHaveBeenCalledTimes(1)
      expect(chip()).not.toBeSelected()
      expect(chip().props).not.toMatchObject({
        accessibilityState: { selected: expect.any(Boolean) },
      })
    },
  )

  it('stays unselected given selected props past its types', async () => {
    const onChange = jest.fn()
    await render(
      // @ts-expect-error An action chip takes no selected state.
      <Chip defaultSelected onChange={onChange} testID="chip" variant="assist">
        Label
      </Chip>,
    )

    await fireEvent.press(chip())

    expect(chip()).not.toBeSelected()
    expect(onChange).not.toHaveBeenCalled()
    expect(chip().children).toHaveLength(2)
  })
})

describe('the colours', () => {
  it.each(PAINTS)('draws %s', async (_name, props, paint) => {
    await render(<Chip {...props} testID="chip" />)

    expect(colorsNow()).toEqual({
      fill: same(paint.fill),
      label: same(paint.label),
      rule: same(paint.rule),
    })
    expect(styleOf(chip()).boxShadow).toBeUndefined()
  })

  // Kanso's page says not to colour chips, so an icon takes the label's ink
  // rather than a product's accent.
  it("hands its icon the label's ink at 18dp", async () => {
    await render(<Chip icon={ICON}>Label</Chip>)

    expect(screen.getByTestId('icon')).toHaveTextContent(`${colors.ink} 18`)
  })

  it("hands its icon the label's ink on an assist chip", async () => {
    await render(
      <Chip icon={ICON} variant="assist">
        Label
      </Chip>,
    )

    expect(screen.getByTestId('icon')).toHaveTextContent(`${colors.ink} 18`)
  })

  it('hands its icon the disabled label colour while disabled', async () => {
    await render(
      <Chip icon={ICON} isDisabled>
        Label
      </Chip>,
    )

    expect(screen.getByTestId('icon')).toHaveTextContent(
      `${DISABLED_CONTENT} 18`,
    )
  })

  it('draws a disabled check in the disabled label colour', async () => {
    await render(
      <Chip defaultSelected isDisabled testID="chip">
        Label
      </Chip>,
    )

    expect(checkColor()).toBe(DISABLED_CONTENT)
  })
})

describe('the ease', () => {
  it('eases its fill, rule and label over the short duration', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent.press(chip())
    await advance(motion.durationShort2 / 2)
    const midway = colorsNow()

    expect(midway.fill).not.toBe(same(NO_FILL))
    expect(midway.fill).not.toBe(same(colors.ink))
    expect(midway.rule).not.toBe(same(colors.outline))
    expect(midway.rule).not.toBe(same(colors.ink))
    expect(midway.label).not.toBe(same(colors.ink))
    expect(midway.label).not.toBe(same(colors.onInk))

    await advance(motion.durationShort2 / 2)

    expect(colorsNow()).toEqual({
      fill: same(colors.ink),
      label: same(colors.onInk),
      rule: same(colors.ink),
    })
  })

  it('eases the fill through ink rather than through black', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent.press(chip())
    await advance(motion.durationShort2 / 2)

    // The fill's channels stay ink's while its opacity rises.
    const fill = String(getAnimatedStyle(chip()).backgroundColor)
    expect(fill.slice(0, fill.lastIndexOf(','))).toBe(
      same(colors.ink).slice(0, same(colors.ink).lastIndexOf(',')),
    )
  })

  it('changes its colours at once under reduced motion', async () => {
    mockReducedMotion = true
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent.press(chip())
    await advance(20)

    expect(colorsNow()).toEqual({
      fill: same(colors.ink),
      label: same(colors.onInk),
      rule: same(colors.ink),
    })
  })
})

describe('the check', () => {
  // The slot is 18dp less its 2dp tuck, and the 6dp gap after it: half of
  // it, (18 - 2 + 6) / 2, puts a bare label in the middle of its pill.
  it('fades in as the label makes way for it, over the short duration', async () => {
    await render(<Chip testID="chip">Label</Chip>)
    await advance(0)
    expect(checkNow()).toEqual({ opacity: undefined, shift: -11 })

    await fireEvent.press(chip())
    await advance(motion.durationShort2 / 2)
    const midway = checkNow()
    expect(midway.opacity).toBeGreaterThan(0)
    expect(midway.opacity).toBeLessThan(1)
    expect(midway.shift).toBeGreaterThan(-11)
    expect(midway.shift).toBeLessThan(0)

    await advance(motion.durationShort2)
    expect(checkNow()).toEqual({ opacity: 1, shift: 0 })
  })

  it('fades out in the colour it was drawn in, and the label slides back', async () => {
    await render(
      <Chip defaultSelected testID="chip">
        Label
      </Chip>,
    )
    await advance(0)
    expect(checkNow()).toEqual({ opacity: 1, shift: 0 })

    await fireEvent.press(chip())
    await advance(motion.durationShort2 / 2)
    const midway = checkNow()
    expect(midway.opacity).toBeGreaterThan(0)
    expect(midway.opacity).toBeLessThan(1)
    expect(midway.shift).toBeGreaterThan(-11)
    expect(midway.shift).toBeLessThan(0)
    expect(checkColor()).toBe(colors.onInk)

    await advance(motion.durationShort2)
    expect(checkNow()).toEqual({ opacity: 0, shift: -11 })
  })

  it('slides the label the other way in a right-to-left layout', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true)
    await render(<Chip testID="chip">Label</Chip>)
    await advance(0)

    expect(checkNow().shift).toBe(11)
  })

  it('comes and goes at once under reduced motion', async () => {
    mockReducedMotion = true
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent.press(chip())
    await advance(0)
    expect(checkNow()).toEqual({ opacity: 1, shift: 0 })

    await fireEvent.press(chip())
    await advance(0)
    expect(checkNow()).toEqual({ opacity: 0, shift: -11 })
  })
})

describe('the shape', () => {
  it("draws Kanso's pill: 32dp, a pill corner and a 1dp rule", async () => {
    await render(
      <Chip testID="chip" variant="assist">
        Label
      </Chip>,
    )

    expect(styleOf(chip())).toMatchObject({
      alignItems: 'center',
      borderRadius: radii.kansoPill,
      borderWidth: 1,
      flexDirection: 'row',
      gap: 6,
      maxWidth: '100%',
      minHeight: sizing.kansoControlSm,
      paddingHorizontal: spacing.kansoMd,
    })
    expect(styleOf(chip()).paddingVertical).toBeUndefined()
  })

  it("keeps the check's slot before the label, selected or not", async () => {
    await render(<Chip testID="chip">Label</Chip>)
    const slot = { height: 18, marginStart: -2, width: 18 }

    expect(styleOf(glyph())).toMatchObject(slot)
    expect(styleOf(chip()).paddingHorizontal).toBe(spacing.kansoMd)

    await fireEvent.press(chip())

    expect(styleOf(glyph())).toMatchObject(slot)
    expect(styleOf(chip()).paddingHorizontal).toBe(spacing.kansoMd)
  })

  it('keeps no room for the check where it takes an icon’s place', async () => {
    await render(
      <Chip icon={ICON} testID="chip">
        Label
      </Chip>,
    )

    expect(styleOf(chip())).toMatchObject({
      paddingHorizontal: spacing.kansoMd,
    })
  })

  it("sets its label in Kanso's body small at weight 500, on one line", async () => {
    await render(<Chip>Label</Chip>)

    expect(label().props.numberOfLines).toBe(1)
    expect(styleOf(label())).toMatchObject({
      flexShrink: 1,
      fontSize: typography.tBodySmallSize,
      fontWeight: 500,
      lineHeight: typography.tBodySmallLineHeight,
      minWidth: 0,
    })
  })

  it('draws its icon in an 18dp slot tucked 2dp into the padding', async () => {
    await render(
      <Chip icon={ICON} testID="chip">
        Label
      </Chip>,
    )

    expect(styleOf(glyph())).toMatchObject({
      flexShrink: 0,
      height: 18,
      marginStart: -2,
      width: 18,
    })
  })

  it('draws no slot on an assist chip without an icon', async () => {
    await render(
      <Chip testID="chip" variant="assist">
        Label
      </Chip>,
    )

    // The press feedback's surface and the label, and nothing between.
    expect(chip().children).toHaveLength(2)
    expect(child(chip().children.at(1)).props.children).toBe('Label')
  })
})

describe('the target', () => {
  it('reaches half the gap between rows before it is measured', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    expect(chip().props.hitSlop).toEqual({
      bottom: spacing.kansoSm / 2,
      left: 0,
      right: 0,
      top: spacing.kansoSm / 2,
    })
  })

  it('reaches across to 48dp once a narrow chip is measured', async () => {
    const onLayout = jest.fn()
    await render(
      <Chip onLayout={onLayout} testID="chip">
        Label
      </Chip>,
    )

    const event = {
      nativeEvent: { layout: { height: 32, width: 30, x: 0, y: 0 } },
    }
    await fireEvent(chip(), 'layout', event)

    expect(chip().props.hitSlop).toEqual({
      bottom: spacing.kansoSm / 2,
      left: 9,
      right: 9,
      top: spacing.kansoSm / 2,
    })
    expect(onLayout).toHaveBeenCalledWith(event)
  })

  it('reaches no further across a chip wider than 48dp', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent(chip(), 'layout', {
      nativeEvent: { layout: { height: 32, width: 96, x: 0, y: 0 } },
    })

    expect(chip().props.hitSlop).toMatchObject({ left: 0, right: 0 })
  })

  it("takes the call site's own hitSlop over its own", async () => {
    await render(
      <Chip hitSlop={12} testID="chip">
        Label
      </Chip>,
    )

    expect(chip().props.hitSlop).toBe(12)
  })
})

describe('the shadow', () => {
  it('casts none, elevated or not, under a pointer or not', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => {})
    await render(
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <Chip elevated testID="chip">
        Label
      </Chip>,
    )

    await fireEvent(chip(), 'hoverIn', {})

    expect(styleOf(chip()).boxShadow).toBeUndefined()
    expect(colorsNow()).toEqual({
      fill: same(NO_FILL),
      label: same(colors.ink),
      rule: same(colors.outline),
    })
  })
})

describe('the press feedback', () => {
  it.each(LAYERS)(
    "draws its layer over %s in the label's colour, at Kanso's 8%",
    async (_name, props, color) => {
      await render(
        <Chip {...props} testID="chip">
          Label
        </Chip>,
      )

      await fireEvent(chip(), 'hoverIn', {})

      expect(styleOf(layer())).toMatchObject({
        backgroundColor: color,
        opacity: stateLayerOpacity.kansoHover,
      })
    },
  )

  it('draws no layer, and no ring, while disabled', async () => {
    await render(
      <Chip isDisabled testID="chip">
        Label
      </Chip>,
    )

    await fireEvent(chip(), 'hoverIn', {})
    await fireEvent(chip(), 'focus', {})

    expect(styleOf(layer()).opacity).toBe(0)
    expect(styleOf(chip()).outlineWidth).toBeUndefined()
  })

  it('clips its layer to the corner', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    expect(styleOf(child(chip().children.at(0)))).toMatchObject({
      borderRadius: radii.kansoPill,
      overflow: 'hidden',
    })
  })

  it('shows the focus ring when focus arrives from a key', async () => {
    await render(<Chip testID="chip">Label</Chip>)

    await fireEvent(chip(), 'focus', {})

    expect(styleOf(chip())).toMatchObject({
      outlineColor: colors.focusRing,
      outlineOffset: 2,
      outlineWidth: 2,
    })
  })

  it('calls the handlers it takes over', async () => {
    const onHoverIn = jest.fn()
    const onHoverOut = jest.fn()
    const onLongPress = jest.fn()
    const onPressIn = jest.fn()
    const onPressOut = jest.fn()
    await render(
      <Chip
        onHoverIn={onHoverIn}
        onHoverOut={onHoverOut}
        onLongPress={onLongPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID="chip"
      >
        Label
      </Chip>,
    )

    await fireEvent(chip(), 'hoverIn', {})
    await fireEvent(chip(), 'hoverOut', {})
    await fireEvent(chip(), 'pressIn', PRESS)
    await fireEvent(chip(), 'longPress')
    await fireEvent(chip(), 'pressOut', PRESS)

    expect(onHoverIn).toHaveBeenCalledTimes(1)
    expect(onHoverOut).toHaveBeenCalledTimes(1)
    expect(onLongPress).toHaveBeenCalledTimes(1)
    expect(onPressIn).toHaveBeenCalledTimes(1)
    expect(onPressOut).toHaveBeenCalledTimes(1)
  })

  it('keeps its own hint and long press delay', async () => {
    const user = userEvent.setup({
      advanceTimers: (delay) => {
        jest.advanceTimersByTime(delay)
      },
    })
    const onLongPress = jest.fn()
    await render(
      <Chip
        accessibilityHint="Own hint"
        delayLongPress={800}
        onLongPress={onLongPress}
        testID="chip"
      >
        Label
      </Chip>,
    )

    expect(chip().props.accessibilityHint).toBe('Own hint')

    await user.longPress(chip(), { duration: 700 })

    expect(onLongPress).not.toHaveBeenCalled()

    await user.longPress(chip(), { duration: 800 })

    expect(onLongPress).toHaveBeenCalledTimes(1)
  })
})
