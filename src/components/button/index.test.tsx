import type { ComponentRef } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import {
  act,
  fireEvent,
  render,
  screen,
  userEvent,
} from '@testing-library/react-native'
import { createRef } from 'react'
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { ButtonSize, ButtonVariant } from '.'

import { Button } from '.'
import { useIconStyle } from '../../glyphs/icon-style'
import { RouterProvider } from '../../router'
import { withOpacity } from '../../theme/color'
import { scopeFor } from '../../theme/scope'

// What the next button the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

// The locale the device reports, which a pending ring's name is written in
// when the call site gives none.
let mockDeviceLocale = 'en-US'

jest.mock('../../number/locale', () => ({
  localeOf: (locale: string | undefined) => locale ?? mockDeviceLocale,
}))

// A path drawn as a plain element, so the stroke the ring hands it reads as
// written rather than as react-native-svg's processed colour. Reanimated
// moves the ring's arc through `setNativeProps`, which has nothing to do here.
jest.mock('react-native-svg', () => {
  const { Component, createElement } =
    jest.requireActual<typeof import('react')>('react')

  class Path extends Component {
    render() {
      return createElement('Path', this.props)
    }

    setNativeProps() {}
  }

  return {
    __esModule: true,
    ...jest.requireActual<object>('react-native-svg'),
    Path,
  }
})

const { theme } = scopeFor('light', {})
const { colors, motion, radii, shadows, sizing, spacing, stateLayerOpacity } =
  theme
const { typography } = theme

const DISABLED_CONTAINER = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContainer,
)
const DISABLED_CONTENT = withOpacity(
  colors.ink,
  stateLayerOpacity.kansoDisabledContent,
)

const CALL_SITE = { marginTop: 4 }

// A style as a case expects it, which `toMatchObject` takes as a record.
type Style = Readonly<Record<string, number | string>>

// A press with no point on the page, on a control that measures nothing, so
// the ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// Each variant's container and label at rest, in Kanso's roles.
const VARIANTS: readonly (readonly [ButtonVariant, Style, string])[] = [
  ['filled', { backgroundColor: colors.ink }, colors.onInk],
  ['accent', { backgroundColor: colors.accent }, colors.onAccent],
  ['tonal', { backgroundColor: colors.container }, colors.ink],
  ['outlined', { borderColor: colors.outline, borderWidth: 1 }, colors.ink],
  ['text', {}, colors.accent],
  ['critical', { backgroundColor: colors.critical }, colors.onCritical],
  [
    'elevated',
    { backgroundColor: colors.kansoSurface, boxShadow: shadows.kanso1 },
    colors.ink,
  ],
]

// Each variant's container once disabled: Kanso's one look, ink at 12%
// behind the label, with no edge, and no container for a text button.
const DISABLED: readonly (readonly [ButtonVariant, Style])[] = [
  ['filled', { backgroundColor: DISABLED_CONTAINER }],
  ['accent', { backgroundColor: DISABLED_CONTAINER }],
  ['tonal', { backgroundColor: DISABLED_CONTAINER }],
  ['critical', { backgroundColor: DISABLED_CONTAINER }],
  ['elevated', { backgroundColor: DISABLED_CONTAINER }],
  [
    'outlined',
    { backgroundColor: DISABLED_CONTAINER, borderColor: 'transparent' },
  ],
  ['text', {}],
]

// Each size's height, padding, gap, type role and icon. `xl` and `xxl` are
// deprecated, and draw `lg`.
const SIZES: readonly (readonly [
  ButtonSize,
  Readonly<
    Record<
      'gap' | 'minHeight' | 'paddingHorizontal' | 'paddingVertical',
      number
    >
  >,
  'tBodyStrong' | 'tLabelStrong',
  number,
  number,
])[] = [
  [
    'xs',
    {
      gap: spacing.kansoXs,
      minHeight: sizing.kansoControlSm,
      paddingHorizontal: spacing.kansoLg,
      paddingVertical: spacing.kansoXs,
    },
    'tLabelStrong',
    sizing.kansoIconMd,
    typography.tBodySmallSize,
  ],
  [
    'md',
    {
      gap: spacing.kansoSm,
      minHeight: sizing.kansoControlMd,
      paddingHorizontal: spacing.kansoXl,
      paddingVertical: spacing.kansoSm,
    },
    'tLabelStrong',
    sizing.kansoIconMd,
    typography.tLabelStrongSize,
  ],
  ...(['lg', 'xl', 'xxl'] as const).map(
    (size) =>
      [
        size,
        {
          gap: spacing.kansoSm,
          minHeight: sizing.kansoControlXl,
          paddingHorizontal: spacing.kanso3xl,
          paddingVertical: spacing.kansoMd,
        },
        'tBodyStrong',
        sizing.kansoIconLg,
        typography.tBodyStrongSize,
      ] as const,
  ),
]

