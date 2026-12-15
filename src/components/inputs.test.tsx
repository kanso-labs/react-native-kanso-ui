import type { ReactElement } from 'react'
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
import { act, fireEvent, render, screen } from '@testing-library/react-native'
import { AccessibilityInfo, Dimensions, StyleSheet } from 'react-native'

import type { ProductTheme, Scheme } from '../tokens/defaults'

import { SearchGlyph } from '../glyphs'
import { ThemeScope } from '../theme-scope'
import { withOpacity } from '../theme/color'
import { scopeFor } from '../theme/scope'
import { demoProductThemes, demoThemes } from '../theming/themes'
import { Checkbox } from './checkbox'
import { CheckboxGroup } from './checkbox-group'
import { ComboBox } from './combo-box'
import { Dialog } from './dialog'
import { ListBox } from './list-box'
import { NumberField } from './number-field'
import { Radio, RadioGroup } from './radio-group'
import { SearchField } from './search-field'
import { Select } from './select'
import { TextArea } from './text-area'
import { TextField } from './text-field'

// The inputs family's move to Kanso, across the family: the pairs it draws in
// every scheme the library is shown in, placeholders, state layers and the
// focus ring included, the fades a disabled field takes, what a screen reader
// is told, NumberField's stacked stepper targets, ComboBox's room for its
// toggle, the ring room a Dialog's body keeps, and the deprecated props. Each
// component's own suite pins the rest, and what needs layout is pinned in
// Chromium by src/components/inputs-layout.browser.test.tsx.

// The library's own light and dark, and the sample product theme over each.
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

// A leading icon, drawn in whatever colour the field hands it.
const ICON = <SearchGlyph />

const OPTIONS = [
  <ListBox.Item id="first" key="first">
    First item
  </ListBox.Item>,
  <ListBox.Item id="second" key="second">
    Second item
  </ListBox.Item>,
]

/** An `rgba()` colour's channels, or a `#rrggbb` or `#rrggbbaa` one's. */
type Channels = {
  readonly a: number
  readonly b: number
  readonly g: number
  readonly r: number
}

async function advance(milliseconds = 1000) {
  await act(() => {
    jest.advanceTimersByTime(milliseconds)
  })
}

// The field's box: the one host drawn with Kanso's 12dp corner and a border.
function boxOf(): TextStyle & ViewStyle {
  const found = hosts()
    .map((node) => look(node))
    .filter(
      (style) => style.borderWidth !== undefined && style.borderRadius === 12,
    )
  const first = found.at(0)
  if (first === undefined) {
    throw new Error('expected a box')
  }
  return first
}

