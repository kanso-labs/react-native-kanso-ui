import type { ReactElement } from 'react'
import type { StyleProp, TextStyle, ViewStyle } from 'react-native'

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  jest,
} from '@jest/globals'
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { StyleSheet, Text } from 'react-native'
import { getAnimatedStyle } from 'react-native-reanimated'

import type { ProductTheme, Scheme } from '../tokens/defaults'

import { Button } from '../components/button'
import { ButtonGroup } from '../components/button-group'
import { Fab } from '../components/fab'
import { IconButton } from '../components/icon-button'
import { Link } from '../components/link'
import { fabColorsOf } from '../fab'
import { useIconStyle } from '../glyphs/icon-style'
import { ThemeScope } from '../theme-scope'
import { scopeFor } from '../theme/scope'
import { demoProductThemes } from '../theming/themes'
import { drawnSize } from './size'

// The actions family's move to Kanso, across the family: the colour pairs it
// draws in every scheme the library is shown in, the accent rule under a
// product theme, the press layer, a selectable button's width, and the
// deprecated sizes. Each component's own suite pins the rest.

// The library's own light and dark, and a product theme's colours over each,
// in kanso-ui-core's sample product theme.
const PRODUCT = demoProductThemes.violet.productTheme

const SCHEMES: readonly (readonly [
  string,
  Scheme,
  ProductTheme | undefined,
])[] = [
  ['light', 'light', undefined],
  ['dark', 'dark', undefined],
  ['a product theme in light', 'light', PRODUCT],
  ['a product theme in dark', 'dark', PRODUCT],
]

// A press with a point on the page, on a control measured 100 by 40 at
// (10, 20), so a pointer's ripple is drawn.
const POINTER = {
  currentTarget: {
    measure: (
      callback: (
        ...values: [number, number, number, number, number, number]
      ) => void,
    ) => {
      callback(0, 0, 100, 40, 10, 20)
    },
  },
  nativeEvent: { pageX: 30, pageY: 30 },
}

// A focus ring of a theme's own, which the family's ring has to follow.
const OWN_RING = { '--kui-color-focus-ring': '#a14000' }

// A group's selection, hoisted so it is not a new array on every render,
// which is what react-perf's no-new-array-as-prop is after.
const FIRST = ['first']
const NONE: string[] = []

async function advance(milliseconds: number) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