// Each toggle's container unselected and selected: filled rests on
// `container` and fills ink, tonal lifts to the surface, and outlined fills
// `container` inside its ink edge.
const TOGGLES: readonly (readonly [
  'elevated' | 'filled' | 'outlined' | 'tonal',
  string | undefined,
  string,
])[] = [
  ['filled', colors.container, colors.ink],
  ['tonal', colors.container, colors.kansoSurface],
  ['elevated', colors.kansoSurface, colors.ink],
  ['outlined', undefined, colors.container],
]

// The corner each size rests at when square, and presses to.
const CORNERS: readonly (readonly [ButtonSize, number, number])[] = [
  ['xs', radii.kansoMd, radii.kansoSm],
  ['md', radii.kansoMd, radii.kansoSm],
  ['lg', radii.kansoLg, radii.kansoMd],
  ['xl', radii.kansoLg, radii.kansoMd],
  ['xxl', radii.kansoLg, radii.kansoMd],
]

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function button() {
  return screen.getByTestId('button')
}

// The view the feedback clips to the corner, and the state layer inside it.
function clip() {
  const view = button().children.at(0)
  if (view === undefined || typeof view === 'string') {
    throw new TypeError('expected the feedback to sit in a view')
  }
  return view
}

function cornerOf(element: Parameters<typeof getAnimatedStyle>[0]): unknown {
  const { borderRadius }: { borderRadius?: unknown } = getAnimatedStyle(element)

  return borderRadius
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

function layer() {
  const surface = clip().children.at(0)
  if (surface === undefined || typeof surface === 'string') {
    throw new TypeError('expected the feedback to draw a surface')
  }
  const view = surface.children.at(0)
  if (view === undefined || typeof view === 'string') {
    throw new TypeError('expected a state layer')
  }
  return view
}

// The ring a pending button draws, which iOS and Android keep from a screen
// reader.
function ring(name = 'Loading') {
  return screen.getByRole('progressbar', { includeHiddenElements: true, name })
}

// What the ring's svg is drawn at, and the colour of each of its arcs.
function ringDrawing() {
  const element = ring()
  const svg = element
    .queryAll((each) => each.type.startsWith('RNSVGSvgView'))
    .at(0)
  const strokes = element
    .queryAll((each) => each.type === 'Path')
    .map((path): unknown => path.props.stroke)

  return { size: [svg?.props.bbWidth, svg?.props.bbHeight], strokes }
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
  mockDeviceLocale = 'en-US'
  mockReducedMotion = false
  jest.useRealTimers()
  jest.restoreAllMocks()
  jest.clearAllMocks()
})