function channelsOf(colour: unknown): Channels {
  if (typeof colour !== 'string') {
    throw new TypeError(`expected a colour, got ${String(colour)}`)
  }
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})([\da-f]{2})?$/iu.exec(
    colour,
  )
  if (hex !== null) {
    const [, r = '0', g = '0', b = '0', a = 'ff'] = hex
    return {
      a: Number.parseInt(a, 16) / 255,
      b: Number.parseInt(b, 16),
      g: Number.parseInt(g, 16),
      r: Number.parseInt(r, 16),
    }
  }
  const functional =
    /^rgba?\(\s*([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\s*\)$/u.exec(
      colour,
    )
  if (functional !== null) {
    const [, r = '0', g = '0', b = '0', a = '1'] = functional
    return { a: Number(a), b: Number(b), g: Number(g), r: Number(r) }
  }
  throw new Error(`expected an rgba() or #rrggbb colour, got ${colour}`)
}

/** A colour laid over an opaque ground at its own alpha, as seen. */
function composite(colour: unknown, ground: unknown): string {
  const top = channelsOf(colour)
  const under = channelsOf(ground)
  const mix = (one: number, two: number) =>
    Math.round(one * top.a + two * (1 - top.a))
      .toString(16)
      .padStart(2, '0')

  return `#${mix(top.r, under.r)}${mix(top.g, under.g)}${mix(top.b, under.b)}`
}

/**
 * WCAG's contrast ratio between a colour and the opaque ground it sits on,
 * the colour laid over the ground first if it is not opaque.
 */
function contrastOf(colour: unknown, ground: string) {
  const a = luminanceOf(composite(colour, ground))
  const b = luminanceOf(ground)

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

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
  await advance()
}

// The colours of the glyphs drawn under a node, or under the root, in order.
function glyphColours(under?: TestInstance): unknown[] {
  return hosts(under)
    .filter((node) => node.props.fill === 'currentColor')
    .map((node) => node.props.color as unknown)
}

// Every host view and text under the root, or under a node, in the order
// they are drawn.
function hosts(under?: TestInstance): TestInstance[] {
  const found: TestInstance[] = []
  const walk = (node: string | TestNode) => {
    if (typeof node === 'string') {
      return
    }
    found.push(node)
    for (const each of node.children) {
      walk(each)
    }
  }
  const root = under ?? screen.root
  if (root !== null) {
    walk(root)
  }
  return found
}

// The one text control drawn.
function inputOf(): TestInstance {
  const found = hosts().filter((node) => node.type === 'TextInput')
  const first = found.at(0)
  if (found.length !== 1 || first === undefined) {
    throw new Error(`expected one TextInput, found ${String(found.length)}`)
  }
  return first
}

function look(node: {
  props: { style?: StyleProp<TextStyle & ViewStyle> }
}): TextStyle & ViewStyle {
  return StyleSheet.flatten([node.props.style]) ?? {}
}

/** WCAG's relative luminance of an opaque `#rrggbb` colour. */
function luminanceOf(colour: string) {
  const { b, g, r } = channelsOf(colour)
  const [lr = 0, lg = 0, lb = 0] = [r, g, b].map((value) => {
    const channel = value / 255

    return channel <= 0.039_28
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })

  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
}

// A node's host parent.
function parentOf(node: TestInstance): TestInstance {
  const found = hosts().find((each) => each.children.includes(node))
  if (found === undefined) {
    throw new Error('expected a parent')
  }
  return found
}

// The state layer a pressable draws: the first host under it with a
// background and an opacity of its own.
function stateLayerOf(pressable: TestInstance): TestInstance {
  const found = hosts(pressable).find((node) => {
    const style = look(node)
    return style.backgroundColor !== undefined && style.opacity !== undefined
  })
  if (found === undefined) {
    throw new Error('expected a state layer')
  }
  return found
}

// The stacked steppers, plus then minus.
function steppers() {
  return {
    down: screen.getByLabelText('Decrease Label'),
    up: screen.getByLabelText('Increase Label'),
  }
}

// A text's colour, the label included, which is hidden from a screen reader
// since the control reads it as its name.
function textColour(text: string) {
  return look(screen.getByText(text, { includeHiddenElements: true })).color
}

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.restoreAllMocks()
  jest.useRealTimers()
})

