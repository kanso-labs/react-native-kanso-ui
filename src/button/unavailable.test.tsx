import type { ReactElement, ReactNode } from 'react'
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
import { Platform, StyleSheet, Text, View } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { KuiTheme, ProductTheme, Scheme } from '../tokens/defaults'

import { Button } from '../components/button'
import { ButtonGroup } from '../components/button-group'
import { Form } from '../components/form'
import { IconButton } from '../components/icon-button'
import { Menu } from '../components/menu'
import { Popover } from '../components/popover'
import { Tooltip } from '../components/tooltip'
import { useIconStyle } from '../glyphs/icon-style'
import { I18nProvider } from '../i18n/provider'
import { RouterProvider } from '../router'
import { ThemeScope } from '../theme-scope'
import { scopeFor, useTheme } from '../theme/scope'
import { demoProductThemes, demoThemes } from '../theming/themes'

// What makes Button and IconButton unavailable, across the two: the name
// and the reason a screen reader reads on each platform, a press refused
// whichever way it would act, the control still reachable where a disabled
// one is not, and the one look every variant draws, in every scheme the
// library is shown in. The layout, which Jest cannot measure, is pinned in
// ./unavailable.browser.test.tsx.

// What the next button the device draws is told about reduced motion.
let mockReducedMotion = false

jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  ...jest.requireActual<object>('react-native-reanimated'),
  useReducedMotion: () => mockReducedMotion,
}))

const { theme } = scopeFor('light', {})
const { colors } = theme

const REASON = 'Needs a connection'

const PRODUCT = demoProductThemes.violet.productTheme

// The library's own light and dark, the sample product colour over each, and
// every demo scheme the Theming pages draw the library in.
const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
  KuiTheme,
])[] = [
  ['light', 'light', undefined, {}],
  ['dark', 'dark', undefined, {}],
  ['the sample product colour in light', 'light', PRODUCT, {}],
  ['the sample product colour in dark', 'dark', PRODUCT, {}],
  ...Object.entries(demoThemes).map(
    ([name, { theme: map }]) =>
      [`the ${name} demo scheme`, 'light', undefined, map] as const,
  ),
]

// The two grounds a button is drawn on: the page, and a surface such as a
// card.
const GROUNDS = ['paper', 'kansoSurface'] as const

const BUTTON_VARIANTS = [
  'filled',
  'accent',
  'tonal',
  'outlined',
  'text',
  'critical',
  'elevated',
] as const

const ICON_BUTTON_VARIANTS = [
  'standard',
  'outlined',
  'tonal',
  'filled',
] as const

const HIDDEN = { includeHiddenElements: true }

// A press with no point on the page, on a control that measures nothing, so
// the ripple waits and the press is all a case sees.
const PRESS = {
  currentTarget: { measure: () => undefined },
  nativeEvent: {},
}

// An icon of the app's own, which writes the colour its slot hands it.
function IconProbe() {
  const { color } = useIconStyle()

  return <Text testID="icon">{String(color)}</Text>
}

// Presses through the Pressable's own responder, as a finger does. Testing
// Library's `fireEvent.press` calls the nearest `onPress` prop it finds,
// which on an unavailable button is the call site's own, never handed on.
function user() {
  return userEvent.setup({
    advanceTimers: (delay) => {
      jest.advanceTimersByTime(delay)
    },
  })
}

const ICON = <IconProbe />

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

function button() {
  return screen.getByTestId('button')
}

// The element an id names, as `aria-describedby` points at it.
function byId(id: string | undefined) {
  const found = screen.root
    ?.queryAll((each) => each.props.nativeID === id || each.props.id === id)
    .at(0)
  if (found === undefined) {
    throw new TypeError(`expected an element with the id ${String(id)}`)
  }
  return found
}