describe('Button', () => {
  it('is a button named by its label', async () => {
    await render(<Button>Label</Button>)

    expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
  })

  it('calls onPress when pressed', async () => {
    const onPress = jest.fn()
    await render(<Button onPress={onPress}>Label</Button>)

    await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('is disabled, and takes no press, given isDisabled', async () => {
    const onPress = jest.fn()
    await render(
      <Button isDisabled onPress={onPress}>
        Label
      </Button>,
    )

    const disabled = screen.getByRole('button', {
      disabled: true,
      name: 'Label',
    })
    await fireEvent.press(disabled)

    expect(onPress).not.toHaveBeenCalled()
  })

  it('puts the style, ref and testID on the pressable', async () => {
    const ref = createRef<ComponentRef<typeof View>>()
    await render(
      <Button ref={ref} style={CALL_SITE} testID="button">
        Label
      </Button>,
    )

    expect(styleOf(button())).toMatchObject(CALL_SITE)
    // The pressable's own view, which Reanimated's wrapper hands the ref on
    // to, rather than the wrapper.
    expect(typeof ref.current?.measure).toBe('function')
  })
})

describe('the variants', () => {
  it.each(VARIANTS)(
    'draws %s on its container and label colours',
    async (variant, container, content) => {
      await render(
        <Button testID="button" variant={variant}>
          Label
        </Button>,
      )

      expect(styleOf(button())).toMatchObject(container)
      expect(styleOf(label())).toMatchObject({ color: content })
    },
  )

  it('draws filled by default', async () => {
    await render(<Button testID="button">Label</Button>)

    expect(styleOf(button())).toMatchObject({
      backgroundColor: colors.ink,
    })
  })

  it('draws no container under text and outlined', async () => {
    await render(
      <>
        <Button testID="button" variant="text">
          Label
        </Button>
        <Button testID="outlined" variant="outlined">
          Outlined
        </Button>
      </>,
    )

    expect(styleOf(button()).backgroundColor).toBeUndefined()
    expect(
      styleOf(screen.getByTestId('outlined')).backgroundColor,
    ).toBeUndefined()
  })

  it.each(DISABLED)(
    "draws %s disabled in Kanso's one disabled look",
    async (variant, container) => {
      await render(
        <Button isDisabled testID="button" variant={variant}>
          Label
        </Button>,
      )

      expect(styleOf(button())).toMatchObject(container)
      expect(styleOf(button()).boxShadow).toBeUndefined()
      expect(styleOf(label())).toMatchObject({ color: DISABLED_CONTENT })
    },
  )
})

describe('the shadow', () => {
  // Kanso lifts nothing under a pointer: the layer says it is there.
  it('keeps elevated at shadow-kanso-1 under a pointer and while pressed', async () => {
    await render(
      <Button testID="button" variant="elevated">
        Label
      </Button>,
    )

    await fireEvent(button(), 'hoverIn', {})
    expect(styleOf(button()).boxShadow).toBe(shadows.kanso1)

    await fireEvent(button(), 'pressIn', PRESS)
    expect(styleOf(button()).boxShadow).toBe(shadows.kanso1)
  })

  it.each(['filled', 'accent', 'tonal', 'outlined', 'text'] as const)(
    'draws none under %s, a pointer over it or not',
    async (variant) => {
      await render(
        <Button testID="button" variant={variant}>
          Label
        </Button>,
      )
      expect(styleOf(button()).boxShadow).toBeUndefined()

      await fireEvent(button(), 'hoverIn', {})
      expect(styleOf(button()).boxShadow).toBeUndefined()
    },
  )
})

describe('the sizes', () => {
  it.each(SIZES)(
    'draws %s at its height, padding and type role, with its icon',
    async (size, metrics, role, icon, fontSize) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <Button icon={ICON} size={size} testID="button">
          Label
        </Button>,
      )

      expect(styleOf(button())).toMatchObject(metrics)
      expect(styleOf(label())).toMatchObject({
        fontSize,
        letterSpacing: typography[`${role}Tracking`],
        lineHeight: typography[`${role}LineHeight`],
      })
      expect(screen.getByTestId('icon')).toHaveTextContent(
        `${colors.onInk} ${String(icon)}`,
      )
    },
  )

  // Inside the padding on every side, so an outlined button whose label
  // wraps is as tall as a filled one, as well as as wide.
  it.each(SIZES)(
    'draws an outlined %s edge, 1dp, inside the padding',
    async (size, metrics) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <Button size={size} testID="button" variant="outlined">
          Label
        </Button>,
      )

      expect(styleOf(button())).toMatchObject({
        borderWidth: 1,
        paddingHorizontal: metrics.paddingHorizontal - 1,
        paddingVertical: metrics.paddingVertical - 1,
      })
    },
  )

  it('draws md by default', async () => {
    await render(<Button testID="button">Label</Button>)

    expect(styleOf(button())).toMatchObject({
      minHeight: sizing.kansoControlMd,
    })
  })

  it('brings xs and md up to a 48dp target, and leaves lg as it is', async () => {
    await render(
      <>
        <Button size="xs" testID="xs">
          Label
        </Button>
        <Button size="md" testID="md">
          Label
        </Button>
        <Button size="lg" testID="lg">
          Label
        </Button>
      </>,
    )

    expect(screen.getByTestId('xs').props).toMatchObject({
      hitSlop: { bottom: 8, left: 0, right: 0, top: 8 },
    })
    expect(screen.getByTestId('md').props).toMatchObject({
      hitSlop: { bottom: 4, left: 0, right: 0, top: 4 },
    })
    expect(screen.getByTestId('lg').props.hitSlop).toBeUndefined()
  })

  it("takes the call site's own hitSlop over its own", async () => {
    await render(
      <Button hitSlop={12} size="xs" testID="button">
        Label
      </Button>,
    )

    expect(button().props.hitSlop).toBe(12)
  })
})