describe.each(SCHEMES)('the inputs family in %s', (_name, scheme, product) => {
  const { colors, stateLayerOpacity } = scopeFor(scheme, {}, product).theme
  const page = colors.paper
  const box = colors.kansoSurface

  describe('text, 4.5:1 against what it sits on', () => {
    it('draws the label and the description on the page', async () => {
      await drawn(
        scheme,
        product,
        <TextField description="Supporting line" label="Label" />,
      )

      expect(contrastOf(textColour('Label'), page)).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(textColour('Supporting line'), page),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it('draws the value and the placeholder in the box', async () => {
      await drawn(
        scheme,
        product,
        <TextField defaultValue="Value" label="Label" placeholder="Hint" />,
      )
      const input = inputOf()

      expect(contrastOf(look(input).color, box)).toBeGreaterThanOrEqual(4.5)
      expect(
        contrastOf(input.props.placeholderTextColor, box),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it('draws a read-only value on the sunken box', async () => {
      await drawn(
        scheme,
        product,
        <TextField defaultValue="Value" isReadOnly label="Label" />,
      )

      expect(boxOf().backgroundColor).toBe(colors.surfaceSunken)
      expect(
        contrastOf(look(inputOf()).color, colors.surfaceSunken),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it('draws the error message on the page', async () => {
      await drawn(
        scheme,
        product,
        <TextField error="Supporting line" label="Label" />,
      )

      expect(
        contrastOf(textColour('Supporting line'), page),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws SearchField's placeholder on its sunken pill", async () => {
      await drawn(
        scheme,
        product,
        <SearchField label="Label" placeholder="Search" />,
      )

      expect(
        contrastOf(inputOf().props.placeholderTextColor, colors.surfaceSunken),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a one-time code's digits in the box", async () => {
      await drawn(
        scheme,
        product,
        <TextField defaultValue="123456" label="Label" oneTimeCode={6} />,
      )

      expect(inputOf().props.inputMode).toBe('numeric')
      expect(contrastOf(look(inputOf()).color, box)).toBeGreaterThanOrEqual(4.5)
    })

    it("draws Select's placeholder in the box", async () => {
      await drawn(
        scheme,
        product,
        <Select label="Label" options={OPTIONS} placeholder="Choose" />,
      )

      expect(contrastOf(textColour('Choose'), box)).toBeGreaterThanOrEqual(4.5)
    })

    it("draws a group's invalid legend and its message on the page", async () => {
      await drawn(
        scheme,
        product,
        <CheckboxGroup error="Supporting line" label="Legend">
          <Checkbox value="first">First item</Checkbox>
        </CheckboxGroup>,
      )

      expect(textColour('Legend')).toBe(colors.critical)
      expect(
        contrastOf(textColour('Supporting line'), page),
      ).toBeGreaterThanOrEqual(4.5)
    })
  })

  describe('boundaries and indicators, 3:1 against what is around them', () => {
    it("draws the box's border against the page and the box", async () => {
      await drawn(scheme, product, <TextField label="Label" />)
      const { borderColor } = boxOf()

      expect(borderColor).toBe(colors.outline)
      expect(contrastOf(borderColor, page)).toBeGreaterThanOrEqual(3)
      expect(contrastOf(borderColor, box)).toBeGreaterThanOrEqual(3)
    })

    it('draws the focus ring and the focused border', async () => {
      await drawn(scheme, product, <TextField label="Label" />)
      await fireEvent(inputOf(), 'focus')
      await advance()
      const { borderColor, outlineColor, outlineWidth } = boxOf()

      expect(outlineWidth).toBe(2)
      expect(contrastOf(outlineColor, page)).toBeGreaterThanOrEqual(3)
      expect(contrastOf(borderColor, box)).toBeGreaterThanOrEqual(3)
    })

    it('draws the error border, and keeps the ring while focused', async () => {
      await drawn(scheme, product, <TextField error="Problem" label="Label" />)
      await fireEvent(inputOf(), 'focus')
      await advance()
      const { borderColor, borderWidth, outlineColor } = boxOf()

      expect(borderWidth).toBe(2)
      expect(borderColor).toBe(colors.critical)
      expect(outlineColor).toBe(colors.focusRing)
      expect(contrastOf(borderColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws SearchField's icon on its pill, and its ring", async () => {
      await drawn(scheme, product, <SearchField label="Label" />)
      await fireEvent(inputOf(), 'focus')
      await advance()
      const pill = hosts()
        .map((node) => look(node))
        .find((style) => style.backgroundColor === colors.surfaceSunken)

      expect(pill?.backgroundColor).toBe(colors.surfaceSunken)
      expect(pill?.outlineColor).toBe(colors.focusRing)
      expect(pill?.outlineOffset).toBe(2)
      expect(
        contrastOf(glyphColours().at(0), colors.surfaceSunken),
      ).toBeGreaterThanOrEqual(3)
      expect(contrastOf(pill?.outlineColor, page)).toBeGreaterThanOrEqual(3)
    })

    it("draws a stepper's glyph over its pressed layer", async () => {
      await drawn(scheme, product, <NumberField label="Label" />)
      const { up } = steppers()
      // A press with no point on the page draws the pressed layer rather
      // than waiting on the ripple.
      await fireEvent(up, 'pressIn', {
        currentTarget: { measure: () => undefined },
        nativeEvent: {},
      })
      const layer = look(stateLayerOf(up))
      const pressed = composite(
        withOpacity(String(layer.backgroundColor), Number(layer.opacity)),
        box,
      )

      expect(layer.opacity).toBe(stateLayerOpacity.kansoPressed)
      expect(
        contrastOf(glyphColours(up).at(0), pressed),
      ).toBeGreaterThanOrEqual(3)
    })

    // The standard toggle's eye rests in muted ink while the password is
    // hidden and turns ink once it shows, on the box either way.
    it("draws the password toggle's eye in the box, hidden and shown", async () => {
      await drawn(scheme, product, <TextField label="Label" passwordToggle />)
      const ground = String(boxOf().backgroundColor)

      expect(glyphColours()).toHaveLength(1)
      expect(contrastOf(glyphColours().at(0), ground)).toBeGreaterThanOrEqual(3)
      await fireEvent.press(screen.getByLabelText('Show password'))
      await advance()

      expect(glyphColours()).toHaveLength(1)
      expect(contrastOf(glyphColours().at(0), ground)).toBeGreaterThanOrEqual(3)
    })

    it("draws the leading icon's muted ink in the box", async () => {
      await drawn(
        scheme,
        product,
        <TextField label="Label" leadingIcon={ICON} />,
      )

      expect(
        contrastOf(glyphColours().at(0), String(boxOf().backgroundColor)),
      ).toBeGreaterThanOrEqual(3)
    })
  })
})

describe('a disabled field', () => {
  it('fades its label, value, placeholder, description and border', async () => {
    const { colors, stateLayerOpacity } = scopeFor('light', {}).theme
    const faded = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )
    await drawn(
      'light',
      undefined,
      <TextField
        defaultValue="Value"
        description="Supporting line"
        isDisabled
        label="Label"
        placeholder="Hint"
      />,
    )
    const input = inputOf()

    expect(textColour('Label')).toBe(faded)
    expect(textColour('Supporting line')).toBe(faded)
    expect(look(input).color).toBe(faded)
    expect(input.props.placeholderTextColor).toBe(faded)
    expect(boxOf().borderColor).toBe(
      withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContainer),
    )
  })

  it("fades a disabled checkbox's description and a disabled legend", async () => {
    const { colors, stateLayerOpacity } = scopeFor('light', {}).theme
    const faded = withOpacity(
      colors.ink,
      stateLayerOpacity.kansoDisabledContent,
    )
    await drawn(
      'light',
      undefined,
      <RadioGroup description="Supporting line" isDisabled label="Legend">
        <Radio value="first">First item</Radio>
      </RadioGroup>,
    )

    expect(textColour('Legend')).toBe(faded)
    expect(textColour('Supporting line')).toBe(faded)
  })
})

describe('what a screen reader is told', () => {
  it('names the field by its label and reads the description with it', async () => {
    await drawn(
      'light',
      undefined,
      <TextField description="Supporting line" label="Label" />,
    )
    const input = inputOf()

    expect(input.props['aria-label']).toBe('Label')
    expect(input.props.accessibilityHint).toBe('Supporting line')
  })

  it('reads the error in place of the description', async () => {
    await drawn(
      'light',
      undefined,
      <TextField description="Supporting line" error="Problem" label="Label" />,
    )

    expect(inputOf().props.accessibilityHint).toBe('Problem')
  })

  it('says a field is disabled, and keeps the label from being read twice', async () => {
    await drawn('light', undefined, <TextField isDisabled label="Label" />)

    expect(inputOf().props['aria-disabled']).toBe(true)
    expect(screen.queryByText('Label')).toBeNull()
  })

  it("reads a checkbox's error with it", async () => {
    await drawn('light', undefined, <Checkbox error="Problem">Label</Checkbox>)

    expect(screen.getByRole('checkbox').props.accessibilityHint).toBe('Problem')
  })

  it("names Select's box by its label and its value", async () => {
    await drawn(
      'light',
      undefined,
      <Select label="Label" options={OPTIONS} placeholder="Choose" />,
    )

    expect(screen.getByRole('button', { name: 'Label Choose' })).toBeTruthy()
  })
})

describe("NumberField's stacked steppers", () => {
  // At the default text size: React Native's Jest preset reports a font scale
  // of 2, at which each half is tall enough to need no reach of its own.
  beforeEach(() => {
    const metrics = { fontScale: 1, height: 800, scale: 1, width: 400 }
    Dimensions.set({ screen: metrics, window: metrics })
  })

  afterEach(() => {
    const metrics = { fontScale: 2, height: 1334, scale: 2, width: 750 }
    Dimensions.set({ screen: metrics, window: metrics })
  })

  // Each target is half the box, over its border, in layout rather than
  // through a hitSlop, which Android cuts at the parent's bounds. The column
  // reaches past the box's padding and border, so it is the box's height, and
  // each stepper pads its outer edge by the border so what it draws stays
  // inside it. Chromium measures the same in
  // src/components/inputs-layout.browser.test.tsx.
  it.each([
    ['at rest', undefined],
    ['under an error', 'Problem'],
  ])('take 24dp each in layout %s', async (_name, error) => {
    await drawn('light', undefined, <NumberField error={error} label="Label" />)
    const { down, up } = steppers()
    const { borderWidth = 0, minHeight, paddingVertical } = boxOf()
    const column = look(parentOf(up))

    expect(up.props.hitSlop).toBeUndefined()
    expect(down.props.hitSlop).toBeUndefined()
    expect(column.marginVertical).toBe(-Number(paddingVertical) - borderWidth)
    expect(Number(minHeight) / 2).toBeGreaterThanOrEqual(24)
    expect(look(up).paddingTop).toBe(borderWidth)
    expect(look(down).paddingBottom).toBe(borderWidth)
  })

  it('draws an ink glyph, faded on the one at its bound', async () => {
    const { colors, stateLayerOpacity } = scopeFor('light', {}).theme
    await drawn(
      'light',
      undefined,
      <NumberField defaultValue={10} label="Label" maxValue={10} />,
    )
    // The plus, then the minus: the glyphs the two steppers draw, each in
    // the colour its slot hands it.
    const glyphs = hosts()
      .filter((node) => node.props.fill === 'currentColor')
      .map((node) => node.props.color as unknown)

    expect(glyphs).toStrictEqual([
      withOpacity(colors.ink, stateLayerOpacity.kansoDisabledContent),
      colors.ink,
    ])
  })
})

describe("ComboBox's toggle", () => {
  it('keeps the end of the typed text clear of its target', async () => {
    await drawn(
      'light',
      undefined,
      <ComboBox label="Label" options={OPTIONS} />,
    )
    const toggle = screen.getByRole('button', { name: /Label/u })
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the host's props are untyped
    const slop = toggle.props.hitSlop as { left: number }

    // The target reaches 14dp past the 20dp glyph; the box's 12dp gap and the
    // slot's 1dp take 13 of it, and the input keeps the rest.
    expect(slop.left).toBe(14)
    expect(look(inputOf()).paddingEnd).toBe(1)
  })
})

describe("SearchField's edge", () => {
  it('draws no border by default', async () => {
    await drawn('light', undefined, <SearchField label="Label" />)
    const { colors } = scopeFor('light', {}).theme
    const pill = hosts()
      .map((node) => look(node))
      .find((style) => style.backgroundColor === colors.surfaceSunken)

    expect(pill?.borderWidth).toBe(0)
  })

  it('draws an ink border where the system asks for more contrast', async () => {
    jest
      .spyOn(AccessibilityInfo, 'isDarkerSystemColorsEnabled')
      .mockResolvedValue(true)
    await drawn('light', undefined, <SearchField label="Label" />)
    const { colors } = scopeFor('light', {}).theme
    const pill = hosts()
      .map((node) => look(node))
      .find((style) => style.backgroundColor === colors.surfaceSunken)

    expect(pill?.borderWidth).toBe(1)
    expect(pill?.borderColor).toBe(colors.ink)
  })
})

describe("a Dialog's body", () => {
  it('keeps room for a ring at an end a header carries', async () => {
    await drawn(
      'light',
      undefined,
      <Dialog defaultOpen>
        <Dialog.Content>
          <Dialog.Header>
            <Dialog.Title>Headline</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body>
            <TextField label="Label" />
          </Dialog.Body>
        </Dialog.Content>
      </Dialog>,
    )
    const body:
      | undefined
      | { props: { contentContainerStyle?: StyleProp<ViewStyle> } } =
      hosts().find(
        (node) => node.type === 'RCTScrollView' && look(node).marginTop === -4,
      )

    expect(body).toBeDefined()
    expect(
      StyleSheet.flatten([body?.props.contentContainerStyle]),
    ).toMatchObject({ paddingTop: 4 })
  })
})

describe('the inputs family’s deprecations', () => {
  it.each([
    [
      'TextField',
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <TextField floatingLabel={false} key="t" label="Label" />,
      'floatingLabel',
    ],
    [
      'TextArea',
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <TextArea key="a" label="Label" variant="outlined" />,
      'variant',
    ],
    [
      'NumberField',
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <NumberField key="n" label="Label" variant="filled" />,
      'variant',
    ],
    [
      'Select',
      // oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test
      <Select floatingLabel key="s" label="Label" options={OPTIONS} />,
      'floatingLabel',
    ],
  ])('warns about %s and still draws', async (component, element, prop) => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await drawn('light', undefined, element)

    expect(screen.root?.children.length).toBeGreaterThan(0)
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining(`${component}'s ${prop} is deprecated`),
    )
  })

  it('warns once for each component and prop', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
    await drawn(
      'light',
      undefined,
      <>
        <SearchField label="Label" />
        {/* oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test */}
        <ComboBox label="Label" options={OPTIONS} variant="outlined" />
        {/* oxlint-disable-next-line typescript/no-deprecated -- the deprecated prop under test */}
        <ComboBox label="Label" options={OPTIONS} variant="outlined" />
      </>,
    )

    expect(warn).toHaveBeenCalledTimes(1)
  })
})

// The two presets' marks in every demo scheme as well, read off the box they
// are drawn in, since axe reads no glyph's contrast and the schemes' rows in
// the table would otherwise be a one-off reading.
describe.each(Object.entries(demoThemes))(
  "TextField's presets in the %s demo scheme",
  (_name, { theme: map }) => {
    async function drawnIn(element: ReactElement) {
      await render(
        <ThemeScope scheme="light" theme={map}>
          {element}
        </ThemeScope>,
      )
      await advance()
    }

    it("draws a one-time code's digits at 4.5:1 in the box", async () => {
      await drawnIn(
        <TextField defaultValue="123456" label="Label" oneTimeCode={6} />,
      )

      expect(
        contrastOf(look(inputOf()).color, String(boxOf().backgroundColor)),
      ).toBeGreaterThanOrEqual(4.5)
    })

    it("draws the password toggle's eye at 3:1 in the box, hidden and shown", async () => {
      await drawnIn(<TextField label="Label" passwordToggle />)
      const ground = String(boxOf().backgroundColor)

      expect(glyphColours()).toHaveLength(1)
      expect(contrastOf(glyphColours().at(0), ground)).toBeGreaterThanOrEqual(3)
      await fireEvent.press(screen.getByLabelText('Show password'))
      await advance()

      expect(glyphColours()).toHaveLength(1)
      expect(contrastOf(glyphColours().at(0), ground)).toBeGreaterThanOrEqual(3)
    })
  },
)