/** WCAG's contrast ratio between two opaque `#rrggbb` colours. */
function contrastOf(one: unknown, two: unknown) {
  const a = luminanceOf(String(one))
  const b = luminanceOf(String(two))

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// A fill, built by a call rather than written inline, which is what
// react-perf's jsx-no-new-object-as-prop is after.
function fillOf(backgroundColor: string): ViewStyle {
  return { backgroundColor }
}

// A view filled with one of the scope's grounds, as a page or a card is, so a
// test reads the colour under the button off what is drawn.
function Ground({
  children,
  ground,
}: {
  readonly children: ReactNode
  readonly ground: (typeof GROUNDS)[number]
}) {
  const { colors: scoped } = useTheme()

  return (
    <View style={fillOf(scoped[ground])} testID="ground">
      {children}
    </View>
  )
}

// The state layer the button's feedback draws, inside the view it is clipped
// to.
function layer() {
  const clip = button().children.at(0)
  const surface =
    clip === undefined || typeof clip === 'string'
      ? undefined
      : clip.children.at(0)
  const view =
    surface === undefined || typeof surface === 'string'
      ? undefined
      : surface.children.at(0)

  if (view === undefined || typeof view === 'string') {
    throw new TypeError('expected a state layer')
  }
  return view
}

/** WCAG's relative luminance of an opaque `#rrggbb` colour. */
function luminanceOf(colour: string) {
  if (!/^#[\da-f]{6}$/iu.test(colour)) {
    throw new Error(`expected an opaque #rrggbb colour, got ${colour}`)
  }

  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(colour.slice(start, start + 2), 16) / 255

    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// The text of the reason a Button draws after its label.
function reason() {
  return screen.getByText(REASON, HIDDEN)
}

// An unavailable icon button, or `element`, inside a scope, which the
// tooltip's overlay needs.
async function renderIconButton(element?: ReactElement) {
  await render(
    <ThemeScope>
      {element ?? (
        <IconButton
          aria-label="Search"
          testID="button"
          unavailableReason={REASON}
        >
          {ICON}
        </IconButton>
      )}
    </ThemeScope>,
  )
}
function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  mockReducedMotion = false
  jest.useRealTimers()
  jest.restoreAllMocks()
})