describe('the shape', () => {
  it('rests as the pill', async () => {
    await render(<Button testID="button">Label</Button>)

    expect(cornerOf(button())).toBe(radii.kansoPill)
  })

  it.each(CORNERS)(
    'rests %s square at its corner, and presses to a tighter one',
    async (size, square, pressed) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <Button shape="square" size={size} testID="button">
          Label
        </Button>,
      )
      expect(cornerOf(button())).toBe(square)

      await fireEvent(button(), 'pressIn', PRESS)
      await advance(motion.durationShort2 * 2)

      expect(cornerOf(button())).toBe(pressed)
    },
  )

  it('presses the pill to the same corner', async () => {
    await render(<Button testID="button">Label</Button>)

    await fireEvent(button(), 'pressIn', PRESS)
    await advance(motion.durationShort2 * 2)
    expect(cornerOf(button())).toBe(radii.kansoSm)

    await fireEvent(button(), 'pressOut', {})
    await advance(motion.durationShort2 * 2)
    expect(cornerOf(button())).toBe(radii.kansoPill)
  })

  it('runs the pill from half its measured height', async () => {
    await render(<Button testID="button">Label</Button>)

    await fireEvent(button(), 'layout', {
      nativeEvent: { layout: { height: 40, width: 120, x: 0, y: 0 } },
    })
    await advance(motion.durationShort2 * 2)

    expect(cornerOf(button())).toBe(20)
  })

  it('eases the corner over the short duration', async () => {
    await render(
      <Button shape="square" testID="button">
        Label
      </Button>,
    )

    await fireEvent(button(), 'pressIn', PRESS)
    await advance(motion.durationShort2 / 2)
    const midway = cornerOf(button())

    expect(typeof midway).toBe('number')
    expect(midway).toBeGreaterThan(radii.kansoSm)
    expect(midway).toBeLessThan(radii.kansoMd)
  })

  it('moves the corner at once under reduced motion', async () => {
    mockReducedMotion = true
    await render(
      <Button shape="square" testID="button">
        Label
      </Button>,
    )

    await fireEvent(button(), 'pressIn', PRESS)
    await advance(20)

    expect(cornerOf(button())).toBe(radii.kansoSm)
  })

  it('clips the press feedback to the same corner', async () => {
    await render(
      <Button shape="square" testID="button">
        Label
      </Button>,
    )

    expect(cornerOf(clip())).toBe(radii.kansoMd)
    expect(styleOf(clip())).toMatchObject({ overflow: 'hidden' })
  })
})