/** WCAG's contrast ratio between two opaque `#rrggbb` colours. */
function contrastOf(one: string, two: string) {
  const a = luminanceOf(one)
  const b = luminanceOf(two)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// A selectable button's label copies: the one read and seen, and the hidden
// bold one that holds the width.
function copies() {
  return screen
    .getAllByText('Label', { includeHiddenElements: true })
    .map((each) => styleOf(each).fontWeight)
}

// What the subject draws under the scheme: its container's style, and the
// colour its content is drawn in, read off its label or the icon it holds.
async function drawn(
  scheme: Scheme,
  product: ProductTheme | undefined,
  element: ReactElement,
) {
  await render(
    <ThemeScope productTheme={product} scheme={scheme}>
      {element}
    </ThemeScope>,
  )

  const container = styleOf(screen.getByTestId('subject'))
  const label = screen.queryByText('Label')
  const icon = screen.queryByTestId('icon')
  const content =
    label === null
      ? String(icon?.props.children).split(' ')[0]
      : styleOf(label).color

  return { container, content: String(content) }
}

// An icon of the app's own, which writes the colour and size its slot hands
// it, as `colour size`.
function IconProbe() {
  const { color, size } = useIconStyle()

  return <Text testID="icon">{`${String(color)} ${String(size)}`}</Text>
}

const ICON = <IconProbe />

// The state layer and the ripple a control draws, inside the view its
// feedback is clipped to.
function layers() {
  const clip = screen.getByTestId('subject').children.at(0)
  const surface =
    clip === undefined || typeof clip === 'string'
      ? undefined
      : clip.children.at(0)

  if (surface === undefined || typeof surface === 'string') {
    throw new TypeError('expected the feedback to draw a surface')
  }

  const layer = surface.children.at(0)
  const ripple = surface.children.at(1)

  if (layer === undefined || typeof layer === 'string') {
    throw new TypeError('expected a state layer')
  }

  return {
    layer: styleOf(layer),
    ripple:
      ripple === undefined || typeof ripple === 'string'
        ? undefined
        : getAnimatedStyle(ripple),
  }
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

function styleOf(element: {
  props: { style?: StyleProp<TextStyle | ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([element.props.style]) ?? {}
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)('the actions family in %s', (_name, scheme, product) => {
  const { colors } = scopeFor(scheme, {}, product).theme
  // The grounds a control sits on: the page, and Kanso's raised surface.
  const GROUNDS = [colors.paper, colors.kansoSurface]

  // A label or an icon on a container of its own, which clears 4.5:1 against
  // it, as WCAG 2.2 AA asks of text.
  describe('content, 4.5:1 against its container', () => {
    it.each([
      ['a filled Button', () => <Button testID="subject">Label</Button>],
      [
        'an accent Button',
        () => (
          <Button testID="subject" variant="accent">
            Label
          </Button>
        ),
      ],
      [
        'a tonal Button',
        () => (
          <Button testID="subject" variant="tonal">
            Label
          </Button>
        ),
      ],
      [
        'a critical Button',
        () => (
          <Button testID="subject" variant="critical">
            Label
          </Button>
        ),
      ],
      [
        'an elevated Button',
        () => (
          <Button testID="subject" variant="elevated">
            Label
          </Button>
        ),
      ],
      [
        'a filled toggle, unselected',
        () => (
          <Button defaultSelected={false} testID="subject">
            Label
          </Button>
        ),
      ],
      [
        'a filled toggle, selected',
        () => (
          <Button defaultSelected testID="subject">
            Label
          </Button>
        ),
      ],
      [
        'a tonal toggle, selected',
        () => (
          <Button defaultSelected testID="subject" variant="tonal">
            Label
          </Button>
        ),
      ],
      [
        'an outlined toggle, selected',
        () => (
          <Button defaultSelected testID="subject" variant="outlined">
            Label
          </Button>
        ),
      ],
      [
        'a filled IconButton',
        () => (
          <IconButton aria-label="Add" testID="subject" variant="filled">
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a tonal IconButton',
        () => (
          <IconButton aria-label="Add" testID="subject" variant="tonal">
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a filled IconButton toggle, selected',
        () => (
          <IconButton
            aria-label="Add"
            defaultSelected
            testID="subject"
            variant="filled"
          >
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a tonal IconButton toggle, selected',
        () => (
          <IconButton
            aria-label="Add"
            defaultSelected
            testID="subject"
            variant="tonal"
          >
            {ICON}
          </IconButton>
        ),
      ],
      [
        'an ink FAB',
        () => (
          <Fab aria-label="Add" testID="subject">
            {ICON}
          </Fab>
        ),
      ],
      [
        'an accent FAB',
        () => (
          <Fab aria-label="Add" testID="subject" tone="accent">
            {ICON}
          </Fab>
        ),
      ],
      [
        'a tonal ink FAB',
        () => (
          <Fab aria-label="Add" testID="subject" variant="tonal">
            {ICON}
          </Fab>
        ),
      ],
      [
        'a tonal accent FAB',
        () => (
          <Fab aria-label="Add" testID="subject" tone="accent" variant="tonal">
            {ICON}
          </Fab>
        ),
      ],
    ])('draws %s', async (_case, element) => {
      const { container, content } = await drawn(scheme, product, element())

      expect(
        contrastOf(content, String(container.backgroundColor)),
      ).toBeGreaterThanOrEqual(4.5)
    })

    // A FabMenu's actions, read off the pairs its open menu draws them in.
    it.each(['ink', 'accent'] as const)(
      "draws a FabMenu's %s action",
      (tone) => {
        const { container, content } = fabColorsOf(
          scopeFor(scheme, {}, product).theme,
        ).action[tone]

        expect(contrastOf(content, container)).toBeGreaterThanOrEqual(4.5)
      },
    )
  })

  // A label or an icon over no container of its own, against what it sits on.
  describe('content over nothing, 4.5:1 against the ground', () => {
    it.each([
      [
        'an outlined Button',
        () => (
          <Button testID="subject" variant="outlined">
            Label
          </Button>
        ),
      ],
      [
        'a text Button',
        () => (
          <Button testID="subject" variant="text">
            Label
          </Button>
        ),
      ],
      [
        'a standard IconButton',
        () => (
          <IconButton aria-label="Add" testID="subject">
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a standard IconButton toggle, unselected',
        () => (
          <IconButton aria-label="Add" defaultSelected={false} testID="subject">
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a standard IconButton toggle, selected',
        () => (
          <IconButton aria-label="Add" defaultSelected testID="subject">
            {ICON}
          </IconButton>
        ),
      ],
    ])('draws %s', async (_case, element) => {
      const { content } = await drawn(scheme, product, element())

      for (const ground of GROUNDS) {
        expect(contrastOf(content, ground)).toBeGreaterThanOrEqual(4.5)
      }
    })

    it('draws a Link', async () => {
      await render(
        <ThemeScope productTheme={product} scheme={scheme}>
          <Link href="/first">Label</Link>
        </ThemeScope>,
      )

      for (const ground of GROUNDS) {
        expect(
          contrastOf(String(styleOf(screen.getByText('Label')).color), ground),
        ).toBeGreaterThanOrEqual(4.5)
      }
    })
  })

  // Kanso's boundaries and state indicators, 3:1 against what they sit on.
  describe('boundaries, 3:1 against the ground', () => {
    it.each([
      [
        'an outlined Button',
        () => (
          <Button testID="subject" variant="outlined">
            Label
          </Button>
        ),
      ],
      [
        'an outlined IconButton',
        () => (
          <IconButton aria-label="Add" testID="subject" variant="outlined">
            {ICON}
          </IconButton>
        ),
      ],
      [
        'a selected outlined toggle',
        () => (
          <Button defaultSelected testID="subject" variant="outlined">
            Label
          </Button>
        ),
      ],
      [
        'a selected tonal toggle',
        () => (
          <Button defaultSelected testID="subject" variant="tonal">
            Label
          </Button>
        ),
      ],
    ])('draws the edge of %s', async (_case, element) => {
      const { container } = await drawn(scheme, product, element())

      for (const ground of GROUNDS) {
        expect(
          contrastOf(String(container.borderColor), ground),
        ).toBeGreaterThanOrEqual(3)
      }
    })

    // The fill that tells a selected filled toggle from its ground.
    it('draws the fill of a selected filled toggle', async () => {
      const { container } = await drawn(
        scheme,
        product,
        <Button defaultSelected testID="subject">
          Label
        </Button>,
      )

      for (const ground of GROUNDS) {
        expect(
          contrastOf(String(container.backgroundColor), ground),
        ).toBeGreaterThanOrEqual(3)
      }
    })

    it("draws Kanso's focus ring", async () => {
      await render(
        <ThemeScope productTheme={product} scheme={scheme}>
          <Button testID="subject">Label</Button>
        </ThemeScope>,
      )

      await fireEvent(screen.getByTestId('subject'), 'focus', {})

      const { outlineColor } = styleOf(screen.getByTestId('subject'))

      expect(outlineColor).toBe(colors.focusRing)
      for (const ground of GROUNDS) {
        expect(contrastOf(String(outlineColor), ground)).toBeGreaterThanOrEqual(
          3,
        )
      }
    })
  })
})

// Under a product theme the accent is the product's colour and ink stays
// ink: `filled` is the strong action in ink, and `accent` the separate
// variant in the product's colour.
describe.each(['light', 'dark'] as const)(
  'the accent rule under a product theme in %s',
  (scheme) => {
    const { colors } = scopeFor(scheme, {}, PRODUCT).theme

    async function drawnUnderProduct(element: ReactElement) {
      return drawn(scheme, PRODUCT, element)
    }

    it('has an accent apart from ink, which the rest of this suite relies on', () => {
      expect(colors.accent).not.toBe(colors.ink)
    })

    it('keeps a filled Button ink', async () => {
      const { container } = await drawnUnderProduct(
        <Button testID="subject">Label</Button>,
      )

      expect(container.backgroundColor).toBe(colors.ink)
    })

    it("draws an accent Button in the product's accent", async () => {
      const { container, content } = await drawnUnderProduct(
        <Button testID="subject" variant="accent">
          Label
        </Button>,
      )

      expect(container.backgroundColor).toBe(colors.accent)
      expect(content).toBe(colors.onAccent)
    })

    it("draws a text Button's label in the accent", async () => {
      const { content } = await drawnUnderProduct(
        <Button testID="subject" variant="text">
          Label
        </Button>,
      )

      expect(content).toBe(colors.accent)
    })

    it('draws a Link in the accent', async () => {
      await render(
        <ThemeScope productTheme={PRODUCT} scheme={scheme}>
          <Link href="/first">Label</Link>
        </ThemeScope>,
      )

      expect(styleOf(screen.getByText('Label')).color).toBe(colors.accent)
    })

    it('keeps the FAB ink by default', async () => {
      const ink = await drawnUnderProduct(
        <Fab aria-label="Add" testID="subject">
          {ICON}
        </Fab>,
      )

      expect(ink.container.backgroundColor).toBe(colors.ink)
    })

    it("draws the FAB in the product's accent when asked", async () => {
      const accent = await drawnUnderProduct(
        <Fab aria-label="Add" testID="subject" tone="accent">
          {ICON}
        </Fab>,
      )

      expect(accent.container.backgroundColor).toBe(colors.accent)
    })

    it('rings the family in the focus-ring role', async () => {
      await render(
        <ThemeScope productTheme={PRODUCT} scheme={scheme} theme={OWN_RING}>
          <Button testID="subject">Label</Button>
        </ThemeScope>,
      )

      await fireEvent(screen.getByTestId('subject'), 'focus', {})

      expect(styleOf(screen.getByTestId('subject')).outlineColor).toBe(
        '#a14000',
      )
    })

    // Under the base the ring and ink are one colour, so only a product's
    // ring, which follows its accent, tells the ring's role from ink's.
    it("rings the family in the product's accent", async () => {
      await render(
        <ThemeScope productTheme={PRODUCT} scheme={scheme}>
          <Button testID="subject">Label</Button>
        </ThemeScope>,
      )

      await fireEvent(screen.getByTestId('subject'), 'focus', {})

      expect(colors.focusRing).toBe(colors.accent)
      expect(colors.focusRing).not.toBe(colors.ink)
      expect(styleOf(screen.getByTestId('subject')).outlineColor).toBe(
        colors.accent,
      )
    })
  },
)

// Pressed is Kanso's 12%, drawn once: a pointer's press is the ripple alone,
// and the flat layer is drawn only where no ripple is.
describe('the press layer', () => {
  const { stateLayerOpacity } = scopeFor('light', {}).theme

  it.each([
    ['Button', () => <Button testID="subject">Label</Button>],
    [
      'IconButton',
      () => (
        <IconButton aria-label="Add" testID="subject">
          {ICON}
        </IconButton>
      ),
    ],
    [
      'Fab',
      () => (
        <Fab aria-label="Add" testID="subject">
          {ICON}
        </Fab>
      ),
    ],
  ])(
    "draws a %s's pointer press as the ripple alone, at 12%%",
    async (_case, element) => {
      await render(element())

      await fireEvent(screen.getByTestId('subject'), 'hoverIn', {})
      await fireEvent(screen.getByTestId('subject'), 'pressIn', POINTER)
      await advance(105)

      const { layer, ripple } = layers()

      expect(stateLayerOpacity.kansoPressed).toBe(0.12)
      expect(layer.opacity).toBe(0)
      expect(ripple?.opacity).toBe(stateLayerOpacity.kansoPressed)
    },
  )

  it.each([
    [
      'Button',
      () => (
        <Button disableRipple testID="subject">
          Label
        </Button>
      ),
    ],
    [
      'IconButton',
      () => (
        <IconButton aria-label="Add" disableRipple testID="subject">
          {ICON}
        </IconButton>
      ),
    ],
    [
      'Fab',
      () => (
        <Fab aria-label="Add" disableRipple testID="subject">
          {ICON}
        </Fab>
      ),
    ],
  ])(
    "draws a %s's press flat at 12%% with the ripple off, and no ripple",
    async (_case, element) => {
      await render(element())

      await fireEvent(screen.getByTestId('subject'), 'pressIn', POINTER)
      await advance(105)

      const { layer, ripple } = layers()

      expect(layer.opacity).toBe(stateLayerOpacity.kansoPressed)
      expect(ripple).toBeUndefined()
    },
  )

  it("draws hover and focus at Kanso's 8% and 10%", async () => {
    await render(<Button testID="subject">Label</Button>)

    await fireEvent(screen.getByTestId('subject'), 'hoverIn', {})
    expect(layers().layer.opacity).toBe(stateLayerOpacity.kansoHover)

    await fireEvent(screen.getByTestId('subject'), 'focus', {})
    expect(layers().layer.opacity).toBe(stateLayerOpacity.kansoFocus)
  })
})

// A button that can be selected holds its label at the bold width either
// way, so selecting it moves nothing beside it.
describe('a selectable button', () => {
  const { typography } = scopeFor('light', {}).theme

  it.each([
    [
      'a toggle',
      (selected: boolean) => <Button isSelected={selected}>Label</Button>,
    ],
    [
      'a button in a selecting group',
      (selected: boolean) => (
        <ButtonGroup
          aria-label="Group"
          selectedKeys={selected ? FIRST : NONE}
          selectionMode="single"
        >
          <Button id="first">Label</Button>
        </ButtonGroup>
      ),
    ],
  ])(
    'holds the bold copy of %s at the bold weight, selected or not',
    async (_case, element) => {
      await render(element(false))

      // Unselected: the label at its own weight, over the bold copy.
      expect(copies()).toEqual([600, 700])
      expect(screen.getAllByText('Label')).toHaveLength(1)

      await screen.rerender(element(true))

      // Selected: the label turns bold, and the copy holding the width is the
      // same one, so the width the column takes has not changed.
      expect(copies()).toEqual([700, 700])
      expect(typography.weightBold).toBe(700)
    },
  )

  it('keeps the bold copy out of what a screen reader reads', async () => {
    await render(<Button defaultSelected={false}>Label</Button>)

    expect(screen.getByRole('button', { name: 'Label' })).toBeTruthy()
    expect(screen.getAllByText('Label')).toHaveLength(1)
  })

  // The bold copy is out of the name on every platform, so the button names
  // itself no differently, and a name the call site gives it is the one read.
  it("keeps the call site's own accessibilityLabel", async () => {
    await render(
      <Button accessibilityLabel="Bold text" isSelected>
        B
      </Button>,
    )

    expect(
      screen.getByRole('button', { name: 'Bold text', selected: true }),
    ).toBeTruthy()
  })

  it('leaves a plain button its own width', async () => {
    await render(<Button>Label</Button>)

    expect(
      screen.getAllByText('Label', { includeHiddenElements: true }),
    ).toHaveLength(1)
  })
})

// Sizes past Kanso's largest control still draw, at 56dp, and warn once in a
// development build.
describe('the deprecated sizes', () => {
  const { sizing } = scopeFor('light', {}).theme

  it.each([
    [
      'Button',
      'xl',
      () => (
        <Button size="xl" testID="subject">
          Label
        </Button>
      ),
    ],
    [
      'IconButton',
      'xxl',
      () => (
        <IconButton aria-label="Add" size="xxl" testID="subject">
          {ICON}
        </IconButton>
      ),
    ],
    [
      'Fab',
      'lg',
      () => (
        <Fab aria-label="Add" size="lg" testID="subject">
          {ICON}
        </Fab>
      ),
    ],
  ])(
    "draws %s's size=%s at 56dp, warning in development",
    async (component, size, element) => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

      await render(element())

      const style = styleOf(screen.getByTestId('subject'))

      expect(style.minHeight ?? style.height).toBe(sizing.kansoControlXl)
      expect(sizing.kansoControlXl).toBe(56)
      expect(warn).toHaveBeenCalledWith(
        expect.stringContaining(`${component}'s size="${size}" is deprecated`),
      )
    },
  )

  it('warns once for each component and size', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    drawnSize('xxl', 'Probe')
    drawnSize('xxl', 'Probe')

    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('draws the sizes Kanso has without a warning', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})

    expect(drawnSize('xs', 'Probe')).toBe('xs')
    expect(drawnSize('md', 'Probe')).toBe('md')
    expect(drawnSize('lg', 'Probe')).toBe('lg')
    expect(warn).not.toHaveBeenCalled()
  })

  it('warns nothing outside a development build', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    const dev = __DEV__

    Reflect.set(globalThis, '__DEV__', false)
    try {
      expect(drawnSize('xl', 'Production')).toBe('lg')
    } finally {
      Reflect.set(globalThis, '__DEV__', dev)
    }

    expect(warn).not.toHaveBeenCalled()
  })
})