describe('an unavailable Button', () => {
  it('is a button named by its label alone', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
  })

  it('draws the reason after its label, joined by the locale’s mark', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(screen.getByText('Search')).toBeTruthy()
    expect(reason()).toBeTruthy()
  })

  // The row's direction then sets the mark between the two right to left as
  // well, whichever way the reason's script runs.
  it('draws the mark as a text of its own, beside the reason in one row', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    const mark = screen.getByText(' · ', HIDDEN)

    expect(mark.parent).toBe(reason().parent)
    expect(styleOf(mark.parent ?? mark)).toMatchObject({
      flexDirection: 'row',
    })
  })

  it('keeps the mark at its own width, never shrunk', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(styleOf(screen.getByText(' · ', HIDDEN)).flexShrink).toBe(0)
  })

  it('starts the reason’s lines at its start edge, beside the mark', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(styleOf(reason()).textAlign).toBe('auto')
  })

  it('joins them with the mark of the I18nProvider’s locale', async () => {
    await render(
      <I18nProvider locale="ja-JP">
        <Button unavailableReason={REASON}>Search</Button>
      </I18nProvider>,
    )

    expect(screen.getByText('・', HIDDEN)).toBeTruthy()
  })

  // iOS and Android build a button's name from the views inside it, and
  // leave out one hidden from them, so the reason is a view of its own.
  it('keeps the reason out of what a screen reader reads as the name', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(screen.queryByText(REASON)).toBeNull()
    expect(screen.queryByRole('button', { name: /Needs/u })).toBeNull()
  })

  it.each(['ios', 'android'] as const)(
    'reads the reason after the name on %s, as its hint',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      await render(
        <Button testID="button" unavailableReason={REASON}>
          Search
        </Button>,
      )

      expect(button().props.accessibilityHint).toBe(REASON)
      expect(button().props['aria-describedby']).toBeUndefined()
    },
  )

  it.each(['ios', 'android'] as const)(
    'reads its own hint and then the reason on %s',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      await render(
        <Button
          accessibilityHint="Supporting line"
          testID="button"
          unavailableReason={REASON}
        >
          Search
        </Button>,
      )

      expect(button().props.accessibilityHint).toBe(
        `Supporting line, ${REASON}`,
      )
    },
  )

  // VoiceOver reads it as dimmed and TalkBack as disabled, as they read a
  // disabled button, which both already reach.
  it.each(['ios', 'android'] as const)(
    'reports itself disabled on %s, and stays accessible',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      await render(
        <Button testID="button" unavailableReason={REASON}>
          Search
        </Button>,
      )

      expect(button().props.accessibilityState).toMatchObject({
        disabled: true,
      })
      expect(button().props.accessible).toBe(true)
    },
  )

  // React Native Web drops the hint, so there the button points at the
  // drawn reason, after the ids that already describe it.
  it('points at the drawn reason with aria-describedby on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await render(
      <Button aria-describedby="own" testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )

    const ids = String(button().props['aria-describedby']).split(' ')

    expect(ids[0]).toBe('own')
    expect(byId(ids[1]).props.children).toBe(REASON)
  })

  // React Native Web writes the `<button>` element's own `disabled`, which
  // takes it out of the tab order, for any disabled state the Pressable is
  // handed, so it is handed none, and its name comes from its content, as
  // web's does. ./unavailable.browser.test.tsx reads the element.
  it('hands the Pressable no disabled state and no aria-label on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await render(
      <Button testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )

    expect(button().props.accessibilityState).not.toMatchObject({
      disabled: true,
    })
    expect(button().props['aria-disabled']).toBeUndefined()
    expect(button().props.accessibilityDisabled).toBeUndefined()
    expect(button().props.accessibilityLabel).toBeUndefined()
    expect(button().props['aria-label']).toBeUndefined()
  })

  it('takes focus, and draws its ring', async () => {
    await render(
      <Button testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )

    await fireEvent(button(), 'focus', {})

    expect(styleOf(button()).outlineColor).toBe(colors.focusRing)
  })

  it('takes no press, no long press and no press in or out', async () => {
    const onPress = jest.fn()
    const onLongPress = jest.fn()
    const onPressIn = jest.fn()
    const onPressOut = jest.fn()
    await render(
      <Button
        onLongPress={onLongPress}
        onPress={onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID="button"
        unavailableReason={REASON}
      >
        Search
      </Button>,
    )

    await user().press(button())
    await user().longPress(button())

    expect(onPress).not.toHaveBeenCalled()
    expect(onLongPress).not.toHaveBeenCalled()
    expect(onPressIn).not.toHaveBeenCalled()
    expect(onPressOut).not.toHaveBeenCalled()
  })

  it('submits no form', async () => {
    const onSubmit = jest.fn()
    await render(
      <Form onSubmit={onSubmit}>
        <Button testID="button" type="submit" unavailableReason={REASON}>
          Save
        </Button>
      </Form>,
    )

    await user().press(button())

    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('follows no link, and is still a link', async () => {
    const navigate = jest.fn()
    await render(
      <RouterProvider navigate={navigate}>
        <Button href="/next" testID="button" unavailableReason={REASON}>
          Search
        </Button>
      </RouterProvider>,
    )

    await user().press(screen.getByRole('link', { name: 'Search' }))

    expect(navigate).not.toHaveBeenCalled()
  })

  it('opens no popover it triggers', async () => {
    await render(
      <ThemeScope>
        <Popover>
          <Button testID="button" unavailableReason={REASON}>
            Open
          </Button>
          <Popover.Content testID="panel">
            <Popover.Title>Headline</Popover.Title>
          </Popover.Content>
        </Popover>
      </ThemeScope>,
    )

    await user().press(button())

    expect(screen.queryByTestId('panel', HIDDEN)).toBeNull()
    expect(button().props.accessibilityState).toMatchObject({
      expanded: false,
    })
  })

  it('opens no menu it triggers on a long press', async () => {
    await render(
      <ThemeScope>
        <Menu trigger="longPress">
          <Button testID="button" unavailableReason={REASON}>
            Open
          </Button>
          <Menu.Content testID="panel">
            <Menu.Item>First item</Menu.Item>
          </Menu.Content>
        </Menu>
      </ThemeScope>,
    )

    await user().longPress(button())

    expect(screen.queryByTestId('panel', HIDDEN)).toBeNull()
  })

  // A selecting group's buttons are toggles of the group's, which take no
  // unavailable state, so a button with a reason is disabled there.
  it('is disabled in a selecting ButtonGroup, and still draws the reason', async () => {
    await render(
      <ButtonGroup aria-label="Label" selectionMode="single">
        <Button id="first" testID="button" unavailableReason={REASON}>
          Search
        </Button>
      </ButtonGroup>,
    )

    expect(
      screen.getByRole('radio', { disabled: true, name: 'Search' }),
    ).toBeTruthy()
    expect(button().props.accessibilityHint).toBe(REASON)
    expect(reason()).toBeTruthy()
  })

  // @ts-expect-error -- the reason is refused beside isDisabled
  const disabled = <Button isDisabled unavailableReason={REASON} />
  // @ts-expect-error -- the reason is refused beside isPending
  const pending = <Button isPending unavailableReason={REASON} />
  // @ts-expect-error -- the reason is refused on a toggle
  const toggle = <Button defaultSelected unavailableReason={REASON} />

  it('takes a reason of undefined as available', async () => {
    const onPress = jest.fn()
    await render(
      <Button onPress={onPress} testID="button" unavailableReason={undefined}>
        Search
      </Button>,
    )

    await user().press(button())

    expect(onPress).toHaveBeenCalledTimes(1)
    expect([disabled, pending, toggle]).toHaveLength(3)
  })
})

describe('an unavailable Button’s look', () => {
  // One look for every variant: no fill, the dashed outline edge, and the
  // label, the reason and the icon in ink-muted.
  it.each(BUTTON_VARIANTS)(
    'draws a %s button over no fill inside a 1dp dashed outline edge',
    async (variant) => {
      await render(
        <Button
          icon={ICON}
          testID="button"
          unavailableReason={REASON}
          variant={variant}
        >
          Search
        </Button>,
      )

      expect(styleOf(button())).toMatchObject({
        backgroundColor: 'transparent',
        borderColor: colors.outline,
        borderStyle: 'dashed',
        borderWidth: 1,
      })
      expect(styleOf(button()).boxShadow).toBeUndefined()
      expect(styleOf(screen.getByText('Search')).color).toBe(colors.inkMuted)
      expect(styleOf(reason()).color).toBe(colors.inkMuted)
      expect(screen.getByTestId('icon', HIDDEN).props.children).toBe(
        colors.inkMuted,
      )
    },
  )

  // The edge comes out of the padding, as an outlined button's does.
  it('gives its edge’s width back out of the padding', async () => {
    await render(
      <Button testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )

    expect(styleOf(button())).toMatchObject({
      paddingHorizontal: theme.spacing.kansoXl - 1,
      paddingVertical: theme.spacing.kansoSm - 1,
    })
  })

  it('draws no layer on hover or press', async () => {
    await render(
      <Button testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )

    await fireEvent(button(), 'hoverIn', {})
    await fireEvent(button(), 'pressIn', PRESS)

    expect(styleOf(layer()).opacity ?? 0).toBe(0)
  })

  it.each([false, true])(
    'keeps its corner at rest under a press, with reduced motion %s',
    async (reduced) => {
      mockReducedMotion = reduced
      await render(
        <Button testID="button" unavailableReason={REASON}>
          Search
        </Button>,
      )

      await fireEvent(button(), 'layout', {
        nativeEvent: { layout: { height: 40, width: 120, x: 0, y: 0 } },
      })
      await fireEvent(button(), 'pressIn', PRESS)
      await advance(1000)

      expect(getAnimatedStyle(button())).toMatchObject({ borderRadius: 20 })
    },
  )

  // Neither text is ever cut short: the row wraps a long reason onto a line
  // of its own, no wider than the row, so it wraps inside the button rather
  // than running past it, at any text size.
  it('sets no line limit on the label or the reason, and wraps both inside the button', async () => {
    await render(<Button unavailableReason={REASON}>Search</Button>)

    expect(screen.getByText('Search').props.numberOfLines).toBeUndefined()
    expect(reason().props.numberOfLines).toBeUndefined()
    expect(styleOf(reason().parent ?? reason())).toMatchObject({
      flexShrink: 1,
      maxWidth: '100%',
    })
    expect(styleOf(reason().parent?.parent ?? reason())).toMatchObject({
      flexWrap: 'wrap',
    })
  })
})

describe('an unavailable IconButton', () => {
  it('is a button named by its aria-label', async () => {
    await renderIconButton()

    expect(screen.getByRole('button', { name: 'Search' })).toBeTruthy()
  })

  it.each(['ios', 'android'] as const)(
    'reads the reason after the name on %s, as its hint',
    async (os) => {
      jest.replaceProperty(Platform, 'OS', os)
      await renderIconButton()

      expect(button().props.accessibilityHint).toBe(REASON)
      expect(button().props.accessibilityState).toMatchObject({
        disabled: true,
      })
    },
  )

  it('points at a copy of the reason with aria-describedby on the web', async () => {
    jest.replaceProperty(Platform, 'OS', 'web')
    await renderIconButton()

    const id = String(button().props['aria-describedby'])

    expect(byId(id).props.children).toBe(REASON)
    expect(StyleSheet.flatten(byId(id).props.style)).toMatchObject({
      display: 'none',
    })
    expect(button().props.accessibilityState).not.toMatchObject({
      disabled: true,
    })
  })

  it('draws no copy of the reason on iOS and Android', async () => {
    await renderIconButton()

    expect(screen.queryByText(REASON, HIDDEN)).toBeNull()
  })

  it('takes no press', async () => {
    const onPress = jest.fn()
    await renderIconButton(
      <IconButton
        aria-label="Search"
        onPress={onPress}
        testID="button"
        unavailableReason={REASON}
      >
        {ICON}
      </IconButton>,
    )

    await user().press(button())

    expect(onPress).not.toHaveBeenCalled()
  })

  it('shows its name and the reason in a tooltip, once a pointer rests on it', async () => {
    await renderIconButton()

    await fireEvent(button(), 'hoverIn')
    await advance(500)

    expect(screen.getByText(`Search · ${REASON}`, HIDDEN)).toBeTruthy()
    // The tooltip hands the button no hint of its own: the reason is read
    // once, as the button's description.
    expect(button().props.accessibilityHint).toBe(REASON)
  })

  it('shows its tooltip on a long press, which presses nothing', async () => {
    const onLongPress = jest.fn()
    const onPressIn = jest.fn()
    const onPressOut = jest.fn()
    await renderIconButton(
      <IconButton
        aria-label="Search"
        onLongPress={onLongPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        testID="button"
        unavailableReason={REASON}
      >
        {ICON}
      </IconButton>,
    )

    await user().longPress(button())

    expect(screen.getByText(`Search · ${REASON}`, HIDDEN)).toBeTruthy()
    expect(onLongPress).not.toHaveBeenCalled()
    expect(onPressIn).not.toHaveBeenCalled()
    expect(onPressOut).not.toHaveBeenCalled()
  })

  // The call site's press handlers are dropped, and its own tooltip's kept:
  // the held press ending is what closes it.
  it('closes its tooltip once the held press ends', async () => {
    await renderIconButton(
      <IconButton
        aria-label="Search"
        testID="button"
        unavailableReason={REASON}
      >
        {ICON}
      </IconButton>,
    )

    await user().longPress(button())
    // The close waits out the Tooltip's delay, then its exit runs.
    await advance(1000)
    await advance(1000)

    expect(screen.queryByText(`Search · ${REASON}`, HIDDEN)).toBeNull()
  })

  // Its own tooltip is the one that shows, so a hint the call site's Tooltip
  // around it would give is not read as well.
  it('shows its own tooltip inside one of the call site’s', async () => {
    await renderIconButton(
      <Tooltip label="Search" purpose="hint">
        <IconButton
          aria-label="Search"
          testID="button"
          unavailableReason={REASON}
        >
          {ICON}
        </IconButton>
      </Tooltip>,
    )

    expect(button().props.accessibilityHint).toBe(REASON)
  })

  it.each(ICON_BUTTON_VARIANTS)(
    'draws a %s icon button over no fill inside a 1dp dashed outline ring',
    async (variant) => {
      await renderIconButton(
        <IconButton
          aria-label="Search"
          testID="button"
          unavailableReason={REASON}
          variant={variant}
        >
          {ICON}
        </IconButton>,
      )

      expect(styleOf(button())).toMatchObject({
        backgroundColor: 'transparent',
        borderColor: colors.outline,
        borderStyle: 'dashed',
        borderWidth: 1,
      })
      expect(screen.getByTestId('icon', HIDDEN).props.children).toBe(
        colors.inkMuted,
      )
    },
  )

  it('wraps no tooltip around an available icon button', async () => {
    await renderIconButton(
      <IconButton aria-label="Search" testID="button">
        {ICON}
      </IconButton>,
    )

    await fireEvent(button(), 'hoverIn')
    await advance(500)

    expect(screen.queryByText(/Search ·/u, HIDDEN)).toBeNull()
  })
})

describe.each(SCHEMES)(
  'an unavailable button in %s',
  (_name, scheme, product, map) => {
    // Read off what is drawn: the button has no fill, so its label, its
    // reason, its icon and its edge are read against the ground it sits on.
    // The edge is checked to be the dashed one first, so the test fails
    // when the unavailable look is missing rather than reading another.
    it.each(GROUNDS)(
      'holds its words at 4.5:1 and its edge at 3:1 on %s',
      async (ground) => {
        await render(
          <ThemeScope productTheme={product} scheme={scheme} theme={map}>
            <Ground ground={ground}>
              <Button icon={ICON} testID="button" unavailableReason={REASON}>
                Search
              </Button>
            </Ground>
          </ThemeScope>,
        )
        const under = styleOf(screen.getByTestId('ground')).backgroundColor
        const drawn = styleOf(button())

        expect(drawn).toMatchObject({
          backgroundColor: 'transparent',
          borderStyle: 'dashed',
          borderWidth: 1,
        })
        expect(
          contrastOf(styleOf(screen.getByText('Search')).color, under),
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastOf(styleOf(reason()).color, under),
        ).toBeGreaterThanOrEqual(4.5)
        expect(
          contrastOf(screen.getByTestId('icon', HIDDEN).props.children, under),
        ).toBeGreaterThanOrEqual(3)
        expect(contrastOf(drawn.borderColor, under)).toBeGreaterThanOrEqual(3)
      },
    )

    it.each(GROUNDS)(
      'holds an icon button’s icon and ring at 3:1 on %s',
      async (ground) => {
        await render(
          <ThemeScope productTheme={product} scheme={scheme} theme={map}>
            <Ground ground={ground}>
              <IconButton
                aria-label="Search"
                testID="button"
                unavailableReason={REASON}
              >
                {ICON}
              </IconButton>
            </Ground>
          </ThemeScope>,
        )
        const under = styleOf(screen.getByTestId('ground')).backgroundColor
        const drawn = styleOf(button())

        expect(drawn).toMatchObject({ borderStyle: 'dashed', borderWidth: 1 })
        expect(
          contrastOf(screen.getByTestId('icon', HIDDEN).props.children, under),
        ).toBeGreaterThanOrEqual(3)
        expect(contrastOf(drawn.borderColor, under)).toBeGreaterThanOrEqual(3)
      },
    )
  },
)

describe('an unavailable button under forced colours on the web', () => {
  beforeEach(() => {
    jest.replaceProperty(Platform, 'OS', 'web')
    Object.defineProperty(globalThis, 'matchMedia', {
      configurable: true,
      value: () => ({
        addEventListener: () => undefined,
        matches: true,
        removeEventListener: () => undefined,
      }),
    })
  })

  afterEach(() => {
    Reflect.deleteProperty(globalThis, 'matchMedia')
  })

  it('keeps its edge dashed, and draws it and its words in GrayText', async () => {
    await render(
      <Button icon={ICON} testID="button" unavailableReason={REASON}>
        Search
      </Button>,
    )
    await act(async () => {})

    expect(styleOf(button())).toMatchObject({
      borderColor: 'GrayText',
      borderStyle: 'dashed',
      borderWidth: 1,
    })
    expect(styleOf(screen.getByText('Search')).color).toBe('GrayText')
    expect(screen.getByTestId('icon', HIDDEN).props.children).toBe('GrayText')
  })

  it('draws an icon button’s ring and icon in GrayText', async () => {
    await render(
      <IconButton
        aria-label="Search"
        testID="button"
        unavailableReason={REASON}
      >
        {ICON}
      </IconButton>,
    )
    await act(async () => {})

    expect(styleOf(button())).toMatchObject({
      borderColor: 'GrayText',
      borderStyle: 'dashed',
    })
    expect(screen.getByTestId('icon', HIDDEN).props.children).toBe('GrayText')
  })
})