describe('the toggle', () => {
  it('reports its state, and changes it when pressed', async () => {
    const onChange = jest.fn()
    await render(
      <Button defaultSelected={false} onChange={onChange}>
        Label
      </Button>,
    )

    const toggle = screen.getByRole('button', { name: 'Label' })
    expect(toggle).not.toBeSelected()

    await fireEvent.press(toggle)

    expect(toggle).toBeSelected()
    expect(onChange).toHaveBeenCalledWith(true)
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
      <Button onChange={onChange} onPress={onPress}>
        Label
      </Button>,
    )

    await fireEvent.press(screen.getByRole('button', { name: 'Label' }))

    expect(calls).toEqual(['press', 'change'])
  })

  it('follows isSelected when the call site holds the state', async () => {
    const onChange = jest.fn()
    await render(
      <Button isSelected onChange={onChange}>
        Label
      </Button>,
    )

    const toggle = screen.getByRole('button', { name: 'Label' })
    await fireEvent.press(toggle)

    expect(onChange).toHaveBeenCalledWith(false)
    expect(toggle).toBeSelected()
  })

  it.each(TOGGLES)(
    'draws a %s toggle on its own pair of containers',
    async (variant, unselected, selected) => {
      await render(
        <>
          <Button defaultSelected={false} testID="button" variant={variant}>
            Label
          </Button>
          <Button defaultSelected testID="selected" variant={variant}>
            Selected
          </Button>
        </>,
      )

      expect(styleOf(button()).backgroundColor).toBe(unselected)
      expect(styleOf(screen.getByTestId('selected')).backgroundColor).toBe(
        selected,
      )
    },
  )

  it('turns a selected outlined toggle its edge ink, at the same width', async () => {
    await render(
      <Button defaultSelected testID="button" variant="outlined">
        Label
      </Button>,
    )

    expect(styleOf(button())).toMatchObject({
      borderColor: colors.ink,
      borderWidth: 1,
    })
    expect(styleOf(label())).toMatchObject({ color: colors.ink })
  })

  // The second cue beside its container: a selected toggle's label turns
  // bold, so its state is told by more than colour.
  it('turns a selected toggle its label bold', async () => {
    await render(
      <>
        <Button defaultSelected={false}>Label</Button>
        <Button defaultSelected>Selected</Button>
      </>,
    )

    expect(styleOf(label())).toMatchObject({ fontWeight: 600 })
    expect(styleOf(screen.getByText('Selected'))).toMatchObject({
      fontWeight: 700,
    })
  })

  it('keeps a tonal toggle its edge transparent until it is selected', async () => {
    await render(
      <>
        <Button defaultSelected={false} testID="button" variant="tonal">
          Label
        </Button>
        <Button defaultSelected testID="selected" variant="tonal">
          Selected
        </Button>
      </>,
    )

    expect(styleOf(button())).toMatchObject({
      borderColor: 'transparent',
      borderWidth: 1,
    })
    expect(styleOf(screen.getByTestId('selected'))).toMatchObject({
      borderColor: colors.ink,
      borderWidth: 1,
      boxShadow: shadows.kanso1,
    })
  })

  it('trades its shape for the other once selected', async () => {
    await render(
      <>
        <Button defaultSelected testID="button">
          Label
        </Button>
        <Button defaultSelected shape="square" testID="square">
          Square
        </Button>
      </>,
    )

    expect(cornerOf(button())).toBe(radii.kansoMd)
    expect(cornerOf(screen.getByTestId('square'))).toBe(radii.kansoPill)
  })

  it('stays a plain button under text', async () => {
    const onChange = jest.fn()
    await render(
      // @ts-expect-error A text button takes no selected colours.
      <Button defaultSelected onChange={onChange} variant="text">
        Label
      </Button>,
    )

    const plain = screen.getByRole('button', { name: 'Label' })
    await fireEvent.press(plain)

    expect(plain).not.toBeSelected()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('the link', () => {
  it('is a link, and presses through the router after onPress', async () => {
    const calls: string[] = []
    const navigate = jest.fn((href: string) => {
      calls.push(href)
    })
    const onPress = jest.fn(() => {
      calls.push('press')
    })
    await render(
      <RouterProvider navigate={navigate}>
        <Button href="/next" onPress={onPress}>
          Label
        </Button>
      </RouterProvider>,
    )

    await fireEvent.press(screen.getByRole('link', { name: 'Label' }))

    expect(calls).toEqual(['press', '/next'])
  })
})

describe('the press feedback', () => {
  it('draws its layer in the label colour', async () => {
    await render(
      <Button testID="button" variant="tonal">
        Label
      </Button>,
    )

    await fireEvent(button(), 'hoverIn', {})

    expect(styleOf(layer())).toMatchObject({
      backgroundColor: colors.ink,
      opacity: stateLayerOpacity.kansoHover,
    })
  })

  it('shows the focus ring when focus arrives from a key', async () => {
    await render(<Button testID="button">Label</Button>)

    await fireEvent(button(), 'focus', {})

    expect(styleOf(button())).toMatchObject({
      outlineColor: colors.focusRing,
      outlineOffset: 2,
      outlineWidth: 2,
    })
  })
})

describe('the pending state', () => {
  it('takes no press while pending', async () => {
    const onLongPress = jest.fn()
    const onPress = jest.fn()
    await render(
      <Button
        isPending
        onLongPress={onLongPress}
        onPress={onPress}
        testID="button"
      >
        Label
      </Button>,
    )

    const user = userEvent.setup()

    await user.press(button())
    await user.longPress(button())

    expect(onPress).not.toHaveBeenCalled()
    expect(onLongPress).not.toHaveBeenCalled()
  })

  it('keeps a pending toggle as it was', async () => {
    const onChange = jest.fn()
    await render(
      <Button
        defaultSelected={false}
        isPending
        onChange={onChange}
        testID="button"
      >
        Label
      </Button>,
    )

    await userEvent.setup().press(button())

    expect(onChange).not.toHaveBeenCalled()
    expect(button().props.accessibilityState).toMatchObject({ selected: false })
  })

  it('takes presses again once it clears', async () => {
    const onPress = jest.fn()
    const { rerender } = await render(
      <Button isPending onPress={onPress} testID="button">
        Label
      </Button>,
    )

    await rerender(
      <Button onPress={onPress} testID="button">
        Label
      </Button>,
    )
    await userEvent.setup().press(button())

    expect(onPress).toHaveBeenCalledTimes(1)
  })

  // Hidden in place rather than taken away, which is what keeps the button
  // its width.
  it('keeps its label and icon where they stand, undrawn and unread', async () => {
    await render(
      <Button icon={ICON} isPending>
        Label
      </Button>,
    )
    const hiddenLabel = screen.getByText('Label', {
      includeHiddenElements: true,
    })
    const icon = screen.getByTestId('icon', { includeHiddenElements: true })

    expect(screen.queryByText('Label')).toBeNull()
    expect(screen.queryByTestId('icon')).toBeNull()
    expect(styleOf(hiddenLabel).opacity).toBe(0)
    expect(icon.parent && styleOf(icon.parent).opacity).toBe(0)
  })

  it('draws its label and icon again once it clears', async () => {
    const { rerender } = await render(
      <Button icon={ICON} isPending>
        Label
      </Button>,
    )

    await rerender(<Button icon={ICON}>Label</Button>)

    expect(styleOf(label()).opacity).toBeUndefined()
    expect(screen.getByTestId('icon')).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('names its ring with pendingLabel', async () => {
    await render(
      <Button isPending pendingLabel="Pending label">
        Label
      </Button>,
    )

    expect(ring('Pending label')).toBeTruthy()
  })

  it.each([
    ['en-US', 'Loading'],
    ['de-DE', 'Wird geladen'],
  ])('names its ring in the device’s locale, %s', async (locale, name) => {
    mockDeviceLocale = locale
    await render(<Button isPending>Label</Button>)

    expect(ring(name)).toBeTruthy()
  })

  // The button carries the name and the busy state, so a ring a screen reader
  // could reach would be a second stop inside it, saying the name again.
  it('keeps the ring out of what a screen reader reaches on iOS and Android', async () => {
    await render(<Button isPending>Label</Button>)

    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(ring()).toBeTruthy()
  })

  it('leaves the ring a progress bar inside the button under React Native Web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await render(<Button isPending>Label</Button>)

    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeTruthy()
  })

  it('reports itself busy, as a button still', async () => {
    await render(
      <Button isPending testID="button">
        Label
      </Button>,
    )

    expect(button().props.accessibilityState).toMatchObject({
      busy: true,
      disabled: false,
    })
    expect(screen.getByRole('button', { busy: true })).toBe(button())
  })

  // Android writes the busy state into the content description, which is
  // read in place of the text under the button unless it has a name of its
  // own.
  it('is named by its ring while busy, unless the call site names it', async () => {
    await render(
      <Button isPending testID="button">
        Label
      </Button>,
    )

    expect(button().props.accessibilityLabel).toBe('Loading')

    await screen.rerender(
      <Button aria-label="Own label" isPending testID="button">
        Label
      </Button>,
    )

    expect(button().props.accessibilityLabel).toBe('Own label')

    await screen.rerender(<Button testID="button">Label</Button>)

    expect(button().props.accessibilityLabel).toBeUndefined()
  })

  it.each(VARIANTS)(
    'draws its ring in the label colour under %s',
    async (variant, _container, content) => {
      await render(
        <Button isPending variant={variant}>
          Label
        </Button>,
      )

      expect(ringDrawing().strokes).toEqual([content])
    },
  )

  // The device's text size under the suite: React Native's Jest preset
  // reports a font scale of 2.
  it.each(SIZES)(
    'draws its ring at the label’s type size at %s',
    async (size, _metrics, _role, _icon, fontSize) => {
      jest.spyOn(console, 'warn').mockImplementation(() => {})
      await render(
        <Button isPending size={size}>
          Label
        </Button>,
      )

      expect(ringDrawing().size).toEqual([fontSize * 2, fontSize * 2])
    },
  )

  it('keeps its focus ring, and draws no hover or press', async () => {
    await render(
      <Button isPending testID="button">
        Label
      </Button>,
    )

    await fireEvent(button(), 'hoverIn', {})
    await fireEvent(button(), 'pressIn', PRESS)

    expect(styleOf(layer()).opacity).toBe(0)
    expect(cornerOf(button())).toBe(radii.kansoPill)

    await fireEvent(button(), 'pressOut', PRESS)
    await fireEvent(button(), 'focus', {})

    expect(styleOf(button())).toMatchObject({
      outlineColor: colors.focusRing,
      outlineWidth: 2,
    })
    expect(styleOf(layer()).opacity).toBe(stateLayerOpacity.kansoFocus)
  })

  it('keeps its shadow as it was while pending', async () => {
    await render(
      <Button isPending testID="button" variant="elevated">
        Label
      </Button>,
    )

    await fireEvent(button(), 'hoverIn', {})

    expect(styleOf(button()).boxShadow).toBe(shadows.kanso1)
  })

  describe('the announcement', () => {
    it.each(['ios', 'android'] as const)(
      'says the change on %s',
      async (os) => {
        jest.replaceProperty(Platform, 'OS', os)
        const announce = jest.spyOn(
          AccessibilityInfo,
          'announceForAccessibility',
        )
        const { rerender } = await render(<Button>Label</Button>)

        await rerender(<Button isPending>Label</Button>)

        expect(announce.mock.calls).toEqual([['Loading']])
      },
    )

    it('says the ring’s own name', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      const { rerender } = await render(<Button>Label</Button>)

      await rerender(
        <Button isPending pendingLabel="Pending label">
          Label
        </Button>,
      )

      expect(announce.mock.calls).toEqual([['Pending label']])
    })

    it('says nothing for a button pending as it mounts, or as it clears', async () => {
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      const { rerender } = await render(<Button isPending>Label</Button>)

      await rerender(<Button>Label</Button>)

      expect(announce).not.toHaveBeenCalled()
    })

    it('says nothing under React Native Web, which has no announcer', async () => {
      jest.replaceProperty(Platform, 'OS', 'web')
      const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility')
      const { rerender } = await render(<Button>Label</Button>)

      await rerender(<Button isPending>Label</Button>)

      expect(announce).not.toHaveBeenCalled()
    })
  })

  it('takes no isPending on a link', async () => {
    await render(
      // @ts-expect-error A link is never pending.
      <Button href="/next" isPending>
        Label
      </Button>,
    )

    expect(screen.getByRole('link', { name: 'Label' })).toBeTruthy()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })
})

describe('its label', () => {
  // React Native sizes a label by its width on one line, and Android's
  // default high-quality line breaking can push its last word onto a line of
  // its own at that width: "Acertar" for "Acertar contas" (#853). Greedy
  // breaking keeps a line that fits.
  it('breaks its label greedily on Android, so it keeps its last word', async () => {
    await render(<Button testID="button">Acertar contas</Button>)

    expect(screen.getByText('Acertar contas').props.textBreakStrategy).toBe(
      'simple',
    )
  })
})
